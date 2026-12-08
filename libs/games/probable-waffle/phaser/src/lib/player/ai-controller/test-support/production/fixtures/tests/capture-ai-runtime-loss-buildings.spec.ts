import type Phaser from "phaser";
import type { ProbableWaffleScene } from "../../../../../../core/probable-waffle.scene";
import { getActorComponent } from "../../../../../../data/actor-component";
import { ScenePlayerHelpers } from "../../../../../../data/scene-player-helpers";
import { ConstructionSiteComponent } from "../../../../../../entity/components/construction/construction-site-component";
import { HealthComponent } from "../../../../../../entity/components/combat/components/health-component";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { captureAiRuntimeLossBuildings, captureAiRuntimeLossDurability } from "../capture-ai-runtime-loss-buildings";

jest.mock("../../../../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../../../../data/scene-player-helpers", () => ({
  ScenePlayerHelpers: { getActorsByPlayer: jest.fn() }
}));
jest.mock("../../../../../../entity/components/construction/construction-site-component", () => ({
  ConstructionSiteComponent: class {}
}));

it("captures the loss checker's owned building set and fails closed on an unindexed building", () => {
  const scene = { players: [{ playerNumber: 2 }, { playerNumber: 1 }] } as unknown as ProbableWaffleScene;
  const core = { scene } as Phaser.GameObjects.GameObject;
  const unit = { scene } as Phaser.GameObjects.GameObject;
  jest.mocked(ScenePlayerHelpers.getActorsByPlayer).mockReturnValue({
    actorsByPlayer: new Map([[1, [core, unit]]]), currentPlayerActors: [], actorsByEnemy: new Map()
  });
  jest.mocked(getActorComponent).mockImplementation((actor, component) => {
    if (actor === core && component === ConstructionSiteComponent) return {} as never;
    if (actor === core && component === IdComponent) return { id: "core" } as never;
    return undefined;
  });
  expect(captureAiRuntimeLossBuildings(scene, { getActorById: () => core } as never)).toEqual([
    { playerNumber: 1, actorIds: ["core"] }, { playerNumber: 2, actorIds: [] }
  ]);
  expect(captureAiRuntimeLossBuildings(scene, { getActorById: () => undefined } as never)).toBeNull();
  jest.mocked(ScenePlayerHelpers.getActorsByPlayer).mockReturnValue({
    actorsByPlayer: new Map(), currentPlayerActors: [], actorsByEnemy: new Map()
  });
  expect(captureAiRuntimeLossBuildings({ ...scene, players: [{ playerNumber: 1 }, { playerNumber: 1 }] } as never,
    { getActorById: () => core } as never)).toBeNull();
});

it("captures live paused building durability and rejects missing, dead or ambiguous identities", () => {
  const scene = {} as ProbableWaffleScene;
  const core = { scene } as Phaser.GameObjects.GameObject;
  const health = { alive: true, healthComponentData: { health: 5, armour: 0 }, healthDefinition: { maxHealth: 500 } };
  jest.mocked(getActorComponent).mockImplementation((actor, component) =>
    (actor === core && component === HealthComponent ? health : undefined) as never);
  const buildings = [{ playerNumber: 1, actorIds: ["core"] }];
  const index = { getActorById: (id: string) => id === "core" ? core : undefined };
  expect(captureAiRuntimeLossDurability(scene, index as never, buildings)).toEqual([
    { actorId: "core", health: 5, armour: 0, maxHealth: 500 }
  ]);
  expect(captureAiRuntimeLossDurability(scene, { getActorById: () => undefined } as never, buildings)).toBeNull();
  expect(captureAiRuntimeLossDurability(scene, index as never, [...buildings, ...buildings])).toBeNull();
  health.alive = false;
  expect(captureAiRuntimeLossDurability(scene, index as never, buildings)).toBeNull();
  health.alive = true;
  health.healthComponentData.health = Number.NaN;
  expect(captureAiRuntimeLossDurability(scene, index as never, buildings)).toBeNull();
});
