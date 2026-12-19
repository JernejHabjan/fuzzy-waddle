import { computeCampaignCinematicHudLayout } from "./campaign-cinematic-hud-layout";

describe("computeCampaignCinematicHudLayout", () => {
  it.each([
    { label: "standard 16:9", width: 1280, height: 720 },
    { label: "full HD 16:9", width: 1920, height: 1080 },
    { label: "ultrawide browser viewport", width: 1920, height: 900 },
    { label: "super ultrawide", width: 2560, height: 1080 },
    { label: "4:3 taller than 16:9", width: 1024, height: 768 },
    { label: "portrait viewport", width: 800, height: 1000 },
    { label: "small clamped viewport", width: 500, height: 300 }
  ])("stretches top and bottom black bars and log overlay to fill $label ($width x $height)", ({ width, height }) => {
    const layout = computeCampaignCinematicHudLayout(width, height);

    const topBarScreenLeft = layout.containerX + layout.topBar.x * layout.scale;
    const topBarScreenRight = topBarScreenLeft + layout.topBar.width * layout.scale;
    const topBarScreenTop = layout.containerY + layout.topBar.y * layout.scale;

    const bottomBarScreenLeft = layout.containerX + layout.bottomBar.x * layout.scale;
    const bottomBarScreenRight = bottomBarScreenLeft + layout.bottomBar.width * layout.scale;
    const bottomBarScreenBottom = layout.containerY + layout.bottomBar.y * layout.scale;

    const overlayScreenWidth = layout.logOverlay.width * layout.scale;
    const overlayScreenHeight = layout.logOverlay.height * layout.scale;

    expect(topBarScreenLeft).toBeCloseTo(0, 5);
    expect(topBarScreenRight).toBeCloseTo(width, 5);
    expect(topBarScreenTop).toBeCloseTo(0, 5);
    expect(layout.topBar.height).toBeGreaterThanOrEqual(86);

    expect(bottomBarScreenLeft).toBeCloseTo(0, 5);
    expect(bottomBarScreenRight).toBeCloseTo(width, 5);
    expect(bottomBarScreenBottom).toBeCloseTo(height, 5);
    expect(layout.bottomBar.height).toBeGreaterThanOrEqual(132);

    expect(overlayScreenWidth).toBeCloseTo(width, 5);
    expect(overlayScreenHeight).toBeCloseTo(height, 5);
  });
});
