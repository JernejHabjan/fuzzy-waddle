import Phaser from "phaser";
import { Subscription } from "rxjs";
import { getActorComponent } from "../../../../../data/actor-component";
import { ActorDataChangedEvent } from "../../../../../data/actor-data";
import { isSnapshotApplyInProgress } from "../../../../../data/scene-data";
import { TendableComponent } from "../../../../../entity/components/tendable/tendable-component";
import { ActorIndexSystem } from "../../../../../world/services/ActorIndexSystem";
import { getSceneService } from "../../../../../world/services/scene-component-helpers";
import type { ProbableWaffleScene } from "../../../../../core/probable-waffle.scene";
import { captureAiRuntimeCreatedActor } from "../../harness/capture/capture-ai-runtime-created-actor";
import type { AiRuntimeFieldGrowth } from "./ai-runtime-field-growth";

/** Passive, first-growth witness for newly placed fields; it owns and disposes every listener. */
export class AiRuntimeFieldGrowthCapture {
  private readonly tracked = new Set<Phaser.GameObjects.GameObject>();
  private readonly watched = new Map<Phaser.GameObjects.GameObject, Subscription>();
  private readonly hooks = new Map<Phaser.GameObjects.GameObject, () => void>();
  private disposed = false;

  constructor(
    private readonly scene: ProbableWaffleScene,
    private readonly record: (owner: number, growth: AiRuntimeFieldGrowth) => void,
    private readonly lose: (reason: string) => void
  ) {}

  track(actor: Phaser.GameObjects.GameObject): void {
    if (this.disposed || actor.scene !== this.scene || this.tracked.has(actor)) return;
    if (this.tracked.size >= 128) { this.lose("field_growth_watch_budget_exceeded"); return; }
    this.tracked.add(actor);
    const changed = () => this.watch(actor);
    const destroyed = () => this.unwatch(actor);
    actor.on(ActorDataChangedEvent, changed);
    actor.once(Phaser.GameObjects.Events.DESTROY, destroyed);
    this.hooks.set(actor, () => {
      actor.off(ActorDataChangedEvent, changed);
      actor.off(Phaser.GameObjects.Events.DESTROY, destroyed);
    });
    this.watch(actor);
  }

  /** A construction upgrade adds TendableComponent after the site placement callback. */
  watch(actor: Phaser.GameObjects.GameObject): void {
    if (this.disposed || !this.tracked.has(actor) || actor.scene !== this.scene || this.watched.has(actor)) return;
    const tendable = getActorComponent(actor, TendableComponent);
    if (!tendable) return;
    let previous = tendable.growthPercent;
    const subscription = new Subscription();
    this.watched.set(actor, subscription);
    const stop = () => this.unwatch(actor);
    subscription.add(tendable.growthProgressChanged.subscribe((growthPercent) => {
      if (!(growthPercent > previous)) { previous = growthPercent; return; }
      try {
        const index = getSceneService(this.scene, ActorIndexSystem);
        const field = captureAiRuntimeCreatedActor(actor, index);
        if (!field.finished) { previous = growthPercent; return; }
        const tenders = tendable.getData().tenderIds.flatMap((id) => {
          const tender = index?.getActorById(id);
          return tender && tendable.isTenderAssigned(tender) ? [captureAiRuntimeCreatedActor(tender, index)] : [];
        });
        if (field.playerNumber === null) this.lose("field_growth_owner_missing");
        else this.record(field.playerNumber, {
          field, tenders, before: previous, after: growthPercent,
          sceneActive: this.scene.sys.isActive(), snapshotRestoreInProgress: isSnapshotApplyInProgress(this.scene)
        });
      } catch {
        this.lose("field_growth_capture_failed");
      }
      stop();
    }));
  }

  unwatch(actor: Phaser.GameObjects.GameObject): void {
    this.watched.get(actor)?.unsubscribe();
    this.watched.delete(actor);
    this.hooks.get(actor)?.();
    this.hooks.delete(actor);
    this.tracked.delete(actor);
  }

  dispose(): void {
    this.disposed = true;
    for (const actor of [...this.tracked]) this.unwatch(actor);
  }
}
