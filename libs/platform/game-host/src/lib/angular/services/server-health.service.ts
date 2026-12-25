import { computed, DestroyRef, inject, Injectable, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { HttpClient } from "@angular/common/http";
import { NavigationEnd, Router } from "@angular/router";
import { environment } from "../../environments/environment";
import { filter, firstValueFrom, timeout } from "rxjs";
import { ExponentialBackoff } from "../http/exponential-backoff";
import type { ServerHealthServiceInterface } from "./server-health.service.interface";

export enum ServerState {
  available = 0,
  down = 1,
  checking = 2
}

@Injectable({
  providedIn: "root"
})
/**
 * Tracks backend `/api/health` availability and re-evaluates on meaningful lifecycle signals
 * (tab focus/visibility, route navigation, network online/offline, and failed API signals)
 * behind a cooldown and {@link ExponentialBackoff} so offline sessions recover without polling.
 */
export class ServerHealthService implements ServerHealthServiceInterface {
  static readonly RECHECK_COOLDOWN_MS = 45_000;

  private readonly destroyRef = inject(DestroyRef);
  private readonly httpClient = inject(HttpClient);
  private readonly router = inject(Router, { optional: true });
  private readonly retryBackoff = new ExponentialBackoff();

  // Create a signal to track server state
  private serverStateSignal = signal<ServerState>(ServerState.checking);

  // Create computed signals for the different states
  private serverAvailableSignal = computed(() => this.serverStateSignal() === ServerState.available);
  private serverUnavailableSignal = computed(() => this.serverStateSignal() === ServerState.down);
  private serverCheckingSignal = computed(() => this.serverStateSignal() === ServerState.checking);

  private checkHealthPromise: Promise<void> | null = null;
  private lastCheckedAt = 0;

  constructor() {
    if (typeof window !== "undefined") {
      window.addEventListener("online", this.recheckOnOnline);
      window.addEventListener("offline", this.markDownOnOffline);
      window.addEventListener("focus", this.recheckOnFocus);
      this.destroyRef.onDestroy(() => {
        window.removeEventListener("online", this.recheckOnOnline);
        window.removeEventListener("offline", this.markDownOnOffline);
        window.removeEventListener("focus", this.recheckOnFocus);
      });
    }
    if (typeof document !== "undefined") {
      document.addEventListener("visibilitychange", this.recheckOnVisibility);
      this.destroyRef.onDestroy(() => {
        document.removeEventListener("visibilitychange", this.recheckOnVisibility);
      });
    }
    if (this.router) {
      this.router.events
        .pipe(
          filter((event): event is NavigationEnd => event instanceof NavigationEnd),
          takeUntilDestroyed(this.destroyRef)
        )
        .subscribe(() => {
          void this.recheckIfStale();
        });
    }
    // noinspection JSIgnoredPromiseFromCall
    this._checkHealth();
  }

  // Keep getters for interface compatibility
  get serverAvailable(): boolean {
    return this.serverAvailableSignal();
  }

  get serverUnavailable(): boolean {
    return this.serverUnavailableSignal();
  }

  get serverChecking(): boolean {
    return this.serverCheckingSignal();
  }

  /**
   * Awaits any in-flight health check, or triggers a backed-off re-probe if the server was previously down
   * and the backoff cooldown has elapsed.
   */
  async checkHealth(): Promise<void | null> {
    if (this.checkHealthPromise) {
      await this.checkHealthPromise;
      return;
    }
    if (this.serverStateSignal() === ServerState.down && this.retryBackoff.canAttempt()) {
      await this._checkHealth();
    }
  }

  /** Signals that an API request reached the backend successfully while we thought it was down. */
  notifyServerReachable(): void {
    this.retryBackoff.reset();
    this.lastCheckedAt = Date.now();
    if (this.serverStateSignal() !== ServerState.available) {
      this.serverStateSignal.set(ServerState.available);
    }
  }

  /** Signals that a backend API request failed due to network/gateway unavailability. */
  notifyServerError(): void {
    if (this.serverStateSignal() === ServerState.available) {
      this.retryBackoff.recordFailure();
      this.lastCheckedAt = Date.now();
      this.serverStateSignal.set(ServerState.down);
    }
  }

  private async recheckIfStale(): Promise<void> {
    if (this.checkHealthPromise) return;
    if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
    if (typeof navigator !== "undefined" && navigator.onLine === false) {
      this.serverStateSignal.set(ServerState.down);
      return;
    }

    const state = this.serverStateSignal();
    if (state === ServerState.down) {
      if (!this.retryBackoff.canAttempt()) return;
    } else if (Date.now() - this.lastCheckedAt < ServerHealthService.RECHECK_COOLDOWN_MS) {
      return;
    }
    await this._checkHealth();
  }

  private readonly recheckOnOnline = (): void => {
    this.retryBackoff.reset();
    if (this.serverStateSignal() !== ServerState.checking) {
      void this._checkHealth();
    }
  };

  private readonly markDownOnOffline = (): void => {
    this.lastCheckedAt = Date.now();
    this.serverStateSignal.set(ServerState.down);
  };

  private readonly recheckOnFocus = (): void => {
    void this.recheckIfStale();
  };

  private readonly recheckOnVisibility = (): void => {
    if (typeof document !== "undefined" && document.visibilityState === "visible") {
      void this.recheckIfStale();
    }
  };

  private async _checkHealth() {
    if (!this.checkHealthPromise) {
      const url = environment.api + "api/health";
      this.checkHealthPromise = this.runCheck(url);
      try {
        await this.checkHealthPromise;
      } finally {
        this.checkHealthPromise = null;
      }
    }
    return this.checkHealthPromise;
  }

  private async runCheck(url: string) {
    try {
      await firstValueFrom(this.httpClient.get(url, { responseType: "text" }).pipe(timeout(5000)));
      this.retryBackoff.reset();
      this.lastCheckedAt = Date.now();
      this.serverStateSignal.set(ServerState.available);
    } catch (e) {
      this.retryBackoff.recordFailure();
      this.lastCheckedAt = Date.now();
      console.warn("Server is down", e);
      this.serverStateSignal.set(ServerState.down);
    }
  }
}
