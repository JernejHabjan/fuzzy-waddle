import type { NativeScenarioWorld } from "../../contracts/scenarios/native-scenario-world.ts";
import { actor, producer } from "./native-world-geometry.ts";

/** Self-contained two-producer world for PRO-05 (decoupled from the retired PRO-02 capacity control). */
export function nativeProductionReplacementWorld(faction: string, branch: string): NativeScenarioWorld {
  const producerName = producer(faction);
  const workerName = faction === "Tivara" ? "TivaraWorkerMale" : "SkaduweeWorkerMale";
  const housingName = faction === "Tivara" ? "Olival" : "Emberstone";
  return {
    fixtureId: "producer-replacement",
    requireFactionRoster: true,
    actors: [
      actor("producer-1", producerName, 2, 35, 27),
      actor("producer-2", producerName, 2, 40, 24),
      actor("housing", housingName, 2, 39, 18),
      actor("granary", "Granary", 2, 38, 31),
      actor("field", "Field", 2, 34, 34),
      actor("worker-1", workerName, 2, 36, 33),
      actor("worker-2", workerName, 2, 37, 33),
      actor("worker-3", workerName, 2, 36, 23),
      actor("worker-4", workerName, 2, 37, 23),
      actor("worker-5", workerName, 2, 36, 24),
      actor("worker-6", workerName, 2, 37, 24),
      actor("field-2", "Field", 2, 38, 35),
      actor("field-3", "Field", 2, 42, 35),
      actor("field-4", "Field", 2, 42, 30)
    ],
    // Exactly enough wood/stone for one replacement producer; no extra funds for a second site.
    resourceGrants: [],
    resourceStarts: [{ playerNumber: 2, amounts: { food: 0, wood: 200, stone: 50, minerals: 0 } }],
    initialOrders: [{ workerFixtureActorId: "worker-1", sourceFixtureActorId: "field", kind: "gather" }],
    events:
      branch === "loss"
        ? [
            {
              id: "producer-loss",
              tick: 3,
              kind: "destroy_owned_actor",
              owner: 2,
              objectName: producerName,
              fixtureActorId: "producer-1"
            }
          ]
        : []
  };
}
