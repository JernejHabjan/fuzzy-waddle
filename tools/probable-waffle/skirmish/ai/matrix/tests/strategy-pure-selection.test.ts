import { strict as assert } from "node:assert";
import { test } from "node:test";
import { strategyPureSelection } from "../strategy-pure-selection.ts";

test("strategy selects exact owner evidence, including separately selectable victory", () => {
  const file = "libs/games/probable-waffle/gameplay/src/lib/strategy.spec.ts";
  const selection = strategyPureSelection([{ id: "STRAT-08" }], [
    { scenarioId: "STRAT-08", tests: [{ file, title: "finishing decision" }] }
  ]);
  assert.ok(selection);
  assert.match("suite finishing decision", new RegExp(selection.fileSelections[0].testNamePattern));
  assert.throws(() => strategyPureSelection([{ id: "STRAT-08" }], []), /cannot_expand_unbound/);
});
