import type Phaser from "phaser";
import type { AiBrainState, AiObservation } from "@fuzzy-waddle/probable-waffle-gameplay";
import { getActorComponent } from "../../../../data/actor-component";
import { PawnAiController } from "../../../../prefabs/ai-agents/controller/pawn-ai-controller";
import type { PawnAiBlackboard } from "../../../../prefabs/ai-agents/controller/pawn-ai-blackboard";
import { AiChildIncomeReceipt } from "./ai-child-income-receipt";

type ChildEffect = NonNullable<AiObservation["childProgressEffects"]>[number];

/** Keeps receipt watchers bounded to persisted, unambiguous child commitments of this player. */
export class AiChildIncomeObservation {
  private readonly watched = new Map<string, { receipt: AiChildIncomeReceipt; actor: Phaser.GameObjects.GameObject;
    source: Phaser.GameObjects.GameObject; board: PawnAiBlackboard }>();
  private effects: ChildEffect[] = [];
  private overflow = false;

  constructor(private readonly playerNumber: () => number | undefined,
    private readonly actorById: (id: string) => Phaser.GameObjects.GameObject | undefined,
    private readonly tick: () => number) {}

  sync(state: AiBrainState): void {
    const playerNumber = this.playerNumber();
    const planCounts = new Map<string, number>(), receiptCounts = new Map<string, number>();
    for (const progress of state.progress) {
      planCounts.set(progress.planId, (planCounts.get(progress.planId) ?? 0) + 1);
      const receipt = progress.evidenceBinding?.receiptId;
      if (receipt) receiptCounts.set(receipt, (receiptCounts.get(receipt) ?? 0) + 1);
    }
    const next = new Map<string, { receipt: AiChildIncomeReceipt; actor: Phaser.GameObjects.GameObject;
      source: Phaser.GameObjects.GameObject; board: PawnAiBlackboard }>();
    if (playerNumber !== undefined && state.playerNumber === playerNumber && state.progress.length <= 64 && !this.overflow) {
      for (const parent of state.progress) {
        const binding = parent.evidenceBinding;
        if (!binding?.childPlanId || !binding.actorId || !binding.sourceId || !binding.resourceType ||
          !binding.receiptId || !binding.commandId || parent.planId === binding.childPlanId ||
          planCounts.get(parent.planId) !== 1 || planCounts.get(binding.childPlanId) !== 1 ||
          receiptCounts.get(binding.receiptId) !== 1 || !parent.expectedEvidenceKinds.includes("income_delivered")) continue;
        const actor = this.actorById(binding.actorId), source = this.actorById(binding.sourceId);
        const board = actor && getActorComponent(actor, PawnAiController)?.blackboard;
        if (!actor || !source || !board) continue;
        const key = JSON.stringify([playerNumber, parent.planId, binding.childPlanId, binding.actorId, binding.sourceId,
          binding.resourceType, binding.commandId, binding.receiptId]);
        const old = this.watched.get(key);
        if (old && old.actor === actor && old.source === source && old.board === board) { next.set(key, old); continue; }
        const receipt = new AiChildIncomeReceipt(actor, board, { parentPlanId: parent.planId,
          childPlanId: binding.childPlanId, playerNumber, actorId: binding.actorId,
          sourceId: binding.sourceId, source, resourceType: binding.resourceType,
          commandId: binding.commandId, receiptId: binding.receiptId }, this.tick, (effect) => {
          if (this.effects.length >= 64) { this.effects = []; this.overflow = true; return; }
          this.effects.push(effect);
        });
        next.set(key, { receipt, actor, source, board });
      }
    }
    for (const [key, entry] of this.watched) if (next.get(key) !== entry) entry.receipt.dispose();
    this.watched.clear();
    for (const [key, entry] of next) this.watched.set(key, entry);
  }

  through(tick: number): readonly ChildEffect[] {
    return this.overflow ? [] : this.effects.filter((effect) => effect.evidence.tick <= tick);
  }
  committed(consumed: readonly ChildEffect[]): void {
    const accepted = new Set(consumed);
    this.effects = this.effects.filter((effect) => !accepted.has(effect));
  }
  dispose(): void { for (const entry of this.watched.values()) entry.receipt.dispose();
    this.watched.clear(); this.effects = []; this.overflow = false; }
}
