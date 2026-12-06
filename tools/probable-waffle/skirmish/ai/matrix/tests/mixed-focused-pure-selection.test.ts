import { strict as assert } from "node:assert";
import { test } from "node:test";
import { mixedFocusedPureSelection } from "../mixed-focused-pure-selection.ts";

test("mixed combat and strategy IDs retain only their independently bound controls", () => {
  const file = "libs/games/probable-waffle/gameplay/src/lib/shared.spec.ts";
  const rows = [
    { id: "RAID-03", group: "combat" },
    { id: "STRAT-02", group: "strategy" },
    { id: "STRAT-03", group: "strategy" }
  ];
  const cases = [
    { scenarioId: "RAID-03", tests: [{ file, title: "shared setup" }] },
    { scenarioId: "STRAT-02", tests: [{ file, title: "limited response" }] },
    { scenarioId: "STRAT-03", tests: [{ file, title: "escalated response" }] }
  ];
  const selection = mixedFocusedPureSelection(rows, cases);
  assert.ok(selection);
  assert.equal(selection.fileSelections.length, 1);
  const pattern = new RegExp(selection.fileSelections[0].testNamePattern);
  for (const title of ["shared setup", "limited response", "escalated response"]) {
    assert.match(`suite ${title}`, pattern);
  }
  assert.doesNotMatch("suite unrelated case", pattern);
  assert.throws(() => mixedFocusedPureSelection(rows, cases.slice(0, 2)), /cannot_expand_unbound/);
});
