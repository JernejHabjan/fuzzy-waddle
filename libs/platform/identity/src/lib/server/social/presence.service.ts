import { Injectable, type OnModuleDestroy } from "@nestjs/common";
import { Subject } from "rxjs";
import { PresenceState, type PresenceChangedEvent } from "../../social/presence";
import type { SocialUserId } from "../../social/social-identifiers";
import type { PresenceServiceInterface } from "./presence.service.interface";

export const PRESENCE_RECONNECT_GRACE_MS = 15_000;

interface ConnectionEntry {
  readonly socketIds: Set<string>;
  graceTimer?: ReturnType<typeof setTimeout>;
}

/** Counts each authenticated socket once and absorbs short gaps between connections. */
@Injectable()
export class PresenceService implements PresenceServiceInterface, OnModuleDestroy {
  private readonly connections = new Map<SocialUserId, ConnectionEntry>();
  private readonly socketOwners = new Map<string, SocialUserId>();
  private readonly transitions = new Subject<PresenceChangedEvent>();
  private sequence = 0;
  readonly changes = this.transitions.asObservable();

  get revision(): number {
    return this.sequence;
  }

  onlineUserIds(): Iterable<SocialUserId> {
    return this.connections.keys();
  }

  advanceRevision(): number {
    return ++this.sequence;
  }

  registerConnection(socketId: string, userId: SocialUserId): void {
    if (this.socketOwners.has(socketId)) return;
    this.socketOwners.set(socketId, userId);
    const existing = this.connections.get(userId);
    const entry: ConnectionEntry = existing ?? { socketIds: new Set<string>() };
    clearTimeout(entry.graceTimer);
    entry.graceTimer = undefined;
    entry.socketIds.add(socketId);
    this.connections.set(userId, entry);
    if (!existing) this.publish(userId, PresenceState.Online);
  }

  deregisterConnection(socketId: string): void {
    const userId = this.socketOwners.get(socketId);
    if (!userId) return;
    this.socketOwners.delete(socketId);
    const entry = this.connections.get(userId);
    if (!entry) return;
    entry.socketIds.delete(socketId);
    if (entry.socketIds.size > 0) return;

    entry.graceTimer = setTimeout(() => {
      this.connections.delete(userId);
      this.publish(userId, PresenceState.Offline);
    }, PRESENCE_RECONNECT_GRACE_MS);
  }

  getState(userId: SocialUserId): PresenceState {
    return this.connections.has(userId) ? PresenceState.Online : PresenceState.Offline;
  }

  onModuleDestroy(): void {
    for (const entry of this.connections.values()) clearTimeout(entry.graceTimer);
    this.connections.clear();
    this.socketOwners.clear();
    this.transitions.complete();
  }

  private publish(userId: SocialUserId, state: PresenceState): void {
    this.transitions.next({ userId, state, revision: this.advanceRevision() });
  }
}
