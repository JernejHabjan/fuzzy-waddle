import { DestroyRef, Injectable, inject } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { HttpClient, HttpParams } from "@angular/common/http";
import { distinctUntilChanged, filter, firstValueFrom, map, Observable, share, Subscription } from "rxjs";
import type { Socket } from "ngx-socket-io";
import { environment } from "@fuzzy-waddle/environments/environment";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { chatChannelFor, chatChannelKey } from "../../channel-reference";
import {
  GatewayChatEvent,
  type ChatAck,
  type ChatMessage,
  type GetMessagesResponseDto,
  type ReportChatMessageDto
} from "../../chat";
import { AuthenticatedSocketService } from "./authenticated-socket.service";
import type { IChatService } from "./chat.service.interface";
import type { ChatViewState } from "./chat-view-state";

@Injectable({ providedIn: "root" })
export class ChatService implements IChatService {
  private readonly sockets = inject(AuthenticatedSocketService);
  private readonly http = inject(HttpClient);
  private readonly auth = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly channels = new Map<string, Observable<ChatMessage>>();
  private readonly drafts = new Map<string, string>();
  private readonly views = new Map<string, ChatViewState>();
  private readonly sends = new Map<string, { text: string; id: string }>();

  constructor() {
    this.auth.sessionChanges
      .pipe(
        map((session) => session?.user.id),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {
        this.channels.clear();
        this.drafts.clear();
        this.views.clear();
        this.sends.clear();
      });
  }

  view(gameInstanceId?: string | null): ChatViewState {
    const key = chatChannelKey(chatChannelFor(gameInstanceId));
    const known = this.views.get(key);
    if (known) return known;
    const state: ChatViewState = { messages: [], hasMore: true };
    if (this.views.size >= 24) {
      const oldest = this.views.keys().next().value;
      if (oldest) this.views.delete(oldest);
    }
    this.views.set(key, state);
    return state;
  }

  draft(gameInstanceId?: string | null): string {
    return this.drafts.get(chatChannelKey(chatChannelFor(gameInstanceId))) ?? "";
  }

  saveDraft(gameInstanceId: string | null | undefined, text: string): void {
    const key = chatChannelKey(chatChannelFor(gameInstanceId));
    if (text) this.drafts.set(key, text);
    else this.drafts.delete(key);
  }

  async sendMessage(message: ChatMessage): Promise<void> {
    const socket = await this.sockets.getSocket();
    if (!socket) throw new Error("Chat is not connected");
    const channel = chatChannelFor(message.gameInstanceId);
    const key = chatChannelKey(channel);
    const previous = this.sends.get(key);
    const request = previous?.text === message.text ? previous : { text: message.text, id: crypto.randomUUID() };
    this.sends.set(key, request);
    const subscription = await this.emit(socket, GatewayChatEvent.SUBSCRIBE, channel);
    if (!subscription.ok) throw new Error("This conversation is unavailable");
    const response = await this.emit(socket, GatewayChatEvent.SEND, {
      channel,
      requestId: request.id,
      text: request.text
    });
    if (!response.ok) throw new Error("Message could not be sent");
    if (this.sends.get(key) === request) this.sends.delete(key);
  }

  async getMessageListener(gameInstanceId?: string | null): Promise<Observable<ChatMessage> | undefined> {
    const channel = chatChannelFor(gameInstanceId);
    const key = chatChannelKey(channel);
    const cached = this.channels.get(key);
    if (cached) return cached;
    const socket = await this.sockets.getSocket();
    if (!socket) return;
    const existing = this.channels.get(key);
    if (existing) return existing;

    const view = this.view(gameInstanceId);
    let highestId = view.messages.at(-1)?.id ?? 0;
    const messages = new Observable<ChatMessage>((subscriber) => {
      const listeners = new Subscription();
      const push = (message: ChatMessage) => {
        if (message.id && view.messages.some(({ id }) => id === message.id)) return;
        highestId = Math.max(highestId, message.id ?? 0);
        view.messages.push(message);
        if (view.messages.length > 500) {
          view.messages.shift();
          view.oldest = view.messages[0]?.id;
          view.hasMore = true;
        }
        subscriber.next(message);
      };
      listeners.add(
        socket
          .fromEvent<ChatMessage>(GatewayChatEvent.CHAT_MESSAGE)
          .pipe(filter((message) => (message.gameInstanceId || undefined) === (gameInstanceId || undefined)))
          .subscribe(push)
      );
      const subscribe = async () => {
        try {
          const result = await this.emit(socket, GatewayChatEvent.SUBSCRIBE, channel);
          let after = Math.max(highestId, view.messages.at(-1)?.id ?? 0);
          if (!result.ok || !after || subscriber.closed) return;
          let hasMore = true;
          while (hasMore && !subscriber.closed) {
            const missed = await this.getMessages(50, 0, gameInstanceId ?? undefined, { afterId: after });
            if (subscriber.closed) return;
            missed.messages.forEach(push);
            const next = missed.messages.at(-1)?.id;
            hasMore = missed.hasMore && next !== undefined && next > after;
            if (next !== undefined) after = next;
          }
          view.messages.sort((left, right) => (left.id ?? 0) - (right.id ?? 0));
        } catch {
          // A subsequent socket reconnect retries the subscription.
        }
      };
      listeners.add(socket.fromEvent("connect").subscribe(() => void subscribe()));
      void subscribe();
      return () => {
        listeners.unsubscribe();
        if (socket.ioSocket.connected) socket.emit(GatewayChatEvent.UNSUBSCRIBE, channel);
        if (this.channels.get(key) === messages) this.channels.delete(key);
      };
    }).pipe(share());
    this.channels.set(key, messages);
    return messages;
  }

  async getMessages(
    limit = 10,
    offset = 0,
    gameInstanceId?: string,
    cursor?: { beforeId?: number; afterId?: number }
  ): Promise<GetMessagesResponseDto> {
    const url = environment.api + "api/chat/messages";
    let params = new HttpParams().set("limit", limit).set("offset", offset);
    if (gameInstanceId) params = params.set("gameInstanceId", gameInstanceId);
    if (cursor?.beforeId !== undefined) params = params.set("beforeId", cursor.beforeId);
    if (cursor?.afterId !== undefined) params = params.set("afterId", cursor.afterId);
    return await firstValueFrom(this.http.get<GetMessagesResponseDto>(url, { params }));
  }

  async reportMessage(messageId: number, report: ReportChatMessageDto): Promise<void> {
    await firstValueFrom(this.http.post<void>(environment.api + "api/chat/messages/" + messageId + "/report", report));
  }

  private emit(socket: Socket, event: GatewayChatEvent, payload: object): Promise<ChatAck> {
    return socket.ioSocket.timeout(5000).emitWithAck(event, payload) as Promise<ChatAck>;
  }
}
