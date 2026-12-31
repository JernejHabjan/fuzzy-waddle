import Phaser from "phaser";
import { Subject } from "rxjs";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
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
import { TrapComponent } from "../../components/building/trap-component";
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
import { ActorIndexSystem } from "../../../world/services/ActorIndexSystem";
import { TilemapComponent } from "../../../world/tilemap/tilemap.component";
import { MovementOccupancyService } from "../../../world/services/movement-occupancy.service";
import { getActorSystem } from "../../../data/actor-system";
import { PawnAiController } from "../../../prefabs/ai-agents/controller/pawn-ai-controller";
import { MovementSystem } from "../movement.system";
import { AoeZoneManager } from "../aoe-zone-manager";
import { BansheeAnimationTypes } from "../../../prefabs/characters/mobs/banshee/anims-banshee";
import { bansheeDefinition } from "../../../prefabs/characters/mobs/banshee/banshee.definition";
import { forestWendigoDefinition } from "../../../prefabs/characters/mobs/forest_wendigo/forest_wendigo.definition";
import { spellDefinitions } from "../../components/combat/spell-definitions";
import { getActorComponent } from "../../../data/actor-component";
import { getSceneComponent, getSceneService } from "../../../world/services/scene-component-helpers";
import { getGameObjectBounds, getGameObjectLogicalTransform } from "../../../data/game-object-helper";
import { getPlayerRelation } from "../../../data/player-relation";
import { FogOfWarComponent } from "../../../world/tilemap/fog-of-war.component";

jest.mock("../../../data/actor-system", () => ({ getActorSystem: jest.fn() }));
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
jest.mock("../../../data/player-relation", () => ({
  getPlayerRelation: jest.fn(),
  arePlayersAllied: jest.fn((_scene, first, second) => first === second)
}));
jest.mock("../../../data/scene-data", () => ({
  getCurrentPlayerNumber: jest.fn(() => 1)
}));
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

