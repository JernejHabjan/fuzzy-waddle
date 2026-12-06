import { strict as assert } from "node:assert";
import { test } from "node:test";
import { debugPureSelection } from "../debug-pure-selection.ts";

test("debug selections use bound lookup and quota controls", () => {
  const file = "libs/games/probable-waffle/gameplay/src/lib/debug.spec.ts";
  const selection = debugPureSelection([{ id: "DBG-02" }], [
    { scenarioId: "DBG-02", tests: [{ file, title: "why-not lookup" }] }
  ]);
  assert.ok(selection);
  assert.match("suite why-not lookup", new RegExp(selection.fileSelections[0].testNamePattern));
  assert.throws(() => debugPureSelection([{ id: "DBG-06" }], []), /cannot_expand_unbound/);
});
