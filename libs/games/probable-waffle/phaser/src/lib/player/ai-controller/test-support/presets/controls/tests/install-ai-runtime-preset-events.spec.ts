import type Phaser from "phaser";
import { Subject } from "rxjs";
import { EventEmitter } from "node:events";
import { ObjectNames, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { ResourceServiceObservation } from "../../../../../../entity/components/resource/resource-service-observation";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getActorComponent } from "../../../../../../data/actor-component";
import { HealthComponent } from "../../../../../../entity/components/combat/components/health-component";
import { ConstructionSiteComponent } from "../../../../../../entity/components/construction/construction-site-component";
import type GameProbableWaffleScene from "../../../../../../world/scenes/GameProbableWaffleScene";
import { ActorIndexSystem } from "../../../../../../world/services/ActorIndexSystem";
import { SimulationTickService } from "../../../../../../world/services/simulation-tick.service";
import { CommandBusService } from "../../../../../../world/services/multiplayer/command-bus.service";
import { AI_INTENT_COMMAND_DISPATCH_EVENT } from "../../../../commands/ai-intent-command-dispatch-event";
import { getSceneService } from "../../../../../../world/services/scene-component-helpers";
import { readAiRuntimeBrowserTestConfig, recordAiRuntimePresetEvent } from "../../../browser/ai-runtime-browser-test-config";
import type { AiRuntimePresetWorld } from "../../setup/ai-runtime-preset-world";
import { installAiRuntimePresetEvents } from "../install-ai-runtime-preset-events";
import { applyAiRuntimePresetWorld } from "../../setup/apply-ai-runtime-preset-world";
import type { SceneActorCreator } from "../../../../../../world/services/scene-actor-creator";

jest.mock("../../../../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../../../../world/services/scene-component-helpers", () => ({ getSceneService: jest.fn() }));
jest.mock("../../../browser/ai-runtime-browser-test-config", () => ({
  recordAiRuntimePresetEvent: jest.fn(),
  readAiRuntimeBrowserTestConfig: jest.fn(),
  recordAiRuntimePresetApplication: jest.fn()
}));
jest.mock("../../../production/capture/install-ai-runtime-production-capture", () => ({ installAiRuntimeProductionCapture: jest.fn() }));

