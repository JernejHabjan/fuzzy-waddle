import { expect, test } from "@playwright/test";
import { originalDefenseActorsMatch } from "./skirmish-ai-runtime-preset-evaluation";

test("DOMAIN-06 credits only uniquely bound original defenders and flyers", () => {
  const roles = { defender: "d1", reserve: "d2", flyer: "f1" };
  const defenders = ["defender", "reserve"], targets = ["flyer"];
  expect(originalDefenseActorsMatch(roles, defenders, targets, "d1", "f1")).toBe(true);
  expect(originalDefenseActorsMatch(roles, defenders, targets, "replacement", "f1")).toBe(false);
  expect(originalDefenseActorsMatch(roles, defenders, targets, "d1", "replacement")).toBe(false);
  expect(originalDefenseActorsMatch({ defender: "d1", flyer: "f1" }, defenders, targets, "d1", "f1")).toBe(false);
  expect(originalDefenseActorsMatch({ ...roles, reserve: "d1" }, defenders, targets, "d1", "f1")).toBe(false);
  expect(originalDefenseActorsMatch(roles, [], targets, "d1", "f1")).toBe(false);
});
