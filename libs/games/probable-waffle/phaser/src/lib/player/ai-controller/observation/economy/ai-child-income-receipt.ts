import type Phaser from "phaser";
import type { AiObservation } from "@fuzzy-waddle/probable-waffle-gameplay";
import type { AiPlanId } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/contracts/ai-core-types";
import type { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getActorComponent } from "../../../../data/actor-component";
import { OwnerComponent } from "../../../../entity/components/owner-component";
import type { PawnAiBlackboard } from "../../../../prefabs/ai-agents/controller/pawn-ai-blackboard";
import { PawnResourceServiceObservation } from "../../../../prefabs/ai-agents/resources/pawn-resource-service-observation";
import { ResourceServiceObservation } from "../../../../entity/components/resource/resource-service-observation";

type ChildEffect = NonNullable<AiObservation["childProgressEffects"]>[number];

/** A one-shot receipt bound before work starts to the accepted child command and its original source. */
export interface AiChildIncomeBinding {
  readonly parentPlanId: AiPlanId;
  readonly childPlanId: AiPlanId;
  readonly playerNumber: number;
  readonly actorId: string;
  readonly sourceId: string;
  readonly source: Phaser.GameObjects.GameObject;
  readonly resourceType: ResourceType;
  readonly commandId: string;
  readonly receiptId: string;
}

/**
 * Joins a native command's extraction to its actual credit. A returned gather amount or an
 * unrelated balance change is not a receipt. The subscription owns no gameplay mutations.
 */
export class AiChildIncomeReceipt {
  private readonly executions = new WeakMap<object, number>();
  private generation = 0;
  private cargoOwner?: object;
  private amount = 0;
  private transfer?: object;
  private target?: Phaser.GameObjects.GameObject;
  private completed = false;
  private readonly release: readonly (() => void)[];

  constructor(actor: Phaser.GameObjects.GameObject, board: PawnAiBlackboard,
    private readonly binding: AiChildIncomeBinding, private readonly tick: () => number,
    private readonly publish: (effect: ChildEffect) => void) {
    const identityValid = () => getActorComponent(actor, IdComponent)?.id === binding.actorId &&
      getActorComponent(binding.source, IdComponent)?.id === binding.sourceId &&
      getActorComponent(actor, OwnerComponent)?.getOwner() === binding.playerNumber &&
      actor.scene === binding.source.scene;
    this.release = [
      PawnResourceServiceObservation.subscribe(board, (event) => {
        const context = event.order.data.commandContext;
        if (identityValid() && event.phase === "started" && event.operation === "gather" && event.actor === actor &&
          event.target === binding.source && context?.playerNumber === binding.playerNumber &&
          context.actorIds.includes(binding.actorId) && context.execution.source === "ai" &&
          context.execution.commandId === binding.commandId)
          this.executions.set(event.execution, this.generation);
      }, () => this.invalidate()),
      ResourceServiceObservation.subscribe(actor, (event) => {
        if (this.completed) return;
        if (!identityValid()) { this.invalidate(); return; }
        if (event.kind === "cargo_changed") {
          const change = event.change;
          if (change.reason !== "added" || !change.execution || this.executions.get(change.execution) !== this.generation ||
            change.target !== binding.source || change.resourceType !== binding.resourceType ||
            !Number.isFinite(change.delta) || (change.delta ?? 0) <= 0 ||
            (this.cargoOwner && this.cargoOwner !== event.cargoOwner) || event.before.amount !== this.amount ||
            event.after.amount !== this.amount + change.delta! || event.after.resourceType !== binding.resourceType) {
            this.invalidate();
            return;
          }
          this.cargoOwner = event.cargoOwner;
          this.amount = event.after.amount;
          return;
        }
        if (event.kind === "cargo_offered") {
          if (!this.cargoOwner || event.context.cargoOwner !== this.cargoOwner || this.transfer ||
            event.target.scene !== actor.scene ||
            event.cargo.resourceType !== binding.resourceType || event.cargo.amount !== this.amount || this.amount <= 0) {
            this.invalidate();
            return;
          }
          this.transfer = event.context.transfer;
          this.target = event.target;
          return;
        }
        if (event.kind !== "resource_credit") return;
        const currentTick = this.tick();
        if (!this.transfer || event.context?.transfer !== this.transfer || event.context.cargoOwner !== this.cargoOwner ||
          event.target !== this.target ||
          event.resourceType !== binding.resourceType || event.amount !== this.amount ||
          event.ownerArgument !== binding.playerNumber || event.beneficiary !== binding.playerNumber ||
          event.status !== "returned" || event.snapshotRestoreInProgress !== false || event.interference ||
          event.callbackCount !== 1 || !event.balanceMatches || !event.application ||
          !Number.isSafeInteger(currentTick) || currentTick < 0) {
          this.invalidate();
          return;
        }
        this.completed = true;
        this.publish({ parentPlanId: binding.parentPlanId, childPlanId: binding.childPlanId,
          playerNumber: binding.playerNumber, evidence: { kind: "income_delivered", tick: currentTick,
            actorId: binding.actorId, sourceId: binding.sourceId, resourceType: binding.resourceType,
            amount: event.amount, receiptId: binding.receiptId } });
      }, () => this.invalidate())
    ];
  }

  dispose(): void { this.release.forEach((release) => release()); this.invalidate(); }

  private invalidate(): void {
    this.generation++; this.cargoOwner = undefined; this.amount = 0; this.transfer = undefined; this.target = undefined;
  }
}
