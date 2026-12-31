/**
 * Fixed 8-color curated RTS team palette and pure luminance-preserving magenta ramp helper (Issue #1019).
 *
 * Matches `tools/assets/sprites/team-color-ramp.mjs` exactly so runtime `<canvas>` texture baking
 * in Phaser and Angular UI previews decode the exact same magenta ramp encoded into source PNGs.
 */

import { FactionType } from "../game-instance/probable-waffle/faction-type";

export interface TeamColorHsl {
  readonly hue: number;
  readonly saturation: number;
  readonly lightness: number;
}

export interface TeamColorDefinition {
  readonly id: string;
  readonly name: string;
  readonly hex: string;
  readonly hexNumber: number;
  readonly rgb: readonly [number, number, number];
  readonly hsl: TeamColorHsl;
}

export const DEFAULT_PREVIEW_TEAM_COLOR_HEX = 0x2563eb;

export const DEFAULT_FACTION_TEAM_COLOR_HEX: Record<FactionType, number> = {
  [FactionType.Tivara]: 0x3ca628,
  [FactionType.Skaduwee]: 0x5b8bd9
};

/** Returns the default team-color hex for a faction, falling back to {@link DEFAULT_PREVIEW_TEAM_COLOR_HEX}. */
export function getDefaultTeamColorForFaction(factionType: FactionType | null | undefined): number {
  if (factionType === FactionType.Tivara || factionType === FactionType.Skaduwee) {
    return DEFAULT_FACTION_TEAM_COLOR_HEX[factionType];
  }
  return DEFAULT_PREVIEW_TEAM_COLOR_HEX;
}

export function hexNumberToRgb(hexNumber: number): [number, number, number] {
  const clamped = hexNumber & 0xffffff;
  return [(clamped >> 16) & 255, (clamped >> 8) & 255, clamped & 255];
}

export function formatTeamColorHex6(hexNumber: number): string {
  return (hexNumber & 0xffffff).toString(16).padStart(6, "0");
}

function hexStringToNumber(hex: string): number {
  return parseInt(hex.replace("#", ""), 16) & 0xffffff;
}

function rgbToHsl(rByte: number, gByte: number, bByte: number): TeamColorHsl {
  const r = rByte / 255;
  const g = gByte / 255;
  const b = bByte / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  const l = (max + min) / 2;

  let h = 0;
  let s = 0;
  if (delta !== 0) {
    s = l > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    switch (max) {
      case r:
        h = (g - b) / delta + (g < b ? 6 : 0);
        break;
      case g:
        h = (b - r) / delta + 2;
        break;
      default:
        h = (r - g) / delta + 4;
        break;
    }
    h /= 6;
  }

  return {
    hue: Math.round(h * 360),
    saturation: Math.round(s * 100),
    lightness: Math.round(l * 100)
  };
}

function defineTeamColor(id: string, name: string, hex: string): TeamColorDefinition {
  const hexNumber = hexStringToNumber(hex);
  const rgb = hexNumberToRgb(hexNumber);
  return {
    id,
    name,
    hex,
    hexNumber,
    rgb,
    hsl: rgbToHsl(rgb[0], rgb[1], rgb[2])
  };
}

export const TEAM_COLOR_PALETTE: readonly TeamColorDefinition[] = [
  defineTeamColor("royal-blue", "Royal Blue", "#2563EB"),
  defineTeamColor("crimson-red", "Crimson Red", "#DC2626"),
  defineTeamColor("sun-gold", "Sun Gold", "#EAB308"),
  defineTeamColor("royal-purple", "Royal Purple", "#9333EA"),
  defineTeamColor("bright-teal", "Bright Teal", "#0D9488"),
  defineTeamColor("flame-orange", "Flame Orange", "#EA580C"),
  defineTeamColor("magenta-rose", "Magenta Rose", "#DB2777"),
  defineTeamColor("ivory-silver", "Ivory/Silver", "#E2E8F0")
] as const;

/** Returns the fixed curated RTS team color for a 1-based player number (wraps modulo 8). */
export function getTeamColorByPlayerNumber(playerNumber: number): TeamColorDefinition {
  if (!playerNumber || playerNumber < 1) {
    throw new Error("Player number must be 1 or higher");
  }
  return TEAM_COLOR_PALETTE[(playerNumber - 1) % TEAM_COLOR_PALETTE.length]!;
}

function clampByte(value: number): number {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/** Returns true if the RGBA pixel falls on the canonical magenta team-color ramp. */
export function isMagentaRampPixel(r: number, g: number, b: number, a = 255): boolean {
  return (
    a >= 128 &&
    Math.abs(r - b) <= 2 &&
    ((g <= 2 && Math.min(r, b) >= 32) || (Math.min(r, b) >= 253 && g <= 220))
  );
}

/**
 * Decodes a magenta-ramp pixel's luminance and recolors it smoothly across
 * dark-shadow -> targetRgb -> bright-highlight.
 */
export function recolorMagentaPixel(
  r: number,
  g: number,
  b: number,
  targetRgb: readonly [number, number, number]
): [number, number, number] {
  const L = g <= 2 ? (Math.min(r, b) / 255) * 0.5 : 0.5 + (g / 255) * 0.5;
  const [tr, tg, tb] = targetRgb;
  if (L <= 0.5) {
    const k = L / 0.5;
    // Map [0..0.5] -> [0.18..1.0] of targetRgb for crisp readable shadows
    const scale = 0.18 + 0.82 * k;
    return [clampByte(tr * scale), clampByte(tg * scale), clampByte(tb * scale)];
  }
  const k = (L - 0.5) / 0.5;
  // Map [0.5..1.0] -> targetRgb lifted toward white highlight
  return [
    clampByte(tr + (255 - tr) * k * 0.78),
    clampByte(tg + (255 - tg) * k * 0.78),
    clampByte(tb + (255 - tb) * k * 0.78)
  ];
}

/**
 * Recolors all canonical magenta-ramp pixels in an RGBA buffer in place.
 * Returns true if at least one pixel was recolored, allowing callers to skip caching duplicates.
 */
export function recolorMagentaImageData(data: Uint8ClampedArray, targetHex: number): boolean {
  const targetRgb = hexNumberToRgb(targetHex);
  let changed = false;

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]!;
    const g = data[i + 1]!;
    const b = data[i + 2]!;
    const a = data[i + 3]!;
    if (!isMagentaRampPixel(r, g, b, a)) continue;

    const [nr, ng, nb] = recolorMagentaPixel(r, g, b, targetRgb);
    data[i] = nr;
    data[i + 1] = ng;
    data[i + 2] = nb;
    changed = true;
  }

  return changed;
}
