import Phaser from "phaser";
import { Subject } from "rxjs";
import { FactionType, ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { ActorDataKey } from "../../../data/actor-data";
import { OwnerComponent } from "../../../entity/components/owner-component";
import type GameProbableWaffleScene from "../../scenes/GameProbableWaffleScene";
import { SimulationTickService } from "../simulation-tick.service";
import { DayNightCycleService } from "./day-night-cycle.service";

function createMockScene(overrides?: {
  campaignContext?: unknown;
  durationMs?: number;
  startTimeNormalized?: number;
  mode?: "standard" | "always-day" | "always-night";
}) {
  const events = new Phaser.Events.EventEmitter();
  const scene = {
    events,
    scene: { scene: {}, isActive: () => true },
    sys: { isActive: () => true },
    mapInfo: {
      lighting: {
        enabled: true,
        dayNightCycle: {
          enabled: true,
          durationMs: overrides?.durationMs ?? 10_000,
          startTimeNormalized: overrides?.startTimeNormalized ?? 0,
          mode: overrides?.mode ?? "standard"
        }
      }
    },
    baseGameData: {
      gameInstance: {
        gameInstanceMetadata: {
          data: {
            campaignContext: overrides?.campaignContext
          }
        }
      }
    },
    sceneGameData: {
      services: [],
      components: [],
      systems: []
    },
    players: [],
    add: {
      text: jest.fn(() => ({
        setOrigin: jest.fn(),
        setVisible: jest.fn(),
        setPosition: jest.fn(),
        setDepth: jest.fn(),
        setData: jest.fn(),
        destroy: jest.fn()
      }))
    }
  } as unknown as GameProbableWaffleScene;

  return { scene, events };
}

function createMockActor(scene: GameProbableWaffleScene, name: string, id: string, owner?: number) {
  const actor = new Phaser.Events.EventEmitter() as unknown as Phaser.GameObjects.GameObject & {
    active: boolean;
    scene: Phaser.Scene;
    name: string;
    getData: (key: string) => unknown;
  };
  actor.active = true;
  actor.scene = scene;
  actor.name = name;
  const components = new Map<unknown, unknown>();
  components.set(IdComponent, { id });
  if (owner !== undefined) {
    components.set(OwnerComponent, { getOwner: () => owner });
  }
  actor.getData = (key: string) => (key === ActorDataKey ? { components } : undefined);
  return actor;
}

describe("DayNightCycleService", () => {
  it("advances deterministically on simulation ticks and persists/restores elapsed time", () => {
    const tick$ = new Subject<number>();
    const simTickService = { tick$ } as unknown as SimulationTickService;
    const { scene, events } = createMockScene({ durationMs: 10_000, startTimeNormalized: 0 });

    const service = new DayNightCycleService(scene, 0, simTickService);
    expect(service.getPhase()).toBe("night");
    expect(service.getAsymmetryProfile()).toBe("skirmish");

    // Advance 5_000ms via simulation ticks (50ms per tick -> 100 ticks)
    for (let i = 1; i <= 100; i++) {
      tick$.next(i);
    }
    expect(service.getElapsedMs()).toBe(100 * SimulationTickService.TICK_INTERVAL_MS);
    expect(service.getPhase()).toBe("day");

    // Restore back to midnight via setElapsedMs (save/load path)
    service.setElapsedMs(0);
    expect(service.getPhase()).toBe("night");

    events.emit(Phaser.Scenes.Events.SHUTDOWN);
    const elapsedAfterShutdown = service.getElapsedMs();
    tick$.next(101);
    expect(service.getElapsedMs()).toBe(elapsedAfterShutdown);
  });

  it("defaults to campaign asymmetry when campaignContext is present", () => {
    const { scene, events } = createMockScene({ campaignContext: { missionId: "test-mission" } });
    const service = new DayNightCycleService(scene, 0);
    expect(service.getAsymmetryProfile()).toBe("campaign");
    events.emit(Phaser.Scenes.Events.SHUTDOWN);
  });

  it("puts diurnal neutral mobs to sleep at night, wakes them on demand, and never sleeps player units", () => {
    const { scene, events } = createMockScene({ durationMs: 10_000, startTimeNormalized: 0 });
    (scene as unknown as { players: unknown[] }).players = [
      {
        playerNumber: 1,
        playerController: { data: { playerDefinition: { factionType: FactionType.Tivara } } }
      }
    ];
    const service = new DayNightCycleService(scene, 0);

    const neutralOrc = createMockActor(scene, ObjectNames.OrcWarrior, "orc-1");
    const playerOrc = createMockActor(scene, ObjectNames.OrcWarrior, "orc-2", 1);

    expect(service.isActorSleeping(neutralOrc)).toBe(true);
    expect(service.isActorSleeping(playerOrc)).toBe(false);

    service.wakeActor(neutralOrc);
    expect(service.isActorSleeping(neutralOrc)).toBe(false);

    // Transition to day and back to night resets wake state so camps can sleep next night
    service.setElapsedMs(5_000);
    expect(service.getPhase()).toBe("day");
    service.setElapsedMs(10_000);
    expect(service.getPhase()).toBe("night");
    expect(service.isActorSleeping(neutralOrc)).toBe(true);

    events.emit(Phaser.Scenes.Events.SHUTDOWN);
  });
});
