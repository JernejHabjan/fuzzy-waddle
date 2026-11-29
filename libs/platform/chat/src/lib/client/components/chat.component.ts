import {
  ChangeDetectorRef,
  Component,
  effect,
  ElementRef,
  HostListener,
  inject,
  type OnDestroy,
  type OnInit,
  input,
  output,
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
  changeDetection: ChangeDetectionStrategy.Eager,
  host: AngularHost.contentFlexFullHeight
})
export class ChatComponent implements OnInit, OnDestroy {
  readonly chatBody = viewChild.required<ElementRef>("chatBody");

  readonly messageListener = input.required<Observable<ChatMessage> | undefined>();
  readonly gameInstanceId = input<string | null | undefined>(undefined);
  readonly newMessage = output<ChatMessage>();

  protected message = "";
  protected readonly messages: ChatMessage[] = [];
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
  private offset = 0;
  private reportStatusTimeoutId?: ReturnType<typeof setTimeout>;

  private scrollSubject = new Subject<void>();

  protected readonly avatarProviderService = inject(AvatarProviderService);
  protected readonly authService = inject(AuthService);
  private readonly chatService = inject(ChatService);
  private readonly router = inject(Router);
  private readonly cdr = inject(ChangeDetectorRef);

  constructor() {
    // The stream can arrive after the component is created, and socket callbacks run outside Angular.
    effect((onCleanup) => {
      const subscription = this.messageListener()?.subscribe((msg: ChatMessage) => {
        this.messages.push(msg);
        this.clearReportStatusMessage();
        this.cdr.markForCheck();
        this.scrollToBottom();
      });
      onCleanup(() => subscription?.unsubscribe());
    });
  }

  async ngOnInit(): Promise<void> {
    // Fetch previous messages
    await this.loadPreviousMessages();
    this.scrollToBottomForce();

    // Set up debounced scroll handler
    this.scrollSubscription = this.scrollSubject.pipe(debounceTime(200)).subscribe(() => {
      this.onScrollDebounced();
    });

    // this.newMessage?.emit(this.createMessage("Joined the chat"));
  }

  private async loadPreviousMessages(): Promise<void> {
    if (this.isLoading || !this.hasMoreMessages) return;

    this.isLoading = true;
    try {
      const response = await this.chatService.getMessages(
        DEFAULT_PAGE_SIZE,
        this.offset,
        this.gameInstanceId() ?? undefined
      );
      if (response.messages.length > 0) {
        for (const message of response.messages) {
          if (message.id && message.reportedByCurrentUser) {
            this.locallyReportedMessageIds.add(message.id);
          }
        }
        // Prepend older messages to the beginning
        this.messages.unshift(...response.messages);
        this.offset += response.messages.length;
      }
      this.hasMoreMessages = response.hasMore;
    } catch (error) {
      console.error("Failed to load previous messages:", error);
    } finally {
      this.isLoading = false;
      this.cdr.markForCheck();
    }
  }

  protected onScroll(): void {
    this.scrollSubject.next();
  }

  private async onScrollDebounced(): Promise<void> {
    const chatBody = this.chatBody();
    if (chatBody && chatBody.nativeElement.scrollTop <= SCROLL_THRESHOLD) {
      const previousScrollHeight = chatBody.nativeElement.scrollHeight;
      await this.loadPreviousMessages();
      // Maintain scroll position after prepending messages
      setTimeout(() => {
        const newScrollHeight = chatBody.nativeElement.scrollHeight;
        chatBody.nativeElement.scrollTop = newScrollHeight - previousScrollHeight;
      }, 0);
    }
  }

  private scrollToBottomForce() {
    setTimeout(() => {
      const chatBody = this.chatBody();
      if (chatBody) {
        chatBody.nativeElement.scrollTop = chatBody.nativeElement.scrollHeight;
      }
    }, 0);
  }

  private scrollToBottom() {
    const chatBody = this.chatBody();
    if (chatBody) {
      // scroll to bottom only if we are already at the bottom, otherwise stick to the current position
      const scrollBottom = chatBody.nativeElement.scrollTop + chatBody.nativeElement.clientHeight;
      setTimeout(() => {
        if (
          scrollBottom + 1 >=
          this.chatBody().nativeElement.scrollHeight - this.chatBody().nativeElement.clientHeight
        ) {
          this.chatBody().nativeElement.scrollTop = this.chatBody().nativeElement.scrollHeight;
        }
      }, 0);
    }
  }

  protected sendMessage() {
    if (!this.message) {
      return;
    }
    this.newMessage?.emit(this.createMessage(this.message));
    this.message = "";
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

  @HostListener("window:beforeunload")
  async onBeforeUnload() {
    this.ngOnDestroy();
  }

  ngOnDestroy(): void {
    // this.newMessage?.emit(this.createMessage("Left the chat"));
    this.scrollSubscription?.unsubscribe();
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
