import { EffectsAnims } from "../../../animations/effects";

export type BuildingDamageTier = 0 | 1 | 2 | 3;
export type ActiveBuildingDamageTier = 1 | 2 | 3;
export type BuildingDamageKit = "sandstone" | "froststone" | "timber" | "fx";
export type BuildingDamageMaterial = "sandstone" | "froststone" | "arcane" | "timber" | "none";
export type BuildingDamageFaction = "tivara" | "skaduwee" | "shared";

export interface BuildingDamageAssetDefinition {
  readonly id: BuildingDamageAssetId;
  readonly kit: BuildingDamageKit;
  readonly label: string;
  readonly texture: "factions";
  readonly frame: string;
  readonly animationKey?: string;
  readonly originX: number;
  readonly originY: number;
}

export interface BuildingDamageOverlayPlacement {
  id: string;
  assetId: BuildingDamageAssetId;
  minTier: ActiveBuildingDamageTier;
  maxTier?: ActiveBuildingDamageTier;
  x: number;
  y: number;
  scale?: number;
  flipX?: boolean;
  rotation?: number;
  alpha?: number;
  zOrder?: number;
}

export interface BuildingDamagePreviewSprite {
  sprite: string;
  x: number;
  y: number;
  originX: number;
  originY: number;
}

export interface BuildingDamageConfigEntry {
  faction: BuildingDamageFaction;
  label: string;
  material: BuildingDamageMaterial;
  preview: BuildingDamagePreviewSprite & {
    extras?: BuildingDamagePreviewSprite[];
  };
  tintByTier?: Partial<Record<ActiveBuildingDamageTier, number>>;
  overlays: BuildingDamageOverlayPlacement[];
}

export interface BuildingDamageThresholds {
  tier1: number;
  tier2: number;
  tier3: number;
}

export interface BuildingDamageOverlayConfig {
  version: 1;
  thresholds: BuildingDamageThresholds;
  buildings: Record<string, BuildingDamageConfigEntry>;
}

