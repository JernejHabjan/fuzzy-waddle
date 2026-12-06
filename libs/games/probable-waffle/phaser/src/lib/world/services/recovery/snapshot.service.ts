import Phaser from "phaser";
import type { Subscription } from "rxjs";
import { filter } from "rxjs";
import { getSceneService, getSceneSystem } from "../scene-component-helpers";
import { AiPlayerHandler } from "../../../player/ai-controller/commands/ai-player-handler";
import { SimulationTickService } from "../simulation-tick.service";
import { ActorIndexSystem } from "../ActorIndexSystem";
import { ActorManager } from "../../../data/actor-manager";
import { getCommunicator } from "../../../data/scene-data";
import type {
  ActorDefinition,
  ProbableWaffleSnapshotData,
  ProbableWaffleSnapshotResponseEvent
} from "@fuzzy-waddle/probable-waffle-protocol";
import type { UserId } from "@fuzzy-waddle/platform-game-sessions";
import type { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { CancelableSimDelay } from "../simulation-time";
import { createMultiplayerClientLogger } from "../multiplayer/multiplayer-client-logger";
import { RandomService } from "../random.service";
import { CommandBusService } from "../multiplayer/command-bus.service";
import { SummonExpiryService } from "../../../entity/systems/summon-expiry.service";
import { AoeZoneManager } from "../../../entity/systems/aoe-zone-manager";
import { TechTreeService } from "../../../data/tech-tree/tech-tree.service";

/** Documents the following declaration and its compatibility contract. */
const SNAPSHOT_REFRESH_INTERVAL_MS = 60_000;

/**
 * Manages full-simulation snapshots used for:
 *   - Reconnect catch-up
 *   - Late-join spectator catch-up
 *
 * Only the host captures snapshots. The host keeps a low-frequency cached
 * snapshot for reconnect readiness, then captures again immediately before
 * responding so the payload reflects the current authoritative tick.
 *
 * Serialisation delegates entirely to the existing `ActorManager.getActorDefinitionFromActor`
 * path — the same mechanism used by SaveGame/LoadGame — so no custom serialisation
 * code is needed per component.
 */
export class SnapshotService {
  private latestSnapshot: ProbableWaffleSnapshotData | null = null;
  private refreshHandle?: ReturnType<typeof setInterval>;
  private initialCaptureDelay?: CancelableSimDelay;
  private requestSub?: Subscription;
  private shutdownScene?: ProbableWaffleScene;
  private readonly onSceneShutdown = () => this.destroy();
  private readonly logger = createMultiplayerClientLogger("SnapshotService");

  /**
   * Starts the host-owned snapshot service only when multiplayer transport supports it.
   * A warm periodic snapshot reduces reconnect latency, while every request refreshes
   * immediately before responding so correction/catch-up clients receive the current
   * authoritative tick rather than a stale cache entry.
   *
   * @see {@link captureSnapshot} for serialization ownership.
   * @see {@link ReconnectService} for the requesting client lifecycle.
   */
  init(scene: ProbableWaffleScene, hostMigrationConfirmed = false): void {
    // Only the host generates and serves snapshots.
    if (!scene.isHost && !hostMigrationConfirmed) {
      return;
    }
    if (this.refreshHandle !== undefined || this.requestSub) return;

    const communicator = getCommunicator(scene);
    if (!communicator.snapshotRequested) {
      // Single-player — no snapshot exchange needed.
      return;
    }

    // Periodic refresh keeps a warm snapshot available without serializing the
    // full actor graph every tick. On-demand responses still refresh first.
    this.refreshHandle = setInterval(() => {
      this.captureSnapshot(scene);
    }, SNAPSHOT_REFRESH_INTERVAL_MS);

    // Immediately take the first snapshot once the scene is running.
    // A small delay lets all actors finish spawning and registering.
    this.initialCaptureDelay = new CancelableSimDelay(scene, 500, () => {
      this.captureSnapshot(scene);
    });

    // Serve the latest snapshot to any client that requests one.
    this.requestSub = communicator.snapshotRequested.on
      .pipe(
        // Ignore own echo (host sent nothing, but guard it anyway).
        filter((e) => e.emitterUserId !== scene.userId)
      )
      .subscribe((e) => {
        if (!e.emitterUserId) {
          return;
        }
        this.sendSnapshot(
          scene,
          e.emitterUserId,
          e.reason === "desync-correction"
            ? "desync-correction"
            : e.reason === "spectator-catch-up"
              ? "spectator-catch-up"
              : "reconnect"
        );
      });

    this.shutdownScene = scene;
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.onSceneShutdown);
  }

  /** Documents the get latest snapshot member and its declared contract at this boundary. */
  getLatestSnapshot(): ProbableWaffleSnapshotData | null {
    return this.latestSnapshot;
  }

  /**
   * Serialise the full simulation state into a portable blob.
   * Does NOT mutate `gameState.data.actors` — it builds a fresh array.
   */
  captureSnapshot(scene: ProbableWaffleScene): void {
    const tick = getSceneService(scene, SimulationTickService)?.currentTick ?? 0;

    // --- Actors ---
    const actorIndex = getSceneService(scene, ActorIndexSystem);
    const actors: ActorDefinition[] = [];
    const allActors = actorIndex?.getAllIdActors() ?? [];
    for (const actor of allActors) {
      const def = ActorManager.getActorDefinitionFromActor(actor);
      if (def) {
        // Visibility and selection are local presentation state, not simulation state.
        if (def.vision) delete def.vision.visibilityByCurrentPlayer;
        delete def.selected;
        actors.push(def);
      }
    }

    // --- Player states ---
    // Deep-clone each player's state data so the snapshot is immutable.
    const playerStates: ProbableWaffleSnapshotData["playerStates"] = {};
    const playerSelectionGroups: NonNullable<ProbableWaffleSnapshotData["playerSelectionGroups"]> = {};
    for (const player of scene.players) {
      const num = player.playerNumber;
      if (num !== undefined) {
        playerStates[num] = structuredClone(player.playerState.data);
        const ai = getSceneSystem(scene, AiPlayerHandler)?.getAiPlayerController(num);
        if (ai) playerStates[num].aiBehaviorTreeState = structuredClone(ai.getSaveState());
        playerSelectionGroups[num] = structuredClone(player.playerController.data.selectionGroups ?? []);
      }
    }

    // --- Research ---
    const rawResearch = scene.baseGameData.gameInstance.gameState?.data.playerResearch;
    const liveResearch = getSceneService(scene, TechTreeService)?.getResearchData();
    const playerResearch = liveResearch
      ? Object.fromEntries([...liveResearch].map(([owner, types]) => [owner, [...types]]))
      : rawResearch
        ? structuredClone(rawResearch)
        : undefined;
    const rawCampaignMission = scene.baseGameData.gameInstance.gameState?.data.campaignMission;
    const gameState = scene.baseGameData.gameInstance.gameState?.data;
    const scoreData = gameState?.scoreData ? structuredClone([...gameState.scoreData.entries()]) : undefined;
    const scoreSnapshots = gameState?.scoreSnapshots?.map((snapshot) => ({
      timestamp: snapshot.timestamp,
      playerScores: structuredClone([...snapshot.playerScores.entries()])
    }));
    const campaignMission = rawCampaignMission ? structuredClone(rawCampaignMission) : undefined;
    const randomState = getSceneService(scene, RandomService)?.getState();
    const commandAuthority = getSceneService(scene, CommandBusService)?.getAuthorityState();
    const summonExpiries = getSceneService(scene, SummonExpiryService)?.getData();
    const aoeZones = getSceneService(scene, AoeZoneManager)?.getData();

    this.latestSnapshot = {
      tick,
      actors,
      playerStates,
      scoreData,
      scoreSnapshots,
      playerSelectionGroups,
      playerResearch,
      campaignMission,
      randomState,
      commandAuthority,
      summonExpiries,
      aoeZones
    } satisfies ProbableWaffleSnapshotData;
  }

  sendSnapshot(
    scene: ProbableWaffleScene,
    targetUserId: UserId,
    reason: "reconnect" | "spectator-catch-up" | "spectator-final" | "desync-correction"
  ): void {
    // Reconnect/spectator catch-up must reflect the host's current sim state, not the
    // last periodic checkpoint, otherwise recent commands would be lost on restore.
    // This is intentionally on-demand rather than every tick to avoid making full
    // actor serialization part of the steady-state multiplayer hot path.
    this.captureSnapshot(scene);

    if (!this.latestSnapshot) {
      this.logger.warn("[SnapshotService] Could not build snapshot for requesting client.");
      return;
    }

    const communicator = getCommunicator(scene);
    communicator.snapshotResponse?.send({
      gameInstanceId: scene.gameInstanceId,
      emitterUserId: scene.userId,
      targetUserId,
      reason,
      snapshot: this.latestSnapshot
    } satisfies ProbableWaffleSnapshotResponseEvent);
  }

  destroy(): void {
    this.shutdownScene?.events.off(Phaser.Scenes.Events.SHUTDOWN, this.onSceneShutdown);
    this.shutdownScene = undefined;
    this.initialCaptureDelay?.remove();
    this.initialCaptureDelay = undefined;
    if (this.refreshHandle !== undefined) {
      clearInterval(this.refreshHandle);
      this.refreshHandle = undefined;
    }
    this.requestSub?.unsubscribe();
    this.requestSub = undefined;
    this.latestSnapshot = null;
  }
}
