import { getLoadingScreenLayout } from "../loading-screen-layout";

describe("getLoadingScreenLayout", () => {
  it.each([
    [320, 480, true],
    [390, 844, true],
    [667, 375, false],
    [1440, 900, false]
  ])("keeps the map and panel clear of the footer at %sx%s", (width, height, stacked) => {
    const bodyTop = 90;
    const layout = getLoadingScreenLayout(width, height, bodyTop, 0.45);

    expect(layout.stacked).toBe(stacked);
    expect(layout.mapHeight).toBeGreaterThan(0);
    expect(layout.panelHeight).toBeGreaterThan(125);
    expect(layout.panelX + layout.panelWidth).toBeLessThanOrEqual(width);
    expect(layout.panelY + layout.panelHeight).toBeLessThanOrEqual(height - 82);
    if (stacked) {
      expect(layout.panelY).toBeGreaterThan(bodyTop + layout.mapHeight);
    } else {
      expect(layout.panelX).toBeGreaterThan(layout.mapX + layout.mapWidth);
    }
  });
});
