import { strict as assert } from "node:assert";
import { test } from "node:test";
import { accessPureSelection } from "../access-pure-selection.ts";

test("each coastal ID and their joint selection use the same focused component control", () => {
  const first = accessPureSelection([{ id: "DOMAIN-01" }]);
  const second = accessPureSelection([{ id: "DOMAIN-02" }]);
  const pair = accessPureSelection([{ id: "DOMAIN-01" }, { id: "DOMAIN-02" }]);
  assert.ok(first);
  assert.deepEqual(first, second);
  assert.deepEqual(first, pair);
  assert.deepEqual(first.projects, ["gameplay"]);
  assert.equal(accessPureSelection([{ id: "DOMAIN-01" }, { id: "DOMAIN-03" }]), null);
});

test("air-only selection excludes the coastal controls and a mixed selection includes both", () => {
  const air = accessPureSelection([{ id: "DOMAIN-05" }]);
  const mixed = accessPureSelection([{ id: "DOMAIN-01" }, { id: "DOMAIN-05" }]);
  assert.ok(air);
  assert.ok(mixed);
  assert.doesNotMatch(air.testNamePattern, /DOMAIN-01/);
  assert.match(mixed.testNamePattern, /DOMAIN-01/);
  assert.match(mixed.testNamePattern, /DOMAIN-05/);
});
