export class LittleMuncherPosition {
  x = 0;
  /** Horizontal position normalized to 0..1 of the player's worldWidth */
  xNorm?: number;
}

export class LittleMuncherBoost {
  constructor(
    public boostMultiplier: number = 1,
    public durationInSec: number = 0
  ) {}
}
