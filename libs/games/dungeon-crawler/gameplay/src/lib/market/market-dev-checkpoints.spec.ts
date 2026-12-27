import { marketDevCheckpoints } from "./market-dev-checkpoints";
import { marketVaultAvailable } from "./market-errand";
import { newMarketSave } from "./market-save";
import { entryPoint, marketRooms, roomWalkable } from "./market-world";

describe("Market developer checkpoints", () => {
  const settings = { ...newMarketSave().settings, difficulty: "hard" as const };

  it.each(marketDevCheckpoints)("$label has a walkable named entrance", ({ create }) => {
    const save = create(settings);
    const room = marketRooms[save.safe.room];
    expect(Object.hasOwn(room.entries, save.safe.entry)).toBe(true);
    expect(roomWalkable(room, save, entryPoint(room, save.safe.entry))).toBe(true);
  });

  it("keeps the vault offer, fight and lamp puzzle in distinct playable states", () => {
    const checkpoints = new Map(marketDevCheckpoints.map(({ label, create }) => [label, create(settings)]));
    const offer = checkpoints.get("Wick’s vault offer")!;
    const fight = checkpoints.get("Lamp Vault fight")!;
    const puzzle = checkpoints.get("Lamp Vault puzzle")!;
    const trial = checkpoints.get("Faune’s night-shift trial")!;
    const vault = marketRooms["lamp-vault"];
    expect(marketVaultAvailable(offer)).toBe(true);
    expect(vault.encounter?.(fight)?.enemies.length).toBeGreaterThan(0);
    expect(vault.encounter?.(puzzle)).toBeNull();
    expect(puzzle.flags).not.toContain("vault-west-lamp");
    expect(puzzle.flags).not.toContain("vault-east-lamp");
    expect(trial.safe).toEqual({ room: "landing", entry: "square" });
    expect(trial.flags).toContain("vault-reward");
    expect(trial.flags).not.toContain("faune-duel-won");
    fight.settings.difficulty = "story";
    expect(puzzle.settings.difficulty).toBe("hard");
    expect(settings.difficulty).toBe("hard");
  });
});
