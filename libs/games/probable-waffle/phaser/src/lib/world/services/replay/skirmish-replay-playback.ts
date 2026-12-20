import { Subscription } from "rxjs";
import Phaser from "phaser";
import {
  type GameCommandOutcome,
  type ProbableWaffleReplayCommandBatch,
  type ProbableWaffleReplayData,
  skirmishReplayCompatibilityError
} from "@fuzzy-waddle/probable-waffle-protocol";
import type { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { CommandBusService } from "../multiplayer/command-bus.service";
import { getSceneService } from "../scene-component-helpers";
import { SimulationPauseReason, SimulationTickService } from "../simulation-tick.service";
import { buildReplayTickDigest } from "./replay-debug-tools";

/** Runs the archived outside inputs while the world advances on its regular fixed clock. */
export class SkirmishReplayPlayback {
  private readonly subscriptions = new Subscription();
  private readonly batches = new Map<number, ProbableWaffleReplayCommandBatch[]>();
  private readonly comparedCommands = new Set<string>();
  private nextOutcome = 0;
  private finished = false;
  private clock: SimulationTickService;

  constructor(
    private readonly scene: ProbableWaffleScene,
    private readonly replay: ProbableWaffleReplayData
  ) {
    const clock = getSceneService(scene, SimulationTickService);
    const commandBus = getSceneService(scene, CommandBusService);
    if (!clock || !commandBus) throw new Error("Skirmish replay playback requires the command bus and clock");
    this.clock = clock;
    const compatibilityError = skirmishReplayCompatibilityError(scene.baseGameData.gameInstance.data);
    if (compatibilityError) {
      this.finish(compatibilityError);
      return;
    }
    for (const batch of replay.commands) {
      const current = this.batches.get(batch.tick) ?? [];
      current.push(batch);
      this.batches.set(batch.tick, current);
      for (const command of batch.commands) {
        if (command.execution) this.comparedCommands.add(command.execution.commandId);
      }
    }
    const digests = replay.debugData?.tickDigests ?? [];
    if (
      digests.some(
        ({ tick, digest }) => buildReplayTickDigest(tick, this.batches.get(tick) ?? [], true).digest !== digest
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
    this.subscriptions.add(
      clock.completedTick$.subscribe((tick) => {
        if (tick !== replay.endTick) return;
        this.finish(
          this.nextOutcome === replay.commandOutcomes?.length
            ? undefined
            : "Playback ended before all recorded command outcomes were reproduced."
        );
      })
    );
    this.subscriptions.add(
      scene.communicator.allScenes.subscribe((event) => {
        if (this.finished) return;
        if (event.name === "replay.pause") {
          if (event.data.paused) clock.pauseTick(SimulationPauseReason.Manual);
          else clock.resumeTick(SimulationPauseReason.Manual);
        }
        if (event.name === "replay.speed") {
          const speed = event.data.speed;
          clock.setSimulationTimeScale(speed);
          scene.time.timeScale = speed;
          scene.tweens.timeScale = speed;
        }
      })
    );
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.subscriptions.unsubscribe());
    if (clock.currentTick === replay.endTick) this.finish();
    else scene.communicator.allScenes.emit({ name: "replay.ready" });
  }

  private checkOutcome(actual: GameCommandOutcome): void {
    if (this.finished || actual.kind === "dispatched" || !this.comparedCommands.has(actual.commandId)) return;
    const expected = this.replay.commandOutcomes?.[this.nextOutcome++];
    if (JSON.stringify(expected) !== JSON.stringify(actual)) {
      this.finish(`Playback diverged from the recording at tick ${actual.tick}.`);
    }
  }

  private finish(error?: string): void {
    if (this.finished) return;
    this.finished = true;
    this.clock.pauseTick(SimulationPauseReason.Manual);
    this.scene.communicator.allScenes.emit({ name: "replay.finished", data: { error } });
  }
}
