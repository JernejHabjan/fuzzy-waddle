import { EventEmitter } from "node:events";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import type { ProbableWaffleScene } from "../../../../../../core/probable-waffle.scene";
import { getActorComponent } from "../../../../../../data/actor-component";
import { getPlayer } from "../../../../../../data/scene-data";
import { getPwActorDefinition } from "../../../../../../prefabs/definitions/actor-definitions";
import { getSceneService } from "../../../../../../world/services/scene-component-helpers";
import { CONSTRUCTION_AUTHORITY_EVENT } from "../../../../../../entity/components/construction/construction-authority-event";
import type { AiRuntimePresetWorld } from "../../../presets/setup/ai-runtime-preset-world";
import { createAiRuntimePaidNeighborGate } from "../ai-runtime-paid-neighbor-gate";

jest.mock("../../../../../../data/actor-component", () => ({ getActorComponent: jest.fn() }));
jest.mock("../../../../../../data/scene-data", () => ({ getPlayer: jest.fn() }));
jest.mock("../../../../../../prefabs/definitions/actor-definitions", () => ({ getPwActorDefinition: jest.fn() }));
jest.mock("../../../../../../world/services/scene-component-helpers", () => ({ getSceneService: jest.fn() }));

function fixture() {
  const events = new EventEmitter(), game = {}, bank = { food: 0, wood: 250, stone: 50, minerals: 0 };
  const scene = { events, game } as unknown as ProbableWaffleScene;
  const site = { scene, active: true, name: ObjectNames.Olival };
  const host = { game, presetApplication: { createdActorIds: { "paid-neighbor-site": "site:original" } } };
  const previous = Object.getOwnPropertyDescriptor(window, "__fuzzyWaddleAiRuntimeBrowserTest");
  Object.defineProperty(window, "__fuzzyWaddleAiRuntimeBrowserTest", { configurable: true, value: host });
  jest.mocked(getActorComponent).mockReturnValue({ id: "site:original" } as never);
  jest.mocked(getPlayer).mockReturnValue({ getResources: () => bank } as never);
  jest.mocked(getPwActorDefinition).mockReturnValue({ components: { productionCost: { resources: { wood: 100 } } } } as never);
  jest.mocked(getSceneService).mockReturnValue({ currentTick: 5 } as never);
  const preset = { stagedPaidNeighbor: { fixtureActorId: "paid-neighbor-site", deadlineTick: 10 },
    resourceStarts: [{ playerNumber: 2, amounts: bank }] } as unknown as AiRuntimePresetWorld;
  const event = { kind: "resource", operation: "start_charge", site, ownerArgument: 2, status: "returned",
    balanceMatches: true, callbackCount: 1, nestedEmission: false, snapshotRestoreInProgress: false,
    configuredCost: { wood: 100 }, requested: { wood: 100 } };
  const gate = createAiRuntimePaidNeighborGate(scene, preset);
  const cleanup = () => {
    events.emit("shutdown");
    if (previous) Object.defineProperty(window, "__fuzzyWaddleAiRuntimeBrowserTest", previous);
    else Reflect.deleteProperty(window, "__fuzzyWaddleAiRuntimeBrowserTest");
  };
  return { events, gate, event, cleanup };
}

it("H-12 delays AI until the original neighbor's exact native charge leaves the contested bank", () => {
  const f = fixture();
  try {
    expect(f.gate(4)).toBe(true);
    f.events.emit(CONSTRUCTION_AUTHORITY_EVENT, f.event);
    expect(f.gate(5)).toBe(false);
    f.events.emit(CONSTRUCTION_AUTHORITY_EVENT, f.event);
    expect(() => f.gate(6)).toThrow("runtime_paid_neighbor_invalid_charge");
  } finally { f.cleanup(); }
});

it("H-12 refuses an incorrect neighbor charge or an expired staging deadline", () => {
  const incorrect = fixture();
  try {
    incorrect.events.emit(CONSTRUCTION_AUTHORITY_EVENT, { ...incorrect.event, requested: { wood: 99 } });
    expect(() => incorrect.gate(5)).toThrow("runtime_paid_neighbor_invalid_charge");
  } finally { incorrect.cleanup(); }
  const missing = fixture();
  try {
    expect(missing.gate(10)).toBe(true);
    expect(() => missing.gate(11)).toThrow("runtime_paid_neighbor_deadline_missed");
  } finally { missing.cleanup(); }
});
