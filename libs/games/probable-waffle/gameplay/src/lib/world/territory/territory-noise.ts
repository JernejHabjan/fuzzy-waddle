/** Deterministic integer coordinate hash mapped uniformly to [0, 1]. */
export function hashTerritoryCoord(ix: number, iy: number): number {
  let h = Math.imul(ix | 0, 374761393) + Math.imul(iy | 0, 668265263);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967295;
}

/** Smooth 2D value noise in [0, 1] used to warp territory edges organically without randomness drift. */
export function sampleTerritoryValueNoise(x: number, y: number): number {
  const xi = Math.floor(x);
  const yi = Math.floor(y);
  const xf = x - xi;
  const yf = y - yi;
  const u = xf * xf * (3 - 2 * xf);
  const v = yf * yf * (3 - 2 * yf);
  const a = hashTerritoryCoord(xi, yi);
  const b = hashTerritoryCoord(xi + 1, yi);
  const c = hashTerritoryCoord(xi, yi + 1);
  const d = hashTerritoryCoord(xi + 1, yi + 1);
  const top = a + (b - a) * u;
  const bottom = c + (d - c) * u;
  return top + (bottom - top) * v;
}

/** Two-octave deterministic FBM value noise in [0, 1]. */
export function sampleTerritoryNoise(x: number, y: number): number {
  return (
    sampleTerritoryValueNoise(x * 0.65, y * 0.65) * 0.65 +
    sampleTerritoryValueNoise(x * 1.45 + 17.3, y * 1.45 - 9.1) * 0.35
  );
}

/**
 * Deterministic radial edge jitter in tiles for continuous coordinates (fx, fy).
 * Shared between logical tile claiming and visual frontier rendering so borders stay aligned.
 */
export function getTerritoryRadialJitter(fx: number, fy: number): number {
  return (sampleTerritoryNoise(fx * 0.9, fy * 0.9) - 0.5) * 1.15;
}
