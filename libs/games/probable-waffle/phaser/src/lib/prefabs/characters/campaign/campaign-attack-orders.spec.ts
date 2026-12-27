import Phaser from "phaser";
import { config, Subject } from "rxjs";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { WeaponType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/weapon-type";
import { getActorComponent } from "../../../data/actor-component";
import { getCurrentPlayerNumber, getPlayer } from "../../../data/scene-data";
import {
  getGameObjectCurrentTile,
  getGameObjectLogicalTransform,
  isGameObjectActiveInActiveScene
} from "../../../data/game-object-helper";
import { getSceneComponent, getSceneService } from "../../../world/services/scene-component-helpers";
import { CommandBusService } from "../../../world/services/multiplayer/command-bus.service";
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { DebuggingService } from "../../../world/services/DebuggingService";
import { ActionSystem } from "../../../entity/systems/action.system";
import { AttackComponent } from "../../../entity/components/combat/components/attack-component";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { VisionComponent } from "../../../entity/components/vision-component";
import { DistanceHelper } from "../../../library/distance-helper";
import { getHighGroundRangeBonus } from "../../../entity/components/combat/high-ground.helper";
import { PhaserProjectileFactory } from "../../../combat/phaser-projectile-factory";
import { DepthHelper } from "../../../world/services/depth.helper";
import { EffectsAnims } from "../../../animations/effects";
import { PawnAiController } from "../../ai-agents/controller/pawn-ai-controller";
import { AiType } from "../../ai-agents/controller/ai-type";
import { GameObjectSelectionHandler } from "../../../player/human-controller/game-object-selection.handler";
import { mauraiDefinition } from "./maurai/maurai.definition";
import { garunnDefinition } from "./garunn/garunn.definition";
import { sivraDefinition } from "./sivra/sivra.definition";
import { skardinDefinition } from "./skardin/skardin.definition";

jest.mock("../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../data/scene-data", () => ({
  getCurrentPlayerNumber: jest.fn(),
  getPlayer: jest.fn(),
  getCommunicator: jest.fn()
}));
jest.mock("../../../data/game-object-helper", () => ({
  getGameObjectCurrentTile: jest.fn(),
  isGameObjectActiveInActiveScene: jest.fn(),
  onObjectReady: jest.fn(),
  onSceneInitialized: jest.fn(),
  getGameObjectVisibility: jest.fn(),
  getGameObjectLogicalTransform: jest.fn(),
  getGameObjectDepth: jest.fn(),
  isSceneActive: jest.fn()
}));
jest.mock("../../../world/services/scene-component-helpers", () => ({
  getSceneComponent: jest.fn(),
  getSceneService: jest.fn()
}));
jest.mock("../../../entity/components/combat/high-ground.helper", () => ({ getHighGroundRangeBonus: jest.fn() }));

describe("campaign character right-click attacks", () => {
  const cases = [
    [ObjectNames.Maurai, mauraiDefinition, 1, WeaponType.SkaduweeRangedShortRange],
    [ObjectNames.Garunn, garunnDefinition, 4, WeaponType.SkaduweeRangedBow],
    [ObjectNames.Sivra, sivraDefinition, 4, WeaponType.FireSpell],
    [ObjectNames.Skardin, skardinDefinition, 4, WeaponType.FireSpell],
    [ObjectNames.Skardin, skardinDefinition, 1, WeaponType.SkaduweeMagicianStaff]
  ] as const;

  afterEach(() => {
    jest.useRealTimers();
    jest.restoreAllMocks();
  });

  it.each(cases)("applies %s's right-click attack to an enemy", async (_name, definition, distance, weapon) => {
    jest.useFakeTimers();
    expect(definition.components.aiControlled.type).toBe(AiType.Character);
    const scene = new Phaser.Scene();
    const events = new Phaser.Events.EventEmitter();
    const selections = new Subject<any>();
    const commands = new Subject<any>();
    const outcomes: any[] = [];
    const player = {
      playerNumber: 1,
      playerController: { data: { playerDefinition: { team: 1 } } },
      getSelection: () => ["attacker"]
    };
    const enemyPlayer = { playerNumber: 2, playerController: { data: { playerDefinition: { team: 2 } } } };
    Object.assign(scene, {
      events,
      time: { timeScale: 1, delayedCall: (delay: number, callback: () => void) => setTimeout(callback, delay) },
      sys: { isActive: () => true, queueDepthSort: () => undefined },
      scene: { scene, isActive: () => true },
      input: { keyboard: { on: jest.fn(), off: jest.fn() } },
      communicator: { allScenes: selections },
      onShutdown: new Subject(),
      baseGameData: { gameInstance: { players: [player, enemyPlayer] } },
      add: { existing: jest.fn() },
      tweens: { add: () => ({ stop: jest.fn() }) }
    });
    const attacker = new Phaser.GameObjects.GameObject(scene, "attacker");
    const target = new Phaser.GameObjects.GameObject(scene, "target");
    Object.assign(scene, { children: { list: [attacker, target] } });
    const bus = {
      command$: commands,
      dispatch: jest.fn((command) => commands.next(command)),
      reportOutcome: jest.fn((_command, status, reason) => outcomes.push({ status, reason }))
    };
    const index = { getActorById: (id: string) => (id === "target" ? target : attacker) };
    const debugging = { debugChanged: new Subject() };
    jest.mocked(getSceneService).mockImplementation((_scene, token) => {
      if (token === CommandBusService) return bus as never;
      if (token === ActorIndexSystem) return index as never;
      if (token === DebuggingService) return debugging as never;
      return undefined;
    });
    jest.mocked(getSceneComponent).mockReturnValue(undefined);
    jest.mocked(getCurrentPlayerNumber).mockReturnValue(1);
    jest.mocked(getPlayer).mockReturnValue(player as never);
    jest.mocked(isGameObjectActiveInActiveScene).mockReturnValue(true);
    jest
      .mocked(getGameObjectCurrentTile)
      .mockImplementation((actor) => ({ x: actor === attacker ? 0 : distance, y: 0 }));
    jest.mocked(getGameObjectLogicalTransform).mockImplementation((actor) => ({
      x: actor === attacker ? 0 : distance * 64,
      y: 0,
      z: 0
    }));
    jest.mocked(getHighGroundRangeBonus).mockReturnValue(0);
    jest.spyOn(DistanceHelper, "getFlyingHeightInTiles").mockReturnValue(0);
    jest.spyOn(DistanceHelper, "getTileDistanceBetweenGameObjects").mockReturnValue(distance);

    const attack = Object.create(AttackComponent.prototype) as AttackComponent;
    Object.assign(attack, {
      gameObject: attacker,
      attackDefinition: definition.components.attack,
      remainingCooldown: 0,
      projectileImpactTimers: new Set()
    });
    const useAttack = jest.spyOn(attack, "useAttack");
    const projectileSprite = {
      setPosition: jest.fn(),
      setOrigin: jest.fn(),
      setRotation: jest.fn(),
      destroy: jest.fn()
    };
    jest.spyOn(PhaserProjectileFactory, "create").mockReturnValue(projectileSprite as never);
    jest.spyOn(DepthHelper, "setActorDepth").mockImplementation(() => undefined);
    jest
      .spyOn(EffectsAnims, "createAndPlayEffectAnimation")
      .mockReturnValue({ setDepth: jest.fn(), setTint: jest.fn() } as never);
    const owner = { getOwner: () => 1 };
    const enemyOwner = { getOwner: () => 2 };
    const health = { alive: true, killed: false, takeDamage: jest.fn() };
    const vision = { getVisibleEnemies: () => [target] };
    let controller: PawnAiController | undefined;
    jest.mocked(getActorComponent).mockImplementation((actor, token) => {
      if (token === IdComponent) return { id: actor === attacker ? "attacker" : "target" } as never;
      if (token === OwnerComponent) return (actor === attacker ? owner : enemyOwner) as never;
      if (token === HealthComponent) return health as never;
      if (actor === attacker && token === AttackComponent) return attack as never;
      if (actor === attacker && token === VisionComponent) return vision as never;
      if (actor === attacker && token === PawnAiController) return controller as never;
      return undefined;
    });

    controller = new PawnAiController(attacker, definition.components.aiControlled);
    new ActionSystem(attacker);
    expect(commands.observers.length).toBe(1);
    new GameObjectSelectionHandler(scene as never);
    expect(selections.observers.length).toBe(2);
    config.useDeprecatedSynchronousErrorHandling = true;
    try {
      selections.next({ name: "selection.singleSelect", data: { button: "right", objectIds: ["target"] } });
    } finally {
      config.useDeprecatedSynchronousErrorHandling = false;
    }
    expect(getCurrentPlayerNumber).toHaveBeenCalled();
    expect(getPlayer).toHaveBeenCalled();
    expect(bus.dispatch).toHaveBeenCalledWith(
      expect.objectContaining({ type: "ACTOR_ACTION", actorIds: ["attacker"], targetObjectIds: ["target"] })
    );
    expect(isGameObjectActiveInActiveScene).toHaveBeenCalled();
    expect(outcomes).toContainEqual({ status: "applied", reason: "applied" });
    for (let tick = 0; tick < 10; tick++) events.emit(Phaser.Scenes.Events.UPDATE, 0, 100);
    expect(useAttack).toHaveBeenCalledWith(target);
    expect(attack.currentAttack?.weaponType).toBe(weapon);
    expect(attack.remainingCooldown).toBeGreaterThan(0);
    await jest.advanceTimersByTimeAsync(2000);
    expect(health.takeDamage).toHaveBeenCalledWith(
      attack.currentAttack?.damage,
      attack.currentAttack?.damageType,
      attacker
    );
  });
});
