import { Injectable } from "@nestjs/common";
import { type User } from "@supabase/supabase-js";
import {
  type GameInstanceDataDto,
  type GameInstanceId,
  GameSessionState,
  type RoomAction,
  type SpectatorAction
} from "@fuzzy-waddle/platform-game-sessions";
import {
  type LittleMuncherGameCreateDto,
  LittleMuncherGameInstance,
  type LittleMuncherGameInstanceData,
  type LittleMuncherRoom,
  type LittleMuncherRoomEvent,
  type LittleMuncherSpectatorEvent
} from "@fuzzy-waddle/little-muncher-protocol";
import { Cron, CronExpression } from "@nestjs/schedule";
import { GameInstanceGateway } from "./game-instance.gateway";
import { type GameInstanceServiceInterface } from "./game-instance.service.interface";

@Injectable()
export class GameInstanceService implements GameInstanceServiceInterface {
  openGameInstances: LittleMuncherGameInstance[] = [];

  constructor(private readonly gameInstanceGateway: GameInstanceGateway) {}

  async startGame(body: GameInstanceDataDto, user: User) {
    const displayName =
      (typeof user.user_metadata?.["display_name"] === "string" && user.user_metadata["display_name"].trim()) ||
      (typeof user.user_metadata?.["full_name"] === "string" && user.user_metadata["full_name"].trim()) ||
      undefined;
    const newGameInstance = new LittleMuncherGameInstance({
      gameInstanceMetadataData: {
        gameInstanceId: body.gameInstanceId,
        createdBy: user.id,
        name: displayName
      },
      players: [{ playerControllerData: { userId: user.id } }]
    });
    this.openGameInstances.push(newGameInstance);
    console.log("Little Muncher - Game instance created on server. Open instances: " + this.openGameInstances.length);
  }

  async stopGame(body: GameInstanceDataDto, user: User) {
    const gameInstance = this.findGameInstance(body.gameInstanceId);
    if (!gameInstance) return;
    if (!this.checkIfPlayerIsCreator(gameInstance, user)) return;
    const wasInProgress = gameInstance.gameInstanceMetadata.data.sessionState === GameSessionState.InProgress;
    this.openGameInstances = this.openGameInstances.filter(
      (gi) => gi.gameInstanceMetadata.data.gameInstanceId !== body.gameInstanceId
    );
    if (wasInProgress) {
      this.gameInstanceGateway.emitRoom(this.getRoomEvent(gameInstance, "removed"));
    }
    console.log("Little Muncher - Game instance deleted on server. Remaining: " + this.openGameInstances.length);
  }

  async startLevel(body: LittleMuncherGameCreateDto, user: User) {
    const gameInstance = this.findGameInstance(body.gameInstanceId);
    if (!gameInstance) return;
    if (!this.checkIfPlayerIsCreator(gameInstance, user)) return;
    gameInstance.initGame(
      {
        hill: body.level.hill
      },
      body.seed
    );
    gameInstance.gameInstanceMetadata.data.sessionState = GameSessionState.InProgress;
    console.log("Little Muncher - Game mode set on server", body.level.hill);
    this.gameInstanceGateway.emitRoom(this.getRoomEvent(gameInstance, "added"));
  }

  async spectatorJoined(body: GameInstanceDataDto, user: User): Promise<LittleMuncherGameInstanceData> {
    const gameInstance = this.findGameInstance(body.gameInstanceId);
    if (!gameInstance) throw new Error("Game instance not found");
    gameInstance.initSpectator({
      userId: user.id
    });
    console.log("Little Muncher - Spectator joined", user.id);
    this.gameInstanceGateway.emitSpectator(
      this.getSpectatorEvent(user, this.getGameInstanceToRoom(gameInstance), body.gameInstanceId, "joined")
    );
    return gameInstance.data;
  }

  async spectatorLeft(body: GameInstanceDataDto, user: User) {
    const gameInstance = this.findGameInstance(body.gameInstanceId);
    if (!gameInstance) return;
    gameInstance.removeSpectator(user.id);
    console.log("Little Muncher - spectator left", user.id);
    this.gameInstanceGateway.emitSpectator(
      this.getSpectatorEvent(user, this.getGameInstanceToRoom(gameInstance), body.gameInstanceId, "left")
    );
  }

  async stopLevel(body: GameInstanceDataDto, user: User) {
    const gameInstance = this.findGameInstance(body.gameInstanceId);
    if (!gameInstance) return;
    if (!this.checkIfPlayerIsCreator(gameInstance, user)) return;
    gameInstance.stopLevel();
    console.log("Little Muncher - Game mode deleted on server");

    this.gameInstanceGateway.emitRoom(this.getRoomEvent(gameInstance, "removed"));
  }

  async getSpectatorRooms(user: User): Promise<LittleMuncherRoom[]> {
    return this.openGameInstances
      .filter(
        (gi) =>
          gi.gameInstanceMetadata.data.sessionState === GameSessionState.InProgress &&
          gi.gameInstanceMetadata.data.createdBy !== user.id
      )
      .map((gameInstance) => this.getGameInstanceToRoom(gameInstance));
  }

  getGameInstanceToRoom(gameInstance: LittleMuncherGameInstance): LittleMuncherRoom {
    return {
      gameInstanceMetadataData: gameInstance.gameInstanceMetadata.data,
      gameModeData: gameInstance.gameMode!
    };
  }

  getRoomEvent(gameInstance: LittleMuncherGameInstance, action: RoomAction): LittleMuncherRoomEvent {
    return {
      room: this.getGameInstanceToRoom(gameInstance),
      action
    };
  }

  getSpectatorEvent(
    user: User,
    room: LittleMuncherRoom,
    gameInstanceId: GameInstanceId,
    action: SpectatorAction
  ): LittleMuncherSpectatorEvent {
    return {
      user_id: user.id,
      room,
      action,
      gameInstanceId
    };
  }

  /**
   * remove game instances that have been started more than N time ago
   */
  @Cron(CronExpression.EVERY_5_MINUTES)
  handleCron() {
    this.openGameInstances = this.openGameInstances.filter((gi) => {
      const minutesAgo = 1000 * 60 * 15; // 15 minutes
      const started = gi.gameInstanceMetadata.data.createdOn;
      const lastUpdated = gi.gameInstanceMetadata.data.updatedOn;
      const now = new Date();
      // is old if started is more than N minutes ago and lastUpdated is null or more than N minutes ago
      const startedMoreThanNMinutesAgo = started!.getTime() + minutesAgo < now.getTime();
      const lastUpdatedMoreThanNMinutesAgo = !lastUpdated || lastUpdated.getTime() + minutesAgo < now.getTime();
      const isOld = startedMoreThanNMinutesAgo && lastUpdatedMoreThanNMinutesAgo;
      if (isOld) {
        this.gameInstanceGateway.emitRoom(this.getRoomEvent(gi, "removed"));
      }
      return !isOld;
    });
  }

  findGameInstance(gameInstanceId: GameInstanceId): LittleMuncherGameInstance | undefined {
    return this.openGameInstances.find(
      (gameInstance) => gameInstance.gameInstanceMetadata.data.gameInstanceId === gameInstanceId
    );
  }

  private checkIfPlayerIsCreator(gameInstance: LittleMuncherGameInstance, user: User) {
    return gameInstance.gameInstanceMetadata.data.createdBy === user.id;
  }
}
