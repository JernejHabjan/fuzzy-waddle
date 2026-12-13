import {
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  signal,
  viewChildren
} from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { ActivatedRoute, type ParamMap } from "@angular/router";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";
import { FactionType, ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { AtlasSpriteComponent } from "../../components/atlas-sprite/atlas-sprite.component";
import { LearnActorDetailComponent } from "./components/learn-actor-detail/learn-actor-detail.component";
import { LearnTechTreeComponent } from "./components/learn-tech-tree/learn-tech-tree.component";
import type {
  LearnActorEntry,
  LearnBuildingCategoryGroup,
  LearnFactionSummary,
  LearnMechanicArticle,
  LearnSpellEntry,
  LearnTabId,
  LearnUnitRole,
  LearnUpgradeEntry
} from "./models/learn-models";
import { LearnCatalogService } from "./services/learn-catalog.service";
import { formatSeconds as formatDurationSeconds } from "./services/learn-definition-formatters";

interface LearnTabDefinition {
  readonly id: LearnTabId;
  readonly label: string;
}

type LearnUnitRoleFilter = "all" | LearnUnitRole;
type LearnUpgradeFilter = "all" | "unit-upgrade" | "spell-unlock" | "innate-spell";

const VALID_TABS: readonly LearnTabDefinition[] = [
  { id: "overview", label: "Faction Overview" },
  { id: "tech-tree", label: "Tech Tree" },
  { id: "units", label: "Units" },
  { id: "buildings", label: "Buildings" },
  { id: "upgrades", label: "Upgrades & Abilities" },
  { id: "mechanics", label: "Game Mechanics" }
];

const UNIT_ROLE_FILTERS: readonly { readonly id: LearnUnitRoleFilter; readonly label: string }[] = [
  { id: "all", label: "All Units" },
  { id: "worker", label: "Workers" },
  { id: "melee", label: "Melee" },
  { id: "ranged", label: "Ranged" },
  { id: "caster", label: "Casters" },
  { id: "flying", label: "Flying" },
  { id: "siege", label: "Siege" },
  { id: "naval", label: "Naval" }
];

const UPGRADE_FILTERS: readonly { readonly id: LearnUpgradeFilter; readonly label: string }[] = [
  { id: "all", label: "All" },
  { id: "unit-upgrade", label: "Unit Upgrades" },
  { id: "spell-unlock", label: "Spell Research" },
  { id: "innate-spell", label: "Innate Abilities" }
];

/**
 * Interactive Ashes of the Ancients encyclopedia reachable from the home menu (`/aota/learn`).
 * Presents factions, units, buildings, interactive tech trees, upgrades/abilities, and core RTS mechanics
 * derived directly from live gameplay definitions via {@link LearnCatalogService}.
 */
@Component({
  selector: "probable-waffle-learn",
  imports: [HomeNavComponent, AtlasSpriteComponent, LearnActorDetailComponent, LearnTechTreeComponent],
  templateUrl: "./learn.component.html",
  styleUrl: "./learn.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: AngularHost.contentFlexFullHeight
})
export class LearnComponent {
  private readonly catalogService = inject(LearnCatalogService);
  private readonly activatedRoute = inject(ActivatedRoute, { optional: true });

  /** Tab buttons queried for roving arrow-key focus movement in the tablist. */
  private readonly tabButtons = viewChildren<ElementRef<HTMLButtonElement>>("tabButton");

  /** Full definition-derived catalog snapshot. */
  protected readonly catalog = this.catalogService.getCatalog();
  protected readonly tabs = VALID_TABS;
  protected readonly unitRoleFilters = UNIT_ROLE_FILTERS;
  protected readonly upgradeFilters = UPGRADE_FILTERS;

  /** Currently displayed top-level encyclopedia section. */
  protected readonly activeTab = signal<LearnTabId>("overview");
  /** Currently inspected faction across Overview, Tech Tree, Units, Buildings, and Upgrades tabs. */
  protected readonly selectedFactionType = signal<FactionType>(
    this.catalog.factions[0]?.factionType ?? FactionType.Tivara
  );
  /** Currently inspected unit or building ID for the detail panel. */
  protected readonly selectedActorId = signal<ObjectNames | null>(null);
  /** Live search query filtering visible rosters, tech nodes, upgrades, and mechanics. */
  protected readonly searchQuery = signal<string>("");
  /** Active role filter inside the Units tab. */
  protected readonly selectedUnitRole = signal<LearnUnitRoleFilter>("all");
  /** Active filter inside the Upgrades & Abilities tab. */
  protected readonly selectedUpgradeFilter = signal<LearnUpgradeFilter>("all");
  /** Active category filter inside the Game Mechanics tab (`all` or category title). */
  protected readonly selectedMechanicCategory = signal<string>("all");

  /** Resolved active faction summary. */
  protected readonly activeFaction = computed<LearnFactionSummary | undefined>(() => {
    const type = this.selectedFactionType();
    return this.catalog.factions.find((faction) => faction.factionType === type) ?? this.catalog.factions[0];
  });

  /** Resolved currently inspected actor entry, falling back to the active faction's primary unit or main hall. */
  protected readonly selectedActor = computed<LearnActorEntry | null>(() => {
    const explicitId = this.selectedActorId();
    if (explicitId && this.catalog.actorsById[explicitId]) {
      return this.catalog.actorsById[explicitId] ?? null;
    }
    const faction = this.activeFaction();
    if (!faction) {
      return null;
    }
    if (this.activeTab() === "units") {
      const firstUnit = this.filteredUnits()[0] ?? this.factionUnits()[0];
      return firstUnit ?? null;
    }
    return this.catalog.actorsById[faction.mainBuildingId] ?? null;
  });

  /** All units belonging to the active faction. */
  protected readonly factionUnits = computed<readonly LearnActorEntry[]>(() => {
    const faction = this.activeFaction();
    if (!faction) {
      return [];
    }
    return faction.unitIds
      .map((id) => this.catalog.actorsById[id])
      .filter((entry): entry is LearnActorEntry => Boolean(entry));
  });

  /** Active faction units filtered by role chip and search query. */
  protected readonly filteredUnits = computed<readonly LearnActorEntry[]>(() => {
    const role = this.selectedUnitRole();
    const query = this.searchQuery().trim().toLowerCase();
    return this.factionUnits().filter((unit) => {
      if (role !== "all" && unit.unitRole !== role) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        unit.name.toLowerCase().includes(query) ||
        unit.description.toLowerCase().includes(query) ||
        (unit.unitRole ?? "").toLowerCase().includes(query)
      );
    });
  });

  /** Active faction building groups filtered by search query. */
  protected readonly filteredBuildingGroups = computed<readonly LearnBuildingCategoryGroup[]>(() => {
    const faction = this.activeFaction();
    if (!faction) {
      return [];
    }
    const query = this.searchQuery().trim().toLowerCase();
    if (!query) {
      return faction.buildingGroups;
    }
    return faction.buildingGroups
      .map((group) => ({
        ...group,
        buildingIds: group.buildingIds.filter((id) => {
          const building = this.catalog.actorsById[id];
          if (!building) {
            return false;
          }
          return (
            building.name.toLowerCase().includes(query) ||
            building.description.toLowerCase().includes(query) ||
            group.name.toLowerCase().includes(query)
          );
        })
      }))
      .filter((group) => group.buildingIds.length > 0);
  });

  /** Active faction upgrades filtered by upgrade kind and search query. */
  protected readonly filteredUpgrades = computed<readonly LearnUpgradeEntry[]>(() => {
    const faction = this.activeFaction();
    const filter = this.selectedUpgradeFilter();
    if (!faction || filter === "innate-spell") {
      return [];
    }
    const query = this.searchQuery().trim().toLowerCase();
    return faction.upgradeIds
      .map((id) => this.catalog.upgradesById[id])
      .filter((entry): entry is LearnUpgradeEntry => Boolean(entry))
      .filter((entry) => {
        if (filter !== "all" && entry.kind !== filter) {
          return false;
        }
        if (!query) {
          return true;
        }
        return entry.name.toLowerCase().includes(query) || entry.description.toLowerCase().includes(query);
      });
  });

  /** Active faction innate spells (those available without research) filtered by search query. */
  protected readonly filteredInnateSpells = computed<readonly LearnSpellEntry[]>(() => {
    const faction = this.activeFaction();
    const filter = this.selectedUpgradeFilter();
    if (!faction || (filter !== "all" && filter !== "innate-spell")) {
      return [];
    }
    const query = this.searchQuery().trim().toLowerCase();
    return faction.spellIds
      .map((id) => this.catalog.spellsById[id])
      .filter((spell): spell is LearnSpellEntry => spell !== undefined && spell.requiresResearch === null)
      .filter((spell) => {
        if (!query) {
          return true;
        }
        return spell.name.toLowerCase().includes(query) || spell.description.toLowerCase().includes(query);
      });
  });

  /** Distinct mechanic categories for the Game Mechanics filter bar. */
  protected readonly mechanicCategories = computed<readonly string[]>(() => {
    const categories = new Set<string>();
    for (const article of this.catalog.mechanics) {
      categories.add(article.category);
    }
    return ["all", ...Array.from(categories)];
  });

  /** Game mechanics articles filtered by category and search query. */
  protected readonly filteredMechanics = computed<readonly LearnMechanicArticle[]>(() => {
    const category = this.selectedMechanicCategory();
    const query = this.searchQuery().trim().toLowerCase();
    return this.catalog.mechanics.filter((article) => {
      if (category !== "all" && article.category !== category) {
        return false;
      }
      if (!query) {
        return true;
      }
      return (
        article.title.toLowerCase().includes(query) ||
        article.summary.toLowerCase().includes(query) ||
        article.details.some((detail) => detail.toLowerCase().includes(query))
      );
    });
  });

  /** Signature faction units showcased on the Faction Overview tab (excluding generic workers). */
  protected readonly featuredUnits = computed<readonly LearnActorEntry[]>(() => {
    return this.factionUnits()
      .filter((unit) => unit.unitRole !== "worker")
      .slice(0, 6);
  });

  /** Signature faction core buildings showcased on the Faction Overview tab. */
  protected readonly featuredBuildings = computed<readonly LearnActorEntry[]>(() => {
    const faction = this.activeFaction();
    if (!faction) {
      return [];
    }
    const coreGroup = faction.buildingGroups[0]?.buildingIds ?? faction.buildingIds;
    return coreGroup
      .slice(0, 6)
      .map((id) => this.catalog.actorsById[id])
      .filter((entry): entry is LearnActorEntry => Boolean(entry));
  });

  /** Matching faction units and buildings surfaced on the Overview tab when a search query is active. */
  protected readonly overviewSearchActors = computed<readonly LearnActorEntry[]>(() => {
    const query = this.searchQuery().trim().toLowerCase();
    const faction = this.activeFaction();
    if (!query || !faction) {
      return [];
    }

    const ids = [...faction.unitIds, ...faction.buildingIds];
    const seen = new Set<ObjectNames>();
    const matches: LearnActorEntry[] = [];
    for (const id of ids) {
      if (seen.has(id)) {
        continue;
      }
      seen.add(id);
      const actor = this.catalog.actorsById[id];
      if (
        actor &&
        (actor.name.toLowerCase().includes(query) ||
          actor.description.toLowerCase().includes(query) ||
          (actor.unitRole ?? "").toLowerCase().includes(query))
      ) {
        matches.push(actor);
      }
    }
    return matches;
  });

  constructor() {
    if (this.activatedRoute?.queryParamMap) {
      this.activatedRoute.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
        this.applyQueryParams(params);
      });
    } else if (this.activatedRoute?.snapshot?.queryParamMap) {
      this.applyQueryParams(this.activatedRoute.snapshot.queryParamMap);
    }
  }

  /** Switches the active Learn section tab and ensures a sensible default actor is selected. */
  protected selectTab(tabId: LearnTabId): void {
    this.activeTab.set(tabId);
    const faction = this.activeFaction();
    if (!faction) {
      return;
    }

    const currentActor = this.selectedActor();
    if (tabId === "units" && (!currentActor || currentActor.kind !== "unit")) {
      const firstUnit = this.factionUnits()[0];
      if (firstUnit) {
        this.selectedActorId.set(firstUnit.id);
      }
    } else if (
      (tabId === "buildings" || tabId === "tech-tree") &&
      (!currentActor || currentActor.kind !== "building")
    ) {
      this.selectedActorId.set(faction.mainBuildingId);
    }
  }

  /** Handles WAI-ARIA tablist keyboard navigation (ArrowLeft, ArrowRight, Home, End). */
  protected onTabKeydown(event: KeyboardEvent, currentIndex: number): void {
    const tabCount = this.tabs.length;
    let nextIndex = -1;

    if (event.key === "ArrowRight") {
      nextIndex = (currentIndex + 1) % tabCount;
    } else if (event.key === "ArrowLeft") {
      nextIndex = (currentIndex - 1 + tabCount) % tabCount;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = tabCount - 1;
    } else {
      return;
    }

    event.preventDefault();
    const targetTab = this.tabs[nextIndex];
    if (targetTab) {
      this.selectTab(targetTab.id);
      const button = this.tabButtons()[nextIndex]?.nativeElement;
      button?.focus();
      button?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
    }
  }

  /** Switches the active faction and resets selection to a valid actor belonging to that faction. */
  protected selectFaction(factionType: FactionType): void {
    this.selectedFactionType.set(factionType);
    const faction = this.catalog.factions.find((entry) => entry.factionType === factionType);
    if (!faction) {
      return;
    }

    const currentActor = this.selectedActor();
    if (currentActor && currentActor.factionTypes.includes(factionType)) {
      return;
    }

    if (this.activeTab() === "units") {
      this.selectedActorId.set(faction.unitIds[0] ?? faction.mainBuildingId);
    } else {
      this.selectedActorId.set(faction.mainBuildingId);
    }
  }

  /** Selects an actor for inspection, switching faction and tab automatically when navigating cross-references. */
  protected inspectActor(actorId: ObjectNames, keepCurrentTab = false): void {
    const entry = this.catalog.actorsById[actorId];
    if (!entry) {
      return;
    }

    if (!entry.factionTypes.includes(this.selectedFactionType()) && entry.factionTypes.length > 0) {
      this.selectedFactionType.set(entry.factionTypes[0]!);
    }

    this.selectedActorId.set(entry.id);

    if (!keepCurrentTab) {
      const targetTab: LearnTabId = entry.kind === "unit" ? "units" : "buildings";
      if (this.activeTab() !== "tech-tree" && this.activeTab() !== targetTab) {
        this.activeTab.set(targetTab);
      }
    }
  }

  /** Updates the search query from the search input element. */
  protected onSearchInput(event: Event): void {
    const target = event.target as HTMLInputElement | null;
    this.searchQuery.set(target?.value ?? "");
  }

  /** Clears the active search query. */
  protected clearSearch(): void {
    this.searchQuery.set("");
  }

  /** Updates the unit role filter inside the Units tab. */
  protected setUnitRole(role: LearnUnitRoleFilter): void {
    this.selectedUnitRole.set(role);
  }

  /** Updates the upgrade kind filter inside the Upgrades & Abilities tab. */
  protected setUpgradeFilter(filter: LearnUpgradeFilter): void {
    this.selectedUpgradeFilter.set(filter);
  }

  /** Updates the category filter inside the Game Mechanics tab. */
  protected setMechanicCategory(category: string): void {
    this.selectedMechanicCategory.set(category);
  }

  /** Resolves an actor entry by ID for template lookups without arrow functions. */
  protected getActor(actorId: ObjectNames): LearnActorEntry | undefined {
    return this.catalog.actorsById[actorId];
  }

  /** Formats millisecond durations into compact second strings. */
  protected formatSeconds(durationMs: number | null): string {
    if (durationMs === null || durationMs <= 0) {
      return "—";
    }
    return formatDurationSeconds(durationMs);
  }

  /** Applies optional deep-link query params (`tab`, `faction`, `actor`) reactively on route updates. */
  private applyQueryParams(params: ParamMap): void {
    const factionParam = params.get("faction");
    if (factionParam) {
      const normalized = factionParam.toLowerCase();
      const matchedFaction = this.catalog.factions.find(
        (faction) => faction.name.toLowerCase() === normalized || String(faction.factionType) === factionParam
      );
      if (matchedFaction) {
        this.selectedFactionType.set(matchedFaction.factionType);
      }
    }

    const tabParam = params.get("tab") as LearnTabId | null;
    if (tabParam && VALID_TABS.some((tab) => tab.id === tabParam)) {
      this.activeTab.set(tabParam);
    }

    const actorParam = params.get("actor") as ObjectNames | null;
    if (actorParam && this.catalog.actorsById[actorParam]) {
      this.inspectActor(actorParam, true);
    } else {
      this.selectedActorId.set(null);
    }
  }
}
