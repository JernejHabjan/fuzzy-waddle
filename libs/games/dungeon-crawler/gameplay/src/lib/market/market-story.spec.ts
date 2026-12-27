import { MarketCombat } from "./market-combat";
import { addMarketFlag, decodeMarketSave, newMarketSave } from "./market-save";
import { marketStory, recordClear } from "./market-story";
import type { MarketDialogue, MarketStoryContext } from "./market-story-types";
import { marketRooms } from "./market-world";

function harness(initial = newMarketSave()) {
  let dialogue: MarketDialogue | undefined;
  const ctx: MarketStoryContext = {
    save: initial,
    say: (speaker, pages, options) => {
      dialogue = { speaker, pages, options };
    },
    changed: jest.fn(),
    restock: jest.fn(),
    snack: jest.fn(),
    refreshEncounter: jest.fn(),
    enterWell: jest.fn(),
    practice: jest.fn(),
    fauneDuel: jest.fn()
  };
  return {
    ctx,
    use: (spot: string) => marketStory[spot]?.(ctx),
    choose: (label: string) => {
      const option = dialogue?.options?.find((item) => item.label === label);
      if (!option) throw new Error(`Choice "${label}" unavailable in "${dialogue?.speaker}".`);
      option.run();
    }
  };
}

describe("Market story", () => {
  it("keeps the vault quest optional and resumes from a cleared vault checkpoint", () => {
    const game = harness();
    game.ctx.save.chapter = "dispatch";
    const vault = marketRooms["lamp-vault"];
    const entrance = marketRooms["under-market"].spots.find(({ id }) => id === "square-vault")?.door;
    expect(entrance?.locked?.(game.ctx.save)).toContain("Wick");
    game.use("wick-vault");
    expect(entrance?.locked?.(game.ctx.save)).toContain("Wick");
    game.choose("Help relight the vault");
    expect(entrance?.locked?.(game.ctx.save)).toBeUndefined();
    const combat = new MarketCombat();
    const encounter = vault.encounter?.(game.ctx.save) ?? null;
    combat.enter(encounter, "story");
    expect(combat.enemies.filter(({ kind }) => kind === "lizard")).toHaveLength(2);
    combat.enter(encounter, "normal");
    expect(combat.enemies).toHaveLength(3);
    expect(combat.enemies.filter(({ kind }) => kind === "lizard")).toHaveLength(3);
    combat.enter(encounter, "hard");
    expect(combat.enemies.filter(({ kind }) => kind === "lizard")).toHaveLength(4);
    game.use("vault-west-lamp");
    expect(game.ctx.save.flags).not.toContain("vault-west-lamp");
    recordClear(game.ctx.save, vault.id, { type: "clear", x: 0, y: 0 });
    game.use("vault-west-lamp");
    game.use("vault-heart");
    expect(game.ctx.save.flags).not.toContain("vault-heart");
    game.ctx.save.safe = { room: vault.id, entry: "square" };
    const restored = decodeMarketSave(JSON.parse(JSON.stringify(game.ctx.save)));
    if (!restored) throw new Error("Missing vault checkpoint");
    expect(restored.safe).toEqual({ room: vault.id, entry: "square" });
    expect(restored.flags).toContain("vault-west-lamp");
    expect(vault.encounter?.(restored)).toBeNull();
    const resumed = harness(restored);
    resumed.use("vault-east-lamp");
    resumed.use("vault-heart");
    resumed.use("wick-vault");
    resumed.use("wick-vault");
    expect(resumed.ctx.save.flags.filter((flag) => flag === "vault-reward")).toHaveLength(1);
    expect(resumed.ctx.restock).toHaveBeenCalledTimes(1);
    expect(resumed.ctx.save.chapter).toBe("dispatch");
  });

  it("unlocks Faune’s separate night-shift duel after the vault reward and allows rematches", () => {
    const game = harness();
    game.ctx.save.chapter = "festival";
    game.use("landing-scout");
    expect(game.ctx.fauneDuel).not.toHaveBeenCalled();

    addMarketFlag(game.ctx.save, "vault-reward");
    game.use("landing-scout");
    game.choose("Accept Faune’s trial");
    expect(game.ctx.fauneDuel).toHaveBeenCalledTimes(1);

    addMarketFlag(game.ctx.save, "faune-duel-won");
    const restored = decodeMarketSave(JSON.parse(JSON.stringify(game.ctx.save)));
    expect(restored?.flags).toContain("faune-duel-won");
    const rematch = harness(restored!);
    rematch.use("landing-scout");
    rematch.choose("Spar with Faune again");
    expect(rematch.ctx.fauneDuel).toHaveBeenCalledTimes(1);
  });

  it.each(["fed", "barrels"] as const)("returns the bakery after resolving Till via %s", (resolution) => {
    const first = harness();
    first.use("bea");
    first.choose("Take the loaf");
    first.use("well");
    first.choose("Read the receipt");
    first.use("bare-patch");
    first.use("flour-slime");
    expect(first.ctx.save.chapter).toBe("pantry");
    if (resolution === "fed") {
      first.use("sample");
      first.use("till");
      first.choose("Feed Till");
    } else {
      first.use("till");
      first.choose("Offer a sturdier snack");
      recordClear(first.ctx.save, "checkout", { type: "clear", x: 0, y: 0 });
    }
    const beforeHandIn = decodeMarketSave(JSON.parse(JSON.stringify(first.ctx.save)));
    if (!beforeHandIn) throw new Error("Missing checkpoint");
    const resumed = harness(beforeHandIn);
    resumed.use("receipt");
    resumed.use("bea");
    resumed.choose("Return the receipt");
    const finished = decodeMarketSave(JSON.parse(JSON.stringify(resumed.ctx.save)));
    expect(finished).toMatchObject({ chapter: "library", choices: { till: resolution, charm: "swing" } });
    expect(
      marketRooms.village.spots.find((spot) => spot.id === "east-gate")?.door?.locked?.(resumed.ctx.save)
    ).toBeUndefined();
    expect(resumed.ctx.save.doors.filter((door) => door === "receipt-taken")).toHaveLength(1);
  });

  it("opens the registry from the quiet stacks and opens both routes through the Common", () => {
    const game = harness();
    game.ctx.save.chapter = "library";
    const side = marketRooms.stacks.spots.find((spot) => spot.id === "stacks-registry");
    expect(side?.door?.locked?.(game.ctx.save)).toContain("bookmark");
    game.use("bookmark");
    expect(side?.door?.locked?.(game.ctx.save)).toBeUndefined();
    game.use("statue-0");
    for (let turn = 0; turn < 3; turn++) game.use("statue-1");
    game.use("registry-book");
    game.choose("Take the poster and address");
    game.choose("Invite Dot upstairs");
    expect(game.ctx.save.chapter).toBe("dispatch");
    expect(game.ctx.save.flags).toEqual(expect.arrayContaining(["bookmark", "poster", "gate-open", "dot-invited"]));
    game.use("well");
    game.choose("Descend");
    expect(game.ctx.enterWell).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["Mushroom Common", "festival-up", "common", "One loaf at a time", false],
    ["Underground guest tables", "festival-down", "guest-tables", "Teach the shops to walk home", true]
  ] as const)("brings back the parcel counter and records the ending at %s", (venue, event, saved, choice, stall) => {
    const game = harness();
    game.ctx.save.chapter = "dispatch";
    addMarketFlag(game.ctx.save, "poster");
    recordClear(game.ctx.save, "dispatch", { type: "clear", x: 0, y: 0 });
    game.use("wick");
    game.choose(choice);
    game.use("bram-rest");
    game.choose(venue);
    game.use(event);
    game.use(event);
    expect(game.ctx.save.choices.venue).toBe(saved);
    expect(game.ctx.save.flags).toEqual(
      expect.arrayContaining(["dispatch-cleared", "parcels", "festival-first-delivery"])
    );
    expect(game.ctx.save.flags.includes("festival-stall")).toBe(stall);
    expect(game.ctx.save.flags.filter((value) => value === "festival-first-delivery")).toHaveLength(1);
  });
});
