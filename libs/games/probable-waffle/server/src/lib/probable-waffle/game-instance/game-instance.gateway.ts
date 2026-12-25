import { BadRequestException, Logger, UseGuards } from "@nestjs/common";
import {
  ConnectedSocket,
  MessageBody,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer
} from "@nestjs/websockets";
import { Server, Socket } from "socket.io";
import { GameSessionState, type UserId } from "@fuzzy-waddle/platform-game-sessions";
import {
  type ProbableWaffleCommunicatorMessageEvent,
  type ProbableWaffleMinimapSignalEvent,
  ProbableWaffleCommunicators,
  type ProbableWaffleCommunicatorEventUnion,
  type ProbableWaffleGameCommandEvent,
  type ProbableWaffleGameFoundEvent,
  type ProbableWaffleHostMigratedEvent,
  type ProbableWaffleGameInstanceMetadataChangeEvent,
  ProbableWaffleGameInstanceEvent,
  ProbableWaffleGatewayEvent,
  ProbableWaffleGatewayRoomTypes,
  type ProbableWafflePlayerDataChangeEvent,
  type ProbableWafflePlayerDisconnectedEvent,
  ProbableWafflePlayerType,
  type ProbableWafflePlayerReconnectedEvent,
  type ProbableWaffleSnapshotResponseEvent,
  type ProbableWaffleWebsocketRoomEvent
} from "@fuzzy-waddle/probable-waffle-protocol";
import { ProbableWaffleChatService } from "../chat/probable-waffle-chat.service";
import { type AuthUser } from "@supabase/supabase-js";
import { OnlineAccessGuard } from "@fuzzy-waddle/platform-identity/server/auth/guards/online-access.guard";
import { CurrentUser } from "@fuzzy-waddle/platform-identity/server/auth/current-user";
import { GameStateServerService, type UpdateGameStateResult } from "./game-state-server.service";
import { RoomServerService } from "../game-room/room-server.service";
import { ChatService } from "@fuzzy-waddle/platform-chat/server/chat/chat.service";
import { Optional } from "@nestjs/common";
import { asSocialUserId, type SocialUserId } from "@fuzzy-waddle/platform-identity";
import { userPresenceRoom } from "@fuzzy-waddle/platform-identity/server/social/presence.gateway";
import { PresenceService } from "@fuzzy-waddle/platform-identity/server/social/presence.service";
import { LobbyAdmissionInvitationEvent, MatchmakingStatusChangedEvent } from "@fuzzy-waddle/probable-waffle-protocol";
import { LobbyReservations } from "./lobby-reservations";
import { PlayerDisconnectTrackerService } from "./multiplayer/player-disconnect-tracker.service";
import { GameInstanceService } from "./game-instance.service";
import { SocketConnectionAuthService } from "@fuzzy-waddle/platform-identity/server/auth/socket-connection-auth.service";
import { MinimapSignalValidatorService } from "./multiplayer/minimap-signal-validator.service";

@WebSocketGateway({
  cors: {
    origin: process.env.CORS_ORIGIN?.split(",")
  }
})
/**
 * Socket.IO entry point for Probable Waffle realtime traffic.
 *
 * This gateway deliberately keeps transport concerns here and pushes state
 * authority into GameStateServerService plus the validator services. That split
 * matters for multiplayer debugging because relay policy and mutation policy
 * are different problems.
 */
export class GameInstanceGateway implements OnGatewayConnection, OnGatewayDisconnect {
  private readonly logger = new Logger(GameInstanceGateway.name);
  private readonly debug = process.env.PROBABLE_WAFFLE_MULTIPLAYER_DEBUG === "true";
  private readonly commandRelaySequenceByStream = new Map<string, number>();
  private readonly RECONNECT_WINDOW_SECONDS = 60;

  @WebSocketServer() private readonly server!: Server;

