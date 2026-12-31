import { DamageType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { TrapDefinition } from "./trap-definition";
import { TrapStateMachine } from "./trap-state-machine";

const DEFAULT_TRAP_DEFINITION: TrapDefinition = {
  damage: 80,
  damageType: DamageType.Physical,
  extendedDurationMs: 2500
};

describe("TrapStateMachine", () => {
  it("starts armed and concealed from enemies", () => {
    const machine = new TrapStateMachine(DEFAULT_TRAP_DEFINITION);

    expect(machine.getState()).toBe("armed");
    expect(machine.isConcealedFromEnemies()).toBe(true);
    expect(machine.getTriggeredElapsedMs()).toBe(0);
  });

  it("stays armed when no valid target is on the trap", () => {
    const machine = new TrapStateMachine(DEFAULT_TRAP_DEFINITION);

    const result = machine.step(100, false);

    expect(result).toEqual({
      stateChanged: false,
      triggeredNow: false,
      expiredNow: false
    });
    expect(machine.getState()).toBe("armed");
    expect(machine.isConcealedFromEnemies()).toBe(true);
  });

  it("triggers immediately when an enemy ground unit steps on it and reveals itself", () => {
    const machine = new TrapStateMachine(DEFAULT_TRAP_DEFINITION);

    const result = machine.step(100, true);

    expect(result).toEqual({
      stateChanged: true,
      triggeredNow: true,
      expiredNow: false
    });
    expect(machine.getState()).toBe("triggered");
    expect(machine.isConcealedFromEnemies()).toBe(false);
    expect(machine.getTriggeredElapsedMs()).toBe(0);
  });

  it("stays triggered for extendedDurationMs without re-triggering, then expires", () => {
    const machine = new TrapStateMachine(DEFAULT_TRAP_DEFINITION);
    machine.step(100, true);

    const midResult = machine.step(1200, true);
    expect(midResult).toEqual({
      stateChanged: false,
      triggeredNow: false,
      expiredNow: false
    });
    expect(machine.getState()).toBe("triggered");
    expect(machine.getTriggeredElapsedMs()).toBe(1200);

    const nearEnd = machine.step(1299, false);
    expect(nearEnd.expiredNow).toBe(false);
    expect(machine.getState()).toBe("triggered");

    const expireResult = machine.step(1, false);
    expect(expireResult).toEqual({
      stateChanged: true,
      triggeredNow: false,
      expiredNow: true
    });
    expect(machine.getState()).toBe("expired");
    expect(machine.getTriggeredElapsedMs()).toBe(2500);

    const afterExpire = machine.step(500, true);
    expect(afterExpire).toEqual({
      stateChanged: false,
      triggeredNow: false,
      expiredNow: false
    });
    expect(machine.getState()).toBe("expired");
  });

  it("expires immediately on trigger when extendedDurationMs is zero", () => {
    const machine = new TrapStateMachine({
      ...DEFAULT_TRAP_DEFINITION,
      extendedDurationMs: 0
    });

    const result = machine.step(50, true);

    expect(result).toEqual({
      stateChanged: true,
      triggeredNow: true,
      expiredNow: true
    });
    expect(machine.getState()).toBe("expired");
  });

  it("melts armed ice after consecutive snowless time, with snow resetting the grace period", () => {
    const machine = new TrapStateMachine({ ...DEFAULT_TRAP_DEFINITION, snowMeltGraceMs: 2000 });

    machine.step(1500, false, false);
    expect(machine.getData().snowlessElapsedMs).toBe(1500);
    machine.step(50, false, true);
    expect(machine.getData().snowlessElapsedMs).toBeUndefined();
    expect(machine.step(1950, false, false).expiredNow).toBe(false);
    expect(machine.step(50, true, false)).toEqual({ stateChanged: true, triggeredNow: false, expiredNow: true });
  });

  it("keeps triggered ice for the full linger even after snow recedes", () => {
    const machine = new TrapStateMachine({ ...DEFAULT_TRAP_DEFINITION, snowMeltGraceMs: 2000 });

    machine.step(50, true, true);
    expect(machine.step(2000, false, false).expiredNow).toBe(false);
    expect(machine.step(500, false, false).expiredNow).toBe(true);
  });

  it("does not melt spike traps on nonsnow terrain", () => {
    const machine = new TrapStateMachine(DEFAULT_TRAP_DEFINITION);

    machine.step(5000, false, false);
    expect(machine.getState()).toBe("armed");
  });

  it("round-trips save/load state through getData and setData", () => {
    const original = new TrapStateMachine(DEFAULT_TRAP_DEFINITION);
    original.step(50, true);
    original.step(900, false);

    const snapshot = original.getData();
    const restored = new TrapStateMachine(DEFAULT_TRAP_DEFINITION);
    restored.setData(snapshot);

    expect(restored.getState()).toBe("triggered");
    expect(restored.getTriggeredElapsedMs()).toBe(900);
    expect(restored.isConcealedFromEnemies()).toBe(false);

    const next = restored.step(1600, false);
    expect(next.expiredNow).toBe(true);
    expect(restored.getState()).toBe("expired");
  });
});
