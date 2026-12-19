import { GateStateMachine } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/gate-state-machine";
import {
  getGateFootprintOffsets,
  getGatePillarOffsets,
  getGateSpriteSwingSide,
  getNextGateOrientation,
  isGateOrientationMirrored
} from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/gate-footprint";
import type { GateDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/gate-definition";

const DEFAULT_GATE_DEF: GateDefinition = {
  detectRadiusTiles: 4,
  reopenDelayMs: 15000,
  transitionDurationMs: 500,
  defaultOrientation: "topLeft"
};

describe("GateStateMachine", () => {
  it("starts open in auto mode and is passable", () => {
    const machine = new GateStateMachine(DEFAULT_GATE_DEF);

    expect(machine.getState()).toBe("open");
    expect(machine.getControlMode()).toBe("auto");
    expect(machine.isPassable()).toBe(true);
  });

  it("closes immediately on enemy approach, blocks right away, and finishes closing in 500ms", () => {
    const machine = new GateStateMachine(DEFAULT_GATE_DEF);

    const startClose = machine.step(100, true);
    expect(startClose).toEqual({ stateChanged: true, passabilityChanged: true, closedNow: true });
    expect(machine.getState()).toBe("closing");
    expect(machine.isPassable()).toBe(false);

    const midClose = machine.step(300, true);
    expect(midClose).toEqual({ stateChanged: false, passabilityChanged: false, closedNow: false });
    expect(machine.getState()).toBe("closing");

    const finishClose = machine.step(100, true);
    expect(finishClose).toEqual({ stateChanged: true, passabilityChanged: false, closedNow: false });
    expect(machine.getState()).toBe("closed");
    expect(machine.isPassable()).toBe(false);
  });

  it("reopens 15s after enemies leave and finishes opening in 500ms", () => {
    const machine = new GateStateMachine(DEFAULT_GATE_DEF);
    machine.step(500, true);
    expect(machine.getState()).toBe("closed");

    // 14.9s without enemy — still closed
    machine.step(14900, false);
    expect(machine.getState()).toBe("closed");

    // Reaches 15s -> enters opening
    const startOpen = machine.step(100, false);
    expect(startOpen.stateChanged).toBe(true);
    expect(machine.getState()).toBe("opening");
    expect(machine.isPassable()).toBe(false);

    // Full 500ms opening transition completes
    const finishOpen = machine.step(500, false);
    expect(finishOpen).toEqual({ stateChanged: true, passabilityChanged: true, closedNow: false });
    expect(machine.getState()).toBe("open");
    expect(machine.isPassable()).toBe(true);
  });

  it("resets reopen timer when an enemy re-enters detection range", () => {
    const machine = new GateStateMachine(DEFAULT_GATE_DEF);
    machine.step(500, true);
    expect(machine.getState()).toBe("closed");

    machine.step(10000, false);
    // Enemy returns -> timer resets
    machine.step(100, true);
    machine.step(14000, false);
    expect(machine.getState()).toBe("closed");

    machine.step(1000, false);
    expect(machine.getState()).toBe("opening");
  });

  it("manual open overrides enemy auto-close until switched back", () => {
    const machine = new GateStateMachine(DEFAULT_GATE_DEF);
    machine.applyCommand("open");
    expect(machine.getControlMode()).toBe("manualOpen");

    machine.step(1000, true);
    expect(machine.getState()).toBe("open");
    expect(machine.isPassable()).toBe(true);

    // Switching back to auto closes when enemy is present
    machine.applyCommand("auto");
    const closeResult = machine.step(500, true);
    expect(closeResult.closedNow).toBe(true);
    expect(machine.getState()).toBe("closed");
  });

  it("manual close stays closed even after 15s with no enemies", () => {
    const machine = new GateStateMachine(DEFAULT_GATE_DEF);
    const toggleResult = machine.applyCommand("toggle");
    expect(toggleResult.closedNow).toBe(true);
    expect(machine.getControlMode()).toBe("manualClosed");

    machine.step(500, false);
    expect(machine.getState()).toBe("closed");

    machine.step(30000, false);
    expect(machine.getState()).toBe("closed");
    expect(machine.isPassable()).toBe(false);

    // Toggling again opens manually
    machine.applyCommand("toggle");
    expect(machine.getControlMode()).toBe("manualOpen");
    expect(machine.getState()).toBe("opening");
    machine.step(500, true);
    expect(machine.getState()).toBe("open");
  });

  it("serializes and restores full gate state via getData/setData", () => {
    const original = new GateStateMachine(DEFAULT_GATE_DEF);
    original.setOrientation("topRight");
    original.step(500, true);
    original.step(7000, false);

    const snapshot = original.getData();
    const restored = new GateStateMachine(DEFAULT_GATE_DEF);
    restored.setData(snapshot);

    expect(restored.getOrientation()).toBe("topRight");
    expect(restored.getState()).toBe("closed");
    expect(restored.getControlMode()).toBe("auto");

    // Only 8s left to reach 15s reopen delay
    restored.step(8000, false);
    expect(restored.getState()).toBe("opening");
  });

  it("reports normalized transition progress from 0 (open) to 1 (closed)", () => {
    const machine = new GateStateMachine(DEFAULT_GATE_DEF);
    expect(machine.getTransitionProgress()).toBe(0);

    machine.step(250, true);
    expect(machine.getState()).toBe("closing");
    expect(machine.getTransitionProgress()).toBeCloseTo(0.5);

    machine.step(250, true);
    expect(machine.getState()).toBe("closed");
    expect(machine.getTransitionProgress()).toBe(1);

    machine.applyCommand("open");
    machine.step(250, false);
    expect(machine.getState()).toBe("opening");
    expect(machine.getTransitionProgress()).toBeCloseTo(0.5);

    machine.step(250, false);
    expect(machine.getState()).toBe("open");
    expect(machine.getTransitionProgress()).toBe(0);
  });
});

describe("gate-footprint helpers", () => {
  it("cycles through all 4 orientations and maps mirroring/footprint axes accurately", () => {
    expect(getNextGateOrientation("topLeft")).toBe("bottomRight");
    expect(getNextGateOrientation("bottomRight")).toBe("topRight");
    expect(getNextGateOrientation("topRight")).toBe("bottomLeft");
    expect(getNextGateOrientation("bottomLeft")).toBe("topLeft");

    expect(isGateOrientationMirrored("topLeft")).toBe(false);
    expect(isGateOrientationMirrored("bottomRight")).toBe(false);
    expect(isGateOrientationMirrored("topRight")).toBe(true);
    expect(isGateOrientationMirrored("bottomLeft")).toBe(true);

    expect(getGateSpriteSwingSide("topLeft")).toBe("topLeft");
    expect(getGateSpriteSwingSide("topRight")).toBe("topLeft");
    expect(getGateSpriteSwingSide("bottomRight")).toBe("bottomRight");
    expect(getGateSpriteSwingSide("bottomLeft")).toBe("bottomRight");

    expect(getGateFootprintOffsets("topLeft")).toEqual([
      { x: 0, y: -1 },
      { x: 0, y: 0 },
      { x: 0, y: 1 }
    ]);
    expect(getGateFootprintOffsets("topRight")).toEqual([
      { x: -1, y: 0 },
      { x: 0, y: 0 },
      { x: 1, y: 0 }
    ]);
    expect(getGatePillarOffsets("topLeft")).toEqual([
      { x: 0, y: -1 },
      { x: 0, y: 1 }
    ]);
    expect(getGatePillarOffsets("bottomLeft")).toEqual([
      { x: -1, y: 0 },
      { x: 1, y: 0 }
    ]);
  });
});
