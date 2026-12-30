import { DestroyRef, Injectable, inject } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { HttpClient, HttpParams } from "@angular/common/http";
import { distinctUntilChanged, filter, firstValueFrom, map, Observable, share, Subject, Subscription } from "rxjs";
import type { Socket } from "ngx-socket-io";
import { environment } from "@fuzzy-waddle/environments/environment";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { chatChannelFor, chatChannelKey } from "../../channel-reference";
import {
  GatewayChatEvent,
  type ChatAck,
  type ChatMessage,
  type ChatModerationChange,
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
  private sessionGeneration = 0;
  private historyGeneration = 0;
  private moderatedSocket?: Socket;
  private moderationListeners = new Subscription();
  private readonly hiddenMessages = new Set<number>();
  private readonly mutedAuthors = new Map<string, number>();
  private readonly changes = new Subject<"filtered" | "reload">();
  readonly moderationChanges = this.changes.asObservable();

  constructor() {
    this.auth.sessionChanges
      .pipe(
        map((session) => session?.user.id),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(() => {
        ++this.sessionGeneration;
        this.channels.clear();
        this.drafts.clear();
        this.views.clear();
        this.sends.clear();
        this.hiddenMessages.clear();
        this.mutedAuthors.clear();
        this.moderationListeners.unsubscribe();
        this.moderatedSocket = undefined;
      });
    this.destroyRef.onDestroy(() => {
      this.moderationListeners.unsubscribe();
      this.changes.complete();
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
    const response = await this.emit(socket, GatewayChatEvent.SEND, {
      channel,
      requestId: request.id,
      text: request.text
    });
    if (!response.ok) throw new Error("Message could not be sent");
    if (this.sends.get(key) === request) this.sends.delete(key);
  }

  async getMessageListener(gameInstanceId?: string | null): Promise<Observable<ChatMessage> | undefined> {
    const generation = this.sessionGeneration;
    const channel = chatChannelFor(gameInstanceId);
    const key = chatChannelKey(channel);
    const cached = this.channels.get(key);
    if (cached) return cached;
    const socket = await this.sockets.getSocket().catch(() => undefined);
    if (!socket || generation !== this.sessionGeneration) return;
    this.listenForModeration(socket);
    const existing = this.channels.get(key);
    if (existing) return existing;

    const view = this.view(gameInstanceId);
    const messages = new Observable<ChatMessage>((subscriber) => {
      const listeners = new Subscription();
      let joined: Promise<ChatAck> | undefined;
      let socketId: string | undefined;
      let recovered = false;
      const push = (message: ChatMessage) => {
        if (!this.isVisible(message)) return;
        if (message.id && view.messages.some(({ id }) => id === message.id)) return;
        const index = view.messages.findIndex(({ id }) => (id ?? 0) > (message.id ?? 0));
        if (index < 0) view.messages.push(message);
        else view.messages.splice(index, 0, message);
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
          .subscribe((message) => {
            if (recovered && message.id) view.resumeAfter = Math.max(view.resumeAfter ?? 0, message.id);
            push(message);
          })
      );
      const subscribe = async () => {
        recovered = false;
        // Live messages may arrive before the subscription ack. Capture the old cursor first.
        let after = view.resumeAfter;
        const connection = (socketId = socket.ioSocket.id);
        const isCurrent = () =>
          generation === this.sessionGeneration && !subscriber.closed && connection === socket.ioSocket.id;
        try {
          const result = await (joined = this.emit(socket, GatewayChatEvent.SUBSCRIBE, channel));
          if (!result.ok || !isCurrent()) return;
          // A live-only channel can receive its first message before the first ack.
          after ??= view.resumeAfter ?? view.messages[0]?.id;
          let hasMore = true;
          while (hasMore && after !== undefined && isCurrent()) {
            const missed = await this.getMessages(50, 0, gameInstanceId ?? undefined, { afterId: after });
            if (!isCurrent()) return;
            missed.messages.forEach(push);
            const next = missed.messages.at(-1)?.id;
            hasMore = missed.hasMore && next !== undefined && next > after;
            if (next !== undefined) after = next;
          }
          recovered = true;
          view.resumeAfter = view.messages.at(-1)?.id ?? after;
        } catch {
          // A subsequent socket reconnect retries the subscription.
        }
      };
      listeners.add(socket.fromEvent("connect").subscribe(() => void subscribe()));
      void subscribe();
      return () => {
        listeners.unsubscribe();
        if (this.channels.get(key) === messages) this.channels.delete(key);
        // The subscribe guard is asynchronous. Leave after it completes unless another view has taken over.
        const leave = () => {
          if (!this.channels.has(key) && socket.ioSocket.connected && socket.ioSocket.id === socketId) {
            socket.emit(GatewayChatEvent.UNSUBSCRIBE, channel);
          }
        };
        void joined?.then(leave, leave);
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
    const fetch = () => firstValueFrom(this.http.get<GetMessagesResponseDto>(url, { params }));
    const generation = this.historyGeneration;
    let response = await fetch();
    if (generation !== this.historyGeneration) response = await fetch();
    return { ...response, messages: response.messages.filter((message) => this.isVisible(message)) };
  }

  private listenForModeration(socket: Socket): void {
    if (this.moderatedSocket === socket) return;
    this.moderationListeners.unsubscribe();
    this.moderatedSocket = socket;
    this.moderationListeners = new Subscription();
    this.moderationListeners.add(
      socket
        .fromEvent<ChatModerationChange>(GatewayChatEvent.MODERATION_CHANGED)
        .subscribe((event) => this.applyModeration(event))
    );
    this.moderationListeners.add(
      socket.fromEvent("connect").subscribe(() => {
        // Recover moderation events missed while disconnected, including changes behind the resume cursor.
        this.hiddenMessages.clear();
        this.mutedAuthors.clear();
        this.reloadHistory();
      })
    );
  }

  private applyModeration(event: ChatModerationChange): void {
    ++this.historyGeneration;
    if (event.kind === "message-hidden") {
      this.hiddenMessages.add(event.messageId);
      if (this.hiddenMessages.size > 1_000) {
        this.hiddenMessages.delete(this.hiddenMessages.values().next().value!);
      }
    } else if (event.isBanned) {
      this.mutedAuthors.set(event.userId, event.bannedUntil ? Date.parse(event.bannedUntil) : Infinity);
    } else {
      this.mutedAuthors.delete(event.userId);
      this.reloadHistory();
      return;
    }
    for (const view of this.views.values()) {
      // Consumers keep a reference to this array across UI open/close transitions.
      for (let i = view.messages.length - 1; i >= 0; i--) {
        const message = view.messages[i];
        if (message && !this.isVisible(message)) view.messages.splice(i, 1);
      }
    }
    this.changes.next("filtered");
  }

  private isVisible(message: ChatMessage): boolean {
    return (
      (message.id === undefined || !this.hiddenMessages.has(message.id)) &&
      (this.mutedAuthors.get(message.userId) ?? 0) <= Date.now()
    );
  }

  private reloadHistory(): void {
    ++this.historyGeneration;
    for (const view of this.views.values()) {
      view.messages.length = 0;
      view.oldest = undefined;
      view.hasMore = true;
    }
    this.changes.next("reload");
  }

  async reportMessage(messageId: number, report: ReportChatMessageDto): Promise<void> {
    await firstValueFrom(this.http.post<void>(environment.api + "api/chat/messages/" + messageId + "/report", report));
  }

  private emit(socket: Socket, event: GatewayChatEvent, payload: object): Promise<ChatAck> {
    return socket.ioSocket.timeout(5000).emitWithAck(event, payload) as Promise<ChatAck>;
  }
}
