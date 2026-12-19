import Phaser from "phaser";
import { Subject } from "rxjs";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import { OrderType } from "../../ai/order-type";
import { ProbableWaffleScene } from "../../core/probable-waffle.scene";
import { ActorDataKey } from "../../data/actor-data";
import { ContainerComponent } from "../../entity/components/building/container-component";
import { AttackComponent } from "../../entity/components/combat/components/attack-component";
import { SpellComponent } from "../../entity/components/combat/components/spell-component";
import { ActorTranslateComponent } from "../../entity/components/movement/actor-translate-component";
import { OwnerComponent } from "../../entity/components/owner-component";
import { SpellCastingSystem } from "../../entity/systems/spell-casting.system";
import { DistanceHelper } from "../../library/distance-helper";
import { CommandBusService } from "../../world/services/multiplayer/command-bus.service";
import { NavigationService } from "../../world/services/navigation.service";
import { IsoHelper } from "../../world/tilemap/iso-helper";
import { CursorHandler } from "./cursor.handler";
import { PlayerActionsHandler } from "./player-actions-handler";
import { SelectionTabHandler } from "./selection-tab-handler";
import { SpellCursor } from "./spell-cursor";

function createFakeActor(
  components: Array<[new (...args: never[]) => unknown, unknown]>,
  extra?: Partial<{ name: string }>
): Phaser.GameObjects.GameObject {
  const componentMap = new Map<new (...args: never[]) => unknown, unknown>(components);
  return {
    name: extra?.name ?? "skaduwee_warrior_male",
    getData: (key: string) => (key === ActorDataKey ? { components: componentMap } : undefined)
  } as unknown as Phaser.GameObjects.GameObject;
}

function createFakeScene(options?: {
  playerNumber?: number;
  services?: unknown[];
  components?: unknown[];
}): ProbableWaffleScene {
  const scene = Object.create(ProbableWaffleScene.prototype) as Record<string, unknown>;
  Object.defineProperties(scene, {
    isSpectator: { value: false, configurable: true, writable: true },
    playerOrNull: { value: { playerNumber: options?.playerNumber ?? 1 }, configurable: true, writable: true },
    baseGameData: {
      value: {
        user: { playerNumber: options?.playerNumber ?? 1 },
        gameInstance: {
          gameInstanceMetadata: { isReplay: () => false },
          gameState: { data: {} },
          getPlayerByNumber: () => ({ playerNumber: options?.playerNumber ?? 1 })
        }
      },
      configurable: true,
      writable: true
    },
    events: { value: { emit: jest.fn() }, configurable: true, writable: true },
    getSceneGameData: {
      value: () => ({
        services: options?.services ?? [],
        components: options?.components ?? []
      }),
      configurable: true,
      writable: true
    }
  });
  return scene as unknown as ProbableWaffleScene;
}

function createSpellCursor(isCasting = false) {
  const spellCursor = Object.create(SpellCursor.prototype) as {
    startCastingSpell: { emit: jest.Mock };
    deactivate: jest.Mock;
    isCasting: boolean;
  };
  Object.defineProperty(spellCursor, "isCasting", {
    get: () => isCasting,
    configurable: true
  });
  spellCursor.startCastingSpell = { emit: jest.fn() };
  spellCursor.deactivate = jest.fn();
  return spellCursor;
}

function createSpellCaster(options: {
  spells: SpellType[];
  owner?: number;
  researched?: (spellType: SpellType) => boolean;
  canCast?: (spellType: SpellType) => boolean;
  hasAttack?: boolean;
}) {
  const spellComponent = {
    availableSpells: options.spells,
    isSpellResearched: jest.fn((spellType: SpellType) => (options.researched ? options.researched(spellType) : true)),
    canCastSpell: jest.fn((spellType: SpellType) => (options.canCast ? options.canCast(spellType) : true))
  };
  const ownerComponent = {
    getOwner: () => options.owner ?? 1
  };
  const components: Array<[new (...args: never[]) => unknown, unknown]> = [
    [SpellComponent as unknown as new (...args: never[]) => unknown, spellComponent],
    [OwnerComponent as unknown as new (...args: never[]) => unknown, ownerComponent]
  ];
  if (options.hasAttack) {
    components.push([AttackComponent as unknown as new (...args: never[]) => unknown, {}]);
  }
  return { actor: createFakeActor(components), spellComponent };
}