  constructor(
    private readonly gameStateServerService: GameStateServerService,
    private readonly probableWaffleChatService: ProbableWaffleChatService,
    private readonly roomServerService: RoomServerService,
    private readonly chatService: ChatService,
    private readonly disconnectTracker: PlayerDisconnectTrackerService,
    private readonly minimapSignalValidator: MinimapSignalValidatorService,
    private readonly gameInstanceService: GameInstanceService,
    private readonly socketConnectionAuthService: SocketConnectionAuthService,
    @Optional() private readonly reservations?: LobbyReservations,
    @Optional() private readonly presence?: PresenceService
  ) {}

  emitGameFound(probableWaffleGameFoundEvent: ProbableWaffleGameFoundEvent) {
    const rooms = probableWaffleGameFoundEvent.userIds.map((id) => userPresenceRoom(asSocialUserId(id)));
    if (rooms.length)
      this.server.to(rooms).emit(ProbableWaffleGameInstanceEvent.GameFound, probableWaffleGameFoundEvent);
  }

  emitLobbyInvite(user: SocialUserId): void {
    this.server.to(userPresenceRoom(user)).emit(LobbyAdmissionInvitationEvent);
  }

  emitMatchmakingStatusChanged(userIds: readonly string[]): void {
    const rooms = userIds.map((id) => userPresenceRoom(asSocialUserId(id)));
    if (rooms.length) this.server.to(rooms).emit(MatchmakingStatusChangedEvent);
  }

  emitLobbyMemberJoined(id: string, payload: ProbableWafflePlayerDataChangeEvent): void {
    this.server
      .to(ProbableWaffleGatewayRoomTypes.ProbableWaffleGameInstance + id)
      .emit(ProbableWaffleGatewayEvent.ProbableWaffleAction, {
        gameInstanceId: id,
        communicator: "playerDataChange",
        payload
      } satisfies ProbableWaffleCommunicatorEventUnion);
  }

  async handleConnection(socket: Socket): Promise<void> {
    await this.socketConnectionAuthService.disconnectUnauthenticatedClient(socket);
    this.debugLog(`socket connect socketId=${socket.id} transport=${socket.conn.transport.name}`);
    socket.on("disconnect", (reason) => {
      this.debugLog(`socket disconnect reason socketId=${socket.id} reason=${reason}`);
    });
  }

  handleDisconnect(socket: Socket): void {
    this.debugLog(`socket disconnect socketId=${socket.id}`);
    // No auth context here — use the tracker to map socketId → player
    const playerInfo = this.disconnectTracker.handleDisconnect(socket.id, (userId, gameInstanceId) => {
      // Grace window expired — player did not reconnect in time.
      // Find the player's number and broadcast eviction.
      const gameInstance = this.gameInstanceService.findGameInstance(gameInstanceId);
      if (!gameInstance) return;
      const player = gameInstance.players.find((p) => p.playerController.data.userId === userId);
      if (!player) return;
      const playerNumber = player.playerNumber;
      if (playerNumber === undefined) return;
      // Broadcast eviction to remaining players so they can pause/continue.
      const roomId = `${ProbableWaffleGatewayRoomTypes.ProbableWaffleGameInstance}${gameInstanceId}`;
      this.server.to(roomId).emit(ProbableWaffleGatewayEvent.ProbableWaffleAction, {
        gameInstanceId,
        communicator: ProbableWaffleCommunicators.PlayerDisconnected,
        payload: {
          gameInstanceId,
          emitterUserId: null,
          playerNumber,
          reconnectWindowSeconds: 0 // 0 = grace window expired
        } satisfies ProbableWafflePlayerDisconnectedEvent
      });
    });

    if (playerInfo) {
      // Immediately notify remaining players that this player's connection dropped
      const gameInstance = this.gameInstanceService.findGameInstance(playerInfo.gameInstanceId);
      if (!gameInstance) return;
      const player = gameInstance.players.find((p) => p.playerController.data.userId === playerInfo.userId);
      if (!player) return;
      const playerNumber = player.playerNumber;
      if (playerNumber === undefined) return;
      const roomId = `${ProbableWaffleGatewayRoomTypes.ProbableWaffleGameInstance}${playerInfo.gameInstanceId}`;
      this.server.to(roomId).emit(ProbableWaffleGatewayEvent.ProbableWaffleAction, {
        gameInstanceId: playerInfo.gameInstanceId,
        communicator: ProbableWaffleCommunicators.PlayerDisconnected,
        payload: {
          gameInstanceId: playerInfo.gameInstanceId,
          emitterUserId: null,
          playerNumber,
          reconnectWindowSeconds: this.RECONNECT_WINDOW_SECONDS
        } satisfies ProbableWafflePlayerDisconnectedEvent
      });

      const currentHostUserId =
        gameInstance.gameInstanceMetadata.data.currentHostUserId ?? gameInstance.gameInstanceMetadata.data.createdBy;
      if (currentHostUserId === playerInfo.userId) {
        this.emitHostMigration(playerInfo.gameInstanceId, playerInfo.userId);
      }
    }
  }

