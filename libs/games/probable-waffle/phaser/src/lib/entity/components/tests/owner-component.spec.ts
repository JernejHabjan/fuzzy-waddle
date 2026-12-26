import Phaser from "phaser";
import { OwnerComponent } from "../owner-component";
import { OwnerPresentation } from "../owner-presentation";
import { HealthComponent } from "../combat/components/health-component";
import { ContainerComponent } from "../building/container-component";
import { getActorComponent } from "../../../data/actor-component";
import { onObjectReady } from "../../../data/game-object-helper";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { applyTeamColorToGameObject } from "../../../world/services/team-color-texture.service";

jest.mock("../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../data/game-object-helper", () => ({ onObjectReady: jest.fn(), getGameObjectDepth: jest.fn() }));
jest.mock("../../../data/player-relation", () => ({ arePlayersAllied: jest.fn() }));
jest.mock("../../../world/services/scene-component-helpers", () => ({ getSceneService: jest.fn() }));
jest.mock("../../../world/services/ActorIndexSystem", () => ({ ActorIndexSystem: class {} }));
jest.mock("../../../world/scenes/GameProbableWaffleScene", () => ({ __esModule: true, default: class {} }));
jest.mock("../../../world/services/team-color-texture.service", () => ({
  applyTeamColorToGameObject: jest.fn()
}));
jest.mock("../../../world/services/lighting/scene-lighting.service.ts", () => ({ SceneLightingService: class {} }));
jest.mock("../../../world/services/lighting/lighting-game-object-meta", () => ({
  markGameObjectAmbientResponsive: jest.fn()
}));
jest.mock("../combat/components/health-component", () => ({
  HealthComponent: class {
    static KilledEvent = "killed";
  }
}));
jest.mock("../movement/actor-translate-component", () => ({ ActorTranslateComponent: class {} }));
jest.mock("../building/container-component", () => ({
  ContainerComponent: class {
    static GameObjectVisibilityChanged = "visibility";
  }
}));
jest.mock("../construction/construction-site-component", () => ({ ConstructionSiteComponent: class {} }));
jest.mock("../vision-component", () => ({
  VisionComponent: class {
    static VisibilityByCurrentPlayerChangedEvent = "vision-visibility-by-current-player-changed";
  }
}));

function fixture() {
  const events = new Phaser.Events.EventEmitter(),
    actorEvents = new Phaser.Events.EventEmitter();
  const rings: Array<ReturnType<typeof ring>> = [];
  function ring() {
    return {
      active: true,
      clear: jest.fn(),
      fillStyle: jest.fn(),
      fillRect: jest.fn(),
      setDepth: jest.fn(),
      setVisible: jest.fn(),
      destroy: jest.fn(),
      x: 0,
      y: 0
    };
  }
  const scene = {
    events,
    plugins: { get: jest.fn() },
    add: {
      graphics: () => {
        const value = ring();
        rings.push(value);
        return value;
      }
    },
    tweens: { chain: jest.fn() }
  };
  const actor = Object.assign(actorEvents, { scene, setTint: jest.fn(), clearTint: jest.fn() });
  const definition = { color: [] };
  const owner = new OwnerComponent(actor as unknown as Phaser.GameObjects.GameObject, definition);
  return { scene, actor, owner, rings, definition };
}

