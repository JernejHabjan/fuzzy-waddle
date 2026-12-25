import Phaser from "phaser";
import { Subject } from "rxjs";
import { ActorDataKey } from "../../../../../data/actor-data";
import { onObjectReady } from "../../../../../data/game-object-helper";
import { DistanceHelper } from "../../../../../library/distance-helper";
import { ActorIndexSystem } from "../../../../../world/services/ActorIndexSystem";
import { getSceneService } from "../../../../../world/services/scene-component-helpers";
import { SimulationTickService } from "../../../../../world/services/simulation-tick.service";
import { AudioService } from "../../../../../world/services/audio.service";
import { OwnerComponent } from "../../../owner-component";
import { HealingComponent } from "../healing-component";
import { HealthComponent } from "../health-component";

jest.mock("../../../../../data/game-object-helper", () => ({ onObjectReady: jest.fn() }));
jest.mock("../../../../../world/services/scene-component-helpers", () => ({ getSceneService: jest.fn() }));

it("pulses healing on the saved cadence and stops when the totem dies", () => {
  const scene = {
    baseGameData: {
      gameInstance: {
        players: [1, 2, 3].map((playerNumber) => ({
          playerNumber,
          playerController: { data: { playerDefinition: { team: playerNumber === 3 ? 2 : 1 } } }
        }))
      }
    }
  };
  const tickService = { currentTick: 0, tick$: new Subject<number>() };
  const makeActor = (owner: number, alive = true) => {
    const heal = jest.fn();
    const events = new Phaser.Events.EventEmitter();
    const components = new Map<unknown, unknown>([
      [OwnerComponent, { getOwner: () => owner }],
      [HealthComponent, { alive, isDamaged: true, heal }]
    ]);
    const actor = {
      active: true,
      scene,
      once: events.once.bind(events),
      getData: (key: string) => (key === ActorDataKey ? { components } : undefined)
    } as unknown as Phaser.GameObjects.GameObject;
    return { actor, events, heal };
  };
  const totem = makeActor(1);
  const ownUnit = makeActor(1);
  const teammate = makeActor(2);
  const enemy = makeActor(3);
  const farAlly = makeActor(2);
  const deadAlly = makeActor(2, false);
  const actors = [totem, ownUnit, teammate, enemy, farAlly, deadAlly].map(({ actor }) => actor);
  const services = new Map<unknown, unknown>([
    [SimulationTickService, tickService],
    [ActorIndexSystem, { getAllIdActors: () => actors }]
  ]);
  jest.mocked(getSceneService).mockImplementation((_scene, service) => services.get(service) as never);
  jest.mocked(onObjectReady).mockImplementation((_actor, callback, context) => callback.call(context));
  const distance = jest
    .spyOn(DistanceHelper, "getTileDistanceBetweenGameObjects")
    .mockImplementation((_source, target) => (target === farAlly.actor ? 5 : 4));

  const component = new HealingComponent(totem.actor, {
    healPerCooldown: 5,
    cooldown: 2000,
    range: 4,
    healsNearbyAllies: true
  });
  const step = () => tickService.tick$.next(++tickService.currentTick);
  component.setData({ remainingCooldown: 2 * SimulationTickService.TICK_INTERVAL_MS });
  step();
  expect(teammate.heal).not.toHaveBeenCalled();
  step();
  expect(ownUnit.heal).toHaveBeenCalledWith(5, totem.actor);
  expect(teammate.heal).toHaveBeenCalledWith(5, totem.actor);
  for (const excluded of [totem, enemy, farAlly, deadAlly]) {
    expect(excluded.heal).not.toHaveBeenCalled();
  }
  expect(component.getData().remainingCooldown).toBe(2000);

  totem.events.emit(HealthComponent.KilledEvent);
  component.setData({ remainingCooldown: 0 });
  step();
  expect(teammate.heal).toHaveBeenCalledTimes(1);
  distance.mockRestore();
});

it("plays spatial healing audio when directly healing a target", () => {
  const playSpatialAudioSprite = jest.fn();
  const playAudioSprite = jest.fn();
  const targetHeal = jest.fn();
  const scene = {};
  const makeActor = (extra?: [unknown, unknown]) => {
    const events = new Phaser.Events.EventEmitter();
    const components = new Map<unknown, unknown>(extra ? [extra] : []);
    return {
      active: true,
      scene,
      once: events.once.bind(events),
      getData: (key: string) => (key === ActorDataKey ? { components } : undefined)
    } as unknown as Phaser.GameObjects.GameObject;
  };
  const healer = makeActor();
  const target = makeActor([HealthComponent, { heal: targetHeal }]);
  jest
    .mocked(getSceneService)
    .mockImplementation((_scene, service) =>
      service === AudioService ? ({ playSpatialAudioSprite, playAudioSprite } as never) : undefined
    );
  jest.mocked(onObjectReady).mockImplementation((_actor, callback, context) => callback.call(context));

  const component = new HealingComponent(healer, { healPerCooldown: 10, cooldown: 1000, range: 3 });
  component.heal(target);

  expect(targetHeal).toHaveBeenCalledWith(10, healer);
  expect(playSpatialAudioSprite).toHaveBeenCalledWith(healer, expect.any(String), expect.any(String));
  expect(playAudioSprite).not.toHaveBeenCalled();
});
