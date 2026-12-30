import type { Signal } from "@angular/core";
import type {
  FriendshipId,
  PresenceSnapshot,
  PublicSocialProfile,
  SocialUserId
} from "@fuzzy-waddle/platform-identity";

export type FriendCommand =
  | { action: "request" | "block" | "unblock"; userId: SocialUserId }
  | { action: "accept" | "decline" | "cancel" | "remove"; relationshipId: FriendshipId };

export interface FriendsServiceInterface {
  readonly snapshot: Signal<PresenceSnapshot | null>;
  readonly available: Signal<boolean>;
  readonly active: Signal<boolean>;
  search(query: string): Promise<PublicSocialProfile[]>;
  change(command: FriendCommand): Promise<void>;
}
