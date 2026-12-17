import Phaser from "phaser";
import { Subject } from "rxjs";
import { DamageType, StatusEffectType } from "@fuzzy-waddle/probable-waffle-protocol";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import { AoeZoneManager } from "../aoe-zone-manager";
import { AudioService } from "../../../world/services/audio.service";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { getActorComponent } from "../../../data/actor-component";
import { getPlayerRelation } from "../../../data/player-relation";
import { HealthComponent } from "../../components/combat/components/health-component";
import { OwnerComponent } from "../../components/owner-component";
import { RepresentableComponent } from "../../components/representable-component";
import { StatusEffectComponent } from "../../components/status-effect/status-effect-component";
import { getSceneService } from "../../../world/services/scene-component-helpers";

jest.mock("../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../data/player-relation", () => ({ getPlayerRelation: jest.fn() }));
jest.mock("../../../data/game-object-helper", () => ({
  isSceneActive: jest.fn(() => true),
  onSceneInitialized: jest.fn((_scene: unknown, init: () => void, context: unknown) => init.call(context))
}));
jest.mock("../../../world/services/scene-component-helpers", () => ({ getSceneService: jest.fn() }));

function setupZone(hasCue = true) {
  const events = new Phaser.Events.EventEmitter();
  const graphics = {
    setPosition: jest.fn().mockReturnThis(),
    clear: jest.fn(),
    fillStyle: jest.fn(),
    lineStyle: jest.fn(),
    fillEllipse: jest.fn(),
    strokeEllipse: jest.fn(),
    setAlpha: jest.fn(),
    destroy: jest.fn()
  };
  const timer = { destroy: jest.fn() };
  const sound = { stop: jest.fn(), destroy: jest.fn(), setVolume: jest.fn(), volume: 0.3 };
  const playSpatialAudioSprite = jest.fn(() => sound);
  const getSpatialSfxConfig = jest.fn(() => ({ volume: 0.3 }));
  const actors: Phaser.GameObjects.GameObject[] = [];
  const scene = {
    events,
    cache: {
      audio: { exists: () => true },
      json: { get: () => ({ spritemap: hasCue ? { "fire-loop": { start: 0, end: 1 } } : {} }) }
    },
    add: { graphics: () => graphics },
    time: { addEvent: () => timer },
    children: { list: actors }
  } as unknown as Phaser.Scene;
  const tick$ = new Subject<number>();
  const clock = { tick$, currentTick: 0 };
  jest.mocked(getSceneService).mockImplementation((_scene, token) => {
    if (token === AudioService) return { playSpatialAudioSprite, getSpatialSfxConfig } as never;
    if (token === SimulationTickService) return clock as never;
    return undefined;
  });
  const manager = new AoeZoneManager(scene);
  const id = manager.createZone({
    spellType: SpellType.Firestorm,
    worldPosition: { x: 90, y: 120 },
    radius: 4,
    duration: SimulationTickService.TICK_INTERVAL_MS,
    tickInterval: 1000,
    affectsAllies: false,
    affectsEnemies: true,
    sounds: { loopSprite: { key: "shared", spriteName: "fire-loop" } },
    sourcePlayerId: 1
  });
  return {
    manager,
    id,
    timer,
    graphics,
    sound,
    playSpatialAudioSprite,
    getSpatialSfxConfig,
    events,
    tick$,
    clock,
    actors
  };
}

