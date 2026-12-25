import Phaser from "phaser";
import { GatherData } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/resource/gather-data";
import { ResourceSourceComponent } from "./resource-source-component";
import { Subject, type Subscription } from "rxjs";
import { ContainerComponent } from "../building/container-component";
import { type GathererComponentData, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { getActorComponent } from "../../../data/actor-component";
import { HealthComponent } from "../combat/components/health-component";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { AudioService } from "../../../world/services/audio.service";
import {
  SharedActorActionsSfxChoppingSounds,
  SharedActorActionsSfxMiningSounds
} from "../../../sfx/shared-actor-actions-sfx";
import { AnimationActorComponent } from "../animation/animation-actor-component";
import { OrderType } from "../../../ai/order-type";
import { ActorTranslateComponent } from "../movement/actor-translate-component";
import { getGameObjectVisibility, onObjectReady } from "../../../data/game-object-helper";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";
import { SoundType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-type";
import { isCropResourceSource } from "../tendable/growth-stage.interface";
import type { SoundDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/actor-audio/sound-definition";
import type { GathererDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/resource/gatherer-definition";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { createDefaultGatherData } from "./create-default-gather-data";
import { GathererTargetSelection } from "./gatherer-target-selection";
import { GathererResourceExecution } from "./gatherer-resource-execution";
import { ResourceServiceObservation } from "./resource-service-observation";
import type { ResourceCargoChange } from "./resource-cargo-change";

export class GathererComponent {
  // when cooldown has expired
  // onCooldownReady: EventEmitter<Phaser.GameObjects.GameObject> = new EventEmitter<Phaser.GameObjects.GameObject>();
  private readonly gatheredResources: GatherData[] = createDefaultGatherData();
  // amount the gameObject is carrying
  carriedResourceAmount = 0;
  carriedResourceType: ResourceType | null = null;
  currentResourceSource: Phaser.GameObjects.GameObject | null = null;
  previousResourceSource: Phaser.GameObjects.GameObject | null = null;
  previousResourceType: ResourceType | null = null;
  remainingCooldown = 0;
  private cooldownTickSub?: Subscription;
  /** Shared execution clock; not serialized. */
  simulationTickService?: SimulationTickService;
  /** Same-tick cooldown fence shared with native execution. */
  cooldownStartedTick: number | null = null;
  private pendingCurrentResourceSourceId: string | null = null;
  private pendingPreviousResourceSourceId: string | null = null;

  onResourceGathered: Subject<[Phaser.GameObjects.GameObject, Phaser.GameObjects.GameObject, GatherData, number]> =
    new Subject<[Phaser.GameObjects.GameObject, Phaser.GameObjects.GameObject, GatherData, number]>();
  onResourcesReturned: Subject<[Phaser.GameObjects.GameObject, ResourceType, number]> = new Subject<
    [Phaser.GameObjects.GameObject, ResourceType, number]
  >();
  private audioService?: AudioService;
  private animationActorComponent?: AnimationActorComponent;
  /** Ready-time component used by native execution. */
  actorTranslateComponent?: ActorTranslateComponent;

  private readonly targets: GathererTargetSelection;
  private readonly execution: GathererResourceExecution;

  constructor(
    private readonly gameObject: Phaser.GameObjects.GameObject,
    private readonly gathererComponentDefinition: GathererDefinition
  ) {
    // Initialize after parameter properties; native ES class fields run before the constructor body.
    this.targets = new GathererTargetSelection(this.gameObject, this);
    this.execution = new GathererResourceExecution(
      this.gameObject,
      this,
      (source) => this.getGatherDataForResourceSource(source),
      {
        setCarriedResourceAmount: (amount, change) => this.setCarriedResourceAmount(amount, change),
        playGatherSound: () => this.playGatherSound(),
        playGatherAnimation: () => this.playGatherAnimation(),
        leaveCurrentResourceSource: () => this.leaveCurrentResourceSource()
      }
    );
    gameObject.once(Phaser.GameObjects.Events.DESTROY, this.destroy, this);
    gameObject.once(HealthComponent.KilledEvent, this.destroy, this);
    onObjectReady(this.gameObject, this.onObjectReady, this);
  }

  private onObjectReady() {
    this.audioService = getSceneService(this.gameObject.scene, AudioService);
    this.animationActorComponent = getActorComponent(this.gameObject, AnimationActorComponent);
    this.actorTranslateComponent = getActorComponent(this.gameObject, ActorTranslateComponent);
    this.simulationTickService = getSceneService(this.gameObject.scene, SimulationTickService);
    if (this.remainingCooldown > 0 && this.cooldownStartedTick === null) {
      this.cooldownStartedTick = this.simulationTickService?.currentTick ?? null;
    }
    this.cooldownTickSub = this.simulationTickService?.tick$.subscribe(() => {
      this.resolveRestoredSourceAssignments();
      this.onSimulationTick();
    });
  }

  private onSimulationTick(): void {
    if (this.remainingCooldown <= 0) {
      return;
    }
    const currentTick = this.simulationTickService?.currentTick;
    // Guard against subscription-order drift: if cooldown was started this same tick,
    // do not decrement it until the next simulation tick.
    if (currentTick !== undefined && this.cooldownStartedTick === currentTick) {
      return;
    }
    this.remainingCooldown -= SimulationTickService.TICK_INTERVAL_MS;
    this.remainingCooldown = Math.max(this.remainingCooldown, 0);
    if (this.remainingCooldown <= 0) {
      this.cooldownStartedTick = null;
    }
    // if (this.remainingCooldown <= 0) {
    //   this.onCooldownReady.emit(this.gameObject);
    // }
  }

  private destroy() {
    this.cooldownTickSub?.unsubscribe();
    // Unassign from resource source
    if (this.currentResourceSource) {
      const resourceSourceComponent = getActorComponent(this.currentResourceSource, ResourceSourceComponent);
      if (resourceSourceComponent) {
        resourceSourceComponent.unassignGatherer(this.gameObject);
      }
    }
  }

  canGatherFrom(gameObject: Phaser.GameObjects.GameObject): boolean {
    // get resourceSourceComponent from gameObject
    const resourceSourceComponent = getActorComponent(gameObject, ResourceSourceComponent);
    if (!resourceSourceComponent) {
      return false;
    }
    // if not full or not correct tool
    if (this.carriedResourceAmount >= resourceSourceComponent.getMaximumResources()) {
      return false;
    }
    // check if resource source can accept more gatherers
    // noinspection RedundantIfStatementJS
    if (!resourceSourceComponent.canAcceptGatherer()) return false;

    return true;
  }

  /**
   * this gets set by the behavior tree
   */
  startGatheringResources(resourceSource: Phaser.GameObjects.GameObject): boolean {
    if (this.currentResourceSource === resourceSource) return true;
    if (this.resourceTransferInFlight) return false;

    // Check again if we can gather from this resource source (including maxGatherers check)
    if (!this.canGatherFrom(resourceSource)) return false;

    const resourceSourceComponent = getActorComponent(resourceSource, ResourceSourceComponent);
    const gatherData = this.getGatherDataForResourceSource(resourceSource);
    if (!resourceSourceComponent || !gatherData) return false;
    if (this.hasIncompatibleCargo(resourceSourceComponent.getResourceType())) return false;

    // Unassign from previous resource source if switching
    if (this.currentResourceSource) {
      const previousResourceSourceComponent = getActorComponent(this.currentResourceSource, ResourceSourceComponent);
      if (previousResourceSourceComponent) {
        previousResourceSourceComponent.unassignGatherer(this.gameObject);
      }
    }

    this.currentResourceSource = resourceSource;

    // Assign this gatherer to the new resource source
    resourceSourceComponent.assignGatherer(this.gameObject);

    // Switching between sources must preserve the pack; a different resource requires delivery first.
    this.carriedResourceType = resourceSourceComponent.getResourceType();

    if (resourceSourceComponent.mustGathererEnter()) {
      // enter resource source
      const containerComponent = getActorComponent(resourceSource, ContainerComponent);
      if (containerComponent) {
        containerComponent.loadGameObject(this.gameObject);
      }
    } else {
      this.actorTranslateComponent?.turnTowardsGameObject(resourceSource);
      this.playGatherAnimation();
    }
    return true;
  }

  findClosestResourceDrain(): Promise<Phaser.GameObjects.GameObject | null> {
    return this.targets.findClosestResourceDrain();
  }
  /** Immediate-credit sources need no building; carried resources still require a compatible live team drain. */
  hasResourceDelivery(source: Phaser.GameObjects.GameObject | undefined): boolean {
    const component = source && getActorComponent(source, ResourceSourceComponent);
    const sourceType = component?.getResourceType();
    const type = this.isCarryingResources() ? this.carriedResourceType : sourceType;
    if (!type) return true;
    const data = this.getGatherDataForResourceType(type);
    const needsDrain =
      this.hasIncompatibleCargo(sourceType) ||
      (component?.resourceSourceDefinition.needsReturnToDrain ?? data?.needsReturnToDrain);
    return !needsDrain || this.targets.hasReadyResourceDrain(type);
  }
  getClosestResourceSource(
    type: ResourceType | null,
    maxDistance = this.gathererComponentDefinition.resourceSweepRadius
  ): Promise<Phaser.GameObjects.GameObject | undefined> {
    return this.targets.getClosestResourceSource(type, maxDistance);
  }
  /** Optional transient diagnostic execution is forwarded explicitly; never serialized or used by native policy. */
  gatherResources(source: Phaser.GameObjects.GameObject, execution?: object): Promise<number> {
    return this.execution.gatherResources(source, execution);
  }
  /** Current component execution only; never restored as a live Promise or inferred from cargo amount. */
  get resourceTransferInFlight(): boolean {
    return this.execution.inFlight;
  }
  returnResources(drain: Phaser.GameObjects.GameObject, execution?: object): Promise<number> {
    return this.execution.returnResources(drain, execution);
  }

  // Gets the resource source the gameObject has recently been gathering from, if available, or a similar one within its sweep radius
  async getPreferredResourceSource(): Promise<Phaser.GameObjects.GameObject | undefined> {
    if (this.previousResourceSource) {
      return this.previousResourceSource;
    }
    return this.getClosestResourceSource(
      this.previousResourceType,
      this.gathererComponentDefinition.resourceSweepRadius
    );
  }

  async getNewResourceSource(): Promise<Phaser.GameObjects.GameObject | undefined> {
    this.previousResourceSource = null;
    return this.getPreferredResourceSource();
  }

  async getPreferredResourceDrain(): Promise<Phaser.GameObjects.GameObject | null> {
    return this.findClosestResourceDrain();
  }

  isCarryingResources(): boolean {
    return !!this.carriedResourceAmount;
  }

  hasIncompatibleCargo(resourceType: ResourceType | undefined): boolean {
    return resourceType !== undefined && this.isCarryingResources() && this.carriedResourceType !== resourceType;
  }

  get isGathering(): boolean {
    return !!this.currentResourceSource;
  }

  isCapacityFull() {
    if (!this.carriedResourceType) return false;

    const gatherData = this.getGatherDataForResourceType(this.carriedResourceType);
    if (!gatherData) return false;

    return this.carriedResourceAmount >= gatherData.capacity;
  }

  getGatherRange(resourceSource: Phaser.GameObjects.GameObject): number {
    const gatherData = this.getGatherDataForResourceSource(resourceSource);

    if (!gatherData) {
      return 0;
    }
    return gatherData.range;
  }

  private getGatherDataForResourceType(carriedResourceType: ResourceType): GatherData | null {
    return this.gatheredResources.find((gatherData) => gatherData.resourceType === carriedResourceType) ?? null;
  }

  private getGatherDataForResourceSource(resourceSource: Phaser.GameObjects.GameObject): GatherData | null {
    const resourceSourceComponent = getActorComponent(resourceSource, ResourceSourceComponent);
    if (!resourceSourceComponent) return null;

    return this.getGatherDataForResourceType(resourceSourceComponent.getResourceType());
  }

  private setCarriedResourceAmount(amount: number, change: ResourceCargoChange = { reason: "reset" }) {
    ResourceServiceObservation.change(
      this.gameObject,
      this,
      () => ({ amount: this.carriedResourceAmount, resourceType: this.carriedResourceType }),
      change,
      () => {
        this.carriedResourceAmount = amount;
        if (amount <= 0) this.carriedResourceType = null;
      }
    );
  }

  /** Releases the service slot/container while retaining the pack and remembered source for a later order. */
  leaveCurrentResourceSource() {
    if (!this.currentResourceSource) return;
    const containerComponent = getActorComponent(this.currentResourceSource, ContainerComponent);
    if (containerComponent?.getContainedGameObjects().includes(this.gameObject)) {
      containerComponent.unloadGameObject(this.gameObject);
    }

    // Unassign from resource source
    const resourceSourceComponent = getActorComponent(this.currentResourceSource, ResourceSourceComponent);
    if (resourceSourceComponent) {
      resourceSourceComponent.unassignGatherer(this.gameObject);
    }

    // store data about resource source for future reference (e.g. return here, or find similar)
    this.previousResourceSource = this.currentResourceSource;
    this.previousResourceType = this.carriedResourceType;
    this.currentResourceSource = null;
  }

  private playGatherSound() {
    if (!this.audioService) return;
    const resourceType = this.carriedResourceType;
    if (!resourceType) return;
    let sounds: SoundDefinition[] = [];
    switch (resourceType) {
      case ResourceType.Wood:
        sounds = SharedActorActionsSfxChoppingSounds;
        break;
      case ResourceType.Stone:
      case ResourceType.Minerals:
        sounds = SharedActorActionsSfxMiningSounds;
        break;
      case ResourceType.Food:
        sounds = SharedActorActionsSfxChoppingSounds;
        break;
    }

    // can be random as it doesn't need to be deterministic
    const randomSound = sounds[Math.floor(Math.random() * sounds.length)]!;
    const visibilityComponent = getGameObjectVisibility(this.gameObject);
    if (visibilityComponent && visibilityComponent.visible) {
      this.audioService.playSpatialAudioSprite(this.gameObject, randomSound.key, randomSound.spriteName);
    }
  }

  private playGatherAnimation() {
    if (!this.animationActorComponent) return;
    const resourceType = this.carriedResourceType;
    if (!resourceType) return;
    this.animationActorComponent.playOrderAnimation(OrderType.Gather, {
      repeat: -1,
      returnToIdle: false
    });
  }

  getGatherAnimation(): AnimationType | null {
    // If the current resource source hosts crops, use the crop-specific animation
    if (isCropResourceSource(this.currentResourceSource)) {
      const cropAnim = this.currentResourceSource.getActiveCropHarvestAnimation();
      if (cropAnim != null) return cropAnim;
    }
    const resourceType = this.carriedResourceType;
    if (!resourceType) return null;
    switch (resourceType) {
      case ResourceType.Wood:
        return AnimationType.Chop;
      case ResourceType.Stone:
        return AnimationType.Mine;
      case ResourceType.Minerals:
        return AnimationType.Mine;
      case ResourceType.Food:
        return AnimationType.Harvest;
      default:
        return null;
    }
  }

  getGatherSound(): SoundType | null {
    // If the current resource source hosts crops, use the crop-specific sound
    if (isCropResourceSource(this.currentResourceSource)) {
      const cropSound = this.currentResourceSource.getActiveCropHarvestSound();
      if (cropSound != null) return cropSound;
    }
    const resourceType = this.carriedResourceType;
    if (!resourceType) return null;
    switch (resourceType) {
      case ResourceType.Wood:
        return SoundType.Chop;
      case ResourceType.Stone:
        return SoundType.Mine;
      case ResourceType.Minerals:
        return SoundType.Mine;
      case ResourceType.Food:
        return SoundType.Chop;
      default:
        return null;
    }
  }

  setData(data: Partial<GathererComponentData>) {
    // Fence provenance before even a partial or failed restore; native serialization remains unchanged.
    ResourceServiceObservation.change(
      this.gameObject,
      this,
      () => ({ amount: this.carriedResourceAmount, resourceType: this.carriedResourceType }),
      { reason: "restore" },
      () => undefined
    );
    if (data.carriedResourceAmount !== undefined) {
      this.carriedResourceAmount = Number.isFinite(data.carriedResourceAmount)
        ? Math.max(0, data.carriedResourceAmount)
        : 0;
      if (this.carriedResourceAmount <= 0 && data.carriedResourceType === undefined) {
        this.carriedResourceType = null;
      }
    }
    if (data.carriedResourceType !== undefined) {
      this.carriedResourceType = data.carriedResourceType;
    }
    if (data.remainingCooldown !== undefined) {
      this.remainingCooldown = Number.isFinite(data.remainingCooldown) ? Math.max(0, data.remainingCooldown) : 0;
      // Fixes gather cooldown drift by anchoring restored cooldown start to the current simulation tick.
      this.cooldownStartedTick = this.remainingCooldown > 0 ? (this.simulationTickService?.currentTick ?? null) : null;
    }
    if (data.currentResourceSourceId !== undefined) {
      this.pendingCurrentResourceSourceId = this.normalizeActorId(data.currentResourceSourceId);
    }
    if (data.previousResourceSourceId !== undefined) {
      this.pendingPreviousResourceSourceId = this.normalizeActorId(data.previousResourceSourceId);
    }
    if (data.previousResourceType !== undefined) this.previousResourceType = data.previousResourceType;
    this.resolveRestoredSourceAssignments();
  }

  getData(): GathererComponentData {
    return {
      carriedResourceAmount: this.carriedResourceAmount,
      carriedResourceType: this.carriedResourceType as any,
      remainingCooldown: this.remainingCooldown,
      currentResourceSourceId: this.actorId(this.currentResourceSource) ?? this.pendingCurrentResourceSourceId,
      previousResourceSourceId: this.actorId(this.previousResourceSource) ?? this.pendingPreviousResourceSourceId,
      previousResourceType: this.previousResourceType
    } satisfies GathererComponentData;
  }

  private resolveRestoredSourceAssignments(): void {
    const actorIndex = getSceneService(this.gameObject.scene, ActorIndexSystem);
    if (!actorIndex) return;
    if (this.pendingCurrentResourceSourceId) {
      const source = actorIndex.getActorById(this.pendingCurrentResourceSourceId);
      if (source && this.restoreResourceSource(source)) this.pendingCurrentResourceSourceId = null;
    }
    if (this.pendingPreviousResourceSourceId) {
      const source = actorIndex.getActorById(this.pendingPreviousResourceSourceId);
      if (source) {
        this.previousResourceSource = source;
        this.pendingPreviousResourceSourceId = null;
      }
    }
  }

  private actorId(actor: Phaser.GameObjects.GameObject | null): string | null {
    return actor ? (getActorComponent(actor, IdComponent)?.id ?? null) : null;
  }

  private normalizeActorId(value: unknown): string | null {
    return typeof value === "string" && value.length > 0 ? value : null;
  }

  private restoreResourceSource(source: Phaser.GameObjects.GameObject): boolean {
    if (this.currentResourceSource === source) return true;
    const sourceComponent = getActorComponent(source, ResourceSourceComponent);
    if (!sourceComponent) return false;
    if (this.currentResourceSource) {
      getActorComponent(this.currentResourceSource, ResourceSourceComponent)?.unassignGatherer(this.gameObject);
    }
    this.currentResourceSource = source;
    sourceComponent.assignGatherer(this.gameObject);
    return true;
  }
}