  @UseGuards(OnlineAccessGuard)
  @SubscribeMessage(ProbableWaffleGatewayEvent.ProbableWaffleAction)
  /**
   * Main relay path for gameplay events.
   *
   * Relay policy is intentionally communicator-specific:
   * - authoritative lockstep streams (commands, pause, desync) are room-broadcast
   * - lobby/state metadata uses sender-excluded relay to avoid duplicate local effects
   * - reseed payload is ingestion-only and never echoed back by default
   */
  async broadcastProbableWaffleAction(
    @CurrentUser() user: AuthUser,
    @MessageBody() body: ProbableWaffleCommunicatorEventUnion,
    @ConnectedSocket() socket: Socket
  ) {
    this.debugLog(
      `action communicator=${body.communicator} game=${body.gameInstanceId} user=${user.id} socket=${socket.id}`
    );
    this.gameStateServerService.ensureAuthorizedMutation(body, user);
    if (body.communicator === "playerDataChange" && body.gameInstanceId) {
      this.ensureLobbyReservation(body.gameInstanceId, body.payload);
    }

    const removedPlayerUserId = this.getRemovedPlayerUserId(body);
    const participantLeft = this.isParticipantLeaving(body);
    const result: UpdateGameStateResult = this.gameStateServerService.updateGameState(body, user);
    const roomId = `${ProbableWaffleGatewayRoomTypes.ProbableWaffleGameInstance}${body.gameInstanceId}`;
    if (result.success) {
      if (body.communicator === ProbableWaffleCommunicators.GameCommand) {
        const payload = body.payload as ProbableWaffleGameCommandEvent;
        const relayedBody = {
          ...body,
          payload: this.decorateCommandRelayPayload(payload)
        };
        // Include the sender so it commits via the authoritative server echo instead of self-delivery.
        this.server.to(roomId).emit(ProbableWaffleGatewayEvent.ProbableWaffleAction, relayedBody);
      } else if (body.communicator === ProbableWaffleCommunicators.InstanceReseed) {
        // Reseed payload is server-ingestion only; do not rebroadcast full instance blobs.
      } else if (body.communicator === ProbableWaffleCommunicators.SnapshotResponse) {
        const payload = body.payload as ProbableWaffleSnapshotResponseEvent;
        this.emitTargetedActionToUser(payload.targetUserId, body);
      } else if (
        body.communicator === ProbableWaffleCommunicators.PauseChanged ||
        body.communicator === ProbableWaffleCommunicators.DesyncAlert
      ) {
        this.server.to(roomId).emit(ProbableWaffleGatewayEvent.ProbableWaffleAction, body);
      } else if (
        body.communicator === ProbableWaffleCommunicators.PlayerDataChange &&
        body.payload.property === "joinedFromNetwork"
      ) {
        const gameInstanceId = body.gameInstanceId;
        const gameInstance = gameInstanceId ? this.gameInstanceService.findGameInstance(gameInstanceId) : undefined;
        if (
          gameInstanceId &&
          gameInstance?.gameInstanceMetadata.data.allowObservers === false &&
          gameInstance.isPlayer(user.id)
        ) {
          // Send the baseline in the same socket stream as subsequent lobby updates.
          socket.join(roomId);
          this.disconnectTracker.registerSocket(socket.id, user.id, gameInstanceId);
          socket.emit(ProbableWaffleGatewayEvent.ProbableWaffleAction, {
            ...body,
            payload: { ...body.payload, joinSnapshot: gameInstance.data }
          } satisfies ProbableWaffleCommunicatorEventUnion);
          socket.to(roomId).emit(ProbableWaffleGatewayEvent.ProbableWaffleAction, body);
        } else {
          // The joining client needs the authoritative echo to open the lobby.
          this.server.to(roomId).emit(ProbableWaffleGatewayEvent.ProbableWaffleAction, body);
        }
      } else {
        // https://socket.io/docs/v3/emit-cheatsheet/
        socket.to(roomId).emit(ProbableWaffleGatewayEvent.ProbableWaffleAction, body);
      }

      this.roomServerService.emitCertainGameInstanceEventsToAllUsers(body, user);
      this.projectLobbyActivity(body, user);
      if (participantLeft) {
        this.handleParticipantLeft(body.gameInstanceId!, roomId, removedPlayerUserId);
      }
    } else if (!result.success && result.relayEmpty === false && "reseedRequired" in result && result.reseedRequired) {
      this.server.to(roomId).emit(ProbableWaffleGatewayEvent.ProbableWaffleAction, {
        gameInstanceId: body.gameInstanceId,
        communicator: ProbableWaffleCommunicators.InstanceReseedRequired,
        payload: {
          gameInstanceId: body.gameInstanceId,
          emitterUserId: null,
          reason: "missing-game-instance"
        }
      });
    } else if (!result.success && result.relayEmpty) {
      // Tick is authoritative but payload was invalid.  Relay an empty batch
      // WITH a rejectionReason so the sender can log what went wrong.
      const payload = body.payload as ProbableWaffleGameCommandEvent;
      const rejectedAsEmptyBatch = {
        ...body,
        payload: this.decorateCommandRelayPayload({
          ...payload,
          tick: result.overrideTick ?? payload.tick,
          commands: [],
          rejectionReason: result.rejectionReason
        } satisfies ProbableWaffleGameCommandEvent)
      };
      this.server.to(roomId).emit(ProbableWaffleGatewayEvent.ProbableWaffleAction, rejectedAsEmptyBatch);
    }
    // else: security/sequence violation — drop entirely; no relay of any kind.
  }

