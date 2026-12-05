import { expect, test } from "@playwright/test";
import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";
import { h12FirstEligibleFailures, h12OriginalContention } from "./skirmish-ai-h12-first-eligible";

test("H-12 identifies only separately affordable and jointly unaffordable native contenders", () => {
  const field = { kind: "construct", objectName: ObjectNames.Field, intentId: "field" };
  const producer = { kind: "construct", objectName: ObjectNames.AnkGuard, intentId: "producer" };
  const frame = {
    sequence: 1, tick: 2,
    decision: {
      decisions: [{ intent: field }, { intent: producer }],
      acceptedIntents: [field],
      input: {
        resources: [
          { resourceType: ResourceType.Wood, stockpile: 257, reservedUnspent: 0, obligationsDue: 0 },
          { resourceType: ResourceType.Stone, stockpile: 50, reservedUnspent: 0, obligationsDue: 0 }
        ],
        capabilityCatalog: { entries: [
          { sourceObjectName: ObjectNames.Field, constructionProfile: { resourceCost: { wood: 60 } } },
          { sourceObjectName: ObjectNames.AnkGuard, constructionProfile: { resourceCost: { wood: 200, stone: 50 } } }
        ] }
      }
    }
  };
  const context = (frames: unknown[]) => ({ frames, facts: [], roles: {}, capture: { facts: [] } }) as unknown as
    ReturnType<typeof nativeScenarioContext>;
  expect(h12OriginalContention(context([frame]))?.loser.intentId).toBe("producer");
  expect(h12FirstEligibleFailures(context([frame]))).toEqual(["bundles_first_eligible_credit_or_admission_missing"]);
  const bothFit = structuredClone(frame);
  bothFit.decision.input.resources[0]!.stockpile = 260;
  expect(h12OriginalContention(context([bothFit]))).toBeUndefined();
  const noWinner = structuredClone(frame);
  noWinner.decision.acceptedIntents = [];
  expect(h12OriginalContention(context([noWinner]))).toBeUndefined();
});
