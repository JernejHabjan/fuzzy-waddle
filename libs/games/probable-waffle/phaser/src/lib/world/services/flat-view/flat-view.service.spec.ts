import Phaser from "phaser";
import { Subject } from "rxjs";
import { GameEventEmitter } from "@fuzzy-waddle/platform-game-host";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { ActorData, ActorDataKey } from "../../../data/actor-data";
import { getGameObjectVisualBounds, getSelectableGameObject } from "../../../data/game-object-helper";
import { ColliderComponent } from "../../../entity/components/movement/collider-component";
import { FlyingComponent } from "../../../entity/components/movement/flying-component";
import { SelectableComponent } from "../../../entity/components/selectable-component";
import { RepresentableComponent } from "../../../entity/components/representable-component";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { ResourceSourceComponent } from "../../../entity/components/resource/resource-source-component";
import { ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { ActorIndexSystem } from "../ActorIndexSystem";
import { getFlatViewAdapter } from "./flat-view-owner";
import { FlatViewService } from "./flat-view.service";

type ComponentMapInput = ConstructorParameters<typeof ActorData>[0];

function createFakeImage(x: number, y: number) {
  return {
    x,
    y,
    active: true,
    visible: true,
    frame: { width: 64, height: 32 },
    width: 64,
    height: 32,
    setOrigin: jest.fn().mockReturnThis(),
    setDisplaySize: jest.fn().mockReturnThis(),
    setAlpha: jest.fn().mockReturnThis(),
    setInteractive: jest.fn().mockReturnThis(),
    setScale: jest.fn().mockReturnThis(),
    setTint: jest.fn().mockReturnThis(),
    clearTint: jest.fn().mockReturnThis()
  };
}

function createFakeGraphics() {
  return {
    active: true,
    lineStyle: jest.fn().mockReturnThis(),
    fillStyle: jest.fn().mockReturnThis(),
    fillCircle: jest.fn().mockReturnThis(),
    strokeCircle: jest.fn().mockReturnThis(),
    beginPath: jest.fn().mockReturnThis(),
    moveTo: jest.fn().mockReturnThis(),
    lineTo: jest.fn().mockReturnThis(),
    strokePath: jest.fn().mockReturnThis(),
    destroy: jest.fn()
  };
}

function createMockSceneAndTilemap() {
  const keyboardHandlers = new Map<string, Array<{ fn: (...args: unknown[]) => void; ctx: unknown }>>();
  const sceneEvents = new Map<string, Array<{ fn: (...args: unknown[]) => void; ctx: unknown }>>();
  const allScenes = new Subject<{ name: string; data?: unknown }>();
  const childrenList: unknown[] = [];
  const createdContainers: Array<{ destroy: jest.Mock; visible: boolean }> = [];
  const createdImages: Array<ReturnType<typeof createFakeImage>> = [];

  const scene = Object.assign(Object.create(ProbableWaffleScene.prototype), {
    scene: {
      scene: {},
      isActive: () => true
    },
    children: { list: childrenList },
    textures: { exists: () => false },
    input: {
      keyboard: {
        on: jest.fn((event: string, fn: (...args: unknown[]) => void, ctx: unknown) => {
          const list = keyboardHandlers.get(event) ?? [];
          list.push({ fn, ctx });
          keyboardHandlers.set(event, list);
        }),
        off: jest.fn((event: string, fn: (...args: unknown[]) => void, ctx: unknown) => {
          const list = keyboardHandlers.get(event) ?? [];
          keyboardHandlers.set(
            event,
            list.filter((item) => item.fn !== fn || item.ctx !== ctx)
          );
        })
      }
    },
    events: {
      on: jest.fn((event: string, fn: (...args: unknown[]) => void, ctx: unknown) => {
        const list = sceneEvents.get(event) ?? [];
        list.push({ fn, ctx });
        sceneEvents.set(event, list);
      }),
      once: jest.fn((event: string, fn: (...args: unknown[]) => void, ctx: unknown) => {
        const list = sceneEvents.get(event) ?? [];
        list.push({ fn, ctx });
        sceneEvents.set(event, list);
      }),
      off: jest.fn((event: string, fn: (...args: unknown[]) => void, ctx: unknown) => {
        const list = sceneEvents.get(event) ?? [];
        sceneEvents.set(
          event,
          list.filter((item) => item.fn !== fn || item.ctx !== ctx)
        );
      })
    },
    add: {
      container: jest.fn(() => {
        const container = {
          active: true,
          visible: true,
          depth: 0,
          list: [] as unknown[],
          getData: () => undefined,
          setDepth(d: number) {
            this.depth = d;
            return this;
          },
          setVisible(v: boolean) {
            this.visible = v;
            return this;
          },
          add(child: unknown) {
            this.list.push(child);
            return this;
          },
          removeAll: jest.fn(),
          destroy: jest.fn()
        };
        createdContainers.push(container);
        childrenList.push(container);
        return container;
      }),
      image: jest.fn((x: number, y: number) => {
        const image = createFakeImage(x, y);
        createdImages.push(image);
        return image;
      }),
      graphics: jest.fn(() => createFakeGraphics())
    },
    communicator: { allScenes },
    getSceneGameData: () => ({ services: [], components: [], systems: [], initializers: {} })
  }) as unknown as ProbableWaffleScene;

  const tilemap = {
    tileWidth: 64,
    tileHeight: 32,
    getTileAtWorldXY: jest.fn(() => ({ x: 4, y: 6 })),
    tileToWorldXY: jest.fn((tx: number, ty: number) => ({ x: tx * 32, y: ty * 16 }))
  } as unknown as Phaser.Tilemaps.Tilemap;

  return {
    scene,
    tilemap,
    childrenList,
    createdContainers,
    createdImages,
    allScenes,
    emitKeyDown(event: Partial<KeyboardEvent>) {
      for (const listener of keyboardHandlers.get("keydown") ?? []) {
        listener.fn.call(listener.ctx, event);
      }
    }
  };
}

function createTreeActor(scene: ProbableWaffleScene, idValue: string) {
  const selectable = Object.assign(Object.create(SelectableComponent.prototype), {});
  const id = Object.assign(Object.create(IdComponent.prototype), { id: idValue });
  const treeData = new ActorData(
    new Map<unknown, unknown>([
      [ColliderComponent, { colliderDefinition: { enabled: true } }],
      [ResourceSourceComponent, { resourceSourceDefinition: { resourceType: ResourceType.Wood } }],
      [SelectableComponent, selectable],
      [IdComponent, id]
    ]) as ComponentMapInput,
    new Map()
  );

  const treeState = {
    scene,
    active: true,
    visible: true,
    alpha: 1,
    name: "",
    hasTransformComponent: true,
    x: 160,
    y: 112,
    z: 0,
    input: { enabled: true },
    setAlpha(value: number) {
      treeState.alpha = value;
    },
    getBounds: () => new Phaser.Geom.Rectangle(128, 32, 64, 96),
    once: jest.fn(),
    on: jest.fn(),
    off: jest.fn(),
    getData: (key: string) => (key === ActorDataKey ? treeData : undefined)
  };
  return treeState;
}

describe("FlatViewService", () => {
  it("toggles flat view, hides collapsible actors via alpha+input, exposes visual bounds & proxy ownership, and restores cleanly", () => {
    const env = createMockSceneAndTilemap();
    const treeState = createTreeActor(env.scene, "tree-1");
    const tree = treeState as unknown as Phaser.GameObjects.GameObject;
    env.childrenList.push(tree);

    const refreshRenderedTransform = jest.fn();
    const elevatedUnitData = new ActorData(
      new Map<unknown, unknown>([
        [
          RepresentableComponent,
          {
            logicalWorldTransform: { x: 160, y: 112, z: 42 },
            refreshRenderedTransform
          }
        ]
      ]) as ComponentMapInput,
      new Map()
    );
    const elevatedUnit = {
      scene: env.scene,
      active: true,
      name: "",
      getData: (key: string) => (key === ActorDataKey ? elevatedUnitData : undefined)
    } as unknown as Phaser.GameObjects.GameObject;
    env.childrenList.push(elevatedUnit);

    const service = new FlatViewService(env.scene, env.tilemap);
    expect(getFlatViewAdapter(env.scene)).toBe(service);

    // Verify subscribers observe the updated proxy bounds immediately when isFlattened$ emits.
    let boundsObservedInSubscriber: Phaser.Geom.Rectangle | null = null;
    service.isFlattened$.subscribe((flattened) => {
      if (flattened) {
        boundsObservedInSubscriber = getGameObjectVisualBounds(tree);
      }
    });

    expect(service.toggle()).toBe(true);
    expect(treeState.alpha).toBe(0);
    expect(treeState.visible).toBe(true);
    expect(treeState.input.enabled).toBe(false);
    expect(refreshRenderedTransform).toHaveBeenCalledTimes(1);
    expect(boundsObservedInSubscriber).not.toBeNull();
    expect(service.getEffectiveRenderedZ(elevatedUnit, 42)).toBe(0);

    // Interactive proxy tile image maps back to the owning tree actor.
    expect(env.createdImages.length).toBeGreaterThan(0);
    expect(getSelectableGameObject(env.createdImages[0] as unknown as Phaser.GameObjects.GameObject)).toBe(tree);

    // Exit flat view restores alpha, input, and destroys proxy container.
    expect(service.toggle()).toBe(false);
    expect(treeState.alpha).toBe(1);
    expect(treeState.input.enabled).toBe(true);
    expect(env.createdContainers[0]?.destroy).toHaveBeenCalledWith(true);
    expect(service.getEffectiveRenderedZ(elevatedUnit, 42)).toBe(42);
    expect(refreshRenderedTransform).toHaveBeenCalledTimes(2);

    service.destroy();
    expect(getFlatViewAdapter(env.scene)).toBeUndefined();
  });

  it("collapses and restores actors registered/unregistered via ActorIndexSystem while flattened", () => {
    const env = createMockSceneAndTilemap();
    const actorRegistered = new GameEventEmitter<Phaser.GameObjects.GameObject>();
    const actorUnregistered = new GameEventEmitter<Phaser.GameObjects.GameObject>();
    const actorIndex = { actorRegistered, actorUnregistered } as unknown as ActorIndexSystem;
    const service = new FlatViewService(env.scene, env.tilemap, actorIndex);

    service.setFlattened(true);

    const dynamicTreeState = createTreeActor(env.scene, "tree-dynamic");
    const dynamicTree = dynamicTreeState as unknown as Phaser.GameObjects.GameObject;
    actorRegistered.emit(dynamicTree);

    expect(service.isActorFlattened(dynamicTree)).toBe(true);
    expect(dynamicTreeState.alpha).toBe(0);

    actorUnregistered.emit(dynamicTree);
    expect(service.isActorFlattened(dynamicTree)).toBe(false);
    expect(dynamicTreeState.alpha).toBe(1);
    expect(env.createdContainers[0]?.destroy).toHaveBeenCalledWith(true);

    service.destroy();
  });

  it("keeps flying units at their logical elevation while flattened", () => {
    const env = createMockSceneAndTilemap();
    const service = new FlatViewService(env.scene, env.tilemap);
    const flyingData = new ActorData(
      new Map<unknown, unknown>([[FlyingComponent, {}]]) as ComponentMapInput,
      new Map()
    );
    const bird = {
      scene: env.scene,
      active: true,
      getData: (key: string) => (key === ActorDataKey ? flyingData : undefined)
    } as unknown as Phaser.GameObjects.GameObject;

    service.setFlattened(true);
    expect(service.getEffectiveRenderedZ(bird, 42)).toBe(42);
    service.destroy();
  });

  it("toggles on Spacebar while respecting modal, typing targets, modifier keys, and repeat", () => {
    const env = createMockSceneAndTilemap();
    const service = new FlatViewService(env.scene, env.tilemap);
    const preventDefault = jest.fn();

    env.emitKeyDown({ code: "Space", repeat: false, target: null, preventDefault });
    expect(service.isFlattened).toBe(true);
    expect(preventDefault).toHaveBeenCalledTimes(1);

    // Ignored on repeat or with modifiers or typing target
    env.emitKeyDown({ code: "Space", repeat: true, target: null, preventDefault });
    env.emitKeyDown({ code: "Space", repeat: false, ctrlKey: true, target: null, preventDefault });
    env.emitKeyDown({
      code: "Space",
      repeat: false,
      target: { tagName: "INPUT", isContentEditable: false } as unknown as EventTarget,
      preventDefault
    });
    expect(service.isFlattened).toBe(true);

    // Ignored while external modal is open
    env.allScenes.next({ name: "external-modal-opened" });
    env.emitKeyDown({ code: "Space", repeat: false, target: null, preventDefault });
    expect(service.isFlattened).toBe(true);

    // Resumes after external modal closes
    env.allScenes.next({ name: "external-modal-closed" });
    env.emitKeyDown({ code: "Space", repeat: false, target: null, preventDefault });
    expect(service.isFlattened).toBe(false);

    service.destroy();
  });
});
