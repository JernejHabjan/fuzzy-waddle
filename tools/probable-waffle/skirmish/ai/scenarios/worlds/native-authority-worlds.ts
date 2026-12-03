import type { NativeScenarioWorld } from "../../contracts/scenarios/native-scenario-world.ts";
import { readFileSync } from "node:fs";
import { nativeScenarioWorld, tile, melee, producer } from "./native-scenario-worlds.ts";
import { control } from "./native-domain-worlds.ts";
import { actor, defaultContactRoles } from "./native-world-geometry.ts";
import { removeSharedOpponentEconomy } from "./native-scenario-roster-focus.ts";

/** Actual scarce/stress budgets, native duties and consumer-only receipt faults; no brain/claim/payment state injection. */
export function nativeAuthorityWorld(id, faction, branch): NativeScenarioWorld {
  const world = nativeScenarioWorld(id, faction, branch),
    enemy = faction === "Tivara" ? "Skaduwee" : "Tivara";
  world.actors = world.actors.filter((a) => !defaultContactRoles.includes(a.fixtureActorId));
  if (["H-06", "H-07", "H-10"].includes(id)) {
    // These cases need a real paid unit whose receipt can be withheld. The shared
    // eight-unit opening already satisfies the Skaduwee force target, so it only
    // researches and never reaches the authored production-receipt boundary.
    // H-10 also needs real new commands to fill its backlog; start with that same production deficit.
    world.actors = world.actors.filter(
      (actor) => !actor.fixtureActorId.startsWith("army-") || ["army-0", "army-1"].includes(actor.fixtureActorId)
    );
  }
  world.actors.push(actor("authority-target", "WorkMill", 1, 19, 27));
  world.initialOrders.push({ workerFixtureActorId: "worker-1", sourceFixtureActorId: "own-source", kind: "gather" });
  for (let i = 0; i < 4; i++)
    world.actors.push(actor(`authority-house-${i}`, faction === "Tivara" ? "Olival" : "Emberstone", 2, 43, 28 + i * 4));
  if (["H-10", "H-13"].includes(id)) {
    // These authority scenarios need the explicit target and own economy, not an opponent economy.
    removeSharedOpponentEconomy(world);
  }
  const focusedH06 = id === "H-06" && branch !== "applied";
  if (focusedH06 || id === "H-07") {
    world.requireFactionRoster = true;
    world.actors = world.actors.map((entry) =>
      entry.actorName === "Granary"
        ? { ...entry, actorName: faction === "Tivara" ? "TivaraGranary" : "SkaduweeGranary" }
        : entry
    );
  }
  if (["H-06", "H-07", "H-10", "H-15"].includes(id)) {
    world.receiptFault = {
      id: "original-ai-receipt",
      playerNumber: 2,
      fromTick: 1,
      throughTick: focusedH06
        ? branch === "late"
          ? 26
          : 8
        : id === "H-06"
          ? 1800
          : id === "H-07"
            ? 26
            : id === "H-10"
              ? branch === "resumed"
                ? 1200
                : 1800
              : branch === "late"
                ? 1000
                : 800,
      maximumCommands: id === "H-10" ? (branch === "below_capacity" ? 127 : 128) : 1,
      commandKind: id === "H-10" ? "any" : "production",
      ...(["H-10", "H-15"].includes(id) ? { holdHistory: true } : {}),
      ...(id === "H-06" && branch === "rejected" ? { contendQueue: true } : {}),
      ...(id === "H-07" && branch === "destroyed" ? { destroyOutput: true } : {})
    };
  }
  // Keep the real 128-record capacity and controls. Each world has its own test budget;
  // native timing still needs to establish whether this focused setup fits it.
  if (id === "H-10") {
    world.resourceStarts.find((start) => start.playerNumber === 2).amounts = {
      food: 50000,
      wood: 50000,
      stone: 10000,
      minerals: 10000
    };
    for (let i = 0; i < 6; i++)
      world.actors.push(
        actor(`stress-producer-${i}`, producer(faction), 2, 35 + (i % 2) * 5, 5 + Math.floor(i / 2) * 6)
      );
  }
  if (id === "H-13") {
    for (const [i, x, y] of [
      [0, 40, 9],
      [1, 40, 40],
      [2, 12, 40]
    ])
      world.actors.push(actor(`budget-base-${i}`, faction === "Tivara" ? "Sandhold" : "FrostForge", 2, x, y));
    world.resourceStarts.find((start) => start.playerNumber === 2).amounts = {
      food: 120,
      wood: branch === "executable" ? 350 : 150,
      stone: branch === "executable" ? 350 : 120,
      minerals: branch === "executable" ? 350 : 40
    };
    if (branch === "new_identity") {
      world.resourceStarts.find((start) => start.playerNumber === 2).amounts = {
        food: 120,
        wood: 1800,
        stone: 1800,
        minerals: 40
      };
      const baseBuilder = world.actors.find((entry) => entry.fixtureActorId === "worker-7");
      if (baseBuilder) baseBuilder.position = tile(44, 16);
      world.controls.push(
        control("ordinary-new-base", "worker-7", 200, {
          kind: "construct",
          actorName: faction === "Tivara" ? "Sandhold" : "FrostForge",
          worldPosition: tile(45, 20)
        })
      );
    }
    if (branch === "essential") world.resourceStarts.find((start) => start.playerNumber === 2).amounts.food = 0;
    if (branch === "essential")
      world.events.push({
        id: "loss-essential-house",
        tick: 200,
        kind: "destroy_owned_actor",
        owner: 2,
        objectName: faction === "Tivara" ? "Olival" : "Emberstone",
        fixtureActorId: "ready-house"
      });
  }
  if (id === "H-14") {
    // Keep a genuine army production deficit and put the scout on the open side of the authored water barrier.
    world.actors = world.actors.filter((entry) => !/^army-[2-7]$/.test(entry.fixtureActorId));
    world.actors.push(actor("harmless-scout", `${enemy}WorkerMale`, 1, 15, 10));
    world.actors.find((a) => a.fixtureActorId === "scout-probe").position = tile(26, 20);
    for (const tick of [200, 600, 1000]) {
      world.controls.push(
        control(`noise-show-${tick}`, "harmless-scout", tick, { kind: "move", worldPosition: tile(22, 10) }),
        control(`noise-leave-${tick}`, "harmless-scout", tick + 200, { kind: "move", worldPosition: tile(15, 10) })
      );
    }
    for (let y = 0; y < 19; y++) world.terrainPatches.push({ x: 25, y, terrain: "water", blocked: false });
    if (branch === "scarcity")
      world.resourceStarts.find((start) => start.playerNumber === 2).amounts = {
        food: 0,
        wood: 0,
        stone: 0,
        minerals: 0
      };
    if (branch === "supply_noise")
      world.events.push({
        id: "loss-noisy-house",
        tick: 600,
        kind: "destroy_owned_actor",
        owner: 2,
        objectName: faction === "Tivara" ? "Olival" : "Emberstone",
        fixtureActorId: "ready-house"
      });
  }
  if (id === "H-15") {
    for (let i = 0; i < 16; i++) {
      const role = `lethal-attacker-${i}`;
      world.actors.push(
        actor(
          role,
          melee(enemy),
          1,
          branch === "far" ? 5 + (i % 4) : 28 + (i % 4),
          branch === "far" ? 5 + Math.floor(i / 4) : 10 + Math.floor(i / 4)
        )
      );
      if (branch !== "far")
        world.controls.push(
          control(`lethal-attack-${i}`, role, 200, { kind: "attack", targetFixtureActorId: "original-home" })
        );
      else
        world.controls.push(
          control(`distant-hold-${i}`, role, 200, {
            kind: "move",
            worldPosition: tile(5 + (i % 4), 5 + Math.floor(i / 4))
          })
        );
      if (branch === "resolved")
        world.controls.push(
          control(`lethal-withdraw-${i}`, role, 1000, {
            kind: "move",
            worldPosition: tile(5 + (i % 4), 5 + Math.floor(i / 4))
          })
        );
    }
    if (branch === "far") world.actors.push(actor("distant-threat-observer", melee(faction), 2, 12, 8));
  }
  configureNativeRecoveryBudget(id, faction, branch, world);
  if (id === "H-30") {
    world.brainFault = { kind: branch, playerNumber: 2, fromTick: 200, throughTick: 800 };
    // Native production starts at tick 1180 for Skaduwee and tick 2280 for Tivara.
    // Release each held receipt before its reconciliation deadline, then sample a later decision.
    world.receiptFault = {
      id: "fault-reconciliation-control",
      playerNumber: 2,
      fromTick: 1,
      throughTick: faction === "Skaduwee" ? 1800 : 2800,
      maximumCommands: 1,
      commandKind: faction === "Skaduwee" ? "production" : "research",
      holdHistory: true
    };
  }
  return world;
}

