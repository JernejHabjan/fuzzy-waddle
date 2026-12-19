import type Phaser from "phaser";
import { AttackComponent } from "../attack-component";
import { weaponDefinitions } from "../../weapon-definitions";
import { WeaponType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/weapon-type";
import { ProjectileType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/projectile-type";
import { OrderType } from "../../../../../ai/order-type";
import { ProjectileFiredSceneEvent } from "../../projectile-fired.scene-event";
import { CancelableSimDelay } from "../../../../../world/services/simulation-time";
import { getActorComponent } from "../../../../../data/actor-component";
import {
  getGameObjectBounds,
  getGameObjectLogicalTransform,
  isGameObjectActiveInActiveScene
} from "../../../../../data/game-object-helper";
import { PhaserProjectileFactory } from "../../../../../combat/phaser-projectile-factory";
import { DepthHelper } from "../../../../../world/services/depth.helper";
import { HealthComponent } from "../health-component";

jest.mock("../../../../../world/services/simulation-time", () => ({
  CancelableSimDelay: jest.fn().mockImplementation(() => ({ remove: jest.fn() }))
}));
jest.mock("../../../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../../../data/game-object-helper", () => ({
  getGameObjectBounds: jest.fn(),
  getGameObjectLogicalTransform: jest.fn(),
  isGameObjectActiveInActiveScene: jest.fn()
}));
jest.mock("../../../../../combat/phaser-projectile-factory", () => ({
  PhaserProjectileFactory: { create: jest.fn() }
}));
jest.mock("../../../../../world/services/depth.helper", () => ({
  DepthHelper: { setActorDepth: jest.fn() }
}));

describe("AttackComponent stationary projectile firing (#779)", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it("fires projectiles for stationary actors without ActorTranslateComponent", () => {
    const emit = jest.fn();
    const addExisting = jest.fn();
    const addTween = jest.fn(() => ({ stop: jest.fn() }));
    const scene = {
      events: { emit },
      add: { existing: addExisting },
      tweens: { add: addTween },
      baseGameData: { gameInstance: { gameState: { data: {} } } }
    };
    const attacker = { scene, active: true } as unknown as Phaser.GameObjects.GameObject;
    const enemy = { scene, active: true } as unknown as Phaser.GameObjects.GameObject;
    const playOrderAnimation = jest.fn();
    const setDirection = jest.fn();
    const projectileSprite = {
      setPosition: jest.fn(),
      setOrigin: jest.fn(),
      setRotation: jest.fn(),
      destroy: jest.fn()
    };

    const flowerSpit = weaponDefinitions[WeaponType.FlowerSpit];
    const component = Object.create(AttackComponent.prototype);
    Object.assign(component, {
      initialized: true,
      remainingCooldown: 0,
      gameObject: attacker,
      actorTranslateComponent: undefined,
      animationActorComponent: { playOrderAnimation, setDirection },
      attackDefinition: { attacks: [flowerSpit] },
      projectileImpactTimers: new Set(),
      getAttack: jest.fn(() => flowerSpit),
      playAttackSound: jest.fn()
    });

    (getActorComponent as jest.Mock).mockImplementation((_go, token) => {
      if (token === HealthComponent) return { killed: false };
      return undefined;
    });
    (isGameObjectActiveInActiveScene as jest.Mock).mockReturnValue(true);
    (getGameObjectBounds as jest.Mock).mockReturnValue({ top: 35, bottom: 107, height: 72 });
    (getGameObjectLogicalTransform as jest.Mock).mockImplementation((go) =>
      go === attacker ? { x: 100, y: 100, z: 0 } : { x: 300, y: 100, z: 0 }
    );
    (PhaserProjectileFactory.create as jest.Mock).mockReturnValue(projectileSprite);

    component.useAttack(enemy);

    expect(setDirection).toHaveBeenCalledWith("east", false);
    expect(setDirection.mock.invocationCallOrder[0]).toBeLessThan(playOrderAnimation.mock.invocationCallOrder[0]!);
    expect(playOrderAnimation).toHaveBeenCalledWith(OrderType.Attack, { forceRestart: true });
    expect(CancelableSimDelay).toHaveBeenCalledTimes(1);
    expect(CancelableSimDelay).toHaveBeenCalledWith(scene, flowerSpit.delays.fire, expect.any(Function));

    // Fire callback spawns the projectile and emits ProjectileFiredSceneEvent.
    jest.mocked(CancelableSimDelay).mock.calls[0]![2]!();

    expect(PhaserProjectileFactory.create).toHaveBeenCalledWith(scene, ProjectileType.FlowerSpit);
    expect(projectileSprite.setPosition).toHaveBeenCalledWith(100, 107 - 72 * 0.8);
    expect(addExisting).toHaveBeenCalledWith(projectileSprite);
    expect(DepthHelper.setActorDepth).toHaveBeenCalledWith(attacker);
    expect(emit).toHaveBeenCalledWith(ProjectileFiredSceneEvent, { attacker, target: enemy });
  });

  it("applies projectile orientation.pointingOrientation offset when rotating spawned projectiles", () => {
    const emit = jest.fn();
    const addExisting = jest.fn();
    const addTween = jest.fn(() => ({ stop: jest.fn() }));
    const scene = {
      events: { emit },
      add: { existing: addExisting },
      tweens: { add: addTween },
      baseGameData: { gameInstance: { gameState: { data: {} } } }
    };
    const attacker = { scene, active: true } as unknown as Phaser.GameObjects.GameObject;
    const enemy = { scene, active: true } as unknown as Phaser.GameObjects.GameObject;
    const projectileSprite = {
      setPosition: jest.fn(),
      setOrigin: jest.fn(),
      setRotation: jest.fn(),
      destroy: jest.fn()
    };

    const bolt = {
      ...weaponDefinitions[WeaponType.BallistaBolt],
      projectile: {
        ...weaponDefinitions[WeaponType.BallistaBolt].projectile,
        orientation: { randomizeOrientation: false, pointingOrientation: 90 }
      }
    };
    const component = Object.create(AttackComponent.prototype);
    Object.assign(component, {
      initialized: true,
      remainingCooldown: 0,
      gameObject: attacker,
      actorTranslateComponent: undefined,
      animationActorComponent: { playOrderAnimation: jest.fn(), setDirection: jest.fn() },
      attackDefinition: { attacks: [bolt] },
      projectileImpactTimers: new Set(),
      getAttack: jest.fn(() => bolt),
      playAttackSound: jest.fn()
    });

    (getActorComponent as jest.Mock).mockImplementation((_go, token) =>
      token === HealthComponent ? { killed: false } : undefined
    );
    (isGameObjectActiveInActiveScene as jest.Mock).mockReturnValue(true);
    (getGameObjectLogicalTransform as jest.Mock).mockImplementation((go) =>
      go === attacker ? { x: 100, y: 100, z: 0 } : { x: 300, y: 100, z: 0 }
    );
    (PhaserProjectileFactory.create as jest.Mock).mockReturnValue(projectileSprite);

    component.useAttack(enemy);
    jest.mocked(CancelableSimDelay).mock.calls[0]![2]!();

    expect(projectileSprite.setRotation).toHaveBeenCalledWith(expect.closeTo(Math.PI / 2, 5));
  });
});
