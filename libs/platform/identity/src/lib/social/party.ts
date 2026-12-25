import type { PublicSocialProfile } from "./friendship";
import type { SocialUserId } from "./social-identifiers";

export interface Party {
  id: string;
  /** Null while every member is offline or until the next eligible member connects. */
  leaderId: SocialUserId | null;
  /** Increments whenever membership or leadership changes. */
  revision: number;
  members: readonly PublicSocialProfile[];
}

export interface PartyInvitation {
  id: string;
  partyId: string;
  inviter: PublicSocialProfile;
  expiresAt: string;
}

export interface PartySnapshot {
  party: Party | null;
  invitations: readonly PartyInvitation[];
}

export const PartyAction = {
  Create: "create",
  Invite: "invite",
  Accept: "accept",
  Decline: "decline",
  Kick: "kick",
  Leave: "leave",
  Transfer: "transfer",
  Disband: "disband"
} as const;

export type PartyAction = (typeof PartyAction)[keyof typeof PartyAction];

export interface PartyCommand {
  action: PartyAction;
  targetUserId?: SocialUserId;
  invitationId?: string;
  revision?: number;
}

export const PartyChangedEvent = "party:changed";
