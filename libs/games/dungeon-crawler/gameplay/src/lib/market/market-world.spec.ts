import { marketErrand, marketGuide } from "./market-errand";
import { addMarketFlag, newMarketSave } from "./market-save";
import { entryPoint, marketRooms, marketSpotVisible, roomWalkable } from "./market-world";
import { point } from "./market-world-types";

describe("Market rooms", () => {
  const save = newMarketSave();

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

  it("uses a safe room entrance when a checkpoint names an inherited property", () => {
    expect(entryPoint(marketRooms.inn, "constructor")).toEqual(point(5, 8));
    expect(entryPoint(marketRooms.inn, "__proto__")).toEqual(point(5, 8));
  });
});
