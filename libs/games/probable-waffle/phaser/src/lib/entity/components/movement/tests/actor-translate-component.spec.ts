import Phaser from "phaser";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import { ProbableWaffleScene } from "../../../../core/probable-waffle.scene";
import { ActorData, ActorDataKey } from "../../../../data/actor-data";
import { ActorIndexSystem } from "../../../../world/services/ActorIndexSystem";
import { DepthHelper } from "../../../../world/services/depth.helper";
import { TilemapComponent } from "../../../../world/tilemap/tilemap.component";
import { RepresentableComponent } from "../../representable-component";
import { ActorTranslateComponent } from "../actor-translate-component";

jest.mock("../../../../data/game-object-helper", () => ({
  getGameObjectBounds: jest.fn(),
  getGameObjectLogicalTransform: jest.fn(),
  getGameObjectRenderedTransform: jest.fn(),
  getGameObjectVisibility: jest.fn(),
  onObjectReady: jest.fn()
}));

function createScene(): Phaser.Scene {
  const events = new Phaser.Events.EventEmitter();
  return {
    events,
    sys: { queueDepthSort: jest.fn(), events }
  } as unknown as Phaser.Scene;
}

function createActorData(representable: RepresentableComponent, translate: ActorTranslateComponent): ActorData {
  const components: ConstructorParameters<typeof ActorData>[0] = new Map();
  components.set(RepresentableComponent, representable);
  components.set(ActorTranslateComponent, translate);
  return new ActorData(components, new Map());
}

describe("ActorTranslateComponent", () => {
  afterEach(() => jest.restoreAllMocks());

  it("updates RepresentableComponent and rendered transform before notifying movement listeners", () => {
    const setActorDepth = jest.spyOn(DepthHelper, "setActorDepth").mockImplementation(() => undefined);
    const scene = createScene();
    const actor = Object.assign(new Phaser.GameObjects.GameObject(scene, "unit"), {
      hasTransformComponent: true,
      x: 10,
      y: 20,
      z: 0
    });
    const representable = new RepresentableComponent(actor, {
      width: 32,
      height: 32,
      origin: { x: 0.5, y: 0.5 }
    });
    representable.logicalWorldTransform = { x: 10, y: 20, z: 0 };

    const translate = new ActorTranslateComponent(actor, {
      tileMoveDuration: 500,
      movementTerrainType: MovementTerrainType.Ground
    });
    actor.setData(ActorDataKey, createActorData(representable, translate));
    translate.init();

    const observed: {
      emitted: { x: number; y: number; z: number };
      logical: { x: number; y: number; z: number };
      rendered: { x: number; y: number };
      depthCalls: number;
    }[] = [];
    translate.actorMovedLogicalPosition.subscribe((emitted) => {
      observed.push({
        emitted: { ...emitted },
        logical: { ...representable.logicalWorldTransform },
        rendered: { x: actor.x, y: actor.y },
        depthCalls: setActorDepth.mock.calls.length
      });
    });

    const depthCallsBeforeMove = setActorDepth.mock.calls.length;
    translate.moveActorToLogicalPosition({ x: 80, y: 120, z: 4 });

    expect(observed).toEqual([
      {
        emitted: { x: 80, y: 120, z: 4 },
        logical: { x: 80, y: 120, z: 4 },
        rendered: { x: 80, y: 116 },
        depthCalls: depthCallsBeforeMove + 1
      }
    ]);
  });

  it("lazily resolves RepresentableComponent before notifying listeners prior to init", () => {
    jest.spyOn(DepthHelper, "setActorDepth").mockImplementation(() => undefined);
    const scene = createScene();
    const actor = Object.assign(new Phaser.GameObjects.GameObject(scene, "unit"), {
      hasTransformComponent: true,
      x: 0,
      y: 0,
      z: 0
    });
    const representable = new RepresentableComponent(actor, {
      width: 32,
      height: 32,
      origin: { x: 0.5, y: 0.5 }
    });
    const translate = new ActorTranslateComponent(actor, {
      tileMoveDuration: 500,
      movementTerrainType: MovementTerrainType.Ground
    });
    actor.setData(ActorDataKey, createActorData(representable, translate));

    let renderedDuringEmit: { x: number; y: number } | undefined;
    translate.actorMovedLogicalPosition.subscribe(() => {
      renderedDuringEmit = { x: actor.x, y: actor.y };
    });

    translate.moveActorToLogicalPosition({ x: 42, y: 64, z: 0 });

    expect(renderedDuringEmit).toEqual({ x: 42, y: 64 });
    expect(representable.logicalWorldTransform).toEqual({ x: 42, y: 64, z: 0 });
  });

  it("notifies ActorIndexSystem only when logical movement crosses onto a different tile", () => {
    jest.spyOn(DepthHelper, "setActorDepth").mockImplementation(() => undefined);
    const events = new Phaser.Events.EventEmitter();
    const notifyActorMoved = jest.fn();
    const actorIndex = Object.assign(Object.create(ActorIndexSystem.prototype), { notifyActorMoved });
    const tilemapComponent = Object.assign(Object.create(TilemapComponent.prototype), {
      tilemap: {
        getTileAtWorldXY: (worldX: number, worldY: number) => ({
          x: Math.floor(worldX / 64),
          y: Math.floor(worldY / 32)
        })
      }
    });
    const scene = Object.assign(Object.create(ProbableWaffleScene.prototype), {
      events,
      sys: { queueDepthSort: jest.fn(), events },
      getSceneGameData: () => ({
        services: [actorIndex],
        components: [tilemapComponent]
      })
    }) as ProbableWaffleScene;

    const actor = Object.assign(new Phaser.GameObjects.GameObject(scene, "unit"), {
      hasTransformComponent: true,
      x: 0,
      y: 0,
      z: 0
    });
    const representable = new RepresentableComponent(actor, {
      width: 32,
      height: 32,
      origin: { x: 0.5, y: 0.5 }
    });
    const translate = new ActorTranslateComponent(actor, {
      tileMoveDuration: 500,
      movementTerrainType: MovementTerrainType.Ground
    });
    actor.setData(ActorDataKey, createActorData(representable, translate));

    // Multiple sub-tile steps within tile (1, 1) notify only once
    translate.moveActorToLogicalPosition({ x: 70, y: 5, z: 0 });
    translate.moveActorToLogicalPosition({ x: 80, y: 10, z: 0 });
    translate.moveActorToLogicalPosition({ x: 90, y: 15, z: 0 });
    expect(notifyActorMoved).toHaveBeenCalledTimes(1);
    expect(notifyActorMoved).toHaveBeenLastCalledWith(actor, { x: 1, y: 1 });

    // Crossing into tile (2, 1) triggers a second notification
    translate.moveActorToLogicalPosition({ x: 130, y: 15, z: 0 });
    expect(notifyActorMoved).toHaveBeenCalledTimes(2);
    expect(notifyActorMoved).toHaveBeenLastCalledWith(actor, { x: 2, y: 1 });
  });
});
