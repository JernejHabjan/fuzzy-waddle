import { EventEmitter } from "node:events";
import type { ProbableWaffleScene } from "../../../../../../core/probable-waffle.scene";
import type { AiIntent } from "@fuzzy-waddle/probable-waffle-gameplay";
import { ObjectNames, ProbableWaffleAiDifficulty } from "@fuzzy-waddle/probable-waffle-protocol";
import { createAiProfileConfig } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/profiles/ai-profile-defaults";
import type { AiProposalManager, AiManagerProposal } from
  "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/planning/coordination/ai-manager-proposal";
import { createAiProductionPolicyFixture } from
  "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/testing/fixtures/production/ai-production-policy-fixture";
import { readAiRuntimeBrowserTestConfig } from "../../../browser/ai-runtime-browser-test-config";
import { createAiRuntimeBrainHooks, AI_RUNTIME_BRAIN_FAULT_EVENT } from "../create-ai-runtime-brain-hooks";
import { AI_RUNTIME_PROPOSAL_ORDER_EVENT } from "../../../authority/controls/ai-runtime-proposal-order";
import { AI_RUNTIME_ARBITRATION_INPUT_EVENT } from "../../../authority/controls/ai-runtime-arbitration-input";

jest.mock("../../../browser/ai-runtime-browser-test-config", () => ({ readAiRuntimeBrowserTestConfig: jest.fn() }));
jest.mock("@fuzzy-waddle/environments/environment", () => ({ environment: { production: false } }));

const originalWindow = Object.getOwnPropertyDescriptor(globalThis, "window");
beforeAll(() => {
  if (!originalWindow) Object.defineProperty(globalThis, "window", { configurable: true, value: {} });
});
afterAll(() => {
  if (!originalWindow) Reflect.deleteProperty(globalThis, "window");
});

function intent(id: string): AiIntent {
  return { kind: "stop", intentId: `intent:${id}`, effectId: `effect:${id}`, planId: "plan:opening", demandId: null,
    lane: "essential_economy", proposedTick: 200, urgencyClass: 1, utility: 900,
    preconditions: [], claims: [], actorIds: [id], reasonCode: "native-proposer-result" };
}

it("reverses combined real proposals across managers and records one bounded identity sample", () => {
  const f = createAiProductionPolicyFixture(), events = new EventEmitter();
  (readAiRuntimeBrowserTestConfig as jest.Mock).mockReturnValue({ presetWorld: { proposalOrder: "reverse" } });
  const observer = jest.fn();
  events.on(AI_RUNTIME_PROPOSAL_ORDER_EVENT, observer);
  const batch: AiManagerProposal = { managerId: "macro", lane: "essential_economy", evaluated: true,
    intents: [intent("a"), intent("b")], reasons: [] };
  const manager: AiProposalManager = { managerId: "macro", propose: jest.fn(() => batch) };
  const hooks = createAiRuntimeBrainHooks({ events } as unknown as ProbableWaffleScene, 2);
  expect(hooks?.propose?.(manager, f.observation, f.state)).toBe(batch);
  const construction = (id: string, objectName: ObjectNames): AiIntent => ({
    ...intent(id), kind: "construct", objectName, builderIds: [id], logicalPosition: { x: 1, y: 1, z: 0 }, siteKey: id
  } as AiIntent);
  const acrossManagers = [construction("field", ObjectNames.Field), intent("other-manager"),
    construction("producer", ObjectNames.AnkGuard)];
  expect(hooks?.orderProposals?.(acrossManagers, 200)).toEqual([...acrossManagers].reverse());
  expect(hooks?.orderProposals?.(acrossManagers, 201)).toEqual([...acrossManagers].reverse());
  expect(observer).toHaveBeenCalledTimes(1);
  expect(observer).toHaveBeenCalledWith(expect.objectContaining({ managerId: "arbitration", tick: 200,
    before: acrossManagers.map((entry) => entry.intentId),
    after: [...acrossManagers].reverse().map((entry) => entry.intentId) }));
  expect(batch.intents.map((entry) => entry.intentId)).toEqual(["intent:a", "intent:b"]);
  events.emit("shutdown");
  expect(hooks?.propose?.(manager, f.observation, f.state)).toBe(batch);
  expect(hooks?.orderProposals?.(acrossManagers, 202)).toBe(acrossManagers);
  expect(observer).toHaveBeenCalledTimes(1);
  expect(manager.propose).toHaveBeenCalledTimes(2);
});

it("never invents an intent when a selected NaN boundary has no real output", () => {
  const f = createAiProductionPolicyFixture(), events = new EventEmitter(), observed = jest.fn();
  (readAiRuntimeBrowserTestConfig as jest.Mock).mockReturnValue({ presetWorld: {
    brainFault: { kind: "nan", playerNumber: 2, fromTick: 200, throughTick: 800 }
  } });
  events.on(AI_RUNTIME_BRAIN_FAULT_EVENT, observed);
  const manager: AiProposalManager = { managerId: "macro", propose: () => ({
    managerId: "macro", lane: "essential_economy", evaluated: true, intents: [], reasons: []
  }) };
  const hooks = createAiRuntimeBrainHooks({ events } as unknown as ProbableWaffleScene, 2);
  expect(hooks?.propose?.(manager, f.observation, f.state).intents).toEqual([]);
  expect(observed).not.toHaveBeenCalled();
});

it("H-12 captures real arbitration inputs through the later single-proposal decision and fences overflow", () => {
  const f = createAiProductionPolicyFixture(), events = new EventEmitter(), observed = jest.fn();
  (readAiRuntimeBrowserTestConfig as jest.Mock).mockReturnValue({ presetWorld: { proposalOrder: "reverse" } });
  events.on(AI_RUNTIME_ARBITRATION_INPUT_EVENT, observed);
  const hooks = createAiRuntimeBrainHooks({ events } as unknown as ProbableWaffleScene, 2);
  const construction = (id: string, objectName: ObjectNames): AiIntent => ({
    ...intent(id), kind: "construct", objectName, builderIds: [id], logicalPosition: { x: 1, y: 1, z: 0 }, siteKey: id
  } as AiIntent);
  const proposals = [construction("field", ObjectNames.Field), construction("producer", ObjectNames.AnkGuard)];
  const input = { observation: f.observation, state: f.state, preDecisions: [],
    profile: createAiProfileConfig(ProbableWaffleAiDifficulty.Medium), spendingBudget: undefined };
  expect(hooks?.orderProposals?.(proposals, 200, input)).toEqual([...proposals].reverse());
  const remaining = [proposals[0]!];
  expect(hooks?.orderProposals?.(remaining, 201, input)).toEqual(remaining);
  expect(observed).toHaveBeenNthCalledWith(1, expect.objectContaining({ status: "captured", tick: 200,
    input, proposals: [...proposals].reverse() }));
  expect(observed).toHaveBeenNthCalledWith(2, expect.objectContaining({ status: "captured", tick: 201,
    input, proposals: remaining }));
  for (let tick = 202; tick <= 265; tick++) hooks?.orderProposals?.(remaining, tick, input);
  expect(observed.mock.calls.filter(([record]) => record.status === "overflow")).toHaveLength(1);
  expect(hooks?.orderProposals?.(remaining, 266, input)).toEqual(remaining);
  expect(observed.mock.calls.filter(([record]) => record.status === "overflow")).toHaveLength(1);
});
