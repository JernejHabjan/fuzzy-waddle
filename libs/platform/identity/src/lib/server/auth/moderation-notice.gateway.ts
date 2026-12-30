import type { OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { type OnGatewayConnection, WebSocketGateway, WebSocketServer } from "@nestjs/websockets";
import type { Subscription } from "rxjs";
import type { Namespace, Socket } from "socket.io";
import { ModerationAccessChangedEvent, ModerationNamespace, type ModerationAccess } from "../../user-moderation";
import { UserProfilesService } from "../user-profiles/user-profiles.service";
import { SocketConnectionAuthService } from "./socket-connection-auth.service";

/** Authenticates identity only. This namespace cannot read or join any online-service rooms. */
@WebSocketGateway({
  namespace: ModerationNamespace,
  cors: { origin: process.env.CORS_ORIGIN?.split(",") }
})
export class ModerationNoticeGateway implements OnGatewayConnection, OnModuleInit, OnModuleDestroy {
  @WebSocketServer() private readonly namespace!: Namespace;
  private changes?: Subscription;

  constructor(
    private readonly sockets: SocketConnectionAuthService,
    private readonly profiles: UserProfilesService
  ) {}

  onModuleInit(): void {
    this.changes = this.profiles.moderationChanges.subscribe(({ userId, isBanned, bannedUntil }) => {
      this.namespace
        .to(userId)
        .emit(ModerationAccessChangedEvent, { isBanned, bannedUntil } satisfies ModerationAccess);
    });
  }

  onModuleDestroy(): void {
    this.changes?.unsubscribe();
  }

  async handleConnection(socket: Socket): Promise<void> {
    try {
      const user = await this.sockets.authenticateIdentity(socket);
      if (!user) {
        socket.disconnect();
        return;
      }

      let latest: ModerationAccess | undefined;
      const changes = this.profiles.moderationChanges.subscribe(({ userId, isBanned, bannedUntil }) => {
        if (userId === user.id) latest = { isBanned, bannedUntil };
      });
      try {
        await socket.join(user.id);
        const snapshot = await this.profiles.getModerationAccess(user.id);
        if (socket.connected) socket.emit(ModerationAccessChangedEvent, latest ?? snapshot);
      } finally {
        changes.unsubscribe();
      }
    } catch {
      socket.disconnect();
    }
  }
}
