import { ApplicationRef, DestroyRef, Injectable, effect, inject } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { Socket } from "ngx-socket-io";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { environment } from "@fuzzy-waddle/environments/environment";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { CurrentUserProfileService } from "@fuzzy-waddle/platform-identity/client/profile-data/current-user-profile.service";
import { ModerationAccessService } from "@fuzzy-waddle/platform-identity/client/profile-data/moderation-access.service";
import type { IAuthenticatedSocketService } from "./authenticated-socket.service.interface";

/** The portal shares one authenticated connection across social, chat and game consumers. */
@Injectable({ providedIn: "root" })
export class AuthenticatedSocketService implements IAuthenticatedSocketService {
  private readonly auth = inject(AuthService);
  private readonly health = inject(ServerHealthService);
  private readonly appRef = inject(ApplicationRef);
  private readonly profile = inject(CurrentUserProfileService);
  private readonly moderation = inject(ModerationAccessService);
  private readonly destroyRef = inject(DestroyRef);
  private socket?: Socket;
  private owner: string | null = null;
  private connection?: Promise<Socket>;

  constructor() {
    this.auth.sessionChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((session) => {
      const userId = session?.user.id ?? null;
      if (userId !== this.owner) this.clear();
      if (this.socket && session) this.socket.auth = { token: session.access_token };
    });
    effect(() => {
      const access = this.moderation.access();
      if (!access || !this.socket) return;
      if (access.isBanned) this.socket.disconnect();
      else if (!this.socket.ioSocket.connected) void this.getSocket();
    });
    this.destroyRef.onDestroy(() => this.clear());
  }

  async getSocket(): Promise<Socket | undefined> {
    const owner = this.auth.userId;
    if (!owner || !this.auth.accessToken) return undefined;
    await this.health.checkHealth();
    const profile = await this.profile.getCurrentUserProfile();
    if (
      owner !== this.auth.userId ||
      !this.health.serverAvailable ||
      (this.moderation.access()?.isBanned ?? profile?.isBanned)
    )
      return undefined;

    if (this.owner !== owner) {
      this.clear();
      this.owner = owner;
    }
    const socket = (this.socket ??= new Socket(
      {
        ...environment.socketIoConfig,
        options: { ...environment.socketIoConfig.options, autoConnect: false }
      },
      this.appRef
    ));
    if (socket.ioSocket.connected) return socket;
    socket.auth = { token: this.auth.accessToken };
    const pending = (this.connection ??= this.connect(socket));
    try {
      await pending;
      return this.socket === socket && this.owner === this.auth.userId ? socket : undefined;
    } catch {
      return undefined;
    } finally {
      if (this.connection === pending) this.connection = undefined;
    }
  }

  private connect(socket: Socket): Promise<Socket> {
    return new Promise((resolve, reject) => {
      const raw = socket.ioSocket;
      const removeListeners = () => {
        clearTimeout(timeout);
        raw.off("connect", onConnect);
        raw.off("connect_error", onError);
      };
      const onConnect = () => {
        removeListeners();
        resolve(socket);
      };
      const onError = () => {
        removeListeners();
        reject(new Error("Authenticated socket unavailable"));
      };
      const timeout = setTimeout(onError, 5000);
      raw.once("connect", onConnect);
      raw.once("connect_error", onError);
      socket.connect();
    });
  }

  private clear(): void {
    this.socket?.disconnect();
    this.socket = undefined;
    this.connection = undefined;
    this.owner = null;
  }
}
