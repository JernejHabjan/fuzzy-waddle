import {
  afterNextRender,
  ChangeDetectorRef,
  DestroyRef,
  Injector,
  Component,
  effect,
  ElementRef,
  inject,
  type OnDestroy,
  type OnInit,
  input,
  signal,
  untracked,
  viewChild,
  ChangeDetectionStrategy
} from "@angular/core";
import { ChatReportReason } from "@fuzzy-waddle/platform-database-schema";
import type { ChatMessage } from "../../chat";
import { AvatarProviderService } from "@fuzzy-waddle/platform-identity/client/avatar-provider/avatar-provider.service";
import { Observable, Subscription, Subject } from "rxjs";
import { debounceTime } from "rxjs/operators";

import { FormsModule } from "@angular/forms";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import { ChatService } from "../data-access/chat.service";
import type { ChatViewState } from "../data-access/chat-view-state";
import { FaIconComponent } from "@fortawesome/angular-fontawesome";
import { faEllipsis } from "@fortawesome/free-solid-svg-icons";
import { getRoleIcon, getRoleLabel } from "@fuzzy-waddle/platform-identity/client/utils/app-role-presentation";
import { Router } from "@angular/router";

const DEFAULT_PAGE_SIZE = 10;
const SCROLL_THRESHOLD = 50;

