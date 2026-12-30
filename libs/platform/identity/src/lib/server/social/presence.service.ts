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
  private readonly activities = new Map<SocialUserId, Exclude<PresenceState, "online" | "offline">>();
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
    if (!existing) this.publish(userId, this.getState(userId));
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

  revokeAccess(userId: SocialUserId): void {
    const entry = this.connections.get(userId);
    if (!entry) return;
    clearTimeout(entry.graceTimer);
    for (const socketId of entry.socketIds) this.socketOwners.delete(socketId);
    this.connections.delete(userId);
    this.activities.delete(userId);
    this.publish(userId, PresenceState.Offline);
  }

  getState(userId: SocialUserId): PresenceState {
    if (!this.connections.has(userId)) return PresenceState.Offline;
    return this.activities.get(userId) ?? PresenceState.Online;
  }

  /** Game and queue authorities publish only a coarse activity, with no room identifier. */
  setActivity(userId: SocialUserId, state: Exclude<PresenceState, "online" | "offline"> | null): void {
    const previous = this.getState(userId);
    if (state) this.activities.set(userId, state);
    else this.activities.delete(userId);
    const current = this.getState(userId);
    if (previous !== current) this.publish(userId, current);
  }

  onModuleDestroy(): void {
    for (const entry of this.connections.values()) clearTimeout(entry.graceTimer);
    this.connections.clear();
    this.socketOwners.clear();
    this.activities.clear();
    this.transitions.complete();
  }

  private publish(userId: SocialUserId, state: PresenceState): void {
    this.transitions.next({ userId, state, revision: this.advanceRevision() });
  }
}
