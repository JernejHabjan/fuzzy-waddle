import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import { validOriginalDefenseRoles } from "../skirmish-matrix-fixtures.ts";

const fixture = JSON.parse(readFileSync(
  new URL("../../../testing/fixtures/native/access/defense-native-gameplay.json", import.meta.url), "utf8"
));

test("DOMAIN-06 requires distinct authored defense roles with the declared types and owners", () => {
  const assertion = fixture.assertions["DOMAIN-06"];
  assert.equal(validOriginalDefenseRoles(fixture.recipe, assertion), true);
  for (const change of [
    (copy) => { copy.assertions["DOMAIN-06"].requiredDefenseActorRoles = []; },
    (copy) => { copy.assertions["DOMAIN-06"].requiredDefenseTargetRoles = ["missing"]; },
    (copy) => { copy.assertions["DOMAIN-06"].requiredDefenseTargetRoles = ["ai-slinger-1"]; },
    (copy) => { copy.recipe.variants[0].presetWorld.actors[0].owner = 1; },
    (copy) => { copy.recipe.variants[0].presetWorld.actors[0].actorName = "TivaraWorkerMale"; }
  ]) {
    const copy = structuredClone(fixture);
    change(copy);
    assert.equal(validOriginalDefenseRoles(copy.recipe, copy.assertions["DOMAIN-06"]), false);
  }
});
