import { strict as assert } from "node:assert";
import { test } from "node:test";
import { classicPureSelection } from "../classic-pure-selection.ts";

test("classic selections preserve exact, independently attributed controls", () => {
  const file = "libs/games/probable-waffle/gameplay/src/lib/classic.spec.ts";
  const selection = classicPureSelection([{ id: "C-06" }], [
    { scenarioId: "C-06", tests: [{ file, title: "separate opponents" }] }
  ]);
  assert.ok(selection);
  assert.match("suite separate opponents", new RegExp(selection.fileSelections[0].testNamePattern));
  assert.throws(() => classicPureSelection([{ id: "C-06" }], []), /cannot_expand_unbound/);
});
