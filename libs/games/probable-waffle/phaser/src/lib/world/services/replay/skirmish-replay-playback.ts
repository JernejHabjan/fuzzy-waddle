import { Subscription } from "rxjs";
import Phaser from "phaser";
import type { UnifiedQueueItem } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/queue/queue-item";
import {
  findReplayKeyframeForTick,
  type GameCommandOutcome,
  type ProbableWaffleReplayCommandBatch,
  type ProbableWaffleReplayData,
  type ReplayViewerSettings,
  skirmishReplayStartTick,
  skirmishReplayCompatibilityError
} from "@fuzzy-waddle/probable-waffle-protocol";
import type { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { CommandBusService } from "../multiplayer/command-bus.service";
import { ActorIndexSystem } from "../ActorIndexSystem";
import { getSceneService } from "../scene-component-helpers";
import { SimulationPauseReason, SimulationTickService } from "../simulation-tick.service";
import { buildReplayTickDigest } from "./replay-debug-tools";

/** Runs the archived outside inputs while the world advances on its regular fixed clock. */
export class SkirmishReplayPlayback {
  /** Minimum forward tick savings required before jumping via a keyframe scene rebuild instead of stepping in-place. */
  private static readonly KEYFRAME_FORWARD_JUMP_MIN_TICKS = 200;

  private readonly subscriptions = new Subscription();
  private readonly batches = new Map<number, ProbableWaffleReplayCommandBatch[]>();
  private readonly commandTicks = new Map<string, number>();
  private readonly remainingOutcomes = new Map<string, GameCommandOutcome[]>();
  private finished = false;
  private failed = false;
  private divergenceReported = false;
  private rebuilding = false;
  private finalOutcomeCheck?: ReturnType<typeof setTimeout>;
  private soundMuteBeforeSeek?: boolean;
  private readonly clock: SimulationTickService;
  private readonly archiveStartTick: number;
  private readonly bootTick: number;
  private readonly endTick: number;
  private settings: ReplayViewerSettings;
  private seekTick?: number;

  constructor(
    private readonly scene: ProbableWaffleScene,
    private readonly replay: ProbableWaffleReplayData
  ) {
    const clock = getSceneService(scene, SimulationTickService);
    const commandBus = getSceneService(scene, CommandBusService);
    if (!clock || !commandBus) throw new Error("Skirmish replay playback requires the command bus and clock");
    this.clock = clock;
    this.settings = scene.baseGameData.replayViewer ?? { paused: false, speed: 1 };
    this.bootTick = clock.currentTick;
    this.archiveStartTick =
      this.settings.archiveStartTick ?? skirmishReplayStartTick(scene.baseGameData.gameInstance.data);
    this.endTick = replay.endTick ?? this.archiveStartTick;
    if (this.settings.keyframeTick === undefined) {
      const compatibilityError = skirmishReplayCompatibilityError(scene.baseGameData.gameInstance.data);
      if (compatibilityError) {
        this.finish(compatibilityError);
        return;
      }
    }
    const allBatches = new Map<number, ProbableWaffleReplayCommandBatch[]>();
    for (const batch of replay.commands) {
      const fullTickBatches = allBatches.get(batch.tick) ?? [];
      fullTickBatches.push(batch);
      allBatches.set(batch.tick, fullTickBatches);
      if (batch.tick <= this.bootTick) continue;
      const current = this.batches.get(batch.tick) ?? [];
      current.push(batch);
      this.batches.set(batch.tick, current);
      for (const command of batch.commands) {
        if (command.execution) this.commandTicks.set(command.execution.commandId, batch.tick);
      }
    }
    for (const outcome of replay.commandOutcomes ?? []) {
      if (!this.commandTicks.has(outcome.commandId)) continue;
      const expected = this.remainingOutcomes.get(outcome.commandId) ?? [];
      expected.push(outcome);
      this.remainingOutcomes.set(outcome.commandId, expected);
    }
    const digests = replay.debugData?.tickDigests ?? [];
    if (
      digests.some(
        ({ tick, digest }) => buildReplayTickDigest(tick, allBatches.get(tick) ?? [], true).digest !== digest
      )
    ) {
      this.finish("The recording did not pass its command integrity check.");
      return;
    }

    this.subscriptions.add(
      clock.openingTick$.subscribe((tick) => {
        for (const batch of this.batches.get(tick) ?? []) commandBus.playReplayBatch(batch);
      })
    );
    this.subscriptions.add(commandBus.commandOutcome$.subscribe((outcome) => this.checkOutcome(outcome)));
    this.subscriptions.add(clock.completedTick$.subscribe((tick) => this.onCompletedTick(tick)));
    this.subscriptions.add(
      scene.communicator.allScenes.subscribe((event) => {
        if (this.failed || this.rebuilding || this.finalOutcomeCheck !== undefined) return;
        switch (event.name) {
          case "replay.pause":
            this.settings = { ...this.settings, paused: event.data.paused };
            this.applyPause();
            break;
          case "replay.speed":
            this.settings = { ...this.settings, speed: event.data.speed };
            this.applySpeed();
            break;
          case "replay.vision":
            this.settings = { ...this.settings, playerNumber: event.data.playerNumber };
            break;
          case "replay.seek":
            this.seek(event.data.tick);
            break;
        }
      })
    );
    const dispose = () => this.subscriptions.unsubscribe();
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, dispose);
    scene.events.once(Phaser.Scenes.Events.DESTROY, dispose);
    this.subscriptions.add(() => {
      scene.events.off(Phaser.Scenes.Events.SHUTDOWN, dispose);
      scene.events.off(Phaser.Scenes.Events.DESTROY, dispose);
    });
    this.subscriptions.add(() => clearTimeout(this.finalOutcomeCheck));
    this.subscriptions.add(() => this.setSeekAudioMuted(false));
    this.applySpeed();
    scene.communicator.allScenes.emit({ name: "replay.ready" });
    if (this.settings.targetTick !== undefined) this.seek(this.settings.targetTick);
    else this.publishPosition();

    if (clock.currentTick === this.endTick) this.onCompletedTick(clock.currentTick);
    else this.applyPause();
  }

  private seek(requestedTick: number): void {
    if (!Number.isSafeInteger(requestedTick)) return;
    const target = Math.min(this.endTick, Math.max(this.archiveStartTick, requestedTick));
    const keyframe = findReplayKeyframeForTick(this.replay.keyframes, target);
    const shouldJumpBackward = target < this.clock.currentTick;
    const shouldJumpForwardViaKeyframe =
      target > this.clock.currentTick &&
      keyframe !== undefined &&
      keyframe.tick > this.clock.currentTick &&
      keyframe.tick - this.clock.currentTick >= SkirmishReplayPlayback.KEYFRAME_FORWARD_JUMP_MIN_TICKS;

    if (shouldJumpBackward || shouldJumpForwardViaKeyframe) {
      if (this.finished) this.settings = { ...this.settings, paused: false };
      this.rebuilding = true;
      this.setSeekAudioMuted(false);
      this.clock.pauseTick(SimulationPauseReason.Manual);
      const { keyframeTick: _previousKeyframeTick, ...baseSettings } = this.settings;
      this.scene.communicator.allScenes.emit({
        name: "replay.rewind",
        data: {
          ...baseSettings,
          targetTick: target,
          ...(keyframe ? { keyframeTick: keyframe.tick } : {}),
          archiveStartTick: this.archiveStartTick
        }
      });
      return;
    }

    this.seekTick = target > this.clock.currentTick ? target : undefined;
    this.setSeekAudioMuted(this.seekTick !== undefined);
    this.clock.seekReplayTo(
      this.seekTick,
      this.seekTick !== undefined ? (tick) => this.batches.has(tick) : undefined
    );
    this.applyPause();
    this.publishPosition();
  }

  private onCompletedTick(tick: number): void {
    if (this.failed) return;
    if (tick === this.seekTick) {
      this.seekTick = undefined;
      this.setSeekAudioMuted(false);
      this.applyPause();
      this.publishPosition();
    }
    if (tick === this.endTick) {
      this.clock.pauseTick(SimulationPauseReason.Manual);
      // A save at this tick can include outcomes posted by command microtasks after the tick callback.
      this.finalOutcomeCheck = setTimeout(() => {
        this.finalOutcomeCheck = undefined;
        if (this.remainingOutcomes.size) this.reportDivergence();
        this.finish();
      }, 0);
    } else if (tick % 5 === 0) {
      this.publishPosition();
    }
  }

  private applyPause(): void {
    if (this.finished || (this.settings.paused && this.seekTick === undefined)) {
      this.clock.pauseTick(SimulationPauseReason.Manual);
    } else {
      this.clock.resumeTick(SimulationPauseReason.Manual);
    }
  }

  private applySpeed(): void {
    const { speed } = this.settings;
    this.clock.setSimulationTimeScale(speed);
    this.scene.time.timeScale = speed;
    this.scene.tweens.timeScale = speed;
  }

  private publishPosition(): void {
    this.scene.communicator.allScenes.emit({
      name: "replay.position",
      data: {
        tick: this.clock.currentTick,
        seeking: this.seekTick !== undefined,
        paused: this.finished || this.settings.paused
      }
    });
  }

  /** Production uses the recorded identity so later commands can still reference the unit if its spawn tile changed. */
  getProductionActorId(context: UnifiedQueueItem["commandContext"]): string | undefined {
    if (!context || this.finished) return undefined;
    const outcome = this.remainingOutcomes
      .get(context.execution.commandId)
      ?.find(
        (candidate) =>
          candidate.kind === "completed" &&
          candidate.reason === "applied" &&
          candidate.playerNumber === context.playerNumber &&
          candidate.worldLinkIds.length === 1 &&
          candidate.actorIds.length === context.actorIds.length &&
          candidate.actorIds.every((id, index) => id === context.actorIds[index])
      );
    const id = outcome?.worldLinkIds[0];
    if (id && !getSceneService(this.scene, ActorIndexSystem)?.getActorById(id)) return id;
    return undefined;
  }

  private checkOutcome(actual: GameCommandOutcome): void {
    const commandTick = this.commandTicks.get(actual.commandId);
    if (this.finished || actual.kind === "dispatched" || commandTick === undefined) return;
    const pending = this.remainingOutcomes.get(actual.commandId);
    const expectedIndex = pending?.findIndex((expected) => this.matchesOutcome(expected, actual, commandTick)) ?? -1;
    if (!pending || expectedIndex < 0) {
      if (!this.divergenceReported) console.warn("[Replay] Command outcome mismatch", { expected: pending, actual });
      this.reportDivergence();
      return;
    }
    pending.splice(expectedIndex, 1);
    if (!pending.length) this.remainingOutcomes.delete(actual.commandId);
  }

  private reportDivergence(): void {
    if (this.divergenceReported) return;
    this.divergenceReported = true;
    this.scene.communicator.allScenes.emit({ name: "replay.diverged" });
  }

  private matchesOutcome(expected: GameCommandOutcome, actual: GameCommandOutcome, commandTick: number): boolean {
    // Movement completion callbacks can cross a render frame during a seek. Check their effects and identities
    // without treating the notification's delivery tick like a synchronous application or rejection tick.
    const settlement = actual.kind === "completed" || actual.kind === "failed" || actual.kind === "cancelled";
    const deferred = settlement && (expected.tick > commandTick || actual.tick > commandTick);
    return JSON.stringify(expected) === JSON.stringify(deferred ? { ...actual, tick: expected.tick } : actual);
  }

  private setSeekAudioMuted(muted: boolean): void {
    const sound = this.scene.sound;
    if (!sound) return;
    if (muted) {
      if (this.soundMuteBeforeSeek === undefined) {
        this.soundMuteBeforeSeek = sound.mute;
        sound.mute = true;
      }
    } else if (this.soundMuteBeforeSeek !== undefined) {
      sound.mute = this.soundMuteBeforeSeek;
      this.soundMuteBeforeSeek = undefined;
    }
  }

  private finish(error?: string): void {
    if (this.finished) return;
    this.finished = true;
    this.failed = error !== undefined;
    this.seekTick = undefined;
    this.setSeekAudioMuted(false);
    this.clock.seekReplayTo(undefined);
    this.publishPosition();
    this.clock.pauseTick(SimulationPauseReason.Manual);
    this.scene.communicator.allScenes.emit({ name: "replay.finished", data: { error } });
  }
}
