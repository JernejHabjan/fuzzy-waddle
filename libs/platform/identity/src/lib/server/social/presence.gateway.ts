import { Logger, UseGuards, type OnModuleDestroy, type OnModuleInit } from "@nestjs/common";
import {
  ConnectedSocket,
  SubscribeMessage,
  type OnGatewayConnection,
  type OnGatewayDisconnect,
  WebSocketGateway,
  WebSocketServer
} from "@nestjs/websockets";
import { Server, Socket } from "socket.io";
import type { AuthUser } from "@supabase/supabase-js";
import { Subscription } from "rxjs";
import { FriendRelationshipStatus } from "@fuzzy-waddle/platform-database-schema";
import { CurrentUser } from "../auth/current-user";
import { OnlineAccessGuard } from "../auth/guards/online-access.guard";
import { SocketConnectionAuthService } from "../auth/socket-connection-auth.service";
import { GatewayPresenceEvent, type PresenceChangedEvent, type PresenceSnapshot } from "../../social/presence";
import { asSocialUserId, type SocialUserId } from "../../social/social-identifiers";
import { PresenceService } from "./presence.service";
import { UserProfilesService } from "../user-profiles/user-profiles.service";
import { SocialService } from "./social.service";

/** Server-owned rooms also carry private party and matchmaking updates. */
export const userPresenceRoom = (userId: SocialUserId): string => "user:" + userId;

@WebSocketGateway({
  cors: { origin: process.env.CORS_ORIGIN?.split(",") }
})
export class PresenceGateway implements OnGatewayConnection, OnGatewayDisconnect, OnModuleInit, OnModuleDestroy {
  @WebSocketServer() private readonly server!: Server;
  private readonly subscriptions = new Subscription();
  private readonly logger = new Logger(PresenceGateway.name);
  private readonly users = new Map<SocialUserId, AuthUser>();

  constructor(
    private readonly socketConnectionAuthService: SocketConnectionAuthService,
    private readonly presenceService: PresenceService,
    private readonly socialService: SocialService,
    private readonly profiles: UserProfilesService
  ) {}

  onModuleInit(): void {
    this.subscriptions.add(
      this.presenceService.changes.subscribe((event) => {
        const user = this.users.get(event.userId);
        if (!user) return;
        if (event.state === "offline") this.users.delete(event.userId);
        void this.publish(event, user).catch(() => this.logger.warn("Could not publish presence change"));
      })
    );
    this.subscriptions.add(
      this.socialService.relationshipChanges.subscribe((userIds) => {
        const revision = this.presenceService.advanceRevision();
        this.server.to(userIds.map(userPresenceRoom)).emit(GatewayPresenceEvent.SocialChanged, { revision });
      })
    );
    this.subscriptions.add(
      this.profiles.moderationChanges.subscribe(({ userId, affectedUserIds, isBanned }) => {
        const socialUserId = asSocialUserId(userId);
        const ownerRoom = userPresenceRoom(socialUserId);
        if (isBanned) {
          this.users.delete(socialUserId);
          this.presenceService.revokeAccess(socialUserId);
          this.server.in(ownerRoom).disconnectSockets();
        }
        const rooms = affectedUserIds.map((id) => userPresenceRoom(asSocialUserId(id)));
        if (rooms.length > 0) {
          this.server
            .to(rooms)
            .emit(GatewayPresenceEvent.SocialChanged, { revision: this.presenceService.advanceRevision() });
        }
      })
    );
  }

  onModuleDestroy(): void {
    this.subscriptions.unsubscribe();
    this.users.clear();
  }

  async handleConnection(client: Socket & { user?: AuthUser }): Promise<void> {
    if (!(await this.socketConnectionAuthService.authenticateSocket(client)) || !client.user) {
      client.disconnect(true);
      return;
    }
    const user = client.user;
    const userId = asSocialUserId(user.id);
    if (!client.connected) return;
    await client.join(userPresenceRoom(userId));
    // Disconnect may have fired while auth or room registration was pending.
    if (!client.connected) return;
    this.users.set(userId, user);
    this.presenceService.registerConnection(client.id, userId);
  }

  handleDisconnect(client: Socket): void {
    this.presenceService.deregisterConnection(client.id);
  }

  /** The client requests this after installing listeners, including on every reconnect. */
  @UseGuards(OnlineAccessGuard)
  @SubscribeMessage(GatewayPresenceEvent.RequestSnapshot)
  async sendSnapshot(@CurrentUser() user: AuthUser, @ConnectedSocket() client: Socket): Promise<void> {
    const revision = this.presenceService.revision;
    try {
      const snapshot = await this.socialService.getSnapshot(user);
      const friends: PresenceSnapshot["friends"] = {};
      for (const relationship of snapshot.relationships) {
        if (relationship.status === FriendRelationshipStatus.Accepted) {
          friends[relationship.user.id] = this.presenceService.getState(relationship.user.id);
        }
      }
      client.emit(GatewayPresenceEvent.PresenceSnapshot, { ...snapshot, revision, friends } satisfies PresenceSnapshot);
    } catch {
      client.emit(GatewayPresenceEvent.PresenceSnapshot, null);
    }
  }

  private async publish(event: PresenceChangedEvent, user: AuthUser): Promise<void> {
    const { relationships } = await this.socialService.getSnapshot(user);
    if (this.presenceService.getState(event.userId) !== event.state) return;
    const rooms = relationships
      .filter(({ status }) => status === FriendRelationshipStatus.Accepted)
      .map(({ user: friend }) => userPresenceRoom(friend.id));
    if (rooms.length > 0) this.server.to(rooms).emit(GatewayPresenceEvent.PresenceChanged, event);
  }
}
