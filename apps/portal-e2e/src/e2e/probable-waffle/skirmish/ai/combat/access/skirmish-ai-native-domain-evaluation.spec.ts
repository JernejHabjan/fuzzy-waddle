import { expect, test } from "@playwright/test";
import { nativeDomainMissionTargetsActor, nativeDomainPaidOutputOrdered } from "./skirmish-ai-native-domain-evaluation";

test("credits a paid domain effect on a candidate considered by its compatible attack mission", () => {
  const target = { actorId: "enemy-core", evidenceId: "evidence:enemy-core" };

  expect(
    nativeDomainMissionTargetsActor(
      { role: "attack", domain: "air", actorIds: ["paid-owl"], objectiveId: "hypothesis:evidence:enemy-core" },
      target,
      "air",
      "paid-owl"
    )
  ).toBe(true);
  expect(
    nativeDomainMissionTargetsActor(
      { role: "reserve", domain: "air", actorIds: ["paid-owl"], objectiveId: "enemy-core" },
      target,
      "air",
      "paid-owl"
    )
  ).toBe(false);
  expect(
    nativeDomainMissionTargetsActor(
      {
        role: "attack",
        domain: "air",
        actorIds: ["paid-owl"],
        objectiveId: "committed-core"
      },
      target,
      "air",
      "paid-owl",
      { targetActorId: "committed-core", alternatives: [{ targetActorId: "enemy-core" }] }
    )
  ).toBe(true);
  expect(
    nativeDomainMissionTargetsActor(
      { role: "attack", domain: "ground", actorIds: ["paid-owl"], objectiveId: "enemy-core" },
      target,
      "air",
      "paid-owl"
    )
  ).toBe(false);
});

test("DOMAIN-02/05 requires payment before the original output even within a tick", () => {
  const output = (chargeTick: number, chargeSequence: number, outputTick: number, outputSequence: number) => ({
    charge: { tick: chargeTick, sequence: chargeSequence }, fact: { tick: outputTick, sequence: outputSequence }
  }) as Parameters<typeof nativeDomainPaidOutputOrdered>[0];
  expect(nativeDomainPaidOutputOrdered(output(10, 4, 10, 5))).toBe(true);
  expect(nativeDomainPaidOutputOrdered(output(9, 4, 10, 5))).toBe(true);
  expect(nativeDomainPaidOutputOrdered(output(10, 5, 10, 4))).toBe(false);
  expect(nativeDomainPaidOutputOrdered(output(11, 4, 10, 5))).toBe(false);
});
