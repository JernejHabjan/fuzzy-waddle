import { EventEmitter, Injectable, type OnDestroy } from "@angular/core";
import {
  type AllScenesEventData,
  type ProbableWaffleCommunicatorMessageEvent,
  type ProbableWaffleMinimapSignalEvent,
  type ProbableWaffleCommunicatorType,
  ProbableWaffleCommunicators,
  type ProbableWaffleDesyncAlertEvent,
  type ProbableWaffleGameCommandEvent,
  type ProbableWaffleGameInstanceMetadataChangeEvent,
  type ProbableWaffleGameModeDataChangeEvent,
  type ProbableWaffleGameStateDataChangeEvent,
  ProbableWaffleGatewayEvent,
  type ProbableWaffleHostMigratedEvent,
  type ProbableWaffleInstanceReseedEvent,
  type ProbableWaffleInstanceReseedRequiredEvent,
  type ProbableWafflePauseChangedEvent,
  type ProbableWafflePlayerDataChangeEvent,
  type ProbableWafflePlayerDisconnectedEvent,
  type ProbableWafflePlayerReconnectedEvent,
  type ProbableWaffleSnapshotRequestEvent,
  type ProbableWaffleSnapshotResponseEvent,
  type ProbableWaffleSpectatorDataChangeEvent,
  type ProbableWaffleStateHashEvent,
  type ProbableWaffleWebsocketRoomEvent
} from "@fuzzy-waddle/probable-waffle-protocol";
import { type GameInstanceId } from "@fuzzy-waddle/platform-game-sessions";
import { TwoWayCommunicator } from "@fuzzy-waddle/platform-game-host/communicators/two-way-communicator";
import { Socket } from "ngx-socket-io";
import type { CommunicatorService } from "@fuzzy-waddle/platform-game-host/communicators/CommunicatorService";
import { type ProbableWaffleCommunicatorServiceInterface } from "@fuzzy-waddle/probable-waffle-phaser/core/ports/probable-waffle-communicator";
import { createMultiplayerClientLogger } from "@fuzzy-waddle/probable-waffle-phaser/world/services/multiplayer/multiplayer-client-logger";
import {
  getNgxSocketIoRawSocket,
  type NgxSocketIoRawSocket
} from "@fuzzy-waddle/probable-waffle-phaser/core/ngx-socket-io-access";

@Injectable({
  providedIn: "root"
})
/**
 * Owns the client-side communicator graph for one active game instance.
 *
 * In multiplayer this service also owns socket room membership. Keeping that
 * join/leave behavior centralized avoids duplicating reconnect logic across the
 * lobby, game scene, and recovery services.
 */
