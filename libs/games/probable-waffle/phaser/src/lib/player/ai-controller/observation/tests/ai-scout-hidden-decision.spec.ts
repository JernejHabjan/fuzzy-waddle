import type Phaser from "phaser";
import { FactionType, ObjectNames, ProbableWaffleAiDifficulty } from "@fuzzy-waddle/probable-waffle-protocol";
import {
  AiSkirmishManager,
  canonicalizeAiObservation,
  createAiBrainState,
  createAiProfileConfig,
  digestCanonicalAiValue,
  PureAiBrain
} from "@fuzzy-waddle/probable-waffle-gameplay";
import {
  catalog,
  enemyNode,
  homeNode,
  observation as scoutObservation
} from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/testing/fixtures/strategy/ai-skirmish-test-fixtures";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getActorComponent } from "../../../../data/actor-component";
import { OwnerComponent } from "../../../../entity/components/owner-component";
import { VisionComponent } from "../../../../entity/components/vision-component";
import { tivaraMacemanMaleDefinition } from "../../../../prefabs/characters/tivara/tivara-maceman-male/tivara-maceman-male.definition";
import { ActorIndexSystem } from "../../../../world/services/ActorIndexSystem";
import { getSceneService } from "../../../../world/services/scene-component-helpers";
import { projectAiObservationMap } from "../world/ai-observation-map";
import { AiObservationPipeline } from "../ai-observation-pipeline";

jest.mock("../../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../../data/actor-level-utils", () => ({ getResearchedLevelForActor: () => 1 }));
jest.mock("../../../../data/game-object-helper", () => ({
  ...jest.requireActual("../../../../data/game-object-helper"),
  isSceneActive: () => true,
  getGameObjectCurrentTile: (actor: { tile: { x: number; y: number } }) => actor.tile,
  getGameObjectLogicalTransform: (actor: { tile: { x: number; y: number } }) => ({ ...actor.tile, z: 0 })
}));
jest.mock("../../../../world/services/scene-component-helpers", () => ({ getSceneService: jest.fn() }));
jest.mock("../../../../prefabs/definitions/actor-definitions", () => ({
  getPwActorDefinition: (name: string) => name === "Banshee"
    ? jest.requireActual("../../../../prefabs/characters/mobs/banshee/banshee.definition").bansheeDefinition
    : jest.requireActual(
        "../../../../prefabs/characters/tivara/tivara-maceman-male/tivara-maceman-male.definition"
      ).tivaraMacemanMaleDefinition
}));
jest.mock("../world/ai-access-graph.adapter", () => ({ AiAccessGraphAdapter: class {} }));
jest.mock("../world/ai-observation-map", () => ({
  permittedAiObservationTopology: () => ({}),
  projectAiObservationMap: jest.fn()
}));
jest.mock("../world/ai-observation-access-product", () => ({
  compareAccessProductCandidates: () => 0,
  projectAccessProduct: (_scene: unknown, _revision: unknown, source: { accessNodeId: { value: string } },
    target: { accessNodeId: { value: string } }, _live: unknown, tick: number) => ({
    queryId: "query:contact", revision: 1, status: "not_ready", fromNodeId: source.accessNodeId.value,
    toNodeId: target.accessNodeId.value, domains: ["ground"], updatedTick: tick
  })
}));
jest.mock("../catalog/ai-observation-catalog", () => ({
  ...jest.requireActual("../catalog/ai-observation-catalog"),
  projectCatalogEntry: () => undefined,
  projectAvailableCatalogEntries: () => undefined
}));
jest.mock("../catalog/ai-observation-combat-profile", () => ({ projectAiCombatProfile: () => undefined }));
jest.mock("../ai-observation-context", () => ({
  ...jest.requireActual("../ai-observation-context"),
  projectModeGoals: () => [],
  projectPermittedZones: () => [],
  projectResearchCandidates: () => []
}));

type FixtureActor = Phaser.GameObjects.GameObject & {
  tile: { x: number; y: number };
  owner: number;
  actorId: string;
  vision?: VisionComponent;
};

