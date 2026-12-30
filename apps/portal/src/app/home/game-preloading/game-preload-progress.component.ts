import { DOCUMENT } from "@angular/common";
import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { NavigationEnd, Router } from "@angular/router";
import { filter } from "rxjs";
import { warmGameAssets } from "./warm-game-assets";

@Component({
  selector: "fuzzy-waddle-game-preload-progress",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (progress() !== undefined) {
      <div class="game-preload">
        <label for="game-preload-progress">Preparing games in the background</label>
        <progress id="game-preload-progress" [value]="progress()" max="100"></progress>
        <span>{{ progress() }}%</span>
      </div>
    }
  `,
  styles: `
    .game-preload {
      position: fixed;
      z-index: 4;
      inset-inline-start: max(0.75rem, env(safe-area-inset-left));
      inset-block-end: max(0.75rem, env(safe-area-inset-bottom));
      display: flex;
      align-items: center;
      flex-wrap: wrap;
      gap: 0.4rem;
      max-inline-size: calc(100% - 1.5rem);
      padding: 0.4rem 0.65rem;
      border: 1px solid #d5d9de;
      border-radius: 0.5rem;
      background: #fff;
      color: #24292f;
      box-shadow: 0 2px 6px #0002;
      font-size: 0.8rem;
    }
    progress {
      inline-size: 4rem;
    }
  `
})
export class GamePreloadProgressComponent {
  protected readonly progress = signal<number | undefined>(undefined);
  private readonly document = inject(DOCUMENT);
  private readonly router = inject(Router);
  private readonly destroyRef = inject(DestroyRef);
  private active?: AbortController;
  private complete = false;

  constructor() {
    const window = this.document.defaultView;
    const navigator = window?.navigator;
    const worker = navigator?.serviceWorker;
    if (!window || !navigator || !worker || !window.caches) return;
    const connection = (navigator as Navigator & { connection?: EventTarget & { saveData?: boolean } }).connection;
    const listeners = new AbortController();
    const sync = () => {
      const onHome = this.router.isActive("/", {
        paths: "exact",
        queryParams: "ignored",
        fragment: "ignored",
        matrixParams: "ignored"
      });
      if (!onHome || this.document.hidden || !navigator.onLine || connection?.saveData || !worker.controller) {
        this.active?.abort();
        this.active = undefined;
        this.progress.set(undefined);
      } else if (!this.active && !this.complete) {
        void this.preload();
      }
    };
    const options = { signal: listeners.signal };
    worker.addEventListener("controllerchange", sync, options);
    this.document.addEventListener("visibilitychange", sync, options);
    window.addEventListener("online", sync, options);
    window.addEventListener("offline", sync, options);
    connection?.addEventListener("change", sync, options);
    this.router.events
      .pipe(
        filter((event) => event instanceof NavigationEnd),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe(sync);
    this.destroyRef.onDestroy(() => {
      listeners.abort();
      this.active?.abort();
    });
    sync();
  }

  private async preload(): Promise<void> {
    const run = new AbortController();
    this.active = run;
    const timeout = setTimeout(() => run.abort(), 90_000);
    try {
      await warmGameAssets(this.document.baseURI, run.signal, (percentage) => {
        if (!run.signal.aborted) this.progress.set(percentage);
      });
      if (this.active === run && !run.signal.aborted) this.complete = this.progress() === 100;
    } catch {
      // Warming is opportunistic. The games retain their usual loading flow.
    } finally {
      clearTimeout(timeout);
      if (this.active === run) {
        this.active = undefined;
        this.progress.set(undefined);
      }
    }
  }
}
