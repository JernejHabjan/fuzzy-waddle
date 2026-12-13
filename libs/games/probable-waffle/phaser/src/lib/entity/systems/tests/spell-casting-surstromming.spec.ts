import Phaser from "phaser";
import { Subject } from "rxjs";
import {
  type CastSpellCommand,
  DamageType,
  ProbableWaffleGameCommandTypes,
  StatusEffectType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { AnimationType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/animation/animation-type";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { SpellCastingSystem } from "../spell-casting.system";
import { SpellComponent } from "../../components/combat/components/spell-component";
import { HealthComponent } from "../../components/combat/components/health-component";
import { StatusEffectComponent } from "../../components/status-effect/status-effect-component";
import { OwnerComponent } from "../../components/owner-component";
import { ActorTranslateComponent } from "../../components/movement/actor-translate-component";
import { AnimationActorComponent } from "../../components/animation/animation-actor-component";
import { OrderType } from "../../../ai/order-type";
import { EffectsAnims } from "../../../animations/effects";
import { PhaserProjectileFactory } from "../../../combat/phaser-projectile-factory";
import { NavigationService } from "../../../world/services/navigation.service";
import { CommandBusService } from "../../../world/services/multiplayer/command-bus.service";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { getActorComponent } from "../../../data/actor-component";
import { getSceneComponent, getSceneService } from "../../../world/services/scene-component-helpers";
import { getGameObjectBounds } from "../../../data/game-object-helper";
import { getPlayerRelation } from "../../../data/player-relation";
import { FogOfWarComponent } from "../../../world/tilemap/fog-of-war.component";

jest.mock("../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../world/services/scene-component-helpers", () => ({
  getSceneComponent: jest.fn(),
  getSceneService: jest.fn()
}));
jest.mock("../../../data/game-object-helper", () => ({
  onObjectReady: jest.fn((_obj: unknown, cb: () => void, ctx: unknown) => cb.call(ctx)),
  getGameObjectBounds: jest.fn(),
  getGameObjectCurrentTile: jest.fn(() => ({ x: 0, y: 0 })),
  getGameObjectLogicalTransform: jest.fn(() => ({ x: 0, y: 0 })),
  isWaterUnit: jest.fn(() => false)
}));
jest.mock("../../../data/player-relation", () => ({ getPlayerRelation: jest.fn() }));
jest.mock("../../../library/distance-helper", () => ({
  DistanceHelper: { getTileDistanceBetweenGameObjectAndTile: jest.fn(() => 2) }
}));
jest.mock("../../../world/services/depth.helper", () => ({
  DepthHelper: { setActorDepth: jest.fn() }
}));
jest.mock("../../../combat/phaser-projectile-factory", () => ({
  PhaserProjectileFactory: { create: jest.fn() }
}));
jest.mock("../../../animations/effects", () => ({
  EffectsAnims: {
    ANIM_IMPACT_10: "impact_10",
    createAndPlayEffectAnimation: jest.fn(() => ({ setDepth: jest.fn(), setTint: jest.fn() }))
  }
}));

function makeCommand(actorId: string, tileX: number, tileY: number): CastSpellCommand {
  return {
    type: ProbableWaffleGameCommandTypes.CastSpell,
    playerNumber: 1,
    tick: 10,
    actorIds: [actorId],
    spellType: SpellType.Surstromming,
    tileVec3: { x: tileX, y: tileY, z: 0 },
    execution: {
      schemaVersion: 1,
      commandId: "cmd-surstromming-1",
      commitmentKey: "commit-1",
      effectId: "eff-surstromming-1",
      source: "human",
      authorityEpoch: 1,
      sequence: 1
    }
  };
}

describe("SpellCastingSystem Surströmming execution", () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  function setupTestHarness(hasCastAnimation: boolean) {
    const command$ = new Subject<CastSpellCommand>();
    const tick$ = new Subject<number>();
    const reportOutcome = jest.fn();
    const reportPersistedOutcome = jest.fn();
    const createdTweens: Array<{ stop: jest.Mock; config: Record<string, unknown> }> = [];
    const projectileSprite = {
      setOrigin: jest.fn(),
      setPosition: jest.fn(),
      setRotation: jest.fn(),
      destroy: jest.fn()
    };
    (PhaserProjectileFactory.create as jest.Mock).mockReturnValue(projectileSprite);

    const pendingImpacts: Array<Record<string, unknown>> = [];
    const spellComponent = {
      availableSpells: [SpellType.Surstromming],
      isSpellResearched: jest.fn(() => true),
      canCastSpell: jest.fn(() => true),
      startCooldown: jest.fn(),
      enqueueImpact: jest.fn((impact: Record<string, unknown>) => pendingImpacts.push(impact)),
      takeDueImpacts: jest.fn((tick: number) => {
        const due = pendingImpacts.filter((item) => (item["dueTick"] as number) <= tick);
        for (const item of due) {
          const index = pendingImpacts.indexOf(item);
          if (index >= 0) pendingImpacts.splice(index, 1);
        }
        return due;
      })
    };
    const animationActorComponent = {
      hasAnimation: jest.fn((type: string) => hasCastAnimation && type === AnimationType.Cast),
      playCustomAnimation: jest.fn(),
      playOrderAnimation: jest.fn()
    };
    const actorTranslateComponent = { turnTowardsPosition: jest.fn() };
    const casterOwner = { getOwner: () => 1 };
    const casterId = { id: "caster-1" };

    const enemyHealth = { alive: true, takeDamage: jest.fn(), heal: jest.fn() };
    const enemyStatus = { applyEffect: jest.fn() };
    const enemyOwner = { getOwner: () => 2 };

    const allyHealth = { alive: true, takeDamage: jest.fn(), heal: jest.fn() };
    const allyStatus = { applyEffect: jest.fn() };
    const allyOwner = { getOwner: () => 1 };

    const caster = new Phaser.Events.EventEmitter() as unknown as Phaser.GameObjects.GameObject;
    const enemy = { name: "enemy" } as Phaser.GameObjects.GameObject;
    const ally = { name: "ally" } as Phaser.GameObjects.GameObject;

    const scene = {
      sys: { isActive: () => true },
      children: { list: [caster, enemy, ally] },
      add: { existing: jest.fn() },
      anims: { exists: jest.fn((key: string) => key === EffectsAnims.ANIM_IMPACT_10) },
      tweens: {
        add: jest.fn((config: Record<string, unknown>) => {
          const tween = { stop: jest.fn(), config };
          createdTweens.push(tween);
          return tween;
        })
      }
    };
    (caster as unknown as { scene: unknown }).scene = scene;

    const navigationService = {
      getTileWorldCenter: jest.fn(({ x, y }: { x: number; y: number }) => ({ x: x * 64, y: y * 64 }))
    };
    const tickService = { currentTick: 10, tick$ };
    const commandBus = { command$, reportOutcome, reportPersistedOutcome };

    (getSceneService as jest.Mock).mockImplementation((_scene: unknown, token: unknown) => {
      if (token === NavigationService) return navigationService;
      if (token === CommandBusService) return commandBus;
      if (token === SimulationTickService) return tickService;
      return undefined;
    });
    (getSceneComponent as jest.Mock).mockImplementation((_scene: unknown, token: unknown) => {
      if (token === FogOfWarComponent) {
        return { getTileVisibility: jest.fn(() => "visible") };
      }
      return undefined;
    });

    (getActorComponent as jest.Mock).mockImplementation((actor: unknown, token: unknown) => {
      if (actor === caster) {
        if (token === SpellComponent) return spellComponent;
        if (token === AnimationActorComponent) return animationActorComponent;
        if (token === ActorTranslateComponent) return actorTranslateComponent;
        if (token === OwnerComponent) return casterOwner;
        if (token === IdComponent) return casterId;
      }
      if (actor === enemy) {
        if (token === HealthComponent) return enemyHealth;
        if (token === StatusEffectComponent) return enemyStatus;
        if (token === OwnerComponent) return enemyOwner;
      }
      if (actor === ally) {
        if (token === HealthComponent) return allyHealth;
        if (token === StatusEffectComponent) return allyStatus;
        if (token === OwnerComponent) return allyOwner;
      }
      return undefined;
    });

    (getGameObjectBounds as jest.Mock).mockImplementation((actor: unknown) => {
      if (actor === caster) return { centerX: 0, centerY: 0 };
      if (actor === enemy) return { centerX: 128, centerY: 128 };
      if (actor === ally) return { centerX: 128, centerY: 128 };
      return undefined;
    });

    (getPlayerRelation as jest.Mock).mockImplementation((_scene: unknown, p1: number, p2: number) =>
      p1 === p2 ? "self" : "enemy"
    );

    const system = new SpellCastingSystem(caster);

    return {
      caster,
      system,
      command$,
      tick$,
      tickService,
      spellComponent,
      animationActorComponent,
      projectileSprite,
      createdTweens,
      enemyHealth,
      enemyStatus,
      allyHealth,
      allyStatus,
      reportPersistedOutcome
    };
  }

  it("falls back to attack animation for non-caster units and applies instant poison, poison DoT, and stun on impact", () => {
    const h = setupTestHarness(false);

    h.command$.next(makeCommand("caster-1", 2, 2));

    expect(h.animationActorComponent.playCustomAnimation).not.toHaveBeenCalled();
    expect(h.animationActorComponent.playOrderAnimation).toHaveBeenCalledWith(OrderType.Attack, {
      forceRestart: true,
      repeat: 0,
      returnToIdle: true
    });
    expect(h.spellComponent.startCooldown).toHaveBeenCalledWith(SpellType.Surstromming);
    expect(h.createdTweens).toHaveLength(2); // flight + spin

    // Advance simulation tick to trigger scheduled projectile impact
    h.tickService.currentTick = 100;
    h.tick$.next(100);

    expect(EffectsAnims.createAndPlayEffectAnimation).toHaveBeenCalledWith(
      expect.anything(),
      EffectsAnims.ANIM_IMPACT_10,
      128,
      128
    );
    expect(jest.mocked(EffectsAnims.createAndPlayEffectAnimation).mock.results[0]?.value.setDepth).toHaveBeenCalledWith(
      129
    );
    expect(h.enemyHealth.takeDamage).toHaveBeenCalledWith(6, DamageType.Poison, h.caster);
    expect(h.enemyStatus.applyEffect).toHaveBeenCalledWith(
      expect.objectContaining({
        type: StatusEffectType.Poisoned,
        damageType: DamageType.Poison,
        damagePerTick: 2,
        duration: 4000
      })
    );
    expect(h.enemyStatus.applyEffect).toHaveBeenCalledWith(
      expect.objectContaining({
        type: StatusEffectType.Stunned,
        duration: 3000
      })
    );
    expect(h.allyHealth.takeDamage).not.toHaveBeenCalled();
    expect(h.allyStatus.applyEffect).not.toHaveBeenCalled();
    expect(h.reportPersistedOutcome).toHaveBeenCalledWith(expect.objectContaining({ kind: "completed" }));
  });

  it("uses Cast animation when the caster defines it and disposes projectile tweens on destroy", () => {
    const h = setupTestHarness(true);

    h.command$.next(makeCommand("caster-1", 2, 2));

    expect(h.animationActorComponent.playCustomAnimation).toHaveBeenCalledWith(AnimationType.Cast, {
      forceRestart: true,
      repeat: 0,
      returnToIdle: true
    });
    expect(h.animationActorComponent.playOrderAnimation).not.toHaveBeenCalled();

    h.caster.emit(Phaser.GameObjects.Events.DESTROY);

    expect(h.createdTweens[0]!.stop).toHaveBeenCalledTimes(1);
    expect(h.createdTweens[1]!.stop).toHaveBeenCalledTimes(1);
    expect(h.projectileSprite.destroy).toHaveBeenCalledTimes(1);
  });
});
