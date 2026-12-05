import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { readAiRuntimePresetRoles } from "../read-ai-runtime-preset-roles";

it("H-12 accepts only an owned, bounded native paid-neighbor staging order", () => {
  const preset = {
    fixtureId: "paid-neighbor-control",
    provenance: { sourceRevision: "a".repeat(40), fixtureDigest: "fnv1a32:12345678" },
    actors: [{ fixtureActorId: "builder", actorName: ObjectNames.TivaraWorkerMale, owner: 2,
      position: { x: 0, y: 0, z: 0 } }],
    constructionOrders: [{ fixtureActorId: "neighbor", actorName: ObjectNames.Olival,
      builderFixtureActorIds: ["builder"], position: { x: 0, y: 0, z: 0 } }],
    proposalOrder: "forward",
    stagedPaidNeighbor: { fixtureActorId: "neighbor", deadlineTick: 10 }
  };
  expect(readAiRuntimePresetRoles(preset)).not.toBeNull();
  for (const invalid of [
    { ...preset, stagedPaidNeighbor: { fixtureActorId: "neighbor", deadlineTick: 0 } },
    { ...preset, stagedPaidNeighbor: { fixtureActorId: "missing", deadlineTick: 10 } },
    { ...preset, proposalOrder: undefined },
    { ...preset, recoveryStart: "bootstrap" },
    { ...preset, actors: [{ ...preset.actors[0], owner: 1 }] }
  ]) expect(readAiRuntimePresetRoles(invalid)).toBeNull();
});
