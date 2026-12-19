import { type AuthUser } from "@supabase/supabase-js";
import type { ChatMessage, GetMessagesResponseDto, ReportChatMessageDto } from "../../chat";

export interface IChatService {
  postMessage(
    text: string,
    user: AuthUser,
    gameInstanceId: string | undefined,
    requestId: string
  ): Promise<ChatMessage | null>;
  getMessages(
    limit: number,
    offset: number,
    gameInstanceId: string | undefined,
    user: AuthUser
  ): Promise<GetMessagesResponseDto>;
  reportMessage(messageId: number, user: AuthUser, report: ReportChatMessageDto): Promise<void>;
}
