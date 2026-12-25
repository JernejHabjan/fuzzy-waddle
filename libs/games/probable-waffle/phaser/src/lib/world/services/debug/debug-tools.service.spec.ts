import { Subject } from "rxjs";
import GameProbableWaffleScene from "../../scenes/GameProbableWaffleScene";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import {
  type AllScenesEventData,
  DamageType,
  ObjectNames,
  ProbableWafflePlayerType,
  ResourceType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { DebugToolsService } from "./debug-tools.service";
import { DebuggingService } from "../DebuggingService";
import { FogOfWarComponent, FogOfWarMode } from "../../tilemap/fog-of-war.component";
import { NavigationDebugService } from "../navigation-debug.service";
import { WeatherService } from "../weather/weather.service";
import { ActorIndexSystem } from "../ActorIndexSystem";
import { TechTreeService } from "../../../data/tech-tree/tech-tree.service";
import { SceneActorCreator } from "../scene-actor-creator";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { SpellComponent } from "../../../entity/components/combat/components/spell-component";
import { StatusEffectComponent } from "../../../entity/components/status-effect/status-effect-component";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { RepresentableComponent } from "../../../entity/components/representable-component";
import { SelectableComponent } from "../../../entity/components/selectable-component";

function createTestActor(
  options: {
    id?: string;
    owner?: number;
    selected?: boolean;
    maxHealth?: number;
    x?: number;
    y?: number;
  } = {}
) {
  const id = options.id ?? `actor-${Math.random().toString(36).slice(2)}`;
  const idComp = Object.assign(Object.create(IdComponent.prototype), { id }) as IdComponent;
  const health = Object.create(HealthComponent.prototype) as HealthComponent;
  Object.defineProperty(health, "killed", { value: false, configurable: true });
  Object.assign(health, {
    healthDefinition: { maxHealth: options.maxHealth ?? 100 },
    takeDamage: jest.fn(),
    heal: jest.fn()
  });

  const spell = Object.create(SpellComponent.prototype) as SpellComponent;
  Object.assign(spell, {
    clearCooldowns: jest.fn()
  });

  const statusEffects = Object.create(StatusEffectComponent.prototype) as StatusEffectComponent;
  Object.assign(statusEffects, {
    getActiveEffects: jest.fn(() => [{ type: "slowed" }]),
    removeEffect: jest.fn()
  });

  const ownerComp = Object.create(OwnerComponent.prototype) as OwnerComponent;
  let currentOwner = options.owner;
  Object.assign(ownerComp, {
    getOwner: jest.fn(() => currentOwner),
    setOwner: jest.fn((next: number) => {
      currentOwner = next;
    })
  });

  const representable = Object.create(RepresentableComponent.prototype) as RepresentableComponent;
  let transform = { x: options.x ?? 0, y: options.y ?? 0, z: 0 };
  Object.defineProperty(representable, "logicalWorldTransform", {
    get: () => transform,
    set: (next) => {
      transform = next;
    }
  });
  Object.assign(representable, {
    drawDebugBounds: jest.fn(),
    clearDebugBounds: jest.fn()
  });

  const selectable = Object.create(SelectableComponent.prototype) as SelectableComponent;
  Object.assign(selectable, {
    selected: Boolean(options.selected)
  });

  const components = new Map<unknown, unknown>([
    [IdComponent, idComp],
    [HealthComponent, health],
    [SpellComponent, spell],
    [StatusEffectComponent, statusEffects],
    [OwnerComponent, ownerComp],
    [RepresentableComponent, representable],
    [SelectableComponent, selectable]
  ]);
  const actor = {
    active: true,
    name: ObjectNames.GeneralWarrior,
    destroy: jest.fn(),
    getData: () => ({ components })
  };

  return { id, actor, health, spell, statusEffects, ownerComp, representable, selectable };
}

function createFixture(
  overrides: {
    isSpectator?: boolean;
    isReplay?: boolean;
    hasMultiplayerRelay?: boolean;
    actors?: ReturnType<typeof createTestActor>[];
  } = {}
) {
  const allScenes = new Subject<AllScenesEventData>();
  const emitted: AllScenesEventData[] = [];
  allScenes.subscribe((event) => emitted.push(event));

  const onShutdown = new Subject<void>();
  const debuggingService = new DebuggingService();

  let fogMode = FogOfWarMode.PRE_EXPLORED;
  const fog = Object.create(FogOfWarComponent.prototype) as FogOfWarComponent;
  Object.assign(fog, {
    getMode: jest.fn(() => fogMode),
    setMode: jest.fn((mode: FogOfWarMode) => {
      fogMode = mode;
    })
  });

  let navEnabled = false;
  const navigationDebug = Object.create(NavigationDebugService.prototype) as NavigationDebugService;
  Object.assign(navigationDebug, {
    isEnabled: jest.fn(() => navEnabled),
    setEnabled: jest.fn((enabled: boolean) => {
      navEnabled = enabled;
    })
  });

  let weatherPreview: "scheduled" | "peak" | "zones" | "peak-and-zones" = "scheduled";
  const weather = Object.create(WeatherService.prototype) as WeatherService;
  Object.assign(weather, {
    getDebugPreview: jest.fn(() => weatherPreview),
    setDebugPreview: jest.fn((next: typeof weatherPreview) => {
      weatherPreview = next;
    })
  });

  const actors = overrides.actors ?? [];
  const actorIndex = Object.create(ActorIndexSystem.prototype) as ActorIndexSystem;
  Object.assign(actorIndex, {
    getAllIdActors: jest.fn(() => actors.map((entry) => entry.actor)),
    getActorById: jest.fn((id: string) => actors.find((entry) => entry.id === id)?.actor)
  });

  const techTree = Object.create(TechTreeService.prototype) as TechTreeService;
  Object.assign(techTree, {
    registerActorUnlock: jest.fn(),
    registerResearchComplete: jest.fn()
  });

  const creator = Object.create(SceneActorCreator.prototype) as SceneActorCreator;
  Object.assign(creator, {
    createFinishedActor: jest.fn()
  });

  const player1 = {
    playerNumber: 1,
    addResources: jest.fn(),
    getSelection: jest.fn(() => actors.filter((entry) => entry.selectable.selected).map((entry) => entry.id)),
    playerController: {
      data: {
        leftOrKilled: false,
        playerDefinition: {
          playerType: ProbableWafflePlayerType.Human,
          player: { playerNumber: 1, playerName: "Hero", joined: true }
        }
      }
    }
  };
  const player2 = {
    playerNumber: 2,
    addResources: jest.fn(),
    playerController: {
      data: {
        leftOrKilled: false,
        playerDefinition: {
          playerType: ProbableWafflePlayerType.AI,
          player: { playerNumber: 2, playerName: "Bot", joined: true }
        }
      }
    }
  };

  const communicator = {
    allScenes: {
      pipe: allScenes.pipe.bind(allScenes),
      subscribe: allScenes.subscribe.bind(allScenes),
      emit: (event: AllScenesEventData) => allScenes.next(event)
    },
    ...(overrides.hasMultiplayerRelay ? { gameCommandChanged: {} } : {})
  };

  const scene = Object.create(GameProbableWaffleScene.prototype);
  Object.defineProperties(scene, {
    isSpectator: { value: Boolean(overrides.isSpectator), configurable: true },
    player: { value: player1, configurable: true },
    communicator: { value: communicator, configurable: true },
    onShutdown: { value: onShutdown, configurable: true }
  });
  Object.assign(scene, {
    getSceneGameData: () => scene.sceneGameData,
    baseGameData: {
      communicator,
      user: { playerNumber: 1 },
      inputRevoked: false,
      gameInstance: {
        players: [player1, player2],
        getPlayerByNumber: (playerNumber: number) => [player1, player2].find((p) => p.playerNumber === playerNumber),
        gameInstanceMetadata: {
          isReplay: () => Boolean(overrides.isReplay),
          data: { rndSeed: 123 }
        }
      }
    },
    children: {
      getChildren: () => actors.map((entry) => entry.actor)
    },
    sceneGameData: {
      services: [debuggingService, navigationDebug, weather, actorIndex, techTree, creator],
      components: [fog],
      systems: []
    },
    events: {
      on: jest.fn(),
      off: jest.fn()
    },
    input: {
      on: jest.fn(),
      off: jest.fn(),
      keyboard: { on: jest.fn(), off: jest.fn() }
    },
    game: {
      canvas: { style: { cursor: "" } }
    }
  });

  const service = new DebugToolsService(scene as never);

  return {
    service,
    scene,
    emitted,
    onShutdown,
    debuggingService,
    fog,
    navigationDebug,
    weather,
    techTree,
    creator,
    player1,
    player2
  };
}

describe("DebugToolsService", () => {
  afterEach(() => {
    RepresentableComponent.drawDebug = false;
  });

  it("blocks mutating cheats in multiplayer while still allowing read-only overlays", () => {
    const f = createFixture({ hasMultiplayerRelay: true });
    const snapshot = f.service.getStateSnapshot();

    expect(snapshot.cheatsAllowed).toBe(false);
    expect(snapshot.cheatsDisabledReason).toContain("Multiplayer");

    f.service.executeCommand({ type: "give-resources", amount: 500 });
    expect(f.player1.addResources).not.toHaveBeenCalled();

    f.service.executeCommand({ type: "toggle-navigation-debug", enabled: true });
    expect(f.navigationDebug.setEnabled).toHaveBeenCalledWith(true);

    f.service.destroy();
  });

  it("applies economy, vision, production, cooldown, and tech cheats to the targeted player", () => {
    const actor = createTestActor({ owner: 1, selected: true });
    const f = createFixture({ actors: [actor] });

    f.service.executeCommand({ type: "set-target-player", playerNumber: 2 });
    f.service.executeCommand({ type: "give-resources", amount: 750 });
    expect(f.player2.addResources).toHaveBeenCalledWith({
      [ResourceType.Wood]: 750,
      [ResourceType.Stone]: 750,
      [ResourceType.Minerals]: 750,
      [ResourceType.Food]: 750
    });

    f.service.executeCommand({ type: "toggle-map-vision", enabled: true });
    expect(f.fog.setMode).toHaveBeenCalledWith(FogOfWarMode.ALL_VISIBLE);
    f.service.executeCommand({ type: "toggle-map-vision", enabled: false });
    expect(f.fog.setMode).toHaveBeenLastCalledWith(FogOfWarMode.PRE_EXPLORED);

    f.service.executeCommand({ type: "toggle-fast-production", enabled: true });
    expect(f.debuggingService.fastProductionMultiplier).toBeGreaterThan(1);

    f.service.executeCommand({ type: "toggle-no-cooldowns", enabled: true });
    expect(f.debuggingService.noCooldowns).toBe(true);
    expect(actor.spell.clearCooldowns).toHaveBeenCalled();

    f.service.executeCommand({ type: "unlock-tech" });
    expect(f.techTree.registerActorUnlock).toHaveBeenCalled();
    expect(f.techTree.registerResearchComplete).toHaveBeenCalled();

    f.service.destroy();
    expect(f.debuggingService.fastProductionMultiplier).toBe(1);
    expect(f.debuggingService.noCooldowns).toBe(false);
  });

  it("handles selected unit actions and actor bounds overlay with cleanup", () => {
    const selected = createTestActor({ owner: 1, selected: true });
    const unselectedOwned = createTestActor({ owner: 2, selected: false });
    const neutral = createTestActor({ owner: undefined, selected: false });
    const f = createFixture({ actors: [selected, unselectedOwned, neutral] });

    f.service.executeCommand({ type: "damage-selected", amount: 15 });
    expect(selected.health.takeDamage).toHaveBeenCalledWith(15, DamageType.Physical);

    f.service.executeCommand({ type: "restore-selected" });
    expect(selected.health.heal).toHaveBeenCalledWith(100);
    expect(selected.statusEffects.removeEffect).toHaveBeenCalledWith("slowed");

    f.service.executeCommand({ type: "set-target-player", playerNumber: 2 });
    f.service.executeCommand({ type: "assign-selected-owner" });
    expect(selected.ownerComp.setOwner).toHaveBeenCalledWith(2);

    f.service.executeCommand({ type: "toggle-actor-bounds", enabled: true });
    expect(RepresentableComponent.drawDebug).toBe(true);
    expect(selected.representable.drawDebugBounds).toHaveBeenCalled();

    f.service.executeCommand({ type: "toggle-actor-bounds", enabled: false });
    expect(RepresentableComponent.drawDebug).toBe(false);
    expect(selected.representable.clearDebugBounds).toHaveBeenCalled();

    f.service.executeCommand({ type: "remove-not-selected" });
    expect(unselectedOwned.actor.destroy).toHaveBeenCalled();
    expect(neutral.actor.destroy).not.toHaveBeenCalled();
    expect(selected.actor.destroy).not.toHaveBeenCalled();

    f.service.destroy();
  });

  it("handles spectator / Watch AI match mode without throwing when scene.player is undefined (#1036)", () => {
    const f = createFixture();
    Object.defineProperty(f.scene, "player", {
      get: () => {
        throw new Error("Player is not defined");
      },
      configurable: true
    });
    Object.defineProperty(f.scene, "playerOrNull", {
      get: () => undefined,
      configurable: true
    });

    const snapshot = f.service.getStateSnapshot();
    expect(snapshot.targetPlayerNumber).toBe(1);

    f.service.executeCommand({ type: "give-resources", amount: 250 });
    expect(f.player1.addResources).toHaveBeenCalledWith({
      [ResourceType.Wood]: 250,
      [ResourceType.Stone]: 250,
      [ResourceType.Minerals]: 250,
      [ResourceType.Food]: 250
    });

    f.service.destroy();
  });
});
