import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { validAiRuntimePresetEvents } from "../validate-ai-runtime-preset-events";

it("H-05 accepts only a pinned opposing target and owned original attacker for loss staging", () => {
  const owners = new Map<string, number | null>([["fighter", 2], ["target", 1], ["other", 1]]);
  const names = new Map<string, string>([["fighter", ObjectNames.TivaraMacemanMale],
    ["target", ObjectNames.WorkMill], ["other", ObjectNames.WorkMill]]);
  const event = { id: "original-target-loss", tick: 20, kind: "destroy_owned_actor", owner: 1,
    objectName: ObjectNames.WorkMill, fixtureActorId: "target", attackTrigger: { attackerFixtureActorId: "fighter" } };
  expect(validAiRuntimePresetEvents([event], owners, names)).toBe(true);
  expect(validAiRuntimePresetEvents([{ ...event, attackTrigger: { attackerFixtureActorId: "other" } }], owners, names)).toBe(false);
  expect(validAiRuntimePresetEvents([{ ...event, fixtureActorId: undefined }], owners, names)).toBe(false);
  expect(validAiRuntimePresetEvents([{ ...event, owner: 2 }], owners, names)).toBe(false);
  expect(validAiRuntimePresetEvents([{ ...event, attackTrigger: { attackerFixtureActorId: "fighter", extra: true } }], owners, names)).toBe(false);
});

it("H-01 recovery-triggered removal requires distinct owned fighter, pinned door and opposing objective", () => {
  const owners = new Map<string, number | null>([["fighter", 2], ["door", 2], ["objective", 1]]);
  const names = new Map<string, string>([["fighter", ObjectNames.TivaraMacemanMale], ["door", ObjectNames.Wall],
    ["objective", ObjectNames.WorkMill]]);
  const event = { id: "open-recovery-door", tick: 20, kind: "destroy_owned_actor", owner: 2,
    objectName: ObjectNames.Wall, fixtureActorId: "door",
    recoveryTrigger: { actorFixtureActorId: "fighter", targetFixtureActorId: "objective" } };
  expect(validAiRuntimePresetEvents([event], owners, names)).toBe(true);
  expect(validAiRuntimePresetEvents([{ ...event, recoveryTrigger: { ...event.recoveryTrigger, actorFixtureActorId: "objective" } }], owners, names)).toBe(false);
  expect(validAiRuntimePresetEvents([{ ...event, recoveryTrigger: { ...event.recoveryTrigger, targetFixtureActorId: "door" } }], owners, names)).toBe(false);
  expect(validAiRuntimePresetEvents([{ ...event, attackTrigger: { attackerFixtureActorId: "fighter" } }], owners, names)).toBe(false);
});
