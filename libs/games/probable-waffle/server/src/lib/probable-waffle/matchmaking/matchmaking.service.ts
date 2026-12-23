import { BadRequestException, Injectable } from "@nestjs/common";
import {
  createPlayerLobbyDefinition,
  type DifficultyModifiers,
  FactionType,
  getMapMaxPlayers,
  getRandomFactionType,
  type MapTuning,
  type MatchmakingActivity,
  MatchmakingTeamConfiguration,
  type PendingMatchmakingGameInstance,
  type PositionPlayerDefinition,
  ProbableWaffleGameInstance,
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility,
  ProbableWaffleGameMode,
  type ProbableWaffleGameModeData,
  type ProbableWaffleGameStateData,
  ProbableWaffleLevels,
  ProbableWaffleMapEnum,
  type ProbableWafflePlayerControllerData,
  ProbableWafflePlayerType,
  ProbableWaffleTerrainVisibility,
  type RequestGameSearchForMatchMakingDto
} from "@fuzzy-waddle/probable-waffle-protocol";
import { GameSessionState, type GameInstanceId, type UserId } from "@fuzzy-waddle/platform-game-sessions";
import { type User } from "@supabase/supabase-js";
import { Cron, CronExpression } from "@nestjs/schedule";
import { type MatchmakingServiceInterface } from "./matchmaking.service.interface";
import { GameInstanceService } from "../game-instance/game-instance.service";
import { RoomServerService } from "../game-room/room-server.service";
import { GameInstanceGateway } from "../game-instance/game-instance.gateway";
import { GameSessionService } from "../game-session/game-session.service";
import { GameInstanceHolderService } from "../game-instance/game-instance-holder.service";
import { PresenceService } from "@fuzzy-waddle/platform-identity/server/social/presence.service";

@Injectable()
export class MatchmakingService implements MatchmakingServiceInterface {
  private pendingMatchmakingGameInstances: PendingMatchmakingGameInstance[] = [];

  constructor(
    private readonly gameInstanceService: GameInstanceService,
    private readonly roomServerService: RoomServerService,
    private readonly gameInstanceGateway: GameInstanceGateway,
    private readonly gameSessionService: GameSessionService,
    private readonly gameInstanceHolderService: GameInstanceHolderService,
    private readonly presenceService: PresenceService
  ) {}

