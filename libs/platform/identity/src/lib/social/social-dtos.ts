import type { FriendshipId, SocialUserId } from "./social-identifiers";

/** Compatibility query for the exact username lookup endpoint. */
export interface FindSocialUserDto {
  username: string;
}

/** Target profile for a new friendship request or block mutation. */
export interface SocialUserTargetDto {
  targetUserId: SocialUserId;
}

/** Route parameter identifying the canonical request/friendship to mutate. */
export interface FriendshipTargetDto {
  relationshipId: FriendshipId;
}