function createHandler(options: {
  scene: ProbableWaffleScene;
  hudScene?: ProbableWaffleScene;
  primarySelectedActor?: Phaser.GameObjects.GameObject;
  currentSelectedActors?: Phaser.GameObjects.GameObject[];
  buildingModeActive?: boolean;
}) {
  const handler = Object.create(PlayerActionsHandler.prototype) as unknown as {
    onKeyDown(event: KeyboardEvent): void;
    startOrderCommand(orderType: OrderType, actors: Phaser.GameObjects.GameObject[]): void;
    stopOrderCommand: jest.Mock;
    setBuildingMode: jest.Mock;
    issueImmediateOrder: jest.Mock;
    primarySelectedActor?: Phaser.GameObjects.GameObject;
    currentSelectedActors: Phaser.GameObjects.GameObject[];
    buildingModeActive: boolean;
  };
  Object.assign(handler, {
    scene: options.scene,
    hudScene: options.hudScene ?? createFakeScene(),
    primarySelectedActor: options.primarySelectedActor,
    currentSelectedActors:
      options.currentSelectedActors ?? (options.primarySelectedActor ? [options.primarySelectedActor] : []),
    buildingModeActive: options.buildingModeActive ?? false,
    externalModalOpen: false,
    HOTKEYS: ["q", "w", "e", "r", "t", "y", "u", "i", "o"],
    stopOrderCommand: jest.fn(),
    setBuildingMode: jest.fn(),
    issueImmediateOrder: jest.fn()
  });
  return handler;
}

it("places one Healing Totem from the closest ready caster", () => {
  const commandBus = Object.create(CommandBusService.prototype) as { dispatch: jest.Mock };
  commandBus.dispatch = jest.fn(() => ({ status: "dispatched" }));
  const scene = createFakeScene({ services: [commandBus] });
  Object.defineProperties(scene, {
    cameras: { value: { main: { getWorldPoint: () => ({ x: 1, y: 1 }) } } },
    input: { value: {} }
  });
  const caster = (id: string, ready: boolean) => {
    const components = new Map<unknown, unknown>([
      [IdComponent, { id }],
      [OwnerComponent, { getOwner: () => 1 }]
    ]);
    const systems = new Map([[SpellCastingSystem, { canCastSpell: () => ready, isValidTarget: () => true }]]);
    return {
      active: true,
      getData: (key: string) => (key === ActorDataKey ? { components, systems } : undefined)
    };
  };
  const closestOnCooldown = caster("1", false);
  const readyFartherAway = caster("2", true);
  const readyClosest = caster("3", true);
  const tile = { x: 4, y: 7 };
  const toTile = jest.spyOn(IsoHelper, "isometricWorldToTileXY").mockReturnValue(tile);
  const distance = jest
    .spyOn(DistanceHelper, "getTileDistanceBetweenGameObjectAndTile")
    .mockImplementation((actor) => (actor === readyClosest ? 2 : 4));
  const cursor = Object.assign(Object.create(SpellCursor.prototype), {
    scene,
    spellType: SpellType.HealingTotem,
    selectedCasters: [closestOnCooldown, readyFartherAway, readyClosest],
    spellCast: { emit: jest.fn() }
  }) as { handlePointerDown(pointer: { button: number; x: number; y: number }): void };

  cursor.handlePointerDown({ button: 0, x: 1, y: 1 });

  expect(commandBus.dispatch).toHaveBeenCalledTimes(1);
  expect(commandBus.dispatch).toHaveBeenCalledWith(
    expect.objectContaining({ spellType: SpellType.HealingTotem, actorIds: ["3"], tileVec3: { ...tile, z: 0 } })
  );
  toTile.mockRestore();
  distance.mockRestore();
});

