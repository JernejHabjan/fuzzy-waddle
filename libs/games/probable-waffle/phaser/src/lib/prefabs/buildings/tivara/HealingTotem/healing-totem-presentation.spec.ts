import Phaser from "phaser";
import { getActorComponent } from "../../../../data/actor-component";
import { getGameObjectCurrentTile, getGameObjectRenderedTransform } from "../../../../data/game-object-helper";
import { HealingComponent } from "../../../../entity/components/combat/components/healing-component";
import { HealthComponent } from "../../../../entity/components/combat/components/health-component";
import { getSceneComponent } from "../../../../world/services/scene-component-helpers";
import { IsoHelper } from "../../../../world/tilemap/iso-helper";
import { HealingTotemPresentation } from "./healing-totem-presentation";

jest.mock("../../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../../data/game-object-helper", () => ({
  getGameObjectCurrentTile: jest.fn(),
  getGameObjectRenderedTransform: jest.fn(),
  onObjectReady: (_actor: unknown, callback: () => void, context: unknown) => callback.call(context)
}));
jest.mock("../../../../world/services/scene-component-helpers", () => ({ getSceneComponent: jest.fn() }));

function createTotemPresentation() {
  const aura = {
    visible: true,
    setVisible: jest.fn((visible: boolean) => {
      aura.visible = visible;
    }),
    setDepth: jest.fn(),
    fillStyle: jest.fn().mockReturnThis(),
    fillEllipse: jest.fn(),
    lineStyle: jest.fn().mockReturnThis(),
    strokeEllipse: jest.fn(),
    destroy: jest.fn()
  };
  const afterimage = {
    setOrigin: jest.fn().mockReturnThis(),
    setScale: jest.fn().mockReturnThis(),
    setDepth: jest.fn().mockReturnThis(),
    setVisible: jest.fn(),
    destroy: jest.fn()
  };
  const scene = {
    events: new Phaser.Events.EventEmitter(),
    add: { graphics: jest.fn(() => aura), image: jest.fn(() => afterimage) },
    tweens: { add: jest.fn() }
  };
  const events = new Phaser.Events.EventEmitter();
  const totem = { visible: true, scene, once: events.once.bind(events), scaleX: 2, scaleY: 2, depth: 100 };
  const sprite = {
    x: 0,
    y: -18.5,
    texture: { key: "factions" },
    frame: { name: "buildings/skaduwee/healing_totem/healing_totem1.png" },
    originX: 0.5,
    originY: 0.5,
    scaleX: 0.5,
    scaleY: 0.5
  };
  const fog = { getTileVisibility: jest.fn(() => "visible") };
  jest.mocked(getSceneComponent).mockReturnValue(fog);
  jest
    .mocked(getActorComponent)
    .mockImplementation((_actor, component) =>
      component === HealingComponent ? ({ getHealRange: () => 4 } as never) : undefined
    );
  jest.mocked(getGameObjectCurrentTile).mockReturnValue({ x: 2, y: 3 });
  jest.mocked(getGameObjectRenderedTransform).mockReturnValue({ x: 64, y: 100 });
  jest.spyOn(IsoHelper, "isometricTileToWorldXY").mockImplementation((_scene, x, y) => ({
    x: (x - y) * 32,
    y: (x + y) * 16
  }));
  new HealingTotemPresentation(
    totem as unknown as Phaser.GameObjects.Container,
    sprite as unknown as Phaser.GameObjects.Image
  );
  return { totem, events, scene, aura, afterimage, fog };
}

afterEach(() => jest.restoreAllMocks());

it("shows the ground-space healing area without selection and hides it with the totem", () => {
  const { totem, scene, aura, events } = createTotemPresentation();
  expect(scene.add.graphics).toHaveBeenCalledWith({ x: -32, y: 80 });
  expect(aura.fillEllipse).toHaveBeenCalledWith(0, 0, 10 * Math.hypot(32, 32), 10 * Math.hypot(16, 16));
  expect(aura.visible).toBe(true);

  totem.visible = false;
  scene.events.emit(Phaser.Scenes.Events.POST_UPDATE);
  expect(aura.visible).toBe(false);
  events.emit(HealthComponent.KilledEvent);
  expect(scene.tweens.add).not.toHaveBeenCalled();
  expect(aura.destroy).toHaveBeenCalledTimes(1);
});

it("fades the visible sprite and ring after removal and hides both if fog returns", () => {
  const { scene, aura, afterimage, events, fog } = createTotemPresentation();
  events.emit(HealthComponent.KilledEvent);
  events.emit(Phaser.GameObjects.Events.DESTROY);
  const tween = scene.tweens.add.mock.calls[0]?.[0] as unknown as {
    targets: unknown[];
    alpha: number;
    onUpdate(): void;
    onComplete(): void;
  };
  expect(scene.add.image).toHaveBeenCalledWith(
    64,
    63,
    "factions",
    "buildings/skaduwee/healing_totem/healing_totem1.png"
  );
  expect(tween.targets).toEqual([afterimage, aura]);
  expect(tween.alpha).toBe(0);
  expect(aura.destroy).not.toHaveBeenCalled();
  expect(scene.events.listenerCount(Phaser.Scenes.Events.POST_UPDATE)).toBe(0);

  fog.getTileVisibility.mockReturnValue("explored");
  tween.onUpdate();
  expect(afterimage.setVisible).toHaveBeenCalledWith(false);
  expect(aura.visible).toBe(false);
  tween.onComplete();
  expect(afterimage.destroy).toHaveBeenCalledTimes(1);
  expect(aura.destroy).toHaveBeenCalledTimes(1);
});
