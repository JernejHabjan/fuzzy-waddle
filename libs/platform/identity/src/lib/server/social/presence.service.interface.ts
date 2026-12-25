import type { Observable } from "rxjs";
import type { PresenceChangedEvent, PresenceState } from "../../social/presence";
import type { SocialUserId } from "../../social/social-identifiers";

export interface PresenceServiceInterface {
  readonly changes: Observable<PresenceChangedEvent>;
  readonly revision: number;
  registerConnection(socketId: string, userId: SocialUserId): void;
  deregisterConnection(socketId: string): void;
  getState(userId: SocialUserId): PresenceState;
  onlineUserIds(): Iterable<SocialUserId>;
  setActivity(userId: SocialUserId, state: Exclude<PresenceState, "online" | "offline"> | null): void;
  advanceRevision(): number;
}
