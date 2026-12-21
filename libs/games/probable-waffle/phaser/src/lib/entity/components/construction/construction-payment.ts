import type Phaser from "phaser";
import { PaymentType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/payment-type";
// prettier-ignore
import type { ProductionCostDefinition } from
  "@fuzzy-waddle/probable-waffle-gameplay/entity/components/production/production-cost-definition";
import { ConstructionStateEnum, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { getActorComponent } from "../../../data/actor-component";
import { emitResource, getPlayer } from "../../../data/scene-data";
import { ProbableWaffleSceneEventName } from "../../../world/services/recovery/probable-waffle-scene-events";
import { OwnerComponent } from "../owner-component";
import { observeConstructionResource } from "./observe-construction-authority";

/** Configured immediate costs are paid before work starts; automatic retries wait only on native affordability denial. */
export function startConstructionPayment(
  gameObject: Phaser.GameObjects.GameObject,
  productionDefinition: ProductionCostDefinition,
  state: ConstructionStateEnum,
  remainingWorkMs: number,
  waitForFunds = false
): false | void {
  if (productionDefinition.costType === PaymentType.PayImmediately) {
    const ownerComponent = getActorComponent(gameObject, OwnerComponent);
    const owner = ownerComponent?.getOwner();
    if (owner === undefined) throw new Error("Owner not found");
    const player = getPlayer(gameObject.scene, owner);
    if (!player) throw new Error("PlayerController not found");

    const canAfford = player.canPayAllResources(productionDefinition.resources);
    if (canAfford) {
      observeConstructionResource(
        {
          site: gameObject,
          state,
          remainingWorkMs,
          definition: productionDefinition,
          operation: "start_charge",
          owner,
          amounts: productionDefinition.resources,
          refundFactor: null
        },
        () => emitResource(gameObject.scene, "resource.removed", productionDefinition.resources, owner)
      );
    } else {
      observeConstructionResource({
        site: gameObject,
        state,
        remainingWorkMs,
        definition: productionDefinition,
        operation: "start_charge",
        owner,
        amounts: productionDefinition.resources,
        refundFactor: null,
        noEmission: "denied"
      });
      if (waitForFunds) return false;
      throw new Error("Cannot afford building costs");
    }
  } else {
    observeConstructionResource({
      site: gameObject,
      state,
      remainingWorkMs,
      definition: productionDefinition,
      operation: "start_charge",
      owner: undefined,
      amounts: null,
      refundFactor: null,
      noEmission: "skipped"
    });
  }
}

/** Resamples progress through the caller exactly as before; no paid-price ledger or cancellation guard is inferred. */
export function refundConstructionPayment(
  gameObject: Phaser.GameObjects.GameObject,
  productionDefinition: ProductionCostDefinition,
  refundFactor: number,
  getProgressFraction: () => number,
  state: ConstructionStateEnum,
  remainingWorkMs: number
): void {
  const TimeRefundFactor = productionDefinition.costType === PaymentType.PayImmediately ? getProgressFraction() : 1.0;
  const actualRefundFactor = refundFactor * TimeRefundFactor;

  // refund costs
  const refundCosts: Partial<Record<ResourceType, number>> = {};
  Object.entries(productionDefinition.resources).forEach(([key, value]) => {
    refundCosts[key as ResourceType] = Math.floor(value * actualRefundFactor);
  });

  const ownerComponent = getActorComponent(gameObject, OwnerComponent);
  const owner = ownerComponent?.getOwner();
  observeConstructionResource(
    {
      site: gameObject,
      state,
      remainingWorkMs,
      definition: productionDefinition,
      operation: "cancel_refund",
      owner,
      amounts: refundCosts,
      refundFactor: actualRefundFactor
    },
    () => {
      emitResource(gameObject.scene, "resource.added", refundCosts, owner);
      if (owner !== undefined) {
        gameObject.scene.events.emit(ProbableWaffleSceneEventName.ScoreResourceRefund, owner, refundCosts);
      }
    }
  );
}
