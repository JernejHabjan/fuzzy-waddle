import Phaser from "phaser";
import { filter, type Subscription } from "rxjs";
import type { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import {
  getCommunicator,
  sanitizeOwnedActorIds,
  setSnapshotApplyInProgress,
  setSnapshotApplySuppressedUntilTick
} from "../../../data/scene-data";
import { getSceneComponent, getSceneService } from "../scene-component-helpers";
import { CommandBusService } from "../multiplayer/command-bus.service";
import { SimulationPauseReason, SimulationTickService } from "../simulation-tick.service";
import { RandomService } from "../random.service";
import { ActorIndexSystem } from "../ActorIndexSystem";
import { SceneActorCreator } from "../scene-actor-creator";
import { SelectionGroupsComponent } from "../../../player/human-controller/selection-groups.component";
import { getActorComponent } from "../../../data/actor-component";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { getGameObjectLogicalTransform } from "../../../data/game-object-helper";
import { ActorManager } from "../../../data/actor-manager";
import { applyActorDefinitionToActor } from "../../../data/actor-data";
import {
  type ActorDefinition,
  ConstructionStateEnum,
  ProbableWaffleGatewayEvent,
  type ProbableWaffleInstanceReseedRequiredEvent,
  type ProbableWaffleSnapshotResponseEvent,
  type ProbableWaffleWebsocketRoomEvent
} from "@fuzzy-waddle/probable-waffle-protocol";
import { GameSessionState, type PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import { ProbableWaffleSceneEventName } from "./probable-waffle-scene-events";
import { createMultiplayerClientLogger } from "../multiplayer/multiplayer-client-logger";
import { getNgxSocketIoRawSocket, type NgxSocketIoRawSocket } from "../../../core/ngx-socket-io-access";
import { SummonExpiryService } from "../../../entity/systems/summon-expiry.service";
import { AoeZoneManager } from "../../../entity/systems/aoe-zone-manager";
import { MovementOccupancyService } from "../movement-occupancy.service";
import { getActorSystem } from "../../../data/actor-system";
import { FogOfWarComponent } from "../../tilemap/fog-of-war.component";
import { MovementSystem } from "../../../entity/systems/movement.system";

/**
 * Handles the reconnect flow for a client that drops and rejoins mid-game.
 *
 * On `init()` this service:
 *  - Subscribes to `snapshot-response` from the host.
 *  - Hooks into the Socket.IO `connect` event so if the socket reconnects
 *    (network drop / brief disconnection), it re-joins the game room and
 *    requests a full snapshot from the host.
 *
 * The `player-disconnected` and `player-reconnected` events emitted by the
 * server arrive through the normal TwoWayCommunicator channels and are
 * consumed by other clients to pause/resume the simulation (future: step 15).
 * For now they are logged.
 *
 * Single-player: all communicators are undefined → this service is a no-op.
 */
export class ReconnectService {
  private readonly logger = createMultiplayerClientLogger("Reconnect");
  private snapshotSub?: Subscription;
  private socketConnectHandler?: () => void;
  private socketDisconnectHandler?: (reason: string) => void;
  private instanceReseedRequiredSub?: Subscription;
  private hostMigrationSub?: Subscription;
  private hostMigrationRetry?: ReturnType<typeof setTimeout>;
  /** Documents the raw socket member and its declared contract at this boundary. */
  private rawSocket?: NgxSocketIoRawSocket;
  private awaitingReconnect = false;
  private reseedSent = false;
  private spectatorSnapshotPending = false;
  private spectatorSnapshotTimeout?: ReturnType<typeof setTimeout>;

  private cancelCorrectionWait?: () => void;
  private lastCorrection?: { host: string; tick: number };

  /**
   * Installs reconnect/recovery listeners and coordinates the pause/request lifecycle.
   * It ensures a reconnect snapshot is requested and applied through one owner so concurrent transport events cannot resume a partially recovered scene.
   */
  init(scene: ProbableWaffleScene): void {
    const communicator = getCommunicator(scene);
    if (!communicator.snapshotRequested || !communicator.snapshotResponse) {
      // Single-player — nothing to do.
      return;
    }

    // Receive snapshot responses.  The host's SnapshotService echoes the snapshot
    // back to all clients; only the one that actually requested it should apply it.
    // We gate on whether we are NOT the host — hosts serve, non-hosts apply.
    // Gateway now routes snapshot responses directly to targetUserId, but this
    // guard is intentionally kept for compatibility with older relay behavior.
    if (!scene.isHost) {
      this.snapshotSub = communicator.snapshotResponse.on.subscribe((e: ProbableWaffleSnapshotResponseEvent) => {
        if (e.targetUserId !== scene.userId || e.gameInstanceId !== scene.gameInstanceId) {
          return;
        }
        const metadata = scene.baseGameData.gameInstance.gameInstanceMetadata.data;
        const hostId = metadata.currentHostUserId ?? metadata.createdBy;
        if (scene.isHost || e.emitterUserId !== hostId) return;
        if (scene.isSpectator) {
          if (e.reason === "spectator-final" && e.emitterUserId === hostId) {
            this.restoreScores(scene, e);
            return;
          }
          if (!this.spectatorSnapshotPending || e.reason !== "spectator-catch-up" || e.emitterUserId !== hostId) return;
        }
        if (e.reason === "desync-correction" && !this.acceptCorrection(scene, e)) return;
        try {
          this.applySnapshot(scene, e);
        } catch (error) {
          this.logger.error("[Reconnect] Snapshot restore failed.", error);
          if (!scene.isSpectator) throw error;
          if (scene.isSpectator) {
            this.spectatorSnapshotPending = false;
            if (this.spectatorSnapshotTimeout) clearTimeout(this.spectatorSnapshotTimeout);
            this.spectatorSnapshotTimeout = undefined;
            scene.communicator.utilityEvents.emit({ name: "spectator-catch-up-failed" });
          }
        }
      });

      if (
        scene.isSpectator &&
        (scene.baseGameData.gameInstance.gameInstanceMetadata.data.sessionState === GameSessionState.StartingTheGame ||
          scene.baseGameData.gameInstance.gameInstanceMetadata.data.sessionState === GameSessionState.InProgress)
      ) {
        this.requestSnapshot(scene, "spectator catch-up");
      }
    }

    this.instanceReseedRequiredSub = communicator.instanceReseedRequired?.on
      .pipe(filter((event: ProbableWaffleInstanceReseedRequiredEvent) => event.reason === "missing-game-instance"))
      .subscribe(() => this.handleInstanceReseedRequired(scene));

    this.hostMigrationSub = communicator.hostMigrated?.on.subscribe(() => {
      this.cancelCorrectionWait?.();
      this.lastCorrection = undefined;
      if (!scene.isSpectator || !this.spectatorSnapshotPending) return;
      if (this.hostMigrationRetry) clearTimeout(this.hostMigrationRetry);
      this.hostMigrationRetry = setTimeout(() => {
        this.hostMigrationRetry = undefined;
        if (this.spectatorSnapshotPending) this.requestSnapshot(scene, "spectator catch-up");
      }, 500);
    });

    // Hook into socket reconnect so we can re-join the room and catch up.
    const socket = communicator.activeSocket;
    if (socket) {
      this.socketConnectHandler = () => {
        // `connect` fires both on initial connection AND on reconnect; ignore
        // the very first connect (the game scene is not running yet at that point).
        // By the time this service is init-ed, the first connect already happened,
        // so any subsequent `connect` event is a reconnect.
        this.onSocketReconnect(scene);
      };
      this.socketDisconnectHandler = (reason: string) => {
        this.onSocketDisconnect(scene, reason);
      };
      const rawSocket = getNgxSocketIoRawSocket(socket);
      if (rawSocket) {
        this.rawSocket = rawSocket;
        rawSocket.on("connect", this.socketConnectHandler);
        rawSocket.on("disconnect", this.socketDisconnectHandler);
      }
    }

    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.destroy());
  }

  private onSocketReconnect(scene: ProbableWaffleScene): void {
    if (!this.awaitingReconnect) {
      return;
    }
    this.awaitingReconnect = false;
    this.logger.info("[Reconnect] Socket reconnected — re-joining room and requesting snapshot from host.");

    // Re-join the socket.io room with the new socket ID.
    getCommunicator(scene).activeSocket?.emit(ProbableWaffleGatewayEvent.ProbableWaffleWebsocketRoom, {
      gameInstanceId: scene.gameInstanceId,
      type: "join"
    } satisfies ProbableWaffleWebsocketRoomEvent);

    if (scene.isHost) {
      // Host is authoritative and does not consume snapshot responses, so reconnect
      // should resume immediately after room rejoin. Also push a reseed payload to
      // restore server-side in-memory instance after backend restart.
      this.sendInstanceReseedPayload(scene);
      scene.events.emit(ProbableWaffleSceneEventName.ReconnectSnapshotApplied, {
        reason: "reconnect"
      });
      return;
    }

    this.requestSnapshot(scene, "reconnect");
  }

  /**
   * Handles server "instance missing" signal after backend restart.
   *
   * The goal is to restore authoritative server-side state first, then request a fresh snapshot.
   */
  private handleInstanceReseedRequired(scene: ProbableWaffleScene): void {
    if (!scene.isHost) {
      this.logger.warn(
        "[Reconnect] Server requested reseed on non-host client. Waiting for host reseed before requesting snapshot."
      );
      return;
    }
    if (this.reseedSent || !this.sendInstanceReseedPayload(scene)) {
      return;
    }

    this.logger.warn("[Reconnect] Server requested instance reseed. Sending current game instance payload.");
    this.requestSnapshot(scene, "reconnect");
  }

  /** Documents the send instance reseed payload member and its declared contract at this boundary. */
  private sendInstanceReseedPayload(scene: ProbableWaffleScene): boolean {
    const communicator = getCommunicator(scene);
    if (!communicator.instanceReseed) {
      return false;
    }
    this.reseedSent = true;
    communicator.instanceReseed.sendToServer({
      gameInstanceId: scene.gameInstanceId,
      emitterUserId: scene.userId,
      gameInstanceData: structuredClone(scene.baseGameData.gameInstance.data)
    });
    return true;
  }

  private requestSnapshot(scene: ProbableWaffleScene, reason: string): void {
    const communicator = getCommunicator(scene);
    if (!communicator.snapshotRequested) return;

    this.logger.info(`[Reconnect] Requesting host snapshot for ${reason}.`);

    if (scene.isSpectator) {
      this.spectatorSnapshotPending = true;
      getSceneService(scene, SimulationTickService)?.pauseTick(SimulationPauseReason.SnapshotRestore);
      if (this.spectatorSnapshotTimeout) clearTimeout(this.spectatorSnapshotTimeout);
      this.spectatorSnapshotTimeout = setTimeout(() => {
        this.spectatorSnapshotPending = false;
        scene.communicator.utilityEvents.emit({ name: "spectator-catch-up-failed" });
      }, 15000);
    }

    communicator.snapshotRequested.send({
      gameInstanceId: scene.gameInstanceId,
      emitterUserId: scene.userId,
      reason: scene.isSpectator ? "spectator-catch-up" : reason === "desync-correction" ? reason : "reconnect"
    });
  }

  private onSocketDisconnect(scene: ProbableWaffleScene, reason: string): void {
    if (!this.shouldHandleReconnectFlow(scene)) {
      // Ignore disconnects during pre-game startup/lobby transitions.
      // Those reconnects should not force a snapshot restore because simulation
      // has not started yet and a fresh startup seed/metadata sync is sufficient.
      return;
    }
    this.awaitingReconnect = true;
    scene.events.emit(ProbableWaffleSceneEventName.LocalConnectionLost, {
      playerNumber: scene.playerOrNull?.playerNumber,
      reason
    });
  }

  /**
   * Restricts reconnect snapshot flow to active gameplay phases.
   * This avoids unnecessary startup snapshot restores while players are still
   * joining/loading and no in-progress simulation state needs correction.
   */
  private shouldHandleReconnectFlow(scene: ProbableWaffleScene): boolean {
    const sessionState = scene.baseGameData.gameInstance.gameInstanceMetadata.data.sessionState;
    return sessionState === GameSessionState.InProgress || sessionState === GameSessionState.ToScoreScreen;
  }

  /** Hold the guest at a completed tick while the host captures an applicable correction. */
  private acceptCorrection(scene: ProbableWaffleScene, response: ProbableWaffleSnapshotResponseEvent): boolean {
    const { tick } = response.snapshot;
    const host = response.emitterUserId;
    if (!host || !Number.isSafeInteger(tick) || tick < 0) return false;
    if (this.lastCorrection?.host === host && tick <= this.lastCorrection.tick) return false;
    const clock = getSceneService(scene, SimulationTickService);
    if (clock && tick < clock.currentTick) {
      if (!this.cancelCorrectionWait) {
        this.logger.warn(
          `[Reconnect] Correction tick ${tick} is behind local tick ${clock.currentTick}. Requesting a fresh snapshot.`
        );
        clock.pauseTick(SimulationPauseReason.Desync);
        // The first reply can still predate the held tick if the host is catching up.
        const retry = setInterval(() => this.requestSnapshot(scene, "desync-correction"), 500);
        const timeout = setTimeout(() => {
          this.logger.warn("[Reconnect] Timed out waiting for an applicable correction.");
          this.cancelCorrectionWait?.();
        }, 3000);
        this.cancelCorrectionWait = () => {
          clearInterval(retry);
          clearTimeout(timeout);
          this.cancelCorrectionWait = undefined;
          clock.resumeTick(SimulationPauseReason.Desync);
        };
        this.requestSnapshot(scene, "desync-correction");
      }
      return false;
    }
    return true;
  }

  /**
   * Applies an authoritative reconnect snapshot in restore order: pause simulation,
   * replace synchronized state, rebuild scene projections, then release only the pause
   * reasons owned by recovery. Campaign state is restored before mission triggers resume
   * so reconnect cannot replay entry actions or consume events against stale references.
   *
   * ```text
   * transport snapshot -> pause -> replace state -> rebuild actors/indexes -> campaign restore -> resume
   * ```
   *
   * @see {@link CampaignRestoreCoordinator} for campaign-specific compatibility and
   * resource restoration after the scene state has been replaced.
   */
  private applySnapshot(scene: ProbableWaffleScene, response: ProbableWaffleSnapshotResponseEvent): void {
    const snapshot = response.snapshot;
    const simTick = getSceneService(scene, SimulationTickService);
    const actorIndex = getSceneService(scene, ActorIndexSystem);
    const commandBus = getSceneService(scene, CommandBusService);
    const creator = getSceneService(scene, SceneActorCreator);
    // Use a distinct reason so this pause does not collide with the reconnect
    // dialog pause, which has independent lifetime.
    const pauseReason =
      response.reason === "desync-correction"
        ? SimulationPauseReason.DesyncCorrection
        : SimulationPauseReason.SnapshotRestore;

    if (!actorIndex || !creator) {
      this.logger.error("[Reconnect] Required services not available; cannot apply snapshot.");
      return;
    }

    this.logger.info(
      `[Reconnect] Applying snapshot at tick ${snapshot.tick}. Actors: ${snapshot.actors.length}. ` +
        `Buffered tail batches: ${response.commandTail?.length ?? 0}. Reason: ${response.reason ?? "reconnect"}`
    );

    simTick?.pauseTick(pauseReason);
    setSnapshotApplyInProgress(scene, true);

    try {
      const snapshotActorIds = new Set(
        snapshot.actors.map((actor) => actor.id?.id).filter((actorId): actorId is string => !!actorId)
      );
      const snapshotActorById = new Map(
        snapshot.actors
          .filter((actor): actor is ActorDefinition & { id: { id: string } } => !!actor.id?.id)
          .map((actor) => [actor.id.id, actor])
      );

      const currentActors = [...actorIndex.getAllIdActors()];
      const localPlayer = scene.playerOrNull;
      const correction = response.reason === "desync-correction";
      const localSelection = correction ? localPlayer?.getSelection().slice() : undefined;
      const localGroups = correction ? structuredClone(localPlayer?.playerController.data.selectionGroups) : undefined;

      // Tick-dependent actor setters must see the same clock as the snapshot data.
      simTick?.fastForwardTo(snapshot.tick);
      if (!correction || !this.applyActorSnapshotInPlace(currentActors, snapshotActorById)) {
        this.rebuildActorsFromSnapshot(
          actorIndex,
          creator,
          currentActors,
          snapshot.actors,
          snapshotActorIds,
          snapshotActorById,
          response.reason ?? "reconnect"
        );
      }

      // Apply all claims together so swapped destinations do not conflict with stale local reservations.
      getSceneService(scene, MovementOccupancyService)?.restoreAirDestinations(snapshot.actors as ActorDefinition[]);
      for (const actor of actorIndex.getAllIdActors()) {
        getActorSystem(actor, MovementSystem)?.rebindAirReservationAfterSnapshot();
      }

      // Restore per-player state data (resources, housing, summary, selection).
      for (const [playerNumberStr, stateData] of Object.entries(snapshot.playerStates)) {
        const playerNumber = Number(playerNumberStr) as PlayerNumber;
        const player = scene.baseGameData.gameInstance.getPlayerByNumber(playerNumber);
        if (player) {
          Object.assign(player.playerState.data, stateData);
        }
      }

      // Restore mirrored control groups and repopulate the live local hotkey component.
      for (const [playerNumberStr, selectionGroups] of Object.entries(snapshot.playerSelectionGroups ?? {})) {
        const playerNumber = Number(playerNumberStr) as PlayerNumber;
        const player = scene.baseGameData.gameInstance.getPlayerByNumber(playerNumber);
        if (!player) {
          continue;
        }

        if (correction && playerNumber === localPlayer?.playerNumber) continue;
        player.playerController.data.selectionGroups = structuredClone(selectionGroups);
        if (playerNumber === scene.playerOrNull?.playerNumber) {
          getSceneComponent(scene, SelectionGroupsComponent)?.setGroups(selectionGroups);
        }
      }

      // Restore research state.
      if (snapshot.playerResearch) {
        const gameStateData = scene.baseGameData.gameInstance.gameState?.data;
        if (gameStateData) {
          gameStateData.playerResearch = snapshot.playerResearch;
        }
      }

      // Restore the authoritative mission state before the director observes the snapshot-applied event.
      const gameStateData = scene.baseGameData.gameInstance.gameState?.data;
      this.restoreScores(scene, response);
      if (snapshot.randomState) {
        getSceneService(scene, RandomService)?.restoreState(snapshot.randomState);
        if (gameStateData) gameStateData.randomState = structuredClone(snapshot.randomState);
      } else if (snapshot.campaignMission) {
        throw new Error("Campaign reconnect snapshot is missing deterministic random state");
      }

      if (gameStateData) {
        gameStateData.campaignMission = snapshot.campaignMission
          ? structuredClone(snapshot.campaignMission)
          : undefined;
        gameStateData.commandAuthority = snapshot.commandAuthority
          ? structuredClone(snapshot.commandAuthority)
          : undefined;
        gameStateData.summonExpiries = structuredClone(snapshot.summonExpiries ?? []);
        gameStateData.aoeZones = structuredClone(snapshot.aoeZones ?? []);
      }
      getSceneService(scene, SummonExpiryService)?.setData(snapshot.summonExpiries ?? []);
      getSceneService(scene, AoeZoneManager)?.setData(snapshot.aoeZones ?? []);

      getSceneComponent(scene, FogOfWarComponent)?.refreshAfterSnapshot();
      const localPlayerNumber = localPlayer?.playerNumber;
      if (localPlayerNumber !== undefined && localSelection) {
        getCommunicator(scene).playerChanged?.sendLocally({
          property: "selection.set",
          gameInstanceId: scene.gameInstanceId,
          emitterUserId: scene.userId,
          data: {
            playerNumber: localPlayerNumber,
            playerStateData: { selection: sanitizeOwnedActorIds(scene, localSelection, localPlayerNumber) }
          }
        });
        if (localGroups) {
          const groups = localGroups.map((group) => ({
            ...group,
            actorIds: sanitizeOwnedActorIds(scene, group.actorIds, localPlayerNumber)
          }));
          getSceneComponent(scene, SelectionGroupsComponent)?.setGroups(groups);
        }
      }

      // Restore command continuations before releasing the simulation barrier.
      commandBus?.resetAfterSnapshot(
        snapshot.tick,
        (response.commandTail ?? []).map((batch) => ({
          tick: batch.tick,
          playerNumber: batch.playerNumber,
          commands: batch.commands
        })),
        snapshot.commandAuthority
      );

      simTick?.resumeTick(pauseReason);
      if (scene.isSpectator && response.reason === "spectator-catch-up") {
        this.spectatorSnapshotPending = false;
        if (this.spectatorSnapshotTimeout) clearTimeout(this.spectatorSnapshotTimeout);
        this.spectatorSnapshotTimeout = undefined;
      }
      if (response.reason === "desync-correction") {
        if (response.emitterUserId) this.lastCorrection = { host: response.emitterUserId, tick: snapshot.tick };
        this.cancelCorrectionWait?.();
      }

      if (response.reason === "desync-correction") {
        this.logger.warn(`[DESYNC] Applied host correction snapshot at tick ${snapshot.tick}.`);
      }
      this.reseedSent = false;
      scene.events.emit(ProbableWaffleSceneEventName.ReconnectSnapshotApplied, {
        reason: response.reason,
        tick: snapshot.tick
      });
      // Suppress "late registration" diagnostics briefly after snapshot rebuild.
      setSnapshotApplySuppressedUntilTick(scene, snapshot.tick + 5);
      this.logger.info("[Reconnect] Snapshot applied. Simulation resumed.");
    } finally {
      setSnapshotApplyInProgress(scene, false);
    }
  }

  private restoreScores(scene: ProbableWaffleScene, response: ProbableWaffleSnapshotResponseEvent): void {
    const state = scene.baseGameData.gameInstance.gameState?.data;
    if (!state) return;
    if (response.snapshot.scoreData) state.scoreData = new Map(response.snapshot.scoreData);
    if (response.snapshot.scoreSnapshots) {
      state.scoreSnapshots = response.snapshot.scoreSnapshots.map((entry) => ({
        timestamp: entry.timestamp,
        playerScores: new Map(entry.playerScores)
      }));
    }
  }

  /**
   * Desync correction updates only actors that differ from the host snapshot.
   * This avoids the visible twitch caused by destroying and rebuilding the whole scene.
   */
  private applyActorSnapshotInPlace(
    currentActors: readonly Phaser.GameObjects.GameObject[],
    snapshotById: ReadonlyMap<string, ActorDefinition>
  ): boolean {
    if (currentActors.length !== snapshotById.size) return false;
    const ids = new Set<string>();
    const updates: Array<{ actor: Phaser.GameObjects.GameObject; before: ActorDefinition; after: ActorDefinition }> =
      [];
    for (const actor of currentActors) {
      const before = ActorManager.getActorDefinitionFromActor(actor);
      const id = before?.id?.id;
      const after = id ? snapshotById.get(id) : undefined;
      if (!id || ids.has(id) || !before || !after || before.name !== after.name) return false;
      const isFinished = (definition: ActorDefinition) =>
        (definition.constructionSite?.state ?? ConstructionStateEnum.Finished) === ConstructionStateEnum.Finished;
      if (isFinished(before) !== isFinished(after)) return false;
      ids.add(id);
      // The snapshot includes simulation state only. Cosmetic differences are not updates.
      delete before.selected;
      if (before.vision) delete before.vision.visibilityByCurrentPlayer;
      if (JSON.stringify(before) !== JSON.stringify(after)) updates.push({ actor, before, after });
    }

    // Decide whether a rebuild is needed before creating or destroying any object.
    for (const { actor, before, after } of updates) {
      if (
        JSON.stringify(before.representable) !== JSON.stringify(after.representable) ||
        JSON.stringify(before.blackboard) !== JSON.stringify(after.blackboard)
      ) {
        getActorSystem(actor, MovementSystem)?.cancelMovement();
      }
      applyActorDefinitionToActor(actor, after);
    }
    return true;
  }

  /**
   * Rebuilds the live scene from the authoritative snapshot when correction crosses
   * an identity/lifecycle boundary. Command-tail replay can recover timing, but it
   * cannot safely recover stale object references from a structurally divergent scene.
   */
  private rebuildActorsFromSnapshot(
    actorIndex: ActorIndexSystem,
    creator: SceneActorCreator,
    currentActors: readonly Phaser.GameObjects.GameObject[],
    snapshotActors: readonly ActorDefinition[],
    snapshotActorIds: ReadonlySet<string>,
    snapshotActorById: ReadonlyMap<string, ActorDefinition & { id: { id: string } }>,
    reason: string
  ): void {
    const removedActorDiagnostics = currentActors
      .map((actor) => {
        const id = getActorComponent(actor, IdComponent)?.id;
        if (!id || snapshotActorIds.has(id)) {
          return undefined;
        }
        const owner = getActorComponent(actor, OwnerComponent)?.getOwner();
        const logicalTransform = getGameObjectLogicalTransform(actor);
        return {
          id,
          name: actor.name,
          owner,
          x: logicalTransform ? Math.round(logicalTransform.x) : undefined,
          y: logicalTransform ? Math.round(logicalTransform.y) : undefined,
          z: logicalTransform ? Math.round(logicalTransform.z) : undefined
        };
      })
      .filter((diagnostic) => diagnostic !== undefined);
    if (removedActorDiagnostics.length > 0) {
      this.logger.warn(
        `[Reconnect] Snapshot ${reason} will remove ${removedActorDiagnostics.length} local actors not present on host snapshot.`,
        removedActorDiagnostics
      );
    }

    for (const actor of currentActors) {
      actor.destroy();
    }

    for (const def of snapshotActors) {
      creator.createActorFromDefinition(def);
    }

    this.reconcileSnapshotActorIds(actorIndex, snapshotActors);

    const indexedActorIds = new Set(
      actorIndex
        .getAllIdActors()
        .map((actor) => getActorComponent(actor, IdComponent)?.id)
        .filter((actorId): actorId is string => !!actorId)
    );
    const missingInIndexAfterReconcile = [...snapshotActorIds].filter((id) => !indexedActorIds.has(id));
    if (missingInIndexAfterReconcile.length > 0) {
      for (const missingId of missingInIndexAfterReconcile) {
        const missingDef = snapshotActorById.get(missingId);
        if (!missingDef) {
          continue;
        }
        const recreated = creator.createActorFromDefinition(missingDef);
        const recreatedId = recreated ? getActorComponent(recreated, IdComponent)?.id : undefined;
        if (recreatedId === missingId) {
          indexedActorIds.add(missingId);
        }
      }
    }

    const finalIndexedActorIds = new Set(
      actorIndex
        .getAllIdActors()
        .map((actor) => getActorComponent(actor, IdComponent)?.id)
        .filter((actorId): actorId is string => !!actorId)
    );
    const missingAfterRestore = [...snapshotActorIds].filter((id) => !finalIndexedActorIds.has(id));
    const extrasAfterRestore = [...finalIndexedActorIds].filter((id) => !snapshotActorIds.has(id));
    if (missingAfterRestore.length > 0 || extrasAfterRestore.length > 0) {
      const missingSummaries = missingAfterRestore.map((id) => ({
        id,
        name: snapshotActorById.get(id)?.name ?? "unknown",
        signature: this.buildSnapshotActorSignature(snapshotActorById.get(id))
      }));
      const extraSummaries = actorIndex
        .getAllIdActors()
        .map((actor) => {
          const id = getActorComponent(actor, IdComponent)?.id;
          if (!id || snapshotActorIds.has(id)) {
            return undefined;
          }
          return {
            id,
            name: actor.name,
            signature: this.buildLiveActorSignature(actor)
          };
        })
        .filter((entry) => entry !== undefined);
      this.logger.error(
        `[Reconnect] Snapshot restore mismatch after recreation. reason=${reason} missing=${missingAfterRestore.length} extra=${extrasAfterRestore.length}.`,
        {
          missingActors: missingSummaries,
          extraActors: extraSummaries
        }
      );
    }
  }

  /**
   * Some actors can exist locally with a different deterministic id but identical spawn signature.
   * Reassign those ids to the authoritative host snapshot ids to stop endless actor-missing loops.
   */
  private reconcileSnapshotActorIds(actorIndex: ActorIndexSystem, snapshotActors: readonly ActorDefinition[]): void {
    const currentActors = actorIndex.getAllIdActors();
    const localById = new Map(
      currentActors
        .map((actor) => [getActorComponent(actor, IdComponent)?.id, actor] as const)
        .filter((entry): entry is [string, Phaser.GameObjects.GameObject] => !!entry[0])
    );
    const localBySignature = new Map<string, Phaser.GameObjects.GameObject[]>();
    for (const actor of currentActors) {
      const signature = this.buildLiveActorSignature(actor);
      if (!signature) {
        continue;
      }
      const bucket = localBySignature.get(signature) ?? [];
      bucket.push(actor);
      localBySignature.set(signature, bucket);
    }

    for (const snapshotActor of snapshotActors) {
      const authoritativeId = snapshotActor.id?.id;
      if (!authoritativeId || localById.has(authoritativeId)) {
        continue;
      }

      const signature = this.buildSnapshotActorSignature(snapshotActor);
      if (!signature) {
        continue;
      }
      const candidates = localBySignature.get(signature);
      if (!candidates || candidates.length === 0) {
        continue;
      }

      const actorToRelabel = candidates.find((candidate) => {
        const candidateId = getActorComponent(candidate, IdComponent)?.id;
        return !!candidateId && !localById.has(candidateId);
      });
      if (!actorToRelabel) {
        continue;
      }

      const idComponent = getActorComponent(actorToRelabel, IdComponent);
      const previousId = idComponent?.id;
      if (!idComponent || previousId === authoritativeId) {
        continue;
      }

      idComponent.setId(authoritativeId);
      if (previousId) {
        localById.delete(previousId);
      }
      localById.set(authoritativeId, actorToRelabel);
      this.logger.warn(
        `[Reconnect] Reconciled actor id by signature. oldId=${previousId ?? "none"} newId=${authoritativeId} signature=${signature}`
      );
    }
  }

  private buildSnapshotActorSignature(actorDefinition: ActorDefinition | undefined): string | null {
    if (!actorDefinition?.name) {
      return null;
    }
    const logical = actorDefinition.representable?.logicalWorldTransform;
    const x = logical ? Math.round(logical.x) : 0;
    const y = logical ? Math.round(logical.y) : 0;
    const z = logical ? Math.round(logical.z) : 0;
    const owner = actorDefinition.owner?.ownerId ?? -1;
    return `${actorDefinition.name}|${owner}|${x}|${y}|${z}`;
  }

  private buildLiveActorSignature(actor: Phaser.GameObjects.GameObject): string | null {
    const logical = getGameObjectLogicalTransform(actor);
    if (!logical) {
      return null;
    }
    const owner = getActorComponent(actor, OwnerComponent)?.getOwner() ?? -1;
    return `${actor.name}|${owner}|${Math.round(logical.x)}|${Math.round(logical.y)}|${Math.round(logical.z)}`;
  }

  destroy(): void {
    this.cancelCorrectionWait?.();
    this.snapshotSub?.unsubscribe();
    this.instanceReseedRequiredSub?.unsubscribe();
    this.hostMigrationSub?.unsubscribe();
    if (this.hostMigrationRetry) clearTimeout(this.hostMigrationRetry);
    this.hostMigrationRetry = undefined;
    this.awaitingReconnect = false;
    this.reseedSent = false;
    if (this.spectatorSnapshotTimeout) clearTimeout(this.spectatorSnapshotTimeout);
    this.spectatorSnapshotTimeout = undefined;
    this.spectatorSnapshotPending = false;
    if (this.socketConnectHandler && this.rawSocket) {
      this.rawSocket.off?.("connect", this.socketConnectHandler);
      this.rawSocket.removeListener?.("connect", this.socketConnectHandler);
    }
    if (this.socketDisconnectHandler && this.rawSocket) {
      this.rawSocket.off?.("disconnect", this.socketDisconnectHandler);
      this.rawSocket.removeListener?.("disconnect", this.socketDisconnectHandler);
    }
  }
}
