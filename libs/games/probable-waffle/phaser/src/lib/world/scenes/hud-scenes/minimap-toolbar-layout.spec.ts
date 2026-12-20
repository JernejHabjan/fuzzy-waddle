import { computeMinimapToolbarPositions } from "./minimap-toolbar-layout";

const frame = { left: 0, right: 442, top: 650 };
const speed = { width: 172, height: 28 };
const workers = { width: 42, height: 30 };
const wideButton = { width: 52, height: 31 };

describe("computeMinimapToolbarPositions", () => {
  it("aligns controls by their measured bottom edges above the frame", () => {
    const layout = computeMinimapToolbarPositions({ frame, left: [speed, workers], right: [wideButton, wideButton] });
    expect(layout.left).toEqual([
      { x: 6, y: 616 },
      { x: 184, y: 614 }
    ]);
    expect(layout.right).toEqual([
      { x: 384, y: 613 },
      { x: 326, y: 613 }
    ]);
    expect(layout.top).toBe(613);
  });

  it("moves left controls to a second row when the visible groups would collide", () => {
    const layout = computeMinimapToolbarPositions({
      frame: { left: 0, right: 237, top: 500 },
      left: [
        { width: 121, height: 21 },
        { width: 30, height: 21 }
      ],
      right: Array.from({ length: 3 }, () => ({ width: 36, height: 22 }))
    });
    expect(layout.left).toEqual([
      { x: 6, y: 445 },
      { x: 133, y: 445 }
    ]);
    expect(layout.right).toEqual([
      { x: 195, y: 472 },
      { x: 153, y: 472 },
      { x: 111, y: 472 }
    ]);
  });

  it("packs the remaining right-side control at the edge and reserves no empty row", () => {
    expect(computeMinimapToolbarPositions({ frame, left: [], right: [wideButton] })).toEqual({
      left: [],
      right: [{ x: 384, y: 613 }],
      top: 613
    });
    expect(computeMinimapToolbarPositions({ frame, left: [], right: [] }).top).toBe(frame.top);
  });
});
