import Phaser from "phaser";
import { Subscription } from "rxjs";
import type { ProbableWaffleScene } from "../core/probable-waffle.scene";
import { isSnapshotApplyInProgress } from "../data/scene-data";
import type { ActorIndexSystem } from "../world/services/ActorIndexSystem";
import type { SimulationTickService } from "../world/services/simulation-tick.service";
import { readObserverPlayerOverviews } from "./observer-player-overview";

const REFRESH_INTERVAL_MS = 250;

/** Emits read-only, local observer HUD updates at display cadence, independent of replay speed. */
export class ObserverOverviewPublisher {
  private readonly subscriptions = new Subscription();
  private nextRefreshAt = 0;
  private fingerprint?: string;
  private replaySeeking = false;

  constructor(
    private readonly scene: ProbableWaffleScene,
    private readonly actorIndex: ActorIndexSystem,
    clock: SimulationTickService
  ) {
    this.subscriptions.add(clock.completedTick$.subscribe(() => this.publish()));
    this.subscriptions.add(
      scene.communicator.allScenes.subscribe((event) => {
        if (event.name !== "replay.position") return;
        const settled = !event.data.seeking && (this.replaySeeking || event.data.paused);
        this.replaySeeking = event.data.seeking;
        // A seek can finish at a paused tick with no subsequent simulation updates.
        if (settled) this.publish(true);
      })
    );
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.publish();
  }

  private publish(force = false): void {
    if (!this.scene.isSpectator || isSnapshotApplyInProgress(this.scene)) return;
    const now = performance.now();
    if (!force && now < this.nextRefreshAt) return;
    this.nextRefreshAt = now + REFRESH_INTERVAL_MS;

    const data = readObserverPlayerOverviews(this.scene, this.actorIndex);
    const fingerprint = JSON.stringify(data);
    if (fingerprint === this.fingerprint) return;
    this.fingerprint = fingerprint;
    this.scene.communicator.allScenes.emit({ name: "observer.overview", data });
  }

  private destroy(): void {
    this.subscriptions.unsubscribe();
  }
}
