import { marketErrand, marketGuide, marketVaultAvailable, marketVaultErrand } from "./market-errand";
import { inside } from "./market-combat-geometry";
import { drawMarketPocketMap, marketMapPosition } from "./market-pocket-map";
import { addMarketFlag, newMarketSave } from "./market-save";
import { fauneDuelEncounter } from "./market-vault";
import { entryPoint, marketRooms, marketSpotVisible, roomWalkable } from "./market-world";
import { point } from "./market-world-types";

describe("Market rooms", () => {
  const save = newMarketSave();

  it("blocks paths through the lamp vault walls and surrounding void", () => {
    const vault = marketRooms["lamp-vault"];
    expect(roomWalkable(vault, save, point(9.5, 6.5))).toBe(false);
    expect(roomWalkable(vault, save, point(27.5, 8.5))).toBe(false);
    expect(roomWalkable(vault, save, point(9.5, 9.5))).toBe(true);
    expect(roomWalkable(vault, save, point(15.5, 4.5))).toBe(false);
    expect(roomWalkable(vault, save, point(15.5, 5.5))).toBe(true);
    for (const spot of vault.spots.filter(({ id }) => id !== "vault-heart")) {
      expect(roomWalkable(vault, save, spot.at)).toBe(true);
    }
    const vaultFight = vault.encounter?.(save);
    expect(vaultFight).not.toBeNull();
    for (const encounter of [vaultFight!, fauneDuelEncounter]) {
      for (const enemy of encounter.enemies) {
        expect(inside(enemy, encounter.bounds)).toBe(true);
        expect(roomWalkable(vault, save, enemy)).toBe(true);
      }
    }
  });

  it("spawns every reciprocal door at a walkable named entrance", () => {
    for (const room of Object.values(marketRooms)) {
      for (const spot of room.spots) {
        if (!spot.door) continue;
        const target = marketRooms[spot.door.room];
        expect(Object.hasOwn(target.entries, spot.door.entry)).toBe(true);
        const opened = newMarketSave();
        addMarketFlag(opened, "gate-open");
        expect(roomWalkable(target, opened, entryPoint(target, spot.door.entry))).toBe(true);
      }
    }
  });

  it("keeps the south loop open while both northern approaches require the registry", () => {
    const village = marketRooms.village;
    for (const tile of [
      point(18, 49),
      point(18, 50.5),
      point(40, 50.5),
      point(62, 50.5),
      point(66, 30),
      point(14, 15.6)
    ]) {
      expect(roomWalkable(village, save, tile)).toBe(true);
    }
    expect(roomWalkable(village, save, point(40, 8))).toBe(false);
    const restored = newMarketSave();
    addMarketFlag(restored, "gate-open");
    expect(roomWalkable(village, restored, point(40, 8))).toBe(true);
  });

  it("blocks the width and depth of buildings and the well while leaving their approaches open", () => {
    const village = marketRooms.village;
    expect(roomWalkable(village, save, point(19.35, 47.15))).toBe(false);
    expect(roomWalkable(village, save, point(18, 46.6))).toBe(false);
    expect(roomWalkable(village, save, point(18, 49.5))).toBe(true);
    expect(roomWalkable(village, save, point(40, 30))).toBe(false);
    expect(roomWalkable(village, save, point(40, 31))).toBe(true);
  });

  it("removes the bakery footprint when the stall vanishes", () => {
    const inspected = newMarketSave();
    inspected.chapter = "inspect";
    expect(roomWalkable(marketRooms.village, save, point(32, 35.5))).toBe(false);
    expect(roomWalkable(marketRooms.village, inspected, point(32, 35.5))).toBe(true);
  });

  it("keeps a walkable approach inside interaction range of entrances and furnishings", () => {
    const approaches = [
      [marketRooms.village, "inn-door", point(18, 49.5)],
      [marketRooms.village, "study-door", point(62, 49.5)],
      [marketRooms.village, "old-steps", point(14, 15.2)],
      [marketRooms.village, "east-gate", point(66, 15.2)],
      [marketRooms.village, "well", point(40, 31)],
      [marketRooms.inn, "bed", point(5, 7.7)],
      [marketRooms.study, "charms", point(8.3, 6.7)],
      [marketRooms.pantry, "pantry-up", point(7.5, 12.5)],
      [marketRooms.reading, "reading-stacks", point(2.5, 7)]
    ] as const;
    for (const [room, id, player] of approaches) {
      const spot = room.spots.find((candidate) => candidate.id === id);
      expect(spot && roomWalkable(room, save, player)).toBe(true);
      expect(spot && Math.hypot(spot.at.x - player.x, spot.at.y - player.y)).toBeLessThan(spot?.range ?? 25);
    }
  });

  it("projects authored paths and positions to the room's full dimensions", () => {
    const village = marketRooms.village;
    expect(marketMapPosition(village, point(40, 30))).toEqual({ x: 50, y: 50 });
    expect(drawMarketPocketMap(village, save, point(40, 30))).toContain('viewBox="0 0 1280 960"');
    expect(drawMarketPocketMap(village, save, point(40, 30))).toContain('cx="640" cy="480"');
    expect(drawMarketPocketMap(village, save)).toContain('x="192" y="192" width="80" height="320" rx="19"');
    const opened = newMarketSave();
    addMarketFlag(opened, "gate-open");
    expect(drawMarketPocketMap(village, opened)).not.toContain('width="1312"');
  });

  it("shows a real exit from the inn and a pin after the first delivery", () => {
    expect(marketGuide("inn", save, undefined, marketErrand(save, "inn"))).toEqual(point(9, 10.5));
    const inspected = newMarketSave();
    inspected.chapter = "inspect";
    expect(marketGuide("village", inspected, "study", marketErrand(inspected, "village"))).toEqual(point(62, 49));
    const barePatch = marketRooms.village.spots.find((spot) => spot.id === "bare-patch");
    expect(barePatch && marketSpotVisible(marketRooms.village, barePatch, inspected)).toBe(true);
  });

  it("ignores an unreachable Common pin until the registry opens the north paths", () => {
    const closed = newMarketSave();
    closed.chapter = "library";
    const goal = marketErrand(closed, "village");
    expect(marketGuide("village", closed, "common", goal)).toEqual(point(66, 14));
    addMarketFlag(closed, "gate-open");
    expect(marketGuide("village", closed, "common", goal)).toEqual(point(40, 8));
  });

  it("guides the vault quest from the festival to Wick, through the vault and back", () => {
    const festival = newMarketSave();
    festival.chapter = "festival";
    festival.flags.push("poster");
    expect(marketVaultErrand(festival, "village")).toBeUndefined();
    addMarketFlag(festival, "festival-first-delivery");
    expect(marketVaultAvailable(festival)).toBe(true);
    const offer = marketVaultErrand(festival, "village")!;
    expect(marketGuide("village", festival, undefined, offer)).toEqual(point(40, 30));
    expect(marketGuide("landing", festival, undefined, offer)).toEqual(point(9, 1.5));
    addMarketFlag(festival, "vault-commission");
    expect(marketVaultAvailable(festival)).toBe(false);
    const accepted = marketVaultErrand(festival, "under-market")!;
    expect(marketGuide("under-market", festival, undefined, accepted)).toEqual(point(4, 1.7));
    addMarketFlag(festival, "vault-cleared");
    expect(marketVaultErrand(festival, "lamp-vault")?.label).toBe("Relight the west lamp");
    addMarketFlag(festival, "vault-heart");
    expect(marketVaultErrand(festival, "lamp-vault")?.label).toBe("Return the heart to Wick");
    addMarketFlag(festival, "vault-reward");
    expect(marketVaultErrand(festival, "under-market")).toBeUndefined();
  });

  it("uses a safe room entrance when a checkpoint names an inherited property", () => {
    expect(entryPoint(marketRooms.inn, "constructor")).toEqual(point(5, 8));
    expect(entryPoint(marketRooms.inn, "__proto__")).toEqual(point(5, 8));
  });
});
