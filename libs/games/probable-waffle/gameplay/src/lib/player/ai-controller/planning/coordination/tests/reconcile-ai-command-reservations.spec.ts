import type { AiCommandOutcome } from "../../../contracts/commands/ai-command-contracts";
import { aiDeadline } from "../../../contracts/ai-core-types";
import type { AiReservation } from "../../../contracts/execution/ai-dependency-contracts";
import { reconcileAiCommandReservations } from "../reconcile-ai-command-reservations";

describe("reconcileAiCommandReservations", () => {
  const reservations: AiReservation[] = [
    {
      claimId: "food-labor:claim:13:0" as AiReservation["claimId"],
      subjectKey: "actor:worker-1",
      ownerPlanId: "plan:opening" as AiReservation["ownerPlanId"],
      state: { kind: "provisional", expiresAt: aiDeadline(240) },
      prerequisites: [],
      createdTick: 80
    },
    {
      claimId: "food-labor:claim:13:0:effect" as AiReservation["claimId"],
      subjectKey: "effect:food-labor:effect:13:0",
      ownerPlanId: "plan:opening" as AiReservation["ownerPlanId"],
      state: { kind: "provisional", expiresAt: aiDeadline(240) },
      prerequisites: [],
      createdTick: 80
    }
  ];
  const outcome = (kind: AiCommandOutcome["kind"], tick: number): AiCommandOutcome =>
    ({
      kind,
      tick,
      identity: {
        matchId: "match" as AiCommandOutcome["identity"]["matchId"],
        authorityEpoch: 1,
        playerNumber: 2,
        sequence: 17,
        commandId: "command:gather-1" as AiCommandOutcome["identity"]["commandId"],
        effectId: "effect:food-labor:effect:13:0" as AiCommandOutcome["identity"]["effectId"],
        intentId: "intent:food-labor:intent:13:0" as AiCommandOutcome["identity"]["intentId"]
      },
      ...(kind === "applied" ? { worldLinkIds: [] } : {}),
      ...(kind === "active" ? { actorIds: ["worker-1"] } : {}),
      ...(kind === "completed" ? { resultingActorIds: [] } : {}),
      ...(kind === "failed" || kind === "rejected" || kind === "cancelled" ? { reason: "native failure" } : {})
    }) as AiCommandOutcome;

  it("keeps every accepted intent claim dispatched until its terminal receipt arrives", () => {
    const dispatched = reconcileAiCommandReservations(reservations, [outcome("dispatched", 80)]);
    expect(dispatched.map((reservation) => reservation.state)).toEqual([
      { kind: "dispatched", commandId: "command:gather-1" },
      { kind: "dispatched", commandId: "command:gather-1" }
    ]);

    const stillOwned = reconcileAiCommandReservations(dispatched, []);
    expect(stillOwned).toEqual(dispatched);

    expect(reconcileAiCommandReservations(stillOwned, [outcome("failed", 88)])).toEqual([]);
  });

  it("transitions and releases stage14 adaptation bundles whose claimId starts with claim:", () => {
    const stage14Reservations: AiReservation[] = [
      {
        claimId: "claim:stage14:research:1:0" as AiReservation["claimId"],
        subjectKey: "production:sim-b077bc1e:0",
        ownerPlanId: "plan:opening" as AiReservation["ownerPlanId"],
        state: { kind: "provisional", expiresAt: aiDeadline(204) },
        prerequisites: [],
        createdTick: 4
      },
      {
        claimId: "claim:stage14:research:1:0:food" as AiReservation["claimId"],
        subjectKey: "resource:food",
        ownerPlanId: "plan:opening" as AiReservation["ownerPlanId"],
        state: { kind: "provisional", expiresAt: aiDeadline(204) },
        prerequisites: [],
        createdTick: 4
      },
      {
        claimId: "claim:stage14:research:1:0:effect" as AiReservation["claimId"],
        subjectKey: "effect:effect:stage14:research:1:0",
        ownerPlanId: "plan:opening" as AiReservation["ownerPlanId"],
        state: { kind: "provisional", expiresAt: aiDeadline(204) },
        prerequisites: [],
        createdTick: 4
      }
    ];
    const stage14Outcome = (kind: AiCommandOutcome["kind"], tick: number): AiCommandOutcome =>
      ({
        ...outcome(kind, tick),
        identity: {
          ...outcome(kind, tick).identity,
          commandId: "command:research-1" as AiCommandOutcome["identity"]["commandId"],
          effectId: "stage14:research:1:0" as AiCommandOutcome["identity"]["effectId"],
          intentId: "stage14:research:1:0" as AiCommandOutcome["identity"]["intentId"]
        }
      }) as AiCommandOutcome;

    const dispatched = reconcileAiCommandReservations(stage14Reservations, [stage14Outcome("dispatched", 4)]);
    expect(dispatched.map((reservation) => reservation.state)).toEqual([
      { kind: "dispatched", commandId: "command:research-1" },
      { kind: "dispatched", commandId: "command:research-1" },
      { kind: "dispatched", commandId: "command:research-1" }
    ]);

    expect(reconcileAiCommandReservations(dispatched, [stage14Outcome("completed", 23)])).toEqual([]);
  });
});
