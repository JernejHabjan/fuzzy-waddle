import { GameSessionState } from "@fuzzy-waddle/platform-game-sessions";
import {
  GameSaveKind,
  GameSaveScope,
  isRecordableReplayMatch,
  skirmishReplayStartTick,
  type ProbableWaffleGameInstanceData,
  ProbableWaffleGameInstanceType,
  type ProbableWaffleReplayCommandBatch,
  type GameCommandOutcome,
  type ProbableWaffleReplayData,
  type ProbableWaffleReplayKeyframe,
  type SaveGameRequest,
  SKIRMISH_REPLAY_COMPATIBILITY,
  SKIRMISH_REPLAY_FORMAT,
  SKIRMISH_REPLAY_KEYFRAME_INTERVAL_TICKS,
  SKIRMISH_REPLAY_MAX_KEYFRAMES
} from "@fuzzy-waddle/probable-waffle-protocol";
import { Subscription } from "rxjs";
import type { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import type GameProbableWaffleScene from "../../scenes/GameProbableWaffleScene";
import { GameSavePort } from "@fuzzy-waddle/probable-waffle-gameplay";
import { getSceneExternalComponent, getSceneService } from "../scene-component-helpers";
import { CommandBusService } from "../multiplayer/command-bus.service";
import { SimulationTickService } from "../simulation-tick.service";
import { SceneActorCreator } from "../scene-actor-creator";
import { buildReplayTickDigest } from "./replay-debug-tools";
import { GameOptionsService } from "../../../core/game-options.service";
import { captureWorldStateSnapshot } from "../../../data/capture-world-state-snapshot";

/** Records the scene's boot input and the command stream actually presented for application. */
export class ReplayRecorderService {
  private readonly subscriptions = new Subscription();
  private initialData?: ProbableWaffleGameInstanceData;
  private archiveSaveId?: string;
  private clock?: SimulationTickService;
  private readonly batches: ProbableWaffleReplayCommandBatch[] = [];
  private readonly outcomes: GameCommandOutcome[] = [];
  private readonly keyframes: ProbableWaffleReplayKeyframe[] = [];
  private readonly commandIds = new Set<string>();
  private lastKeyframeTick = 0;
  private lastRecordedTick = 0;
  private invalidated = false;

  constructor(
    private keyframeIntervalTicks = SKIRMISH_REPLAY_KEYFRAME_INTERVAL_TICKS,
    private readonly maxKeyframes = SKIRMISH_REPLAY_MAX_KEYFRAMES
  ) {}

  init(scene: ProbableWaffleScene, initialData: ProbableWaffleGameInstanceData): void {
    if ((scene as { isSpectator?: boolean }).isSpectator || !isRecordableReplayMatch(initialData)) return;
    const commandBus = getSceneService(scene, CommandBusService);
    this.clock = getSceneService(scene, SimulationTickService);
    if (!commandBus || !this.clock) throw new Error("Replay recording requires the command bus and clock");

    this.initialData = initialData;
    const startTick = skirmishReplayStartTick(initialData);
    this.lastKeyframeTick = startTick;
    this.lastRecordedTick = startTick;
    // Pending input restored by a live match is captured when applied. The viewer reads it from the stream.
    if (initialData.gameStateData) delete initialData.gameStateData.pendingCommandBatches;
    this.subscriptions.add(
      commandBus.commandBatch$.subscribe((batch) => {
        if (this.invalidated) return;
        this.batches.push(batch);
        for (const command of batch.commands) {
          if (command.execution) this.commandIds.add(command.execution.commandId);
        }
      })
    );
    this.subscriptions.add(
      commandBus.commandOutcome$.subscribe((outcome) => {
        if (!this.invalidated && outcome.kind !== "dispatched" && this.commandIds.has(outcome.commandId)) {
          this.outcomes.push(structuredClone(outcome));
        }
      })
    );
    this.subscriptions.add(
      this.clock.completedTick$.subscribe((tick) => {
        if (this.invalidated) return;
        if (tick > this.lastRecordedTick + 1) {
          // A mid-match reconnect snapshot fast-forwarded the clock, leaving a gap in the command stream.
          this.invalidated = true;
          return;
        }
        this.lastRecordedTick = tick;
        if (this.keyframeIntervalTicks > 0 && tick - this.lastKeyframeTick >= this.keyframeIntervalTicks) {
          this.captureKeyframe(scene, tick);
        }
      })
    );

    const savePort = getSceneExternalComponent(scene, GameSavePort);
    const autoSave = getSceneExternalComponent(scene, GameOptionsService)?.gameSettings.automaticallySaveReplays;
    this.subscriptions.add(
      scene.onShutdown.subscribe(() => {
        const archive = autoSave && savePort ? this.captureArchive() : undefined;
        this.destroy();
        if (autoSave && savePort && archive) {
          void savePort.save(archive).catch((error: unknown) => console.error("Unable to save Skirmish replay", error));
        }
      })
    );
  }

  /** Captures a detached replay through the current tick, including time after the last command. */
  captureArchive(): SaveGameRequest | undefined {
    if (this.invalidated || !this.initialData || !this.clock) return undefined;
    const endTick = this.clock.currentTick;
    const startTick = skirmishReplayStartTick(this.initialData);
    if (endTick <= startTick || endTick > this.lastRecordedTick) return undefined;
    const data = structuredClone(this.initialData);
    const metadata = data.gameInstanceMetadataData;
    if (!metadata) return undefined;
    this.archiveSaveId ??= crypto.randomUUID?.();
    const commands = structuredClone(this.batches);
    const batchesByTick = new Map<number, ProbableWaffleReplayCommandBatch[]>();
    for (const batch of commands) {
      const tickBatches = batchesByTick.get(batch.tick) ?? [];
      tickBatches.push(batch);
      batchesByTick.set(batch.tick, tickBatches);
    }
    const replayData: ProbableWaffleReplayData = {
      version: SKIRMISH_REPLAY_FORMAT,
      compatibilityVersion: SKIRMISH_REPLAY_COMPATIBILITY,
      seed: metadata.rndSeed,
      mapId: data.gameModeData?.map,
      players: (data.players ?? []).flatMap((player) => {
        const controller = player.playerControllerData;
        const definition = controller?.playerDefinition;
        return definition
          ? [
              {
                playerNumber: definition.player.playerNumber,
                playerName: definition.player.playerName,
                userId: controller.userId
              }
            ]
          : [];
      }),
      endTick,
      commands,
      commandOutcomes: structuredClone(this.outcomes),
      keyframes: structuredClone(this.keyframes.filter((keyframe) => keyframe.tick <= endTick)),
      randomInitialState: data.gameStateData?.randomState,
      debugData: {
        tickDigests: [...batchesByTick].map(([tick, batches]) => buildReplayTickDigest(tick, batches, true)),
        desyncDiagnostics: []
      }
    };
    metadata.type = ProbableWaffleGameInstanceType.Replay;
    metadata.updatedOn = new Date();
    metadata.sessionState = GameSessionState.InProgress;
    metadata.startOptions = { ...metadata.startOptions, replayData };

    return {
      scope: GameSaveScope.Skirmish,
      kind: GameSaveKind.Archive,
      replayArchiveSaveId: this.archiveSaveId,
      name: `${metadata.name} Replay`,
      gameInstanceData: data,
      thumbnail: ""
    };
  }

  private captureKeyframe(scene: ProbableWaffleScene, tick: number): void {
    if (!getSceneService(scene, SceneActorCreator)) return;
    try {
      const snapshot = captureWorldStateSnapshot(scene as GameProbableWaffleScene);
      const gameStateData = snapshot.gameStateData;
      if (!gameStateData) return;
      delete gameStateData.pendingCommandBatches;
      gameStateData.simulationTick = tick;
      this.keyframes.push({
        tick,
        gameStateData,
        players: snapshot.players ?? []
      });
      this.lastKeyframeTick = tick;
      if (this.maxKeyframes >= 2 && this.keyframes.length >= this.maxKeyframes) {
        const thinned = this.keyframes.filter((_entry, index) => index % 2 === 1);
        this.keyframes.length = 0;
        this.keyframes.push(...thinned);
        this.keyframeIntervalTicks *= 2;
      }
    } catch (error) {
      console.error("Unable to capture Skirmish replay keyframe", error);
    }
  }

  destroy(): void {
    this.subscriptions.unsubscribe();
  }
}
