import { ChangeDetectionStrategy, Component, computed, DestroyRef, inject, input, signal } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import {
  PROBABLE_WAFFLE_TICK_INTERVAL_MS,
  type ProbableWaffleGameInstanceData,
  type ReplaySpeed,
  skirmishReplayStartTick
} from "@fuzzy-waddle/probable-waffle-protocol";
import { ProbableWaffleCommunicatorService } from "../../communicators/probable-waffle-communicator.service";

/** Bridges viewer-only controls to the replay clock and shows the selected time during scrubbing. */
@Component({
  selector: "probable-waffle-replay-controls",
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: "./replay-controls.component.html",
  styleUrl: "./replay-controls.component.scss"
})
export class ReplayControlsComponent {
  readonly archive = input.required<ProbableWaffleGameInstanceData>();
  readonly gameplayVisible = input(true);
  private readonly events = inject(ProbableWaffleCommunicatorService).allScenes;
  protected readonly speeds = [0.5, 1, 2] as const;
  protected readonly speed = signal<ReplaySpeed>(1);
  protected readonly paused = signal(false);
  protected readonly ready = signal(false);
  protected readonly finished = signal(false);
  protected readonly error = signal<string | undefined>(undefined);
  protected readonly diverged = signal(false);
  protected readonly seeking = signal(false);
  protected readonly perspective = signal("all");
  private readonly tick = signal<number | undefined>(undefined);
  private readonly previewTick = signal<number | undefined>(undefined);
  private readonly seekTarget = signal<number | undefined>(undefined);

  protected readonly startTick = computed(() => skirmishReplayStartTick(this.archive()));
  protected readonly endTick = computed(
    () => this.archive().gameInstanceMetadataData?.startOptions.replayData?.endTick ?? this.startTick()
  );
  protected readonly activeTick = computed(() => this.previewTick() ?? this.tick() ?? this.startTick());
  protected readonly timeLabel = computed(() => this.formatTime(this.activeTick()));
  protected readonly durationLabel = computed(() => this.formatTime(this.endTick()));
  protected readonly seekStatus = computed(() => {
    const target = this.seekTarget();
    if (target === undefined || !this.seeking()) return undefined;
    const time = this.formatTime(target);
    return this.ready() && this.gameplayVisible() ? `Fast-forwarding to ${time}…` : `Buffering replay for ${time}…`;
  });
  protected readonly canSeek = computed(() => this.ready() && !this.seeking() && !this.error());
  protected readonly canPlay = computed(() => this.canSeek() && !this.finished());
  protected readonly players = computed(() =>
    (this.archive().players ?? []).flatMap(({ playerControllerData }) => {
      const definition = playerControllerData?.playerDefinition;
      if (!definition?.player.joined) return [];
      const { playerName, playerNumber } = definition.player;
      return [{ playerName, playerNumber, team: definition.team }];
    })
  );

  constructor() {
    this.events.pipe(takeUntilDestroyed(inject(DestroyRef))).subscribe((event) => {
      switch (event.name) {
        case "replay.ready":
          this.ready.set(true);
          break;
        case "replay.position":
          this.tick.set(event.data.tick);
          this.seeking.set(event.data.seeking);
          if (!event.data.seeking) this.seekTarget.set(undefined);
          this.paused.set(event.data.paused);
          break;
        case "replay.rewind":
          this.ready.set(false);
          this.finished.set(false);
          this.seeking.set(true);
          this.seekTarget.set(event.data.targetTick);
          break;
        case "replay.diverged":
          this.diverged.set(true);
          break;
        case "replay.finished":
          this.finished.set(true);
          this.seeking.set(false);
          this.seekTarget.set(undefined);
          this.error.set(event.data.error);
          break;
      }
    });
  }

  protected togglePause(): void {
    this.paused.update((paused) => !paused);
    this.events.emit({ name: "replay.pause", data: { paused: this.paused() } });
  }

  protected setSpeed(speed: ReplaySpeed): void {
    this.speed.set(speed);
    this.events.emit({ name: "replay.speed", data: { speed } });
  }

  protected preview(tick: number | undefined): void {
    this.previewTick.set(tick);
  }

  protected seek(tick: number): void {
    this.preview(undefined);
    this.seekTarget.set(tick);
    this.seeking.set(true);
    this.events.emit({ name: "replay.seek", data: { tick } });
  }

  protected setPerspective(value: string): void {
    this.perspective.set(value);
    this.events.emit({ name: "replay.vision", data: { playerNumber: value === "all" ? undefined : Number(value) } });
  }

  protected exit(): void {
    this.events.emit({ name: "quit" });
  }

  private formatTime(tick: number): string {
    const seconds = Math.floor(((tick - this.startTick()) * PROBABLE_WAFFLE_TICK_INTERVAL_MS) / 1000);
    const minutes = Math.floor(seconds / 60);
    return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
  }
}
