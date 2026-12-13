import { ChangeDetectionStrategy, Component, computed, input, output, signal } from "@angular/core";
import type { ObjectNames, ResearchType } from "@fuzzy-waddle/probable-waffle-protocol";
import { AtlasSpriteComponent } from "../../../../components/atlas-sprite/atlas-sprite.component";
import type {
  LearnActorEntry,
  LearnCatalogSnapshot,
  LearnFactionSummary,
  LearnTechBranch,
  LearnTechTreeNodeView,
  LearnTechTreeTier,
  LearnUpgradeEntry
} from "../../models/learn-models";

type TechBranchFilter = "all" | LearnTechBranch;

/**
 * Renders an interactive StarCraft II–inspired faction Tech Tree organized by progression tier.
 * Selecting a building highlights its direct prerequisites and downstream unlocks and exposes its units & research.
 */
@Component({
  selector: "probable-waffle-learn-tech-tree",
  imports: [AtlasSpriteComponent],
  templateUrl: "./learn-tech-tree.component.html",
  styleUrl: "./learn-tech-tree.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush
})
export class LearnTechTreeComponent {
  /** Active faction whose tech tree tiers are displayed. */
  readonly faction = input.required<LearnFactionSummary>();
  /** Complete catalog snapshot used to look up actors and upgrades inside nodes. */
  readonly catalog = input.required<LearnCatalogSnapshot>();
  /** Currently inspected actor ID so its building or producer node can be highlighted. */
  readonly selectedActorId = input<ObjectNames | null>(null);
  /** Optional search text that filters visible tech tree nodes. */
  readonly searchQuery = input<string>("");

  /** Emits when the user selects any building or produced unit inside the tech tree. */
  readonly selectActor = output<ObjectNames>();

  /** Active branch filter chip (`all`, `core`, `military`, `economy`, `defense`). */
  protected readonly branchFilter = signal<TechBranchFilter>("all");

  protected readonly branchOptions: readonly { readonly id: TechBranchFilter; readonly label: string }[] = [
    { id: "all", label: "All Branches" },
    { id: "core", label: "Core" },
    { id: "military", label: "Military" },
    { id: "economy", label: "Economy" },
    { id: "defense", label: "Defense" }
  ];

  /** Building IDs directly required by the currently selected actor (for prerequisite highlighting). */
  protected readonly highlightedPrerequisiteIds = computed<ReadonlySet<ObjectNames>>(() => {
    const selectedId = this.selectedActorId();
    const actor = selectedId ? this.catalog().actorsById[selectedId] : undefined;
    if (!actor) {
      return new Set();
    }

    const prereqs = new Set<ObjectNames>(actor.prerequisitesAllOf);
    for (const group of actor.prerequisitesAnyOf) {
      for (const reqId of group) {
        prereqs.add(reqId);
      }
    }
    for (const producerId of actor.producedByBuildingIds) {
      prereqs.add(producerId);
    }
    return prereqs;
  });

  /** Building IDs directly unlocked by the currently selected building (for unlock highlighting). */
  protected readonly highlightedUnlockIds = computed<ReadonlySet<ObjectNames>>(() => {
    const selectedId = this.selectedActorId();
    const actor = selectedId ? this.catalog().actorsById[selectedId] : undefined;
    return new Set(actor?.unlocksActorIds ?? []);
  });

  /** Filtered tech tree tiers matching the active branch filter and search text. */
  protected readonly visibleTiers = computed<readonly LearnTechTreeTier[]>(() => {
    const branch = this.branchFilter();
    const query = this.searchQuery().trim().toLowerCase();
    const catalog = this.catalog();

    return this.faction()
      .techTreeTiers.map((tier) => ({
        ...tier,
        nodes: tier.nodes.filter((node) => {
          if (branch !== "all" && node.branch !== branch) {
            return false;
          }
          if (!query) {
            return true;
          }
          return this.matchesSearch(node, query, catalog);
        })
      }))
      .filter((tier) => tier.nodes.length > 0);
  });

  /** Updates the active branch filter chip. */
  protected setBranchFilter(branch: TechBranchFilter): void {
    this.branchFilter.set(branch);
  }

  /** Emits the clicked building or unit ID to the Learn inspector. */
  protected onSelectActor(actorId: ObjectNames): void {
    this.selectActor.emit(actorId);
  }

  /** Resolves an actor entry for card display. */
  protected getActor(actorId: ObjectNames): LearnActorEntry | undefined {
    return this.catalog().actorsById[actorId];
  }

  /** Resolves an upgrade entry for inline tech-node chips. */
  protected getUpgrade(upgradeId: ResearchType): LearnUpgradeEntry | undefined {
    return this.catalog().upgradesById[upgradeId];
  }

  /** Resolves the most relevant actor to inspect when clicking an inline upgrade chip. */
  protected getUpgradeTargetActorId(upgrade: LearnUpgradeEntry, fallbackBuildingId: ObjectNames): ObjectNames {
    if (upgrade.targetUnitId) {
      return upgrade.targetUnitId;
    }
    if (upgrade.unlocksSpellId) {
      const spell = this.catalog().spellsById[upgrade.unlocksSpellId];
      const factionUnitSet = new Set(this.faction().unitIds);
      const matchingCaster =
        spell?.casterUnitIds.find((unitId) => factionUnitSet.has(unitId)) ?? spell?.casterUnitIds[0];
      if (matchingCaster) {
        return matchingCaster;
      }
    }
    return fallbackBuildingId;
  }

  /** Checks whether a node matches the currently selected actor. */
  protected isSelectedNode(buildingId: ObjectNames): boolean {
    return this.selectedActorId() === buildingId;
  }

  /** Checks whether a node is a direct prerequisite of the selected actor. */
  protected isPrerequisiteNode(buildingId: ObjectNames): boolean {
    return this.highlightedPrerequisiteIds().has(buildingId);
  }

  /** Checks whether a node is directly unlocked by the selected building. */
  protected isUnlockedNode(buildingId: ObjectNames): boolean {
    return this.highlightedUnlockIds().has(buildingId);
  }

  /** Matches a tech node against a search query across its building, units, and upgrades. */
  private matchesSearch(node: LearnTechTreeNodeView, query: string, catalog: LearnCatalogSnapshot): boolean {
    const building = catalog.actorsById[node.buildingId];
    if (building && building.name.toLowerCase().includes(query)) {
      return true;
    }
    if (node.producesUnitIds.some((unitId) => catalog.actorsById[unitId]?.name.toLowerCase().includes(query))) {
      return true;
    }
    if (node.researchesUpgradeIds.some((upId) => catalog.upgradesById[upId]?.name.toLowerCase().includes(query))) {
      return true;
    }
    return false;
  }
}
