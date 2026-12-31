import { ChangeDetectionStrategy, Component, computed, effect, inject, signal } from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { NavigationEnd, Router } from "@angular/router";
import { filter, map, type Observable } from "rxjs";
import { faWindowMaximize, faWindowMinimize } from "@fortawesome/free-solid-svg-icons";
import { FaIconComponent } from "@fortawesome/angular-fontawesome";
import type { ChatMessage } from "@fuzzy-waddle/platform-chat";
import { ChatComponent } from "@fuzzy-waddle/platform-chat/client/components/chat.component";
import { ChatService } from "@fuzzy-waddle/platform-chat/client/data-access/chat.service";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { CurrentUserProfileService } from "@fuzzy-waddle/platform-identity/client/profile-data/current-user-profile.service";
import { ModerationAccessService } from "@fuzzy-waddle/platform-identity/client/profile-data/moderation-access.service";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";

@Component({
  selector: "fuzzy-waddle-chat-float",
  templateUrl: "./chat-float.component.html",
  styleUrl: "./chat-float.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ChatComponent, FaIconComponent]
})
export class ChatFloatComponent {
  private readonly router = inject(Router);
  private readonly moderation = inject(ModerationAccessService);
  private readonly auth = inject(AuthService);
  private readonly profile = inject(CurrentUserProfileService);
  private readonly health = inject(ServerHealthService);
  private readonly chat = inject(ChatService);
  private readonly session = toSignal(this.auth.sessionChanges, { initialValue: this.auth.session });
  private readonly account = computed(() => this.session()?.user.id);
  private readonly path = toSignal(
    this.router.events.pipe(
      filter((event): event is NavigationEnd => event instanceof NavigationEnd),
      map((event) => event.urlAfterRedirects)
    ),
    { initialValue: this.router.url }
  );
  private readonly allowed = signal(false);
  protected readonly visible = computed(
    () =>
      !!this.account() &&
      !(this.moderation.access()?.isBanned ?? !this.allowed()) &&
      this.health.serverAvailable &&
      !/(?:^|\/)(?:game|lobby|replay)(?:\/|\?|$)/.test(this.path())
  );
  protected readonly faWindowMinimize = faWindowMinimize;
  protected readonly faWindowMaximize = faWindowMaximize;
  protected readonly listener = signal<Observable<ChatMessage> | undefined>(undefined);
  protected readonly maximized = signal(false);
  protected readonly unread = signal(0);

  constructor() {
    effect((onCleanup) => {
      const account = this.account();
      let active = true;
      this.allowed.set(false);
      this.maximized.set(false);
      this.unread.set(0);
      if (account) {
        void this.profile
          .getCurrentUserProfile()
          .then((profile) => {
            if (active) this.allowed.set(!profile?.isBanned);
          })
          .catch(() => {
            if (active) this.allowed.set(false);
          });
      }
      onCleanup(() => {
        active = false;
      });
    });
    effect((onCleanup) => {
      if (!this.account() || !this.visible()) return;
      let active = true;
      let unsubscribe: (() => void) | undefined;
      void this.chat.getMessageListener().then((listener) => {
        if (!active) return;
        this.listener.set(listener);
        const subscription = listener?.subscribe((message) => {
          if (!this.maximized() && message.userId !== this.auth.userId) this.unread.update((count) => count + 1);
        });
        unsubscribe = () => subscription?.unsubscribe();
      });
      onCleanup(() => {
        active = false;
        unsubscribe?.();
        this.listener.set(undefined);
      });
    });
  }

  protected toggleChatVisibility(): void {
    this.maximized.update((open) => !open);
    if (this.maximized()) this.unread.set(0);
  }
}