it("refreshes the Phase Shift preview while the pointer is stationary", () => {
  const pointer = { x: 10, y: 20 };
  const handlePointerMove = jest.fn();
  const cursor = Object.assign(Object.create(SpellCursor.prototype), {
    scene: { input: { activePointer: pointer } },
    spellType: SpellType.BansheeTeleport,
    handlePointerMove
  }) as { refreshAdvancedPreview(): void };

  cursor.refreshAdvancedPreview();
  expect(handlePointerMove).toHaveBeenCalledWith(pointer);
});

it("blocks spell clicks during a modal while still allowing cursor teardown", () => {
  const destroy = jest.fn();
  const cursor = Object.assign(Object.create(SpellCursor.prototype), {
    spellType: SpellType.BansheeTeleport,
    externalModalOpen: true,
    aoeCircle: { destroy }
  }) as { isCasting: boolean; deactivate(): void; handlePointerDown(pointer: { button: number }): void };

  // Input must return before using the scene or dispatching a command.
  cursor.handlePointerDown({ button: 0 });
  cursor.deactivate();
  expect(cursor.isCasting).toBe(false);
  expect(destroy).toHaveBeenCalledTimes(1);
});

describe("standing order keyboard shortcuts", () => {
  it.each([
    ["KeyH", OrderType.HoldPosition],
    ["KeyJ", OrderType.Heal]
  ])("routes %s to the matching order", (code, order) => {
    const actors = [{}];
    const handler = Object.create(PlayerActionsHandler.prototype) as {
      onKeyDown(event: KeyboardEvent): void;
      issueImmediateOrder: jest.Mock;
      startOrderCommand: jest.Mock;
    };
    Object.assign(handler, {
      scene: {
        isSpectator: false,
        baseGameData: { gameInstance: { gameInstanceMetadata: { isReplay: () => false } } }
      },
      currentSelectedActors: actors,
      HOTKEYS: [],
      issueImmediateOrder: jest.fn(),
      startOrderCommand: jest.fn()
    });
    const event = { code, preventDefault: jest.fn() } as unknown as KeyboardEvent;

    handler.onKeyDown(event);

    if (order === OrderType.HoldPosition) expect(handler.issueImmediateOrder).toHaveBeenCalledWith(order, actors);
    else expect(handler.startOrderCommand).toHaveBeenCalledWith(order, actors);
    expect(event.preventDefault).toHaveBeenCalled();
  });
});