describe("persistent zone feedback", () => {
  it.each(["expiry", "removal", "shutdown"])("disposes one spatial loop on %s", (end) => {
    const h = setupZone();
    expect(h.graphics.setPosition).toHaveBeenCalledWith(90, 120);
    expect(h.playSpatialAudioSprite).toHaveBeenCalledWith(h.graphics, "shared", "fire-loop", {
      loop: true,
      volume: 50
    });

    if (end === "expiry") h.tick$.next(1);
    if (end === "removal") h.manager.removeZone(h.id);
    if (end === "shutdown") h.events.emit(Phaser.Scenes.Events.SHUTDOWN);
    expect(h.sound.stop).toHaveBeenCalledTimes(1);
    expect(h.sound.destroy).toHaveBeenCalledTimes(1);
    expect(h.timer.destroy).toHaveBeenCalledTimes(1);
    expect(h.graphics.destroy).toHaveBeenCalledTimes(1);
    expect(h.manager.getData()).toEqual([]);
  });

  it("runs zones even when a configured sprite marker is missing", () => {
    const h = setupZone(false);
    expect(h.manager.getData()).toHaveLength(1);
    expect(h.playSpatialAudioSprite).not.toHaveBeenCalled();
    h.tick$.next(1);
    expect(h.manager.getData()).toEqual([]);
  });

  it("honors a mute change during the zone's fade", () => {
    const h = setupZone();
    const [zone] = h.manager.getData();
    h.manager.setData([{ ...zone!, duration: 1000, remainingTime: 150 }]);

    h.tick$.next(1);
    expect(h.sound.setVolume).toHaveBeenLastCalledWith(0.15);
    h.getSpatialSfxConfig.mockReturnValue({ volume: 0 });
    h.tick$.next(2);
    expect(h.sound.setVolume).toHaveBeenLastCalledWith(0);
  });

  it("keeps a Healing Rain status alive through its first tick even if the actor updates immediately", () => {
    const h = setupZone();
    const [zone] = h.manager.getData();
    h.manager.setData([
      {
        ...zone!,
        spellType: SpellType.HealingRain,
        affectsAllies: true,
        affectsEnemies: false,
        duration: 10000,
        remainingTime: 10000,
        effectWhileInside: {
          type: StatusEffectType.Regenerating,
          duration: 1000,
          remainingTime: 1000,
          tickInterval: 1000,
          healPerTick: 5
        }
      }
    ]);
    const applyEffect = jest.fn();
    h.actors.push({} as Phaser.GameObjects.GameObject);
    jest.mocked(getPlayerRelation).mockReturnValue("self");
    jest.mocked(getActorComponent).mockImplementation((_actor, token) => {
      if (token === OwnerComponent) return { getOwner: () => 1 } as never;
      if (token === HealthComponent) return { alive: true } as never;
      if (token === RepresentableComponent) return { logicalWorldTransform: zone!.worldPosition } as never;
      if (token === StatusEffectComponent) return { applyEffect } as never;
      return undefined;
    });
    h.clock.currentTick = 1000 / SimulationTickService.TICK_INTERVAL_MS;
    h.tick$.next(h.clock.currentTick);
    expect(applyEffect).toHaveBeenCalledWith(
      expect.objectContaining({
        healPerTick: 5,
        duration: 1050,
        tickInterval: 1000
      })
    );
  });

  it("continues a restored zone's tick schedule from its saved tick", () => {
    const h = setupZone();
    const [zone] = h.manager.getData();
    h.clock.currentTick = 15; // 750 ms into the first 1000 ms interval
    h.manager.setData([{ ...zone!, remainingTime: 3000 }]);

    h.clock.currentTick = 19;
    h.tick$.next(19);
    expect(h.manager.getData()[0]?.lastTickTime).toBe(0);
    h.clock.currentTick = 20;
    h.tick$.next(20);
    expect(h.manager.getData()[0]?.lastTickTime).toBe(1000);
  });

  it("repairs Firestorm damage type in a saved zone created before the fix", () => {
    const h = setupZone();
    const [zone] = h.manager.getData();
    h.manager.setData([
      {
        ...zone!,
        effectWhileInside: {
          type: StatusEffectType.Burning,
          duration: 2000,
          remainingTime: 2000,
          damagePerTick: 5
        }
      }
    ]);
    expect(h.manager.getData()[0]?.effectWhileInside?.damageType).toBe(DamageType.Fire);
  });
});