  /** Use the queue and game state directly so hidden rooms and multi-player queues are counted correctly. */
  getActivity(): MatchmakingActivity {
    const online = new Set<UserId>(this.presenceService.onlineUserIds());
    const inGame = new Set<UserId>();
    for (const game of this.gameInstanceHolderService.openGameInstances) {
      const state = game.gameInstanceMetadata.data.sessionState;
      if (
        state !== GameSessionState.MovingPlayersToGame &&
        state !== GameSessionState.StartingTheGame &&
        state !== GameSessionState.InProgress
      ) {
        continue;
      }
      for (const player of game.players) {
        const { userId, playerDefinition } = player.playerController.data;
        if (userId && online.has(userId) && playerDefinition?.playerType === ProbableWafflePlayerType.Human) {
          inGame.add(userId);
        }
      }
    }

    const searching = new Set<UserId>();
    for (const { gameInstance } of this.pendingMatchmakingGameInstances) {
      if (gameInstance.gameInstanceMetadata.data.sessionState !== GameSessionState.NotStarted) continue;
      for (const player of gameInstance.players) {
        const { userId } = player.playerController.data;
        if (userId && online.has(userId) && !inGame.has(userId)) searching.add(userId);
      }
    }
    return { online: online.size, searching: searching.size, inGame: inGame.size };
  }
  /**
   * remove game instances that have been started more than N time ago
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  handleCron() {
    this.pendingMatchmakingGameInstances = this.pendingMatchmakingGameInstances.filter((gi) => {
      const minutesAgo = 1000 * 60 * 15; // 15 minutes
      const started = gi.gameInstance.gameInstanceMetadata.data.createdOn;
      const lastUpdated = gi.gameInstance.gameInstanceMetadata.data.updatedOn;
      const now = new Date();
      // is old if started is more than N minutes ago and lastUpdated is null or more than N minutes ago
      const startedMoreThanNMinutesAgo = started!.getTime() + minutesAgo < now.getTime();
      const lastUpdatedMoreThanNMinutesAgo = !lastUpdated || lastUpdated.getTime() + minutesAgo < now.getTime();
      const isOld = startedMoreThanNMinutesAgo && lastUpdatedMoreThanNMinutesAgo;
      if (isOld) {
        this.roomServerService.roomEvent("removed", gi.gameInstance, null);
        console.log("Ashes of the Ancients - Cron - Pending matchmaking instance removed");
      }
      return !isOld;
    });
  }

  async requestGameSearchForMatchMaking(matchMakingDto: RequestGameSearchForMatchMakingDto, user: User): Promise<void> {
    if (
      !Array.isArray(matchMakingDto.mapPoolIds) ||
      matchMakingDto.mapPoolIds.length === 0 ||
      matchMakingDto.mapPoolIds.some(
        (id) =>
          !ProbableWaffleLevels[id as ProbableWaffleMapEnum] ||
          ProbableWaffleLevels[id as ProbableWaffleMapEnum].testOnly
      )
    ) {
      throw new BadRequestException("Matchmaking map pool contains an unavailable map");
    }
    const pendingMatchmakingGameInstance = this.findGameInstanceForMatchMaking(matchMakingDto);
    if (pendingMatchmakingGameInstance) {
      await this.joinGameInstanceForMatchmaking(pendingMatchmakingGameInstance, matchMakingDto, user);
      return;
    } else {
      this.createGameInstanceForMatchmaking(matchMakingDto, user);
    }
  }

  async stopRequestGameSearchForMatchmaking(user: User): Promise<void> {
    // remove self as player from pending matchmaking game instances
    // if game instance has no players left, then remove it
    const pendingMatchMakingGameInstance = this.pendingMatchmakingGameInstances.find((gi) =>
      gi.gameInstance.players.some((p) => p.playerController.data.userId === user.id)
    );
    if (!pendingMatchMakingGameInstance) return;
    const gameInstanceId = pendingMatchMakingGameInstance.gameInstance.gameInstanceMetadata.data.gameInstanceId;
    if (!gameInstanceId) return;
    const player = pendingMatchMakingGameInstance.gameInstance.players.find(
      (p) => p.playerController.data.userId === user.id
    );
    if (!player) return;

    this.roomServerService.roomEvent("player.left", pendingMatchMakingGameInstance.gameInstance, user);
    pendingMatchMakingGameInstance.gameInstance.players = pendingMatchMakingGameInstance.gameInstance.players.filter(
      (p) => p.playerController.data.userId !== user.id
    );
    console.log("Ashes of the Ancients - Player left pending matchmaking instance", user.id);

    if (pendingMatchMakingGameInstance.gameInstance.players.length === 0) {
      this.removePendingMatchmakingGameInstance(gameInstanceId);
      this.gameInstanceService.stopGameInstance(gameInstanceId, user);
    }
  }

  private promoteGameInstanceToLoaded(gameInstance: ProbableWaffleGameInstance, user: User) {
    const gameInstanceId = gameInstance.gameInstanceMetadata.data.gameInstanceId;
    if (!gameInstanceId) return;
    this.pendingMatchmakingGameInstances = this.pendingMatchmakingGameInstances.filter(
      (gi) =>
        gi.gameInstance.gameInstanceMetadata.data.gameInstanceId !==
        gameInstance.gameInstanceMetadata.data.gameInstanceId
    );
    gameInstance.gameInstanceMetadata.data.sessionState = GameSessionState.MovingPlayersToGame;
    this.gameInstanceGateway.emitGameFound({
      userIds: gameInstance.players.map((p) => p.playerController.data.userId!),
      gameInstanceId
    });
    this.roomServerService.roomEvent("game_instance_metadata", gameInstance, user);
    console.log("Ashes of the Ancients - Matchmaking game fully loaded", gameInstanceId);

    // Create game session in database
    const humanPlayerCount = gameInstance.players.filter(
      (p) => p.playerController.data.playerDefinition?.playerType !== 1 // 1 = AI
    ).length;

    this.gameSessionService
      .createSession({
        gameInstanceId,
        gameType: "Matchmaking",
        mapId: gameInstance.gameMode!.data.map!,
        createdByUserId: user.id,
        humanPlayerCount
      })
      .catch((error) => {
        console.error("Failed to create game session:", error);
        // Don't throw - game can continue without DB tracking
      });
  }

  private async joinGameInstanceForMatchmaking(
    pendingMatchmakingGameInstance: PendingMatchmakingGameInstance,
    matchMakingDto: RequestGameSearchForMatchMakingDto,
    user: User
  ) {
    const gameInstance = pendingMatchmakingGameInstance.gameInstance;
    // PLAYER:
    const player = this.getNewPlayer(
      gameInstance,
      user.id,
      matchMakingDto.factionType,
      pendingMatchmakingGameInstance.teamConfiguration
    );
    gameInstance.addPlayer(player);
    this.roomServerService.roomEvent("player.joined", gameInstance, user);

    // GAME MODE
    const mapPoolIds = pendingMatchmakingGameInstance.commonMapPoolIds;
    const randomMapId = mapPoolIds[Math.floor(Math.random() * mapPoolIds.length)] as ProbableWaffleMapEnum;
    gameInstance.gameMode = this.getNewMatchmakingGameMode(randomMapId);
    this.roomServerService.roomEvent("game_mode", gameInstance, user);

    // emit game found event when all players have joined
    const maxPlayers = getMapMaxPlayers(ProbableWaffleLevels[randomMapId].mapInfo);
    if (gameInstance.players.length === maxPlayers) {
      // GAME METADATA
      this.promoteGameInstanceToLoaded(gameInstance, user);
    }
  }

  private createGameInstanceForMatchmaking(matchMakingDto: RequestGameSearchForMatchMakingDto, user: User) {
    // create new one
    const newGameInstance = new ProbableWaffleGameInstance({
      gameInstanceMetadataData: {
        name: "Matchmaking",
        createdBy: user.id,
        type: ProbableWaffleGameInstanceType.Matchmaking,
        visibility: ProbableWaffleGameInstanceVisibility.Public,
        startOptions: {},
        rndSeed: Math.floor(Math.random() * 1000000)
      },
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
        mapTuning: { unitCap: 100 },
        difficultyModifiers: {} satisfies DifficultyModifiers,
        terrainVisibility: ProbableWaffleTerrainVisibility.MapExplored,
        startingResources: "standard",
        gatherRateMultiplier: 1,
        dayNightMode: "default"
      } satisfies ProbableWaffleGameModeData,
      gameStateData: {} as ProbableWaffleGameStateData
    });

    const teamConfiguration = matchMakingDto.teamConfiguration ?? MatchmakingTeamConfiguration.FreeForAll;
    const player = this.getNewPlayer(newGameInstance, user.id, matchMakingDto.factionType, teamConfiguration);
    newGameInstance.addPlayer(player);

    this.pendingMatchmakingGameInstances.push({
      gameInstance: newGameInstance,
      commonMapPoolIds: matchMakingDto.mapPoolIds,
      teamConfiguration
    });
    this.gameInstanceService.addGameInstance(newGameInstance, user);

    console.log(
      "Ashes of the Ancients - Game instance created for matchmaking",
      this.pendingMatchmakingGameInstances.length
    );
  }

  private findGameInstanceForMatchMaking(
    matchMakingDto: RequestGameSearchForMatchMakingDto
  ): PendingMatchmakingGameInstance | null {
    const requestedTeamConfig = matchMakingDto.teamConfiguration ?? MatchmakingTeamConfiguration.FreeForAll;
    const availableMatchmakingGameInstances = this.pendingMatchmakingGameInstances.filter(
      (gi) =>
        gi.gameInstance.gameInstanceMetadata.data.sessionState === GameSessionState.NotStarted &&
        gi.gameInstance.gameInstanceMetadata.data.type === ProbableWaffleGameInstanceType.Matchmaking &&
        gi.teamConfiguration === requestedTeamConfig
    );

    // find game instance that has at least 1 map in common
    // noinspection UnnecessaryLocalVariableJS
    const foundGameInstanceWithCommonMap = availableMatchmakingGameInstances.find((gi) => {
      const mapPoolIds = gi.commonMapPoolIds;
      // noinspection UnnecessaryLocalVariableJS
      const hasCommonMap = matchMakingDto.mapPoolIds.some((mapId) => mapPoolIds.includes(mapId));
      return hasCommonMap;
    });

    // if found, then remove commonMapPoolIds that are not in matchMakingDto.mapPoolIds
    if (foundGameInstanceWithCommonMap) {
      foundGameInstanceWithCommonMap.commonMapPoolIds = foundGameInstanceWithCommonMap.commonMapPoolIds.filter(
        (mapId) => matchMakingDto.mapPoolIds.includes(mapId)
      );
    }

    return foundGameInstanceWithCommonMap ?? null;
  }

  private getNewPlayer(
    gameInstance: ProbableWaffleGameInstance,
    userId: UserId,
    factionType: FactionType | null,
    teamConfiguration: MatchmakingTeamConfiguration
  ) {
    const randomFactionType = getRandomFactionType();
    const playerNumber = gameInstance.players.length + 1;
    const playerPosition = gameInstance.players.length;

    // Calculate team based on team configuration
    const team = this.calculateTeamNumber(playerPosition, teamConfiguration);

    console.log(
      "Ashes of the Ancients - New player",
      playerNumber,
      "FactionType",
      factionType ?? randomFactionType,
      "Team",
      team
    );

    const playerDefinition = {
      player: createPlayerLobbyDefinition(playerNumber, playerPosition),
      factionType: factionType ?? randomFactionType,
      playerType: ProbableWafflePlayerType.Human,
      team
    } satisfies PositionPlayerDefinition;
    // noinspection UnnecessaryLocalVariableJS
    const player = gameInstance.initPlayer({
      userId,
      playerDefinition
    } satisfies ProbableWafflePlayerControllerData);
    return player;
  }

  private getNewMatchmakingGameMode(mapId: ProbableWaffleMapEnum): ProbableWaffleGameMode {
    const gameModeData = {
      map: mapId,
      terrainVisibility: ProbableWaffleTerrainVisibility.MapExplored,
      startingResources: "standard",
      gatherRateMultiplier: 1,
      dayNightMode: "default",
      difficultyModifiers: {} satisfies DifficultyModifiers,
      tieConditions: {
        maximumTimeLimitInMinutes: 60
      },
      winConditions: {
        noEnemyPlayersLeft: true
      },
      loseConditions: {
        allBuildingsMustBeEliminated: true
      },
      mapTuning: {
        unitCap: 100
      } satisfies MapTuning
    } satisfies ProbableWaffleGameModeData;
    return new ProbableWaffleGameMode(gameModeData);
  }

  private removePendingMatchmakingGameInstance(gameInstanceId: GameInstanceId) {
    this.pendingMatchmakingGameInstances = this.pendingMatchmakingGameInstances.filter(
      (gi) => gi.gameInstance.gameInstanceMetadata.data.gameInstanceId !== gameInstanceId
    );
  }

  /**
   * Calculate team number based on player position and team configuration
   * @param playerPosition - 0-indexed player position
   * @param teamConfiguration - The team configuration mode
   * @returns The team number (1-indexed)
   */
  private calculateTeamNumber(playerPosition: number, teamConfiguration: MatchmakingTeamConfiguration): number {
    switch (teamConfiguration) {
      case MatchmakingTeamConfiguration.FreeForAll:
        // Each player gets their own team (1-indexed)
        return playerPosition + 1;

      case MatchmakingTeamConfiguration.TwoVsTwo:
        // Players 0,1 are team 1, players 2,3 are team 2
        return playerPosition < 2 ? 1 : 2;

      case MatchmakingTeamConfiguration.ThreeVsThree:
        // Players 0,1,2 are team 1, players 3,4,5 are team 2
        return playerPosition < 3 ? 1 : 2;

      case MatchmakingTeamConfiguration.FourVsFour:
        // Players 0,1,2,3 are team 1, players 4,5,6,7 are team 2
        return playerPosition < 4 ? 1 : 2;

      default:
        // Default to FFA behavior
        return playerPosition + 1;
    }
  }
}
