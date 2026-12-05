import { expect, test } from "@playwright/test";
import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { resourceServiceFixture } from "../service/skirmish-ai-runtime-resource-service-fixture";
import { openingCredits } from "./skirmish-ai-runtime-opening-credits";

test("opening food credit must follow a harvest of the same field cargo", () => {
  const { capture } = resourceServiceFixture();
  const harvest = capture.facts.find((fact) => fact.kind === "spatial_authority" &&
    fact.spatial.kind === "resource_service" && fact.spatial.phase === "cargo_changed" &&
    fact.spatial.change.reason === "added");
  const credit = capture.facts.find((fact) => fact.kind === "spatial_authority" &&
    fact.spatial.kind === "resource_service" && fact.spatial.phase === "resource_credit");
  if (!harvest || harvest.kind !== "spatial_authority" || harvest.spatial.kind !== "resource_service" ||
    harvest.spatial.phase !== "cargo_changed" || !harvest.spatial.target || !credit ||
    credit.kind !== "spatial_authority" || credit.spatial.kind !== "resource_service" ||
    credit.spatial.phase !== "resource_credit" || !credit.spatial.before) throw new Error("opening_credit_fixture_missing");
  const amount = credit.spatial.amount;
  const before = credit.spatial.before;
  const fieldHarvest = { ...harvest, sequence: 10, spatial: { ...harvest.spatial,
    target: { ...harvest.spatial.target, canonicalObjectName: ObjectNames.Field }, cargoId: 7,
    change: { ...harvest.spatial.change, resourceType: ResourceType.Food } } };
  const foodCredit = { ...credit, sequence: 11, spatial: { ...credit.spatial, cargoId: 7,
    source: fieldHarvest.spatial.source, resourceType: ResourceType.Food,
    after: { ...before, [ResourceType.Food]: (before[ResourceType.Food] ?? 0) + amount },
    callbackAmounts: { [ResourceType.Food]: amount } } };
  const sample = { ...capture, facts: [fieldHarvest, foodCredit] };
  expect(openingCredits(sample)).toEqual({ firstIncome: true, fieldFood: true });
  expect(openingCredits({ ...sample, facts: [fieldHarvest, { ...foodCredit,
    spatial: { ...foodCredit.spatial, cargoId: 8 } }] })).toEqual({ firstIncome: true, fieldFood: false });
});
