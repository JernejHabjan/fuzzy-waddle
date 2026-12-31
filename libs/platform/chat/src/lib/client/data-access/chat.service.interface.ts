import type { ChatMessage, GetMessagesResponseDto, ReportChatMessageDto } from "../../chat";
import type { Observable } from "rxjs";
import type { ChatViewState } from "./chat-view-state";

export interface IChatService {
  readonly moderationChanges: Observable<"filtered" | "reload">;
  sendMessage(message: ChatMessage): Promise<void>;
  getMessageListener(gameInstanceId?: string | null): Promise<Observable<ChatMessage> | undefined>;
  getMessages(
    limit?: number,
    offset?: number,
    gameInstanceId?: string,
    cursor?: { beforeId?: number; afterId?: number }
  ): Promise<GetMessagesResponseDto>;
  view(gameInstanceId?: string | null): ChatViewState;
  reportMessage(messageId: number, report: ReportChatMessageDto): Promise<void>;
  draft(gameInstanceId?: string | null): string;
  saveDraft(gameInstanceId: string | null | undefined, text: string): void;
}
