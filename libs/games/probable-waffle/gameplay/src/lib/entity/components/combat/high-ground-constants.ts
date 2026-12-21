/**
 * High ground advantage constants for the combat system.
 *
 * Units positioned at a higher z-coordinate than their targets can gain
 * extended attack range based on their weapon type.
 */

/**
 * The minimum z-coordinate difference required for high ground advantage.
 * An attacker must be at least this many z-units above the target to benefit.
 * This value matches the isometric tile height scaling.
 */
export const HIGH_GROUND_THRESHOLD = 64;

/**
 * The minimum z-coordinate difference required for tall-tower high ground advantage.
 * Units standing on tall towers (navigableHeight >= 192) receive an enhanced
 * high ground range bonus over targets at ground level while preserving the
 * baseline bonus for walls (64) and standard watchtowers (156).
 */
export const TALL_HIGH_GROUND_THRESHOLD = 192;

/**
 * Multiplier applied to a weapon's base `highGroundRangeBonus` when the
 * attacker meets or exceeds {@link TALL_HIGH_GROUND_THRESHOLD} above the target.
 */
export const TALL_HIGH_GROUND_BONUS_MULTIPLIER = 2;

/**
 * Computes the effective high-ground range bonus in tiles for a given elevation
 * advantage (`attackerZ - targetZ`) and weapon base bonus.
 */
export function getHighGroundRangeBonusForElevationDelta(
  elevationDelta: number,
  baseHighGroundRangeBonus: number | undefined
): number {
  const baseBonus = baseHighGroundRangeBonus ?? 0;
  if (baseBonus <= 0 || elevationDelta < HIGH_GROUND_THRESHOLD) {
    return 0;
  }
  if (elevationDelta >= TALL_HIGH_GROUND_THRESHOLD) {
    return baseBonus * TALL_HIGH_GROUND_BONUS_MULTIPLIER;
  }
  return baseBonus;
}
