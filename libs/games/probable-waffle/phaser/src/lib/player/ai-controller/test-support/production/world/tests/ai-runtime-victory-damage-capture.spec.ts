import Phaser from "phaser";
import { Subject } from "rxjs";
import type { ProbableWaffleScene } from "../../../../../../core/probable-waffle.scene";
import { getActorComponent } from "../../../../../../data/actor-component";
import { isSnapshotApplyInProgress } from "../../../../../../data/scene-data";
import { OwnerComponent } from "../../../../../../entity/components/owner-component";
import { HealthComponent } from "../../../../../../entity/components/combat/components/health-component";
import { ActorIndexSystem } from "../../../../../../world/services/ActorIndexSystem";
import { TechTreeService } from "../../../../../../data/tech-tree/tech-tree.service";
import { getSceneService } from "../../../../../../world/services/scene-component-helpers";
import { ProbableWaffleSceneEventName } from "../../../../../../world/services/recovery/probable-waffle-scene-events";
import { captureAiRuntimeCreatedActor } from "../../../harness/capture/capture-ai-runtime-created-actor";
import { AiRuntimeProductionWorldCapture } from "../ai-runtime-production-world-capture";
import type { AiRuntimeProductionFact } from "../../lifecycle/ai-runtime-production-fact";

jest.mock("../../../../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../../../../data/scene-data", () => ({ isSnapshotApplyInProgress: jest.fn(() => false) }));
jest.mock("../../../../../../world/services/scene-component-helpers", () => ({ getSceneService: jest.fn() }));
jest.mock("../../../harness/capture/capture-ai-runtime-created-actor", () => ({
  captureAiRuntimeCreatedActor: jest.fn(() => ({ actorId: "core", playerNumber: 1 }))
}));

it("samples the loss-check building set only on a lethal native damage callback and disposes its listener", () => {
  const events = new Phaser.Events.EventEmitter();
  const scene = { events, players: [], communicator: { playerChanged: { on: new Subject() } },
    sys: { isActive: () => true } } as unknown as ProbableWaffleScene;
  const target = { scene } as Phaser.GameObjects.GameObject;
  const health = { healthComponentData: { health: 1, armour: 0 }, latestDamage: { damageType: 0, simulationTick: 10 } };
  jest.mocked(getActorComponent).mockImplementation((_actor, token) =>
    (token === OwnerComponent ? { getOwner: () => 1 } : token === HealthComponent ? health : undefined) as never);
  const index = { actorRegistered: new Subject(), actorUnregistered: new Subject() };
  const tech = { researchCompleted: new Subject() };
  jest.mocked(getSceneService).mockImplementation((_scene, token) =>
    (token === ActorIndexSystem ? index : token === TechTreeService ? tech : undefined) as never);
  jest.mocked(isSnapshotApplyInProgress).mockReturnValue(false);
  jest.mocked(captureAiRuntimeCreatedActor).mockReturnValue({ actorId: "core", playerNumber: 1 } as never);
  const facts: AiRuntimeProductionFact[] = [];
  const sample = jest.fn(() => [{ playerNumber: 1, actorIds: [] }]);
  const capture = new AiRuntimeProductionWorldCapture(scene, {
    resources: () => ({ food: 0, wood: 0, stone: 0, minerals: 0 }),
    boundary: (playerNumber) => ({ playerNumber, sequence: 0, tick: 10 }),
    append: (fact) => facts.push(fact), watchQueue: () => undefined, unwatchActor: () => undefined,
    lossBuildingsAfterDamage: sample
  }, true);
  events.emit(ProbableWaffleSceneEventName.ScoreDamage, target, 1, undefined, 1);
  expect(sample).not.toHaveBeenCalled();
  health.healthComponentData.health = 0;
  events.emit(ProbableWaffleSceneEventName.ScoreDamage, target, 1, undefined, 1);
  expect(sample).toHaveBeenCalledTimes(1);
  expect(facts[1]).toMatchObject({ kind: "native_damage", damage: {
    healthAfter: 0, lossBuildingsAfter: [{ playerNumber: 1, actorIds: [] }]
  } });
  events.emit(ProbableWaffleSceneEventName.ScoreDamage, target, 1, undefined, 0);
  expect(sample).toHaveBeenCalledTimes(1);
  expect(facts[2]?.kind === "native_damage" && "lossBuildingsAfter" in facts[2].damage).toBe(false);
  capture.dispose();
  expect(events.listenerCount(ProbableWaffleSceneEventName.ScoreDamage)).toBe(0);
  const plainFacts: AiRuntimeProductionFact[] = [];
  const plain = new AiRuntimeProductionWorldCapture(scene, {
    resources: () => ({ food: 0, wood: 0, stone: 0, minerals: 0 }),
    boundary: (playerNumber) => ({ playerNumber, sequence: 0, tick: 10 }),
    append: (fact) => plainFacts.push(fact), watchQueue: () => undefined, unwatchActor: () => undefined
  }, true);
  events.emit(ProbableWaffleSceneEventName.ScoreDamage, target, 1, undefined, 1);
  expect(plainFacts[0]).toMatchObject({ kind: "native_damage", damage: { healthAfter: 0 } });
  expect(plainFacts[0]?.kind === "native_damage" && "lossBuildingsAfter" in plainFacts[0].damage).toBe(false);
  plain.dispose();
});