function setup(pinned = true, cancellation = false, finished = false, cargoTriggered = false, attackTriggered = false,
  recoveryTriggered = false) {
  const tick$ = new Subject<void>();
  const commandOutcome$ = new Subject<Record<string, unknown>>();
  const events = new EventEmitter();
  const onShutdown = new Subject<void>();
  const ticks = { currentTick: 0, tick$ };
  const scene = {
    baseGameData: { gameInstance: { gameInstanceMetadata: { data: { startOptions: { loadFromSave: false } } } } },
    onShutdown, events,
    players: [{ playerNumber: 2 }],
    tilemap: { widthInPixels: 5000, heightInPixels: 5000 }
  } as unknown as GameProbableWaffleScene;
  const actor = (id: string) => {
    const target = {
      scene, active: true, name: ObjectNames.AnkGuard, destroy: jest.fn()
    } as unknown as Phaser.GameObjects.GameObject;
    const health = { healthComponentData: { health: 100, armour: 0 }, takeDamage: jest.fn((amount: number) => {
      if (health.healthComponentData.armour > 0) health.healthComponentData.armour = 0;
      else health.healthComponentData.health = Math.max(0, health.healthComponentData.health - amount);
    }) };
    return { target, health, id };
  };
  const original = actor("z-original"),
    replacement = actor("a-replacement");
  const worker = { scene, active: true } as unknown as Phaser.GameObjects.GameObject;
  const source = { scene, active: true } as unknown as Phaser.GameObjects.GameObject;
  const all = [original, replacement];
  const owned = all.map((entry) => entry.target);
  jest.mocked(getActorComponent).mockImplementation((target, component) => {
    const entry = all.find((entry) => entry.target === target);
    return (
      component === IdComponent ? { id: entry?.id ?? (target === worker ? "worker-id" : target === source ? "source-id" : undefined) } : component === HealthComponent ? entry?.health :
        component === ConstructionSiteComponent && cancellation ? { isFinished: finished } : undefined
    ) as never;
  });
  jest
    .mocked(getSceneService)
    .mockImplementation(
      (_scene, service) =>
        (service === SimulationTickService
          ? ticks
          : service === ActorIndexSystem
            ? { getOwnedActors: () => owned }
            : service === CommandBusService ? { commandOutcome$ }
            : undefined) as never
    );
  const preset: AiRuntimePresetWorld = {
    fixtureId: "producer-loss-world",
    provenance: { sourceRevision: "a".repeat(40), fixtureDigest: "fnv1a32:12345678" },
    actors: [],
    resourceGrants: [],
    events: [
      {
        id: "producer-loss",
        tick: 100,
        kind: cancellation ? "cancel_unfinished_site" : "destroy_owned_actor",
        owner: 2,
        objectName: ObjectNames.AnkGuard,
        ...(cargoTriggered ? { cargoTrigger: { workerFixtureActorId: "worker", sourceFixtureActorId: "source", amount: 2 } } : {}),
        ...(attackTriggered ? { attackTrigger: { attackerFixtureActorId: "worker" } } : {}),
        ...(recoveryTriggered ? { recoveryTrigger: { actorFixtureActorId: "worker", targetFixtureActorId: "source" } } : {}),
        ...(pinned ? { fixtureActorId: "producer" } : {})
      }
    ]
  };
  installAiRuntimePresetEvents(scene, preset, new Map([["producer", original.target], ["worker", worker], ["source", source]]));
  const advance = (tick: number) => {
    ticks.currentTick = tick;
    tick$.next();
  };
  return { scene, preset, original, replacement, worker, source, owned, advance, tick$, onShutdown, events, commandOutcome$ };
}

it("H-01 opens only after the same fighter's original recovery episode reaches its deadline", () => {
  const f = setup(true, false, false, false, false, true);
  const squad = { squadId: "squad:original", actorIds: ["worker-id"], objectiveId: "source-id" };
  const episode = { recoveryKey: "original-episode", planId: "plan:squad:original", domain: "squad",
    enteredTick: 2, phaseDeadline: { dueTick: 10 }, attempt: 1, state: "recovering" };
  const publish = (tick: number, before: object, after: object) => f.events.emit("ai-runtime-decision-repro", {
    payload: { observation: { playerNumber: 2, tick }, priorState: { squads: [squad], recovery: { records: [before] } },
      expectedResult: { nextState: { squads: [squad], recovery: { records: [after] } } } }
  });
  f.advance(5);
  publish(5, episode, episode);
  f.advance(10);
  publish(10, episode, { ...episode, phaseDeadline: { dueTick: 20 }, attempt: 2, state: "abandoned" });
  f.advance(11);
  expect(f.original.health.takeDamage).not.toHaveBeenCalled();
  const committed = { ...episode, attempt: 2, state: "abandoned" };
  publish(11, episode, committed);
  f.advance(12);
  expect(f.original.health.takeDamage).not.toHaveBeenCalled();
  publish(12, committed, committed);
  f.advance(13);
  expect(f.original.health.takeDamage).toHaveBeenCalledTimes(1);
  expect(recordAiRuntimePresetEvent).toHaveBeenCalledWith(expect.objectContaining({ tick: 13, affectedActors: 1,
    affectedActorId: "z-original" }));
  f.onShutdown.next();
});

it("H-01 leaves the door closed when no original escalation is observed by the trigger deadline", () => {
  const f = setup(true, false, false, false, false, true);
  f.advance(100);
  expect(f.original.health.takeDamage).not.toHaveBeenCalled();
  expect(recordAiRuntimePresetEvent).toHaveBeenCalledWith(expect.objectContaining({ tick: 100, affectedActors: 0,
    affectedActorId: null }));
  f.onShutdown.next();
});

