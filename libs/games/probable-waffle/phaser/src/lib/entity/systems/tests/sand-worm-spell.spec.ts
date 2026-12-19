import Phaser from "phaser";
import { Subject } from "rxjs";
import {
  type CastSpellCommand,
  DamageType,
  ProbableWaffleGameCommandTypes,
  StatusEffectType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { SpellCastingSystem } from "../spell-casting.system";
import { SpellComponent } from "../../components/combat/components/spell-component";
import { HealthComponent } from "../../components/combat/components/health-component";
import { StatusEffectComponent } from "../../components/status-effect/status-effect-component";
import { OwnerComponent } from "../../components/owner-component";
import { ActorTranslateComponent } from "../../components/movement/actor-translate-component";
import { AnimationActorComponent } from "../../components/animation/animation-actor-component";
import { FlyingComponent } from "../../components/movement/flying-component";
import { EffectsAnims } from "../../../animations/effects";
import { NavigationService } from "../../../world/services/navigation.service";
import { AudioService } from "../../../world/services/audio.service";
import { CommandBusService } from "../../../world/services/multiplayer/command-bus.service";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { TilemapComponent } from "../../../world/tilemap/tilemap.component";
import { FogOfWarComponent } from "../../../world/tilemap/fog-of-war.component";
import { spellDefinitions } from "../../components/combat/spell-definitions";
import { getActorComponent } from "../../../data/actor-component";
import { getSceneComponent, getSceneService } from "../../../world/services/scene-component-helpers";
import { getGameObjectBounds, getGameObjectLogicalTransform, isWaterUnit } from "../../../data/game-object-helper";
import { getPlayerRelation } from "../../../data/player-relation";
import { playSandWormEruption, playSandWormWarning } from "../sand-worm-vfx";

jest.mock("../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../world/services/scene-component-helpers", () => ({
  getSceneComponent: jest.fn(),
  getSceneService: jest.fn()
}));
jest.mock("../../../data/game-object-helper", () => ({
  onObjectReady: jest.fn((_obj: unknown, cb: () => void, ctx: unknown) => cb.call(ctx)),
  getGameObjectBounds: jest.fn(),
  getGameObjectCurrentTile: jest.fn(() => ({ x: 0, y: 0 })),
  getGameObjectLogicalTransform: jest.fn(() => ({ x: 100, y: 100 })),
  isWaterUnit: jest.fn(() => false)
}));
jest.mock("../../../data/player-relation", () => ({ getPlayerRelation: jest.fn() }));
jest.mock("../../../library/distance-helper", () => ({
  DistanceHelper: { getTileDistanceBetweenGameObjectAndTile: jest.fn(() => 4) }
}));
jest.mock("../../../animations/effects", () => ({
  EffectsAnims: {
    ANIM_SAND_WORM_ERUPTION: "sand-worm-eruption",
    ANIM_IMPACT_DEBRIS: "impact-debris",
    createAndPlayEffectAnimation: jest.fn(() => ({ setDepth: jest.fn(), setTint: jest.fn() })),
    createAndPlayBloodAnimation: jest.fn(() => ({ setDepth: jest.fn() }))
  }
}));
jest.mock("../sand-worm-vfx", () => ({
  playSandWormWarning: jest.fn(),
  playSandWormEruption: jest.fn()
}));

function makeSandWormCommand(actorId: string, tileX: number, tileY: number): CastSpellCommand {
  return {
    type: ProbableWaffleGameCommandTypes.CastSpell,
    playerNumber: 1,
    tick: 10,
    actorIds: [actorId],
    spellType: SpellType.SandWorm,
    tileVec3: { x: tileX, y: tileY, z: 0 },
    execution: {
      schemaVersion: 1,
      commandId: "cmd-sandworm-1",
      commitmentKey: "commit-sandworm-1",
      effectId: "eff-sandworm-1",
      source: "human",
      authorityEpoch: 1,
      sequence: 1
    }
  };
}

interface MockActor {
  obj: Phaser.GameObjects.GameObject;
  owner: number;
  bounds: { centerX: number; centerY: number };
  health: { alive: boolean; takeDamage: jest.Mock };
  status: { applyEffect: jest.Mock };
  flying?: boolean;
  water?: boolean;
}

describe("SpellCastingSystem SandWorm spell", () => {
  const warningCleanup = jest.fn();

  beforeEach(() => {
    jest.clearAllMocks();
    (playSandWormWarning as jest.Mock).mockReturnValue(warningCleanup);
  });

  function setupHarness(options?: { tileVisibility?: "visible" | "explored" | "unexplored" }) {
    const command$ = new Subject<CastSpellCommand>();
    const tick$ = new Subject<number>();
    const reportOutcome = jest.fn();
    const reportPersistedOutcome = jest.fn();
    const stopPlayback = jest.fn();
    const playSpatialAudioSprite = jest.fn(() => ({ stop: stopPlayback }));
    const pendingImpacts: Array<Record<string, unknown>> = [];

    const spellComponent = {
      availableSpells: [SpellType.SandWorm],
      isSpellResearched: jest.fn(() => true),
      canCastSpell: jest.fn(() => true),
      startCooldown: jest.fn(),
      enqueueImpact: jest.fn((impact: Record<string, unknown>) => pendingImpacts.push(impact)),
      takeDueImpacts: jest.fn((tick: number) => {
        const due = pendingImpacts.filter((item) => (item["dueTick"] as number) <= tick);
        for (const item of due) pendingImpacts.splice(pendingImpacts.indexOf(item), 1);
        return due;
      })
    };

    const listeners = new Map<string, Array<() => void>>();
    const sceneActors: MockActor[] = [];
    const scene = {
      sys: { isActive: () => true },
      add: {
        sprite: jest.fn(),
        zone: jest.fn(() => ({ destroy: jest.fn() }))
      },
      children: { list: [] as Phaser.GameObjects.GameObject[] }
    } as unknown as Phaser.Scene;

    const caster = {
      scene,
      active: true,
      once: jest.fn((event: string, cb: () => void, ctx: unknown) => {
        const list = listeners.get(event) ?? [];
        list.push(() => cb.call(ctx));
        listeners.set(event, list);
      })
    } as unknown as Phaser.GameObjects.GameObject;

    const addActor = (config: {
      owner: number;
      x: number;
      y: number;
      flying?: boolean;
      water?: boolean;
    }): MockActor => {
      const obj = { scene, active: true } as unknown as Phaser.GameObjects.GameObject;
      const actor: MockActor = {
        obj,
        owner: config.owner,
        bounds: { centerX: config.x, centerY: config.y },
        health: { alive: true, takeDamage: jest.fn() },
        status: { applyEffect: jest.fn() },
        flying: config.flying,
        water: config.water
      };
      sceneActors.push(actor);
      scene.children.list.push(obj);
      return actor;
    };

    (getGameObjectBounds as jest.Mock).mockImplementation((obj: Phaser.GameObjects.GameObject) => {
      const found = sceneActors.find((a) => a.obj === obj);
      return found ? found.bounds : { centerX: 0, centerY: 0 };
    });
    (getGameObjectLogicalTransform as jest.Mock).mockImplementation((obj: Phaser.GameObjects.GameObject) => {
      const found = sceneActors.find((a) => a.obj === obj);
      return found ? { x: found.bounds.centerX, y: found.bounds.centerY } : { x: 0, y: 0 };
    });
    (isWaterUnit as jest.Mock).mockImplementation((obj: Phaser.GameObjects.GameObject) => {
      return sceneActors.find((a) => a.obj === obj)?.water ?? false;
    });
    (getPlayerRelation as jest.Mock).mockImplementation((_scene: unknown, a: number, b: number) =>
      a === b ? "self" : "enemy"
    );

    (getActorComponent as jest.Mock).mockImplementation((obj: Phaser.GameObjects.GameObject, comp: unknown) => {
      if (obj === caster) {
        if (comp === SpellComponent) return spellComponent;
        if (comp === IdComponent) return { id: "caster-1" };
        if (comp === OwnerComponent) return { getOwner: () => 1 };
        if (comp === ActorTranslateComponent) return { turnTowardsPosition: jest.fn() };
        if (comp === AnimationActorComponent) {
          return { hasAnimation: () => true, playCustomAnimation: jest.fn(), playOrderAnimation: jest.fn() };
        }
        return undefined;
      }
      const actor = sceneActors.find((a) => a.obj === obj);
      if (!actor) return undefined;
      if (comp === HealthComponent) return actor.health;
      if (comp === StatusEffectComponent) return actor.status;
      if (comp === OwnerComponent) return { getOwner: () => actor.owner };
      if (comp === FlyingComponent) return actor.flying ? {} : undefined;
      return undefined;
    });

    const visibility = options?.tileVisibility ?? "visible";
    (getSceneComponent as jest.Mock).mockImplementation((_scene: unknown, comp: unknown) => {
      if (comp === FogOfWarComponent) return { getTileVisibility: () => visibility };
      if (comp === TilemapComponent) return { tilemap: { tileWidth: 64, tileHeight: 32 } };
      return undefined;
    });

    (getSceneService as jest.Mock).mockImplementation((_scene: unknown, service: unknown) => {
      if (service === NavigationService) {
        return { getTileWorldCenter: () => ({ x: 400, y: 200 }) };
      }
      if (service === AudioService) {
        return { playSpatialAudioSprite };
      }
      if (service === CommandBusService) {
        return { command$, reportOutcome, reportPersistedOutcome };
      }
      if (service === SimulationTickService) {
        return { currentTick: 10, tick$ };
      }
      return undefined;
    });

    const system = new SpellCastingSystem(caster);
    return {
      system,
      command$,
      tick$,
      addActor,
      spellComponent,
      reportOutcome,
      reportPersistedOutcome,
      playSpatialAudioSprite,
      stopPlayback,
      triggerDestroy: () => listeners.get(Phaser.GameObjects.Events.DESTROY)?.forEach((fn) => fn())
    };
  }

  it("shows warning circle and rumble SFX immediately, then erupts on due tick hitting all land enemies in range", () => {
    const harness = setupHarness({ tileVisibility: "visible" });
    const sandWorm = spellDefinitions[SpellType.SandWorm];
    const expectedDelayTicks = Math.max(
      1,
      Math.ceil(sandWorm.delayedImpact!.delayMs / SimulationTickService.TICK_INTERVAL_MS)
    );

    // 5 enemy land soldiers inside the 6-tile-wide zone (no target cap).
    const insideEnemies = [
      harness.addActor({ owner: 2, x: 400, y: 200 }),
      harness.addActor({ owner: 2, x: 460, y: 200 }),
      harness.addActor({ owner: 2, x: 340, y: 210 }),
      harness.addActor({ owner: 2, x: 400, y: 260 }),
      harness.addActor({ owner: 2, x: 520, y: 200 })
    ];
    // One enemy that will walk away during the warning telegraph.
    const dodgingEnemy = harness.addActor({ owner: 2, x: 410, y: 205 });
    // Non-land enemies & ally inside the zone.
    const flyingEnemy = harness.addActor({ owner: 2, x: 400, y: 200, flying: true });
    const waterEnemy = harness.addActor({ owner: 2, x: 400, y: 200, water: true });
    const ally = harness.addActor({ owner: 1, x: 400, y: 200 });

    harness.command$.next(makeSandWormCommand("caster-1", 5, 5));

    // Warning starts immediately; no damage dealt yet.
    expect(playSandWormWarning).toHaveBeenCalledWith(
      expect.anything(),
      { x: 400, y: 200 },
      3,
      sandWorm.delayedImpact!.delayMs,
      sandWorm.delayedImpact!.warningColor
    );
    expect(harness.playSpatialAudioSprite).toHaveBeenCalledWith(
      expect.anything(),
      sandWorm.sounds!.warning!.key,
      sandWorm.sounds!.warning!.spriteName,
      undefined,
      expect.any(Object)
    );
    expect(playSandWormEruption).not.toHaveBeenCalled();
    for (const enemy of insideEnemies) {
      expect(enemy.health.takeDamage).not.toHaveBeenCalled();
    }
    expect(harness.reportOutcome).toHaveBeenCalledWith(
      expect.anything(),
      "active",
      "applied",
      ["caster-1"],
      ["eff-sandworm-1"]
    );

    // Enemy dodges out of the warning circle before the due tick.
    dodgingEnemy.bounds.centerX = 800;
    dodgingEnemy.bounds.centerY = 500;

    // Tick before dueTick does nothing.
    harness.tick$.next(10 + expectedDelayTicks - 1);
    expect(playSandWormEruption).not.toHaveBeenCalled();

    // Due tick triggers cleanup, eruption VFX, bite SFX, and damage on ALL remaining land enemies.
    harness.tick$.next(10 + expectedDelayTicks);

    expect(warningCleanup).toHaveBeenCalledTimes(1);
    expect(playSandWormEruption).toHaveBeenCalledWith(expect.anything(), { x: 400, y: 200 }, 3);
    expect(harness.playSpatialAudioSprite).toHaveBeenCalledWith(
      expect.anything(),
      sandWorm.sounds!.impact!.key,
      sandWorm.sounds!.impact!.spriteName,
      undefined,
      expect.any(Object)
    );
    for (const enemy of insideEnemies) {
      expect(enemy.health.takeDamage).toHaveBeenCalledWith(
        sandWorm.instantDamage,
        DamageType.Physical,
        expect.anything()
      );
      expect(enemy.status.applyEffect).toHaveBeenCalledWith(
        expect.objectContaining({ type: StatusEffectType.Stunned, duration: sandWorm.stunDuration })
      );
    }
    expect(EffectsAnims.createAndPlayBloodAnimation).toHaveBeenCalledTimes(insideEnemies.length);
    expect(dodgingEnemy.health.takeDamage).not.toHaveBeenCalled();
    expect(flyingEnemy.health.takeDamage).not.toHaveBeenCalled();
    expect(waterEnemy.health.takeDamage).not.toHaveBeenCalled();
    expect(ally.health.takeDamage).not.toHaveBeenCalled();
    expect(harness.reportPersistedOutcome).toHaveBeenCalledWith(
      expect.objectContaining({ kind: "completed", effectId: "eff-sandworm-1" })
    );
  });

  it("hides warning VFX and SFX when target tile is not visible in fog of war, while still resolving damage", () => {
    const harness = setupHarness({ tileVisibility: "unexplored" });
    const enemy = harness.addActor({ owner: 2, x: 400, y: 200 });
    const expectedDelayTicks = Math.max(
      1,
      Math.ceil(spellDefinitions[SpellType.SandWorm].delayedImpact!.delayMs / SimulationTickService.TICK_INTERVAL_MS)
    );

    harness.command$.next(makeSandWormCommand("caster-1", 5, 5));
    expect(playSandWormWarning).not.toHaveBeenCalled();
    expect(harness.playSpatialAudioSprite).not.toHaveBeenCalled();

    harness.tick$.next(10 + expectedDelayTicks);
    expect(playSandWormEruption).not.toHaveBeenCalled();
    expect(enemy.health.takeDamage).toHaveBeenCalledTimes(1);
  });

  it("cleans up active warning visuals and rumble audio if the caster is destroyed before eruption", () => {
    const harness = setupHarness({ tileVisibility: "visible" });
    harness.command$.next(makeSandWormCommand("caster-1", 5, 5));
    expect(warningCleanup).not.toHaveBeenCalled();
    expect(harness.stopPlayback).not.toHaveBeenCalled();

    harness.triggerDestroy();
    expect(warningCleanup).toHaveBeenCalledTimes(1);
    expect(harness.stopPlayback).toHaveBeenCalledTimes(1);
  });
});
