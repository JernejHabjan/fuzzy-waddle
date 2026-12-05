import Phaser from "phaser";
import { Subject, type Subscription } from "rxjs";
import { getActorComponent } from "../../../data/actor-component";
import { ResourceSourceComponent } from "../resource/resource-source-component";
import { onObjectReady } from "../../../data/game-object-helper";
import type { TendableDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/tendable/tendable-definition";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import type { TendableComponentData } from "@fuzzy-waddle/probable-waffle-protocol";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { resolveAiRuntimeCropGrowthDurationMs } from "../../../player/ai-controller/test-support/browser/ai-runtime-timing-overrides";
type GameObject = Phaser.GameObjects.GameObject;

/**
 * Growth phases used to drive worker animations and crop visuals.
 * 0 = bare soil / seeding (no crops visible)
 * 1 = sprout       (33%)
 * 2 = mid growth   (55%)
 * 3 = almost ripe  (77%)
 * 4 = harvest-ready (100%)
 */
export type TendablePhase = 0 | 1 | 2 | 3 | 4;

/**
 * Generic "assign tenders → thing grows / develops" component.
 * Used by the Field building to manage crop growth cycles.
 */
export class TendableComponent {
  growthPercent = 0;

  readonly growthProgressChanged = new Subject<number>();
  readonly phaseChanged = new Subject<TendablePhase>();
  readonly harvestReady = new Subject<void>();
  readonly onReset = new Subject<void>();

  private _currentPhase: TendablePhase = 0;
  get phase(): TendablePhase {
    return this._currentPhase;
  }
  private tenders = new Set<GameObject>();
  private resourceSourceComponent?: ResourceSourceComponent;
  private simulationTickSub?: Subscription;
  private pendingTenderIds: string[] = [];

  constructor(
    private readonly gameObject: GameObject,
    readonly definition: TendableDefinition
  ) {
    this.simulationTickSub = getSceneService(gameObject.scene, SimulationTickService)?.tick$.subscribe(() =>
      this.update()
    );
    gameObject.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    onObjectReady(gameObject, this.onObjectReady, this);
  }

  private onObjectReady() {
    this.resourceSourceComponent = getActorComponent(this.gameObject, ResourceSourceComponent);
    this.resolvePendingTenders();
    // Lock resources at start — TendableComponent unlocks them when fully grown
    if (this.growthPercent < 100) this.resourceSourceComponent?.lockResources();
    // Subscribe to depletion to restart the growth cycle
    this.resourceSourceComponent?.onDepleted.subscribe(() => {
      if (this.resourceSourceComponent?.resourceSourceDefinition.respawnOnDepletion) {
        this.reset();
      }
    });
  }

  private update(): void {
    this.resolvePendingTenders();
    if (this.growthPercent >= 100) return;
    if (!this.definition.autoStart && this.tenders.size === 0) return;

    const boostMultiplier = this.tenders.size > 0 ? this.definition.tenderBoostMultiplier : 1;
    const growthDurationMs = resolveAiRuntimeCropGrowthDurationMs(
      this.gameObject.scene?.game,
      this.definition.growthDurationMs
    );
    const growthPerMs = 100 / growthDurationMs;
    const deltaScaled = SimulationTickService.TICK_INTERVAL_MS;
    this.growthPercent = Math.min(100, this.growthPercent + growthPerMs * deltaScaled * boostMultiplier);

    this.growthProgressChanged.next(this.growthPercent);

    const newPhase = this.calculatePhase();
    if (newPhase !== this._currentPhase) {
      this._currentPhase = newPhase;
      this.phaseChanged.next(newPhase);
    }

    if (this.growthPercent >= 100) {
      this.resourceSourceComponent?.refillResources();
      this.harvestReady.next();
    }
  }

  private calculatePhase(): TendablePhase {
    if (this.growthPercent >= 100) return 4;
    if (this.growthPercent >= 77) return 3;
    if (this.growthPercent >= 55) return 2;
    if (this.growthPercent >= 33) return 1;
    return 0;
  }

  reset(): void {
    this.growthPercent = 0;
    this._currentPhase = 0;
    this.resourceSourceComponent?.lockResources();
    this.growthProgressChanged.next(0);
    this.phaseChanged.next(0);
    this.onReset.next();
  }

  assignTender(go: GameObject): boolean {
    if (!this.canAssignTender()) return false;
    this.tenders.add(go);
    return true;
  }

  unassignTender(go: GameObject): void {
    this.tenders.delete(go);
  }

  canAssignTender(): boolean {
    return this.tenders.size < this.definition.maxTenders;
  }

  isTenderAssigned(go: GameObject): boolean {
    return this.tenders.has(go);
  }

  isReadyForHarvest(): boolean {
    return this.growthPercent >= 100;
  }

  /** Restores growth and stable tender identities without serializing live actors. */
  setData(data: Partial<TendableComponentData>): void {
    if (data.growthPercent !== undefined && Number.isFinite(data.growthPercent)) {
      this.growthPercent = Math.max(0, Math.min(100, data.growthPercent));
      this._currentPhase = this.calculatePhase();
    }
    if (data.tenderIds) {
      this.pendingTenderIds = [...new Set(data.tenderIds)]
        .filter((id): id is string => typeof id === "string" && id.length > 0)
        .sort()
        .slice(0, Math.max(0, this.definition.maxTenders));
    }
    this.resolvePendingTenders();
    if (this.resourceSourceComponent && this.growthPercent < 100) this.resourceSourceComponent.lockResources();
  }

  getData(): TendableComponentData {
    const tenderIds = [
      ...this.pendingTenderIds,
      ...[...this.tenders]
        .map((tender) => getActorComponent(tender, IdComponent)?.id)
        .filter((id): id is string => id !== undefined)
    ];
    return { growthPercent: this.growthPercent, tenderIds: [...new Set(tenderIds)].sort() };
  }

  private resolvePendingTenders(): void {
    if (this.pendingTenderIds.length === 0) return;
    const actorIndex = getSceneService(this.gameObject.scene, ActorIndexSystem);
    if (!actorIndex) return;
    const unresolved: string[] = [];
    for (const tenderId of this.pendingTenderIds) {
      const tender = actorIndex.getActorById(tenderId);
      if (!tender || !this.assignTender(tender)) unresolved.push(tenderId);
    }
    this.pendingTenderIds = unresolved;
  }

  private destroy(): void {
    this.simulationTickSub?.unsubscribe();
    this.growthProgressChanged.complete();
    this.phaseChanged.complete();
    this.harvestReady.complete();
    this.onReset.complete();
  }
}
