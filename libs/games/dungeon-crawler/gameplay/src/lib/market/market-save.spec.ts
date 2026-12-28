import { addMarketFlag, decodeMarketSave, newMarketSave } from "./market-save";

describe("Market checkpoint", () => {
  it("round trips a progressed checkpoint and leaves combat state to the room", () => {
    const save = newMarketSave();
    save.chapter = "dispatch";
    save.choices = { snack: "pepper-toast", charm: "dodge", till: "fed", nib: "signs", wick: "loaf" };
    save.safe = { room: "registry", entry: "stacks" };
    save.statues = [0, 3, 1];
    save.visited.push("village", "reading", "stacks", "registry");
    save.doors.push("east-gate", "stacks-registry");
    save.settings.music = false;
    for (const key of ["receipt", "bookmark", "poster", "gate-open", "tutorial-done"] as const)
      addMarketFlag(save, key);
    addMarketFlag(save, "receipt");
    const restored = decodeMarketSave(JSON.parse(JSON.stringify(save)));
    expect(restored).toEqual(save);
    expect(restored?.flags.filter((value) => value === "receipt")).toHaveLength(1);
    expect(restored).not.toHaveProperty("hearts");
  });

  it("normalizes malformed optional fields and rejects unknown save versions", () => {
    expect(decodeMarketSave({ version: 2, chapter: "festival" })).toBeNull();
    expect(decodeMarketSave({ version: 1, chapter: "free-play" })).toBeNull();
    const decoded = decodeMarketSave({
      version: 1,
      chapter: "library",
      safe: { room: "nowhere", entry: "a" },
      flags: ["recipe", "recipe", "unknown"],
      choices: { snack: 9, charm: "swing", wick: "something else" },
      statues: [-1, 2, 4],
      settings: { music: false, effects: "off" }
    });
    expect(decoded).toMatchObject({
      flags: ["recipe"],
      choices: { charm: "swing" },
      safe: { room: "inn", entry: "bed" },
      statues: [3, 2, 1],
      settings: { music: false, effects: true }
    });
  });
});
