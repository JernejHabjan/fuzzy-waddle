import Phaser from "phaser";
import { State } from "mistreevous";
import type { PlayerPawnAiControllerAgent } from "../controller/player-pawn-ai-controller.agent";
import { getActorComponent } from "../../../data/actor-component";
import { VisionComponent } from "../../../entity/components/vision-component";
import { OrderType } from "../../../ai/order-type";
import { PawnAiBlackboard } from "../controller/pawn-ai-blackboard";
import { GathererComponent } from "../../../entity/components/resource/gatherer-component";
import { ResourceSourceComponent } from "../../../entity/components/resource/resource-source-component";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { PawnResourceServiceObservation } from "./pawn-resource-service-observation";
import type { OrderData } from "../../../ai/OrderData";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { CommandBusService } from "../../../world/services/multiplayer/command-bus.service";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { TendableComponent } from "../../../entity/components/tendable/tendable-component";

/** Owns resource acquisition, gathering and return actions, preserving native target mutation and async boundaries.
 * Actor-local collaborators own no subscriptions, timers or saved state; the controller owns their lifetime.
 */
export class PawnAgentResources {
  constructor(
    private readonly gameObject: Phaser.GameObjects.GameObject,
    private readonly blackboard: PawnAiBlackboard,
    private readonly agent: Pick<
      PlayerPawnAiControllerAgent,
      "SelfIsAlive" | "InRange" | "AcquireNewResourceSource" | "Stop"
    >
  ) {}

  /** Stop before walking/extracting when the delivery service disappears; retain cargo for later recovery. */
  ValidateResourceDelivery(): State {
    const order = this.blackboard.getCurrentOrder();
    const gatherer = getActorComponent(this.gameObject, GathererComponent);
    if (!order || !gatherer) return State.FAILED;
    if (gatherer.hasResourceDelivery(order.data.targetGameObject)) return State.FAILED;
    return this.agent.Stop("Gather - No Resource Drains Exist");
  }

  /** A lookup may retarget only the live order that requested it. */
  async AcquireNewResourceSource() {
    const currentOrder = this.blackboard.getCurrentOrder();
    if (!currentOrder) return State.FAILED;
    const orderType = currentOrder.orderType;
    const target = currentOrder.data.targetGameObject;
    const gathererComponent = getActorComponent(this.gameObject, GathererComponent);
    if (!gathererComponent) return State.FAILED;
    let resourceSource = await gathererComponent.getPreferredResourceSource();
    if (!this.isCurrentResourceOrder(currentOrder, orderType, target)) return State.FAILED;
    const currentResources = resourceSource?.active
      ? getActorComponent(resourceSource, ResourceSourceComponent)?.getCurrentResources()
      : 0;
    if (!currentResources || currentResources <= 0) {
      resourceSource = await gathererComponent.getNewResourceSource();
    }
    if (!resourceSource?.active || !this.isCurrentResourceOrder(currentOrder, orderType, target)) return State.FAILED;
    currentOrder.data.targetGameObject = resourceSource;
    return State.SUCCEEDED;
  }

  /** Discards late drain selection after cancellation or retargeting. */
  async AcquireNewResourceDrain(): Promise<State> {
    const currentOrder = this.blackboard.getCurrentOrder();
    if (!currentOrder) return State.FAILED;
    const orderType = currentOrder.orderType;
    const target = currentOrder.data.targetGameObject;
    const gathererComponent = getActorComponent(this.gameObject, GathererComponent);
    if (!gathererComponent) return State.FAILED;
    const resourceDrain = await gathererComponent.getPreferredResourceDrain();
    if (!this.isCurrentResourceOrder(currentOrder, orderType, target)) return State.FAILED;
    if (!resourceDrain?.active) return this.agent.Stop("ReturnResources - No Resource Drains Exist");
    currentOrder.data.targetGameObject = resourceDrain;
    return State.SUCCEEDED;
  }

