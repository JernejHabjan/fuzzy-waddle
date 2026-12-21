import Phaser from "phaser";
import { Subject, type Subscription } from "rxjs";
import {
  AOTA_CAMPAIGN_CONTENT_REGISTRY,
  asCampaignContentId,
  type CampaignDeveloperCommand,
  type CampaignDeveloperCommandResult,
  type CampaignDiagnosticsService,
  type CampaignHostSaveDecision,
  CampaignMissionRuntime,
  type CampaignMissionRuntimeEffect,
  DefaultCampaignDiagnosticsService,
  evaluateCinematicSkipConsensus,
  InMemoryCampaignCinematicSkipVotePort,
  LocalCampaignHostCoordinationPort,
  type MissionCoopOverride
} from "@fuzzy-waddle/probable-waffle-campaign";
import type {
  CampaignCoopEventCommand,
  CampaignMissionOutcome,
  CampaignMissionRuntimeEvent,
  CampaignMissionRuntimeState
} from "@fuzzy-waddle/probable-waffle-protocol";
import { ProbableWaffleGameCommandTypes, ProbableWafflePlayerType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { ProbableWaffleScene } from "../core/probable-waffle.scene";
import { CommandBusService } from "../world/services/multiplayer/command-bus.service";
import { getSceneService } from "../world/services/scene-component-helpers";
import { SimulationPauseReason, SimulationTickService } from "../world/services/simulation-tick.service";
import {
  ProbableWaffleSceneEventName,
  type ReconnectSnapshotAppliedSceneEvent
} from "../world/services/recovery/probable-waffle-scene-events";
import { CampaignPhaserWorldAdapter } from "./actions/campaign-phaser-world-adapter";
import { CampaignTrustedHookRegistry } from "./actions/campaign-trusted-hook-registry";
import { CampaignWorldEventAdapter } from "./campaign-world-event-adapter";
import { CampaignObjectiveProjectionStore } from "./objectives/campaign-objective-projection-store";
import {
  LocalCampaignSeenCinematicStore,
  PhaserCampaignCinematicPresentationService
} from "./presentation/campaign-cinematic-presentation.service";
import { CampaignTutorialInputObserver } from "./presentation/campaign-tutorial-input-observer";
import { IndexedScenarioReferenceRegistry } from "./scenario/scenario-reference-registry";
import { environment } from "@fuzzy-waddle/environments/environment";
import { evaluateCampaignSaveEligibility } from "../data/campaign-save-eligibility";

/**
 * Defines the structured campaign mission outcome handler contract for this module. Its declared surface makes
 * resolve campaign mission outcome explicit to every consumer. Use this shared shape rather than an ad-hoc
 * object so adapters, persistence, and callers remain compatible.
 */
export interface CampaignMissionOutcomeHandler {
  /**
   * operation exposed by {@link CampaignMissionOutcomeHandler}. Its signature is the compatibility boundary for
   * implementers and callers; keep ordering, return semantics, and error behavior aligned across
   * implementations.
   */
  resolveCampaignMissionOutcome(outcome: Extract<CampaignMissionOutcome, "victory" | "defeat">): void;
}

/** Defines the campaign mission director contract used by this module; its declared members form the compatible boundary for linked consumers. */
export class CampaignMissionDirector {
  readonly effects$ = new Subject<readonly CampaignMissionRuntimeEffect[]>();
  private activeControlPlayerNumber?: number;
  readonly events$ = new Subject<CampaignMissionRuntimeEvent>();
  readonly objectiveProjection: CampaignObjectiveProjectionStore;
  readonly cinematicPresentation: PhaserCampaignCinematicPresentationService;
  readonly diagnostics: CampaignDiagnosticsService;
  private runtime: CampaignMissionRuntime;
  private readonly worldAdapter: CampaignPhaserWorldAdapter;
  private readonly eventAdapter: CampaignWorldEventAdapter;
  private readonly tutorialInputObserver: CampaignTutorialInputObserver;
  private readonly presentationSubscription: Subscription;
  private readonly objectiveNarrationSubscription: Subscription;
  private readonly pendingCheckpointSaves: string[] = [];
  private readonly hostCoordination: LocalCampaignHostCoordinationPort;
  private readonly skipVotePort = new InMemoryCampaignCinematicSkipVotePort();
  private readonly skipVoteStartedAtTick = new Map<string, number>();
  private tickSubscription?: Subscription;
  private started = false;

  static create(
    scene: ProbableWaffleScene,
    outcomeHandler: CampaignMissionOutcomeHandler,
    trustedHooks = new CampaignTrustedHookRegistry()
  ): CampaignMissionDirector | undefined {
    const context = scene.baseGameData.gameInstance.gameInstanceMetadata.data.campaignContext;
    if (!context) return undefined;
    const content = AOTA_CAMPAIGN_CONTENT_REGISTRY.getMission(context.missionId);
    if (content.revision !== context.missionRevision) {
      throw new Error(
        `Campaign mission revision mismatch for ${context.missionId}: launch=${context.missionRevision} content=${content.revision}`
      );
    }
    return new CampaignMissionDirector(scene, outcomeHandler, trustedHooks);
  }

  constructor(
    private readonly scene: ProbableWaffleScene,
    private readonly outcomeHandler: CampaignMissionOutcomeHandler,
    trustedHooks: CampaignTrustedHookRegistry
  ) {
    this.worldAdapter = new CampaignPhaserWorldAdapter(scene, trustedHooks);
    this.hostCoordination = new LocalCampaignHostCoordinationPort();
    this.hostCoordination.hostMigrated(this.resolveHostPlayerNumber());
    this.runtime = this.createRuntimeFromGameState();
    this.worldAdapter.restoreParticipantTeams(this.runtime.state.participantTeams);
    this.eventAdapter = new CampaignWorldEventAdapter(scene, this);
    const context = scene.baseGameData.gameInstance.gameInstanceMetadata.data.campaignContext;
    if (!context) throw new Error("CampaignMissionDirector requires campaignContext");
    if (context.developerOverride) {
      this.runtime.invalidateRewardIntegrity("developer-content-override");
      this.syncGameState();
    }
    const content = AOTA_CAMPAIGN_CONTENT_REGISTRY.getMission(context.missionId);
    const dialogue = AOTA_CAMPAIGN_CONTENT_REGISTRY.getDialogue(context.missionId);
    const rewards = AOTA_CAMPAIGN_CONTENT_REGISTRY.getRewards(context.missionId);
    this.diagnostics = new DefaultCampaignDiagnosticsService(
      content,
      () => this.runtime.snapshot(),
      {
        invalidateRewards: (reason) => this.runtime.invalidateRewardIntegrity(reason),
        execute: (command) => this.executeDeveloperCommand(command)
      },
      !environment.production,
      {
        cinematicIds: dialogue.cinematics.map((cinematic) => cinematic.id),
        rewardIds: rewards.rewards.map((reward) => reward.id)
      }
    );
    this.objectiveProjection = new CampaignObjectiveProjectionStore(
      content.objectives,
      dialogue,
      this.runtime.snapshot(),
      scene.game.device.os.android || scene.game.device.os.iOS || scene.game.device.input.touch
        ? "touch"
        : "keyboard-mouse"
    );
    const seenCinematics = new LocalCampaignSeenCinematicStore();
    for (const cinematicId of context.seenCinematicIds ?? []) {
      seenCinematics.markSeen(context.campaignId, asCampaignContentId<"cinematic">(cinematicId));
    }
    this.cinematicPresentation = new PhaserCampaignCinematicPresentationService(
      scene,
      context.campaignId,
      AOTA_CAMPAIGN_CONTENT_REGISTRY.getDialogue(context.missionId),
      this.runtime.snapshot(),
      {
        dialoguePresented: (lineId, ownerToken) => this.dialoguePresented(lineId, ownerToken),
        dialogueAcknowledged: (lineId, ownerToken) => this.acknowledgeDialogue(lineId, ownerToken),
        cinematicCue: (cinematicId, cueIndex) => this.cinematicCue(cinematicId, cueIndex),
        cinematicFinished: (cinematicId, skipped) => this.finishCinematic(cinematicId, skipped),
        ...(this.isNetworkCoop()
          ? { cinematicSkipVoteRequested: (cinematicId: string) => this.requestCoopSkipVote(cinematicId) }
          : {})
      },
      seenCinematics
    );
    this.tutorialInputObserver = new CampaignTutorialInputObserver(
      scene,
      this.objectiveProjection,
      this.cinematicPresentation,
      () => this.runtime.snapshot(),
      content.id === "dreams"
    );
    this.presentationSubscription = this.worldAdapter.presentationRequests$.subscribe((request) => {
      if (request.kind === "checkpoint") this.pendingCheckpointSaves.push(request.id);
      else this.cinematicPresentation.handleRequest(request);
    });
    this.objectiveNarrationSubscription = this.objectiveProjection.notifications$.subscribe((notification) => {
      if (notification.narrationLineId) {
        this.worldAdapter.requestObjectiveNarration(notification.narrationLineId, notification.id);
      }
    });
    scene.events.on(ProbableWaffleSceneEventName.ReconnectSnapshotApplied, this.onSnapshotApplied, this);
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  /** Marks campaign reward eligibility as invalidated when a development debug cheat mutates mission state. */
  invalidateRewardsForDebug(reason: string): void {
    if (environment.production) return;
    this.runtime.invalidateRewardIntegrity(reason);
    this.syncGameState();
  }

  /** Documents the start after actor indexing member and its declared contract at this boundary. */
  startAfterActorIndexing(): void {
    if (this.started) return;
    this.started = true;
    const tickService = getSceneService(this.scene, SimulationTickService);
    if (!tickService) throw new Error("CampaignMissionDirector requires SimulationTickService");
    this.worldAdapter.activateRestoredResources();
    this.eventAdapter.start();
    this.tutorialInputObserver.start();
    if (this.runtime.state.initialized) {
      tickService.fastForwardTo(this.runtime.state.integrity.lastProcessedTick);
    }
    const checkpointId =
      this.scene.baseGameData.gameInstance.gameInstanceMetadata.data.campaignContext?.restoredSaveContext?.checkpointId;
    if (checkpointId) this.publish(this.runtime.retryFromCheckpoint(checkpointId, tickService.currentTick).effects);
    const initialResult = this.runtime.start(tickService.currentTick);
    this.publish(initialResult.effects);
    this.tickSubscription = tickService.tick$.subscribe((tick) => {
      const result = this.runtime.advanceTo(tick);
      this.publish(result.effects);
    });
    this.cinematicPresentation.restoreRuntimePresentation(this.runtime.snapshot());
    this.presentCheckpointResume();
  }

  queueEvent(event: Omit<CampaignMissionRuntimeEvent, "sequence"> & { readonly sequence?: number }): number {
    const sequence = this.runtime.enqueueEvent(event);
    this.events$.next({ ...event, sequence } as CampaignMissionRuntimeEvent);
    this.syncGameState();
    this.objectiveProjection.rebuild(this.runtime.snapshot());
    this.cinematicPresentation.syncState(this.runtime.snapshot());
    return sequence;
  }

  snapshot(): CampaignMissionRuntimeState {
    return this.runtime.snapshot();
  }

  diagnosticEnvironment(): {
    readonly pauseReasons: readonly string[];
    readonly saveEligibility: ReturnType<typeof evaluateCampaignSaveEligibility>;
    readonly references: ReadonlyArray<ReturnType<IndexedScenarioReferenceRegistry["debugGeometry"]>[number]>;
  } {
    const tickService = getSceneService(this.scene, SimulationTickService);
    return {
      pauseReasons: tickService?.getPauseReasons() ?? [],
      saveEligibility: evaluateCampaignSaveEligibility({
        sceneActive: this.scene.scene.isActive(),
        sessionState: this.scene.baseGameData.gameInstance.gameInstanceMetadata.data.sessionState,
        runtime: this.runtime.snapshot(),
        pauseReasons: tickService?.getPauseReasons() ?? [],
        request: { kind: "manual" },
        isNetworkCoop: this.isNetworkCoop(),
        isHost: this.scene.isHost
      }),
      references: getSceneService(this.scene, IndexedScenarioReferenceRegistry)?.debugGeometry() ?? []
    };
  }

  invalidateRewardIntegrity(reason: string): void {
    this.runtime.invalidateRewardIntegrity(reason);
    this.syncGameState();
  }

  focusObjective(objectiveId: string): boolean {
    const context = this.scene.baseGameData.gameInstance.gameInstanceMetadata.data.campaignContext;
    if (!context) return false;
    const objective = AOTA_CAMPAIGN_CONTENT_REGISTRY.getMission(context.missionId).objectives.find(
      (candidate) => candidate.id === objectiveId
    );
    const focus = objective?.display.focus;
    if (!focus) return false;
    const position = getSceneService(this.scene, IndexedScenarioReferenceRegistry)?.debugFocus(
      focus.kind === "actor" ? focus.actorId : focus.regionId
    );
    if (!position) return false;
    this.scene.cameras.main.centerOn(position.x, position.y - position.z);
    return true;
  }

  isNetworkCoop(): boolean {
    const context = this.scene.baseGameData.gameInstance.gameInstanceMetadata.data.campaignContext;
    if (!context) return false;
    return (context.humanParticipantCount ?? 1) > 1 || this.connectedHumanPlayerNumbers().length > 1;
  }

  getDisconnectedPlayerPolicy(): MissionCoopOverride["disconnectedPlayerPolicy"] {
    const context = this.scene.baseGameData.gameInstance.gameInstanceMetadata.data.campaignContext;
    if (!context) return "pause-for-reconnect";
    return AOTA_CAMPAIGN_CONTENT_REGISTRY.getMission(context.missionId).coop?.disconnectedPlayerPolicy ?? "pause-for-reconnect";
  }

  notifyHostMigrated(newHostPlayerNumber: number): void {
    this.hostCoordination.hostMigrated(newHostPlayerNumber);
  }

  authorizeCoopSave(
    requesterPlayerNumber: number,
    kind: "manual" | "checkpoint",
    stable: boolean,
    checkpointId?: string
  ): CampaignHostSaveDecision {
    return this.hostCoordination.authorizeSave({
      requesterPlayerNumber,
      kind,
      stable,
      ...(checkpointId ? { checkpointId } : {})
    });
  }

  acknowledgeDialogue(lineId: string, ownerToken?: string, initiatorPlayerNumber?: number): void {
    if (this.isReplay()) return;
    if (this.isNetworkCoop() && this.dispatchCoopEvent("dialogue-acknowledged", lineId)) return;
    this.eventAdapter.dialogueAcknowledged(lineId, ownerToken, initiatorPlayerNumber);
  }

  finishCinematic(cinematicId: string, skipped = false, initiatorPlayerNumber?: number): void {
    if (this.isReplay()) return;
    if (this.isNetworkCoop() && this.dispatchCoopEvent("cinematic-finished", cinematicId, skipped)) return;
    this.eventAdapter.cinematicFinished(cinematicId, skipped, initiatorPlayerNumber);
  }

  requestCoopSkipVote(cinematicId: string): void {
    if (this.isReplay()) return;
    this.dispatchCoopEvent("cinematic-skip-vote", cinematicId, true);
  }

  /**
   * Applies a lockstep-synchronized co-op campaign presentation command on every peer at the exact
   * same simulation tick so `CampaignMissionRuntimeState` never diverges across clients.
   */
  applyCoopCampaignCommand(command: CampaignCoopEventCommand): void {
    const tickMs = command.tick * SimulationTickService.TICK_INTERVAL_MS;
    if (command.eventKind === "dialogue-acknowledged") {
      this.eventAdapter.dialogueAcknowledged(command.targetId, undefined, command.playerNumber);
      return;
    }
    if (command.eventKind === "cinematic-finished") {
      if (command.skipped === true && this.connectedHumanPlayerNumbers().length > 1) {
        // Multi-player skips must pass through cinematic-skip-vote consensus.
        return;
      }
      this.skipVotePort.restore(undefined);
      this.skipVoteStartedAtTick.delete(command.targetId);
      this.cinematicPresentation.forceFinishCinematic(command.targetId);
      this.eventAdapter.cinematicFinished(command.targetId, command.skipped ?? false, command.playerNumber);
      return;
    }
    const cinematicId = asCampaignContentId<"cinematic">(command.targetId);
    const connectedIds = this.connectedHumanPlayerNumbers().map((num) => `player-${num}`);
    const startedTick = this.skipVoteStartedAtTick.get(command.targetId) ?? command.tick;
    this.skipVoteStartedAtTick.set(command.targetId, startedTick);
    this.skipVotePort.requestVote(cinematicId, `player-${command.playerNumber}`, tickMs);
    const currentSnapshot = this.skipVotePort.snapshot();
    const votes = currentSnapshot?.cinematicId === cinematicId ? currentSnapshot.votes : [];
    const consensus = evaluateCinematicSkipConsensus(
      connectedIds,
      votes,
      startedTick * SimulationTickService.TICK_INTERVAL_MS,
      tickMs
    );
    if (consensus.status === "accepted") {
      this.skipVotePort.restore(undefined);
      this.skipVoteStartedAtTick.delete(command.targetId);
      this.cinematicPresentation.forceFinishCinematic(command.targetId);
      this.eventAdapter.cinematicFinished(command.targetId, true, command.playerNumber);
      return;
    }
    if (consensus.status === "expired") {
      this.skipVotePort.restore(undefined);
      this.skipVoteStartedAtTick.set(command.targetId, command.tick);
      this.skipVotePort.requestVote(cinematicId, `player-${command.playerNumber}`, tickMs);
    }
    const updatedVotes = this.skipVotePort.snapshot()?.votes ?? [];
    const localPlayerNumber = this.localHumanPlayerNumber();
    const localVoted =
      localPlayerNumber !== undefined && updatedVotes.some((v) => v.participantId === `player-${localPlayerNumber}`);
    this.cinematicPresentation.setCoopSkipVoteStatus(
      command.targetId,
      updatedVotes.length,
      Math.max(1, connectedIds.length),
      localVoted
    );
  }

  private dispatchCoopEvent(
    eventKind: CampaignCoopEventCommand["eventKind"],
    targetId: string,
    skipped?: boolean
  ): boolean {
    const commandBus = getSceneService(this.scene, CommandBusService);
    const playerNumber = this.localHumanPlayerNumber();
    if (!commandBus || playerNumber === undefined) return false;
    commandBus.dispatch({
      type: ProbableWaffleGameCommandTypes.CampaignCoopEvent,
      playerNumber,
      actorIds: [],
      eventKind,
      targetId,
      ...(skipped !== undefined ? { skipped } : {})
    });
    return true;
  }

  private localHumanPlayerNumber(): number | undefined {
    return this.scene.players.find((player) => player.playerController.data.userId === this.scene.userId)?.playerNumber;
  }

  private connectedHumanPlayerNumbers(): number[] {
    return this.scene.players
      .filter(
        (player) =>
          !player.playerController.data.leftOrKilled &&
          player.playerController.data.playerDefinition?.playerType === ProbableWafflePlayerType.Human
      )
      .map((player) => player.playerNumber)
      .filter((num): num is number => typeof num === "number")
      .sort((a, b) => a - b);
  }

  private resolveHostPlayerNumber(): number {
    const hostUserId =
      this.scene.baseGameData.gameInstance.gameInstanceMetadata.data.currentHostUserId ??
      this.scene.baseGameData.gameInstance.gameInstanceMetadata.data.createdBy;
    const hostPlayer = this.scene.players.find((player) => player.playerController.data.userId === hostUserId);
    return hostPlayer?.playerNumber ?? this.connectedHumanPlayerNumbers()[0] ?? 1;
  }

  /**
   * Rebuilds the runtime from the authoritative game-state snapshot and launch context.
   * Restore therefore uses the same constructor path as a fresh mission, while Phaser
   * remains an adapter for actions, conditions, encounters, and local presentation.
   */
  private createRuntimeFromGameState(): CampaignMissionRuntime {
    const context = this.scene.baseGameData.gameInstance.gameInstanceMetadata.data.campaignContext;
    if (!context) throw new Error("CampaignMissionDirector requires campaignContext");
    const content = AOTA_CAMPAIGN_CONTENT_REGISTRY.getMission(context.missionId);
    const restored = this.scene.baseGameData.gameInstance.gameState?.data.campaignMission;
    return new CampaignMissionRuntime(context.campaignId, content, restored, {
      actionAdapter: this.worldAdapter,
      conditionAdapter: this.worldAdapter,
      encounterAdapter: this.worldAdapter,
      progressionSnapshot: context.progressionSnapshot,
      participantProgressionSnapshots: context.participantProgressionSnapshots,
      difficulty: context.difficulty ?? "normal",
      playerCount: Math.max(
        1,
        this.scene.players.filter(
          (player) => player.playerController.data.playerDefinition?.playerType === ProbableWafflePlayerType.Human
        ).length
      ),
      dialogue: AOTA_CAMPAIGN_CONTENT_REGISTRY.getDialogue(context.missionId)
    });
  }

  /**
   * Commits runtime consequences at the Phaser boundary in a fixed order: snapshot,
   * local projections, checkpoint save requests, external observers, and terminal
   * handling. This order prevents a UI or autosave from observing effects without the
   * corresponding authoritative mission state.
   */
  private publish(effects: readonly CampaignMissionRuntimeEffect[]): void {
    this.syncGameState();
    this.syncControlPerspective();
    this.objectiveProjection.rebuild(this.runtime.snapshot());
    this.cinematicPresentation.syncState(this.runtime.snapshot());
    this.objectiveProjection.presentEffects(effects);
    while (this.pendingCheckpointSaves.length > 0) {
      const checkpointId = this.pendingCheckpointSaves.shift();
      if (checkpointId && (!this.isNetworkCoop() || this.scene.isHost)) {
        this.scene.communicator.allScenes.emit({ name: "save-game", data: { kind: "autosave", checkpointId } });
      }
    }
    if (effects.length > 0) this.effects$.next(effects);
    const state = this.runtime.state;
    if (state.status === "failed") {
      getSceneService(this.scene, SimulationTickService)?.pauseTick(SimulationPauseReason.CampaignRuntimeFailure);
      console.error("[CampaignMissionDirector] Mission runtime failed.", state.integrity.diagnostic);
      return;
    }
    const outcome = this.runtime.claimOutcome();
    if (outcome) {
      this.syncGameState();
      this.outcomeHandler.resolveCampaignMissionOutcome(outcome);
    }
  }

  private syncGameState(): void {
    const gameState = this.scene.baseGameData.gameInstance.gameState;
    if (!gameState) throw new Error("CampaignMissionDirector requires game state");
    gameState.data.campaignMission = this.runtime.snapshot();
  }

  private syncControlPerspective(): void {
    const playerNumber = this.runtime.state.activeControlPlayerNumber;
    if (playerNumber === undefined || playerNumber === this.activeControlPlayerNumber) return;
    this.activeControlPlayerNumber = playerNumber;
    this.scene.communicator.allScenes.emit({ name: "selection.deselect" });
  }

  private onSnapshotApplied(event: ReconnectSnapshotAppliedSceneEvent): void {
    this.worldAdapter.resetOwnedResourcesForRestore();
    this.runtime = this.createRuntimeFromGameState();
    this.worldAdapter.restoreParticipantTeams(this.runtime.state.participantTeams);
    this.worldAdapter.activateRestoredResources();
    const tick = event.tick ?? getSceneService(this.scene, SimulationTickService)?.currentTick ?? 0;
    const result = this.started && !this.runtime.state.initialized ? this.runtime.start(tick) : { effects: [] };
    this.publish(result.effects);
    this.cinematicPresentation.restoreRuntimePresentation(this.runtime.snapshot());
  }

  private destroy(): void {
    this.tickSubscription?.unsubscribe();
    this.runtime.cancel("scene-shutdown");
    this.eventAdapter.destroy();
    this.tutorialInputObserver.destroy();
    this.worldAdapter.destroy();
    this.presentationSubscription.unsubscribe();
    this.objectiveNarrationSubscription.unsubscribe();
    this.objectiveProjection.destroy();
    this.cinematicPresentation.destroy();
    this.scene.events.off(ProbableWaffleSceneEventName.ReconnectSnapshotApplied, this.onSnapshotApplied, this);
    this.effects$.complete();
    this.events$.complete();
  }

  private dialoguePresented(lineId: string, ownerToken: string): void {
    if (this.isReplay() || this.runtime.state.dialoguePresentations[ownerToken]) return;
    this.eventAdapter.dialoguePresented(lineId, ownerToken);
  }

  private cinematicCue(cinematicId: string, cueIndex: number): void {
    if (this.isReplay()) return;
    this.eventAdapter.cinematicCue(cinematicId, cueIndex);
  }

  private isReplay(): boolean {
    return this.scene.baseGameData.gameInstance.gameInstanceMetadata.isReplay();
  }

  /**
   * Routes read-only map inspection locally and mutations through the runtime's integrity
   * gate. A command that can alter mission state must invalidate reward eligibility,
   * whereas camera focus/highlight may remain safe developer conveniences.
   */
  private executeDeveloperCommand(command: CampaignDeveloperCommand): CampaignDeveloperCommandResult {
    const references = getSceneService(this.scene, IndexedScenarioReferenceRegistry);
    if (command.kind === "focus-actor") {
      const position = references?.debugFocus(command.actorId);
      if (!position) return { accepted: false, invalidatedRewards: false, reason: "Actor is not resolved" };
      this.scene.cameras.main.centerOn(position.x, position.y - position.z);
      return { accepted: true, invalidatedRewards: false };
    }
    if (command.kind === "highlight-region") {
      const accepted = references?.debugHighlight(asCampaignContentId<"scenario-region">(command.regionId)) ?? false;
      return accepted
        ? { accepted: true, invalidatedRewards: false }
        : { accepted: false, invalidatedRewards: false, reason: "Region is not resolved" };
    }
    const result = this.runtime.executeDeveloperCommand(command);
    this.publish(result.effects);
    return this.runtime.state.status === "failed"
      ? { accepted: false, invalidatedRewards: true, reason: this.runtime.state.integrity.diagnostic?.message }
      : { accepted: true, invalidatedRewards: true };
  }

  private presentCheckpointResume(): void {
    const context = this.scene.baseGameData.gameInstance.gameInstanceMetadata.data.campaignContext;
    const checkpointId = context?.restoredSaveContext?.checkpointId;
    if (!context || !checkpointId) return;
    const checkpoint = AOTA_CAMPAIGN_CONTENT_REGISTRY.getMission(context.missionId).checkpoints.find(
      (candidate) => candidate.id === checkpointId
    );
    if (checkpoint?.resumePresentation?.textId) {
      this.worldAdapter.requestObjectiveNarration(checkpoint.resumePresentation.textId, `checkpoint-${checkpointId}`);
    }
    if (checkpoint?.resumePresentation?.cinematicId) {
      this.cinematicPresentation.handleRequest({
        kind: "cinematic",
        id: checkpoint.resumePresentation.cinematicId,
        ownerToken: `checkpoint-resume:${checkpointId}`
      });
    }
  }
}
