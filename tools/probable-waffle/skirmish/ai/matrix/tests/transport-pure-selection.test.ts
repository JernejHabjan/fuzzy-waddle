import { strict as assert } from "node:assert";
import { test } from "node:test";
import { transportPureSelection } from "../transport-pure-selection.ts";

test("H-29 selects its bound handoff control", () => {
  const file = "libs/games/probable-waffle/gameplay/src/lib/transport.spec.ts";
  const selection = transportPureSelection([{ id: "H-29" }], [
    { scenarioId: "H-29", tests: [{ file, title: "release ownership" }] }
  ]);
  assert.ok(selection);
  assert.match("suite release ownership", new RegExp(selection.fileSelections[0].testNamePattern));
  assert.throws(() => transportPureSelection([{ id: "H-29" }], []), /cannot_expand_unbound/);
});
