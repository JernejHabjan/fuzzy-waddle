import type {
  CampaignAvailability,
  CampaignChapterId,
  CampaignDifficulty,
  CampaignMissionId,
  DamageType,
  FactionType,
  ObjectNames,
  ResearchType,
  ResourceType
} from "@fuzzy-waddle/probable-waffle-protocol";
import type { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import type { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";

/** Top-level sections inside the AOTA Learn encyclopedia. */
export type LearnTabId = "overview" | "tech-tree" | "units" | "buildings" | "upgrades" | "mechanics";

/** Sub-tabs available when inspecting a specific faction inside the Learn encyclopedia. */
export type LearnFactionTabId = "overview" | "tech-tree" | "units" | "buildings" | "upgrades";

/** Active top-level view mode in the Learn encyclopedia (`overview` welcome guide, `mechanics`, `faction`, or `campaign`). */
export type LearnSectionView = "overview" | "mechanics" | "faction" | "campaign";

/** Sub-tabs available inside the Campaign Codex & Mastery section of Learn. */
export type LearnCampaignTabId = "bestiary" | "lore" | "progression" | "mastery";

/** Distinguishes trainable/mobile actors from constructible structures. */
export type LearnActorKind = "unit" | "building";

/** Derived battlefield role used to filter and group units in the Learn catalog. */
export type LearnUnitRole = "worker" | "melee" | "ranged" | "caster" | "flying" | "siege" | "naval";

/** Movement medium derived from actor navigation and flight components. */
export type LearnMovementDomain = "ground" | "flying" | "naval" | "stationary";

/** Branch lane used to group buildings visually inside the faction tech tree. */
export type LearnTechBranch = "core" | "military" | "economy" | "defense";

/** Atlas key and frame reference resolved by {@link AtlasSpriteComponent}. */
export interface LearnSpriteRef {
  readonly atlasKey: string;
  readonly frame: string;
}

/** Single resource amount required to train, construct, or research an entry. */
export interface LearnResourceCost {
  readonly resource: ResourceType;
  readonly label: string;
  readonly amount: number;
}

/** Combat weapon metrics derived from an actor's {@link AttackData} definitions. */
export interface LearnWeaponStats {
  readonly name: string;
  readonly damage: number;
  readonly damageType: DamageType;
  readonly damageTypeLabel: string;
  readonly cooldownMs: number;
  readonly dps: number;
  readonly range: number;
  readonly minRange: number;
  readonly highGroundRangeBonus: number;
  readonly canTargetAir: boolean;
  readonly isRanged: boolean;
  readonly isParabolic: boolean;
  readonly meleeAoe: { readonly angleDegrees: number; readonly range: number } | null;
}

/** Snapshot of an actor's combat and durability values at a specific upgrade level. */
export interface LearnLevelSnapshot {
  readonly level: number;
  readonly sprite: LearnSpriteRef | null;
  readonly maxHealth: number;
  readonly maxArmour: number;
  readonly containerCapacity: number;
  readonly attacks: readonly LearnWeaponStats[];
}

/** Active spell or ability derived from {@link spellDefinitions}. */
export interface LearnSpellEntry {
  readonly id: SpellType;
  readonly name: string;
  readonly description: string;
  readonly icon: LearnSpriteRef | null;
  readonly cooldownMs: number;
  readonly range: number;
  readonly aoeRadius: number;
  readonly targetSummary: string;
  readonly damageTypeLabel: string | null;
  readonly effectBadges: readonly string[];
  readonly autocastDefault: boolean;
  readonly requiresResearch: ResearchType | null;
  readonly researchedAtBuildingIds: readonly ObjectNames[];
  readonly casterUnitIds: readonly ObjectNames[];
}

/** Researchable upgrade or spell unlock derived from {@link researchDefinitions}. */
export interface LearnUpgradeEntry {
  readonly id: ResearchType;
  readonly name: string;
  readonly description: string;
  readonly icon: LearnSpriteRef | null;
  readonly kind: "unit-upgrade" | "spell-unlock";
  readonly costs: readonly LearnResourceCost[];
  readonly researchTimeMs: number;
  readonly refundPercent: number;
  readonly prerequisiteResearchIds: readonly ResearchType[];
  readonly researchedAtBuildingIds: readonly ObjectNames[];
  readonly targetUnitId: ObjectNames | null;
  readonly targetLevel: number | null;
  readonly unlocksSpellId: SpellType | null;
  readonly statChanges: readonly string[];
  readonly factionTypes: readonly FactionType[];
}

/** Derived tactical strength or vulnerability paired with concrete opposing actor examples. */
export interface LearnMatchupEntry {
  readonly summary: string;
  readonly reason: string;
  readonly targetActorIds: readonly ObjectNames[];
}

/** Complete definition-derived profile for a playable unit or building in the Learn section. */
export interface LearnActorEntry {
  readonly id: ObjectNames;
  readonly kind: LearnActorKind;
  readonly name: string;
  readonly description: string;
  readonly tooltipHighlights: readonly string[];
  readonly sprite: LearnSpriteRef | null;
  readonly factionTypes: readonly FactionType[];
  readonly isShared: boolean;
  readonly isMainBuilding: boolean;
  readonly categoryLabel: string;
  readonly unitRole: LearnUnitRole | null;
  readonly physicalType: ActorPhysicalType | null;
  readonly physicalTypeLabel: string | null;
  readonly movementDomain: LearnMovementDomain;
  readonly tileMoveDurationMs: number | null;
  readonly moveSpeedLabel: string | null;
  readonly visionRange: number | null;
  readonly maxHealth: number | null;
  readonly maxArmour: number;
  readonly healthRegenPerSec: number | null;
  readonly housingProvided: number;
  readonly housingCost: number;
  readonly containerCapacity: number;
  readonly isContainable: boolean;
  readonly placementRule: string | null;
  readonly canBeDragPlaced: boolean;
  readonly resourceDropOffTypes: readonly ResourceType[];
  readonly gathererSummary: string | null;
  readonly navigableHeight: number | null;
  readonly specialTraits: readonly string[];
  readonly costs: readonly LearnResourceCost[];
  readonly productionTimeMs: number | null;
  readonly refundPercent: number | null;
  readonly maxLevel: number;
  readonly levels: readonly LearnLevelSnapshot[];
  readonly attacks: readonly LearnWeaponStats[];
  readonly spellIds: readonly SpellType[];
  readonly upgradeIds: readonly ResearchType[];
  readonly prerequisitesAllOf: readonly ObjectNames[];
  readonly prerequisitesAnyOf: readonly (readonly ObjectNames[])[];
  readonly producedByBuildingIds: readonly ObjectNames[];
  readonly producesUnitIds: readonly ObjectNames[];
  readonly constructsBuildingIds: readonly ObjectNames[];
  readonly researchesUpgradeIds: readonly ResearchType[];
  readonly unlocksActorIds: readonly ObjectNames[];
  readonly strongAgainst: readonly LearnMatchupEntry[];
  readonly weakAgainst: readonly LearnMatchupEntry[];
}

/** Worker build-menu category grouping for faction buildings. */
export interface LearnBuildingCategoryGroup {
  readonly name: string;
  readonly icon: LearnSpriteRef | null;
  readonly buildingIds: readonly ObjectNames[];
}

/** Building node placed inside a faction's interactive tech tree. */
export interface LearnTechTreeNodeView {
  readonly buildingId: ObjectNames;
  readonly tier: number;
  readonly branch: LearnTechBranch;
  readonly requiresAllOf: readonly ObjectNames[];
  readonly requiresAnyOf: readonly (readonly ObjectNames[])[];
  readonly producesUnitIds: readonly ObjectNames[];
  readonly researchesUpgradeIds: readonly ResearchType[];
}

/** One horizontal progression tier inside a faction tech tree. */
export interface LearnTechTreeTier {
  readonly tier: number;
  readonly label: string;
  readonly nodes: readonly LearnTechTreeNodeView[];
}

/** High-level faction profile aggregating all derived units, buildings, upgrades, and tech tree tiers. */
export interface LearnFactionSummary {
  readonly factionType: FactionType;
  readonly name: string;
  readonly subtitle: string;
  readonly overview: string;
  readonly playstyleHighlights: readonly string[];
  readonly accentColor: string;
  readonly mainBuildingId: ObjectNames;
  readonly startingActorIds: readonly ObjectNames[];
  readonly workerId: ObjectNames | null;
  readonly unitIds: readonly ObjectNames[];
  readonly buildingIds: readonly ObjectNames[];
  readonly buildingGroups: readonly LearnBuildingCategoryGroup[];
  readonly upgradeIds: readonly ResearchType[];
  readonly spellIds: readonly SpellType[];
  readonly techTreeTiers: readonly LearnTechTreeTier[];
}

/** Reference guide article describing a core AOTA RTS game mechanic. */
export interface LearnMechanicArticle {
  readonly id: string;
  readonly title: string;
  readonly category: string;
  readonly summary: string;
  readonly keyFacts: readonly { readonly label: string; readonly value: string }[];
  readonly details: readonly string[];
  readonly relatedActorIds: readonly ObjectNames[];
}

/** Complete read-only catalog snapshot returned by {@link LearnCatalogServiceInterface}. */
export interface LearnCatalogSnapshot {
  readonly factions: readonly LearnFactionSummary[];
  readonly actorsById: Readonly<Partial<Record<ObjectNames, LearnActorEntry>>>;
  readonly upgradesById: Readonly<Partial<Record<ResearchType, LearnUpgradeEntry>>>;
  readonly spellsById: Readonly<Partial<Record<SpellType, LearnSpellEntry>>>;
  readonly mechanics: readonly LearnMechanicArticle[];
}

export interface LearnCampaignBestiaryEntry {
  readonly id: string;
  readonly actorId: ObjectNames;
  readonly name: string;
  readonly kind: "monster" | "boss";
  readonly chapterId: CampaignChapterId;
  readonly chapterTitle: string;
  readonly missionIds: readonly CampaignMissionId[];
  readonly availability: CampaignAvailability;
  readonly discovered: boolean;
  readonly unlockHint: string;
  readonly summary: string;
  readonly sprite: LearnSpriteRef | null;
  readonly maxHealth: number | null;
  readonly maxArmour: number | null;
  readonly moveSpeedLabel: string;
  readonly primaryDamage: number | null;
}

export interface LearnCampaignLoreEntry {
  readonly id: string;
  readonly title: string;
  readonly chapterId: CampaignChapterId;
  readonly chapterTitle: string;
  readonly sourceKind: "mission" | "objective" | "cinematic" | "unlock";
  readonly sourceLabel: string;
  readonly availability: CampaignAvailability;
  readonly discovered: boolean;
  readonly unlockHint: string;
  readonly body: string;
}

export interface LearnCampaignBonusEntry {
  readonly id: string;
  readonly name: string;
  readonly scope: "global" | "hero" | "faction";
  readonly status: "permanent" | "purchased" | "discovered" | "undiscovered";
  readonly modifiers: readonly string[];
  readonly sourceMissionId: CampaignMissionId | null;
  readonly sourceMissionTitle: string | null;
}

export interface LearnCampaignRewardHistoryEntry {
  readonly claimId: string;
  readonly missionId: CampaignMissionId | null;
  readonly missionTitle: string;
  readonly rewardLabel: string;
  readonly rewardKind: string;
}

export interface LearnCampaignMissionChallengeItem {
  readonly id: string;
  readonly kind: "secondary" | "optional" | "hidden";
  readonly title: string;
  readonly completed: boolean;
}

export interface LearnCampaignMissionMasteryEntry {
  readonly missionId: CampaignMissionId;
  readonly order: number;
  readonly title: string;
  readonly chapterId: CampaignChapterId;
  readonly chapterTitle: string;
  readonly faction: string;
  readonly availability: CampaignAvailability;
  readonly completed: boolean;
  readonly firstCompletedAt: string | null;
  readonly completionCount: number;
  readonly bestDifficulty: CampaignDifficulty | null;
  readonly bestDurationSeconds: number | null;
  readonly bestCasualties: number | null;
  readonly challenges: readonly LearnCampaignMissionChallengeItem[];
  readonly completedChallengeCount: number;
  readonly totalChallengeCount: number;
}

export interface LearnCampaignCodexSnapshot {
  readonly chapters: readonly { readonly id: CampaignChapterId; readonly title: string }[];
  readonly bestiary: readonly LearnCampaignBestiaryEntry[];
  readonly lore: readonly LearnCampaignLoreEntry[];
  readonly walletBalances: readonly { readonly currencyId: string; readonly label: string; readonly amount: number }[];
  readonly bonuses: readonly LearnCampaignBonusEntry[];
  readonly unlockIds: readonly string[];
  readonly rewardHistory: readonly LearnCampaignRewardHistoryEntry[];
  readonly missionMastery: readonly LearnCampaignMissionMasteryEntry[];
}
