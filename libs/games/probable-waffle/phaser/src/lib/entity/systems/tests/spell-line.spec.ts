import { createSpellLine } from "../spell-line";

describe("spell line geometry", () => {
  it("uses the rendered corners as inclusive side and end boundaries", () => {
    const line = createSpellLine({ x: 128, y: 64 }, { x: 160, y: 80 }, 6, 1, 64, 32);
    expect(line?.corners).toEqual([
      { x: 112, y: 72 },
      { x: 304, y: 168 },
      { x: 336, y: 152 },
      { x: 144, y: 56 }
    ]);
    for (const corner of line?.corners ?? []) expect(line?.contains(corner)).toBe(true);
    expect(line?.contains({ x: 128, y: 81 })).toBe(false);
    expect(line?.contains({ x: 321, y: 161 })).toBe(false);
    expect(line?.contains({ x: 127, y: 63 })).toBe(false);
  });

  it("requires a direction", () => {
    const origin = { x: 128, y: 64 };
    expect(createSpellLine(origin, origin, 6, 1, 64, 32)).toBeUndefined();
  });
});
