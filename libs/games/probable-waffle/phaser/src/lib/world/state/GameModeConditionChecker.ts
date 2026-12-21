import Phaser from "phaser";
import {
  getBaseGameDataFromScene,
  getGameModeFromScene,
  getPlayersFromScene,
  isPlayerHostInScene
} from "@fuzzy-waddle/platform-game-host/phaser/scene/base.scene";
import { GameSessionState, type PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import {
  GameResultStatus,
  type LoseConditions,
  ProbableWafflePlayerDataChangeProperties,
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameMode,
  ProbableWafflePlayer,
  ProbableWafflePlayerType,
  type TieConditions,
  type WinConditions
} from "@fuzzy-waddle/probable-waffle-protocol";
import { type ProbableWaffleGameData } from "../../core/probable-waffle-game-data";
import { isGameObjectActiveInActiveScene, isSceneActive } from "../../data/game-object-helper";
import { ScenePlayerHelpers } from "../../data/scene-player-helpers";
import { emitEventSelection, getCurrentPlayerNumber } from "../../data/scene-data";
import { getActorComponent } from "../../data/actor-component";
import { ConstructionSiteComponent } from "../../entity/components/construction/construction-site-component";
import { isActorTrap } from "../../entity/components/building/trap-visibility.helper";
import { filter, type Subscription } from "rxjs";
import type { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import type EndGameDialog from "../scenes/hud-scenes/EndGameDialog";
import { getSceneComponent, getSceneService, getSceneSystem } from "../services/scene-component-helpers";
import { SelectionGroupsComponent } from "../../player/human-controller/selection-groups.component";
import { BuildingCursor } from "../../player/human-controller/building-cursor";
import { SpellCursor } from "../../player/human-controller/spell-cursor";
import { AiPlayerHandler } from "../../player/ai-controller/commands/ai-player-handler";
import HudProbableWaffle from "../scenes/hud-scenes/HudProbableWaffle";
import { SceneDialogHelper } from "../scenes/scene-dialog-helper";
import { ScoreTracker } from "./ScoreTracker";
import { SimulationTickService } from "../services/simulation-tick.service";
import { CancelableSimDelay } from "../services/simulation-time";
import { CommandBusService } from "../services/multiplayer/command-bus.service";
import { SnapshotService } from "../services/recovery/snapshot.service";

export class GameModeConditionChecker {
  private loseConditions: LoseConditions;
  private winConditions: WinConditions;
  private tieConditions: TieConditions;
  private actorsByPlayer?: Map<number, Phaser.GameObjects.GameObject[]>;
  private currentPlayerNumber!: number;
  private players!: ProbableWafflePlayer[];
  private currentPlayer!: ProbableWafflePlayer;
  private quitSubscription?: Subscription;
  private playerLeftOrKilledSubscription?: Subscription;
  private stopped: boolean = false;
  private awaitingDefeatChoice = false;
  private checkingEliminations = false;
  private selfConceded = false;
  private readonly checkIntervalTicks = 20; // 1 second at the fixed 20 Hz simulation rate.
  private readonly surrenderCheckIntervalTicks = 40; // 2 seconds at the fixed 20 Hz simulation rate.
  private lastSurrenderCheckTick = 0;
  private currentDelay?: CancelableSimDelay;
  private simulationTickSub?: Subscription;

  constructor(private readonly scene: ProbableWaffleScene) {
    const gameModeData = getGameModeFromScene<ProbableWaffleGameMode>(scene).data;
    this.loseConditions = gameModeData.loseConditions;
    this.winConditions = gameModeData.winConditions;
    this.tieConditions = gameModeData.tieConditions;

    if (
      (!scene.isSpectator || this.isLocalObserverHost()) &&
      !scene.baseGameData.gameInstance.gameInstanceMetadata.data.campaignContext
    ) {
      this.currentDelay = new CancelableSimDelay(this.scene, 1000, () => this.startChecking());
      if (!scene.isSpectator) this.listenToPlayerLeftOrKilled();
    }
    this.scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    if (scene.baseGameData.gameInstance.gameInstanceMetadata.data.type !== ProbableWaffleGameInstanceType.Replay) {
      this.listenToQuit();
    }
  }

  /** Documents the resolve campaign mission outcome member and its declared contract at this boundary. */
  resolveCampaignMissionOutcome(outcome: "victory" | "defeat"): void {
    if (this.stopped || this.scene.isSpectator) return;
    this.prepareOutcomeData();
    if (outcome === "victory") this.winGame();
    else this.loseGame();
  }

  private startChecking() {
    this.simulationTickSub = getSceneService(this.scene, SimulationTickService)?.tick$.subscribe((tick) => {
      if (tick % this.checkIntervalTicks === 0) {
        this.check(tick);
      }
    });
  }

  private check(tick: number) {
    if (!isSceneActive(this.scene)) return;
    if (this.stopped || this.awaitingDefeatChoice) return;
    if (this.scene.isSpectator) {
      if (this.isLocalObserverHost()) this.checkObserverMatch(tick);
      return;
    }
    this.prepareData();
    this.checkAiSurrender(tick);
    if (
      this.currentPlayer.playerController.data.leftOrKilled &&
      this.players
        .filter((player) => player.playerController.data.playerDefinition?.player.joined)
        .every((player) => player.playerController.data.leftOrKilled)
    ) {
      this.tieGame();
      return;
    }
    if (this.checkWinConditions()) {
      this.winGame();
      return;
    }
    if (this.checkLoseConditions()) {
      this.loseGame();
      return;
    }
    if (this.checkTieConditions()) {
      this.tieGame();
      return;
    }
  }

  private isLocalObserverHost(): boolean {
    return (
      this.scene.isHost &&
      this.scene.baseGameData.gameInstance.gameInstanceMetadata.data.type === ProbableWaffleGameInstanceType.Skirmish
    );
  }

  /** Classifies every elimination before resolving a winner so roster iteration cannot decide the result. */
  private checkObserverMatch(tick: number): void {
    this.players = getPlayersFromScene<ProbableWafflePlayer>(this.scene).filter(
      (player) => player.playerController.data.playerDefinition?.player.joined
    );
    this.actorsByPlayer = ScenePlayerHelpers.getActorsByPlayer(this.scene).actorsByPlayer;
    if (tick - this.lastSurrenderCheckTick >= this.surrenderCheckIntervalTicks) {
      this.lastSurrenderCheckTick = tick;
      const handler = getSceneSystem(this.scene, AiPlayerHandler);
      const bus = getSceneService(this.scene, CommandBusService);
      for (const player of this.players) {
        if (
          player.playerNumber === undefined ||
          player.playerController.data.leftOrKilled ||
          player.playerController.data.playerDefinition?.playerType !== ProbableWafflePlayerType.AI
        )
          continue;
        const ai = handler?.getAiPlayerController(player.playerNumber);
        if (!ai?.blackboard.wantsToSurrender) continue;
        const id = `observer-concede:${player.playerNumber}`;
        const receipt = bus?.dispatchAi(
          { type: "CONCEDE", playerNumber: player.playerNumber, actorIds: [], reason: "surrender_accepted" },
          { intentId: id, effectId: id, commitmentKey: id }
        );
        if (receipt?.status === "dispatched") ai.blackboard.wantsToSurrender = false;
      }
    }
    for (const player of this.players) {
      if (player.playerController.data.leftOrKilled || player.playerNumber === undefined) continue;
      const actors = (this.actorsByPlayer.get(player.playerNumber) ?? []).filter((actor) => !isActorTrap(actor));
      if (
        (this.loseConditions.allActorsMustBeEliminated && actors.length === 0) ||
        (this.loseConditions.allBuildingsMustBeEliminated &&
          !actors.some((actor) => getActorComponent(actor, ConstructionSiteComponent)))
      ) {
        this.markPlayerLeftOrKilled(player);
      }
    }
    const active = this.players.filter((player) => !player.playerController.data.leftOrKilled);
    const winners = active.filter((player) => {
      if (player.playerNumber === undefined) return false;
      this.currentPlayer = player;
      this.currentPlayerNumber = player.playerNumber;
      return this.checkWinConditions();
    });
    const winningTeams = new Set(winners.map((player) => player.playerController.data.playerDefinition?.team));
    const tied = active.length === 0 || this.checkTieConditions() || winningTeams.size > 1;
    if (!tied && winners.length === 0) return;
    const tracker = getSceneSystem(this.scene, ScoreTracker);
    for (const player of this.players) {
      if (player.playerNumber === undefined) continue;
      const status =
        this.scene.baseGameData.observerAfterDefeat && player.playerNumber === this.scene.baseGameData.user.playerNumber
          ? GameResultStatus.Loss
          : tied
            ? GameResultStatus.Tie
            : winningTeams.has(player.playerController.data.playerDefinition?.team) &&
                !player.playerController.data.leftOrKilled
              ? GameResultStatus.Win
              : GameResultStatus.Loss;
      tracker?.setPlayerResult(player.playerNumber, status);
    }
    tracker?.finalizeScores();
    tracker?.stop();
    this.stop();
    this.broadcastScoreScreenTransition();
  }

  private prepareData() {
    this.prepareOutcomeData();
    this.actorsByPlayer = ScenePlayerHelpers.getActorsByPlayer(this.scene).actorsByPlayer;

    this.runChecksForSelfAndAiPlayers();
  }

  private prepareOutcomeData() {
    this.currentPlayerNumber = getCurrentPlayerNumber(this.scene)!;
    this.players = getPlayersFromScene<ProbableWafflePlayer>(this.scene);
    const currentPlayer = this.players.find((player) => player.playerNumber === this.currentPlayerNumber);
    if (!currentPlayer) {
      console.error("Current player not found", this.currentPlayerNumber, this.players);
      throw new Error("Current player not found");
    }
    this.currentPlayer = currentPlayer;
  }

  private listenToQuit() {
    this.quitSubscription = this.scene.communicator.allScenes
      .pipe(filter((scene) => scene.name === "quit"))
      .subscribe(() => {
        if (this.stopped) return;
        if (this.scene.isSpectator) {
          if (this.isLocalObserverHost()) {
            this.finalizePartialObserverScores();
          }
          this.navigateToScoreScreenLocally();
          this.stop();
          return;
        }
        this.selfQuit();
      });
  }

  /** A viewer leaving before match completion must not assign winners or mark active AIs as quitters. */
  private finalizePartialObserverScores(): void {
    const tracker = getSceneSystem(this.scene, ScoreTracker);
    for (const player of getPlayersFromScene<ProbableWafflePlayer>(this.scene)) {
      if (player.playerNumber === undefined || !player.playerController.data.playerDefinition?.player.joined) continue;
      tracker?.setPlayerResult(
        player.playerNumber,
        player.playerController.data.leftOrKilled ? GameResultStatus.Loss : GameResultStatus.Pending
      );
    }
    tracker?.finalizeScores();
    tracker?.stop();
  }

  private runChecksForSelfAndAiPlayers() {
    const isHost = isPlayerHostInScene(this.scene, this.currentPlayer);
    const aiPlayers = this.players.filter(
      (player) => player.playerController.data.playerDefinition?.playerType === ProbableWafflePlayerType.AI
    );

    const playersToCheck = isHost ? [this.currentPlayer, ...aiPlayers] : [this.currentPlayer];
    this.checkingEliminations = true;
    try {
      playersToCheck.forEach((player) => {
        if (player.playerController.data.leftOrKilled) return;

        // check if player has no actors left, if yes, mark as left or killed
        const actors = (this.actorsByPlayer?.get(player.playerNumber!) || []).filter((actor) => !isActorTrap(actor));
        if (
          actors.length === 0 ||
          (this.loseConditions.allBuildingsMustBeEliminated &&
            !actors.some((actor) => getActorComponent(actor, ConstructionSiteComponent)))
        ) {
          this.markPlayerLeftOrKilled(player);
          console.log(`Player ${player.playerNumber} met an elimination condition.`);
        }
      });
    } finally {
      this.checkingEliminations = false;
    }
  }

  private listenToPlayerLeftOrKilled() {
    this.playerLeftOrKilledSubscription = this.scene.communicator.playerChanged?.on
      .pipe(filter((event) => event.property === ProbableWafflePlayerDataChangeProperties.LeftOrKilledChanged))
      .subscribe((event) => {
        if (
          this.stopped ||
          this.awaitingDefeatChoice ||
          this.checkingEliminations ||
          this.scene.isSpectator ||
          !isSceneActive(this.scene)
        ) {
          return;
        }

        this.ensureCurrentPlayerPrepared();
        if (this.currentPlayer.playerController.data.leftOrKilled) return;
        if (event.data.playerNumber === this.currentPlayerNumber) {
          return;
        }

        // Remote quits do not always line up with this checker's periodic tick.
        // Re-evaluate immediately so the surviving player can resolve victory
        // without waiting for another scheduled pass.
        if (this.checkWinConditions()) {
          this.winGame();
        }
      });
  }

  /**
   * Evaluates AI surrender only under the mode's allowed ownership and timing rules.
   * Campaign scenes can override generic elimination semantics so scripted losses do not accidentally end an authored mission.
   */
  private checkAiSurrender(tick: number) {
    if (tick - this.lastSurrenderCheckTick < this.surrenderCheckIntervalTicks) return;
    this.lastSurrenderCheckTick = tick;

    // Only check surrender in single-player mode (InstantGame or Skirmish)
    const baseGameData = getBaseGameDataFromScene<ProbableWaffleGameData>(this.scene);
    const gameType = baseGameData.gameInstance.gameInstanceMetadata.data.type;
    if (
      gameType !== ProbableWaffleGameInstanceType.InstantGame &&
      gameType !== ProbableWaffleGameInstanceType.Skirmish
    ) {
      return;
    }

    // Check if there are any other human players
    const humanPlayers = this.players.filter(
      (player) =>
        player.playerController.data.playerDefinition?.playerType === ProbableWafflePlayerType.Human &&
        !player.playerController.data.leftOrKilled
    );
    if (humanPlayers.length > 1) {
      return; // Multiple human players, don't offer surrender
    }

    // Check AI players for surrender requests
    const isHost = isPlayerHostInScene(this.scene, this.currentPlayer);
    if (!isHost) return;

    const aiPlayers = this.players.filter(
      (player) =>
        player.playerController.data.playerDefinition?.playerType === ProbableWafflePlayerType.AI &&
        !player.playerController.data.leftOrKilled
    );

    aiPlayers.forEach((aiPlayer) => {
      // Get AI controller to check surrender state using getSceneSystem
      const aiPlayerHandler = getSceneSystem(this.scene, AiPlayerHandler);
      if (!aiPlayerHandler) return;

      const aiController = aiPlayerHandler.getAiPlayerController(aiPlayer.playerNumber!);
      if (!aiController) return;

      const blackboard = aiController.blackboard;
      if (blackboard.wantsToSurrender) {
        // Show surrender dialog
        // Note: We keep wantsToSurrender flag set to prevent offering again
        // The flag will be reset when the dialog is accepted/rejected
        this.showSurrenderDialog(aiPlayer, aiController);
      }
    });
  }

  private showSurrenderDialog(aiPlayer: ProbableWafflePlayer, aiController: any) {
    // Find the HUD scene
    const hudScene = this.scene.scene.get("HudProbableWaffle") as HudProbableWaffle;
    if (!hudScene || !hudScene.surrenderDialog) return;

    // Don't show if dialog is already visible
    if (hudScene.surrenderDialog.visible) return;

    hudScene.surrenderDialog.showSurrenderRequest(
      aiPlayer,
      (player: ProbableWafflePlayer) => {
        // Reset surrender flag before handling
        aiController.blackboard.wantsToSurrender = false;
        this.handleSurrenderAccepted(player);
      },
      (player: ProbableWafflePlayer) => {
        // Reset surrender flag before handling
        aiController.blackboard.wantsToSurrender = false;
        this.handleSurrenderRejected(player);
      }
    );
  }

  private handleSurrenderAccepted(player: ProbableWafflePlayer) {
    console.log(`Player ${player.playerNumber} surrender accepted - eliminating player`);
    // Mark player as eliminated
    // Destroy all units/buildings owned by this player
    if (player.playerNumber === undefined) return;
    getSceneService(this.scene, CommandBusService)?.dispatch({
      type: "CONCEDE",
      playerNumber: player.playerNumber,
      actorIds: [],
      reason: "surrender_accepted"
    });
  }

  /** Applies a shared concession command through the normal mode elimination path. */
  applyConcession(playerNumber: PlayerNumber): boolean {
    const players = this.players ?? getPlayersFromScene<ProbableWafflePlayer>(this.scene);
    const player = players.find((candidate) => candidate.playerNumber === playerNumber);
    if (!player || player.playerController.data.leftOrKilled) return false;
    if (!this.scene.isSpectator && playerNumber === this.scene.playerOrNull?.playerNumber) this.selfConceded = true;
    this.markPlayerLeftOrKilled(player);
    const actorsByPlayer = this.actorsByPlayer ?? ScenePlayerHelpers.getActorsByPlayer(this.scene).actorsByPlayer;
    const actors = actorsByPlayer.get(player.playerNumber!) || [];
    actors.forEach((actor) => {
      if (isGameObjectActiveInActiveScene(actor)) actor.destroy();
    });
    return true;
  }

  private handleSurrenderRejected(player: ProbableWafflePlayer) {
    console.log(`Player ${player.playerNumber} surrender rejected - continuing game`);
    // Mark surrender as rejected so AI won't offer again
    const aiPlayerHandler = getSceneSystem(this.scene, AiPlayerHandler);
    if (aiPlayerHandler) {
      const aiController = aiPlayerHandler.getAiPlayerController(player.playerNumber!);
      if (aiController) {
        aiController.blackboard.surrenderRejected = true;
      }
    }
  }

  /**
   * Evaluates terminal game conditions while respecting campaign-owned outcome dispatch.
   * It avoids starting generic win/defeat paths for campaign scenes, allowing the mission runtime to decide scripted victory and failure transitions.
   */
  private checkWinConditions(): boolean {
    const players = this.players;
    const currentPlayerNumber = this.currentPlayerNumber;
    const currentPlayer = this.currentPlayer;
    if (this.winConditions.noEnemyPlayersLeft) {
      // Check if there are no enemy players left
      const enemyPlayers = players.filter(
        (player) =>
          player.playerNumber !== currentPlayer.playerNumber &&
          player.playerController.data.playerDefinition!.team !==
            currentPlayer.playerController.data.playerDefinition!.team &&
          !player.playerController.data.leftOrKilled
      );
      if (enemyPlayers.length === 0) {
        console.log("No enemy players left, win condition met.");
        return true; // No enemy players left, consider it a win
      }
    }
    if (this.winConditions.timeReachedInMinutes) {
      const elapsedTime = this.getElapsedGameMinutes();
      if (elapsedTime >= this.winConditions.timeReachedInMinutes) {
        return true; // Time limit reached, consider it a win
      }
    }
    if (this.winConditions.kills) {
      // Check if current player has reached the required number of kills
      const actorKilledEvents = currentPlayer.playerState.data.summary.filter((s) => s.type === "unit_killed");
      const totalKills = actorKilledEvents.reduce((acc, event) => acc + (event.data?.kills || 0), 0);
      if (totalKills >= this.winConditions.kills) {
        console.log("Required number of kills reached, win condition met.");
        return true; // Required number of kills reached
      }
    }
    if (this.winConditions.resources) {
      // Check if current player has collected the required resources
      const playerResources = currentPlayer.playerState.data.resources;
      for (const [resourceType, requiredAmount] of this.winConditions.resources.entries()) {
        const currentAmount = playerResources[resourceType] || 0;
        if (currentAmount < requiredAmount) {
          return false; // Not enough resources
        }
      }
      console.log("All required resources collected, win condition met.");
      return true; // All required resources collected
    }
    if (this.winConditions.actorsTotal) {
      // Check if current player has the required number of actors
      const actors = this.actorsByPlayer?.get(currentPlayerNumber) || [];
      if (actors.length >= this.winConditions.actorsTotal) {
        console.log("Required number of actors reached, win condition met.");
        return true; // Required number of actors reached
      }
    }
    if (this.winConditions.actorsOfType) {
      // Check if current player has the required number of specific actors
      const actors = this.actorsByPlayer?.get(currentPlayerNumber) || [];
      for (const [actorType, requiredAmount] of this.winConditions.actorsOfType.entries()) {
        const count = actors.filter((actor) => actor.name === actorType).length;
        if (count < requiredAmount) {
          return false; // Not enough actors of the required type
        }
      }
      console.log("All required actors of specific types collected, win condition met.");
      return true; // All required actors of specific types collected
    }
    return false;
  }

  private checkLoseConditions(): boolean {
    const currentPlayerNumber = this.currentPlayerNumber;
    if (this.loseConditions.allActorsMustBeEliminated) {
      // Check if current player has no owning actors left
      if (this.currentPlayer.playerController.data.leftOrKilled) {
        console.log("All actors eliminated, lose condition met.");
        return true; // No actors left, consider it a loss
      }
    }
    if (this.loseConditions.allBuildingsMustBeEliminated) {
      const actors = this.actorsByPlayer?.get(currentPlayerNumber) || [];
      // Check if current player has no owning buildings left (actors with constructionSite component, excluding traps)
      const buildings = actors.filter(
        (actor) => !isActorTrap(actor) && getActorComponent(actor, ConstructionSiteComponent)
      );
      if (buildings.length === 0) {
        console.log("All buildings eliminated, lose condition met.");
        this.markPlayerLeftOrKilled(this.currentPlayer);
        return true; // No buildings left, consider it a loss
      }
    }
    return false;
  }

  private checkTieConditions(): boolean {
    if (this.tieConditions.maximumTimeLimitInMinutes) {
      const elapsedTime = this.getElapsedGameMinutes();
      if (elapsedTime >= this.tieConditions.maximumTimeLimitInMinutes) {
        console.log("Maximum time limit reached, tie condition met.");
        return true; // Time limit reached, consider it a tie
      }
    }
    return false;
  }

  private getElapsedGameMinutes(): number {
    const currentTick = getSceneService(this.scene, SimulationTickService)?.currentTick ?? 0;
    return currentTick / 20 / 60;
  }

  private selfQuit() {
    this.ensureCurrentPlayerPrepared();
    this.markPlayerLeftOrKilled(this.currentPlayer);
    console.log(`Player ${this.currentPlayer.playerNumber} has quit the game.`);

    // Update ScoreTracker: only the quitting player gets Quit; already-eliminated players get Loss;
    // still-active players remain Pending since the match may continue without us.
    const scoreTracker = getSceneSystem(this.scene, ScoreTracker);
    if (scoreTracker) {
      this.getJoinedPlayers().forEach((player) => {
        if (player.playerNumber === undefined) return;
        if (player.playerNumber === this.currentPlayerNumber) {
          scoreTracker.setPlayerResult(player.playerNumber, GameResultStatus.Quit);
        } else if (player.playerController.data.leftOrKilled) {
          scoreTracker.setPlayerResult(player.playerNumber, GameResultStatus.Loss);
        } else {
          scoreTracker.setPlayerResult(player.playerNumber, GameResultStatus.Pending);
        }
      });
      scoreTracker.finalizeScores();
      scoreTracker.stop();
    }

    // Quit is a per-player exit. Route only this client to the score screen and
    // let the remaining players finish through the normal shared win/loss flow.
    this.navigateToScoreScreenLocally();
    this.stop();
  }

  /**
   * leftOrKilled is shared match state. When a player quits or is eliminated we
   * must relay it, otherwise other clients keep evaluating stale opponents and
   * never resolve the remaining player's win condition.
   */
  private markPlayerLeftOrKilled(player: ProbableWafflePlayer) {
    if (player.playerController.data.leftOrKilled) {
      return;
    }

    player.playerController.data.leftOrKilled = true;
    if (
      player.playerNumber === undefined ||
      this.scene.baseGameData.gameInstance.gameInstanceMetadata.data.type === ProbableWaffleGameInstanceType.Replay
    ) {
      return;
    }

    getSceneSystem(this.scene, ScoreTracker)?.setPlayerEliminated?.(player.playerNumber, Date.now());

    this.scene.communicator.playerChanged?.send({
      property: ProbableWafflePlayerDataChangeProperties.LeftOrKilledChanged,
      gameInstanceId: this.scene.gameInstanceId,
      emitterUserId: this.scene.userId,
      data: {
        playerNumber: player.playerNumber,
        playerControllerData: {
          leftOrKilled: true
        }
      }
    });
  }

  private getJoinedPlayers(): ProbableWafflePlayer[] {
    return (this.players ?? getPlayersFromScene<ProbableWafflePlayer>(this.scene)).filter(
      (player) => player.playerController.data.playerDefinition?.player.joined !== false
    );
  }

  private ensureCurrentPlayerPrepared() {
    if (this.currentPlayer && this.currentPlayerNumber !== undefined) {
      return;
    }

    this.prepareData();
  }

  private winGame() {
    // Update ScoreTracker with team-aware results
    const scoreTracker = getSceneSystem(this.scene, ScoreTracker);
    if (scoreTracker) {
      const winningTeam = this.currentPlayer.playerController.data.playerDefinition?.team;
      this.getJoinedPlayers().forEach((player) => {
        if (player.playerNumber === undefined) return;
        const isWinner =
          player.playerNumber === this.currentPlayerNumber ||
          (winningTeam !== undefined && player.playerController.data.playerDefinition?.team === winningTeam);
        scoreTracker.setPlayerResult(player.playerNumber, isWinner ? GameResultStatus.Win : GameResultStatus.Loss);
      });

      scoreTracker.finalizeScores();
      scoreTracker.stop();
    }

    this.createEndGameLayer("You have won the game!", () => {
      this.broadcastScoreScreenTransition();
    });
    this.stop();
  }

  private loseGame() {
    const joinedPlayers = this.getJoinedPlayers();
    const activeTeams = new Set(
      joinedPlayers
        .filter((player) => !player.playerController.data.leftOrKilled)
        .map((player) => player.playerController.data.playerDefinition?.team)
    );
    if (
      this.scene.isHost &&
      !this.selfConceded &&
      this.scene.baseGameData.gameInstance.gameInstanceMetadata.data.type === ProbableWaffleGameInstanceType.Skirmish &&
      activeTeams.size >= 2 &&
      !this.checkTieConditions()
    ) {
      this.awaitingDefeatChoice = true;
      this.scene.baseGameData.inputRevoked = true;
      getSceneSystem(this.scene, ScoreTracker)?.setPlayerResult(this.currentPlayerNumber, GameResultStatus.Loss);
      this.createEndGameLayer(
        "You have lost the game.",
        () => {
          this.finalizePartialObserverScores();
          this.stop();
          this.navigateToScoreScreenLocally();
        },
        () => {
          emitEventSelection(this.scene, "selection.cleared");
          getSceneComponent(this.scene, SelectionGroupsComponent)?.clearGroups();
          getSceneComponent(this.scene, BuildingCursor)?.stop();
          getSceneService(this.scene, SpellCursor)?.deactivate();
          this.scene.baseGameData.observerAfterDefeat = true;
          (this.scene.scene.get("HudProbableWaffle") as HudProbableWaffle | undefined)?.enterObserverView();
          this.awaitingDefeatChoice = false;
        }
      );
      return;
    }

    const matchStillOngoing = activeTeams.size >= 2;
    const winningTeam = activeTeams.size === 1 ? [...activeTeams][0] : undefined;

    // Update ScoreTracker with team-aware results
    const scoreTracker = getSceneSystem(this.scene, ScoreTracker);
    if (scoreTracker) {
      joinedPlayers.forEach((player) => {
        if (player.playerNumber === undefined) return;
        if (player.playerNumber === this.currentPlayerNumber) {
          scoreTracker.setPlayerResult(player.playerNumber, GameResultStatus.Loss);
        } else if (matchStillOngoing) {
          scoreTracker.setPlayerResult(
            player.playerNumber,
            player.playerController.data.leftOrKilled ? GameResultStatus.Loss : GameResultStatus.Pending
          );
        } else if (
          winningTeam !== undefined &&
          player.playerController.data.playerDefinition?.team === winningTeam
        ) {
          scoreTracker.setPlayerResult(player.playerNumber, GameResultStatus.Win);
        } else {
          scoreTracker.setPlayerResult(player.playerNumber, GameResultStatus.Loss);
        }
      });

      scoreTracker.finalizeScores();
      scoreTracker.stop();
    }

    this.createEndGameLayer("You have lost the game.", () => {
      if (matchStillOngoing) {
        this.navigateToScoreScreenLocally();
      } else {
        this.broadcastScoreScreenTransition();
      }
    });
    this.stop();
  }

  private tieGame() {
    // Update ScoreTracker with tie results for all joined players
    const scoreTracker = getSceneSystem(this.scene, ScoreTracker);
    if (scoreTracker) {
      this.getJoinedPlayers().forEach((player) => {
        if (player.playerNumber === undefined) return;
        scoreTracker.setPlayerResult(player.playerNumber, GameResultStatus.Tie);
      });

      scoreTracker.finalizeScores();
      scoreTracker.stop();
    }

    this.createEndGameLayer("The game ended in a tie!", () => {
      this.broadcastScoreScreenTransition();
    });
    this.stop();
  }

  private broadcastScoreScreenTransition() {
    const baseGameData = getBaseGameDataFromScene<ProbableWaffleGameData>(this.scene);
    const communicator = baseGameData.communicator;
    if (this.scene.isHost) {
      const snapshots = getSceneService(this.scene, SnapshotService);
      for (const spectator of baseGameData.gameInstance.spectators) {
        if (spectator.data.userId) snapshots?.sendSnapshot(this.scene, spectator.data.userId, "spectator-final");
      }
    }
    // Win/loss/tie are match-wide outcomes, so this session-state transition
    // must be broadcast to every client that is still attached to the match.
    communicator.gameInstanceMetadataChanged?.send({
      property: "sessionState",
      gameInstanceId: baseGameData.gameInstance.gameInstanceMetadata.data.gameInstanceId!,
      data: { sessionState: GameSessionState.ToScoreScreen },
      emitterUserId: baseGameData.user.userId
    });
  }

  private navigateToScoreScreenLocally() {
    const baseGameData = getBaseGameDataFromScene<ProbableWaffleGameData>(this.scene);
    const communicator = baseGameData.communicator;
    // Local-only quit redirect: peers should keep simulating until their own
    // global end condition resolves and broadcasts the match-wide transition.
    communicator.gameInstanceMetadataChanged?.sendLocally({
      property: "sessionState",
      gameInstanceId: baseGameData.gameInstance.gameInstanceMetadata.data.gameInstanceId!,
      data: { sessionState: GameSessionState.ToScoreScreen },
      emitterUserId: baseGameData.user.userId
    });
  }

  private createEndGameLayer = (message: string, callback: () => void, watchCallback?: () => void) => {
    const layer = SceneDialogHelper.showDialog<EndGameDialog>(this.scene, "EndGameDialog");
    setTimeout(() => {
      if (!layer.scene.isActive()) return;
      layer.setMessage(message);
      layer.setCallback(callback);
      if (watchCallback) layer.setWatchCallback(watchCallback);
    }, 100);
  };

  private stop() {
    this.stopped = true;
  }

  private destroy() {
    this.simulationTickSub?.unsubscribe();
    this.scene.events.off(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.quitSubscription?.unsubscribe();
    this.playerLeftOrKilledSubscription?.unsubscribe();
    this.currentDelay?.remove();
  }
}
