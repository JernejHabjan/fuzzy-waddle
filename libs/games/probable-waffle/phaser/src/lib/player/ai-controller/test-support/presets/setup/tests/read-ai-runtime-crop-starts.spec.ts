import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { readAiRuntimePresetRoles } from "../read-ai-runtime-preset-roles";

const preset = {
  fixtureId: "crop-recovery",
  provenance: { sourceRevision: "a".repeat(40), fixtureDigest: "fnv1a32:12345678" },
  actors: [{ fixtureActorId: "field", actorName: ObjectNames.Field, owner: 2, position: { x: 0, y: 0, z: 0 } }],
  resourceGrants: []
};

it("accepts one bounded, still-growing crop and rejects invalid identities or ready crops", () => {
  const start = { fixtureActorId: "field", growthPercent: 80 };
  expect(readAiRuntimePresetRoles({ ...preset, cropStarts: [start] })).not.toBeNull();
  for (const cropStarts of [
    [start, start],
    [{ ...start, fixtureActorId: "missing" }],
    [{ ...start, growthPercent: -1 }],
    [{ ...start, growthPercent: 100 }],
    [{ ...start, growthPercent: NaN }],
    [{ ...start, tender: "worker" }]
  ]) expect(readAiRuntimePresetRoles({ ...preset, cropStarts })).toBeNull();
});
