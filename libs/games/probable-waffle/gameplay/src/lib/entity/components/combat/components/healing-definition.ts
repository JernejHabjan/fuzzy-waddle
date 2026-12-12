export type HealingDefinition = {
  readonly healPerCooldown: number;
  readonly cooldown: number;
  readonly range: number;
  /** Pulse on simulation ticks, healing damaged allies within range. */
  readonly healsNearbyAllies?: boolean;
};
