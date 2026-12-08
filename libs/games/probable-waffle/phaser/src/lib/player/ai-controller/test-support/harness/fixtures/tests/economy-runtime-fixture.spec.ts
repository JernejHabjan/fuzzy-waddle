import { validAiRuntimeSourceStocks } from "../../../economy/setup/ai-runtime-source-stocks";

describe("nearly depleted source setup bounds", () => {
  it("rejects unknown, duplicate, negative, fractional and excess stocks", () => {
    const ids = new Set(["source"]);
    expect(validAiRuntimeSourceStocks([{ fixtureActorId: "source", amount: 3 }], ids)).toBe(true);
    for (const value of [
      [{ fixtureActorId: "missing", amount: 3 }],
      [{ fixtureActorId: "source", amount: -1 }],
      [{ fixtureActorId: "source", amount: 0.5 }],
      [{ fixtureActorId: "source", amount: 100001 }],
      [
        { fixtureActorId: "source", amount: 3 },
        { fixtureActorId: "source", amount: 3 }
      ]
    ]) {
      expect(validAiRuntimeSourceStocks(value, ids)).toBe(false);
    }
  });
});
