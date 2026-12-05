export const AI_RUNTIME_PROPOSAL_ORDER_EVENT = "ai-runtime-proposal-order";

/** First combined arbitration input containing Field and another construction, before ranking. */
export interface AiRuntimeProposalOrder {
  readonly playerNumber: 2;
  readonly tick: number;
  readonly managerId: string;
  readonly order: "forward" | "reverse";
  readonly before: readonly string[];
  readonly after: readonly string[];
}
