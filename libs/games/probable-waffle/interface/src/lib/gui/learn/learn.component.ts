import { BreakpointObserver } from "@angular/cdk/layout";
import {
  afterRenderEffect,
  ChangeDetectionStrategy,
  Component,
  computed,
  type ElementRef,
  inject,
  signal,
  viewChild
} from "@angular/core";
import { takeUntilDestroyed, toSignal } from "@angular/core/rxjs-interop";
import { ActivatedRoute, type ParamMap, type Params, Router, RouterLink } from "@angular/router";
import { map } from "rxjs";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";
import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";
import {
  AOTA_CAMPAIGN_PROGRESSION_REGISTRY,
  createInitialCampaignProfile
} from "@fuzzy-waddle/probable-waffle-campaign";
import {
  type CampaignProfileData,
  FactionType,
  getDefaultTeamColorForFaction,
  ObjectNames
} from "@fuzzy-waddle/probable-waffle-protocol";
import { AtlasSpriteComponent } from "../../components/atlas-sprite/atlas-sprite.component";
import { CampaignProfileService } from "../campaign/campaign-profile.service";
import { getFactionPresentation } from "../shared/faction-selector/faction-presentation";
import { LearnActorDetailComponent } from "./components/learn-actor-detail/learn-actor-detail.component";
import { LearnCampaignCodexComponent } from "./components/learn-campaign-codex/learn-campaign-codex.component";
import { LearnTechTreeComponent } from "./components/learn-tech-tree/learn-tech-tree.component";
import type {
  LearnActorEntry,
  LearnBuildingCategoryGroup,
  LearnCampaignCodexSnapshot,
  LearnCampaignTabId,
  LearnFactionSummary,
  LearnFactionTabId,
  LearnMechanicArticle,
  LearnSectionView,
  LearnSpellEntry,
  LearnUnitRole,
  LearnUpgradeEntry
} from "./models/learn-models";
import { LearnCampaignCodexService } from "./services/learn-campaign-codex.service";
import { LearnCatalogService } from "./services/learn-catalog.service";
import { formatSeconds as formatDurationSeconds } from "./services/learn-definition-formatters";

interface LearnFactionTabDefinition {
  readonly id: LearnFactionTabId;
  readonly label: string;
}

interface WelcomeGuideStep {
  readonly step: string;
  readonly title: string;
  readonly summary: string;
}

interface WelcomeGameFact {
  readonly label: string;
  readonly value: string;
  readonly detail: string;
}

type LearnUnitRoleFilter = "all" | LearnUnitRole;
type LearnUpgradeFilter = "all" | "unit-upgrade" | "spell-unlock" | "innate-spell";

const FACTION_TABS: readonly LearnFactionTabDefinition[] = [
  { id: "overview", label: "Faction Overview" },
  { id: "tech-tree", label: "Tech Tree" },
  { id: "units", label: "Units" },
  { id: "buildings", label: "Buildings" },
  { id: "upgrades", label: "Upgrades & Abilities" }
];

const WELCOME_GUIDE_STEPS: readonly WelcomeGuideStep[] = [
  {
    step: "01",
    title: "Establish Your Economy",
    summary:
      "Start with your Main Hall and workers. Harvest Wood, Stone, Minerals, and Food while building houses to raise your population cap and drop-off structures near distant deposits."
  },
  {
    step: "02",
    title: "Expand & Fortify",
    summary:
      "Claim map control early with Watch Towers, Wooden or Stone Walls, Gates, Moats, and faction traps. Walls also create high-ground firing positions for ranged defenders."
  },
  {
    step: "03",
    title: "Climb the Tech Tree",
    summary:
      "Construct core military halls to unlock advanced spellcasters, siege workshops, naval docks, and rank upgrades that boost health, damage, and transport capacity."
  },
  {
    step: "04",
    title: "Scout, Counter & Conquer",
    summary:
      "Adapt your army composition to the opponent: pair melee frontlines with anti-air ranged units, siege engines against fortifications, and spellcasters to swing decisive battles."
  }
];

