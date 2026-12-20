import type Phaser from "phaser";
import { ObjectNames, OrderType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { ProbableWaffleScene } from "../../../../../core/probable-waffle.scene";
import { getActorComponent } from "../../../../../data/actor-component";
import { AttackComponent } from "../../../../../entity/components/combat/components/attack-component";
import { HealthComponent } from "../../../../../entity/components/combat/components/health-component";
import { weaponDefinitions } from "../../../../../entity/components/combat/weapon-definitions";
import { getSceneService } from "../../../../../world/services/scene-component-helpers";
import { PawnAiController } from "../../../../../prefabs/ai-agents/controller/pawn-ai-controller";
import { captureAiRuntimeCreatedActor } from "../../harness/capture/capture-ai-runtime-created-actor";
import { AiRuntimeCombatCapture } from "../ai-runtime-combat-capture";
import type { AiRuntimeCombatOperation } from "../ai-runtime-combat-operation";

jest.mock("../../../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../../../data/game-object-helper", () => ({ getGameObjectCurrentTile: () => ({ x: 10, y: 10 }) }));
jest.mock("../../../../../data/scene-data", () => ({ isSnapshotApplyInProgress: () => false }));
jest.mock("../../../../../world/services/scene-component-helpers", () => ({ getSceneService: jest.fn() }));
jest.mock("../../../../../library/distance-helper", () => ({ DistanceHelper: { getTileDistanceBetweenGameObjects: () => 1 } }));
jest.mock("../../../../../entity/components/combat/high-ground.helper.ts", () => ({ getHighGroundRangeBonus: () => 0 }));
jest.mock("../../harness/capture/capture-ai-runtime-created-actor", () => ({ captureAiRuntimeCreatedActor: jest.fn() }));

/** Synthetic call-through authorities exercise observer behavior; they do not prove real native combat or timing. */
function fixture(captureCurrentOrder = false) {
  const scene = { sys: { isActive: () => true } } as unknown as ProbableWaffleScene;
  const source = { name: "source", scene } as unknown as Phaser.GameObjects.GameObject;
  const target = { name: "target", scene } as unknown as Phaser.GameObjects.GameObject;
  const attack = {
    remainingCooldown: 0, getAttack: jest.fn(() => weaponDefinitions.TivaraSlingshot),
    useAttack: jest.fn((_target: Phaser.GameObjects.GameObject) => { attack.remainingCooldown = 1000; return "native-return"; })
  };
  jest.mocked(getActorComponent).mockImplementation((actor, component) =>
    (actor === source && component === AttackComponent ? attack : undefined) as never);
  jest.mocked(getSceneService).mockReturnValue({ currentTick: 20 } as never);
  jest.mocked(captureAiRuntimeCreatedActor).mockImplementation((actor) => ({
    actorId: actor.name, objectName: actor.name, canonicalObjectName: ObjectNames.TivaraMacemanMale,
    playerNumber: actor === source ? 2 : 1, active: true, alive: true, finished: true, indexed: true
  }));
  const operations: AiRuntimeCombatOperation[] = [], lose = jest.fn();
  const append = jest.fn((_owner: number, operation: AiRuntimeCombatOperation) => operations.push(operation));
  const capture = new AiRuntimeCombatCapture(scene, append, lose, captureCurrentOrder);
  return { source, target, attack, operations, lose, append, capture };
}

describe("explicit native combat observer", () => {
  beforeEach(() => jest.clearAllMocks());

  it("installs once, preserves native return values and fences retained wrappers after disposal", () => {
    const f = fixture(), original = f.attack.useAttack;
    f.capture.watch(f.source);
    f.capture.watch(f.source);
    const retained = f.attack.useAttack;
    expect(f.attack.useAttack(f.target)).toBe("native-return");
    expect(original).toHaveBeenCalledTimes(1);
    expect(f.operations.map((operation) => operation.kind)).toEqual(["attack_requested", "attack_committed"]);
    expect(f.operations[0]).not.toHaveProperty("currentOrder");
    f.capture.dispose();
    f.capture.dispose();
    expect(f.attack.useAttack).toBe(original);
    f.attack.remainingCooldown = 0;
    expect(retained(f.target)).toBe("native-return");
    expect(f.operations).toHaveLength(2);
  });

  it("samples a detached current attack order only for the opted-in combat capture", () => {
    const f = fixture(true);
    const commandContext = {
      execution: { source: "ai", commandId: "attack-1" }, playerNumber: 2, actorIds: ["source"]
    };
    const order = { orderType: OrderType.Attack, data: { targetGameObject: f.target, commandContext } };
    jest.mocked(getActorComponent).mockImplementation((actor, component) =>
      (actor === f.source && component === AttackComponent ? f.attack
        : actor === f.source && component === PawnAiController
          ? { blackboard: { getCurrentOrder: () => order } } : undefined) as never);
    f.capture.watch(f.source);
    expect(f.attack.useAttack(f.target)).toBe("native-return");
    commandContext.actorIds.push("later-mutation");
    expect(f.operations[0]).toMatchObject({ kind: "attack_requested", currentOrder: {
      orderType: OrderType.Attack, targetsAttack: true,
      commandContext: { execution: { source: "ai", commandId: "attack-1" }, actorIds: ["source"] }
    } });
    expect(f.operations[1]).toMatchObject({ kind: "attack_committed", currentOrder: {
      targetsAttack: true, commandContext: { actorIds: ["source"] }
    } });
    f.capture.dispose();
  });

  it("records unavailable and unrelated current orders without manufacturing attack attribution", () => {
    const missing = fixture(true);
    missing.capture.watch(missing.source);
    expect(missing.attack.useAttack(missing.target)).toBe("native-return");
    expect(missing.operations[0]).toMatchObject({ kind: "attack_requested", currentOrder: null });
    missing.capture.dispose();
    const other = fixture(true);
    const order = { orderType: OrderType.Attack, data: { targetGameObject: other.source } };
    jest.mocked(getActorComponent).mockImplementation((actor, component) =>
      (actor === other.source && component === AttackComponent ? other.attack
        : actor === other.source && component === PawnAiController
          ? { blackboard: { getCurrentOrder: () => order } } : undefined) as never);
    other.capture.watch(other.source);
    expect(other.attack.useAttack(other.target)).toBe("native-return");
    expect(other.operations[0]).toMatchObject({ currentOrder: { targetsAttack: false, commandContext: null } });
    other.capture.dispose();
  });

  it("keeps the native attack when the opt-in current-order reader fails", () => {
    const f = fixture(true), original = f.attack.useAttack;
    jest.mocked(getActorComponent).mockImplementation((actor, component) =>
      (actor === f.source && component === AttackComponent ? f.attack
        : actor === f.source && component === PawnAiController
          ? { blackboard: { getCurrentOrder: () => { throw new Error("order unavailable"); } } } : undefined) as never);
    f.capture.watch(f.source);
    expect(f.attack.useAttack(f.target)).toBe("native-return");
    expect(original).toHaveBeenCalledTimes(1);
    expect(f.operations).toEqual([]);
    expect(f.lose).toHaveBeenCalledWith("combat_attack_start_reader_failed");
    f.capture.dispose();
  });

  it("does not replace another owner's later hook during cleanup", () => {
    const f = fixture();
    f.capture.watch(f.source);
    const later = jest.fn((_target: Phaser.GameObjects.GameObject) => "later-owner");
    f.attack.useAttack = later;
    f.capture.dispose();
    expect(f.attack.useAttack).toBe(later);
  });

  it("fences a retained actor wrapper after unwatch while the root capture remains active", () => {
    const f = fixture(), original = f.attack.useAttack;
    f.capture.watch(f.source);
    const retained = f.attack.useAttack;
    f.capture.unwatch(f.source);
    expect(f.attack.useAttack).toBe(original);
    expect(retained(f.target)).toBe("native-return");
    expect(f.operations).toHaveLength(0);
    f.capture.dispose();
  });

  it("cannot suppress an actual attack when the diagnostic append fails", () => {
    const f = fixture(), original = f.attack.useAttack;
    f.append.mockImplementation(() => { throw new Error("diagnostic-only failure"); });
    f.capture.watch(f.source);
    expect(f.attack.useAttack(f.target)).toBe("native-return");
    expect(original).toHaveBeenCalledTimes(1);
    expect(f.lose).toHaveBeenCalledWith("combat_operation_append_failed");
    f.capture.dispose();
  });

  it("preserves the original thrown value and never claims a committed attack after native rejection", () => {
    const f = fixture(), error = new Error("native failure");
    f.attack.useAttack.mockImplementation(() => { throw error; });
    f.capture.watch(f.source);
    expect(() => f.attack.useAttack(f.target)).toThrow(error);
    expect(f.operations.map((operation) => operation.kind)).toEqual(["attack_requested"]);
    f.capture.dispose();
  });

  it("does not record an attack request or commit during cooldown", () => {
    const f = fixture();
    f.attack.remainingCooldown = 500;
    f.attack.useAttack.mockImplementation(() => "cooldown-return");
    f.capture.watch(f.source);
    expect(f.attack.useAttack(f.target)).toBe("cooldown-return");
    expect(f.operations).toEqual([]);
    f.capture.dispose();
  });

  it("records real health increases from direct spell or status healing and restores the hook", () => {
    const f = fixture();
    const health = {
      healthComponentData: { health: 40 },
      heal: jest.fn((amount: number) => { health.healthComponentData.health = Math.min(50, health.healthComponentData.health + amount); })
    };
    jest.mocked(getActorComponent).mockImplementation((actor, component) =>
      (actor === f.source && component === HealthComponent ? health : undefined) as never);
    const original = health.heal;
    f.capture.watch(f.source);
    health.heal(5);
    expect(f.operations).toEqual([expect.objectContaining({ kind: "health_healed", beforeHealth: 40, afterHealth: 45 })]);
    health.heal(5);
    health.heal(5);
    expect(f.operations).toHaveLength(2);
    f.capture.dispose();
    expect(health.heal).toBe(original);
  });
});
