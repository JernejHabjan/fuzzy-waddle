import { strict as assert } from "node:assert";
import { test } from "node:test";
import { placementPureSelection } from "../placement-pure-selection.ts";

test("placement and expansion IDs use only their bound owner controls", () => {
  const file = "libs/games/probable-waffle/gameplay/src/lib/placement.spec.ts";
  const cases = [{ scenarioId: "PLACE-03", tests: [{ file, title: "reserved prefix" }] }];
  const selection = placementPureSelection([{ id: "PLACE-03" }], cases);
  assert.ok(selection);
  assert.match("suite reserved prefix", new RegExp(selection.fileSelections[0].testNamePattern));
  assert.doesNotMatch("suite other case", new RegExp(selection.fileSelections[0].testNamePattern));
  assert.throws(() => placementPureSelection([{ id: "EXP-01" }], []), /cannot_expand_unbound/);
});