const WELCOME_GAME_FACTS: readonly WelcomeGameFact[] = [
  {
    label: "Genre",
    value: "Classic Base-Building RTS",
    detail: "Real-time resource gathering, construction, tech progression, and tactical army micro."
  },
  {
    label: "Playable Factions",
    value: "2 Asymmetric Empires",
    detail: "Tivara's desert legions & solar rites versus Skaduwee's frostborn vanguard & aerial scouts."
  },
  {
    label: "Core Systems",
    value: "Terrain, Siege & Magic",
    detail: "High-ground range bonuses, navigable walls, water transports, traps, and researchable spells."
  },
  {
    label: "Match Goal",
    value: "Out-Macro & Destroy",
    detail: "Outgrow your rivals economically and dismantle their production and stronghold."
  }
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
 * Opens on a game-wide Welcome Guide with no faction pre-selected, separates generic Game Mechanics
 * from faction-specific inspection, and keeps every view and entity linkable via URL query params
 * so browser Back/Forward navigation works across the codex.
 */
@Component({
  selector: "probable-waffle-learn",
  imports: [
    RouterLink,
    HomeNavComponent,
    AtlasSpriteComponent,
    LearnActorDetailComponent,
    LearnCampaignCodexComponent,
    LearnTechTreeComponent
  ],
  templateUrl: "./learn.component.html",
  styleUrl: "./learn.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: AngularHost.contentFlexFullHeight
})
export class LearnComponent {
  private readonly catalogService = inject(LearnCatalogService);
  private readonly campaignCodexService = inject(LearnCampaignCodexService);
  private readonly campaignProfileService = inject(CampaignProfileService, { optional: true });
  private readonly activatedRoute = inject(ActivatedRoute, { optional: true });
  private readonly router = inject(Router, { optional: true });
  private readonly fallbackProfileData: CampaignProfileData = {
    profile: createInitialCampaignProfile(AOTA_CAMPAIGN_PROGRESSION_REGISTRY),
    completedMissions: []
  };

  /** Full definition-derived catalog snapshot. */
  protected readonly catalog = this.catalogService.getCatalog();
  protected readonly factionTabs = FACTION_TABS;
  protected readonly getFactionPresentation = getFactionPresentation;
  protected readonly welcomeSteps = WELCOME_GUIDE_STEPS;
  protected readonly welcomeFacts = WELCOME_GAME_FACTS;
  protected readonly unitRoleFilters = UNIT_ROLE_FILTERS;
  protected readonly upgradeFilters = UPGRADE_FILTERS;

  /** Active top-level view (`overview` welcome guide, `mechanics`, or `faction`). */
  protected readonly activeSection = signal<LearnSectionView>("overview");
  /** Active faction when inspecting a faction codex, or `null` on generic Overview / Game Mechanics views. */
  protected readonly selectedFactionType = signal<FactionType | null>(null);
  /** Active sub-tab when inspecting a faction. */
  protected readonly activeFactionTab = signal<LearnFactionTabId>("overview");
  /** Active sub-tab when inspecting the Campaign Codex & Mastery section. */
  protected readonly activeCampaignTab = signal<LearnCampaignTabId>("bestiary");
  /** Selected entry ID inside the Campaign Codex (e.g. bestiary card). */
  protected readonly selectedCampaignEntryId = signal<string | null>(null);
  /** Currently inspected unit or building ID for the detail panel. */
  protected readonly selectedActorId = signal<ObjectNames | null>(null);
  protected readonly compactLayout = toSignal(
    inject(BreakpointObserver)
      .observe("(max-width: 980px)")
      .pipe(map(({ matches }) => matches)),
    { initialValue: false }
  );
  protected readonly actorPageOpen = computed(() => {
    const tab = this.activeFactionTab();
    return (
      this.compactLayout() &&
      this.selectedActorId() !== null &&
      (tab === "units" || tab === "buildings" || tab === "tech-tree")
    );
  });
  private readonly actorList = viewChild<ElementRef<HTMLElement>>("actorList");
  private readonly actorBackLink = viewChild<ElementRef<HTMLAnchorElement>>("actorBackLink");

  /** Live search query filtering visible rosters, tech nodes, upgrades, and mechanics. */
  protected readonly searchQuery = signal<string>("");
  /** Active role filter inside the Units tab. */
  protected readonly selectedUnitRole = signal<LearnUnitRoleFilter>("all");
  /** Active filter inside the Upgrades & Abilities tab. */
  protected readonly selectedUpgradeFilter = signal<LearnUpgradeFilter>("all");
  /** Active category filter inside the Game Mechanics tab (`all` or category title). */
  protected readonly selectedMechanicCategory = signal<string>("all");

  /** Live Campaign Codex & Mastery snapshot derived from profile progress and authored campaign registries. */
  protected readonly campaignCodexSnapshot = computed<LearnCampaignCodexSnapshot>(() => {
    const profileData = this.campaignProfileService?.profileData() ?? this.fallbackProfileData;
    return this.campaignCodexService.buildSnapshot(profileData);
  });

  /** Resolved active faction summary, or `null` when no faction is selected. */
  protected readonly activeFaction = computed<LearnFactionSummary | null>(() => {
    const type = this.selectedFactionType();
    if (type === null) {
      return null;
    }
    return this.catalog.factions.find((faction) => faction.factionType === type) ?? null;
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
    if (this.activeFactionTab() === "units") {
      const firstUnit = this.filteredUnits()[0] ?? this.factionUnits()[0];
      return firstUnit ?? null;
    }
    return this.catalog.actorsById[faction.mainBuildingId] ?? null;
  });

  protected readonly workspaceActorId = computed(() => {
    return this.compactLayout() ? this.selectedActorId() : (this.selectedActor()?.id ?? null);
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

  /** Signature faction units showcased on the Faction Overview sub-tab (excluding generic workers). */
  protected readonly featuredUnits = computed<readonly LearnActorEntry[]>(() => {
    return this.factionUnits()
      .filter((unit) => unit.unitRole !== "worker")
      .slice(0, 6);
  });

  /** Signature faction core buildings showcased on the Faction Overview sub-tab. */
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

  /** Matching actors surfaced on the Welcome Guide (across all factions) or Faction Overview when searching. */
  protected readonly overviewSearchActors = computed<readonly LearnActorEntry[]>(() => {
    const query = this.searchQuery().trim().toLowerCase();
    if (!query) {
      return [];
    }

    const faction = this.activeFaction();
    const ids = faction
      ? [...faction.unitIds, ...faction.buildingIds]
      : this.catalog.factions.flatMap((entry) => [...entry.unitIds, ...entry.buildingIds]);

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
    let wasActorPageOpen = false;
    afterRenderEffect({
      write: () => {
        if (this.actorPageOpen()) {
          // Re-focus the detail entry point when following another actor link within the same tab.
          this.selectedActorId();
          this.actorBackLink()?.nativeElement.focus();
        } else if (wasActorPageOpen && this.compactLayout()) {
          this.actorList()?.nativeElement.focus();
        }
        wasActorPageOpen = this.actorPageOpen();
      }
    });

    if (this.activatedRoute?.queryParamMap) {
      this.activatedRoute.queryParamMap.pipe(takeUntilDestroyed()).subscribe((params) => {
        this.applyQueryParams(params);
      });
    } else if (this.activatedRoute?.snapshot?.queryParamMap) {
      this.applyQueryParams(this.activatedRoute.snapshot.queryParamMap);
    }
  }

  /** Returns URL query params for selecting a top-level faction section. */
  protected getFactionQueryParams(faction: LearnFactionSummary, tab: LearnFactionTabId = "overview"): Params {
    const slug = this.getFactionSlug(faction.factionType);
    return tab === "overview" ? { faction: slug } : { faction: slug, tab };
  }

  /** Returns URL query params for a sub-tab inside the currently selected faction. */
  protected getActiveFactionTabQueryParams(tab: LearnFactionTabId): Params {
    const faction = this.activeFaction();
    if (!faction) {
      return {};
    }
    return this.getFactionQueryParams(faction, tab);
  }

  /** Returns URL query params for inspecting a specific actor (preserving current tab when requested). */
  protected getActorQueryParams(actorId: ObjectNames, keepCurrentTab = false): Params {
    const entry = this.catalog.actorsById[actorId];
    if (!entry) {
      return {};
    }

    const currentFaction = this.selectedFactionType();
    const resolvedFaction =
      currentFaction !== null && entry.factionTypes.includes(currentFaction)
        ? currentFaction
        : (entry.factionTypes[0] ?? this.catalog.factions[0]?.factionType ?? FactionType.Tivara);

    let targetTab: LearnFactionTabId;
    if (keepCurrentTab && this.activeSection() === "faction") {
      targetTab = this.activeFactionTab();
    } else if (this.activeSection() === "faction" && this.activeFactionTab() === "tech-tree") {
      targetTab = "tech-tree";
    } else {
      targetTab = entry.kind === "unit" ? "units" : "buildings";
    }

    return {
      faction: this.getFactionSlug(resolvedFaction),
      tab: targetTab,
      actor: entry.id
    };
  }

  /** Navigates via Router query params so actor inspection pushes browser history and remains linkable. */
  protected inspectActor(actorId: ObjectNames, keepCurrentTab = false): void {
    const entry = this.catalog.actorsById[actorId];
    if (!entry) {
      return;
    }

    const queryParams = this.getActorQueryParams(actorId, keepCurrentTab);
    if (this.router && this.activatedRoute) {
      void this.router.navigate([], {
        relativeTo: this.activatedRoute,
        queryParams
      });
      return;
    }

    const currentFaction = this.selectedFactionType();
    const resolvedFaction =
      currentFaction !== null && entry.factionTypes.includes(currentFaction)
        ? currentFaction
        : (entry.factionTypes[0] ?? FactionType.Tivara);
    this.activeSection.set("faction");
    this.selectedFactionType.set(resolvedFaction);
    this.activeFactionTab.set((queryParams["tab"] as LearnFactionTabId | undefined) ?? "units");
    this.selectedActorId.set(entry.id);
  }

  /** Navigates to a Campaign Codex sub-tab while preserving URL deep-linking. */
  protected onCampaignTabSelect(tab: LearnCampaignTabId): void {
    if (this.router && this.activatedRoute) {
      void this.router.navigate([], {
        relativeTo: this.activatedRoute,
        queryParams: { section: "campaign", tab }
      });
      return;
    }
    this.activeSection.set("campaign");
    this.activeCampaignTab.set(tab);
    this.selectedCampaignEntryId.set(null);
  }

  /** Navigates to a selected Campaign Codex entry while preserving URL deep-linking. */
  protected onCampaignEntrySelect(entryId: string | null): void {
    if (this.router && this.activatedRoute) {
      void this.router.navigate([], {
        relativeTo: this.activatedRoute,
        queryParams: {
          section: "campaign",
          tab: this.activeCampaignTab(),
          ...(entryId ? { entry: entryId } : {})
        }
      });
      return;
    }
    this.selectedCampaignEntryId.set(entryId);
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

  /** Resolves the default team-color hex used to recolor faction sprites in Learn previews. */
  protected getFactionTeamColor(factionType: FactionType | null | undefined): number {
    return getDefaultTeamColorForFaction(factionType);
  }

  /** Resolves the default team-color hex for a catalog actor (first owning faction when present). */
  protected getActorTeamColor(actor: LearnActorEntry): number {
    return getDefaultTeamColorForFaction(actor.factionTypes[0]);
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

  /** Maps a faction enum value to a clean lowercase URL slug (`tivara`, `skaduwee`). */
  protected getFactionSlug(factionType: FactionType): string {
    const match = this.catalog.factions.find((faction) => faction.factionType === factionType);
    return match ? match.name.toLowerCase() : String(factionType);
  }

  /** Resolves a faction from a URL slug or numeric enum string. */
  private resolveFactionFromParam(factionParam: string | null): LearnFactionSummary | null {
    if (!factionParam) {
      return null;
    }
    const normalized = factionParam.toLowerCase();
    return (
      this.catalog.factions.find(
        (faction) => faction.name.toLowerCase() === normalized || String(faction.factionType) === factionParam
      ) ?? null
    );
  }

  /** Applies URL query params (`section`, `faction`, `tab`, `actor`) reactively so Back/Forward restores state. */
  private applyQueryParams(params: ParamMap): void {
    const sectionParam = params.get("section");
    const factionParam = params.get("faction");
    const tabParam = params.get("tab");
    const actorParam = params.get("actor") as ObjectNames | null;

    const validActor = actorParam ? (this.catalog.actorsById[actorParam] ?? null) : null;
    const matchedFaction = this.resolveFactionFromParam(factionParam);

    if (sectionParam === "campaign") {
      const validCampaignTabs: readonly LearnCampaignTabId[] = ["bestiary", "lore", "progression", "mastery"];
      const resolvedCampaignTab = validCampaignTabs.includes(tabParam as LearnCampaignTabId)
        ? (tabParam as LearnCampaignTabId)
        : "bestiary";
      this.activeSection.set("campaign");
      this.selectedFactionType.set(null);
      this.activeFactionTab.set("overview");
      this.selectedActorId.set(null);
      this.activeCampaignTab.set(resolvedCampaignTab);
      this.selectedCampaignEntryId.set(params.get("entry"));
      void this.campaignProfileService?.load();
      return;
    }

    if (sectionParam === "mechanics" || (tabParam === "mechanics" && !matchedFaction && !validActor)) {
      this.activeSection.set("mechanics");
      this.selectedFactionType.set(null);
      this.activeFactionTab.set("overview");
      this.selectedActorId.set(null);
      return;
    }

    const isFactionTab = (value: string | null): value is LearnFactionTabId =>
      value !== null && FACTION_TABS.some((tab) => tab.id === value);

    if (matchedFaction || validActor || (tabParam && tabParam !== "overview" && isFactionTab(tabParam))) {
      const resolvedFactionType =
        matchedFaction?.factionType ??
        validActor?.factionTypes[0] ??
        this.catalog.factions[0]?.factionType ??
        FactionType.Tivara;

      const scopedActor = validActor && validActor.factionTypes.includes(resolvedFactionType) ? validActor : null;

      let resolvedTab: LearnFactionTabId = "overview";
      if (isFactionTab(tabParam)) {
        resolvedTab = tabParam;
      } else if (scopedActor) {
        resolvedTab = scopedActor.kind === "unit" ? "units" : "buildings";
      }

      this.activeSection.set("faction");
      this.selectedFactionType.set(resolvedFactionType);
      this.activeFactionTab.set(resolvedTab);
      this.selectedActorId.set(scopedActor ? scopedActor.id : null);
      return;
    }

    // Default state: Welcome Guide Overview with no faction pre-selected
    this.activeSection.set("overview");
    this.selectedFactionType.set(null);
    this.activeFactionTab.set("overview");
    this.selectedActorId.set(null);
  }
}
