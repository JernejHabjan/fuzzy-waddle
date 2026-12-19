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
  advanceRevision(): number;
}
