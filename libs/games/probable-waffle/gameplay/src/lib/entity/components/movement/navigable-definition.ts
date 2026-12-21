import type { NavigablePath } from "./navigable-path";

export interface HeightDirectionPortDefinition {
  enterHeight: number;
  exitHeight: number;
}

/**
 * Optional visual transition applied when a ground unit steps onto or off an
 * elevated navigable surface with a different z-height (for example, entering
 * or exiting a tower interior instead of floating up the exterior wall).
 */
export interface NavigableElevationTransitionDefinition {
  mode: "fade";
  /**
   * Multiplier applied to the step's movement duration to represent climbing
   * inside the structure (defaults to 1.6).
   */
  durationMultiplier?: number;
  /**
   * Normalized fraction of the step spent fading out (0..0.5, defaults to 0.25).
   */
  fadeOutFraction?: number;
  /**
   * Normalized fraction of the step spent fading in (0..0.5, defaults to 0.25).
   * The remaining middle interval (`1 - fadeOutFraction - fadeInFraction`) is
   * the hidden gap while the unit climbs internally.
   */
  fadeInFraction?: number;
}

/**
 * Static navigation contract for elevated structures. Simple surfaces can rely
 * on one enter/exit pair, while walls and stairs override it per direction.
 */
export interface NavigableDefinition {
  shrinkPathToRight?: number;
  shrinkPathToLeft?: number;
  /**
   * The height (in px) at which units should stand when on this object (e.g., stairs, wall, watchtower).
   * For stairs, this could be the middle height; for a watchtower, the platform height, etc.
   */
  navigableHeight?: number;

  /**
   * Height that is used when moving to different levels - for example from stairs to a wall or watchtower
   */
  exitHeight?: number;
  /**
   * Height that must exactly match a neighbor's exitHeight when entering this surface.
   */
  enterHeight?: number;
  /**
   * Deprecated compatibility field. Use enterHeight and directionPorts for new definitions.
   */
  acceptMinimumHeight?: number;
  /**
   * Optional per-direction height gates. Stairs and ramps use this to expose
   * low-side and high-side ports while simple surfaces can use enterHeight/exitHeight.
   */
  directionPorts?: Partial<Record<keyof NavigablePath, HeightDirectionPortDefinition>>;
  /**
   * Optional visual transition when entering or exiting this surface across a z-height change.
   */
  elevationTransition?: NavigableElevationTransitionDefinition;
}
