import Phaser from "phaser";
import { Subject } from "rxjs";
import {
  GameResultStatus,
  ProbableWafflePlayerType,
  STANDARD_METRICS,
  type GameScoreSnapshot,
  type PlayerScoreData
} from "@fuzzy-waddle/probable-waffle-protocol";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { ScenePlayerHelpers } from "../../../data/scene-player-helpers";
import * as actorComponents from "../../../data/actor-component";
import * as sceneHelpers from "../../services/scene-component-helpers";
import { ConstructionSiteComponent } from "../../../entity/components/construction/construction-site-component";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { TrapComponent } from "../../../entity/components/building/trap-component";
import { ProbableWaffleSceneEventName } from "../../services/recovery/probable-waffle-scene-events";
import { SimulationTickService } from "../../services/simulation-tick.service";
import { ScoreTracker } from "../ScoreTracker";

describe("ScoreTracker", () => {
  afterEach(() => jest.restoreAllMocks());

  function createHarness(options?: {
    startupLoad?: boolean;
    existingScoreData?: Map<number, PlayerScoreData>;
    existingSnapshots?: GameScoreSnapshot[];
    currentTick?: number;
  }) {
    const events = new Phaser.Events.EventEmitter();
    const playerChanged$ = new Subject<any>();
    const tick$ = new Subject<number>();
    const simTickService = {
      currentTick: options?.currentTick ?? 0,
      tick$
    };

    const players = [
      {
        playerNumber: 1,
        factionType: "humans",
        getResources: () => ({ minerals: 100, stone: 50, wood: 75, food: 40 }),
        playerController: {
          data: {
            userId: "user-1",
            playerDefinition: {
              team: 1,
              playerType: ProbableWafflePlayerType.Human,
              player: { playerName: "Alice", joined: true }
            }
          }
        }
      },
      {
        playerNumber: 2,
        factionType: "orcs",
        getResources: () => ({ minerals: 20, stone: 10, wood: 30, food: 15 }),
        playerController: {
          data: {
            userId: undefined,
            playerDefinition: {
              team: 2,
              playerType: ProbableWafflePlayerType.AI,
              player: { playerName: "Bot", joined: true }
            }
          }
        }
      },
      {
        playerNumber: 3,
        factionType: "orcs",
        getResources: () => ({ minerals: 0, stone: 0, wood: 0, food: 0 }),
        playerController: {
          data: {
            userId: undefined,
            playerDefinition: {
              team: 2,
              playerType: ProbableWafflePlayerType.AI,
              player: { playerName: "Empty Slot", joined: false }
            }
          }
        }
      }
    ];

    const gameStateData: {
      scoreData?: Map<number, PlayerScoreData>;
      scoreSnapshots?: GameScoreSnapshot[];
    } = {
      scoreData: options?.existingScoreData,
      scoreSnapshots: options?.existingSnapshots
    };

    const scene = Object.create(ProbableWaffleScene.prototype);
    scene.events = events;
    scene.sys = { isActive: () => true };
    scene.scene = { scene, isActive: () => true };
    scene.baseGameData = {
      communicator: { playerChanged: { on: playerChanged$ } },
      gameInstance: {
        players,
        gameInstanceMetadata: { isStartupLoad: () => options?.startupLoad ?? false },
        gameState: { data: gameStateData }
      }
    };

    jest.spyOn(ScenePlayerHelpers, "getActorsByPlayer").mockReturnValue({
      actorsByPlayer: new Map([
        [1, [{ owner: 1, isBuilding: false, maxHealth: 150 }, { owner: 1, isBuilding: true }]],
        [2, [{ owner: 2, isBuilding: false, maxHealth: 100 }]]
      ])
    } as never);

    jest.spyOn(actorComponents, "getActorComponent").mockImplementation(((
      actor: { owner?: number; isBuilding?: boolean; isTrap?: boolean; maxHealth?: number; latestDamage?: any },
      componentType: unknown
    ) => {
      if (componentType === OwnerComponent && actor?.owner !== undefined) return { getOwner: () => actor.owner };
      if (componentType === ConstructionSiteComponent && actor?.isBuilding) return {};
      if (componentType === TrapComponent && actor?.isTrap) return {};
      if (componentType === HealthComponent) {
        return {
          healthDefinition: { maxHealth: actor?.maxHealth ?? 100 },
          latestDamage: actor?.latestDamage
        };
      }
      return undefined;
    }) as never);

    jest.spyOn(actorComponents, "hasActorComponent").mockImplementation(((
      actor: { isBuilding?: boolean },
      componentType: unknown
    ) => componentType === ConstructionSiteComponent && !!actor?.isBuilding) as never);

    jest.spyOn(sceneHelpers, "getSceneService").mockImplementation(((
      _scene: unknown,
      serviceType: unknown
    ) => (serviceType === SimulationTickService ? simTickService : undefined)) as never);

    const tracker = new ScoreTracker(scene);
    return { tracker, scene, events, playerChanged$, tick$, simTickService, gameStateData };
  }

  it("initializes only joined players with Pending result", () => {
    const { gameStateData } = createHarness();
    expect(Array.from(gameStateData.scoreData!.keys())).toEqual([1, 2]);
    expect(gameStateData.scoreData!.get(1)?.gameResult).toBe(GameResultStatus.Pending);
    expect(gameStateData.scoreData!.get(2)?.gameResult).toBe(GameResultStatus.Pending);
  });

  it("uses appliedDamage instead of overkill damage and ignores friendly damage dealt", () => {
    const { events, tracker } = createHarness();
    const victim = { owner: 2 };
    const attacker = { owner: 1 };
    const ally = { owner: 2 };

    // 100 requested, 35 actually applied
    events.emit(ProbableWaffleSceneEventName.ScoreDamage, victim, 100, attacker, 35);
    // Friendly self-damage should not inflate damage_dealt
    events.emit(ProbableWaffleSceneEventName.ScoreDamage, victim, 20, ally, 20);

    expect(tracker.getMetric(1, STANDARD_METRICS.DAMAGE_DEALT)).toBe(35);
    expect(tracker.getMetric(2, STANDARD_METRICS.DAMAGE_RECEIVED)).toBe(55);
    expect(tracker.getMetric(2, STANDARD_METRICS.DAMAGE_DEALT)).toBeUndefined();
  });

  it("accumulates fractional healing from ScoreHeal events and rounds on finalizeScores", () => {
    const { events, tracker } = createHarness();
    const target = { owner: 1 };
    const healer = { owner: 1 };

    events.emit(ProbableWaffleSceneEventName.ScoreHeal, target, 0.4, healer);
    events.emit(ProbableWaffleSceneEventName.ScoreHeal, target, 0.4, healer);
    events.emit(ProbableWaffleSceneEventName.ScoreHeal, target, 41.6, healer);
    tracker.finalizeScores();
    expect(tracker.getMetric(1, STANDARD_METRICS.HEALING_DONE)).toBe(42);
  });

  it("tracks food resources and cancels out refund inflation on ScoreResourceRefund", () => {
    const { events, playerChanged$, tracker } = createHarness();

    playerChanged$.next({
      property: "resource.added",
      data: { playerNumber: 1, playerStateData: { resources: { wood: 100, food: 60 } } }
    });
    playerChanged$.next({
      property: "resource.removed",
      data: { playerNumber: 1, playerStateData: { resources: { wood: 50, food: 25 } } }
    });
    // Simulate cancellation refund: resource.added + ScoreResourceRefund
    playerChanged$.next({
      property: "resource.added",
      data: { playerNumber: 1, playerStateData: { resources: { wood: 50, food: 25 } } }
    });
    events.emit(ProbableWaffleSceneEventName.ScoreResourceRefund, 1, { wood: 50, food: 25 });

    expect(tracker.getMetric(1, STANDARD_METRICS.RESOURCES_COLLECTED_WOOD)).toBe(100);
    expect(tracker.getMetric(1, STANDARD_METRICS.RESOURCES_COLLECTED_FOOD)).toBe(60);
    expect(tracker.getMetric(1, STANDARD_METRICS.RESOURCES_SPENT_WOOD)).toBe(0);
    expect(tracker.getMetric(1, STANDARD_METRICS.RESOURCES_SPENT_FOOD)).toBe(0);
  });

  it("captures initial and final snapshots with score and final food resources", () => {
    const { events, simTickService, tracker, gameStateData } = createHarness({ currentTick: 0 });
    events.emit(Phaser.Scenes.Events.POST_UPDATE);
    expect(gameStateData.scoreSnapshots).toHaveLength(1);
    expect(gameStateData.scoreSnapshots![0].playerScores.get(1)?.totalResources).toBe(265);

    simTickService.currentTick = 40;
    events.emit(ProbableWaffleSceneEventName.ScoreUnitProduced, 1);
    tracker.finalizeScores();

    expect(gameStateData.scoreSnapshots).toHaveLength(2);
    expect(gameStateData.scoreData!.get(1)?.metrics[STANDARD_METRICS.FINAL_RESOURCES_FOOD]).toBe(40);
    expect(gameStateData.scoreData!.get(1)?.finalScore).toBe(10);
    expect(gameStateData.scoreSnapshots![1].playerScores.get(1)?.score).toBe(10);
  });

  it("preserves restored scoreData and scoreSnapshots on startup load", () => {
    const restoredScore: PlayerScoreData = {
      playerNumber: 1,
      playerName: "Alice",
      playerType: "Human",
      teamNumber: 1,
      factionType: "humans",
      gameResult: GameResultStatus.Pending,
      eliminated: false,
      finalScore: 0,
      metrics: { [STANDARD_METRICS.UNITS_PRODUCED]: 7 }
    };
    const restoredSnapshots: GameScoreSnapshot[] = [
      {
        timestamp: 5000,
        playerScores: new Map([[1, { unitsCount: 3, buildingsCount: 1, totalResources: 200, armyValue: 30, score: 70 }]])
      }
    ];

    const { tracker, gameStateData } = createHarness({
      startupLoad: true,
      existingScoreData: new Map([[1, restoredScore]]),
      existingSnapshots: restoredSnapshots
    });

    expect(tracker.getMetric(1, STANDARD_METRICS.UNITS_PRODUCED)).toBe(7);
    expect(gameStateData.scoreSnapshots).toHaveLength(1);
    expect(gameStateData.scoreData!.has(2)).toBe(true);
  });
});
