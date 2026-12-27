import buildingDamageOverlaysJson from "./building-damage-overlays.json";
import {
  BUILDING_DAMAGE_ASSETS,
  getVisibleDamageOverlaysForTier,
  resolveBuildingDamageTier,
  type BuildingDamageOverlayConfig
} from "./building-damage-overlay-catalog";
import { applyTintToStructuralVisuals } from "./building-damage-visual-presentation";

describe("building-damage-overlay-catalog", () => {
  const thresholds = { tier1: 0.75, tier2: 0.5, tier3: 0.25 };

  it("resolves damage tiers cleanly across health ratios", () => {
    expect(resolveBuildingDamageTier(100, 100, thresholds)).toBe(0);
    expect(resolveBuildingDamageTier(75, 100, thresholds)).toBe(0);
    expect(resolveBuildingDamageTier(74, 100, thresholds)).toBe(1);
    expect(resolveBuildingDamageTier(50, 100, thresholds)).toBe(1);
    expect(resolveBuildingDamageTier(49, 100, thresholds)).toBe(2);
    expect(resolveBuildingDamageTier(25, 100, thresholds)).toBe(2);
    expect(resolveBuildingDamageTier(24, 100, thresholds)).toBe(3);
    expect(resolveBuildingDamageTier(0, 100, thresholds)).toBe(0);
  });

  it("filters overlays by minTier/maxTier and sorts by zOrder", () => {
    const overlays = [
      { id: "a", assetId: "fx-smoke-heavy" as const, minTier: 3 as const, x: 0, y: 0, zOrder: 10 },
      { id: "b", assetId: "fx-smoke-light" as const, minTier: 1 as const, maxTier: 2 as const, x: 0, y: 0, zOrder: 5 },
      { id: "c", assetId: "sandstone-crack-left" as const, minTier: 1 as const, x: 0, y: 0, zOrder: 1 }
    ];

    expect(getVisibleDamageOverlaysForTier(overlays, 0)).toEqual([]);
    expect(getVisibleDamageOverlaysForTier(overlays, 1).map((o) => o.id)).toEqual(["c", "b"]);
    expect(getVisibleDamageOverlaysForTier(overlays, 2).map((o) => o.id)).toEqual(["c", "b"]);
    expect(getVisibleDamageOverlaysForTier(overlays, 3).map((o) => o.id)).toEqual(["c", "a"]);
  });

  it("validates that every building entry in building-damage-overlays.json references known assets", () => {
    const config = buildingDamageOverlaysJson as unknown as BuildingDamageOverlayConfig;
    const keys = Object.keys(config.buildings);
    expect(keys.length).toBeGreaterThanOrEqual(28);
    expect(config.buildings["Sandhold"]).toBeDefined();
    expect(config.buildings["FrostForge"]).toBeDefined();
    expect(config.buildings["Wall"]).toBeDefined();
    expect(config.buildings["WoodenWall"]).toBeDefined();

    for (const [buildingName, entry] of Object.entries(config.buildings)) {
      expect(entry.overlays.length).toBeGreaterThan(0);
      for (const overlay of entry.overlays) {
        expect(BUILDING_DAMAGE_ASSETS[overlay.assetId]).toBeDefined();
        expect([1, 2, 3]).toContain(overlay.minTier);
        if (overlay.maxTier !== undefined) {
          expect(overlay.maxTier).toBeGreaterThanOrEqual(overlay.minTier);
        }
        expect(Number.isFinite(overlay.x)).toBe(true);
        expect(Number.isFinite(overlay.y)).toBe(true);
      }
      expect(buildingName.length).toBeGreaterThan(0);
    }
  });
});

describe("applyTintToStructuralVisuals", () => {
  it("tints nested child visuals while skipping the excluded overlay container", () => {
    const mainSprite = { setTint: jest.fn(), clearTint: jest.fn() };
    const overlaySprite = { setTint: jest.fn(), clearTint: jest.fn() };
    const overlayContainer = { list: [overlaySprite] };
    const rootContainer = { list: [{ list: [mainSprite] }, overlayContainer] };

    applyTintToStructuralVisuals(rootContainer as any, 0xff0000, overlayContainer as any);
    expect(mainSprite.setTint).toHaveBeenCalledWith(0xff0000);
    expect(overlaySprite.setTint).not.toHaveBeenCalled();

    applyTintToStructuralVisuals(rootContainer as any, null, overlayContainer as any);
    expect(mainSprite.clearTint).toHaveBeenCalledTimes(1);
    expect(overlaySprite.clearTint).not.toHaveBeenCalled();
  });
});
