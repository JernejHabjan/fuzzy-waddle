import { requireAiTestEntry } from "@fuzzy-waddle/probable-waffle-gameplay/player/ai-controller/testing/fixtures/coordination/ai-test-fixtures";
import { Subject } from "rxjs";
import {
  ProbableWafflePlayerType,
  ProbableWaffleGameInstanceType,
  type ProbableWaffleGameCommandEvent,
  type GameCommand
} from "@fuzzy-waddle/probable-waffle-protocol";
import { commandBusTestScene } from "./command-bus-test-scene";
import { CommandLockstep } from "../command-lockstep";
import { SimulationTickService } from "../../simulation-tick.service";

function setup(singleHumanSelfHosted = false) {
  const scene = commandBusTestScene();
  for (const player of scene.players) {
    const definition = player.playerController.data.playerDefinition;
    if (!definition) throw new Error("Missing fixture player definition");
    definition.playerType = ProbableWafflePlayerType.Human;
  }
  if (singleHumanSelfHosted) {
    const definition = scene.players[1]?.playerController.data.playerDefinition;
    if (!definition) throw new Error("Missing opponent definition");
    definition.playerType = ProbableWafflePlayerType.AI;
    scene.baseGameData.gameInstance.gameInstanceMetadata.data.type = ProbableWaffleGameInstanceType.SelfHosted;
  }
  scene.baseGameData.user.userId = "ai-2";
  const incoming = new Subject<ProbableWaffleGameCommandEvent>(),
    sent: ProbableWaffleGameCommandEvent[] = [];
  Object.defineProperty(scene.baseGameData, "communicator", {
    value: {
      gameCommandChanged: { on: incoming, sendToServer: (event: ProbableWaffleGameCommandEvent) => sent.push(event) }
    }
  });
  const clock = new SimulationTickService(scene);
  scene.getSceneGameData().services.push(clock);
  const apply = jest.fn<void, [GameCommand, number?]>(),
    record = jest.fn(),
    report = jest.fn(),
    restore = jest.fn();
  const transport = new CommandLockstep(scene, apply, report, record, restore);
  transport.tryInitMultiplayer();
  return { scene, incoming, sent, clock, transport, apply };
}

