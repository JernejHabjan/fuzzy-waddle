import { NgTemplateOutlet } from "@angular/common";
import { ChangeDetectionStrategy, Component, computed, input, output, signal } from "@angular/core";
import type { ObjectNames, ResearchType } from "@fuzzy-waddle/probable-waffle-protocol";
import { AtlasSpriteComponent } from "../../../../components/atlas-sprite/atlas-sprite.component";
import type {
  LearnActorEntry,
  LearnCatalogSnapshot,
  LearnFactionSummary,
  LearnTechBranch,
  LearnTechTreeNodeView,
  LearnUpgradeEntry
} from "../../models/learn-models";

type TechBranchFilter = "all" | LearnTechBranch;

interface TechTreeBranch {
  readonly node: LearnTechTreeNodeView;
  readonly parentId: ObjectNames | null;
  readonly children: readonly TechTreeBranch[];
}

interface DefenseTreeView {
  readonly tierOne: readonly LearnTechTreeNodeView[];
  readonly tierTwo: readonly LearnTechTreeNodeView[];
}

/**
 * Renders an interactive StarCraft II–inspired hierarchical faction Tech Tree with visual branch connectors.
 * Selecting a building highlights its prerequisite and unlock paths and exposes its trainable units & research.
 */
@Component({
  selector: "probable-waffle-learn-tech-tree",
  imports: [NgTemplateOutlet, AtlasSpriteComponent],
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

  /** All flattened tech-tree nodes matching the active branch filter and search query. */
  private readonly filteredNodes = computed<readonly LearnTechTreeNodeView[]>(() => {
    const branch = this.branchFilter();
    const query = this.searchQuery().trim().toLowerCase();
    const catalog = this.catalog();
    const result: LearnTechTreeNodeView[] = [];

    for (const tier of this.faction().techTreeTiers) {
      for (const node of tier.nodes) {
        if (branch !== "all" && node.branch !== branch) {
          continue;
        }
        if (query && !this.matchesSearch(node, query, catalog)) {
          continue;
        }
        result.push(node);
      }
    }
    return result;
  });

  /**
   * Hierarchical progression tree (Core, Military, Economy) rooted at the faction Main Hall
   * (or at top-level matching nodes when filtered to a sub-branch).
   */
  protected readonly progressionRoots = computed<readonly TechTreeBranch[]>(() => {
    const branch = this.branchFilter();
    if (branch === "defense") {
      return [];
    }

    const nodes = this.filteredNodes().filter((node) => node.branch !== "defense");
    if (nodes.length === 0) {
      return [];
    }

    const mainId = this.faction().mainBuildingId;
    const nodeMap = new Map<ObjectNames, LearnTechTreeNodeView>();
    for (const node of nodes) {
      nodeMap.set(node.buildingId, node);
    }

    const childrenByParent = new Map<ObjectNames, LearnTechTreeNodeView[]>();
    const roots: LearnTechTreeNodeView[] = [];

    for (const node of nodes) {
      const parentId = this.resolveParentId(node, nodeMap, mainId);
      if (parentId && parentId !== node.buildingId && nodeMap.has(parentId)) {
        const list = childrenByParent.get(parentId) ?? [];
        list.push(node);
        childrenByParent.set(parentId, list);
      } else {
        roots.push(node);
      }
    }

    const sortNodes = (list: LearnTechTreeNodeView[]): LearnTechTreeNodeView[] => {
      const branchRank: Record<LearnTechBranch, number> = { core: 0, military: 1, economy: 2, defense: 3 };
      return [...list].sort((a, b) => {
        const branchDiff = branchRank[a.branch] - branchRank[b.branch];
        if (branchDiff !== 0) {
          return branchDiff;
        }
        const aChildren = childrenByParent.get(a.buildingId)?.length ?? 0;
        const bChildren = childrenByParent.get(b.buildingId)?.length ?? 0;
        return bChildren - aChildren;
      });
    };

    const buildBranch = (
      node: LearnTechTreeNodeView,
      parentId: ObjectNames | null,
      visited: Set<ObjectNames>
    ): TechTreeBranch => {
      visited.add(node.buildingId);
      const rawChildren = sortNodes(childrenByParent.get(node.buildingId) ?? []);
      const children = rawChildren
        .filter((child) => !visited.has(child.buildingId))
        .map((child) => buildBranch(child, node.buildingId, new Set(visited)));
      return { node, parentId, children };
    };

    return sortNodes(roots).map((root) => buildBranch(root, null, new Set()));
  });

  /** Fortifications & traps two-tier subtree (Early Defenses -> Stone Fortifications). */
  protected readonly defenseTree = computed<DefenseTreeView | null>(() => {
    const branch = this.branchFilter();
    if (branch !== "all" && branch !== "defense") {
      return null;
    }

    const defenseNodes = this.filteredNodes().filter((node) => node.branch === "defense");
    if (defenseNodes.length === 0) {
      return null;
    }

    const tierOne = defenseNodes.filter((node) => node.tier <= 1);
    const tierTwo = defenseNodes.filter((node) => node.tier > 1);
    return { tierOne, tierTwo };
  });

  /** True when neither progression tree nor defense tree has visible nodes. */
  protected readonly hasVisibleNodes = computed<boolean>(
    () => this.progressionRoots().length > 0 || this.defenseTree() !== null
  );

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

  /** Checks whether the connector edge from `parentId` to `childId` is an active unlock path. */
  protected isUnlockEdge(parentId: ObjectNames | null, childId: ObjectNames): boolean {
    return parentId !== null && this.selectedActorId() === parentId && this.isUnlockedNode(childId);
  }

  /** Checks whether the connector edge from `parentId` to `childId` is an active prerequisite path. */
  protected isPrerequisiteEdge(parentId: ObjectNames | null, childId: ObjectNames): boolean {
    return parentId !== null && this.selectedActorId() === childId && this.isPrerequisiteNode(parentId);
  }

  /** Picks the primary visual parent building for a node inside the progression tree. */
  private resolveParentId(
    node: LearnTechTreeNodeView,
    visibleMap: Map<ObjectNames, LearnTechTreeNodeView>,
    mainBuildingId: ObjectNames
  ): ObjectNames | null {
    if (node.buildingId === mainBuildingId) {
      return null;
    }

    for (const reqId of node.requiresAllOf) {
      if (reqId !== node.buildingId && visibleMap.has(reqId)) {
        return reqId;
      }
    }
    for (const group of node.requiresAnyOf) {
      const match = group.find((reqId) => reqId !== node.buildingId && visibleMap.has(reqId));
      if (match) {
        return match;
      }
    }
    if (visibleMap.has(mainBuildingId)) {
      return mainBuildingId;
    }
    return null;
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
