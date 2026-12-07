import { computed, DestroyRef, inject, Injectable, signal } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { environment } from "../../environments/environment";
import { firstValueFrom, timeout } from "rxjs";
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
 * Tracks backend `/api/health` availability and guards repeated re-checks behind {@link ExponentialBackoff}
 * so offline sessions can recover once the server returns without spamming health probes.
 */
export class ServerHealthService implements ServerHealthServiceInterface {
  private readonly destroyRef = inject(DestroyRef);
  private readonly httpClient = inject(HttpClient);
  private readonly retryBackoff = new ExponentialBackoff();

  // Create a signal to track server state
  private serverStateSignal = signal<ServerState>(ServerState.checking);

  // Create computed signals for the different states
  private serverAvailableSignal = computed(() => this.serverStateSignal() === ServerState.available);
  private serverUnavailableSignal = computed(() => this.serverStateSignal() === ServerState.down);
  private serverCheckingSignal = computed(() => this.serverStateSignal() === ServerState.checking);

  private checkHealthPromise: Promise<void> | null = null;

  constructor() {
    if (typeof window !== "undefined") {
      window.addEventListener("online", this.recheckOnOnline);
      this.destroyRef.onDestroy(() => window.removeEventListener("online", this.recheckOnOnline));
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

  private readonly recheckOnOnline = (): void => {
    this.retryBackoff.reset();
    if (this.serverStateSignal() === ServerState.down) {
      void this._checkHealth();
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
      this.serverStateSignal.set(ServerState.available);
    } catch (e) {
      this.retryBackoff.recordFailure();
      console.warn("Server is down", e);
      this.serverStateSignal.set(ServerState.down);
    }
  }
}