describe("command relay ownership after extraction", () => {
  it("relays a self-hosted game with one human so a late spectator can mirror it", () => {
    const f = setup(true);
    expect(f.transport.isMultiplayer).toBe(true);
    expect(f.sent.map((event) => event.tick)).toEqual([1, 2]);
    f.transport.destroy();
    f.scene.events.emit("shutdown");
  });
  it("retains live future batches across a snapshot without duplicating its tail", () => {
    const f = setup();
    const command: GameCommand = { type: "CONCEDE", playerNumber: 3, actorIds: [], reason: "live", tick: 5 };
    f.transport.buffer.commit(5, 3, [command]);
    f.transport.buffer.commit(6, 3, [{ ...command, tick: 6 }]);
    f.transport.resetAfterSnapshot(4, [{ tick: 5, playerNumber: 3, commands: [command] }]);
    expect(f.transport.buffer.flush(5)).toEqual([command]);
    expect(f.transport.buffer.flush(6)).toEqual([{ ...command, tick: 6 }]);
    f.transport.destroy();
    f.scene.events.emit("shutdown");
  });
  it("seeds empty startup slots and keeps a gameplay payload gated on its authoritative echo", () => {
    const f = setup();
    expect(f.sent.map((event) => event.tick)).toEqual([1, 2]);
    f.incoming.next({
      gameInstanceId: "authority-test",
      emitterUserId: "remote",
      tick: 2,
      playerNumber: 3,
      commands: []
    });
    expect(f.clock.isPaused).toBe(false);
    const command = { type: "CONCEDE", playerNumber: 2, actorIds: [], reason: "fixture", tick: 3 } as const;
    f.transport.pendingOutbound.set(3, [command]);
    f.clock.currentTick = 1;
    f.clock.tick$.next(1);
    f.clock.currentTick = 2;
    f.clock.tick$.next(2);
    expect(f.apply).not.toHaveBeenCalled();
    const batch = f.sent.find((event) => event.tick === 3);
    if (!batch) throw new Error("Missing sent batch");
    f.incoming.next(batch);
    f.incoming.next({ ...batch, playerNumber: 3, commands: [] });
    f.clock.currentTick = 3;
    f.clock.tick$.next(3);
    expect(f.apply).toHaveBeenCalledWith(command, 0);
    f.transport.destroy();
    f.scene.events.emit("shutdown");
  });
  it("measures only the local relay echo and completes the latency stream on shutdown", () => {
    const f = setup();
    const now = jest.spyOn(Date, "now").mockReturnValue(1500);
    const samples: Array<number | null> = [];
    let completed = false;
    f.transport.roundTripTimeMs$.subscribe({
      next: (value) => samples.push(value),
      complete: () => (completed = true)
    });
    const batch = f.sent[0];
    if (!batch?.transportMeta) throw new Error("Missing transport metadata");
    const echo = { ...batch, transportMeta: { ...batch.transportMeta, clientSentAtWallTimeMs: 1400 } };
    f.incoming.next({ ...echo, playerNumber: 3 });
    expect(samples).toEqual([null]);
    f.incoming.next(echo);
    expect(samples).toEqual([null, 100]);
    f.transport.resetAfterSnapshot(2);
    expect(samples).toEqual([null, 100, null]);
    f.transport.destroy();
    expect(completed).toBe(true);
    f.scene.events.emit("shutdown");
    now.mockRestore();
  });
  it("does not grow the send frontier when a correction repeats", () => {
    const f = setup();
    f.clock.currentTick = 2;
    f.transport.lastSentExecutionTick = 4;
    for (let attempt = 0; attempt < 10; attempt++) {
      f.transport.resetAfterSnapshot(2);
    }
    expect(f.sent.map((event) => event.tick)).toEqual([1, 2]);
    expect(f.transport.lastSentExecutionTick).toBe(4);
    f.transport.destroy();
    f.scene.events.emit("shutdown");
    expect(f.incoming.observers).toHaveLength(0);
    expect(f.transport.diagnostics.stallLogTimer).toBeNull();
  });

  it("only seeds uncovered slots up to the snapshot input horizon", () => {
    const f = setup();
    f.transport.lastSentExecutionTick = 3;
    f.transport.resetAfterSnapshot(2);
    expect(f.sent.map((event) => event.tick)).toEqual([1, 2, 4]);
    expect(f.transport.buffer.hasPlayerCommit(4, 2)).toBe(true);
    f.transport.destroy();
    f.scene.events.emit("shutdown");
  });
});

it("preserves an unsent original identity after snapshot correction without bypassing server echo", () => {
  const f = setup();
  const command: GameCommand = {
    type: "CONCEDE",
    playerNumber: 2,
    actorIds: [],
    reason: "unsent",
    tick: 3,
    execution: {
      schemaVersion: 1,
      commandId: "2:0:4:authority-test",
      commitmentKey: "pending",
      source: "ai",
      authorityEpoch: 0,
      sequence: 4,
      effectId: "effect:pending",
      intentId: "intent:pending"
    }
  };
  f.transport.pendingOutbound.set(3, [command]);
  f.transport.resetAfterSnapshot(2);
  const retained = [...f.transport.pendingOutbound.values()].flat();
  expect(retained).toHaveLength(1);
  expect(requireAiTestEntry(retained, 0).execution).toEqual(command.execution);
  const targetTick = requireAiTestEntry(retained, 0).tick;
  expect(f.transport.buffer.hasPlayerCommit(targetTick, 2)).toBe(false);
  f.clock.currentTick = targetTick - 2;
  f.clock.tick$.next(targetTick - 2);
  expect(f.apply).not.toHaveBeenCalled();
  const sent = f.sent.find((event) => event.tick === targetTick);
  if (!sent) throw new Error("Missing re-timed original batch");
  expect(requireAiTestEntry(sent.commands, 0).execution).toEqual(command.execution);
  f.incoming.next(sent);
  f.incoming.next({ ...sent, playerNumber: 3, commands: [] });
  f.clock.currentTick = targetTick;
  f.clock.tick$.next(targetTick);
  expect(f.apply).toHaveBeenCalledTimes(1);
  f.transport.destroy();
  expect(f.transport.pendingOutbound.size).toBe(0);
  f.transport.tryInitMultiplayer();
  expect(f.incoming.observers).toHaveLength(0);
  f.scene.events.emit("shutdown");
});
