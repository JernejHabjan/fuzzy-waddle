import { ForbiddenException, Injectable } from "@nestjs/common";
import { type User } from "@supabase/supabase-js";
import {
  type DifficultyModifiers,
  type MapTuning,
  ProbableWaffleCommunicators,
  type ProbableWaffleCommunicatorEventUnion,
  ProbableWaffleGameInstance,
  type ProbableWaffleGameInstanceData,
  ProbableWaffleGameInstanceVisibility,
  ProbableWaffleGameInstanceType,
  type ProbableWafflePlayerDataChangeEvent,
  type ProbableWaffleGameInstanceMetadataData,
  ProbableWaffleTerrainVisibility,
  type ProbableWaffleGameModeData,
  type ProbableWaffleGameStateData,
  ProbableWafflePlayerType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { GameSessionState, type GameInstanceId, type UserId } from "@fuzzy-waddle/platform-game-sessions";
import { Cron, CronExpression } from "@nestjs/schedule";
import { type GameInstanceServiceInterface } from "./game-instance.service.interface";
import { TextSanitizationService } from "@fuzzy-waddle/platform-chat/server/content-filters/text-sanitization.service";
import { RoomServerService } from "../game-room/room-server.service";
import { GameInstanceHolderService } from "./game-instance-holder.service";

@Injectable()
export class GameInstanceService implements GameInstanceServiceInterface {
  constructor(
    private readonly roomServerService: RoomServerService,
    private readonly gameInstanceHolderService: GameInstanceHolderService,
    private readonly textSanitizationService: TextSanitizationService
  ) {}

  addGameInstance(gameInstance: ProbableWaffleGameInstance, user: User): void {
    this.gameInstanceHolderService.addGameInstance(gameInstance);
    this.roomServerService.roomEvent("added", gameInstance, user);
    console.log(
      "Ashes of the Ancients - Game instance added. Open instances: " +
        this.gameInstanceHolderService.openGameInstances.length
    );
  }

  async createGameInstance(gameInstanceMetadataData: ProbableWaffleGameInstanceMetadataData, user: User) {
    if (gameInstanceMetadataData.createdBy !== user.id)
      throw new Error("Ashes of the Ancients - createGameInstance - createdBy must be the same as user id");
    const newGameInstance = new ProbableWaffleGameInstance({
      gameInstanceMetadataData: this.sanitizeGameInstanceMetadataData(gameInstanceMetadataData),
      gameModeData: {
        tieConditions: {
          maximumTimeLimitInMinutes: 60
        },
        winConditions: {
          noEnemyPlayersLeft: true
        },
        loseConditions: {
          allBuildingsMustBeEliminated: true
        },
        mapTuning: { unitCap: 100 } satisfies MapTuning,
        difficultyModifiers: {} satisfies DifficultyModifiers,
        terrainVisibility: ProbableWaffleTerrainVisibility.MapExplored,
        startingResources: "standard",
        gatherRateMultiplier: 1,
        dayNightMode: "default"
      } satisfies ProbableWaffleGameModeData,
      gameStateData: {} as ProbableWaffleGameStateData
    });
    this.addGameInstance(newGameInstance, user);

    console.log(
      "Ashes of the Ancients - game instance created. Open instances: " +
        this.gameInstanceHolderService.openGameInstances.length
    );
  }

  stopGameInstance(gameInstanceId: GameInstanceId, user: User) {
    const gameInstance = this.findGameInstance(gameInstanceId);
    if (!gameInstance) return;
    if (!gameInstance.isHost(user.id)) return;
    this.forceStopGameInstance(gameInstanceId, user);
  }

  forceStopGameInstance(gameInstanceId: GameInstanceId, user: User | null = null) {
    const gameInstance = this.findGameInstance(gameInstanceId);
    if (!gameInstance) return;
    this.gameInstanceHolderService.removeGameInstance(gameInstanceId);
    this.roomServerService.roomEvent("removed", gameInstance, user);
    console.log(
      "Ashes of the Ancients - game instance deleted. Remaining: " +
        this.gameInstanceHolderService.openGameInstances.length
    );
  }

  /**
   * remove game instances that have been started more than N time ago
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  handleCron() {
    const oldGameInstances = this.gameInstanceHolderService.openGameInstances.filter((gi) => {
      const minutesAgo = 1000 * 60 * 15; // 15 minutes
      const started = this.toDateOrNull(gi.gameInstanceMetadata.data.createdOn);
      const lastUpdated = this.toDateOrNull(gi.gameInstanceMetadata.data.updatedOn);
      const now = new Date();
      // is old if started is more than N minutes ago and lastUpdated is null or more than N minutes ago
      if (!started) {
        return false;
      }
      const startedMoreThanNMinutesAgo = started.getTime() + minutesAgo < now.getTime();
      const lastUpdatedMoreThanNMinutesAgo = !lastUpdated || lastUpdated.getTime() + minutesAgo < now.getTime();
      const isOld = startedMoreThanNMinutesAgo && lastUpdatedMoreThanNMinutesAgo;
      if (isOld) {
        this.roomServerService.roomEvent("removed", gi, null);
        console.log("Ashes of the Ancients - Cron - Game instance removed");
      }
      return isOld;
    });
    oldGameInstances.forEach((gi) => {
      const gameInstanceId = gi.gameInstanceMetadata.data.gameInstanceId;
      if (gameInstanceId) {
        this.gameInstanceHolderService.removeGameInstance(gameInstanceId);
      }
    });
  }

  findGameInstance(gameInstanceId: GameInstanceId): ProbableWaffleGameInstance | undefined {
    return this.gameInstanceHolderService.findGameInstance(gameInstanceId);
  }

  getOpenGameInstanceIds(): GameInstanceId[] {
    return this.gameInstanceHolderService.getOpenGameInstanceIds();
  }

  getGameInstanceData(gameInstanceId: GameInstanceId): ProbableWaffleGameInstanceData | null {
    const gameInstance = this.findGameInstance(gameInstanceId);
    if (!gameInstance) return null;
    return gameInstance.data;
  }

  electReplacementHost(
    gameInstanceId: GameInstanceId,
    previousHostUserId: UserId,
    isUserDisconnected: (userId: UserId, gameInstanceId: GameInstanceId) => boolean
  ): { currentHostUserId: UserId; currentHostPlayerNumber: number } | null {
    const gameInstance = this.findGameInstance(gameInstanceId);
    if (!gameInstance) {
      return null;
    }

    const nextHost = gameInstance.players
      .filter(
        (player) =>
          player.playerController.data.playerDefinition?.playerType === ProbableWafflePlayerType.Human &&
          typeof player.playerController.data.userId === "string" &&
          player.playerController.data.userId !== previousHostUserId &&
          player.playerNumber !== undefined &&
          !isUserDisconnected(player.playerController.data.userId, gameInstanceId)
      )
      .sort((a, b) => (a.playerNumber ?? Number.MAX_SAFE_INTEGER) - (b.playerNumber ?? Number.MAX_SAFE_INTEGER))[0];

    if (!nextHost?.playerController.data.userId || nextHost.playerNumber === undefined) {
      return null;
    }

    gameInstance.gameInstanceMetadata.data.currentHostUserId = nextHost.playerController.data.userId;
    gameInstance.gameInstanceMetadata.data.updatedOn = new Date();

    return {
      currentHostUserId: nextHost.playerController.data.userId,
      currentHostPlayerNumber: nextHost.playerNumber
    };
  }

  getGameInstanceDataForUser(gameInstanceId: GameInstanceId, user: User): ProbableWaffleGameInstanceData | null {
    const gameInstance = this.findGameInstance(gameInstanceId);
    if (!gameInstance) return null;
    this.ensureCanAccessGameInstance(gameInstance, user);
    return gameInstance.data;
  }

  /**
   * Public lobby setup stays readable while prospective players can join.
   * Once a match with observers disabled starts, only its participants can read it.
   */
  ensureCanAccessGameInstance(gameInstance: ProbableWaffleGameInstance, user: User): void {
    const metadata = gameInstance.gameInstanceMetadata.data;
    if (
      metadata.visibility === ProbableWaffleGameInstanceVisibility.Public &&
      (metadata.allowObservers !== false ||
        (metadata.sessionState ?? GameSessionState.NotStarted) === GameSessionState.NotStarted)
    ) {
      return;
    }
    this.ensureParticipantAccess(gameInstance, user);
  }

  private ensureParticipantAccess(gameInstance: ProbableWaffleGameInstance, user: User): void {
    if (
      gameInstance.isHost(user.id) ||
      gameInstance.isPlayer(user.id) ||
      (gameInstance.gameInstanceMetadata.data.allowObservers !== false && gameInstance.isSpectator(user.id))
    ) {
      return;
    }

    throw new ForbiddenException("Game instance access denied");
  }

  ensureCanJoinGameRoom(gameInstanceId: GameInstanceId, user: User): void {
    const gameInstance = this.requireGameInstance(gameInstanceId);
    if (gameInstance.gameInstanceMetadata.data.allowObservers === false) {
      this.ensureParticipantAccess(gameInstance, user);
      return;
    }
    this.ensureCanAccessGameInstance(gameInstance, user);
  }

  /** Chat is scoped to admitted players and permitted spectators, including in public rooms. */
  ensureCanUseRoomChat(gameInstanceId: GameInstanceId, user: User): void {
    this.ensureParticipantAccess(this.requireGameInstance(gameInstanceId), user);
  }

  /** A prospective player in a players-only lobby subscribes when the server assigns their slot. */
  shouldDeferGameRoomJoin(gameInstanceId: GameInstanceId, user: User): boolean {
    const gameInstance = this.requireGameInstance(gameInstanceId);
    const metadata = gameInstance.gameInstanceMetadata.data;
    return (
      metadata.allowObservers === false &&
      metadata.visibility === ProbableWaffleGameInstanceVisibility.Public &&
      (metadata.sessionState ?? GameSessionState.NotStarted) === GameSessionState.NotStarted &&
      !gameInstance.isHost(user.id) &&
      !gameInstance.isPlayer(user.id)
    );
  }

  /**
   * Mutations are intentionally narrower than reads:
   * hosts manage lobby metadata, players manage active state, and join/leave
   * events can only target the authenticated caller.
   *
   * This auth gate runs before the deeper multiplayer validators. It must allow
   * authoritative lockstep transport events through to those validators, or the
   * gateway can reject a valid command relay before sequence/ownership checks run.
   */
  ensureCanMutateGameInstance(body: ProbableWaffleCommunicatorEventUnion, user: User): void {
    const gameInstanceId = body.gameInstanceId;
    if (!gameInstanceId) {
      throw new ForbiddenException("Game instance mutation target missing");
    }
    const gameInstance = this.requireGameInstance(gameInstanceId);

    switch (body.communicator) {
      case "gameInstanceMetadataDataChange":
        if (!gameInstance.isHost(user.id)) {
          throw new ForbiddenException("Only the host can update game metadata");
        }
        return;
      case "gameModeDataChange":
        if (!gameInstance.isHost(user.id)) {
          throw new ForbiddenException("Only the host can update match rules");
        }
        if (gameInstance.gameInstanceMetadata.data.sessionState !== GameSessionState.NotStarted) {
          if (body.payload.property === "terrainVisibility") {
            throw new ForbiddenException("Terrain visibility cannot be changed after the match starts");
          }
          if (
            body.payload.property === "tieConditions.maximumTimeLimitInMinutes" ||
            body.payload.property === "mapTuning.unitCap" ||
            body.payload.property === "startingResources" ||
            body.payload.property === "gatherRateMultiplier" ||
            body.payload.property === "dayNightMode" ||
            body.payload.property === "loseConditions"
          ) {
            throw new ForbiddenException("Match setup options cannot be changed after the match starts");
          }
        }
        return;
      case "gameStateDataChange":
      case ProbableWaffleCommunicators.GameCommand:
      case ProbableWaffleCommunicators.StateHash:
      case ProbableWaffleCommunicators.SnapshotResponse:
      case ProbableWaffleCommunicators.DesyncAlert:
      case ProbableWaffleCommunicators.PauseChanged:
        if (!gameInstance.isPlayer(user.id)) {
          throw new ForbiddenException("Only players can update active game state");
        }
        return;
      case ProbableWaffleCommunicators.SnapshotRequest:
        if (body.payload.gameInstanceId !== gameInstanceId || body.payload.emitterUserId !== user.id) {
          throw new ForbiddenException("Snapshot requester does not match the authenticated session");
        }
        if (gameInstance.isPlayer(user.id)) return;
        if (
          gameInstance.isSpectator(user.id) &&
          body.payload.reason === "spectator-catch-up" &&
          (gameInstance.gameInstanceMetadata.data.sessionState === GameSessionState.StartingTheGame ||
            gameInstance.gameInstanceMetadata.data.sessionState === GameSessionState.InProgress)
        )
          return;
        throw new ForbiddenException("Snapshot request denied");
      case "playerDataChange":
        if (body.payload.joinSnapshot !== undefined) {
          throw new ForbiddenException("Player join snapshots are server-authored");
        }
        this.ensureCanMutatePlayerData(gameInstance, body.payload, user);
        return;
      case "spectatorDataChange":
        this.ensureUserOwnsTarget(body.payload.data?.userId ?? null, user.id, "Spectator access denied");
        if (body.payload.emitterUserId !== user.id || body.payload.gameInstanceId !== gameInstanceId) {
          throw new ForbiddenException("Spectator session mismatch");
        }
        if (body.payload.property === "joined") {
          const metadata = gameInstance.gameInstanceMetadata.data;
          if (metadata.allowObservers === false) {
            throw new ForbiddenException("Observers are disabled for this lobby.");
          }
          if (
            metadata.type !== ProbableWaffleGameInstanceType.SelfHosted ||
            metadata.visibility !== ProbableWaffleGameInstanceVisibility.Public ||
            metadata.sessionState === GameSessionState.Stopped ||
            metadata.sessionState === GameSessionState.ToScoreScreen ||
            gameInstance.isPlayer(user.id) ||
            gameInstance.isSpectator(user.id)
          ) {
            throw new ForbiddenException("Spectator join denied");
          }
        } else if (body.payload.property !== "left" || !gameInstance.isSpectator(user.id)) {
          throw new ForbiddenException("Spectator mutation denied");
        }
        return;
      default:
        throw new ForbiddenException("Game instance mutation denied");
    }
  }
  private requireGameInstance(gameInstanceId: GameInstanceId): ProbableWaffleGameInstance {
    const gameInstance = this.findGameInstance(gameInstanceId);
    if (!gameInstance) {
      throw new ForbiddenException("Game instance access denied");
    }

    return gameInstance;
  }

  private ensureCanMutatePlayerData(
    gameInstance: ProbableWaffleGameInstance,
    payload: ProbableWafflePlayerDataChangeEvent,
    user: User
  ): void {
    if (
      (payload.property === "joined" || payload.property === "joinedFromNetwork") &&
      gameInstance.isSpectator(user.id)
    ) {
      throw new ForbiddenException("Spectators cannot take a player slot");
    }
    if (gameInstance.isHost(user.id)) {
      return;
    }

    const metadata = gameInstance.gameInstanceMetadata.data;
    if (
      metadata.allowObservers === false &&
      (payload.property === "joined" ||
        (payload.property === "joinedFromNetwork" &&
          (metadata.visibility !== ProbableWaffleGameInstanceVisibility.Public ||
            (metadata.sessionState ?? GameSessionState.NotStarted) !== GameSessionState.NotStarted ||
            gameInstance.isPlayer(user.id))))
    ) {
      throw new ForbiddenException("Player join denied");
    }

    switch (payload.property) {
      case "joined":
      case "joinedFromNetwork":
      case "left":
        this.ensureUserOwnsTarget(payload.data.playerControllerData?.userId ?? null, user.id, "Player access denied");
        return;
      default:
        // playerNumber-based events can target any slot, so non-host callers must
        // also own the addressed player and not just "be a player somewhere".
        if (!gameInstance.isPlayer(user.id)) {
          throw new ForbiddenException("Only players can update their game state");
        }

        const targetPlayerNumber = payload.data.playerNumber;
        if (targetPlayerNumber == null) {
          throw new ForbiddenException("Player mutation target missing");
        }

        const targetPlayer = gameInstance.getPlayerByNumber(targetPlayerNumber);
        if (!targetPlayer) {
          throw new ForbiddenException("Player access denied");
        }

        this.ensureUserOwnsTarget(targetPlayer.playerController.data.userId ?? null, user.id, "Player access denied");
        return;
    }
  }

  private ensureUserOwnsTarget(targetUserId: string | null, currentUserId: string, message: string): void {
    if (targetUserId === currentUserId) {
      return;
    }

    throw new ForbiddenException(message);
  }

  private sanitizeGameInstanceMetadataData(
    gameInstanceMetadataData: ProbableWaffleGameInstanceMetadataData
  ): ProbableWaffleGameInstanceMetadataData {
    return {
      ...gameInstanceMetadataData,
      currentHostUserId: gameInstanceMetadataData.currentHostUserId ?? gameInstanceMetadataData.createdBy,
      name: this.textSanitizationService.cleanBadWords(gameInstanceMetadataData.name)
    };
  }

  private toDateOrNull(value: Date | string | null | undefined): Date | null {
    if (!value) {
      return null;
    }
    if (value instanceof Date) {
      return Number.isNaN(value.getTime()) ? null : value;
    }
    const parsed = new Date(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
}