  @UseGuards(OnlineAccessGuard)
  @SubscribeMessage(ProbableWaffleGatewayEvent.ProbableWaffleMessage)
  async broadcastProbableWaffleMessage(
    @CurrentUser() user: AuthUser,
    @MessageBody() body: ProbableWaffleCommunicatorEventUnion,
    @ConnectedSocket() socket: Socket
  ) {
    console.log(`Ashes of the Ancients - GI chat message ${body.gameInstanceId}`);
    if (!body.gameInstanceId) {
      throw new BadRequestException("Game instance ID is required");
    }
    this.gameStateServerService.ensureCanAccessGameRoom(body.gameInstanceId, user);

    // clone the payload
    const newPayload = { ...body };

    switch (newPayload.communicator) {
      case "message":
        const messagePayload = newPayload.payload as ProbableWaffleCommunicatorMessageEvent;
        const originalMessage = messagePayload.chatMessage.text;
        const sanitizedMessage = this.probableWaffleChatService.cleanMessage(originalMessage);
        const outboundPayload = {
          ...newPayload,
          payload: {
            ...messagePayload,
            chatMessage: { ...messagePayload.chatMessage, text: originalMessage, filteredText: sanitizedMessage }
          }
        } satisfies ProbableWaffleCommunicatorEventUnion;

        // Persist the message to the database
        try {
          await this.chatService.postMessage(sanitizedMessage, user, messagePayload.gameInstanceId);
        } catch (error) {
          console.error("Failed to persist lobby message:", error);
        }

        // https://socket.io/docs/v3/emit-cheatsheet/
        socket
          .to(`${ProbableWaffleGatewayRoomTypes.ProbableWaffleGameInstance}${messagePayload.gameInstanceId}`)
          .emit(ProbableWaffleGatewayEvent.ProbableWaffleMessage, outboundPayload);
        break;
      case "minimap-signal":
        this.relayMinimapSignal(body.gameInstanceId, newPayload.payload as ProbableWaffleMinimapSignalEvent, user);
        break;
      default:
        throw new Error("Ashes of the Ancients - Message broadcast - unknown communicator");
    }
  }

