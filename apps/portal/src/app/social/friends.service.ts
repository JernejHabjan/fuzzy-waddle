import { HttpClient, HttpParams } from "@angular/common/http";
import { DestroyRef, Injectable, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { environment } from "@fuzzy-waddle/environments/environment";
import { AuthenticatedSocketService } from "@fuzzy-waddle/platform-chat/client/data-access/authenticated-socket.service";
import { GatewayPresenceEvent, type PresenceSnapshot, type PublicSocialProfile } from "@fuzzy-waddle/platform-identity";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { distinctUntilChanged, firstValueFrom, map, startWith, Subscription } from "rxjs";
import type { Socket } from "ngx-socket-io";
import type { FriendCommand, FriendsServiceInterface } from "./friends.service.interface";

/** Keeps one viewer-scoped snapshot across portal navigation, including in multiple tabs. */
@Injectable({ providedIn: "root" })
export class FriendsService implements FriendsServiceInterface {
  private readonly auth = inject(AuthService);
  private readonly http = inject(HttpClient);
  private readonly sockets = inject(AuthenticatedSocketService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly base = environment.api + "api/social";
  private readonly current = signal<PresenceSnapshot | null>(null);
  private readonly connected = signal(false);
  private readonly signedIn = signal(false);
  readonly active = this.signedIn.asReadonly();
  readonly snapshot = this.current.asReadonly();
  readonly available = this.connected.asReadonly();

  private socket?: Socket;
  private listeners = new Subscription();
  private revision = 0;
  private awaitingSnapshot = false;
  private refreshAfterSnapshot = false;
  private refreshTimeout?: ReturnType<typeof setTimeout>;
  private retryTimeout?: ReturnType<typeof setTimeout>;
  private generation = 0;

  constructor() {
    this.auth.sessionChanges
      .pipe(
        startWith(this.auth.session),
        map((session) => session?.user.id ?? null),
        distinctUntilChanged(),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe((userId) => void this.connect(userId));
    this.destroyRef.onDestroy(() => {
      ++this.generation;
      this.reset();
    });
  }

  find(username: string): Promise<PublicSocialProfile | null> {
    return firstValueFrom(
      this.http.get<PublicSocialProfile | null>(this.base + "/users", {
        params: new HttpParams().set("username", username.trim())
      })
    );
  }

  async change(command: FriendCommand): Promise<void> {
    const { method, path, body } = this.request(command);
    await firstValueFrom(this.http.request(method, this.base + path, { body }));
    this.refresh();
  }

  private request(command: FriendCommand): { method: "POST" | "DELETE"; path: string; body?: object } {
    switch (command.action) {
      case "request":
        return { method: "POST", path: "/friend-requests", body: { targetUserId: command.userId } };
      case "block":
        return { method: "POST", path: "/blocks", body: { targetUserId: command.userId } };
      case "unblock":
        return { method: "DELETE", path: "/blocks/" + command.userId };
      case "remove":
        return { method: "DELETE", path: "/friends/" + command.relationshipId };
      case "accept":
        return { method: "POST", path: "/friend-requests/" + command.relationshipId + "/accept" };
      default:
        return { method: "DELETE", path: "/friend-requests/" + command.relationshipId + "/" + command.action };
    }
  }

  private async connect(userId: string | null): Promise<void> {
    const generation = ++this.generation;
    this.reset();
    this.signedIn.set(!!userId);
    if (!userId) return;
    await this.attach(userId, generation);
  }

  /** Socket.IO handles reconnects after attachment. Keep retrying initial setup while signed in. */
  private async attach(userId: string, generation: number): Promise<void> {
    const socket = await this.sockets.getSocket().catch(() => undefined);
    if (generation !== this.generation || userId !== this.auth.userId) return;
    if (!socket) {
      this.scheduleRetry(() => void this.attach(userId, generation));
      return;
    }
    this.socket = socket;
    this.listeners.add(
      socket.fromEvent("connect").subscribe(() => {
        this.revision = 0;
        this.finishRequest();
        this.refresh();
      })
    );
    this.listeners.add(
      socket.fromEvent("disconnect").subscribe(() => {
        clearTimeout(this.retryTimeout);
        this.finishRequest();
        this.connected.set(false);
        this.current.set(null);
      })
    );
    for (const event of [GatewayPresenceEvent.PresenceChanged, GatewayPresenceEvent.SocialChanged]) {
      this.listeners.add(
        socket.fromEvent<{ revision: number }>(event).subscribe(({ revision }) => {
          this.revision = Math.max(this.revision, revision);
          this.refresh();
        })
      );
    }
    this.listeners.add(
      socket
        .fromEvent<PresenceSnapshot | null>(GatewayPresenceEvent.PresenceSnapshot)
        .subscribe((snapshot) => this.receive(snapshot))
    );
    this.refresh();
  }

  private receive(snapshot: PresenceSnapshot | null): void {
    const retry = this.refreshAfterSnapshot;
    this.finishRequest();
    if (!snapshot) {
      this.connected.set(false);
      this.current.set(null);
      this.scheduleRetry(() => this.refresh());
      return;
    }
    const stale = snapshot.revision < this.revision;
    if (!stale) {
      this.revision = snapshot.revision;
      this.current.set(snapshot);
      this.connected.set(true);
    }
    if (stale || retry) this.refresh();
  }

  private refresh(): void {
    if (!this.socket?.ioSocket.connected) return;
    if (this.awaitingSnapshot) {
      this.refreshAfterSnapshot = true;
      return;
    }
    clearTimeout(this.retryTimeout);
    this.awaitingSnapshot = true;
    this.refreshTimeout = setTimeout(() => {
      this.finishRequest();
      this.connected.set(false);
      this.current.set(null);
      this.scheduleRetry(() => this.refresh());
    }, 5000);
    this.socket.emit(GatewayPresenceEvent.RequestSnapshot);
  }

  private finishRequest(): void {
    clearTimeout(this.refreshTimeout);
    this.awaitingSnapshot = false;
    this.refreshAfterSnapshot = false;
  }

  private reset(): void {
    clearTimeout(this.retryTimeout);
    this.finishRequest();
    this.listeners.unsubscribe();
    this.listeners = new Subscription();
    this.socket = undefined;
    this.connected.set(false);
    this.current.set(null);
    this.revision = 0;
  }

  private scheduleRetry(retry: () => void): void {
    clearTimeout(this.retryTimeout);
    this.retryTimeout = setTimeout(retry, 5000);
  }
}
