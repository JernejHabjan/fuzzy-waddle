import {
  findDrawbridgeSlotAtTile,
  getDrawbridgeSideSlots,
  resolveDrawbridgeFrameIndex,
  resolveDrawbridgeSnapTarget,
  type DrawbridgeCandidateGate
} from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/drawbridge-attachment";

describe("drawbridge-attachment helpers", () => {
  it("computes doorway-adjacent front and back slots for all 4 gate orientations", () => {
    const unmirrored = getDrawbridgeSideSlots({ x: 10, y: 10 }, "bottomRight");
    expect(unmirrored).toEqual([
      { side: "front", tile: { x: 11, y: 10 }, mirrored: false, orientation: "bottomRight" },
      { side: "back", tile: { x: 9, y: 10 }, mirrored: false, orientation: "bottomRight" }
    ]);

    const topLeft = getDrawbridgeSideSlots({ x: 10, y: 10 }, "topLeft");
    expect(topLeft.map((s) => s.tile)).toEqual([
      { x: 11, y: 10 },
      { x: 9, y: 10 }
    ]);

    const mirrored = getDrawbridgeSideSlots({ x: 10, y: 10 }, "topRight");
    expect(mirrored).toEqual([
      { side: "front", tile: { x: 10, y: 11 }, mirrored: true, orientation: "topRight" },
      { side: "back", tile: { x: 10, y: 9 }, mirrored: true, orientation: "topRight" }
    ]);

    const bottomLeft = getDrawbridgeSideSlots({ x: 10, y: 10 }, "bottomLeft");
    expect(bottomLeft.map((s) => s.tile)).toEqual([
      { x: 10, y: 11 },
      { x: 10, y: 9 }
    ]);
  });

  it("matches valid side tiles and rejects center or pillar tiles", () => {
    expect(findDrawbridgeSlotAtTile({ x: 5, y: 5 }, "bottomRight", { x: 6, y: 5 })?.side).toBe("front");
    expect(findDrawbridgeSlotAtTile({ x: 5, y: 5 }, "bottomRight", { x: 4, y: 5 })?.side).toBe("back");
    expect(findDrawbridgeSlotAtTile({ x: 5, y: 5 }, "bottomRight", { x: 5, y: 5 })).toBeUndefined();
    expect(findDrawbridgeSlotAtTile({ x: 5, y: 5 }, "bottomRight", { x: 5, y: 6 })).toBeUndefined();
  });

  it("snaps to the nearest free gate side within radius and skips gates that already have a drawbridge", () => {
    const candidates: DrawbridgeCandidateGate[] = [
      { actorId: "gate-occupied", centerTile: { x: 5, y: 5 }, orientation: "bottomRight", hasAttachedDrawbridge: true },
      { actorId: "gate-free", centerTile: { x: 7, y: 5 }, orientation: "bottomRight", hasAttachedDrawbridge: false }
    ];

    const snapped = resolveDrawbridgeSnapTarget({ x: 6, y: 5 }, candidates, 2);
    expect(snapped).toEqual({
      gateActorId: "gate-free",
      slot: { side: "back", tile: { x: 6, y: 5 }, mirrored: false, orientation: "bottomRight" },
      distanceSq: 0
    });

    // Pointer too far away -> no snap
    expect(resolveDrawbridgeSnapTarget({ x: 20, y: 20 }, candidates, 2)).toBeUndefined();
  });

  it("maps gate state and transition progress onto frames 1..5", () => {
    expect(resolveDrawbridgeFrameIndex("open", 0)).toBe(1);
    expect(resolveDrawbridgeFrameIndex("open", 1)).toBe(1);
    expect(resolveDrawbridgeFrameIndex("closed", 0)).toBe(5);
    expect(resolveDrawbridgeFrameIndex("closing", 0)).toBe(1);
    expect(resolveDrawbridgeFrameIndex("closing", 0.25)).toBe(2);
    expect(resolveDrawbridgeFrameIndex("closing", 0.5)).toBe(3);
    expect(resolveDrawbridgeFrameIndex("closing", 0.75)).toBe(4);
    expect(resolveDrawbridgeFrameIndex("closing", 1)).toBe(5);
    expect(resolveDrawbridgeFrameIndex("opening", 0.5)).toBe(3);
  });
});
