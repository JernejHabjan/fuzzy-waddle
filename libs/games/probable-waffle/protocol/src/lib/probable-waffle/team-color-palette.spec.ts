import { FactionType } from "../game-instance/probable-waffle/faction-type";
import {
  DEFAULT_FACTION_TEAM_COLOR_HEX,
  DEFAULT_PREVIEW_TEAM_COLOR_HEX,
  getDefaultTeamColorForFaction,
  getTeamColorByPlayerNumber,
  isMagentaRampPixel,
  recolorMagentaImageData,
  recolorMagentaPixel,
  TEAM_COLOR_PALETTE
} from "./team-color-palette";
import { GameSetupHelpers } from "./game-setup.helpers";

describe("team-color-palette", () => {
  it("defines the exact 8 curated RTS colors in fixed order", () => {
    expect(TEAM_COLOR_PALETTE.map((c) => [c.id, c.hex])).toEqual([
      ["royal-blue", "#2563EB"],
      ["crimson-red", "#DC2626"],
      ["sun-gold", "#EAB308"],
      ["royal-purple", "#9333EA"],
      ["bright-teal", "#0D9488"],
      ["flame-orange", "#EA580C"],
      ["magenta-rose", "#DB2777"],
      ["ivory-silver", "#E2E8F0"]
    ]);
    expect(DEFAULT_PREVIEW_TEAM_COLOR_HEX).toBe(0x2563eb);
  });

  it("defines default team colors for Tivara and Skaduwee", () => {
    expect(DEFAULT_FACTION_TEAM_COLOR_HEX[FactionType.Tivara]).toBe(0x3ca628);
    expect(DEFAULT_FACTION_TEAM_COLOR_HEX[FactionType.Skaduwee]).toBe(0x5b8bd9);
    expect(getDefaultTeamColorForFaction(FactionType.Tivara)).toBe(0x3ca628);
    expect(getDefaultTeamColorForFaction(FactionType.Skaduwee)).toBe(0x5b8bd9);
    expect(getDefaultTeamColorForFaction(null)).toBe(DEFAULT_PREVIEW_TEAM_COLOR_HEX);
    expect(getDefaultTeamColorForFaction(undefined)).toBe(DEFAULT_PREVIEW_TEAM_COLOR_HEX);
  });

  it("detects canonical magenta ramp pixels accurately", () => {
    expect(isMagentaRampPixel(255, 0, 255, 255)).toBe(true); // midtone
    expect(isMagentaRampPixel(64, 0, 64, 255)).toBe(true); // shadow
    expect(isMagentaRampPixel(255, 180, 255, 255)).toBe(true); // highlight
    expect(isMagentaRampPixel(31, 0, 31, 255)).toBe(false); // too dark
    expect(isMagentaRampPixel(255, 221, 255, 255)).toBe(false); // too washed out
    expect(isMagentaRampPixel(255, 0, 255, 127)).toBe(false); // too transparent
    expect(isMagentaRampPixel(200, 120, 60, 255)).toBe(false); // non-magenta
  });

  it("recolors magenta shadow, midtone, and highlight pixels preserving luminance", () => {
    const targetRgb: [number, number, number] = [0x25, 0x63, 0xeb];
    const mid = recolorMagentaPixel(255, 0, 255, targetRgb);
    const shadow = recolorMagentaPixel(64, 0, 64, targetRgb);
    const highlight = recolorMagentaPixel(255, 180, 255, targetRgb);

    expect(mid).toEqual([37, 99, 235]);
    expect(shadow[2]).toBeLessThan(mid[2]);
    expect(highlight[0]).toBeGreaterThan(mid[0]);
    expect(highlight[1]).toBeGreaterThan(mid[1]);
  });

  it("returns false when no magenta pixels exist and true when at least one pixel is recolored", () => {
    const neutral = new Uint8ClampedArray([120, 80, 40, 255, 200, 200, 200, 255]);
    expect(recolorMagentaImageData(neutral, 0xdc2626)).toBe(false);
    expect(Array.from(neutral)).toEqual([120, 80, 40, 255, 200, 200, 200, 255]);

    const withMagenta = new Uint8ClampedArray([120, 80, 40, 255, 255, 0, 255, 255]);
    expect(recolorMagentaImageData(withMagenta, 0xdc2626)).toBe(true);
    expect(Array.from(withMagenta)).toEqual([120, 80, 40, 255, 0xdc, 0x26, 0x26, 255]);
  });
});

describe("GameSetupHelpers fixed RTS team colors", () => {
  it("returns fixed colors independent of gameInstanceId and wraps modulo 8", () => {
    expect(GameSetupHelpers.getStringColorForPlayer(1, 8, "seed-a")).toBe("#2563EB");
    expect(GameSetupHelpers.getStringColorForPlayer(1, 8, "seed-b")).toBe("#2563EB");
    expect(GameSetupHelpers.getHexColorForPlayer(2, 8, "seed-a")).toBe(0xdc2626);
    expect(GameSetupHelpers.getHexColorForPlayer(9, 8, "seed-a")).toBe(0x2563eb);
    expect(GameSetupHelpers.getHslColorForPlayer(3, 8, "seed-a")).toEqual(getTeamColorByPlayerNumber(3).hsl);
  });

  it("throws for invalid player number 0", () => {
    expect(() => GameSetupHelpers.getHexColorForPlayer(0 as never, 8, undefined)).toThrow(
      "Player number must be 1 or higher"
    );
  });
});