@Component({
  selector: "fuzzy-waddle-chat",
  templateUrl: "./chat.component.html",
  styleUrls: ["./chat.component.scss"],
  imports: [FormsModule, FaIconComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: AngularHost.contentFlexFullHeight
})
export class ChatComponent implements OnInit, OnDestroy {
  readonly chatBody = viewChild<ElementRef<HTMLDivElement>>("chatBody");

  readonly messageListener = input.required<Observable<ChatMessage> | undefined>();
  readonly profanityFilter = input(true);
  readonly gameInstanceId = input<string | null | undefined>(undefined);
  protected readonly sendError = signal<string | null>(null);
  protected readonly sending = signal(false);

  protected message = "";
  protected messages: ChatMessage[] = [];
  private view?: ChatViewState;
  protected isLoading = false;
  protected hasMoreMessages = true;
  protected reportingMessageId: number | null = null;
  protected reportReason: ChatReportReason = ChatReportReason.Abuse;
  protected reportDetails = "";
  protected reportStatusMessage = "";
  protected reportErrorMessage = "";
  protected openMessageMenuId: number | null = null;
  protected readonly faEllipsis = faEllipsis;
  protected readonly getRoleIcon = getRoleIcon;
  protected readonly getRoleLabel = getRoleLabel;
  private readonly locallyReportedMessageIds = new Set<number>();
  protected readonly reportReasons = Object.values(ChatReportReason);
  protected readonly reportReasonLabels: Record<ChatReportReason, string> = {
    [ChatReportReason.Spam]: "Spam",
    [ChatReportReason.Abuse]: "Abuse",
    [ChatReportReason.Harassment]: "Harassment",
    [ChatReportReason.HateSpeech]: "Hate speech",
    [ChatReportReason.Cheating]: "Cheating",
    [ChatReportReason.PersonalInformation]: "Personal information",
    [ChatReportReason.Other]: "Other"
  };
  private scrollSubscription?: Subscription;
  private moderationSubscription?: Subscription;
  private reloadAfterRequest = false;
  private reportStatusTimeoutId?: ReturnType<typeof setTimeout>;

  private scrollSubject = new Subject<void>();

  protected readonly avatarProviderService = inject(AvatarProviderService);
  protected readonly authService = inject(AuthService);
  private readonly chatService = inject(ChatService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly injector = inject(Injector);
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    // The stream can arrive after the component is created, and socket callbacks run outside Angular.
    effect((onCleanup) => {
      const subscription = this.messageListener()?.subscribe((msg) =>
        untracked(() => {
          const body = this.chatBody()?.nativeElement;
          if (body && body.scrollHeight - body.scrollTop - body.clientHeight <= 1) {
            this.scrollAfterRender((element) => element.scrollHeight);
          }
          if (!msg.id || !this.messages.some(({ id }) => id === msg.id)) this.messages.push(msg);
          this.clearReportStatusMessage();
          this.cdr.markForCheck();
        })
      );
      onCleanup(() => subscription?.unsubscribe());
    });
  }

  ngOnInit(): void {
    this.view = this.chatService.view(this.gameInstanceId());
    this.messages = this.view.messages;
    this.hasMoreMessages = this.view.hasMore;
    this.message = this.chatService.draft(this.gameInstanceId());
    this.moderationSubscription = this.chatService.moderationChanges.subscribe((change) => {
      if (change === "reload") {
        this.hasMoreMessages = true;
        this.reloadAfterRequest = this.isLoading;
        if (!this.isLoading) void this.loadPreviousMessages(true);
      }
      this.cdr.markForCheck();
    });
    this.scrollSubscription = this.scrollSubject.pipe(debounceTime(200)).subscribe(() => {
      if ((this.chatBody()?.nativeElement.scrollTop ?? Infinity) <= SCROLL_THRESHOLD) {
        void this.loadPreviousMessages(false);
      }
    });
    if (this.view.oldest === undefined) void this.loadPreviousMessages(true);
    else this.scrollAfterRender((element) => this.view?.scrollTop ?? element.scrollHeight);
  }

  /** Capture the viewport before prepending history and restore it after Angular renders the rows. */
  private async loadPreviousMessages(initial: boolean): Promise<void> {
    if (this.isLoading || !this.hasMoreMessages) return;

    this.isLoading = true;
    this.cdr.markForCheck();
    try {
      const response = await this.chatService.getMessages(DEFAULT_PAGE_SIZE, 0, this.gameInstanceId() ?? undefined, {
        beforeId: this.view?.oldest
      });
      if (this.destroyRef.destroyed) return;
      if (response.messages.length > 0) {
        const body = this.chatBody()?.nativeElement;
        const previousHeight = body?.scrollHeight ?? 0;
        const previousTop = body?.scrollTop ?? 0;
        this.scrollAfterRender((element) =>
          initial ? element.scrollHeight : previousTop + element.scrollHeight - previousHeight
        );
        for (const message of response.messages) {
          if (message.id && message.reportedByCurrentUser) {
            this.locallyReportedMessageIds.add(message.id);
          }
        }
        // Prepend older messages to the beginning
        const existing = new Set(this.messages.map(({ id }) => id));
        this.messages.unshift(...response.messages.filter(({ id }) => !id || !existing.has(id)));
        if (this.view) this.view.oldest = response.messages[0]?.id;
      }
      this.hasMoreMessages = response.hasMore;
      if (this.view) {
        this.view.hasMore = response.hasMore;
        if (initial) this.view.resumeAfter ??= response.messages.at(-1)?.id ?? 0;
      }
    } catch (error) {
      console.error("Failed to load previous messages:", error);
    } finally {
      this.isLoading = false;
      this.cdr.markForCheck();
      if (this.reloadAfterRequest && !this.destroyRef.destroyed) {
        this.reloadAfterRequest = false;
        this.hasMoreMessages = true;
        void this.loadPreviousMessages(true);
      }
    }
  }

  protected onScroll(): void {
    if (this.view) this.view.scrollTop = this.chatBody()?.nativeElement.scrollTop;
    this.scrollSubject.next();
  }

  private scrollAfterRender(position: (element: HTMLDivElement) => number): void {
    afterNextRender(
      {
        mixedReadWrite: () => {
          const element = this.chatBody()?.nativeElement;
          if (element) element.scrollTop = position(element);
        }
      },
      { injector: this.injector }
    );
  }

  protected async sendMessage(): Promise<void> {
    const text = this.message.trim();
    if (!text || this.sending()) return;
    this.sending.set(true);
    this.sendError.set(null);
    try {
      await this.chatService.sendMessage({ ...this.createMessage(text), gameInstanceId: this.gameInstanceId() });
      if (!this.destroyRef.destroyed && this.message.trim() === text) {
        this.message = "";
        this.saveDraft("");
      }
    } catch {
      this.sendError.set("Could not send. Try again when connected.");
    } finally {
      this.sending.set(false);
    }
  }

  protected saveDraft(text: string): void {
    this.chatService.saveDraft(this.gameInstanceId(), text);
  }

  protected openReportForm(message: ChatMessage): void {
    if (!message.id || !this.canReportMessage(message)) {
      return;
    }

    this.reportingMessageId = message.id;
    this.openMessageMenuId = null;
    this.reportReason = ChatReportReason.Abuse;
    this.reportDetails = "";
    this.reportStatusMessage = "";
    this.reportErrorMessage = "";
  }

  protected cancelReport(): void {
    this.reportingMessageId = null;
    this.reportDetails = "";
    this.reportErrorMessage = "";
  }

  protected async submitReport(message: ChatMessage): Promise<void> {
    if (!message.id) {
      return;
    }

    this.reportStatusMessage = "";
    this.reportErrorMessage = "";

    try {
      await this.chatService.reportMessage(message.id, {
        reason: this.reportReason,
        details: this.reportDetails.trim() || undefined
      });
      if (this.destroyRef.destroyed) return;
      this.locallyReportedMessageIds.add(message.id);
      message.reportedByCurrentUser = true;
      message.currentUserReportStatus = null;
      this.reportStatusMessage = "Report submitted.";
      this.queueClearReportStatusMessage();
      this.reportingMessageId = null;
      this.reportDetails = "";
    } catch (error) {
      console.error("Failed to report chat message:", error);
      this.reportErrorMessage = "Could not submit report.";
    } finally {
      this.cdr.markForCheck();
    }
  }

  protected toggleMessageMenu(message: ChatMessage): void {
    if (!message.id) {
      return;
    }

    this.openMessageMenuId = this.openMessageMenuId === message.id ? null : message.id;
  }

  protected canReportMessage(message: ChatMessage): boolean {
    return (
      !!message.id &&
      message.userId !== this.authService.userId &&
      !message.reportedByCurrentUser &&
      !this.locallyReportedMessageIds.has(message.id)
    );
  }

  protected async openProfile(message: ChatMessage): Promise<void> {
    if (!message.userId) {
      return;
    }

    await this.router.navigate(
      message.userId === this.authService.userId ? ["/profile"] : ["/profile", message.userId]
    );
  }

  ngOnDestroy(): void {
    this.scrollSubscription?.unsubscribe();
    this.moderationSubscription?.unsubscribe();
    this.scrollSubject.complete();
    this.clearReportStatusTimer();
  }

  createMessage(message: string): ChatMessage {
    return {
      text: message,
      userId: this.authService.userId as string,
      fullName: this.authService.fullName as string,
      createdAt: new Date()
    };
  }

  private queueClearReportStatusMessage(): void {
    this.clearReportStatusTimer();
    this.reportStatusTimeoutId = setTimeout(() => {
      this.reportStatusMessage = "";
      this.cdr.markForCheck();
    }, 3000);
  }

  private clearReportStatusMessage(): void {
    this.clearReportStatusTimer();
    this.reportStatusMessage = "";
  }

  private clearReportStatusTimer(): void {
    if (this.reportStatusTimeoutId) {
      clearTimeout(this.reportStatusTimeoutId);
      this.reportStatusTimeoutId = undefined;
    }
  }
}
