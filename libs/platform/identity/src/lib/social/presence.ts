import type { SocialUserId } from "./social-identifiers";
import type { SocialSnapshot } from "./friendship";

export const PresenceState = {
  Online: "online",
  Offline: "offline",
  InLobby: "in_lobby",
  Queued: "queued",
  InGame: "in_game"
} as const;

/** Server-derived connectivity or coarse activity. No location is disclosed. */
export type PresenceState = (typeof PresenceState)[keyof typeof PresenceState];

export interface PresenceSnapshot extends SocialSnapshot {
  /** Monotonic within the server process. A reconnect always requests a fresh snapshot. */
  revision: number;
  friends: Partial<Record<SocialUserId, PresenceState>>;
}

export interface PresenceChangedEvent {
  userId: SocialUserId;
  state: PresenceState;
  revision: number;
}

export const GatewayPresenceEvent = {
  RequestSnapshot: "presence:get-snapshot",
  PresenceSnapshot: "presence-snapshot",
  PresenceChanged: "presence-changed",
  SocialChanged: "social-changed"
} as const;

export type GatewayPresenceEvent = (typeof GatewayPresenceEvent)[keyof typeof GatewayPresenceEvent];
