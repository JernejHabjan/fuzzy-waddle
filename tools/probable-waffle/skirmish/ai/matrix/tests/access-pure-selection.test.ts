import { strict as assert } from "node:assert";
import { test } from "node:test";
import { accessPureSelection } from "../access-pure-selection.ts";

const file = "libs/games/probable-waffle/gameplay/src/lib/access.spec.ts";
const cases = [
  { scenarioId: "DOMAIN-01", tests: [{ file, title: "shared coast" }] },
  { scenarioId: "DOMAIN-02", tests: [{ file, title: "shared coast" }] },
  { scenarioId: "DOMAIN-04", tests: [{ file, title: "boarding timeout" }] }
];

test("single and joint access selections retain exact bound controls", () => {
  const one = accessPureSelection([{ id: "DOMAIN-01" }], cases.slice(0, 1));
  const pair = accessPureSelection([{ id: "DOMAIN-01" }, { id: "DOMAIN-02" }], cases.slice(0, 2));
  const recovery = accessPureSelection([{ id: "DOMAIN-04" }], cases.slice(2));
  assert.ok(one && pair && recovery);
  assert.match("suite shared coast", new RegExp(one.fileSelections[0].testNamePattern));
  assert.match("suite shared coast", new RegExp(pair.fileSelections[0].testNamePattern));
  assert.doesNotMatch("suite boarding timeout", new RegExp(one.fileSelections[0].testNamePattern));
  assert.match("suite boarding timeout", new RegExp(recovery.fileSelections[0].testNamePattern));
  assert.deepEqual(one.projects, ["gameplay"]);
});

test("unbound or repeated access IDs fail closed", () => {
  assert.throws(() => accessPureSelection([{ id: "DOMAIN-01" }], []), /cannot_expand_unbound/);
  assert.throws(() => accessPureSelection([{ id: "DOMAIN-01" }, { id: "DOMAIN-01" }], [cases[0], cases[0]]),
    /cannot_expand_unbound/);
  assert.throws(() => accessPureSelection([{ id: "DOMAIN-06" }], []), /cannot_expand_unbound/);
  assert.equal(accessPureSelection([{ id: "SCOUT-01" }], []), null);
});
