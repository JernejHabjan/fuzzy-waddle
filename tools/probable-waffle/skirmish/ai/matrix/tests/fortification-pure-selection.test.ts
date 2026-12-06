import { strict as assert } from "node:assert";
import { test } from "node:test";
import { fortificationPureSelection } from "../fortification-pure-selection.ts";

test("fortification selections preserve their exact bound test titles", () => {
  const file = "libs/games/probable-waffle/gameplay/src/lib/wall.spec.ts";
  const cases = [{ scenarioId: "WALL-02", tests: [{ file, title: "opening remains passable" }] }];
  const selection = fortificationPureSelection([{ id: "WALL-02" }], cases);
  assert.ok(selection);
  assert.match("suite opening remains passable", new RegExp(selection.fileSelections[0].testNamePattern));
  assert.doesNotMatch("suite other opening", new RegExp(selection.fileSelections[0].testNamePattern));
  assert.throws(() => fortificationPureSelection([{ id: "H-28" }], []), /cannot_expand_unbound/);
});
