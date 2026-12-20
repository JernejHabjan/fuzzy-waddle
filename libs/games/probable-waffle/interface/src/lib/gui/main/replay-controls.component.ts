import { ChangeDetectionStrategy, Component, DestroyRef, inject, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { ProbableWaffleCommunicatorService } from "../../communicators/probable-waffle-communicator.service";

/** Bridges viewer-only controls to the replay clock and shows terminal status. */
@Component({
  selector: "probable-waffle-replay-controls",
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div class="d-flex flex-wrap gap-2 align-items-center px-3 py-2" role="group" aria-label="Replay controls">
      <button class="btn btn-primary" type="button" [disabled]="!ready() || finished()" (click)="togglePause()">
        {{ paused() ? "Resume" : "Pause" }}
      </button>
      @for (option of speeds; track option) {
        <button
          class="btn btn-secondary"
          type="button"
          [disabled]="!ready() || finished()"
          [attr.aria-pressed]="speed() === option"
          (click)="setSpeed(option)"
        >
          {{ option }}×
        </button>
      }
      <button class="btn btn-secondary" type="button" (click)="exit()">Exit replay</button>
      @if (status(); as message) {
        <span role="status">{{ message }}</span>
      } @else if (!ready()) {
        <span role="status">Loading replay…</span>
      }
    </div>
  `
})
export class ReplayControlsComponent {
  private readonly events = inject(ProbableWaffleCommunicatorService).allScenes;
  protected readonly speeds = [0.5, 1, 2] as const;
  protected readonly speed = signal<0.5 | 1 | 2>(1);
  protected readonly paused = signal(false);
  protected readonly ready = signal(false);
  protected readonly finished = signal(false);
  protected readonly status = signal<string | undefined>(undefined);

  constructor() {
    this.events.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe((event) => {
      if (event.name === "replay.ready") this.ready.set(true);
      if (event.name !== "replay.finished") return;
      this.finished.set(true);
      this.status.set(event.data.error ?? "Replay finished");
    });
  }

  protected togglePause(): void {
    this.paused.update((paused) => !paused);
    this.events.emit({ name: "replay.pause", data: { paused: this.paused() } });
  }

  protected setSpeed(speed: 0.5 | 1 | 2): void {
    this.speed.set(speed);
    this.events.emit({ name: "replay.speed", data: { speed } });
  }

  protected exit(): void {
    this.events.emit({ name: "quit" });
  }
}