describe("owner facade and visual lifecycle", () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(getActorComponent).mockReturnValue(undefined);
    jest.mocked(getSceneService).mockReturnValue(undefined);
    OwnerComponent.useColorReplace = false;
  });

  it("retains definition, serialization, no-op and index-before-owner-before-visual-before-event ordering", () => {
    const f = fixture(),
      order: string[] = [];
    jest.mocked(getSceneService).mockReturnValue({
      updateActorOwnership: (_actor: unknown, old: number, next: number) => {
        expect(f.owner.getOwner()).toBeUndefined();
        expect(old).toBeUndefined();
        expect(next).toBe(2);
        order.push("index");
      }
    } as never);
    const visuals = jest.spyOn(OwnerPresentation.prototype, "tryToSetComponents").mockImplementation(() => {
      expect(f.owner.getOwner()).toBe(2);
      order.push("visual");
    });
    f.actor.on(OwnerComponent.OwnerChangedEvent, (old: number | undefined, next: number | undefined) => {
      expect([old, next]).toEqual([undefined, 2]);
      order.push("event");
    });
    f.owner.setData({ ownerId: 2 });
    f.owner.setOwner(2);
    f.owner.setData({ ownerId: undefined });
    expect(order).toEqual(["index", "visual", "event"]);
    expect(f.owner.ownerDefinition).toBe(f.definition);
    expect(f.owner.getData()).toEqual({ ownerId: 2 });
    visuals.mockRestore();
    f.actor.emit(Phaser.GameObjects.Events.DESTROY);
  });

  it("preserves index throws without assignment, visual work or owner events", () => {
    const f = fixture(),
      event = jest.fn(),
      error = new Error("index");
    f.actor.on(OwnerComponent.OwnerChangedEvent, event);
    jest.mocked(getSceneService).mockReturnValue({
      updateActorOwnership: () => {
        throw error;
      }
    } as never);
    expect(() => f.owner.setOwner(2)).toThrow(error);
    expect(f.owner.getOwner()).toBeUndefined();
    expect(event).not.toHaveBeenCalled();
    f.actor.emit(Phaser.GameObjects.Events.DESTROY);
  });

  it("supports eager ready, public color, initial conversion blink and explicit clear visual cleanup", () => {
    jest.mocked(onObjectReady).mockImplementation((_actor, callback, context) => callback.call(context));
    const f = fixture(),
      color = new Phaser.Display.Color(1, 2, 3);
    f.owner.ownerColor = color;
    expect(f.owner.ownerColor).toBe(color);
    f.owner.setOwnerWithBlink(2);
    f.owner.setOwnerWithBlink(2);
    f.owner.setOwnerWithBlink(3);
    expect(f.scene.tweens.chain).toHaveBeenCalledTimes(1);
    f.owner.clearOwner();
    expect(f.owner.getOwner()).toBeUndefined();
    f.actor.emit(HealthComponent.KilledEvent);
    expect(f.scene.events.listenerCount(Phaser.Scenes.Events.UPDATE)).toBe(0);
    expect(f.actor.listenerCount(ContainerComponent.GameObjectVisibilityChanged)).toBe(0);
    jest.mocked(onObjectReady).mockReset();
  });

  it("applies baked team-color textures with zero UPDATE listeners or floating owner badges and keeps delayed color callbacks", () => {
    jest.useFakeTimers();
    const notifyActorAppearanceChanged = jest.fn();
    jest.mocked(onObjectReady).mockImplementation((_actor, callback, context) => callback.call(context));
    jest.mocked(getSceneService).mockImplementation((_scene, token) =>
      token === ActorIndexSystem
        ? ({
            updateActorOwnership: jest.fn(),
            notifyActorAppearanceChanged
          } as never)
        : undefined
    );
    const f = fixture(),
      applied = jest.fn();
    f.actor.on(OwnerComponent.OwnerColorAppliedEvent, applied);
    f.owner.ownerColor = new Phaser.Display.Color(1, 2, 3);
    f.owner.setOwner(2);
    expect(f.scene.events.listenerCount(Phaser.Scenes.Events.UPDATE)).toBe(0);
    expect(f.rings).toHaveLength(0);
    expect(notifyActorAppearanceChanged).toHaveBeenCalledWith(f.actor);
    expect(applyTeamColorToGameObject).toHaveBeenCalledWith(f.actor, f.owner.ownerColor.color);

    const expectedColor = f.owner.ownerColor;
    jest.runOnlyPendingTimers();
    expect(applied).toHaveBeenCalledWith(expectedColor);

    f.owner.clearOwner();
    // In a non-GameProbableWaffleScene mock, ownerColor stays unchanged until cleared explicitly;
    // unowned actors resolve to their original/neutral fallback color (never raw magenta).
    f.owner.ownerColor = undefined;
    expect(f.owner.getVisualColorHex()).toBe(0x94a3b8);

    f.actor.emit(HealthComponent.KilledEvent);
    f.actor.emit(Phaser.GameObjects.Events.DESTROY);
    jest.useRealTimers();
    jest.mocked(onObjectReady).mockReset();
  });

  it("resolves unowned actors to original/faction default colors instead of raw magenta", () => {
    jest.mocked(onObjectReady).mockImplementation((_actor, callback, context) => callback.call(context));
    const scene = { events: new Phaser.Events.EventEmitter(), plugins: { get: jest.fn() } };
    const sandholdActor = Object.assign(new Phaser.Events.EventEmitter(), { scene, name: "Sandhold" });
    const sandholdOwner = new OwnerComponent(sandholdActor as unknown as Phaser.GameObjects.GameObject, {
      color: [{ originalColor: 0x4dbd33, epsilon: 0.1 }]
    });
    expect(sandholdOwner.getOwner()).toBeUndefined();
    expect(sandholdOwner.getVisualColorHex()).toBe(0x4dbd33);
    expect(applyTeamColorToGameObject).toHaveBeenCalledWith(sandholdActor, 0x4dbd33);

    const skaduweeActor = Object.assign(new Phaser.Events.EventEmitter(), { scene, name: "SkaduweeWorkerMale" });
    const skaduweeOwner = new OwnerComponent(skaduweeActor as unknown as Phaser.GameObjects.GameObject, {
      color: [{ originalColor: 0x000000, epsilon: 0 }]
    });
    expect(skaduweeOwner.getVisualColorHex()).toBe(0x5b8bd9);
    expect(applyTeamColorToGameObject).toHaveBeenCalledWith(skaduweeActor, 0x5b8bd9);
    jest.mocked(onObjectReady).mockReset();
  });
  it("retains opt-in pipeline setup/removal and definition color references", () => {
    OwnerComponent.useColorReplace = true;
    const plugin = { add: jest.fn(() => ({ name: "pipeline" })), remove: jest.fn() };
    const events = new Phaser.Events.EventEmitter(),
      actor = new Phaser.Events.EventEmitter();
    const scene = { events, plugins: { get: jest.fn(() => plugin) } };
    Object.assign(actor, { scene });
    const definition = { color: [{ originalColor: 1, epsilon: 0.1 }] };
    jest.mocked(onObjectReady).mockImplementation((_actor, callback, context) => callback.call(context));
    const owner = new OwnerComponent(actor as unknown as Phaser.GameObjects.GameObject, definition);
    owner.ownerColor = new Phaser.Display.Color(1, 2, 3);
    owner.setOwner(2);
    expect(plugin.add).toHaveBeenCalledWith(
      actor,
      expect.objectContaining({ originalColor: 1, epsilon: 0.1, newColor: owner.ownerColor.color })
    );
    actor.emit(Phaser.GameObjects.Events.DESTROY);
    expect(plugin.remove).toHaveBeenCalledWith(actor, "pipeline");
    expect(events.listenerCount(Phaser.Scenes.Events.UPDATE)).toBe(0);
    jest.mocked(onObjectReady).mockReset();
    OwnerComponent.useColorReplace = false;
  });
});