  /** Revalidates the entry order after the range probe, before admitting native extraction. */
  async GatherResource(): Promise<State> {
    const currentOrder = this.blackboard.getCurrentOrder();
    if (!currentOrder) return State.FAILED;
    const orderType = currentOrder.orderType;
    const target = currentOrder.data.targetGameObject;
    if (!this.agent.SelfIsAlive()) return State.FAILED;
    const inRange = await this.agent.InRange("gather");
    if (inRange !== State.SUCCEEDED || !this.isCurrentResourceOrder(currentOrder, orderType, target))
      return State.FAILED;
    if (!target?.active) return State.FAILED;
    const targetHealth = getActorComponent(target, HealthComponent);
    if (targetHealth && !targetHealth.alive) return State.FAILED;
    const gathererComponent = getActorComponent(this.gameObject, GathererComponent);
    if (!gathererComponent) return State.FAILED;
    if (gathererComponent.remainingCooldown > 0) return State.FAILED;
    if (gathererComponent.isCapacityFull()) return State.FAILED;
    const resourceSourceComponent = getActorComponent(target, ResourceSourceComponent);
    if (!resourceSourceComponent || resourceSourceComponent.getCurrentResources() <= 0) return State.FAILED;
    const successfullyStarted = gathererComponent.startGatheringResources(target);
    if (!successfullyStarted) return State.FAILED;
    const amount = await PawnResourceServiceObservation.invoke(
      this.gameObject,
      this.blackboard,
      currentOrder,
      target,
      "gather",
      (execution) =>
        execution ? gathererComponent.gatherResources(target, execution) : gathererComponent.gatherResources(target)
    );
    this.reportResourceProgress(currentOrder, amount);
    return State.SUCCEEDED;
  }

  async DropOffResources() {
    const currentOrder = this.blackboard.getCurrentOrder();
    if (!currentOrder) return State.FAILED;
    if (!this.agent.SelfIsAlive()) return State.FAILED;
    const target = currentOrder.data.targetGameObject;
    if (!target) return State.FAILED;
    const gathererComponent = getActorComponent(this.gameObject, GathererComponent);
    if (!gathererComponent) return State.FAILED;
    const amount = await PawnResourceServiceObservation.invoke(
      this.gameObject,
      this.blackboard,
      currentOrder,
      target,
      "drop_off",
      (execution) =>
        execution ? gathererComponent.returnResources(target, execution) : gathererComponent.returnResources(target)
    );
    this.reportResourceProgress(currentOrder, amount);
    return State.SUCCEEDED;
  }

  /** Positive native work renews the existing timeout; it proves neither terminal completion nor useful income. */
  private reportResourceProgress(order: OrderData, amount: number): void {
    const context = order.data.commandContext;
    if (
      !Number.isFinite(amount) ||
      amount <= 0 ||
      !context ||
      this.blackboard.getCurrentOrder() !== order ||
      !this.gameObject.active ||
      !this.gameObject.scene?.sys.isActive() ||
      getActorComponent(this.gameObject, OwnerComponent)?.getOwner() !== context.playerNumber
    )
      return;
    const actorId = getActorComponent(this.gameObject, IdComponent)?.id;
    const tick = getSceneService(this.gameObject.scene, SimulationTickService)?.currentTick;
    if (!actorId || !context.actorIds.includes(actorId) || tick === undefined) return;
    getSceneService(this.gameObject.scene, CommandBusService)?.reportPersistedOutcome({
      schemaVersion: 1,
      kind: "active",
      reason: "applied",
      tick,
      playerNumber: context.playerNumber,
      commandId: context.execution.commandId,
      commitmentKey: context.execution.commitmentKey,
      authorityEpoch: context.execution.authorityEpoch,
      sequence: context.execution.sequence,
      ...(context.execution.intentId ? { intentId: context.execution.intentId } : {}),
      ...(context.execution.effectId ? { effectId: context.execution.effectId } : {}),
      actorIds: [actorId],
      worldLinkIds: [],
      detail: "native_resource_progress"
    });
  }

  /** Starts native reacquisition without awaiting it; the tree immediately receives success. */
  ContinueGathering() {
    this.agent.AcquireNewResourceSource();
    return State.SUCCEEDED;
  }

  /**
   * Check if the target still has resources to gather
   */
  TargetHasResources() {
    const currentOrder = this.blackboard.getCurrentOrder();
    if (!currentOrder) return false;
    const target = currentOrder.data.targetGameObject;
    if (!target) return false;
    const resourceSourceComponent = getActorComponent(target, ResourceSourceComponent);
    if (!resourceSourceComponent) return false;
    return resourceSourceComponent.getCurrentResources() > 0;
  }

  AnyHighValueResourceVisible() {
    const visionComponent = getActorComponent(this.gameObject, VisionComponent);
    if (!visionComponent) return false;
    return visionComponent.getVisibleHighValueResources() !== null;
  }

  GatherHighValueResource() {
    // Command the agent to gather from a high-value resource
    console.log("Gathering high-value resource.");
    return State.SUCCEEDED;
  }

  HasHarvestComponent() {
    // noinspection UnnecessaryLocalVariableJS
    const hasComponent = !!getActorComponent(this.gameObject, GathererComponent);
    return hasComponent;
  }

  NeedsGatherDropOff(): boolean {
    const gathererComponent = getActorComponent(this.gameObject, GathererComponent);
    if (!gathererComponent) return false;
    if (gathererComponent.isCapacityFull()) return true;
    if (!gathererComponent.isCarryingResources()) return false;
    const target = this.blackboard.getCurrentOrder()?.data.targetGameObject;
    const resourceType = target && getActorComponent(target, ResourceSourceComponent)?.getResourceType();
    return gathererComponent.hasIncompatibleCargo(resourceType);
  }