beforeEach(() => jest.clearAllMocks());

it("H-05 arms a pinned loss only after its original attack is applied", () => {
  const f = setup(true, false, false, false, true);
  f.advance(8);
  const correlation = { intentId: "attack-intent", effectId: "attack-effect", commitmentKey: "attack-commitment" };
  f.events.emit(AI_INTENT_COMMAND_DISPATCH_EVENT, { kind: "requested", playerNumber: 2, correlation,
    command: { type: "ACTOR_ACTION", orderType: "Attack", actorIds: ["worker-id"], targetObjectIds: ["z-original"] } });
  const identity = { commandId: "attack-command", authorityEpoch: 1, sequence: 4 };
  f.commandOutcome$.next({ kind: "dispatched", reason: "accepted_for_dispatch", playerNumber: 2,
    actorIds: ["worker-id"], ...correlation, ...identity });
  f.commandOutcome$.next({ kind: "applied", reason: "applied", playerNumber: 2, actorIds: ["worker-id"],
    ...correlation, ...identity, effectId: "other-effect" });
  f.commandOutcome$.next({ kind: "applied", reason: "applied", playerNumber: 2, actorIds: ["worker-id"],
    ...correlation, ...identity, commandId: "stale-command" });
  f.advance(9);
  expect(f.original.health.takeDamage).not.toHaveBeenCalled();
  f.commandOutcome$.next({ kind: "applied", reason: "applied", playerNumber: 2, actorIds: ["worker-id"],
    ...correlation, ...identity });
  f.advance(10);
  expect(f.original.health.takeDamage).toHaveBeenCalledTimes(1);
  expect(f.replacement.health.takeDamage).not.toHaveBeenCalled();
});

it("H-05 leaves the target intact when the applied attack never arrives before the trigger deadline", () => {
  const f = setup(true, false, false, false, true);
  f.advance(100);
  expect(f.original.health.takeDamage).not.toHaveBeenCalled();
  expect(recordAiRuntimePresetEvent).toHaveBeenCalledWith(expect.objectContaining({ affectedActors: 0, tick: 100 }));
});

it("applies a cargo-triggered loss on the next tick and fails closed at its deadline", () => {
  const f = setup(true, false, false, true);
  f.advance(8);
  ResourceServiceObservation.publish({
    kind: "cargo_changed", actor: f.worker, cargoOwner: {},
    change: { reason: "added", resourceType: ResourceType.Wood, delta: 2, target: f.source },
    before: { amount: 0, resourceType: null }, after: { amount: 2, resourceType: ResourceType.Wood }
  });
  expect(f.original.health.takeDamage).not.toHaveBeenCalled();
  f.advance(9);
  expect(f.original.health.takeDamage).toHaveBeenCalledTimes(1);
  expect(recordAiRuntimePresetEvent).toHaveBeenCalledWith(expect.objectContaining({ tick: 9, affectedActors: 1 }));
  const missed = setup(true, false, false, true);
  missed.advance(100);
  expect(missed.original.health.takeDamage).not.toHaveBeenCalled();
  expect(recordAiRuntimePresetEvent).toHaveBeenCalledWith(expect.objectContaining({ tick: 100, affectedActors: 0 }));
});

it("cancels only the pinned unfinished site through native teardown, without manufacturing a combat loss", () => {
  const f = setup(true, true);
  f.advance(100);
  f.advance(101);
  expect(f.original.target.destroy).toHaveBeenCalledTimes(1);
  expect(f.original.health.takeDamage).not.toHaveBeenCalled();
  expect(f.replacement.target.destroy).not.toHaveBeenCalled();
  expect(recordAiRuntimePresetEvent).toHaveBeenCalledWith(expect.objectContaining({
    affectedActors: 1, affectedActorId: "z-original"
  }));
});