function makeCommand(
  actorId: string,
  tileX: number,
  tileY: number,
  spellType = SpellType.Surstromming
): CastSpellCommand {
  return {
    type: ProbableWaffleGameCommandTypes.CastSpell,
    playerNumber: 1,
    tick: 10,
    actorIds: [actorId],
    spellType,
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

  function setupTestHarness(hasCastAnimation: boolean, spellType = SpellType.Surstromming) {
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
      availableSpells: [spellType],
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
    const actorTranslateComponent = { turnTowardsPosition: jest.fn(), moveActorToLogicalPosition: jest.fn() };
    const movement = { isLocationNavigable: jest.fn(() => true), cancelMovementForStandingOrder: jest.fn() };
    const pawn = { blackboard: { resetCurrentOrder: jest.fn() } };
    const occupancy = {
      getActorFootprintAtTile: jest.fn((_actor, tile) => [tile]),
      isFootprintFree: jest.fn(() => true)
    };
    const zoneManager = { createZone: jest.fn() };
    jest
      .mocked(getActorSystem)
      .mockImplementation((_, token) => (token === MovementSystem ? (movement as never) : undefined));
    const casterOwner = { getOwner: () => 1 };
    const casterId = { id: "caster-1" };

    const enemyHealth = { alive: true, takeDamage: jest.fn(), heal: jest.fn() };
    const enemyStatus = { applyEffect: jest.fn() };
    const enemyOwner = { getOwner: () => 2 };

    const allyHealth = { alive: true, takeDamage: jest.fn(), heal: jest.fn() };
    const allyStatus = { applyEffect: jest.fn() };
    const allyOwner = { getOwner: () => 1 };

    const caster = new Phaser.Events.EventEmitter() as unknown as Phaser.GameObjects.GameObject;
    const enemy = { name: "enemy", active: true } as Phaser.GameObjects.GameObject;
    const ally = { name: "ally", active: true } as Phaser.GameObjects.GameObject;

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

    let tile = { x: 0, y: 0 };
    const navigationService = {
      getCenterTileCoordUnderObject: () => tile,
      getNavigableHeightAtTile: () => 16,
      getTileWorldCenter: jest.fn(({ x, y }: { x: number; y: number }) =>
        spellType === SpellType.WendigoBranches ? { x: (x - y) * 32, y: (x + y) * 16 } : { x: x * 64, y: y * 64 }
      )
    };
    actorTranslateComponent.moveActorToLogicalPosition.mockImplementation((world: { x: number; y: number }) => {
      tile = { x: world.x / 64, y: world.y / 64 };
    });
    const revealForPlayer = jest.fn();
    const enemyTrap = { isConcealedFromEnemies: () => true, revealForPlayer };
    const index = {
      getActiveActorsAtTiles: jest.fn(
        (tiles: Vector2Simple[], accepts: (actor: Phaser.GameObjects.GameObject) => boolean) =>
          new Set(tiles.some(({ x, y }) => x === 2 && y === 2) && accepts(enemy) ? [enemy] : [])
      ),
      getActorById: (id: string) => (id === "enemy" ? enemy : id === "ally" ? ally : undefined),
      getActorsAtTile: ({ x }: { x: number }) => (x === 2 ? [enemy, ally] : [])
    };
    jest.mocked(getGameObjectLogicalTransform).mockImplementation((actor) => {
      if (actor === enemy || actor === ally) return { x: 192, y: 96, z: 0 };
      return { x: 0, y: 0, z: 0 };
    });
    const tickService = { currentTick: 10, tick$ };
    const commandBus = { command$, reportOutcome, reportPersistedOutcome };

    (getSceneService as jest.Mock).mockImplementation((_scene: unknown, token: unknown) => {
      if (token === NavigationService) return navigationService;
      if (token === ActorIndexSystem) return index;
      if (token === MovementOccupancyService) return occupancy;
      if (token === AoeZoneManager) return zoneManager;
      if (token === CommandBusService) return commandBus;
      if (token === SimulationTickService) return tickService;
      return undefined;
    });
    (getSceneComponent as jest.Mock).mockImplementation((_scene: unknown, token: unknown) => {
      if (token === TilemapComponent) return { tilemap: { tileWidth: 64, tileHeight: 32 } };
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
        if (token === PawnAiController) return pawn;
      }
      if (actor === enemy) {
        if (token === TrapComponent && spellType === SpellType.RevealTraps) return enemyTrap;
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
      reportPersistedOutcome,
      reportOutcome,
      navigationService,
      movement,
      pawn,
      occupancy,
      actorTranslateComponent,
      zoneManager,
      enemy,
      ally,
      scene,
      index,
      revealForPlayer
    };
  }

  it("applies a ground-targeted trap scan through the shared cast command", () => {
    const h = setupTestHarness(true, SpellType.RevealTraps);
    const command = makeCommand("caster-1", 2, 2, SpellType.RevealTraps);

    h.command$.next(command);

    expect(h.index.getActiveActorsAtTiles).toHaveBeenCalledWith(
      expect.arrayContaining([
        { x: 2, y: 2 },
        { x: 6, y: 2 },
        { x: 5, y: 5 }
      ]),
      expect.any(Function)
    );
    expect(h.index.getActiveActorsAtTiles.mock.calls[0]?.[0]).not.toContainEqual({ x: 6, y: 6 });
    expect(h.revealForPlayer).toHaveBeenCalledWith(1, 8000);
    expect(h.enemyHealth.takeDamage).not.toHaveBeenCalled();
    expect(h.spellComponent.startCooldown).toHaveBeenCalledWith(SpellType.RevealTraps);
    expect(h.reportOutcome).toHaveBeenCalledWith(
      command,
      "completed",
      "applied",
      ["caster-1"],
      [command.execution?.effectId]
    );
  });

  it("spends the scan cooldown even when its target area contains no traps", () => {
    const h = setupTestHarness(true, SpellType.RevealTraps);

    h.command$.next(makeCommand("caster-1", 10, 10, SpellType.RevealTraps));

    expect(h.revealForPlayer).not.toHaveBeenCalled();
    expect(h.spellComponent.startCooldown).toHaveBeenCalledWith(SpellType.RevealTraps);
  });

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
  it("registers both advanced casters with the spell command system", () => {
    expect(bansheeDefinition.systems.spellCasting.enabled).toBe(true);
    expect(forestWendigoDefinition.systems.spellCasting.enabled).toBe(true);
  });

  it("uses the same validation for unit targets and issued commands", () => {
    const spell = SpellType.HealingLight;
    const h = setupTestHarness(false, spell);
    const command = makeCommand("caster-1", 2, 2, spell);
    expect(h.system.isValidTarget(spell, command.tileVec3)).toBe(false);
    expect(h.system.isValidTarget(spell, command.tileVec3, "enemy")).toBe(false);
    expect(h.system.isValidTarget(spell, { x: 3, y: 2, z: 0 }, "ally")).toBe(false);
    expect(h.system.isValidTarget(spell, command.tileVec3, "ally")).toBe(true);
    h.command$.next({ ...command, targetObjectId: "enemy" });
    h.command$.next({ ...command, targetObjectId: "ally" });
    expect(h.allyHealth.heal).toHaveBeenCalledWith(30, h.caster);
    expect(h.enemyHealth.heal).not.toHaveBeenCalled();
    expect(h.spellComponent.startCooldown).toHaveBeenCalledTimes(1);
  });

  it("resolves a self cast from the caster even when the command includes a different tile", () => {
    const spell = SpellType.HealingLight;
    const definition = spellDefinitions[spell];
    const originalTargeting = definition.targeting;
    definition.targeting = { mode: "self" };
    try {
      const h = setupTestHarness(false, spell);
      const command = makeCommand("caster-1", 50, 50, spell);
      h.command$.next({ ...command, targetObjectId: "enemy" });
      expect(h.spellComponent.startCooldown).not.toHaveBeenCalled();
      h.command$.next(command);
      expect(h.actorTranslateComponent.turnTowardsPosition).toHaveBeenCalledWith({ x: 0, y: 0 });
      expect(h.spellComponent.startCooldown).toHaveBeenCalledWith(spell);
    } finally {
      definition.targeting = originalTargeting;
    }
  });

  it("rejects blocked and invalid blinks, then teleports to the exact free destination", () => {
    const spell = SpellType.BansheeTeleport;
    const h = setupTestHarness(false, spell);
    const command = makeCommand("caster-1", 3, 0, spell);
    h.command$.next(makeCommand("caster-1", 8, 1, spell));
    h.command$.next(makeCommand("caster-1", 0, 0, spell));
    h.command$.next({ ...command, targetObjectId: "enemy" });
    h.movement.isLocationNavigable.mockReturnValueOnce(false);
    h.command$.next(command);
    h.occupancy.isFootprintFree.mockReturnValue(false);
    h.command$.next(command);

    expect(h.reportOutcome).toHaveBeenCalledTimes(5);
    expect(h.reportOutcome).toHaveBeenNthCalledWith(5, command, "rejected", "invalid_target", ["caster-1"]);
    expect(h.pawn.blackboard.resetCurrentOrder).not.toHaveBeenCalled();
    expect(h.movement.cancelMovementForStandingOrder).not.toHaveBeenCalled();
    expect(h.actorTranslateComponent.moveActorToLogicalPosition).not.toHaveBeenCalled();
    expect(h.spellComponent.startCooldown).not.toHaveBeenCalled();

    h.occupancy.isFootprintFree.mockReturnValue(true);
    h.command$.next(command);
    expect(h.occupancy.isFootprintFree).toHaveBeenLastCalledWith("caster-1", [command.tileVec3], 16);
    expect(h.pawn.blackboard.resetCurrentOrder).toHaveBeenCalledTimes(1);
    expect(h.movement.cancelMovementForStandingOrder).toHaveBeenCalledTimes(1);
    expect(h.actorTranslateComponent.moveActorToLogicalPosition).toHaveBeenCalledWith({ x: 192, y: 0, z: 16 });
    expect(h.navigationService.getCenterTileCoordUnderObject()).toEqual({ x: 3, y: 0 });
    expect(h.animationActorComponent.playCustomAnimation).toHaveBeenCalledWith(
      BansheeAnimationTypes.Appear,
      expect.objectContaining({ repeat: 0 })
    );
    expect(h.spellComponent.startCooldown).toHaveBeenCalledWith(spell);
  });

  it("hits the line's end boundary only once and misses enemies outside the preview", () => {
    const spell = SpellType.WendigoBranches;
    const h = setupTestHarness(false, spell);
    const command = makeCommand("caster-1", 2, 0, spell);
    h.scene.children.list.push(h.enemy);
    h.command$.next(makeCommand("caster-1", 0, 0, spell));
    expect(h.spellComponent.startCooldown).not.toHaveBeenCalled();
    expect(h.system.getLinePreview(spell, command.tileVec3)?.contains({ x: 192, y: 96 })).toBe(true);
    h.command$.next(command);
    expect(h.enemyHealth.takeDamage).toHaveBeenCalledTimes(1);
    expect(h.enemyHealth.takeDamage).toHaveBeenCalledWith(20, DamageType.Physical, h.caster);
    expect(h.allyHealth.takeDamage).not.toHaveBeenCalled();
    h.enemyHealth.takeDamage.mockClear();
    h.command$.next(makeCommand("caster-1", 0, 2, spell));
    expect(h.enemyHealth.takeDamage).not.toHaveBeenCalled();
  });

  it("passes Firestorm fire damage and configured loops through to the zone and preserves Healing Rain", () => {
    const loop = { key: "registered-sprite", spriteName: "loop" };
    const firestorm = spellDefinitions[SpellType.Firestorm];
    const originalSounds = firestorm.sounds;
    firestorm.sounds = { ...originalSounds, loop };
    try {
      const fire = setupTestHarness(false, SpellType.Firestorm);
      fire.command$.next(makeCommand("caster-1", 2, 2, SpellType.Firestorm));
      expect(fire.zoneManager.createZone).toHaveBeenCalledWith(
        expect.objectContaining({
          effectWhileInside: expect.objectContaining({ damagePerTick: 5, damageType: DamageType.Fire }),
          affectsAllies: false,
          affectsEnemies: true,
          sounds: { loopSprite: loop }
        })
      );
    } finally {
      firestorm.sounds = originalSounds;
    }
    const rain = setupTestHarness(false, SpellType.HealingRain);
    rain.command$.next(makeCommand("caster-1", 2, 2, SpellType.HealingRain));
    expect(rain.zoneManager.createZone).toHaveBeenCalledWith(
      expect.objectContaining({
        effectWhileInside: expect.objectContaining({ healPerTick: 5, damagePerTick: undefined }),
        affectsAllies: true,
        affectsEnemies: false
      })
    );
  });
});
