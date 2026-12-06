import { strict as assert } from "node:assert";
import { test } from "node:test";
import { scoutingPureSelection } from "../scouting-pure-selection.ts";

test("scouting selects each project and its own bound title", () => {
  const cases = [{ scenarioId: "SCOUT-05", tests: [
    { file: "libs/games/probable-waffle/gameplay/src/lib/brain.spec.ts", title: "decision" },
    { file: "libs/games/probable-waffle/phaser/src/lib/sight.spec.ts", title: "projection" }
  ] }];
  const selected = scoutingPureSelection([{ id: "SCOUT-05" }], cases);
  assert.ok(selected);
  assert.deepEqual(selected.projects, ["gameplay", "phaser"]);
  assert.match("suite decision", new RegExp(selected.fileSelections[0].testNamePattern));
  assert.doesNotMatch("suite projection", new RegExp(selected.fileSelections[0].testNamePattern));
  assert.throws(() => scoutingPureSelection([{ id: "SCOUT-05" }], []), /cannot_expand_unbound/);
});
