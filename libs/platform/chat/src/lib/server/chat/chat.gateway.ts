import { UseGuards } from "@nestjs/common";
import {
  ConnectedSocket,
  MessageBody,
  SubscribeMessage,
  WebSocketGateway,
  WebSocketServer,
  type OnGatewayConnection
} from "@nestjs/websockets";
import type { AuthUser } from "@supabase/supabase-js";
import { Server, Socket } from "socket.io";
import { CurrentUser } from "@fuzzy-waddle/platform-identity/server/auth/current-user";
import { OnlineAccessGuard } from "@fuzzy-waddle/platform-identity/server/auth/guards/online-access.guard";
import { SocketConnectionAuthService } from "@fuzzy-waddle/platform-identity/server/auth/socket-connection-auth.service";
import { GatewayChatEvent, type ChatAck } from "../../chat";
import { chatChannelGameId, chatChannelKey, isChatChannelRef, isChatRequestId } from "../../channel-reference";
import { GameChatAccessRegistry } from "./game-chat-access-registry";
import { ChatService } from "./chat.service";

@WebSocketGateway({
  cors: { origin: process.env.CORS_ORIGIN?.split(",") }
})
export class ChatGateway implements OnGatewayConnection {
  @WebSocketServer() private readonly server!: Server;

  constructor(
    private readonly chatService: ChatService,
    private readonly socketAuth: SocketConnectionAuthService,
    private readonly access: GameChatAccessRegistry
  ) {}

  async handleConnection(client: Socket): Promise<void> {
    await this.socketAuth.disconnectUnauthenticatedClient(client);
  }

  @UseGuards(OnlineAccessGuard)
  @SubscribeMessage(GatewayChatEvent.SUBSCRIBE)
  async subscribe(
    @CurrentUser() user: AuthUser,
    @MessageBody() channel: unknown,
    @ConnectedSocket() socket: Socket
  ): Promise<ChatAck> {
    if (!isChatChannelRef(channel)) return { ok: false, error: "invalid" };
    if (!this.canAccess(chatChannelGameId(channel), user)) return { ok: false, error: "unavailable" };
    socket.data.chatUser = user;
    await socket.join(chatChannelKey(channel));
    return { ok: true };
  }

  @SubscribeMessage(GatewayChatEvent.UNSUBSCRIBE)
  async unsubscribe(@MessageBody() channel: unknown, @ConnectedSocket() socket: Socket): Promise<void> {
    if (isChatChannelRef(channel)) await socket.leave(chatChannelKey(channel));
  }

  /** The sender retries with the same request ID when its acknowledgement is lost. */
  @UseGuards(OnlineAccessGuard)
  @SubscribeMessage(GatewayChatEvent.SEND)
  async send(@CurrentUser() user: AuthUser, @MessageBody() payload: unknown): Promise<ChatAck> {
    if (
      !payload ||
      typeof payload !== "object" ||
      !("channel" in payload) ||
      !isChatChannelRef(payload.channel) ||
      !("requestId" in payload) ||
      !isChatRequestId(payload.requestId) ||
      !("text" in payload) ||
      typeof payload.text !== "string" ||
      !payload.text.trim() ||
      payload.text.length > 2000
    )
      return { ok: false, error: "invalid" };

    const channel = payload.channel;
    const gameInstanceId = chatChannelGameId(channel);
    const room = chatChannelKey(channel);
    if (!this.canAccess(gameInstanceId, user)) {
      return { ok: false, error: "unavailable" };
    }

    try {
      const text = payload.text.trim();
      const message = await this.chatService.postMessage(text, user, gameInstanceId, payload.requestId);
      if (!message) return { ok: true };
      if (gameInstanceId) {
        // Live room chat retains the game preference. Stored history remains sanitized.
        const liveMessage = { ...message, text, filteredText: message.text };
        // Revoke passive subscriptions before dispatch when admission changes.
        const subscribers = await this.server.in(room).fetchSockets();
        for (const subscriber of subscribers) {
          const recipient = subscriber.data.chatUser as AuthUser | undefined;
          if (!recipient || !this.canAccess(gameInstanceId, recipient)) await subscriber.leave(room);
          else subscriber.emit(GatewayChatEvent.CHAT_MESSAGE, liveMessage);
        }
      } else {
        this.server.to(room).emit(GatewayChatEvent.CHAT_MESSAGE, message);
      }
      return { ok: true, message };
    } catch {
      return { ok: false, error: "send-failed" };
    }
  }

  private canAccess(gameInstanceId: string | undefined, user: AuthUser): boolean {
    if (!gameInstanceId) return true;
    try {
      this.access.ensureCanAccess(gameInstanceId, user);
      return true;
    } catch {
      return false;
    }
  }
}
