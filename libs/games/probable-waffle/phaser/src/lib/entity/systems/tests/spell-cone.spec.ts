import { createSpellCone } from "../spell-cone";

describe("createSpellCone", () => {
  const tileWidth = 64;
  const tileHeight = 32;
  const toWorld = (origin: { x: number; y: number }, tx: number, ty: number) => ({
    x: origin.x + ((tx - ty) * tileWidth) / 2,
    y: origin.y + ((tx + ty) * tileHeight) / 2
  });

  it("includes targets inside the isometric cone and excludes targets behind or outside angle/length", () => {
    const origin = { x: 200, y: 150 };
    const aim = toWorld(origin, 3, 0); // +X tile direction
    const cone = createSpellCone(origin, aim, 5, 60, tileWidth, tileHeight);

    expect(cone).toBeDefined();
    expect(cone!.polygon.length).toBeGreaterThan(4);
    expect(cone!.polygon[0]).toEqual(origin);

    // Along centerline within length
    expect(cone!.contains(toWorld(origin, 2, 0))).toBe(true);
    expect(cone!.contains(toWorld(origin, 5, 0))).toBe(true);
    // Beyond length
    expect(cone!.contains(toWorld(origin, 5.5, 0))).toBe(false);
    // Within +/- 30 degrees (tan(30 deg) ≈ 0.577)
    expect(cone!.contains(toWorld(origin, 4, 2))).toBe(true);
    expect(cone!.contains(toWorld(origin, 4, -2))).toBe(true);
    // Outside +/- 30 degrees
    expect(cone!.contains(toWorld(origin, 2, 3))).toBe(false);
    // Behind caster
    expect(cone!.contains(toWorld(origin, -2, 0))).toBe(false);
  });

  it("returns undefined when aim coincides with origin", () => {
    expect(createSpellCone({ x: 100, y: 100 }, { x: 100, y: 100 }, 5, 60, tileWidth, tileHeight)).toBeUndefined();
  });
});
