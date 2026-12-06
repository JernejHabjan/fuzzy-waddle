import { expect, test } from "@playwright/test";
import type { AiRuntimeProductionFact } from "@fuzzy-waddle/probable-waffle-phaser/player/ai-controller/test-support/production/lifecycle/ai-runtime-production-fact";
import { nativePresetControlSucceeded, nativeUnloadedFrameTick } from "./skirmish-ai-native-mission-evidence";
import type { nativeScenarioContext } from "../../contracts/skirmish-ai-native-scenario-context";

function unloadControl(kind: "applied" | "completed" | "rejected", reason: string) {
  return {
    kind: "preset_control",
    control: {
      id: "raid-unload",
      phase: "applied",
      command: { execution: { commandId: "unload-1" } },
      outcomes: [{ commandId: "unload-1", kind, reason }]
    }
  } as unknown as Extract<AiRuntimeProductionFact, { kind: "preset_control" }>;
}

test("native unload accepts completed application and rejects dispatch-only outcomes", () => {
  expect(nativePresetControlSucceeded(unloadControl("completed", "applied"), "raid-unload")).toBe(true);
  expect(nativePresetControlSucceeded(unloadControl("applied", "applied"), "raid-unload")).toBe(true);
  expect(nativePresetControlSucceeded(unloadControl("rejected", "invalid_target"), "raid-unload")).toBe(false);
  expect(nativePresetControlSucceeded(unloadControl("completed", "applied"), "escort-unload")).toBe(false);
});


test("raid landing observes every original living passenger ashore only after unload application", () => {
  const frame = (tick: number, containerId: string | null = null, passengerId = "raider") => ({
    tick, tacticalBoundary: { actors: [
      { identity: { actorId: "boat" }, passengerIds: [] },
      { identity: { actorId: passengerId, alive: true, active: true }, containerId, tile: { x: 28, y: 17 } }
    ] }
  });
  type Frames = ReturnType<typeof nativeScenarioContext>["frames"];
  const frames = [frame(21), frame(19)] as unknown as Frames;
  expect(nativeUnloadedFrameTick(frames, "boat", ["raider"], [20], 18, 17)).toBe(21);
  expect(nativeUnloadedFrameTick([frame(19)] as unknown as Frames, "boat", ["raider"], [20], 18, 17)).toBeUndefined();
  expect(nativeUnloadedFrameTick([frame(21, "boat")] as unknown as Frames, "boat", ["raider"], [20], 18, 17)).toBeUndefined();
  expect(nativeUnloadedFrameTick([frame(21, null, "other")] as unknown as Frames, "boat", ["raider"], [20], 18, 17)).toBeUndefined();
  expect(nativeUnloadedFrameTick(frames, "boat", ["raider", "missing"], [20], 18, 17)).toBeUndefined();
  expect(nativeUnloadedFrameTick(frames, "boat", ["raider", "raider"], [20], 18, 17)).toBeUndefined();
  expect(nativeUnloadedFrameTick(frames, "boat", ["raider"], [], 18, 17)).toBeUndefined();
});
