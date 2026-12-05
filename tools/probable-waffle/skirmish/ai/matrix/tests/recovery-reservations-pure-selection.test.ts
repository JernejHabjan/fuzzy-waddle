import { strict as assert } from "node:assert";
import { test } from "node:test";
import { recoveryReservationsPureSelection } from "../recovery-reservations-pure-selection.ts";

test("one ID selects its exact bound proof and non-ID control", () => {
  const rows = [{ id: "H-01" }];
  const cases = [{
    scenarioId: "H-01",
    tests: [
      { file: "recovery.spec.ts", title: "H-01: retry" },
      { file: "income.spec.ts", title: "independent income (control)" }
    ]
  }];
  const selection = recoveryReservationsPureSelection(rows, cases);
  assert.ok(selection);
  assert.match("independent income (control)", new RegExp(selection.testNamePattern));
  assert.match("suite independent income (control)", new RegExp(selection.testNamePattern));
  assert.doesNotMatch("suite independent income (control) extended", new RegExp(selection.testNamePattern));
  assert.match("income.spec.ts", new RegExp(selection.testPathPattern));
  assert.doesNotMatch("unrelated scenario", new RegExp(selection.testNamePattern));
  const recovery = selection.fileSelections.find((entry) => new RegExp(entry.testPathPattern).test("recovery.spec.ts"));
  const income = selection.fileSelections.find((entry) => new RegExp(entry.testPathPattern).test("income.spec.ts"));
  assert.ok(recovery && income);
  assert.match("H-01: retry", new RegExp(recovery.testNamePattern));
  assert.doesNotMatch("H-01: retry", new RegExp(income.testNamePattern));
  assert.doesNotMatch("independent income (control)", new RegExp(recovery.testNamePattern));
});

test("mixed or unbound focused selections cannot fall back to a broad category", () => {
  assert.throws(
    () => recoveryReservationsPureSelection([{ id: "H-01" }, { id: "ECO-01" }], []),
    /focused_pure_selection_cannot_expand/
  );
  assert.throws(() => recoveryReservationsPureSelection([{ id: "H-02" }], []), /focused_pure_selection_cannot_expand/);
  assert.throws(() => recoveryReservationsPureSelection([{ id: "H-02" }], [{ scenarioId: "H-01", tests: [] }]),
    /focused_pure_selection_cannot_expand/);
  assert.throws(() => recoveryReservationsPureSelection([{ id: "H-02" }, { id: "H-02" }], [
    { scenarioId: "H-02", tests: [] }, { scenarioId: "H-02", tests: [] }
  ]), /focused_pure_selection_cannot_expand/);
});

test("H-11 selects each project containing a bound component proof", () => {
  const cases = [{ scenarioId: "H-11", tests: [
    { file: "libs/games/probable-waffle/gameplay/src/lib/recovery.spec.ts", title: "decision" },
    { file: "libs/games/probable-waffle/phaser/src/lib/pricing.spec.ts", title: "definition price" }
  ] }];
  assert.deepEqual(recoveryReservationsPureSelection([{ id: "H-11" }], cases)?.projects, ["gameplay", "phaser"]);
});

test("expanded parameterized titles are selected exactly, without their sibling cases", () => {
  const file = "libs/games/probable-waffle/phaser/src/lib/pricing.spec.ts";
  const selected = "H-11 independently prices the legal Tivara prerequisite vector for bootstrap";
  const sibling = "H-11 independently prices the legal Tivara prerequisite vector for one_worker";
  const selection = recoveryReservationsPureSelection([{ id: "H-11" }], [{
    scenarioId: "H-11", tests: [{ file, title: selected }]
  }]);
  assert.ok(selection);
  const job = selection.fileSelections[0];
  assert.ok(job);
  const pattern = new RegExp(job.testNamePattern);
  assert.match(`pricing ${selected}`, pattern);
  assert.doesNotMatch(`pricing ${sibling}`, pattern);
  assert.doesNotMatch(`pricing ${selected} extra`, pattern);
});
