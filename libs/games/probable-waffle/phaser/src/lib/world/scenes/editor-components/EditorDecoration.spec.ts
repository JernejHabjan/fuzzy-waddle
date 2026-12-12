import Phaser from "phaser";
import { Subject, take } from "rxjs";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { getActorComponent } from "../../../data/actor-component";
import { onSceneInitialized } from "../../../data/game-object-helper";
import { ColliderComponent } from "../../../entity/components/movement/collider-component";
import EditorDecoration from "./EditorDecoration";

jest.mock("../../../core/probable-waffle.scene", () => ({ ProbableWaffleScene: class {} }));
jest.mock("../../../data/game-object-helper", () => ({
  onSceneInitialized: jest.fn(),
  onObjectReady: jest.fn()
}));

function setupDecoration() {
  const initialized = new Subject<boolean>();
  jest
    .mocked(onSceneInitialized)
    .mockImplementation((_scene, callback) => initialized.pipe(take(1)).subscribe(callback));
  const sceneEvents = new Phaser.Events.EventEmitter();
  const scene = Object.assign(Object.create(ProbableWaffleScene.prototype), {
    events: sceneEvents,
    sys: { events: sceneEvents, input: { clear: jest.fn() }, queueDepthSort: jest.fn() },
    getSceneGameData: () => ({ services: [] })
  });
  const rock = new Phaser.GameObjects.GameObject(scene, "image").setName(ObjectNames.RockPiles1);
  return { rock, decoration: new EditorDecoration(rock), initialize: () => initialized.next(true) };
}

describe("EditorDecoration", () => {
  it("uses the prefab's collider without identifying the map object as a saved actor", () => {
    const { rock, decoration, initialize } = setupDecoration();
    decoration.keepCollider = true;

    initialize();

    expect(rock.name).toBe("");
    expect(getActorComponent(rock, ColliderComponent)?.colliderDefinition?.enabled).toBe(true);
  });

  it("keeps ordinary decorations passable", () => {
    const { rock, initialize } = setupDecoration();
    initialize();

    expect(getActorComponent(rock, ColliderComponent)).toBeUndefined();
  });

  it("cancels collider setup when the map object is destroyed before initialization", () => {
    const { rock, decoration, initialize } = setupDecoration();
    decoration.keepCollider = true;
    rock.emit(Phaser.GameObjects.Events.DESTROY);
    initialize();

    expect(getActorComponent(rock, ColliderComponent)).toBeUndefined();
  });
});
