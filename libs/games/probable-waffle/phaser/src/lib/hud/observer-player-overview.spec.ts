import type Phaser from "phaser";
import { ObjectNames, ResearchType } from "@fuzzy-waddle/probable-waffle-protocol";
import { QueueItemType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/queue/queue-item";
import type { ProbableWaffleScene } from "../core/probable-waffle.scene";
import { getActorComponent } from "../data/actor-component";
import { HealthComponent } from "../entity/components/combat/components/health-component";
import { ActorTranslateComponent } from "../entity/components/movement/actor-translate-component";
import { QueueComponent } from "../entity/components/queue/queue-component";
import type { ActorIndexSystem } from "../world/services/ActorIndexSystem";
import { readObserverPlayerOverviews } from "./observer-player-overview";

jest.mock("../data/actor-component", () => ({ getActorComponent: jest.fn() }));

it("projects player resources, effective supply, owned units and each production lane", () => {
  const resources = { food: 123, wood: 70, stone: 60, minerals: 50 };
  const player = (playerNumber: number) => ({
    playerNumber,
    playerController: { data: { playerDefinition: { player: { playerName: `Guest ${playerNumber}` } } } },
    playerState: { data: { resources: { ...resources }, housing: { currentHousing: 12, maxHousing: 200 } } }
  });
  const scene = {
    players: [player(2), player(1)],
    mapInfo: { mapInfo: { maxPlayers: 2, startPositionsOnTile: [] } },
    gameInstanceId: "observer",
    baseGameData: { gameInstance: { gameMode: { data: { mapTuning: { unitCap: 100 } } } } }
  } as unknown as ProbableWaffleScene;
  const actor = (name: ObjectNames, active = true) =>
    ({ name, scene, active }) as unknown as Phaser.GameObjects.GameObject;
  const worker = actor(ObjectNames.TivaraWorkerFemale);
  const containedWorker = actor(ObjectNames.TivaraWorkerMale, false);
  const deadWorker = actor(ObjectNames.TivaraWorkerFemale);
  const foreignWorker = { ...worker, scene: {} } as Phaser.GameObjects.GameObject;
  const building = actor(ObjectNames.Sandhold);
  const train = { type: QueueItemType.Production, productionData: { actorName: ObjectNames.TivaraWorker } };
  const spell = { type: QueueItemType.Research, researchData: ResearchType.FirestormSpell };
  const upgrade = { type: QueueItemType.Research, researchData: ResearchType.CatapultUpgradeLevel2 };
  const queue = {
    queues: [
      { queuedItems: [train, train, spell], progress: 40 },
      { queuedItems: [train], progress: 12 },
      { queuedItems: [upgrade], progress: 51 }
    ],
    getQueueProgress: (lane: { progress: number }) => lane.progress
  };
  jest.mocked(getActorComponent).mockImplementation((object, component) => {
    if (component === HealthComponent && object === deadWorker) return { killed: true } as never;
    if (component === ActorTranslateComponent && object !== building) return {} as never;
    if (component === QueueComponent && object === building) return queue as never;
    return undefined;
  });
  const index = {
    getOwnedActorsByPlayers: () =>
      new Map([[1, new Set([worker, containedWorker, deadWorker, foreignWorker, building])]])
  } as unknown as ActorIndexSystem;

  const result = readObserverPlayerOverviews(scene, index);
  expect(result.map((entry) => entry.playerNumber)).toEqual([1, 2]);
  expect(result[0]).toMatchObject({
    name: "Guest 1",
    resources,
    supply: { used: 12, capacity: 100 },
    army: [{ id: ObjectNames.TivaraWorker, count: 2 }],
    production: expect.arrayContaining([
      expect.objectContaining({ kind: "unit", progress: [40, 12], queued: 1 }),
      expect.objectContaining({ kind: "spell research", progress: [], icon: expect.any(Object) }),
      expect.objectContaining({ kind: "research", progress: [51], icon: expect.any(Object) })
    ])
  });
  expect(result[0]!.production.filter((row) => row.kind !== "unit").every((row) => row.queued === undefined)).toBe(
    true
  );
  expect(result[1]).toMatchObject({ production: [], army: [] });
  scene.players[1]!.playerState.data.resources.food = 2;
  expect(result[0]!.resources.food).toBe(123);
});