it("SCOUT-05 captures identical permitted observations and decisions for hidden positions, then responds to sight", () => {
  const scene = {
    events: { on: jest.fn(), once: jest.fn() },
    baseGameData: { gameInstance: { players: [
      { playerNumber: 1, playerController: { data: { playerDefinition: { team: 1 } } } },
      { playerNumber: 2, playerController: { data: { playerDefinition: { team: 2 } } } }
    ] } }
  } as unknown as Phaser.Scene;
  const makeActor = (actorId: string, owner: number, x: number): FixtureActor => ({
    active: true, scene, name: ObjectNames.TivaraMacemanMale, actorId, owner, tile: { x, y: 0 }
  }) as FixtureActor;
  const scout = makeActor("scout", 1, 0);
  const reserve = makeActor("z-reserve", 1, 0);
  const enemy = makeActor("enemy", 2, 11);
  scout.vision = new VisionComponent(scout, tivaraMacemanMaleDefinition.components.vision);
  reserve.vision = new VisionComponent(reserve, tivaraMacemanMaleDefinition.components.vision);
  const index = {
    getAllIdActors: () => [scout, reserve, enemy],
    getOwnedActors: (owner: number) => [scout, reserve].filter((actor) => actor.owner === owner),
    getEnemyCandidates: () => [enemy]
  };
  jest.mocked(getSceneService).mockImplementation((_scene, service) =>
    service === ActorIndexSystem ? index as never : undefined
  );
  jest.mocked(getActorComponent).mockImplementation((object, component) => {
    const actor = object as FixtureActor;
    if (component === IdComponent) return { id: actor.actorId } as never;
    if (component === OwnerComponent) return { getOwner: () => actor.owner } as never;
    if (component === VisionComponent) return actor.vision as never;
    return undefined;
  });
  jest.mocked(projectAiObservationMap).mockReturnValue({
    ...scoutObservation(20, []).map,
    bounds: { status: "known", value: { width: 13, height: 1 }, observedTick: 20 }
  });
  const player = { playerNumber: 1, factionType: FactionType.Tivara, getResources: () => ({}) };
  const capture = (x: number) => {
    enemy.tile.x = x;
    const pipeline = new AiObservationPipeline(scene, player as never);
    Object.assign(pipeline, { accessGraphAdapter: {
      advanceGraph: () => scoutObservation(20, []).map.accessGraph,
      resolveNodeId: (tile?: { x: number }) => tile && (tile.x === 0 ? homeNode : enemyNode),
      getScoutSearchPoints: () => []
    } });
    const result = pipeline.refreshNow(20);
    expect(pipeline.getLastCommitErrorStage()).toBeNull();
    expect(result).toBeDefined();
    return result!;
  };
  const west = capture(11);
  const east = capture(12);
  expect(west.actors.map((actor) => actor.actorId)).toEqual(["scout", "z-reserve"]);
  expect(digestCanonicalAiValue(canonicalizeAiObservation(west))).toBe(
    digestCanonicalAiValue(canonicalizeAiObservation(east))
  );
  const profile = createAiProfileConfig(ProbableWaffleAiDifficulty.Medium);
  const state = createAiBrainState({ playerNumber: 1, faction: FactionType.Tivara, profile, tick: 0, archetypeId: "balanced" });
  const brain = new PureAiBrain(profile, [new AiSkirmishManager(profile, () => catalog)]);
  const first = brain.step(west, structuredClone(state), []);
  const paired = brain.step(east, structuredClone(state), []);
  expect(first.acceptedIntents.length).toBeGreaterThan(0);
  expect(paired.acceptedIntents).toEqual(first.acceptedIntents);
  expect(paired.nextState).toEqual(first.nextState);
  expect(digestCanonicalAiValue({ intents: paired.acceptedIntents, state: paired.nextState })).toBe(
    digestCanonicalAiValue({ intents: first.acceptedIntents, state: first.nextState })
  );
  const revealed = capture(1);
  expect(revealed.threatSummary.visibleEnemyActorIds).toEqual(["enemy"]);
  expect(brain.step(revealed, structuredClone(state), []).acceptedIntents).not.toEqual(first.acceptedIntents);

  // Preserve the original hidden Banshee case as well as the visible ground-threat control.
  enemy.name = ObjectNames.Banshee;
  const hiddenBansheeA = capture(11);
  const hiddenBansheeB = capture(12);
  expect(digestCanonicalAiValue(hiddenBansheeA)).toBe(digestCanonicalAiValue(hiddenBansheeB));
  const bansheeDecisionA = brain.step(hiddenBansheeA, structuredClone(state), []);
  const bansheeDecisionB = brain.step(hiddenBansheeB, structuredClone(state), []);
  expect(bansheeDecisionB.acceptedIntents).toEqual(bansheeDecisionA.acceptedIntents);
  expect(bansheeDecisionB.nextState).toEqual(bansheeDecisionA.nextState);
  const visibleBanshee = capture(1);
  expect(visibleBanshee.actors).toContainEqual(expect.objectContaining({
    actorId: "enemy", objectName: ObjectNames.Banshee, visibility: "visible"
  }));
});
