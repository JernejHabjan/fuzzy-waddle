import { EventEmitter } from "node:events";
import { Subject } from "rxjs";
import type Phaser from "phaser";
import type { ProbableWaffleScene } from "../../../../../../core/probable-waffle.scene";
import { getActorComponent } from "../../../../../../data/actor-component";
import { getSceneService } from "../../../../../../world/services/scene-component-helpers";
import { captureAiRuntimeCreatedActor } from "../../../harness/capture/capture-ai-runtime-created-actor";
import { AiRuntimeFieldGrowthCapture } from "../ai-runtime-field-growth-capture";

jest.mock("../../../../../../data/actor-data", () => ({ ActorDataChangedEvent: "actorDataChanged" }));
jest.mock("../../../../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../../../../data/scene-data", () => ({ isSnapshotApplyInProgress: () => false }));
jest.mock("../../../../../../world/services/scene-component-helpers", () => ({ getSceneService: jest.fn() }));
jest.mock("../../../harness/capture/capture-ai-runtime-created-actor", () => ({ captureAiRuntimeCreatedActor: jest.fn() }));

it("PLACE-01 captures first real field growth with assigned live tender and disposes its listener", () => {
  const scene = { sys: { isActive: () => true } } as unknown as ProbableWaffleScene;
  const actor = Object.assign(new EventEmitter(), { scene }) as unknown as Phaser.GameObjects.GameObject;
  const tender = { scene } as unknown as Phaser.GameObjects.GameObject;
  const progress = new Subject<number>();
  const component = { growthPercent: 0, growthProgressChanged: progress,
    getData: () => ({ tenderIds: ["worker", "unresolved"] }), isTenderAssigned: (candidate: unknown) => candidate === tender };
  jest.mocked(getActorComponent).mockReturnValueOnce(undefined as never).mockReturnValue(component as never);
  jest.mocked(getSceneService).mockReturnValue({ getActorById: (id: string) => id === "worker" ? tender : undefined } as never);
  jest.mocked(captureAiRuntimeCreatedActor).mockImplementation((object) => ({
    actorId: object === actor ? "field" : "worker", playerNumber: 2, active: true, alive: true,
    indexed: true, finished: true, objectName: "test", canonicalObjectName: null
  } as never));
  const record = jest.fn(), lose = jest.fn(), capture = new AiRuntimeFieldGrowthCapture(scene, record, lose);
  capture.track(actor);
  expect(progress.observed).toBe(false);
  actor.emit("actorDataChanged");
  expect(progress.observed).toBe(true);
  progress.next(0);
  expect(record).not.toHaveBeenCalled();
  progress.next(100);
  expect(record).toHaveBeenCalledTimes(1);
  expect(record).toHaveBeenCalledWith(2, expect.objectContaining({ before: 0, after: 100,
    field: expect.objectContaining({ actorId: "field" }), tenders: [expect.objectContaining({ actorId: "worker" })] }));
  expect(progress.observed).toBe(false);
  expect((actor as unknown as EventEmitter).listenerCount("actorDataChanged")).toBe(0);
  expect(lose).not.toHaveBeenCalled();
  capture.dispose();
});

it("PLACE-01 removes pending upgrade hooks when capture is disposed", () => {
  const scene = { sys: { isActive: () => true } } as unknown as ProbableWaffleScene;
  const emitter = Object.assign(new EventEmitter(), { scene });
  const actor = emitter as unknown as Phaser.GameObjects.GameObject;
  jest.mocked(getActorComponent).mockReturnValue(undefined as never);
  const record = jest.fn(), capture = new AiRuntimeFieldGrowthCapture(scene, record, jest.fn());
  capture.track(actor);
  expect(emitter.listenerCount("actorDataChanged")).toBe(1);
  capture.dispose();
  expect(emitter.listenerCount("actorDataChanged")).toBe(0);
  expect(emitter.listenerCount("destroy")).toBe(0);
  emitter.emit("actorDataChanged");
  expect(record).not.toHaveBeenCalled();
});