  /**
   * Relays an accepted signal to the sender's active human teammates only.
   *
   * The sender renders optimistically, so this deliberately targets socket IDs
   * instead of the match room and never echoes the signal to its origin socket.
   */
  private relayMinimapSignal(
    gameInstanceId: string,
    signal: ProbableWaffleMinimapSignalEvent | undefined,
    user: AuthUser
  ): void {
    if (!signal || signal.gameInstanceId !== gameInstanceId) return;
    const gameInstance = this.gameInstanceService.findGameInstance(gameInstanceId);
    if (!gameInstance || !this.minimapSignalValidator.validate(signal, gameInstance, user)) return;

    const sender = gameInstance.getPlayerByNumber(signal.playerNumber);
    const senderTeam = sender?.playerController.data.playerDefinition?.team ?? signal.playerNumber;
    const recipientUserIds = gameInstance.players
      .filter((player) => {
        const definition = player.playerController.data.playerDefinition;
        const playerTeam = definition?.team ?? player.playerNumber;
        return (
          player.playerNumber !== signal.playerNumber &&
          definition?.playerType === ProbableWafflePlayerType.Human &&
          !player.playerController.data.leftOrKilled &&
          playerTeam === senderTeam &&
          player.playerController.data.userId !== null
        );
      })
      .map((player) => player.playerController.data.userId)
      .filter((userId): userId is UserId => userId !== null);

    const relayedBody = {
      gameInstanceId: signal.gameInstanceId,
      communicator: ProbableWaffleCommunicators.MinimapSignal,
      payload: {
        ...signal,
        emitterUserId: user.id
      }
    } satisfies ProbableWaffleCommunicatorEventUnion;

    for (const recipientUserId of recipientUserIds) {
      for (const socketId of this.disconnectTracker.getActiveSocketIdsForPlayer(
        recipientUserId,
        signal.gameInstanceId
      )) {
        this.server.to(socketId).emit(ProbableWaffleGatewayEvent.ProbableWaffleMessage, relayedBody);
      }
    }
  }