/** Scarce recovery and priority scenarios retain exact original stock and paid-neighbor setup. */
function configureNativeRecoveryBudget(id: string, faction: string, branch: string, world: NativeScenarioWorld): void {
  if (id === "H-11") {
    world.recoveryStart = branch;
    world.initialOrders = [];
    const worker = world.actors.find((actor) => actor.fixtureActorId === "worker-1");
    if (worker) worker.position = tile(31, 22);
    world.actors = world.actors.filter(
      (actor) =>
        actor.fixtureActorId !== "ready-granary" &&
        !actor.fixtureActorId.startsWith("army-") &&
        actor.fixtureActorId !== "scout-probe" &&
        (!actor.fixtureActorId.startsWith("worker-") || (branch !== "bootstrap" && actor.fixtureActorId === "worker-1"))
    );
    const expansion = JSON.parse(
      readFileSync(
        new URL("../../testing/fixtures/native/placement/expansion-pressure-native-gameplay.json", import.meta.url),
        "utf8"
      )
    );
    world.existingActorBindings.push(
      ...structuredClone(
        expansion.recipe.variants[0].presetWorld.existingActorBindings.filter((actor) => actor.owner === null)
      )
    );
    world.sourceStocks = [...world.existingActorBindings, ...world.actors]
      .filter((actor) => actor.owner === null)
      .map((actor) => ({ fixtureActorId: actor.fixtureActorId, amount: 0 }));
    world.resourceStarts = world.resourceStarts.filter((start) => start.playerNumber !== 2);
  }
  if (id === "H-12") {
    world.proposalOrder = branch === "permuted" ? "reverse" : "forward";
    world.actors = world.actors.filter((actor) => actor.fixtureActorId !== "ready-producer");
    const bundleRoles = new Set([
      "worker-0",
      "worker-1",
      "worker-2",
      "worker-3",
      "worker-4",
      "worker-5",
      "worker-7",
      "ready-house",
      "own-deposit",
      "own-source",
      "ready-granary"
    ]);
    world.actors = world.actors.filter((actor) => bundleRoles.has(actor.fixtureActorId));
    world.initialOrders = world.initialOrders.filter((order) => order.workerFixtureActorId !== "enemy-worker");
    // Keep food bootstrapping out of the arbitration window. The later paid-neighbor site consumes
    // part of the starting wood before the competing decision; all contested windows afford either
    // the 60-wood Field or 200-wood/50-stone producer alone, but not their combined 260 wood.
    world.resourceStarts.find((start) => start.playerNumber === 2).amounts = {
      food: 300,
      wood: branch === "acyclic" ? 460 : branch === "paid_neighbor" ? 481 : 439,
      stone: 100,
      minerals: 0
    };
    if (branch === "paid_neighbor")
      world.constructionOrders = [
        {
          fixtureActorId: "paid-neighbor-site",
          actorName: faction === "Tivara" ? "Olival" : "Emberstone",
          builderFixtureActorIds: ["worker-7"],
          position: tile(44, 10)
        }
      ];
  }
}
