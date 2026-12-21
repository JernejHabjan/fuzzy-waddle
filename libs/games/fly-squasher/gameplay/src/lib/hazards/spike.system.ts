import { Subject, type Subscription } from "rxjs";
import { BaseScene } from "@fuzzy-waddle/platform-game-host/phaser/scene/base.scene";
import { FlySquasherLevelEnum } from "@fuzzy-waddle/fly-squasher-protocol";
import { SpikePrefab } from "./spike-prefab";
import { SpikeScheduler } from "./spike-scheduler";

export class SpikeSystem {
  readonly onSpikeHit = new Subject<void>();

  private readonly scheduler: SpikeScheduler;
  private readonly prefabs = new Map<number, SpikePrefab>();
  private readonly hitSubscriptions = new Map<number, Subscription>();
  private readonly resizeSubscription: Subscription;

  constructor(
    private readonly scene: BaseScene,
    level: FlySquasherLevelEnum
  ) {
    this.scheduler = new SpikeScheduler({ level });
    this.resizeSubscription = this.scene.onResize.subscribe(this.handleResize);
    this.scene.subscribe(this.resizeSubscription);
  }

  update(deltaMs: number, speedScale: number, flies: readonly { x: number; y: number; priority: number }[]): void {
    const { width, height } = this.scene.cameras.main;
    const result = this.scheduler.step(deltaMs, {
      width,
      height,
      speedScale,
      flies
    });

    for (const removedId of result.removedIds) {
      this.destroyPrefab(removedId);
    }

    for (const spawned of result.spawned) {
      const prefab = new SpikePrefab(this.scene, spawned.id, spawned);
      this.scene.add.existing(prefab);
      const sub = prefab.onHit.subscribe(() => {
        this.onSpikeHit.next();
      });
      this.prefabs.set(spawned.id, prefab);
      this.hitSubscriptions.set(spawned.id, sub);
    }

    for (const state of result.spikes) {
      this.prefabs.get(state.id)?.syncState(state);
    }
  }

  reset(level?: FlySquasherLevelEnum): void {
    this.clearPrefabs();
    this.scheduler.reset(level);
  }

  destroy(): void {
    this.clearPrefabs();
    this.resizeSubscription.unsubscribe();
    this.onSpikeHit.complete();
  }

  private handleResize = () => {
    const { width, height } = this.scene.cameras.main;
    this.scheduler.clampToBounds(width, height);
    for (const state of this.scheduler.activeSpikes) {
      this.prefabs.get(state.id)?.syncState(state);
    }
  };

  private clearPrefabs(): void {
    for (const id of [...this.prefabs.keys()]) {
      this.destroyPrefab(id);
    }
  }

  private destroyPrefab(id: number): void {
    this.hitSubscriptions.get(id)?.unsubscribe();
    this.hitSubscriptions.delete(id);
    this.prefabs.get(id)?.destroy();
    this.prefabs.delete(id);
  }
}
