import { strict as assert } from "node:assert";
import { test } from "node:test";
import { combatPureSelection } from "../combat-pure-selection.ts";

test("combat selections use bound controls and reject missing bindings", () => {
  const file = "libs/games/probable-waffle/gameplay/src/lib/combat.spec.ts";
  const cases = [{ scenarioId: "RAID-03", tests: [{ file, title: "original ingress" }] }];
  const selection = combatPureSelection([{ id: "RAID-03" }], cases);
  assert.ok(selection);
  assert.match("suite original ingress", new RegExp(selection.fileSelections[0].testNamePattern));
  assert.throws(() => combatPureSelection([{ id: "RAID-03" }], []), /cannot_expand_unbound/);
});
