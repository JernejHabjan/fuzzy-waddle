import { Injectable } from "@nestjs/common";
import { RoomGateway } from "./room.gateway";
import { GameSessionState, type RoomAction } from "@fuzzy-waddle/platform-game-sessions";
import {
  ProbableWaffleCommunicators,
  type ProbableWaffleCommunicatorEventUnion,
  ProbableWaffleGameInstance,
  ProbableWaffleGameInstanceVisibility,
  type ProbableWaffleGetRoomsDto,
  type ProbableWafflePlayerDataChangeEvent,
  type ProbableWaffleRoom,
  type ProbableWaffleRoomEvent,
  type ProbableWaffleSpectatorDataChangeEvent
} from "@fuzzy-waddle/probable-waffle-protocol";
import { type User } from "@supabase/supabase-js";
import { GameInstanceHolderService } from "../game-instance/game-instance-holder.service";
import { type RoomServerServiceInterface } from "./room-server.service.interface";

@Injectable()
export class RoomServerService implements RoomServerServiceInterface {
  constructor(
    private readonly roomGateway: RoomGateway,
    private readonly gameInstanceHolderService: GameInstanceHolderService
  ) {}

  async getVisibleRooms(user: User, body: ProbableWaffleGetRoomsDto): Promise<ProbableWaffleRoom[]> {
    const notStarted = this.gameInstanceHolderService.openGameInstances.filter(
      (gi) => gi.gameInstanceMetadata.data.sessionState === GameSessionState.NotStarted
    );
    const visible = notStarted.filter(
      (gi) => gi.gameInstanceMetadata.data.visibility === ProbableWaffleGameInstanceVisibility.Public
    );
    const notCreatedByUser = visible.filter((gi) => gi.gameInstanceMetadata.data.createdBy !== user.id);
    const filteredByMap = notCreatedByUser.filter(
      (gi) => !gi.gameMode || (body.maps?.includes(gi.gameMode.data.map!) ?? true)
    );
    // noinspection UnnecessaryLocalVariableJS
    const gameInstanceToRoom = filteredByMap.map((gameInstance) => this.getGameInstanceToRoom(gameInstance));
    return gameInstanceToRoom;
  }

  async getSpectatableRooms(user: User): Promise<ProbableWaffleRoom[]> {
    return this.gameInstanceHolderService.openGameInstances
      .filter((gi) => {
        const meta = gi.gameInstanceMetadata.data;
        if (meta.visibility !== ProbableWaffleGameInstanceVisibility.Public) return false;
        if (meta.allowObservers === false) return false;
        if (meta.sessionState === GameSessionState.Stopped || meta.sessionState === GameSessionState.ToScoreScreen) {
          return false;
        }
        return !gi.players.some((player) => player.playerController.data.userId === user.id);
      })
      .map((gameInstance) => this.getGameInstanceToRoom(gameInstance));
  }

  roomEvent(type: RoomAction, gameInstance: ProbableWaffleGameInstance, _user: User | null) {
    const roomEvent = {
      room: this.getGameInstanceToRoom(gameInstance),
      action: type
    } satisfies ProbableWaffleRoomEvent;

    if (gameInstance.gameInstanceMetadata.data.visibility === ProbableWaffleGameInstanceVisibility.Public) {
      this.roomGateway.emitRoom(roomEvent);
      return;
    }

    const gameInstanceId = gameInstance.gameInstanceMetadata.data.gameInstanceId;
    if (!gameInstanceId) {
      return;
    }

    this.roomGateway.emitRoomToGameInstance(gameInstanceId, roomEvent);
  }

  emitCertainGameInstanceEventsToAllUsers(body: ProbableWaffleCommunicatorEventUnion, user: User) {
    const gameInstance = this.gameInstanceHolderService.findGameInstance(body.gameInstanceId!);
    if (!gameInstance) {
      console.log("game instance not found in emitCertainGameInstanceEventsToAllUsers in RoomServerService");
      return false;
    }
    switch (body.communicator) {
      case ProbableWaffleCommunicators.GameInstanceMetadataDataChange:
        this.roomEvent("game_instance_metadata", gameInstance, user);
        break;
      case ProbableWaffleCommunicators.GameModeDataChange:
        this.roomEvent("game_mode", gameInstance, user);
        break;
      case ProbableWaffleCommunicators.PlayerDataChange:
        const playerData = body.payload as ProbableWafflePlayerDataChangeEvent;
        switch (playerData.property) {
          case "joined":
            this.roomEvent("player.joined", gameInstance, user);
            break;
          case "left":
            this.roomEvent("player.left", gameInstance, user);
            break;
        }
        break;
      case ProbableWaffleCommunicators.SpectatorDataChange:
        const spectatorData = body.payload as ProbableWaffleSpectatorDataChangeEvent;
        switch (spectatorData.property) {
          case "joined":
            this.roomEvent("spectator.joined", gameInstance, user);
            break;
          case "left":
            this.roomEvent("spectator.left", gameInstance, user);
            break;
        }
        break;
    }
    return true;
  }

  private getGameInstanceToRoom(gameInstance: ProbableWaffleGameInstance): ProbableWaffleRoom {
    return {
      gameInstanceMetadataData: gameInstance.gameInstanceMetadata.data,
      gameModeData: gameInstance.gameMode?.data,
      players: gameInstance.players.map((player) => ({
        controllerData: player.playerController.data
      })),
      spectators: gameInstance.spectators.map((spectator) => spectator.data)
    };
  }
}
