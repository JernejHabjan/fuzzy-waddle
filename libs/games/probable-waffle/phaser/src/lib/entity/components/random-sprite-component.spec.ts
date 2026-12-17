import Phaser from "phaser";
import { BehaviorSubject } from "rxjs";
import { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import { RandomService } from "../../world/services/random.service";
import { RandomSpriteComponent } from "./random-sprite-component";

function createTestScene(initialInitialized = false) {
  const sceneInitialized = new BehaviorSubject<boolean>(initialInitialized);
  const services: unknown[] = [];

  const scene = Object.assign(Object.create(ProbableWaffleScene.prototype), {
    time: { now: 0 },
    scene: { isActive: () => true },
    data: { get: () => false },
    getSceneGameData: () => ({
      services,
      components: [],
      systems: [],
      initializers: { sceneInitialized }
    })
  }) as unknown as Phaser.Scene;

  return { scene, services, sceneInitialized };
}

function createTestSprite(scene: Phaser.Scene) {
  const listeners = new Map<string, Set<(...args: unknown[]) => void>>();
  const setFrame = jest.fn();

  const sprite = Object.assign(Object.create(Phaser.GameObjects.Sprite.prototype), {
    active: true,
    scene,
    setFrame,
    once(event: string, fn: (...args: unknown[]) => void) {
      let set = listeners.get(event);
      if (!set) {
        set = new Set();
        listeners.set(event, set);
      }
      set.add(fn);
      return sprite;
    },
    off(event: string, fn: (...args: unknown[]) => void) {
      listeners.get(event)?.delete(fn);
      return sprite;
    },
    emit(event: string, ...args: unknown[]) {
      const handlers = Array.from(listeners.get(event) ?? []);
      listeners.delete(event);
      for (const handler of handlers) {
        handler(...args);
      }
      return true;
    }
  }) as Phaser.GameObjects.Sprite & { setFrame: jest.Mock };

  return { sprite, setFrame, listeners };
}

describe("RandomSpriteComponent", () => {
  it("defers frame selection until sceneInitialized when RandomService is registered after prefab construction", () => {
    const { scene, services, sceneInitialized } = createTestScene(false);
    const { sprite, setFrame } = createTestSprite(scene);
    const frames = ["tree_1.png", "tree_2.png", "tree_3.png"];

    // Constructed during editorCreate() before RandomService exists on the scene.
    expect(() => new RandomSpriteComponent(sprite, frames)).not.toThrow();
    expect(setFrame).not.toHaveBeenCalled();

    const randomService = new RandomService("river-crossing-seed");
    const pickSpy = jest.spyOn(randomService, "pick").mockReturnValue("tree_2.png");
    services.push(randomService);

    sceneInitialized.next(true);

    expect(pickSpy).toHaveBeenCalledWith(frames);
    expect(setFrame).toHaveBeenCalledWith("tree_2.png");
  });

  it("applies a random frame immediately when the scene is already initialized", () => {
    const { scene, services } = createTestScene(true);
    const randomService = new RandomService("late-spawn-seed");
    const pickSpy = jest.spyOn(randomService, "pick").mockReturnValue("rock_3.png");
    services.push(randomService);
    const { sprite, setFrame, listeners } = createTestSprite(scene);
    const frames = ["rock_1.png", "rock_3.png"];

    new RandomSpriteComponent(sprite, frames);

    expect(pickSpy).toHaveBeenCalledWith(frames);
    expect(setFrame).toHaveBeenCalledWith("rock_3.png");
    expect(listeners.get(Phaser.GameObjects.Events.DESTROY)?.size ?? 0).toBe(0);
  });

  it("unsubscribes and skips frame selection if the game object is destroyed before sceneInitialized", () => {
    const { scene, services, sceneInitialized } = createTestScene(false);
    const { sprite, setFrame } = createTestSprite(scene);
    const frames = ["tree_1.png", "tree_2.png"];

    new RandomSpriteComponent(sprite, frames);

    sprite.active = false;
    sprite.emit(Phaser.GameObjects.Events.DESTROY);

    const randomService = new RandomService("destroyed-before-init-seed");
    const pickSpy = jest.spyOn(randomService, "pick");
    services.push(randomService);

    sceneInitialized.next(true);

    expect(pickSpy).not.toHaveBeenCalled();
    expect(setFrame).not.toHaveBeenCalled();
  });

  it("does nothing when frames is empty", () => {
    const { scene, services } = createTestScene(true);
    const randomService = new RandomService("empty-frames-seed");
    const pickSpy = jest.spyOn(randomService, "pick");
    services.push(randomService);
    const { sprite, setFrame } = createTestSprite(scene);

    new RandomSpriteComponent(sprite, []);

    expect(pickSpy).not.toHaveBeenCalled();
    expect(setFrame).not.toHaveBeenCalled();
  });
});
