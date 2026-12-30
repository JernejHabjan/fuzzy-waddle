import { type IChatService } from "./chat.service.interface";
import type { ChatMessage, GetMessagesResponseDto } from "../../chat";
import { EMPTY, Observable } from "rxjs";

export const chatServiceStub = {
  moderationChanges: EMPTY,
  view: () => ({ messages: [], hasMore: true }),
  draft: () => "",
  saveDraft: () => undefined,
  sendMessage(msg: ChatMessage): Promise<void> {
    return Promise.resolve();
  },
  getMessageListener(): Promise<Observable<ChatMessage> | undefined> {
    return Promise.resolve(undefined);
  },
  getMessages(): Promise<GetMessagesResponseDto> {
    return Promise.resolve({ messages: [], total: 0, hasMore: false });
  },
  reportMessage(): Promise<void> {
    return Promise.resolve();
  }
} satisfies IChatService;