export class ProbableWaffleCommunicatorService
  implements CommunicatorService, OnDestroy, ProbableWaffleCommunicatorServiceInterface
{
  private readonly logger = createMultiplayerClientLogger("Communicator");
  gameInstanceMetadataChanged?: TwoWayCommunicator<
    ProbableWaffleGameInstanceMetadataChangeEvent,
    ProbableWaffleCommunicatorType
  >;
  gameModeChanged?: TwoWayCommunicator<ProbableWaffleGameModeDataChangeEvent, ProbableWaffleCommunicatorType>;
  playerChanged?: TwoWayCommunicator<ProbableWafflePlayerDataChangeEvent, ProbableWaffleCommunicatorType>;
  spectatorChanged?: TwoWayCommunicator<ProbableWaffleSpectatorDataChangeEvent, ProbableWaffleCommunicatorType>;
  gameStateChanged?: TwoWayCommunicator<ProbableWaffleGameStateDataChangeEvent, ProbableWaffleCommunicatorType>;
  message?: TwoWayCommunicator<ProbableWaffleCommunicatorMessageEvent, ProbableWaffleCommunicatorType>;
  minimapSignal?: TwoWayCommunicator<ProbableWaffleMinimapSignalEvent, ProbableWaffleCommunicatorType>;
  /** Documents the game command changed member and its declared contract at this boundary. */
  gameCommandChanged?: TwoWayCommunicator<ProbableWaffleGameCommandEvent, ProbableWaffleCommunicatorType>;
  /** Documents the state hash changed member and its declared contract at this boundary. */
  stateHashChanged?: TwoWayCommunicator<ProbableWaffleStateHashEvent, ProbableWaffleCommunicatorType>;
  /** Documents the snapshot requested member and its declared contract at this boundary. */
  snapshotRequested?: TwoWayCommunicator<ProbableWaffleSnapshotRequestEvent, ProbableWaffleCommunicatorType>;
  /** Documents the snapshot response member and its declared contract at this boundary. */
  snapshotResponse?: TwoWayCommunicator<ProbableWaffleSnapshotResponseEvent, ProbableWaffleCommunicatorType>;
  /** Documents the instance reseed required member and its declared contract at this boundary. */
  instanceReseedRequired?: TwoWayCommunicator<
    ProbableWaffleInstanceReseedRequiredEvent,
    ProbableWaffleCommunicatorType
  >;
  /** Documents the instance reseed member and its declared contract at this boundary. */
  instanceReseed?: TwoWayCommunicator<ProbableWaffleInstanceReseedEvent, ProbableWaffleCommunicatorType>;
  /** Documents the desync alert member and its declared contract at this boundary. */
  desyncAlert?: TwoWayCommunicator<ProbableWaffleDesyncAlertEvent, ProbableWaffleCommunicatorType>;
  /** Documents the pause changed member and its declared contract at this boundary. */
  pauseChanged?: TwoWayCommunicator<ProbableWafflePauseChangedEvent, ProbableWaffleCommunicatorType>;
  /** Documents the player disconnected member and its declared contract at this boundary. */
  playerDisconnected?: TwoWayCommunicator<ProbableWafflePlayerDisconnectedEvent, ProbableWaffleCommunicatorType>;
  /** Documents the player reconnected member and its declared contract at this boundary. */
  playerReconnected?: TwoWayCommunicator<ProbableWafflePlayerReconnectedEvent, ProbableWaffleCommunicatorType>;
  /** Documents the host migrated member and its declared contract at this boundary. */
  hostMigrated?: TwoWayCommunicator<ProbableWaffleHostMigratedEvent, ProbableWaffleCommunicatorType>;

  /**
   * utility events that are broadcast to game instance and other angular services - for example save game
   */
  utilityEvents = new EventEmitter<{
    name:
      | "save-game"
      | "save-game-rejected"
      | "campaign-restore-failed"
      | "spectator-catch-up-failed"
      | "load-game"
      | "settings"
      | "chat";
    data?: any;
  }>();
  /**
   * cross scene events - internal phaser events that are not related to game instance and are broadcast to all scenes
   */
  allScenes = new EventEmitter<AllScenesEventData>();

  /** Documents the active socket member and its declared contract at this boundary. */
  activeSocket?: Socket;
  private activeGameInstanceId?: GameInstanceId;
  private socketConnectHandler?: () => void;
  private joinedSocketId?: string;
  private joinedGameInstanceId?: GameInstanceId;
  private rawSocket?: NgxSocketIoRawSocket;

  /**
   * Starts the transport subscriptions that bridge server events into the UI/game-instance authorities.
   * It installs each listener once, scopes emissions to the active room, and owns teardown so reconnects do not duplicate side effects.
   */
  startCommunication(gameInstanceId: GameInstanceId, socket?: Socket) {
    this.destroySubscriptions();
    this.activeSocket = socket;
    this.activeGameInstanceId = gameInstanceId;
    this.gameInstanceMetadataChanged = new TwoWayCommunicator<
      ProbableWaffleGameInstanceMetadataChangeEvent,
      ProbableWaffleCommunicatorType
    >(ProbableWaffleGatewayEvent.ProbableWaffleAction, "gameInstanceMetadataDataChange", gameInstanceId, socket);

    this.gameModeChanged = new TwoWayCommunicator<
      ProbableWaffleGameModeDataChangeEvent,
      ProbableWaffleCommunicatorType
    >(ProbableWaffleGatewayEvent.ProbableWaffleAction, "gameModeDataChange", gameInstanceId, socket);

    this.playerChanged = new TwoWayCommunicator<ProbableWafflePlayerDataChangeEvent, ProbableWaffleCommunicatorType>(
      ProbableWaffleGatewayEvent.ProbableWaffleAction,
      "playerDataChange",
      gameInstanceId,
      socket
    );

    this.spectatorChanged = new TwoWayCommunicator<
      ProbableWaffleSpectatorDataChangeEvent,
      ProbableWaffleCommunicatorType
    >(ProbableWaffleGatewayEvent.ProbableWaffleAction, "spectatorDataChange", gameInstanceId, socket);

    this.gameStateChanged = new TwoWayCommunicator<
      ProbableWaffleGameStateDataChangeEvent,
      ProbableWaffleCommunicatorType
    >(ProbableWaffleGatewayEvent.ProbableWaffleAction, "gameStateDataChange", gameInstanceId, socket);

    this.message = new TwoWayCommunicator<ProbableWaffleCommunicatorMessageEvent, ProbableWaffleCommunicatorType>(
      ProbableWaffleGatewayEvent.ProbableWaffleMessage,
      "message",
      gameInstanceId,
      socket
    );
    // Only initialise in multiplayer (socket present); single-player stays undefined.
    if (socket) {
      this.minimapSignal = new TwoWayCommunicator<ProbableWaffleMinimapSignalEvent, ProbableWaffleCommunicatorType>(
        ProbableWaffleGatewayEvent.ProbableWaffleMessage,
        ProbableWaffleCommunicators.MinimapSignal,
        gameInstanceId,
        socket
      );
      this.gameCommandChanged = new TwoWayCommunicator<ProbableWaffleGameCommandEvent, ProbableWaffleCommunicatorType>(
        ProbableWaffleGatewayEvent.ProbableWaffleAction,
        "game-command",
        gameInstanceId,
        socket
      );
      this.stateHashChanged = new TwoWayCommunicator<ProbableWaffleStateHashEvent, ProbableWaffleCommunicatorType>(
        ProbableWaffleGatewayEvent.ProbableWaffleAction,
        "state-hash",
        gameInstanceId,
        socket
      );
      this.snapshotRequested = new TwoWayCommunicator<
        ProbableWaffleSnapshotRequestEvent,
        ProbableWaffleCommunicatorType
      >(ProbableWaffleGatewayEvent.ProbableWaffleAction, "snapshot-request", gameInstanceId, socket);
      this.snapshotResponse = new TwoWayCommunicator<
        ProbableWaffleSnapshotResponseEvent,
        ProbableWaffleCommunicatorType
      >(ProbableWaffleGatewayEvent.ProbableWaffleAction, "snapshot-response", gameInstanceId, socket);
      this.instanceReseedRequired = new TwoWayCommunicator<
        ProbableWaffleInstanceReseedRequiredEvent,
        ProbableWaffleCommunicatorType
      >(ProbableWaffleGatewayEvent.ProbableWaffleAction, "instance-reseed-required", gameInstanceId, socket);
      this.instanceReseed = new TwoWayCommunicator<ProbableWaffleInstanceReseedEvent, ProbableWaffleCommunicatorType>(
        ProbableWaffleGatewayEvent.ProbableWaffleAction,
        "instance-reseed",
        gameInstanceId,
        socket
      );
      this.desyncAlert = new TwoWayCommunicator<ProbableWaffleDesyncAlertEvent, ProbableWaffleCommunicatorType>(
        ProbableWaffleGatewayEvent.ProbableWaffleAction,
        "desync-alert",
        gameInstanceId,
        socket
      );
      this.pauseChanged = new TwoWayCommunicator<ProbableWafflePauseChangedEvent, ProbableWaffleCommunicatorType>(
        ProbableWaffleGatewayEvent.ProbableWaffleAction,
        "pause-changed",
        gameInstanceId,
        socket
      );
      this.playerDisconnected = new TwoWayCommunicator<
        ProbableWafflePlayerDisconnectedEvent,
        ProbableWaffleCommunicatorType
      >(ProbableWaffleGatewayEvent.ProbableWaffleAction, "player-disconnected", gameInstanceId, socket);
      this.playerReconnected = new TwoWayCommunicator<
        ProbableWafflePlayerReconnectedEvent,
        ProbableWaffleCommunicatorType
      >(ProbableWaffleGatewayEvent.ProbableWaffleAction, "player-reconnected", gameInstanceId, socket);
      this.hostMigrated = new TwoWayCommunicator<ProbableWaffleHostMigratedEvent, ProbableWaffleCommunicatorType>(
        ProbableWaffleGatewayEvent.ProbableWaffleAction,
        "host-migrated",
        gameInstanceId,
        socket
      );
    }

    if (socket) {
      // Register once and also join immediately. The immediate emit covers the
      // already-connected case, while the connect listener covers reconnects
      // that come back with a new socket id and would otherwise miss room relay.
      this.socketConnectHandler = () => {
        this.logger.info(`[Communicator] Joining game room after connect. gameInstanceId=${gameInstanceId}`);
        this.emitRoomMembership(socket, gameInstanceId, "join");
      };
      const rawSocket = getNgxSocketIoRawSocket(socket);
      if (rawSocket) {
        this.rawSocket = rawSocket;
        rawSocket.on("connect", this.socketConnectHandler);
      }
      this.emitRoomMembership(socket, gameInstanceId, "join");
    }
  }

  stopCommunication(gameInstanceId: GameInstanceId, socket?: Socket) {
    this.destroySubscriptions();
    if (socket) {
      this.emitRoomMembership(socket, gameInstanceId, "leave");
    }
  }

  ngOnDestroy(): void {
    this.destroySubscriptions();
  }

  private destroySubscriptions() {
    if (this.rawSocket && this.socketConnectHandler) {
      this.rawSocket.off?.("connect", this.socketConnectHandler);
      this.rawSocket.removeListener?.("connect", this.socketConnectHandler);
    }
    this.rawSocket = undefined;
    this.socketConnectHandler = undefined;
    this.joinedSocketId = undefined;
    this.joinedGameInstanceId = undefined;
    this.activeSocket = undefined;
    this.activeGameInstanceId = undefined;
    this.gameInstanceMetadataChanged?.destroy();
    this.gameModeChanged?.destroy();
    this.playerChanged?.destroy();
    this.spectatorChanged?.destroy();
    this.gameStateChanged?.destroy();
    this.message?.destroy();
    this.minimapSignal?.destroy();
    this.minimapSignal = undefined;
    this.gameCommandChanged?.destroy();
    this.stateHashChanged?.destroy();
    this.snapshotRequested?.destroy();
    this.snapshotResponse?.destroy();
    this.instanceReseedRequired?.destroy();
    this.instanceReseed?.destroy();
    this.desyncAlert?.destroy();
    this.pauseChanged?.destroy();
    this.playerDisconnected?.destroy();
    this.playerReconnected?.destroy();
    this.hostMigrated?.destroy();
    this.resetLocalEventBuses();
  }

  private resetLocalEventBuses(): void {
    this.utilityEvents.complete();
    this.allScenes.complete();
    this.utilityEvents = new EventEmitter<{
      name:
        | "save-game"
        | "save-game-rejected"
        | "campaign-restore-failed"
        | "spectator-catch-up-failed"
        | "load-game"
        | "settings"
        | "chat";
      data?: any;
    }>();
    this.allScenes = new EventEmitter<AllScenesEventData>();
  }

  private emitRoomMembership(
    socket: Socket,
    gameInstanceId: GameInstanceId,
    type: ProbableWaffleWebsocketRoomEvent["type"]
  ): void {
    const socketId = getNgxSocketIoRawSocket(socket)?.id;
    if (
      type === "join" &&
      socketId &&
      this.joinedSocketId === socketId &&
      this.joinedGameInstanceId === gameInstanceId
    ) {
      // Room joins are idempotent from the gameplay perspective, but suppressing
      // duplicate emits keeps reconnect debugging readable and avoids redundant
      // tracker updates on the API side.
      return;
    }

    socket.emit(ProbableWaffleGatewayEvent.ProbableWaffleWebsocketRoom, {
      gameInstanceId,
      type
    } satisfies ProbableWaffleWebsocketRoomEvent);

    if (type === "join") {
      this.joinedSocketId = socketId;
      this.joinedGameInstanceId = gameInstanceId;
      return;
    }

    if (this.joinedGameInstanceId === gameInstanceId) {
      this.joinedSocketId = undefined;
      this.joinedGameInstanceId = undefined;
    }
  }
}
