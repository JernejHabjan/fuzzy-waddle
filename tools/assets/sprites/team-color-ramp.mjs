/**
 * Shared pure luminance-preserving magenta ramp helper for Probable Waffle team colors (Issue #1019).
 *
 * Source PNGs encode team-colored pixels onto the canonical magenta ramp (R === B, low G in shadows,
 * R = B = 255 with rising G in highlights). Runtime shaders and offline QA previews decode the
 * luminance back out and map it across dark-shadow -> targetRgb -> bright-highlight.
 */

export const TEAM_COLOR_PALETTE = [
  { id: "royal-blue", name: "Royal Blue", hex: "#2563EB" },
  { id: "crimson-red", name: "Crimson Red", hex: "#DC2626" },
  { id: "sun-gold", name: "Sun Gold", hex: "#EAB308" },
  { id: "royal-purple", name: "Royal Purple", hex: "#9333EA" },
  { id: "bright-teal", name: "Bright Teal", hex: "#0D9488" },
  { id: "flame-orange", name: "Flame Orange", hex: "#EA580C" },
  { id: "magenta-rose", name: "Magenta Rose", hex: "#DB2777" },
  { id: "ivory-silver", name: "Ivory/Silver", hex: "#E2E8F0" }
];

export function hexToRgb(hex) {
  const clean = hex.replace("#", "");
  const n = parseInt(clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

export function clampByte(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

/**
 * Encode an sRGB pixel into the canonical luminance-preserving magenta ramp.
 * Perceptual luminance L is clamped to [0.12, 0.88] so folds/shadows stay readable.
 *
 * @param {number} r 0..255
 * @param {number} g 0..255
 * @param {number} b 0..255
 * @returns {[number, number, number]}
 */
export function encodeToMagentaRamp(r, g, b) {
  const rawL = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  const L = Math.max(0.12, Math.min(0.88, rawL));
  if (L <= 0.5) {
    const v = Math.round(Math.max(32, (L / 0.5) * 255));
    return [v, 0, v];
  }
  const gv = Math.round(Math.min(220, ((L - 0.5) / 0.5) * 255));
  return [255, gv, 255];
}

/**
 * Returns true if the RGBA pixel falls on the canonical magenta team-color ramp.
 *
 * @param {number} r 0..255
 * @param {number} g 0..255
 * @param {number} b 0..255
 * @param {number} a 0..255
 * @returns {boolean}
 */
export function isMagentaRampPixel(r, g, b, a = 255) {
  return (
    a >= 128 &&
    Math.abs(r - b) <= 2 &&
    ((g <= 2 && Math.min(r, b) >= 32) || (Math.min(r, b) >= 253 && g <= 220))
  );
}

/**
 * Decode a magenta-ramp pixel's luminance and recolor it smoothly across
 * dark-shadow -> targetRgb -> bright-highlight.
 *
 * @param {number} r 0..255
 * @param {number} g 0..255
 * @param {number} b 0..255
 * @param {[number, number, number]} targetRgb
 * @returns {[number, number, number]}
 */
export function recolorMagentaPixel(r, g, b, targetRgb) {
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