it("refuses cancellation of a finished site and requires an explicit original role", () => {
  const f = setup(true, true, true);
  f.advance(100);
  expect(f.original.target.destroy).not.toHaveBeenCalled();
  expect(recordAiRuntimePresetEvent).toHaveBeenCalledWith(expect.objectContaining({ affectedActors: 0 }));
  expect(() => setup(false, true)).toThrow("runtime_preset_cancellation_requires_original_role");
});

it("damages the pinned original once, even when a replacement sorts first", () => {
  const f = setup();
  f.advance(99);
  expect(f.original.health.takeDamage).not.toHaveBeenCalled();
  f.advance(100);
  f.advance(101);
  expect(f.original.health.takeDamage).toHaveBeenCalledTimes(1);
  expect(f.replacement.health.takeDamage).not.toHaveBeenCalled();
  expect(recordAiRuntimePresetEvent).toHaveBeenCalledWith({
    id: "producer-loss",
    tick: 100,
    subjectName: "AnkGuard",
    affectedActors: 1,
    affectedActorId: "z-original"
  });
  expect(f.tick$.observed).toBe(false);
  expect(f.onShutdown.observed).toBe(false);
});

it("the public preset caller wires pinned loss to the actor it actually created", () => {
  const f = setup();
  f.onShutdown.next();
  const preset = {
    ...f.preset,
    actors: [
      { fixtureActorId: "producer", actorName: ObjectNames.AnkGuard, owner: 2, position: { x: 800, y: 848, z: 0 } }
    ]
  };
  jest
    .mocked(readAiRuntimeBrowserTestConfig)
    .mockReturnValue({ schemaVersion: 1, enabled: true, seed: 759101, startPaused: true, presetWorld: preset });
  const creator = { createFinishedActor: jest.fn(() => f.original.target) } as unknown as SceneActorCreator;
  applyAiRuntimePresetWorld(f.scene, creator);
  f.advance(100);
  expect(f.original.health.takeDamage).toHaveBeenCalledTimes(1);
  expect(f.replacement.health.takeDamage).not.toHaveBeenCalled();
});

it("a pinned loss consumes native armour before health without touching a replacement", () => {
  const f = setup();
  f.original.health.healthComponentData.armour = 50;
  f.advance(100);
  expect(f.original.health.takeDamage).toHaveBeenCalledTimes(2);
  expect(f.original.health.healthComponentData).toEqual({ health: 0, armour: 0 });
  expect(f.replacement.health.takeDamage).not.toHaveBeenCalled();
});

it("does not substitute another producer when the original has disappeared", () => {
  const f = setup();
  f.owned.splice(0, 1);
  f.advance(100);
  expect(f.original.health.takeDamage).not.toHaveBeenCalled();
  expect(f.replacement.health.takeDamage).not.toHaveBeenCalled();
  expect(recordAiRuntimePresetEvent).toHaveBeenCalledWith(
    expect.objectContaining({ affectedActors: 0, affectedActorId: null })
  );
});

it("refuses inactive, dead or cross-scene originals", () => {
  for (const invalid of ["inactive", "dead", "cross-scene"]) {
    const f = setup();
    if (invalid === "inactive") f.original.target.active = false;
    if (invalid === "dead") f.original.health.healthComponentData.health = 0;
    if (invalid === "cross-scene") f.original.target.scene = {} as Phaser.Scene;
    f.advance(100);
    expect(f.original.health.takeDamage).not.toHaveBeenCalled();
    expect(f.replacement.health.takeDamage).not.toHaveBeenCalled();
  }
});

it("preserves deterministic name selection for legacy unpinned events", () => {
  const f = setup(false);
  f.advance(100);
  expect(f.original.health.takeDamage).not.toHaveBeenCalled();
  expect(f.replacement.health.takeDamage).toHaveBeenCalledTimes(1);
});

it("releases a pending event subscription on scene shutdown", () => {
  const f = setup();
  f.onShutdown.next();
  f.advance(100);
  expect(f.tick$.observed).toBe(false);
  expect(f.original.health.takeDamage).not.toHaveBeenCalled();
  expect(recordAiRuntimePresetEvent).not.toHaveBeenCalled();
});
