import { strict as assert } from "node:assert";
import { test } from "node:test";
import { lifecyclePureSelection } from "../lifecycle-pure-selection.ts";

test("lifecycle selection matches the expanded saved-state control exactly", () => {
  const file = "libs/games/probable-waffle/gameplay/src/lib/save.spec.ts";
  const selected = "H-31 preserves 1 migration";
  const selection = lifecyclePureSelection([{ id: "H-31" }], [
    { scenarioId: "H-31", tests: [{ file, title: selected }] }
  ]);
  assert.ok(selection);
  assert.match(`suite ${selected}`, new RegExp(selection.fileSelections[0].testNamePattern));
  assert.doesNotMatch("suite H-31 preserves 0 migration", new RegExp(selection.fileSelections[0].testNamePattern));
  assert.throws(() => lifecyclePureSelection([{ id: "H-31" }], []), /cannot_expand_unbound/);
});