  @UseGuards(OnlineAccessGuard)
  @SubscribeMessage(ProbableWaffleGatewayEvent.ProbableWaffleWebsocketRoom)
  /**
   * Binds authenticated sockets to one game room.
   *
   * Lockstep traffic is always room-broadcast, so reconnecting clients must
   * re-join here before any command, pause, or recovery event can reach them.
   */
  async broadcastProbableWaffleWebsocketRoom(
    @CurrentUser() user: AuthUser,
    @MessageBody() body: ProbableWaffleWebsocketRoomEvent,
    @ConnectedSocket() socket: Socket
  ) {
    const roomId = `${ProbableWaffleGatewayRoomTypes.ProbableWaffleGameInstance}${body.gameInstanceId}`;
    switch (body.type) {
      case "join":
        {
          if (this.gameInstanceService.shouldDeferGameRoomJoin(body.gameInstanceId, user)) return;
          this.gameStateServerService.ensureCanAccessGameRoom(body.gameInstanceId, user);
          if (socket.rooms.has(roomId)) {
            this.debugLog(`user=${user.id} socket=${socket.id} already joined room ${roomId}`);
            break;
          }
          socket.join(roomId);
          // Track socket ↔ player so we can handle disconnect gracefully.
          this.disconnectTracker.registerSocket(socket.id, user.id, body.gameInstanceId!);
          this.debugLog(`user=${user.id} socket=${socket.id} joined room ${roomId}`);
          // If this player was previously disconnected, notify peers that they're back.
          const gameInstance = this.gameInstanceService.findGameInstance(body.gameInstanceId!);
          const player = gameInstance?.players.find((p) => p.playerController.data.userId === user.id);
          if (player?.playerNumber !== undefined) {
            // Notify other clients (not the rejoining socket itself)
            socket.to(roomId).emit(ProbableWaffleGatewayEvent.ProbableWaffleAction, {
              gameInstanceId: body.gameInstanceId,
              communicator: ProbableWaffleCommunicators.PlayerReconnected,
              payload: {
                gameInstanceId: body.gameInstanceId,
                emitterUserId: null,
                playerNumber: player.playerNumber
              } satisfies ProbableWafflePlayerReconnectedEvent
            });
          }
        }
        break;
      case "leave":
        if (!socket.rooms.has(roomId)) return;
        // Explicit leave — cancel any grace-period timer.
        {
          const leavingPlayer = this.disconnectTracker.markExplicitQuit(socket.id);
          const gameInstance = body.gameInstanceId
            ? this.gameInstanceService.findGameInstance(body.gameInstanceId)
            : null;
          const currentHostUserId =
            gameInstance?.gameInstanceMetadata?.data.currentHostUserId ??
            gameInstance?.gameInstanceMetadata?.data.createdBy;
          if (leavingPlayer && currentHostUserId === leavingPlayer.userId) {
            this.emitHostMigration(leavingPlayer.gameInstanceId, leavingPlayer.userId);
          }
        }
        socket.leave(roomId);
        this.debugLog(
          `user=${user.id} socket=${socket.id} left room ${ProbableWaffleGatewayRoomTypes.ProbableWaffleGameInstance}${body.gameInstanceId}`
        );
        break;
      default:
        throw new Error("Ashes of the Ancients - Web socket room broadcast - unknown communicator");
    }
  }

  /**
   * Delivers one action to all active sockets of exactly one user.
   *
   * This exists for reconnect snapshot responses so large snapshot payloads are
   * not room-broadcast and discarded client-side by non-target peers.
   */
  private emitTargetedActionToUser(targetUserId: string, body: ProbableWaffleCommunicatorEventUnion): void {
    const socketIds = this.disconnectTracker.getActiveSocketIdsForPlayer(targetUserId, body.gameInstanceId!);
    if (socketIds.length === 0) {
      console.warn(
        `[Gateway] Unable to deliver targeted ${body.communicator} for game=${body.gameInstanceId} targetUser=${targetUserId}: no active socket`
      );
      return;
    }

    for (const socketId of socketIds) {
      this.server.to(socketId).emit(ProbableWaffleGatewayEvent.ProbableWaffleAction, body);
    }
    this.debugLog(
      `targeted relay communicator=${body.communicator} game=${body.gameInstanceId} targetUser=${targetUserId} sockets=${socketIds.length}`
    );
  }

