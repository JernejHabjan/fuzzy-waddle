import type { UserId } from "@fuzzy-waddle/platform-game-sessions";
import {
  ChatReportStatus,
  type AppUserRole,
  type ChatReportReason,
  type UserAccountStatus
} from "@fuzzy-waddle/platform-database-schema";

export interface ChatMessage {
  id?: number;
  text: string;
  /** Server-filtered alternative; original text remains available when a player disables filtering. */
  filteredText?: string;
  userId: UserId;
  fullName: string;
  senderRole?: AppUserRole | null;
  createdAt: Date;
  gameInstanceId?: string | null;
  reportedByCurrentUser?: boolean;
  currentUserReportStatus?: ChatReportStatus | null;
}

export enum GatewayChatEvent {
  CHAT_MESSAGE = "chat-message",
  SUBSCRIBE = "chat:subscribe",
  UNSUBSCRIBE = "chat:unsubscribe",
  SEND = "chat:send",
  MODERATION_CHANGED = "chat:moderation-changed"
}

export type ChatModerationChange =
  | { kind: "message-hidden"; messageId: number }
  | { kind: "author-access"; userId: string; isBanned: boolean; bannedUntil: string | null };

/** Success contains the persisted message for send acknowledgements. */
export type ChatAck =
  | { ok: true; message?: ChatMessage }
  | { ok: false; error: "invalid" | "unavailable" | "send-failed" };

export interface GetMessagesResponseDto {
  messages: ChatMessage[];
  total: number;
  hasMore: boolean;
}

export interface ReportChatMessageDto {
  reason: ChatReportReason;
  details?: string;
}

export interface ModerationSummaryDto {
  role: AppUserRole;
  pendingReportCount: number;
}

export interface ModerationReportDto {
  id: number;
  messageId: number;
  reason: ChatReportReason;
  details?: string | null;
  reportStatus: ChatReportStatus;
  createdAt: Date;
  reporterUserId: string;
  reporterDisplayName: string;
  reporterEmail: string | null;
  reportedUserId: string | null;
  reportedUserDisplayName: string;
  reportedUserEmail: string | null;
  reportedUserRole?: AppUserRole | null;
  messageText: string;
  messageCreatedAt: Date;
}

export interface ModerationReportGroupDto {
  reportedUserId: string | null;
  reportedUserDisplayName: string;
  reportedUserEmail: string | null;
  reportedUserRole?: AppUserRole | null;
  reportedUserAccountStatus?: UserAccountStatus | null;
  reportedUserBannedUntil?: string | null;
  reports: ModerationReportDto[];
}

export interface ModerationQueueDto {
  groups: ModerationReportGroupDto[];
  bannedUsers: ModerationBannedUserDto[];
  pendingReportCount: number;
}

export interface UpdateChatReportStatusDto {
  status: typeof ChatReportStatus.Reviewed | typeof ChatReportStatus.Actioned;
}

export interface ModerationBannedUserDto {
  userId: string;
  displayName: string;
  email: string | null;
  role?: AppUserRole | null;
  accountStatus: UserAccountStatus;
  bannedUntil: string | null;
  moderationNote: string | null;
  updatedAt: Date;
}