describe("spell keyboard shortcuts", () => {
  it("activates Surstromming via KeyQ for a selected Skaduwee warrior", () => {
    const spellCursor = createSpellCursor();
    const scene = createFakeScene({ services: [spellCursor] });
    const { actor } = createSpellCaster({ spells: [SpellType.Surstromming] });
    const handler = createHandler({ scene, primarySelectedActor: actor });
    const event = { code: "KeyQ", preventDefault: jest.fn() } as unknown as KeyboardEvent;

    handler.onKeyDown(event);

    expect(handler.stopOrderCommand).toHaveBeenCalledTimes(1);
    expect(spellCursor.startCastingSpell.emit).toHaveBeenCalledWith(SpellType.Surstromming);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["KeyQ", SpellType.FrostNova],
    ["KeyW", SpellType.Snowstorm],
    ["KeyE", SpellType.HealingRain],
    ["KeyR", SpellType.Surstromming]
  ])("maps %s to %s on a multi-spell magician", (code, expectedSpell) => {
    const spellCursor = createSpellCursor();
    const scene = createFakeScene({ services: [spellCursor] });
    const { actor } = createSpellCaster({
      spells: [SpellType.FrostNova, SpellType.Snowstorm, SpellType.HealingRain, SpellType.Surstromming]
    });
    const handler = createHandler({ scene, primarySelectedActor: actor });
    const event = { code, preventDefault: jest.fn() } as unknown as KeyboardEvent;

    handler.onKeyDown(event);

    expect(spellCursor.startCastingSpell.emit).toHaveBeenCalledWith(expectedSpell);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
  });

  it("does not activate a spell when it is unresearched, on cooldown, or owned by another player", () => {
    const spellCursor = createSpellCursor();
    const scene = createFakeScene({ playerNumber: 1, services: [spellCursor] });

    const unresearched = createSpellCaster({
      spells: [SpellType.FrostNova],
      researched: () => false
    }).actor;
    const onCooldown = createSpellCaster({
      spells: [SpellType.Surstromming],
      canCast: () => false
    }).actor;
    const enemy = createSpellCaster({
      spells: [SpellType.Surstromming],
      owner: 2
    }).actor;

    for (const actor of [unresearched, onCooldown, enemy]) {
      const handler = createHandler({ scene, primarySelectedActor: actor });
      const event = { code: "KeyQ", preventDefault: jest.fn() } as unknown as KeyboardEvent;
      handler.onKeyDown(event);
      expect(spellCursor.startCastingSpell.emit).not.toHaveBeenCalled();
    }
  });

  it("activates a spell if another owned selected caster is ready while primary is on cooldown", () => {
    const spellCursor = createSpellCursor();
    const scene = createFakeScene({ services: [spellCursor] });
    const primaryOnCooldown = createSpellCaster({
      spells: [SpellType.Surstromming],
      canCast: () => false
    }).actor;
    const readyPeer = createSpellCaster({
      spells: [SpellType.Surstromming],
      canCast: () => true
    }).actor;
    const handler = createHandler({
      scene,
      primarySelectedActor: primaryOnCooldown,
      currentSelectedActors: [primaryOnCooldown, readyPeer]
    });
    const event = { code: "KeyQ", preventDefault: jest.fn() } as unknown as KeyboardEvent;

    handler.onKeyDown(event);

    expect(spellCursor.startCastingSpell.emit).toHaveBeenCalledWith(SpellType.Surstromming);
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
  });

  it("keeps building mode hotkey priority over spells on workers", () => {
    const spellCursor = createSpellCursor();
    const scene = createFakeScene({ services: [spellCursor] });
    const { actor } = createSpellCaster({ spells: [SpellType.Surstromming] });
    const handler = createHandler({ scene, primarySelectedActor: actor, buildingModeActive: true });
    const event = { code: "KeyQ", preventDefault: jest.fn() } as unknown as KeyboardEvent;

    handler.onKeyDown(event);

    expect(scene.events.emit).toHaveBeenCalledWith(PlayerActionsHandler.BUILDING_MODE_SHORTCUT_PRESSED, 0);
    expect(spellCursor.startCastingSpell.emit).not.toHaveBeenCalled();
  });

  it("deactivates an active SpellCursor on Escape and when starting an order command", () => {
    const spellCursor = createSpellCursor(true);
    const cursorHandler = Object.create(CursorHandler.prototype) as { setCursor: jest.Mock };
    cursorHandler.setCursor = jest.fn();
    const scene = createFakeScene({ services: [spellCursor] });
    const hudScene = createFakeScene({ components: [cursorHandler] });
    const { actor } = createSpellCaster({ spells: [SpellType.Surstromming], hasAttack: true });
    const handler = createHandler({ scene, hudScene, primarySelectedActor: actor });

    handler.onKeyDown({ code: "Escape", preventDefault: jest.fn() } as unknown as KeyboardEvent);
    expect(spellCursor.deactivate).toHaveBeenCalledTimes(1);

    spellCursor.deactivate.mockClear();
    handler.startOrderCommand(OrderType.Attack, [actor]);
    expect(spellCursor.deactivate).toHaveBeenCalledTimes(1);
    expect(cursorHandler.setCursor).toHaveBeenCalled();
  });
});