  /** Promotes the next eligible human player and broadcasts both metadata and migration events. */
  private emitHostMigration(gameInstanceId: string, previousHostUserId: string): void {
    const migration = this.gameInstanceService.electReplacementHost(
      gameInstanceId,
      previousHostUserId,
      (userId, giId) => this.disconnectTracker.isUserDisconnected(userId, giId)
    );
    if (!migration) {
      this.logger.warn(`[HostMigration] No eligible replacement host for game=${gameInstanceId}`);
      return;
    }
    this.logger.warn(
      `[HostMigration] game=${gameInstanceId} previousHost=${previousHostUserId} currentHost=${migration.currentHostUserId} currentHostPlayer=${migration.currentHostPlayerNumber}`
    );

    const roomId = `${ProbableWaffleGatewayRoomTypes.ProbableWaffleGameInstance}${gameInstanceId}`;
    this.server.to(roomId).emit(ProbableWaffleGatewayEvent.ProbableWaffleAction, {
      gameInstanceId,
      communicator: ProbableWaffleCommunicators.GameInstanceMetadataDataChange,
      payload: {
        gameInstanceId,
        emitterUserId: null,
        property: "currentHostUserId",
        data: {
          currentHostUserId: migration.currentHostUserId
        }
      } satisfies ProbableWaffleGameInstanceMetadataChangeEvent
    });
    this.server.to(roomId).emit(ProbableWaffleGatewayEvent.ProbableWaffleAction, {
      gameInstanceId,
      communicator: ProbableWaffleCommunicators.HostMigrated,
      payload: {
        gameInstanceId,
        emitterUserId: null,
        previousHostUserId,
        currentHostUserId: migration.currentHostUserId,
        currentHostPlayerNumber: migration.currentHostPlayerNumber
      } satisfies ProbableWaffleHostMigratedEvent
    });
  }

  /** Resolves the userId being removed by a `player.left` payload so host transfer logic can react. */
  private getRemovedPlayerUserId(body: ProbableWaffleCommunicatorEventUnion): string | null {
    if (body.communicator !== ProbableWaffleCommunicators.PlayerDataChange) {
      return null;
    }

    const payload = body.payload as ProbableWafflePlayerDataChangeEvent;
    if (payload.property !== "left") {
      return null;
    }

    const playerNumber = payload.data.playerControllerData?.playerDefinition?.player.playerNumber;
    if (playerNumber === undefined) {
      return null;
    }

    const gameInstance = this.gameInstanceService.findGameInstance(body.gameInstanceId!);
    return gameInstance?.getPlayerByNumber(playerNumber)?.playerController.data.userId ?? null;
  }

  /** Only player departures can change host authority or terminate a match. */
  private isParticipantLeaving(body: ProbableWaffleCommunicatorEventUnion): boolean {
    if (body.communicator === ProbableWaffleCommunicators.PlayerDataChange) {
      return (body.payload as ProbableWafflePlayerDataChangeEvent).property === "left";
    }
    return false;
  }

  /**
   * Handles side effects of departures:
   * - host migration when the current host left
   * - forced game stop when no human players remain
   */
  private projectLobbyActivity(body: ProbableWaffleCommunicatorEventUnion, user: AuthUser): void {
    if (!this.presence || !body.gameInstanceId) return;
    const metadataChanged = body.communicator === "gameInstanceMetadataDataChange";
    const joined =
      body.communicator === "playerDataChange" &&
      (body.payload.property === "joined" || body.payload.property === "joinedFromNetwork");
    if (!metadataChanged && !joined) return;
    const game = this.gameInstanceService.findGameInstance(body.gameInstanceId);
    if (!game) return;
    const phase = game.gameInstanceMetadata.data.sessionState ?? GameSessionState.NotStarted;
    const activity =
      phase === GameSessionState.NotStarted
        ? "in_lobby"
        : phase === GameSessionState.Stopped || phase === GameSessionState.ToScoreScreen
          ? null
          : "in_game";
    const users = metadataChanged ? game.players.map((player) => player.playerController.data.userId) : [user.id];
    for (const id of users) {
      if (id && game.isPlayer(id)) this.presence.setActivity(asSocialUserId(id), activity);
    }
  }

