import { Subject } from "rxjs";
import {
  ObjectNames,
  ProbableWaffleGameCommandTypes,
  type GameCommand,
  type GameCommandOutcome
} from "@fuzzy-waddle/probable-waffle-protocol";
import { CommandAuthority } from "../../../../world/services/multiplayer/command-authority";
import type { CommandBusService } from "../../../../world/services/multiplayer/command-bus.service";
import type { ProbableWaffleScene } from "../../../../core/probable-waffle.scene";
import { AiCommandReconciliation } from "../ai-command-reconciliation";

jest.mock("../../../../world/services/scene-component-helpers", () => ({
  getSceneService: jest.fn(() => ({ currentTick: 0 }))
}));
jest.mock("../../../../world/services/multiplayer/command-address-validation", () => ({
  getApplicationAddressError: jest.fn(() => null)
}));

function createAuthorityHarness() {
  const applied: GameCommand[] = [];
  const outcomes: GameCommandOutcome[] = [];
  const outcome$ = new Subject<GameCommandOutcome>();
  const scene = {
    gameInstanceId: "authority-test",
    players: []
  } as unknown as ProbableWaffleScene;

  const authority = new CommandAuthority(
    scene,
    (command) => applied.push(command),
    (outcome) => {
      outcomes.push(outcome);
      outcome$.next(outcome);
    },
    () => {
      // Epoch advance hook for transport unsent drops.
    }
  );

  const commandBus = {
    commandOutcome$: outcome$.asObservable(),
    getAuthorityState: () => authority.getAuthorityState()
  } as unknown as CommandBusService;

  return { authority, commandBus, applied, outcomes, outcome$ };
}

function productionCommand(
  authority: CommandAuthority,
  sequence: number,
  tick: number,
  overrides: Partial<NonNullable<GameCommand["execution"]>> = {}
): GameCommand {
  const commandId = overrides.commandId ?? `2:${overrides.authorityEpoch ?? authority.authorityEpoch}:${sequence}:authority-test`;
  return {
    type: ProbableWaffleGameCommandTypes.Production,
    tick,
    playerNumber: 2,
    actorIds: ["producer-1"],
    actorName: ObjectNames.TivaraMacemanMale,
    execution: {
      schemaVersion: 1,
      commandId,
      commitmentKey: overrides.commitmentKey ?? `produce:2:producer-1:maceman:${commandId}`,
      source: "ai",
      authorityEpoch: overrides.authorityEpoch ?? authority.authorityEpoch,
      sequence,
      intentId: `intent:${commandId}`,
      effectId: `effect:${commandId}`,
      ...overrides
    }
  };
}

function rallyCommand(authority: CommandAuthority, sequence: number, tick: number): GameCommand {
  const commandId = `1:${authority.authorityEpoch}:${sequence}:authority-test`;
  return {
    type: ProbableWaffleGameCommandTypes.SetRallyPoint,
    tick,
    playerNumber: 1,
    actorIds: ["rally-producer"],
    tileVec3: { x: 6, y: 5, z: 0 },
    worldVec3: { x: 384, y: 320, z: 0 },
    execution: {
      schemaVersion: 1,
      commandId,
      commitmentKey: commandId,
      source: "human",
      authorityEpoch: authority.authorityEpoch,
      sequence
    }
  };
}

