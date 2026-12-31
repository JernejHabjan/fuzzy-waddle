import { ChangeDetectionStrategy, Component, computed, input, linkedSignal, output } from "@angular/core";
import { getDefaultTeamColorForFaction, type ObjectNames, type ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import type { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import { AtlasSpriteComponent } from "../../../../components/atlas-sprite/atlas-sprite.component";
import { formatSeconds as formatDurationSeconds, RESOURCE_LABELS } from "../../services/learn-definition-formatters";
import type {
  LearnActorEntry,
  LearnCatalogSnapshot,
  LearnLevelSnapshot,
  LearnSpellEntry,
  LearnUpgradeEntry
} from "../../models/learn-models";

/**
 * Displays the complete definition-derived inspector panel for a selected unit or building,
 * including interactive level scaling, weapons, strong/weak matchups, abilities, upgrades, and tech links.
 */
@Component({
  selector: "probable-waffle-learn-actor-detail",
  imports: [AtlasSpriteComponent],
  templateUrl: "./learn-actor-detail.component.html",
  styleUrl: "./learn-actor-detail.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LearnActorDetailComponent {
  /** Selected unit or building entry to inspect. */
  readonly actor = input.required<LearnActorEntry>();
  /** Complete Learn catalog used to resolve linked actors, spells, and upgrades. */
  readonly catalog = input.required<LearnCatalogSnapshot>();

  /** Emits when the user clicks a linked unit or building chip (e.g. prerequisite, producer, or matchup target). */
  readonly selectActor = output<ObjectNames>();

  /** Currently inspected rank level (1..maxLevel), reset to 1 whenever the selected actor changes. */
  protected readonly selectedLevel = linkedSignal({
    source: this.actor,
    computation: () => 1
  });

  /** Available level tabs for multi-rank units. */
  protected readonly availableLevels = computed(() => this.actor().levels.map((snapshot) => snapshot.level));

  /** Active combat and durability snapshot for the chosen rank level. */
  protected readonly activeLevelSnapshot = computed<LearnLevelSnapshot | null>(() => {
    const levels = this.actor().levels;
    if (levels.length === 0) {
      return null;
    }
    return levels.find((entry) => entry.level === this.selectedLevel()) ?? levels[0] ?? null;
  });

  protected readonly activeSprite = computed(() => this.activeLevelSnapshot()?.sprite ?? this.actor().sprite);
  /** Default team-color hex used to recolor the inspected actor's portrait preview. */
  protected readonly actorTeamColor = computed(() => getDefaultTeamColorForFaction(this.actor().factionTypes[0]));

  /** Resolved active spells usable by this actor. */
  protected readonly actorSpells = computed<LearnSpellEntry[]>(() => {
    const spellsById = this.catalog().spellsById;
    return this.actor()
      .spellIds.map((spellId) => spellsById[spellId])
      .filter((entry): entry is LearnSpellEntry => Boolean(entry));
  });

  /** Resolved upgrades affecting this unit (rank upgrades + spell unlocks). */
  protected readonly actorUpgrades = computed<LearnUpgradeEntry[]>(() => {
    const upgradesById = this.catalog().upgradesById;
    return this.actor()
      .upgradeIds.map((upgradeId) => upgradesById[upgradeId])
      .filter((entry): entry is LearnUpgradeEntry => Boolean(entry));
  });

  /** Resolved upgrades researched inside this building. */
  protected readonly buildingResearches = computed<LearnUpgradeEntry[]>(() => {
    const upgradesById = this.catalog().upgradesById;
    return this.actor()
      .researchesUpgradeIds.map((upgradeId) => upgradesById[upgradeId])
      .filter((entry): entry is LearnUpgradeEntry => Boolean(entry));
  });

  /** Switches the previewed unit rank level. */
  protected setLevel(level: number): void {
    this.selectedLevel.set(level);
  }

  /** Navigates to another actor referenced by this card. */
  protected navigateToActor(actorId: ObjectNames): void {
    this.selectActor.emit(actorId);
  }

  /** Resolves the default team-color hex for a linked actor entry. */
  protected getActorTeamColor(entry: LearnActorEntry): number {
    return getDefaultTeamColorForFaction(entry.factionTypes[0]);
  }

  /** Resolves an actor entry by ID for linked chip rendering. */
  protected getActorEntry(actorId: ObjectNames): LearnActorEntry | undefined {
    return this.catalog().actorsById[actorId];
  }

  /** Resolves a human-readable spell name by {@link SpellType}. */
  protected getSpellName(spellId: SpellType): string {
    return this.catalog().spellsById[spellId]?.name ?? spellId;
  }

  /** Formats millisecond durations into compact second strings. */
  protected formatSeconds(durationMs: number | null): string {
    if (durationMs === null || durationMs <= 0) {
      return "—";
    }
    return formatDurationSeconds(durationMs);
  }

  /** Formats a rank number with its in-game tier title. */
  protected formatRankLabel(level: number): string {
    if (level === 2) return "Lv 2 • Elite";
    if (level === 3) return "Lv 3 • Master";
    return `Lv ${level}`;
  }

  /** Formats drop-off resource names cleanly for display. */
  protected formatDropOffList(resources: readonly ResourceType[]): string {
    return resources.map((item) => RESOURCE_LABELS[item] ?? item).join(", ");
  }
}
