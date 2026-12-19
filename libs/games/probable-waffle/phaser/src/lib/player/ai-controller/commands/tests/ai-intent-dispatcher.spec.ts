import { castTargetObjectId } from "../ai-intent-dispatcher";

describe("AI cast command targeting", () => {
  it("uses actor identity only for actor-target spells", () => {
    expect(castTargetObjectId({ targeting: { mode: "unit" } }, "wounded-ally")).toBe("wounded-ally");
    expect(castTargetObjectId({ targeting: { mode: "unit" } }, null)).toBeUndefined();
    expect(castTargetObjectId({ targeting: { mode: "circle" } }, "wounded-ally")).toBeUndefined();
    expect(castTargetObjectId({ targeting: { mode: "circle" } }, undefined)).toBeUndefined();
  });
});
