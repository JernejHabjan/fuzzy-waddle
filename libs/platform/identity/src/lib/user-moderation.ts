export interface BanUserDto {
  bannedUntil?: string | null;
  moderationNote?: string;
}

export const ModerationNamespace = "/moderation";
export const ModerationAccessChangedEvent = "moderation:access-changed";

export interface ModerationAccess {
  isBanned: boolean;
  bannedUntil: string | null;
}
