import type { FactionType, ObjectNames, ResearchType } from "@fuzzy-waddle/probable-waffle-protocol";
import type {
  LearnActorEntry,
  LearnCatalogSnapshot,
  LearnFactionSummary,
  LearnMechanicArticle,
  LearnSpellEntry,
  LearnUpgradeEntry
} from "../models/learn-models";
import type { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";

/**
 * Contract for reading definition-derived factions, units, buildings, tech trees, upgrades, spells, and mechanics
 * displayed inside the AOTA Learn encyclopedia.
 */
export interface LearnCatalogServiceInterface {
  /** Returns the complete memoized catalog snapshot derived from live gameplay definitions. */
  getCatalog(): LearnCatalogSnapshot;

  /** Looks up a playable faction summary by {@link FactionType}. */
  getFaction(factionType: FactionType): LearnFactionSummary | undefined;

  /** Looks up a derived unit or building entry by {@link ObjectNames}. */
  getActor(actorId: ObjectNames): LearnActorEntry | undefined;

  /** Looks up a derived upgrade/research entry by {@link ResearchType}. */
  getUpgrade(upgradeId: ResearchType): LearnUpgradeEntry | undefined;

  /** Looks up a derived spell/ability entry by {@link SpellType}. */
  getSpell(spellId: SpellType): LearnSpellEntry | undefined;

  /** Returns all core RTS mechanics articles. */
  getMechanics(): readonly LearnMechanicArticle[];
}