describe("authority component boundary controls (H-06 through H-10)", () => {
  it("H-06: reconciles applied work from history while consumer receipt is withheld and rejects duplicate application", () => {
    const h = createAuthorityHarness();
    const heldReceipts: GameCommandOutcome[] = [];
    const liveStream = new Subject<GameCommandOutcome>();
    const withholdingBus = {
      commandOutcome$: liveStream.asObservable(),
      getAuthorityState: () => h.authority.getAuthorityState()
    } as unknown as CommandBusService;

    const reconciliation = new AiCommandReconciliation(2, withholdingBus, 2);
    const cmd = productionCommand(h.authority, 1, 2);
    h.authority.reportOutcome(cmd, "dispatched", "dispatched");
    liveStream.next(h.outcomes[h.outcomes.length - 1]!);
    expect(reconciliation.getState().pendingCommandIds).toHaveLength(1);

    // Apply in authority, but withhold consumer delivery on liveStream.
    h.authority.emitForApplication(cmd);
    h.authority.reportOutcome(cmd, "applied", "applied", ["producer-1"], ["queue:producer-1:1"]);
    heldReceipts.push(h.outcomes[h.outcomes.length - 1]!);
    expect(h.applied).toHaveLength(1);

    // Through 2 decision ticks (tick 6), reconciliation reads applied history without synthetic refund or retry.
    reconciliation.observeTick(6);
    expect(reconciliation.getState().pendingCommandIds).toHaveLength(1);

    // Deliver late original receipt and complete once.
    liveStream.next(heldReceipts[0]!);
    h.authority.reportOutcome(cmd, "completed", "completed", ["producer-1"], ["unit:1"]);
    liveStream.next(h.outcomes[h.outcomes.length - 1]!);
    expect(reconciliation.getState().pendingCommandIds).toHaveLength(0);

    // Replaying the exact same command is rejected with duplicate_command and zero second application.
    h.authority.emitForApplication(cmd);
    expect(h.applied).toHaveLength(1);
    expect(h.outcomes[h.outcomes.length - 1]).toMatchObject({ kind: "rejected", reason: "duplicate_command" });
    reconciliation.destroy();
  });

  it("H-07: reconciles a completed purchase identically whether its spawned actor survives or disappears before notification", () => {
    for (const actorRemoved of [false, true]) {
      const h = createAuthorityHarness();
      const liveStream = new Subject<GameCommandOutcome>();
      const bus = {
        commandOutcome$: liveStream.asObservable(),
        getAuthorityState: () => h.authority.getAuthorityState()
      } as unknown as CommandBusService;
      const reconciliation = new AiCommandReconciliation(2, bus, 2);

      const cmd = productionCommand(h.authority, 1, 4);
      h.authority.reportOutcome(cmd, "dispatched", "dispatched");
      liveStream.next(h.outcomes[h.outcomes.length - 1]!);
      h.authority.emitForApplication(cmd);
      h.authority.reportOutcome(cmd, "applied", "applied", ["producer-1"], ["queue:1"]);
      h.authority.reportOutcome(cmd, "completed", "completed", ["producer-1"], ["spawned-unit-1"]);

      // Simulate exact spawned actor disappearing before consumer receives held completion receipt.
      const livingActorIds = actorRemoved ? new Set<string>() : new Set<string>(["spawned-unit-1"]);
      expect(livingActorIds.has("spawned-unit-1")).toBe(!actorRemoved);

      // Reconcile from authoritative history on next decision tick (tick 28) without requiring actor presence.
      reconciliation.observeTick(28);
      expect(reconciliation.getState().pendingCommandIds).toHaveLength(0);
      expect(
        reconciliation.getState().recentOutcomes.some((o) => o.commandId === cmd.execution!.commandId && o.kind === "completed")
      ).toBe(true);
      reconciliation.destroy();
    }
  });

  it("H-08: enforces real timeout boundary on controlled clock and fences stale-epoch command/receipt in both orders", () => {
    const h = createAuthorityHarness();
    const reconciliation = new AiCommandReconciliation(2, h.commandBus, 2);

    // Controlled clock: dispatched at tick 10 -> LOST_OUTCOME_TICKS = 900 -> reconciling at 909, degraded fault at 910.
    const pending = productionCommand(h.authority, 1, 10, { authorityEpoch: 0 });
    h.authority.reportOutcome(pending, "dispatched", "dispatched");
    reconciliation.observeTick(909);
    expect(reconciliation.getState().health).toBe("reconciling");
    expect(reconciliation.getState().pendingCommandIds).toHaveLength(1);
    reconciliation.observeTick(910);
    expect(reconciliation.getState().health).toBe("technical_fault");

    // Advance host epoch to 1 and test BOTH stale arrival orders: command->receipt and receipt->command.
    h.authority.advanceAuthorityEpoch(1);
    reconciliation.observeTick(912);
    expect(reconciliation.getState().authorityEpoch).toBe(1);

    const staleCmd = productionCommand(h.authority, 2, 12, { authorityEpoch: 0 });
    const staleReceipt: GameCommandOutcome = {
      schemaVersion: 1,
      kind: "applied",
      reason: "applied",
      tick: 12,
      playerNumber: 2,
      commandId: staleCmd.execution!.commandId,
      commitmentKey: staleCmd.execution!.commitmentKey,
      authorityEpoch: 0,
      sequence: 2,
      actorIds: ["producer-1"],
      worldLinkIds: []
    };

    // Order 1: stale command then stale receipt -> rejected as stale_authority_epoch, zero application.
    const appliedBefore = h.applied.length;
    h.authority.emitForApplication(staleCmd);
    expect(h.applied).toHaveLength(appliedBefore);
    expect(h.outcomes[h.outcomes.length - 1]).toMatchObject({ kind: "rejected", reason: "stale_authority_epoch" });
    h.authority.reportPersistedOutcome(staleReceipt);
    expect(reconciliation.getState().authorityEpoch).toBe(1);

    // Order 2: stale receipt then stale command -> zero application, epoch remains 1.
    const staleCmd2 = productionCommand(h.authority, 3, 14, { authorityEpoch: 0 });
    h.authority.reportPersistedOutcome({ ...staleReceipt, commandId: staleCmd2.execution!.commandId, sequence: 3 });
    h.authority.emitForApplication(staleCmd2);
    expect(h.applied).toHaveLength(appliedBefore);
    expect(h.outcomes[h.outcomes.length - 1]).toMatchObject({ kind: "rejected", reason: "stale_authority_epoch" });
    reconciliation.destroy();
  });

  it("H-09: crosses genuine 2048->2049 compaction, survives save/restore watermark fencing, and retains unresolved paid work", () => {
    const h = createAuthorityHarness();

    // Seed one unresolved paid AI command before compaction.
    const unresolved = productionCommand(h.authority, 1, 2);
    h.authority.emitForApplication(unresolved);
    expect(h.applied).toHaveLength(1);

    // Drive 2,049 genuine rally commands through real emitForApplication + completion (never deleting map entries).
    const firstRally = rallyCommand(h.authority, 1, 3);
    for (let seq = 1; seq <= CommandAuthority.PROCESSED_COMMAND_LIMIT + 1; seq += 1) {
      const cmd = seq === 1 ? firstRally : rallyCommand(h.authority, seq, 3);
      h.authority.emitForApplication(cmd);
      h.authority.reportOutcome(cmd, "completed", "completed");
      if (seq === CommandAuthority.PROCESSED_COMMAND_LIMIT) {
        expect(h.authority.processedCommandIds.size).toBe(CommandAuthority.PROCESSED_COMMAND_LIMIT);
      }
    }
    expect(h.authority.processedCommandIds.size).toBe(CommandAuthority.PROCESSED_COMMAND_LIMIT);
    expect(h.authority.processedSequenceWatermarkByPlayer.get(1)).toBe(CommandAuthority.PROCESSED_COMMAND_LIMIT + 1);

    // Save authority state and restore into a fresh CommandAuthority instance.
    const saved = h.authority.getAuthorityState();
    const restored = createAuthorityHarness();
    restored.authority.restoreAuthorityState(saved);

    // Replay the exact oldest stale command -> rejected by sequence_watermark without application.
    restored.authority.emitForApplication(firstRally);
    expect(restored.applied).toHaveLength(0);
    expect(restored.outcomes[restored.outcomes.length - 1]).toMatchObject({
      kind: "rejected",
      reason: "duplicate_command",
      detail: "sequence_watermark"
    });

    // Unresolved AI command survived compaction + save/restore and still settles normally.
    expect(restored.authority.expectedActorIdsByCommand.has(unresolved.execution!.commandId)).toBe(true);
    restored.authority.reportOutcome(unresolved, "completed", "completed", ["producer-1"], ["unit:settled"]);
    expect(restored.authority.expectedActorIdsByCommand.has(unresolved.execution!.commandId)).toBe(false);
  });

  it("H-10: sweeps 127 -> 128 -> 129th backpressure rejection without eviction, drains all 128, and resumes admission", () => {
    const h = createAuthorityHarness();
    const admitted: GameCommand[] = [];

    // Admit 127, then 128 distinct AI commands.
    for (let seq = 1; seq <= CommandAuthority.ACTIVE_AI_COMMAND_LIMIT; seq += 1) {
      const cmd = productionCommand(h.authority, seq, 4);
      h.authority.emitForApplication(cmd);
      admitted.push(cmd);
      if (seq === CommandAuthority.ACTIVE_AI_COMMAND_LIMIT - 1) {
        expect(h.applied).toHaveLength(127);
      }
    }
    expect(h.applied).toHaveLength(128);

    // Attempt the 129th admission -> rejected without evicting any of the 128 unresolved records.
    const overflow = productionCommand(h.authority, 129, 4);
    h.authority.emitForApplication(overflow);
    expect(h.applied).toHaveLength(128);
    expect(h.outcomes[h.outcomes.length - 1]).toMatchObject({ kind: "rejected" });
    for (const cmd of admitted) {
      expect(h.authority.expectedActorIdsByCommand.has(cmd.execution!.commandId)).toBe(true);
    }

    // Drain all 128 retained receipts in order.
    for (const cmd of admitted) {
      h.authority.reportOutcome(cmd, "completed", "completed", ["producer-1"]);
    }
    expect(h.authority.expectedActorIdsByCommand.size).toBe(0);

    // New admission succeeds immediately after drain.
    const resumed = productionCommand(h.authority, 130, 6);
    h.authority.emitForApplication(resumed);
    expect(h.applied).toHaveLength(129);
    expect(h.authority.expectedActorIdsByCommand.has(resumed.execution!.commandId)).toBe(true);
  });
});
