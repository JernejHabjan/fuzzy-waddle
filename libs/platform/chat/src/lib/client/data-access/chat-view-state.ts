import type { ChatMessage } from "../../chat";

/** Retains channel history and scroll position for this signed-in browser session. */
export interface ChatViewState {
  messages: ChatMessage[];
  scrollTop?: number;
  oldest?: number;
  /** Latest confirmed live or history cursor. Zero marks a loaded, empty channel. */
  resumeAfter?: number;
  hasMore: boolean;
}
