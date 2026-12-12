/** Foliage frames have different stiffness. Terrain tiles and fallen trunks stay static. */
export function foliageFlex(texture: string, frame: string): number {
  if (texture === "outside") {
    if (frame.startsWith("foliage/trees/") || frame.startsWith("nature/trees_and_bushes/")) return 2;
    if (frame.startsWith("foliage/tall_grass/") || frame.startsWith("nature/grass/")) return 1.65;
    if (frame.startsWith("foliage/bushes/")) return 1;
  }
  if (texture === "environment_1") {
    if (/^(?:desert\/palm\/|goblin\/tree\.png$|(?:undead_land|rocky)\/[^/]*tree[^/]*\.png$)/i.test(frame)) return 1.5;
    if (/^goblin\/grass[^/]*\.png$/i.test(frame)) return 1.65;
  }
  return 0;
}

/** Shift rows horizontally, leaving the grounded portion of the visible frame byte-for-byte unchanged. */
export function foliageRowShift(row: number, height: number, originRow: number, bend: number, flex: number): number {
  const anchor = Math.max(1, Math.min(originRow, height * 0.72));
  const weight = Math.max(0, 1 - row / anchor) ** 1.6;
  return Math.round(bend * flex * weight);
}
