import { hasPendingPlayerResearch } from "./has-pending-player-research";
import { observeQueueCompletionAuthority } from "../queue/observe-queue-completion-authority";
import { emitQueueItemResource } from "../../../data/emit-queue-item-resource";
import { GameEventEmitter as EventEmitter } from "@fuzzy-waddle/platform-game-host";
import { researchDefinitions } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/research/research-definitions";
import { OwnerComponent } from "../owner-component";
import { getActorComponent } from "../../../data/actor-component";
import { getPlayer } from "../../../data/scene-data";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { TechTreeService } from "../../../data/tech-tree/tech-tree.service";
import { onObjectReady } from "../../../data/game-object-helper";
import {
  type GameCommandExecution,
  type CancelResearchCommand,
  ObjectNames,
  type ResearchComponentData,
  type ResearchType
} from "@fuzzy-waddle/probable-waffle-protocol";
import type { ActorId, PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import { QueueComponent } from "../queue/queue-component";
import {
  QueueItemType,
  type UnifiedQueueItem
} from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/queue/queue-item";
import Phaser from "phaser";
import { resolveAiRuntimeResearchTimeMs } from "../../../player/ai-controller/test-support/browser/ai-runtime-timing-overrides";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { upgradeActorToLevel } from "../../../data/actor-level-utils";
import { ConstructionSiteComponent } from "../construction/construction-site-component";

import type { ResearchDefinition } from "./research-definition";
export type { ResearchDefinition } from "./research-definition";

export class ResearchComponent {
  static readonly ResearchStartedEvent = "researchStarted";
  static readonly ResearchProgressEvent = "researchProgress";
  static readonly ResearchCompletedEvent = "researchCompleted";
  static readonly ResearchCancelledEvent = "researchCancelled";

  researchStarted = new EventEmitter<ResearchType>();
  researchProgress = new EventEmitter<{ type: ResearchType; progress: number }>();
  researchCompleted = new EventEmitter<ResearchType>();
  researchCancelled = new EventEmitter<ResearchType>();

  private ownerComponent?: OwnerComponent;
  private techTreeService?: TechTreeService;
  private readonly completing = new Set<ResearchType>();
  private starting = false;

  constructor(
    private readonly gameObject: Phaser.GameObjects.GameObject,
    public readonly researchDefinition: ResearchDefinition
  ) {
    onObjectReady(gameObject, this.init, this);
  }

  private init(): void {
    this.ownerComponent = getActorComponent(this.gameObject, OwnerComponent);
    this.techTreeService = getSceneService(this.gameObject.scene, TechTreeService);
    this.createSharedQueue();
  }

  private createSharedQueue() {
    const queue = QueueComponent.createSharedQueue(this.gameObject);
    queue.registerResearchComponent(this);
  }

  get availableResearch(): ResearchType[] {
    return this.researchDefinition.availableResearch;
  }

  get isResearching(): boolean {
    const sharedQueue = getActorComponent(this.gameObject, QueueComponent);
    if (!sharedQueue) return false;

    return sharedQueue.allItems.some((item) => item.type === QueueItemType.Research);
  }

  get currentResearchType(): ResearchType | undefined {
    const sharedQueue = getActorComponent(this.gameObject, QueueComponent);
    if (!sharedQueue) return undefined;

    for (const queue of sharedQueue.queues) {
      if (queue.queuedItems.length > 0) {
        const firstItem = queue.queuedItems[0]!;
        if (firstItem.type === QueueItemType.Research) {
          return firstItem.researchData;
        }
      }
    }
    return undefined;
  }

  /**
   * Performs the complete preflight for queuing research without mutating player state.
   * Availability, ownership, campaign allowance, cost, and prerequisite checks stay in
   * one ordered decision path so the UI can explain the first actionable failure and
   * {@link startResearch} can safely reuse the same eligibility rule.
   */
  canStartResearch(type: ResearchType): { canStart: boolean; reason?: string } {
    if (getActorComponent(this.gameObject, ConstructionSiteComponent)?.isFinished === false) {
      return { canStart: false, reason: "Building not finished" };
    }
    if (!getActorComponent(this.gameObject, QueueComponent)?.findQueueForNewItem()) {
      return { canStart: false, reason: "No available queue" };
    }
    if (!this.availableResearch.includes(type)) {
      return { canStart: false, reason: "Research not available at this building" };
    }

    const owner = this.ownerComponent?.getOwner();
    if (owner === undefined) {
      return { canStart: false, reason: "No owner" };
    }

    // Check if already researched
    if (this.techTreeService?.isResearched(owner, type)) {
      return { canStart: false, reason: "Already researched" };
    }

    if (hasPendingPlayerResearch(this.gameObject, owner, type)) {
      return { canStart: false, reason: "Already researching" };
    }

    if (this.techTreeService && !this.techTreeService.isContentAllowed(owner, "research", type)) {
      return { canStart: false, reason: "Campaign progression limit" };
    }

    // Check if player has enough resources
    const researchData = researchDefinitions[type];
    if (!researchData) {
      return { canStart: false, reason: "Unknown research type" };
    }

    const player = getPlayer(this.gameObject.scene, owner);
    if (!player) {
      return { canStart: false, reason: "Player not found" };
    }

    if (!player.canPayAllResources(researchData.cost)) {
      return { canStart: false, reason: "Not enough resources" };
    }

    // Check prerequisite research
    if (researchData.prerequisiteResearch && researchData.prerequisiteResearch.length > 0) {
      for (const prereq of researchData.prerequisiteResearch) {
        if (!this.techTreeService?.isResearched(owner, prereq)) {
          const prereqData = researchDefinitions[prereq];
          return { canStart: false, reason: `Requires "${prereqData?.name ?? prereq}" to be researched first` };
        }
      }
    }

    return { canStart: true };
  }

  /**
   * Start research - delegates to SharedQueueComponent
   */
  startResearch(
    type: ResearchType,
    commandContext?: { execution: GameCommandExecution; playerNumber: PlayerNumber; actorIds: readonly ActorId[] }
  ): boolean {
    if (this.starting) return false;
    this.starting = true;
    try {
      const { canStart } = this.canStartResearch(type);
      if (!canStart) {
        return false;
      }

      const researchData = researchDefinitions[type];
      if (!researchData) {
        return false;
      }

      const owner = this.ownerComponent?.getOwner();
      if (owner === undefined) {
        return false;
      }

      const sharedQueue = getActorComponent(this.gameObject, QueueComponent);
      if (!sharedQueue?.findQueueForNewItem()) return false;
      const generation = sharedQueue.workGeneration;

      const effectiveResearchTime = resolveAiRuntimeResearchTimeMs(
        this.gameObject.scene?.game,
        type,
        researchData.researchTime
      );
      const unifiedItem: UnifiedQueueItem = {
        type: QueueItemType.Research,
        researchData: type,
        researchCost: { resources: structuredClone(researchData.cost), refundFactor: researchData.refundFactor },
        totalTime: effectiveResearchTime,
        remainingTime: effectiveResearchTime,
        commandContext
      };

      // Pay resources immediately
      emitQueueItemResource({
        producer: this.gameObject,
        item: unifiedItem,
        playerNumber: owner,
        operation: "immediate_charge",
        amounts: researchData.cost
      });

      // Delegate to SharedQueueComponent
      if (generation !== sharedQueue.workGeneration || !sharedQueue.findQueueForNewItem()) return false;
      sharedQueue.addItem(unifiedItem, generation);

      this.researchStarted.emit(type);
      this.gameObject.emit(ResearchComponent.ResearchStartedEvent, type);

      return true;
    } finally {
      this.starting = false;
    }
  }

  /**
   * Called by SharedQueueComponent when research completes.
   * Registers the research in the tech tree and emits completion events.
   * An optional removed handle scopes the actual registration call, before unit upgrades/component notifications.
   */
  handleResearchComplete(type: ResearchType, queueItem?: UnifiedQueueItem): void {
    const owner = this.ownerComponent?.getOwner();
    // A restored or repeated completion cannot apply unit upgrades or notifications a second time.
    if (owner === undefined || this.completing.has(type) || this.techTreeService?.isResearched(owner, type)) return;
    this.completing.add(type);
    try {
      const register = () => {
        this.techTreeService?.registerResearchComplete(owner, type);
        return undefined;
      };
      if (queueItem) observeQueueCompletionAuthority({ producer: this.gameObject, item: queueItem }, register);
      else register();

      // Handle unit upgrades if this research upgrades units
      const researchData = researchDefinitions[type];
      if (researchData?.upgradesUnit) {
        const { unitType, targetLevel } = researchData.upgradesUnit;
        this.upgradeAllUnitsOfType(unitType, targetLevel, owner);
      }

      this.researchCompleted.emit(type);
      this.gameObject.emit(ResearchComponent.ResearchCompletedEvent, type);
    } finally {
      this.completing.delete(type);
    }
  }

  /**
   * Upgrade all units of a specific type owned by a player to a target level
   */
  private upgradeAllUnitsOfType(unitType: ObjectNames, targetLevel: number, owner?: number): void {
    if (owner === undefined) return;

    const actorIndexSystem = getSceneService(this.gameObject.scene, ActorIndexSystem);
    if (!actorIndexSystem) {
      console.error("ActorIndexSystem not found");
      return;
    }

    // Get all actors owned by this player
    const ownedActors = actorIndexSystem.getOwnedActors(owner);

    // Filter by unit type and upgrade each one
    const actorsToUpgrade = ownedActors.filter((actor: Phaser.GameObjects.GameObject) => actor.name === unitType);
    actorsToUpgrade.forEach((actor: Phaser.GameObjects.GameObject) => {
      upgradeActorToLevel(actor, targetLevel);
    });

    // console.log(`Upgraded ${actorsToUpgrade.length} ${unitType} units to level ${targetLevel} for player ${owner}`);
  }

  /**
   * Public method for SharedQueueComponent to handle research refunds.
   * Called after item removal; the applied cancellation is carried separately from the purchase execution.
   */
  public handleResearchRefund(
    type: ResearchType,
    remainingTime: number,
    totalTime: number,
    item: UnifiedQueueItem,
    cancellationCommand?: CancelResearchCommand
  ): void {
    const owner = this.ownerComponent?.getOwner();
    if (owner === undefined) return;

    const researchData = researchDefinitions[type];
    if (!researchData) return;

    // Calculate refund based on progress
    const progress = totalTime > 0 ? Math.min(1, Math.max(0, (totalTime - remainingTime) / totalTime)) : 1;
    const policy = item.researchCost ?? { resources: researchData.cost, refundFactor: researchData.refundFactor };
    const refundFactor = policy.refundFactor * (1 - progress);

    const refundedResources: Partial<Record<string, number>> = {};
    for (const [resourceType, amount] of Object.entries(policy.resources)) {
      if (amount !== undefined) {
        refundedResources[resourceType] = Math.floor(amount * refundFactor);
      }
    }

    emitQueueItemResource({
      producer: this.gameObject,
      item,
      playerNumber: owner,
      operation: "cancellation_refund",
      amounts: refundedResources,
      cancellationCommand
    });
  }

  /**
   * Cancel research - delegates to SharedQueueComponent
   */
  cancelResearch(cancellationCommand?: CancelResearchCommand): boolean {
    const sharedQueue = getActorComponent(this.gameObject, QueueComponent);
    if (!sharedQueue) {
      return false;
    }

    return sharedQueue.cancelResearchItem(cancellationCommand);
  }

  getResearchProgress(type: ResearchType): number {
    const sharedQueue = getActorComponent(this.gameObject, QueueComponent);
    if (!sharedQueue) return 0;

    // Find the research item in queues
    for (const queue of sharedQueue.queues) {
      const firstItem = queue.queuedItems[0];
      if (firstItem && firstItem.type === QueueItemType.Research && firstItem.researchData === type) {
        const totalTime = firstItem.totalTime;
        const remainingTime = firstItem.remainingTime;
        return ((totalTime - remainingTime) / totalTime) * 100;
      }
    }

    return 0;
  }

  isResearched(type: ResearchType): boolean {
    const owner = this.ownerComponent?.getOwner();
    if (owner === undefined) {
      return false;
    }
    return this.techTreeService?.isResearched(owner, type) ?? false;
  }

  getData(): ResearchComponentData {
    // Get research state from SharedQueueComponent
    const sharedQueue = getActorComponent(this.gameObject, QueueComponent);
    if (!sharedQueue) {
      return {
        researches: undefined
      };
    }

    // Get all research items with their remaining times
    const researchItems = sharedQueue.allItems
      .filter((item) => item.type === QueueItemType.Research && item.researchData)
      .map((item) => ({
        type: item.researchData!,
        remainingTime: item.remainingTime
      }));

    if (researchItems.length === 0) {
      return {
        researches: undefined
      };
    }

    return {
      researches: researchItems
    };
  }

  setData(data: Partial<ResearchComponentData>, restoreLegacyQueue = true): void {
    if (!restoreLegacyQueue) return;
    // Restore research state from save data
    if (data.researches !== undefined) {
      this.createSharedQueue();
      const sharedQueue = getActorComponent(this.gameObject, QueueComponent);
      if (!sharedQueue) return;

      const items: UnifiedQueueItem[] = [];

      // Build unified queue items from saved data with per-item progress
      data.researches.forEach((researchItem) => {
        // Handle both new format (ResearchQueueItemData) and legacy format (ResearchType string)
        const researchType = researchItem.type;
        const savedRemainingTime = researchItem.remainingTime;

        const researchData = researchDefinitions[researchType];
        if (!researchData) {
          console.warn(`Unknown research type ${researchType}, skipping...`);
          return;
        }

        const unifiedItem: UnifiedQueueItem = {
          type: QueueItemType.Research,
          researchData: researchType,
          totalTime: researchData.researchTime,
          remainingTime: savedRemainingTime ?? researchData.researchTime // Use saved time or default to full
        };
        items.push(unifiedItem);
      });

      sharedQueue.replaceLegacyItems(QueueItemType.Research, items);
    }
  }
}
