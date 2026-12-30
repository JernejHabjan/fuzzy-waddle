import { ApplicationRef, DestroyRef, Injectable, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import type { Session } from "@supabase/supabase-js";
import { Socket } from "ngx-socket-io";
import type { Subscription } from "rxjs";
import { environment } from "@fuzzy-waddle/environments/environment";
import { ToastService } from "@fuzzy-waddle/platform-game-host/angular/services/toast.service";
import { ModerationAccessChangedEvent, ModerationNamespace, type ModerationAccess } from "../../user-moderation";
import { AuthService } from "../auth/auth.service";
import type { ModerationAccessServiceInterface } from "./moderation-access.service.interface";

@Injectable({ providedIn: "root" })
export class ModerationAccessService implements ModerationAccessServiceInterface {
  private readonly auth = inject(AuthService);
  private readonly app = inject(ApplicationRef);
  private readonly toast = inject(ToastService);
  private readonly current = signal<ModerationAccess | null>(null);
  readonly access = this.current.asReadonly();
  private owner: string | null = null;
  private socket?: Socket;
  private listener?: Subscription;
  private expiry?: ReturnType<typeof setTimeout>;
  private reconnect?: ReturnType<typeof setTimeout>;

  constructor() {
    const destroy = inject(DestroyRef);
    this.auth.sessionChanges.pipe(takeUntilDestroyed(destroy)).subscribe((session) => this.attach(session));
    destroy.onDestroy(() => this.reset());
  }

  private attach(session: Session | null): void {
    const owner = session?.user.id ?? null;
    if (owner !== this.owner) this.reset();
    if (!session) return;
    this.owner = owner;
    if (!this.socket) {
      const config = environment.socketIoConfig;
      const socket = new Socket(
        {
          url: config.url.replace(/\/$/, "") + ModerationNamespace,
          options: { ...config.options, autoConnect: false }
        },
        this.app
      );
      this.socket = socket;
      this.listener = socket
        .fromEvent<ModerationAccess>(ModerationAccessChangedEvent)
        .subscribe((access) => this.apply(access));
      this.listener.add(
        socket.fromEvent<string>("disconnect").subscribe((reason) => {
          if (reason === "io server disconnect") this.reconnect = setTimeout(() => socket.connect(), 5_000);
        })
      );
    }
    this.socket.auth = { token: session.access_token };
    this.socket.connect();
  }

  private apply(access: ModerationAccess): void {
    const previous = this.current();
    if (previous?.isBanned === access.isBanned && previous.bannedUntil === access.bannedUntil) return;
    this.current.set(access);
    clearTimeout(this.expiry);
    if (access.isBanned) {
      const end = access.bannedUntil ? new Date(access.bannedUntil) : null;
      const duration = end ? ` until ${end.toLocaleString()}` : " indefinitely";
      this.toast.showWarning(
        "Online access suspended",
        `Chat, parties, friend requests, and online play are unavailable${duration}.`,
        12_000
      );
      if (end) this.scheduleExpiry(end.getTime());
    } else if (previous?.isBanned) {
      this.toast.showSuccess(
        "Online access restored",
        "Chat, parties, friend requests, and online play are available again.",
        8_000
      );
    }
  }

  private scheduleExpiry(end: number): void {
    const remaining = end - Date.now();
    if (remaining <= 0) {
      this.apply({ isBanned: false, bannedUntil: null });
    } else {
      this.expiry = setTimeout(() => this.scheduleExpiry(end), Math.min(remaining, 2_147_483_647));
    }
  }

  private reset(): void {
    this.owner = null;
    clearTimeout(this.expiry);
    clearTimeout(this.reconnect);
    this.listener?.unsubscribe();
    this.socket?.disconnect();
    this.socket = undefined;
    this.current.set(null);
  }
}
