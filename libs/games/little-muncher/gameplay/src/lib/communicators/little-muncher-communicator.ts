import { Socket } from "ngx-socket-io";
import { filter, type Observable } from "rxjs";
import { type GameInstanceId } from "@fuzzy-waddle/platform-game-sessions";
import {
  type LittleMuncherCommunicatorClimbingEvent,
  type LittleMuncherCommunicatorPauseEvent,
  type LittleMuncherCommunicatorResetEvent,
  type LittleMuncherCommunicatorScoreEvent,
  type LittleMuncherCommunicatorType,
  type LittleMuncherCommunicatorWorldSyncEvent,
  LittleMuncherGatewayEvent,
  LittleMuncherPosition,
  type LittleMuncherSpectatorEvent
} from "@fuzzy-waddle/little-muncher-protocol";
import { TwoWayCommunicator } from "@fuzzy-waddle/platform-game-host/communicators/two-way-communicator";
import type { CommunicatorService } from "@fuzzy-waddle/platform-game-host/communicators/CommunicatorService";

export class LittleMuncherCommunicator implements CommunicatorService {
  move?: TwoWayCommunicator<LittleMuncherPosition, LittleMuncherCommunicatorType>;
  score?: TwoWayCommunicator<LittleMuncherCommunicatorScoreEvent, LittleMuncherCommunicatorType>;
  timeClimbing?: TwoWayCommunicator<LittleMuncherCommunicatorClimbingEvent, LittleMuncherCommunicatorType>;
  pause?: TwoWayCommunicator<LittleMuncherCommunicatorPauseEvent, LittleMuncherCommunicatorType>;
  reset?: TwoWayCommunicator<LittleMuncherCommunicatorResetEvent, LittleMuncherCommunicatorType>;
  worldSync?: TwoWayCommunicator<LittleMuncherCommunicatorWorldSyncEvent, LittleMuncherCommunicatorType>;
  spectator?: Observable<LittleMuncherSpectatorEvent>;

  startCommunication(gameInstanceId: GameInstanceId, socket?: Socket) {
    this.move = new TwoWayCommunicator<LittleMuncherPosition, LittleMuncherCommunicatorType>(
      LittleMuncherGatewayEvent.LittleMuncherAction,
      "move",
      gameInstanceId,
      socket
    );
    this.score = new TwoWayCommunicator<LittleMuncherCommunicatorScoreEvent, LittleMuncherCommunicatorType>(
      LittleMuncherGatewayEvent.LittleMuncherAction,
      "score",
      gameInstanceId,
      socket
    );
    this.timeClimbing = new TwoWayCommunicator<LittleMuncherCommunicatorClimbingEvent, LittleMuncherCommunicatorType>(
      LittleMuncherGatewayEvent.LittleMuncherAction,
      "timeClimbing",
      gameInstanceId,
      socket
    );
    this.pause = new TwoWayCommunicator<LittleMuncherCommunicatorPauseEvent, LittleMuncherCommunicatorType>(
      LittleMuncherGatewayEvent.LittleMuncherAction,
      "pause",
      gameInstanceId,
      socket
    );
    this.reset = new TwoWayCommunicator<LittleMuncherCommunicatorResetEvent, LittleMuncherCommunicatorType>(
      LittleMuncherGatewayEvent.LittleMuncherAction,
      "reset",
      gameInstanceId,
      socket
    );
    this.worldSync = new TwoWayCommunicator<LittleMuncherCommunicatorWorldSyncEvent, LittleMuncherCommunicatorType>(
      LittleMuncherGatewayEvent.LittleMuncherAction,
      "worldSync",
      gameInstanceId,
      socket
    );
    this.spectator = socket
      ?.fromEvent<LittleMuncherSpectatorEvent, any>(LittleMuncherGatewayEvent.Spectator)
      .pipe(filter((event) => event.gameInstanceId === gameInstanceId));
  }

  stopCommunication() {
    this.move?.destroy();
    this.score?.destroy();
    this.timeClimbing?.destroy();
    this.pause?.destroy();
    this.reset?.destroy();
    this.worldSync?.destroy();
    this.spectator = undefined;
  }
}