  /** A returning partial pack still needs delivery, including cargo restored under an older capacity. */
  HasCarriedResources(): boolean {
    return getActorComponent(this.gameObject, GathererComponent)?.isCarryingResources() ?? false;
  }

  async AssignDropOffResourcesOrder(): Promise<State> {
    const currentOrder = this.blackboard.getCurrentOrder();
    if (!currentOrder) return State.FAILED;
    const orderType = currentOrder.orderType;
    const target = currentOrder.data.targetGameObject;

    const gathererComponent = getActorComponent(this.gameObject, GathererComponent);
    if (!gathererComponent) return State.FAILED;

    // Capture the job before the drain path lookup, which can outlive the source.
    const resourceType = target && getActorComponent(target, ResourceSourceComponent)?.getResourceType();
    const sourceId = target && getActorComponent(target, IdComponent)?.id;
    const preferredResourceDrain = await gathererComponent.getPreferredResourceDrain();
    if (!this.isCurrentResourceOrder(currentOrder, orderType, target)) return State.FAILED;
    // Preserve the pack, but release the dead delivery job so a human or the macro planner can recover it.
    if (!preferredResourceDrain?.active) return this.agent.Stop("Gather - No Resource Drains Exist");

    if (resourceType !== undefined) {
      currentOrder.data.gatherResume = { resourceType, ...(sourceId ? { sourceId } : {}) };
    }
    currentOrder.orderType = OrderType.ReturnResources;
    currentOrder.data.targetGameObject = preferredResourceDrain;
    return State.SUCCEEDED;
  }

  async AssignGatherResourcesOrder(): Promise<State> {
    const currentOrder = this.blackboard.getCurrentOrder();
    if (!currentOrder) return State.FAILED;
    const orderType = currentOrder.orderType;
    const target = currentOrder.data.targetGameObject;

    const gathererComponent = getActorComponent(this.gameObject, GathererComponent);
    if (!gathererComponent) return State.FAILED;

    const resume = currentOrder.data.gatherResume;
    let preferredResourceSource = resume
      ? await this.findGatherResumeSource(resume, gathererComponent)
      : await gathererComponent.getPreferredResourceSource();
    if (!this.isCurrentResourceOrder(currentOrder, orderType, target)) return State.FAILED;
    if (!resume && preferredResourceSource && !preferredResourceSource.active) {
      preferredResourceSource = await gathererComponent.getNewResourceSource();
      if (!this.isCurrentResourceOrder(currentOrder, orderType, target)) return State.FAILED;
    }
    if (orderType === OrderType.ReturnResources && gathererComponent.isCarryingResources()) return State.FAILED;
    if (!preferredResourceSource?.active) {
      // Delivery is finished; no source means release the empty worker instead of depositing zero forever.
      if (orderType === OrderType.ReturnResources) {
        return this.agent.Stop("ReturnResources - No Resource Sources Exist");
      }
      return State.FAILED;
    }

    currentOrder.orderType = OrderType.Gather;
    currentOrder.data.targetGameObject = preferredResourceSource;
    delete currentOrder.data.gatherResume;
    return State.SUCCEEDED;
  }

  /** Resuming delivery uses the requested job's resource even if its original source ran out. */
  private async findGatherResumeSource(resume: NonNullable<OrderData["data"]["gatherResume"]>, gatherer: GathererComponent) {
    const target = resume.sourceId
      ? getSceneService(this.gameObject.scene, ActorIndexSystem)?.getActorById(resume.sourceId)
      : undefined;
    if (target?.active && !getActorComponent(target, HealthComponent)?.killed) {
      const source = getActorComponent(target, ResourceSourceComponent);
      if (source?.getResourceType() === resume.resourceType) {
        // An unripe field has no harvestable resources but remains a valid tending target.
        if (source.getCurrentResources() > 0 || getActorComponent(target, TendableComponent)) return target;
      }
    }
    return gatherer.getClosestResourceSource(resume.resourceType);
  }

  /** No listener or saved token is needed: replacement, retargeting and actor teardown invalidate this work. */
  private isCurrentResourceOrder(
    order: OrderData,
    type: OrderType,
    target: Phaser.GameObjects.GameObject | undefined
  ): boolean {
    return (
      this.blackboard.getCurrentOrder() === order &&
      order.orderType === type &&
      order.data.targetGameObject === target &&
      this.gameObject.active &&
      !!this.gameObject.scene?.sys.isActive() &&
      this.agent.SelfIsAlive()
    );
  }
}
