import Phaser from "phaser";
import { ContainerComponent } from "../building/container-component";
import { SelectableComponent } from "../selectable-component";

jest.mock("../../../data/game-object-helper", () => ({
  getGameObjectBounds: () => null,
  getGameObjectDepth: () => null,
  getGameObjectRenderedTransform: () => ({ x: 1, y: 1 }),
  onObjectReady: jest.fn()
}));
jest.mock("../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../data/scene-data", () => ({ listenToSelectionEvents: jest.fn() }));
jest.mock("../../../world/services/flat-view/flat-view-owner", () => ({ getFlatViewAdapter: jest.fn() }));
jest.mock("../movement/actor-translate-component", () => ({ ActorTranslateComponent: class {} }));
jest.mock("../combat/components/health-component", () => ({ HealthComponent: { KilledEvent: "killed" } }));
jest.mock("../building/container-component", () => ({
  ContainerComponent: { GameObjectVisibilityChanged: "GameObjectVisibilityChanged" }
}));
jest.mock("../vision-component", () => ({ VisionComponent: class {} }));

it("keeps selection hidden during containment and restores it only for selected actors", () => {
  const graphics = { visible: false, setPosition: jest.fn() };
  const actor = Object.assign(new Phaser.Events.EventEmitter(), {
    scene: { add: { graphics: () => graphics, existing: jest.fn() } }
  });
  const selection = new SelectableComponent(actor as unknown as Phaser.GameObjects.GameObject);

  actor.emit(ContainerComponent.GameObjectVisibilityChanged, false);
  selection.setSelected(true);
  expect(graphics.visible).toBe(false);

  actor.emit(ContainerComponent.GameObjectVisibilityChanged, true);
  expect(graphics.visible).toBe(true);

  actor.emit(ContainerComponent.GameObjectVisibilityChanged, false);
  expect(graphics.visible).toBe(false);
  selection.setSelected(false);
  actor.emit(ContainerComponent.GameObjectVisibilityChanged, true);
  expect(graphics.visible).toBe(false);
});