describe("container unload keyboard shortcut", () => {
  it("dispatches UNLOAD via KeyU for an owned ground container carrying units", () => {
    const commandBus = Object.create(CommandBusService.prototype) as { dispatch: jest.Mock };
    commandBus.dispatch = jest.fn();
    const scene = createFakeScene({ playerNumber: 1, services: [commandBus] });
    const containerActor = createFakeActor([
      [ContainerComponent as unknown as new (...args: never[]) => unknown, { getContainedGameObjects: () => [{}] }],
      [OwnerComponent as unknown as new (...args: never[]) => unknown, { getOwner: () => 1 }],
      [IdComponent as unknown as new (...args: never[]) => unknown, { id: "tower-1" }]
    ]);
    const handler = createHandler({ scene, primarySelectedActor: containerActor });
    const event = { code: "KeyU", preventDefault: jest.fn() } as unknown as KeyboardEvent;

    handler.onKeyDown(event);

    expect(commandBus.dispatch).toHaveBeenCalledWith({
      type: "UNLOAD",
      playerNumber: 1,
      actorIds: ["tower-1"]
    });
    expect(event.preventDefault).toHaveBeenCalledTimes(1);
  });

  it("does not unload a water transport via KeyU when it is not docked on a shore tile", () => {
    const commandBus = Object.create(CommandBusService.prototype) as { dispatch: jest.Mock };
    commandBus.dispatch = jest.fn();
    const navigationService = Object.create(NavigationService.prototype) as {
      getCenterTileCoordUnderObject: jest.Mock;
      isShoreTile: jest.Mock;
    };
    navigationService.getCenterTileCoordUnderObject = jest.fn(() => ({ x: 5, y: 5 }));
    navigationService.isShoreTile = jest.fn(() => false);

    const scene = createFakeScene({ playerNumber: 1, services: [commandBus, navigationService] });
    const transportShip = createFakeActor(
      [
        [ContainerComponent as unknown as new (...args: never[]) => unknown, { getContainedGameObjects: () => [{}] }],
        [
          ActorTranslateComponent as unknown as new (...args: never[]) => unknown,
          { actorTranslateDefinition: { movementTerrainType: MovementTerrainType.Water } }
        ],
        [OwnerComponent as unknown as new (...args: never[]) => unknown, { getOwner: () => 1 }],
        [IdComponent as unknown as new (...args: never[]) => unknown, { id: "ship-1" }]
      ],
      { name: "transport_ship" }
    );
    const handler = createHandler({ scene, primarySelectedActor: transportShip });
    const event = { code: "KeyU", preventDefault: jest.fn() } as unknown as KeyboardEvent;

    handler.onKeyDown(event);

    expect(commandBus.dispatch).not.toHaveBeenCalled();
  });
});

describe("SelectionTabHandler sync", () => {
  it("subscribes to SelectionTabHandler.currentTabIndex$ during bindSceneInput and cleans it up on destroy", () => {
    const currentTabIndex$ = new Subject<number>();
    const tabHandler = Object.create(SelectionTabHandler.prototype) as { currentTabIndex$: Subject<number> };
    Object.defineProperty(tabHandler, "currentTabIndex$", { get: () => currentTabIndex$ });

    const scene = createFakeScene({ components: [tabHandler] });
    const onShutdown = new Subject<void>();
    Object.defineProperties(scene, {
      input: {
        value: {
          keyboard: { addKey: jest.fn(() => ({ destroy: jest.fn() })) },
          on: jest.fn(),
          off: jest.fn()
        },
        configurable: true
      },
      communicator: {
        value: {
          allScenes: new Subject(),
          playerChanged: { onWithFilter: jest.fn(() => new Subject()) }
        },
        configurable: true
      },
      onShutdown: { value: onShutdown, configurable: true }
    });

    const hudScene = createFakeScene();
    Object.defineProperty(hudScene, "input", {
      value: { keyboard: { on: jest.fn(), off: jest.fn() } },
      configurable: true
    });

    const phaserInput = Phaser.Input as unknown as { Events?: { POINTER_UP: string } };
    const originalEvents = phaserInput.Events;
    if (!phaserInput.Events) {
      phaserInput.Events = { POINTER_UP: "pointerup" };
    }
    try {
      const handler = new PlayerActionsHandler(scene, hudScene);
      expect(currentTabIndex$.observed).toBe(true);

      onShutdown.next();
      expect(currentTabIndex$.observed).toBe(false);
      expect(handler).toBeDefined();
    } finally {
      phaserInput.Events = originalEvents;
    }
  });
});
