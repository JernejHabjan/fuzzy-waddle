import type { OnModuleDestroy, OnModuleInit } from "@nestjs/common";
import { WebSocketGateway, WebSocketServer } from "@nestjs/websockets";
import type { Server } from "socket.io";
import type { Subscription } from "rxjs";
import { PartyChangedEvent } from "../../social/party";
import { PartyService } from "./party.service";
import { userPresenceRoom } from "./presence.gateway";

/** Sends an invalidation only; each recipient fetches its own authorized projection. */
@WebSocketGateway({
  cors: { origin: process.env.CORS_ORIGIN?.split(",") }
})
export class PartyGateway implements OnModuleInit, OnModuleDestroy {
  @WebSocketServer() private readonly server!: Server;
  private changes?: Subscription;

  constructor(private readonly service: PartyService) {}

  onModuleInit(): void {
    this.changes = this.service.changes.subscribe((users) => {
      this.server.to(users.map(userPresenceRoom)).emit(PartyChangedEvent);
    });
  }

  onModuleDestroy(): void {
    this.changes?.unsubscribe();
  }
}
