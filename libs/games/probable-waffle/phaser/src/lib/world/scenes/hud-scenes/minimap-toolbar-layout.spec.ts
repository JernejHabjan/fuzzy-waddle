import { computeMinimapTopRightToolbarPositions } from "./minimap-toolbar-layout";

describe("computeMinimapTopRightToolbarPositions", () => {
  it("places Chat, Signal, and Flat right-to-left when all three are visible", () => {
    const layout = computeMinimapTopRightToolbarPositions({
      minimapRight: 440,
      topY: 490,
      scale: 1,
      showChat: true,
      showSignal: true,
      showFlatView: true
    });

    expect(layout.chat).toEqual({ x: 380, y: 490, scale: 1 });
    expect(layout.signal).toEqual({ x: 318, y: 490, scale: 1 });
    expect(layout.flatView).toEqual({ x: 256, y: 490, scale: 1 });
  });

  it("slides Flat into Signal's slot when Chat is visible and Signal is hidden", () => {
    const layout = computeMinimapTopRightToolbarPositions({
      minimapRight: 440,
      topY: 490,
      scale: 1,
      showChat: true,
      showSignal: false,
      showFlatView: true
    });

    expect(layout.chat.x).toBe(380);
    expect(layout.flatView.x).toBe(318);
  });

  it("slides Flat into Chat's rightmost slot when both Chat and Signal are hidden (skirmish/campaign/spectator)", () => {
    const layout = computeMinimapTopRightToolbarPositions({
      minimapRight: 440,
      topY: 490,
      scale: 1,
      showChat: false,
      showSignal: false,
      showFlatView: true
    });

    expect(layout.flatView).toEqual({ x: 380, y: 490, scale: 1 });
  });

  it("scales spacing proportionally on narrower viewports", () => {
    const layout = computeMinimapTopRightToolbarPositions({
      minimapRight: 260,
      topY: 510,
      scale: 0.7,
      showChat: true,
      showSignal: true,
      showFlatView: true
    });

    expect(layout.chat).toEqual({ x: 218, y: 510, scale: 0.7 });
    expect(layout.signal).toEqual({ x: 175, y: 510, scale: 0.7 });
    expect(layout.flatView).toEqual({ x: 132, y: 510, scale: 0.7 });
  });
});