// TODO(#951) Replace placeholder building damage decal & FX sprites listed in docs/placeholder-assets.md
export const BUILDING_DAMAGE_ASSETS = {
  // Tivara sandstone decals
  "sandstone-crack-left": {
    id: "sandstone-crack-left",
    kit: "sandstone",
    label: "Sandstone Crack (L)",
    texture: "factions",
    frame: "effects/building-damage/sandstone/crack-left.png",
    originX: 0.5,
    originY: 0.5
  },
  "sandstone-crack-right": {
    id: "sandstone-crack-right",
    kit: "sandstone",
    label: "Sandstone Crack (R)",
    texture: "factions",
    frame: "effects/building-damage/sandstone/crack-right.png",
    originX: 0.5,
    originY: 0.5
  },
  "sandstone-crack-large": {
    id: "sandstone-crack-large",
    kit: "sandstone",
    label: "Sandstone Crack (Lg)",
    texture: "factions",
    frame: "effects/building-damage/sandstone/crack-large.png",
    originX: 0.5,
    originY: 0.5
  },
  "sandstone-breach-hole": {
    id: "sandstone-breach-hole",
    kit: "sandstone",
    label: "Sandstone Breach",
    texture: "factions",
    frame: "effects/building-damage/sandstone/breach-hole.png",
    originX: 0.5,
    originY: 0.5
  },
  "sandstone-rubble-base": {
    id: "sandstone-rubble-base",
    kit: "sandstone",
    label: "Sandstone Rubble",
    texture: "factions",
    frame: "effects/building-damage/sandstone/rubble-base.png",
    originX: 0.5,
    originY: 0.75
  },
  "sandstone-scorch": {
    id: "sandstone-scorch",
    kit: "sandstone",
    label: "Sandstone Scorch",
    texture: "factions",
    frame: "effects/building-damage/sandstone/scorch.png",
    originX: 0.5,
    originY: 0.5
  },

  // Skaduwee frost-stone & arcane decals
  "froststone-crack-left": {
    id: "froststone-crack-left",
    kit: "froststone",
    label: "Froststone Crack (L)",
    texture: "factions",
    frame: "effects/building-damage/froststone/crack-left.png",
    originX: 0.5,
    originY: 0.5
  },
  "froststone-crack-right": {
    id: "froststone-crack-right",
    kit: "froststone",
    label: "Froststone Crack (R)",
    texture: "factions",
    frame: "effects/building-damage/froststone/crack-right.png",
    originX: 0.5,
    originY: 0.5
  },
  "froststone-crack-large": {
    id: "froststone-crack-large",
    kit: "froststone",
    label: "Froststone Crack (Lg)",
    texture: "factions",
    frame: "effects/building-damage/froststone/crack-large.png",
    originX: 0.5,
    originY: 0.5
  },
  "froststone-breach-hole": {
    id: "froststone-breach-hole",
    kit: "froststone",
    label: "Froststone Breach",
    texture: "factions",
    frame: "effects/building-damage/froststone/breach-hole.png",
    originX: 0.5,
    originY: 0.5
  },
  "froststone-rubble-base": {
    id: "froststone-rubble-base",
    kit: "froststone",
    label: "Froststone Rubble",
    texture: "factions",
    frame: "effects/building-damage/froststone/rubble-base.png",
    originX: 0.5,
    originY: 0.75
  },
  "froststone-ember-fissure": {
    id: "froststone-ember-fissure",
    kit: "froststone",
    label: "Ember Fissure",
    texture: "factions",
    frame: "effects/building-damage/froststone/ember-fissure.png",
    originX: 0.5,
    originY: 0.5
  },
  "froststone-frost-fissure": {
    id: "froststone-frost-fissure",
    kit: "froststone",
    label: "Frost Fissure",
    texture: "factions",
    frame: "effects/building-damage/froststone/frost-fissure.png",
    originX: 0.5,
    originY: 0.5
  },

  // Shared timber decals
  "timber-crack-splinter": {
    id: "timber-crack-splinter",
    kit: "timber",
    label: "Timber Splinter",
    texture: "factions",
    frame: "effects/building-damage/timber/crack-splinter.png",
    originX: 0.5,
    originY: 0.5
  },
  "timber-hole-broken": {
    id: "timber-hole-broken",
    kit: "timber",
    label: "Timber Hole",
    texture: "factions",
    frame: "effects/building-damage/timber/hole-broken.png",
    originX: 0.5,
    originY: 0.5
  },
  "timber-scorch-char": {
    id: "timber-scorch-char",
    kit: "timber",
    label: "Timber Scorch",
    texture: "factions",
    frame: "effects/building-damage/timber/scorch-char.png",
    originX: 0.5,
    originY: 0.5
  },
  "timber-debris-base": {
    id: "timber-debris-base",
    kit: "timber",
    label: "Timber Debris",
    texture: "factions",
    frame: "effects/building-damage/timber/debris-base.png",
    originX: 0.5,
    originY: 0.75
  },

  // Shared looping FX
  "fx-fire-small": {
    id: "fx-fire-small",
    kit: "fx",
    label: "Fire (Small)",
    texture: "factions",
    frame: "effects/building-damage/fx/fire-small/fire-small-1.png",
    animationKey: EffectsAnims.ANIM_BUILDING_DAMAGE_FIRE_SMALL,
    originX: 0.5,
    originY: 0.85
  },
  "fx-fire-large": {
    id: "fx-fire-large",
    kit: "fx",
    label: "Fire (Large)",
    texture: "factions",
    frame: "effects/building-damage/fx/fire-large/fire-large-1.png",
    animationKey: EffectsAnims.ANIM_BUILDING_DAMAGE_FIRE_LARGE,
    originX: 0.5,
    originY: 0.85
  },
  "fx-smoke-light": {
    id: "fx-smoke-light",
    kit: "fx",
    label: "Smoke (Light)",
    texture: "factions",
    frame: "effects/building-damage/fx/smoke-light/smoke-light-1.png",
    animationKey: EffectsAnims.ANIM_BUILDING_DAMAGE_SMOKE_LIGHT,
    originX: 0.5,
    originY: 0.85
  },
  "fx-smoke-heavy": {
    id: "fx-smoke-heavy",
    kit: "fx",
    label: "Smoke (Heavy)",
    texture: "factions",
    frame: "effects/building-damage/fx/smoke-heavy/smoke-heavy-1.png",
    animationKey: EffectsAnims.ANIM_BUILDING_DAMAGE_SMOKE_HEAVY,
    originX: 0.5,
    originY: 0.85
  },
  "fx-sparks-ember": {
    id: "fx-sparks-ember",
    kit: "fx",
    label: "Ember Sparks",
    texture: "factions",
    frame: "effects/building-damage/fx/sparks-ember/sparks-ember-1.png",
    animationKey: EffectsAnims.ANIM_BUILDING_DAMAGE_SPARKS_EMBER,
    originX: 0.5,
    originY: 0.8
  },
  "fx-sparks-frost": {
    id: "fx-sparks-frost",
    kit: "fx",
    label: "Frost Sparks",
    texture: "factions",
    frame: "effects/building-damage/fx/sparks-frost/sparks-frost-1.png",
    animationKey: EffectsAnims.ANIM_BUILDING_DAMAGE_SPARKS_FROST,
    originX: 0.5,
    originY: 0.8
  }
} as const;

export type BuildingDamageAssetId = keyof typeof BUILDING_DAMAGE_ASSETS;

export function resolveBuildingDamageTier(
  health: number,
  maxHealth: number,
  thresholds: BuildingDamageThresholds
): BuildingDamageTier {
  if (health <= 0 || maxHealth <= 0) return 0;
  const ratio = health / maxHealth;
  if (ratio < thresholds.tier3) return 3;
  if (ratio < thresholds.tier2) return 2;
  if (ratio < thresholds.tier1) return 1;
  return 0;
}

export function getVisibleDamageOverlaysForTier(
  overlays: readonly BuildingDamageOverlayPlacement[],
  tier: BuildingDamageTier
): BuildingDamageOverlayPlacement[] {
  if (tier === 0) return [];
  return overlays
    .filter((item) => tier >= item.minTier && (item.maxTier === undefined || tier <= item.maxTier))
    .sort((a, b) => (a.zOrder ?? 0) - (b.zOrder ?? 0));
}