  private ensureLobbyReservation(id: string, payload: ProbableWafflePlayerDataChangeEvent): void {
    const held = this.reservations?.forGame(id);
    if (payload.property === "joinedFromNetwork") {
      // Only the server may target a seat, even when a client supplies a player number.
      if (payload.data.playerNumber !== undefined) throw new BadRequestException("Player seat is server assigned");
      if (held?.length) {
        const game = this.gameInstanceService.findGameInstance(id);
        const open = game?.players.find(
          (player) =>
            player.playerController.data.playerDefinition?.playerType === ProbableWafflePlayerType.NetworkOpen &&
            !held.some(({ playerNumber }) => playerNumber === player.playerNumber)
        );
        if (open?.playerNumber === undefined) throw new BadRequestException("All open seats are reserved");
        payload.data.playerNumber = open.playerNumber;
      }
    } else {
      const seat =
        payload.data.playerNumber ?? payload.data.playerControllerData?.playerDefinition?.player.playerNumber;
      if (held?.some(({ playerNumber }) => playerNumber === seat)) {
        throw new BadRequestException("This seat is reserved for a lobby invitation");
      }
    }
  }

  private handleParticipantLeft(gameInstanceId: string, roomId: string, removedPlayerUserId: string | null): void {
    if (removedPlayerUserId) this.presence?.setActivity(asSocialUserId(removedPlayerUserId), null);
    const gameInstance = this.gameInstanceService.findGameInstance(gameInstanceId);
    if (!gameInstance) {
      return;
    }

    const currentHostUserId =
      gameInstance.gameInstanceMetadata.data.currentHostUserId ?? gameInstance.gameInstanceMetadata.data.createdBy;
    if (removedPlayerUserId && currentHostUserId === removedPlayerUserId) {
      this.emitHostMigration(gameInstanceId, removedPlayerUserId);
    }
    if (
      removedPlayerUserId &&
      gameInstance.gameInstanceMetadata.data.allowObservers === false &&
      !gameInstance.isHost(removedPlayerUserId) &&
      !gameInstance.isPlayer(removedPlayerUserId)
    ) {
      for (const socketId of this.disconnectTracker.getActiveSocketIdsForPlayer(removedPlayerUserId, gameInstanceId)) {
        this.server.in(socketId).socketsLeave(roomId);
        this.disconnectTracker.markExplicitQuit(socketId);
      }
    }

    const remainingHumanPlayers = gameInstance.players.filter(
      (player) =>
        player.playerController.data.playerDefinition?.playerType === ProbableWafflePlayerType.Human &&
        player.playerController.data.userId !== null
    ).length;
    if (remainingHumanPlayers > 0) {
      return;
    }

    this.reservations?.clean((grant) => grant.gameInstanceId === gameInstanceId);
    this.gameInstanceService.forceStopGameInstance(gameInstanceId);
    this.gameStateServerService.cleanup(gameInstanceId);
    this.server.to(roomId).emit(ProbableWaffleGatewayEvent.ProbableWaffleAction, {
      gameInstanceId,
      communicator: ProbableWaffleCommunicators.GameInstanceMetadataDataChange,
      payload: {
        gameInstanceId,
        emitterUserId: null,
        property: "sessionState",
        data: {
          sessionState: GameSessionState.Stopped
        }
      } satisfies ProbableWaffleGameInstanceMetadataChangeEvent
    });
  }

  private debugLog(message: string): void {
    if (!this.debug) {
      return;
    }
    this.logger.debug(`[Multiplayer] ${message}`);
  }

  /**
   * The gateway is the single fan-out point for gameplay command traffic, so it
   * assigns one relay sequence per (game, player) stream. That lets client logs
   * distinguish sender-side jitter from relay-side reordering.
   */
  private decorateCommandRelayPayload(payload: ProbableWaffleGameCommandEvent): ProbableWaffleGameCommandEvent {
    const streamKey = `${payload.gameInstanceId}:${payload.playerNumber}`;
    const nextSequence = (this.commandRelaySequenceByStream.get(streamKey) ?? 0) + 1;
    this.commandRelaySequenceByStream.set(streamKey, nextSequence);
    const transportMeta = payload.transportMeta
      ? {
          ...payload.transportMeta,
          serverRelaySequence: nextSequence,
          serverReceivedAtWallTimeMs: Date.now()
        }
      : undefined;

    return {
      ...payload,
      transportMeta
    };
  }
}
