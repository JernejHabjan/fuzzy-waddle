import { NgTemplateOutlet } from "@angular/common";
import {
  ChangeDetectionStrategy,
  Component,
  computed,
  DestroyRef,
  inject,
  input,
  linkedSignal,
  output,
  signal
} from "@angular/core";
import {
  getDefaultTeamColorForFaction,
  type ObjectNames,
  type ResearchType
} from "@fuzzy-waddle/probable-waffle-protocol";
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

interface DefenseGroupView {
  readonly label: string;
  readonly nodes: readonly LearnTechTreeNodeView[];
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
  private readonly destroyRef = inject(DestroyRef);

  constructor() {
    this.destroyRef.onDestroy(() => {
      this.detachWindowDragListeners();
      this.clearSuppressResetTimer();
    });
  }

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

  /** Canvas zoom factor (clamped 0.5–1.6), automatically reset when switching faction or branch. */
  protected readonly zoom = linkedSignal<string, number>({
    source: () => `${this.faction().factionType}:${this.branchFilter()}`,
    computation: () => LearnTechTreeComponent.DEFAULT_ZOOM
  });
  /** Canvas pan offset in pixels, automatically reset when switching faction or branch. */
  protected readonly pan = linkedSignal<string, { readonly x: number; readonly y: number }>({
    source: () => `${this.faction().factionType}:${this.branchFilter()}`,
    computation: () => ({ x: 0, y: 0 })
  });
  /** True while the user is actively dragging the tech tree canvas. */
  protected readonly isDragging = signal(false);

  /** Default team-color hex for the active faction's tech tree sprite previews. */
  protected readonly factionTeamColor = computed(() => getDefaultTeamColorForFaction(this.faction().factionType));

  /** Formatted zoom percentage label (e.g. `100%`). */
  protected readonly zoomPercent = computed(() => Math.round(this.zoom() * 100));
  /** CSS transform applied to the pannable/zoomable progression tree stage (2D translate keeps zoomed text crisp). */
  protected readonly stageTransform = computed(() => {
    const { x, y } = this.pan();
    return `translate(${Math.round(x)}px, ${Math.round(y)}px) scale(${this.zoom()})`;
  });

  private dragPointerId: number | null = null;
  private dragViewport: HTMLElement | null = null;
  private dragStartClientX = 0;
  private dragStartClientY = 0;
  private dragStartPanX = 0;
  private dragStartPanY = 0;
  private suppressNextClick = false;
  private suppressResetTimer: ReturnType<typeof setTimeout> | null = null;
  private windowListenersAttached = false;
  private readonly boundWindowPointerMove = (event: PointerEvent) => this.handlePointerMove(event);
  private readonly boundWindowPointerUp = (event: PointerEvent) => this.handlePointerUp(event);

  private static readonly DEFAULT_ZOOM = 0.85;
  private static readonly MIN_ZOOM = 0.5;
  private static readonly MAX_ZOOM = 1.6;
  private static readonly ZOOM_STEP = 0.15;
  private static readonly DRAG_THRESHOLD_PX = 5;
  private static readonly MAX_PAN_X = 640;
  private static readonly MAX_PAN_Y = 420;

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

  /** Fortifications & traps grouped by build-menu category (independent, no artificial upgrade path). */
  protected readonly defenseGroups = computed<readonly DefenseGroupView[]>(() => {
    const branch = this.branchFilter();
    if (branch !== "all" && branch !== "defense") {
      return [];
    }

    const defenseNodes = this.filteredNodes().filter((node) => node.branch === "defense");
    if (defenseNodes.length === 0) {
      return [];
    }

    const catalog = this.catalog();
    const groupsByLabel = new Map<string, LearnTechTreeNodeView[]>();
    for (const node of defenseNodes) {
      const category = catalog.actorsById[node.buildingId]?.categoryLabel ?? "Defensive Structures";
      const label = category === "Defensive Structures" ? "Towers, Moats & Traps" : category;
      const list = groupsByLabel.get(label) ?? [];
      list.push(node);
      groupsByLabel.set(label, list);
    }

    const preferredOrder = ["Towers, Moats & Traps", "Wooden Defenses", "Stone Defenses"];
    return Array.from(groupsByLabel.entries())
      .sort(([labelA], [labelB]) => {
        const rankA = preferredOrder.indexOf(labelA);
        const rankB = preferredOrder.indexOf(labelB);
        return (rankA === -1 ? 99 : rankA) - (rankB === -1 ? 99 : rankB);
      })
      .map(([label, nodes]) => ({ label, nodes }));
  });

  /** True when neither progression tree nor defense groups have visible nodes. */
  protected readonly hasVisibleNodes = computed<boolean>(
    () => this.progressionRoots().length > 0 || this.defenseGroups().length > 0
  );

  /** Updates the active branch filter chip. */
  protected setBranchFilter(branch: TechBranchFilter): void {
    this.branchFilter.set(branch);
  }

  /** Zooms in by one step. */
  protected zoomIn(): void {
    this.setZoom(this.zoom() + LearnTechTreeComponent.ZOOM_STEP);
  }

  /** Zooms out by one step. */
  protected zoomOut(): void {
    this.setZoom(this.zoom() - LearnTechTreeComponent.ZOOM_STEP);
  }

  /** Resets pan and zoom back to the default fitted view. */
  protected resetView(): void {
    this.zoom.set(LearnTechTreeComponent.DEFAULT_ZOOM);
    this.pan.set({ x: 0, y: 0 });
  }

  /** Handles mouse wheel zooming over the tech tree canvas without trapping page scroll at zoom bounds. */
  protected onCanvasWheel(event: WheelEvent): void {
    if (event.deltaY === 0) {
      return;
    }
    const previousZoom = this.zoom();
    const delta = event.deltaY < 0 ? 0.1 : -0.1;
    const nextZoom = this.clampZoom(previousZoom + delta);
    if (nextZoom === previousZoom) {
      return;
    }
    event.preventDefault();
    this.zoom.set(nextZoom);
  }

  /** Prevents native HTML drag behavior from interrupting panning when starting on a card. */
  protected onCanvasDragStart(event: DragEvent): void {
    event.preventDefault();
  }

  /** Begins tracking a potential drag-to-pan gesture on primary pointer down (including over cards). */
  protected onCanvasPointerDown(event: PointerEvent): void {
    if (event.button !== 0) {
      return;
    }
    if (this.dragPointerId !== null && this.dragPointerId !== event.pointerId) {
      return;
    }
    this.clearSuppressResetTimer();
    this.isDragging.set(false);
    this.dragPointerId = event.pointerId;
    this.dragViewport = (event.currentTarget as HTMLElement | null) ?? null;
    this.dragStartClientX = event.clientX;
    this.dragStartClientY = event.clientY;
    this.dragStartPanX = this.pan().x;
    this.dragStartPanY = this.pan().y;
    this.suppressNextClick = false;
    this.attachWindowDragListeners();
  }

  /** Updates clamped pan offset once pointer movement exceeds the drag threshold. */
  protected onCanvasPointerMove(event: PointerEvent): void {
    this.handlePointerMove(event);
  }

  /** Ends an active drag-to-pan gesture and clears click suppression after the current event turn. */
  protected onCanvasPointerUp(event: PointerEvent): void {
    this.handlePointerUp(event);
  }

  /** Keeps window listeners active even if pointer capture is dropped mid-drag over a card button. */
  protected onCanvasLostPointerCapture(event: PointerEvent): void {
    if (this.dragPointerId !== event.pointerId) {
      return;
    }
    if (!this.windowListenersAttached) {
      this.endDrag(null, event.pointerId);
    }
  }

  private handlePointerMove(event: PointerEvent): void {
    if (this.dragPointerId !== event.pointerId) {
      return;
    }
    if (event.pointerType === "mouse" && (event.buttons & 1) === 0) {
      this.endDrag(this.dragViewport, event.pointerId);
      return;
    }
    const dx = event.clientX - this.dragStartClientX;
    const dy = event.clientY - this.dragStartClientY;

    if (!this.isDragging()) {
      if (Math.hypot(dx, dy) < LearnTechTreeComponent.DRAG_THRESHOLD_PX) {
        return;
      }
      this.isDragging.set(true);
      this.suppressNextClick = true;
      try {
        this.dragViewport?.setPointerCapture?.(event.pointerId);
      } catch {
        // Window-level listeners continue tracking the drag if capture is unavailable.
      }
    }
    if (event.cancelable) {
      event.preventDefault();
    }

    const zoomScale = Math.max(1, this.zoom());
    const maxPanX = Math.round(LearnTechTreeComponent.MAX_PAN_X * zoomScale);
    const maxPanY = Math.round(LearnTechTreeComponent.MAX_PAN_Y * zoomScale);
    const clampedX = Math.max(-maxPanX, Math.min(maxPanX, this.dragStartPanX + dx));
    const clampedY = Math.max(-maxPanY, Math.min(maxPanY, this.dragStartPanY + dy));
    this.pan.set({ x: clampedX, y: clampedY });
  }

  private handlePointerUp(event: PointerEvent): void {
    if (this.dragPointerId !== event.pointerId) {
      return;
    }
    this.endDrag(this.dragViewport, event.pointerId);
  }

  private attachWindowDragListeners(): void {
    if (this.windowListenersAttached || typeof window === "undefined") {
      return;
    }
    this.windowListenersAttached = true;
    window.addEventListener("pointermove", this.boundWindowPointerMove);
    window.addEventListener("pointerup", this.boundWindowPointerUp);
    window.addEventListener("pointercancel", this.boundWindowPointerUp);
  }

  private detachWindowDragListeners(): void {
    if (!this.windowListenersAttached || typeof window === "undefined") {
      return;
    }
    this.windowListenersAttached = false;
    window.removeEventListener("pointermove", this.boundWindowPointerMove);
    window.removeEventListener("pointerup", this.boundWindowPointerUp);
    window.removeEventListener("pointercancel", this.boundWindowPointerUp);
  }

  /** Cancels accidental click events immediately after a drag gesture. */
  protected onCanvasClickCapture(event: MouseEvent): void {
    if (this.suppressNextClick) {
      event.preventDefault();
      event.stopPropagation();
      this.clearSuppressResetTimer();
      this.suppressNextClick = false;
    }
  }

  /** Emits the clicked building or unit ID to the Learn inspector. */
  protected onSelectActor(actorId: ObjectNames): void {
    if (this.suppressNextClick) {
      this.clearSuppressResetTimer();
      this.suppressNextClick = false;
      return;
    }
    this.selectActor.emit(actorId);
  }

  private setZoom(next: number): void {
    this.zoom.set(this.clampZoom(next));
  }

  private clampZoom(value: number): number {
    return Math.min(
      LearnTechTreeComponent.MAX_ZOOM,
      Math.max(LearnTechTreeComponent.MIN_ZOOM, Math.round(value * 100) / 100)
    );
  }

  private endDrag(target: HTMLElement | null, pointerId: number): void {
    this.detachWindowDragListeners();
    if (this.isDragging()) {
      try {
        target?.releasePointerCapture?.(pointerId);
      } catch {
        // Ignore if capture was already released.
      }
      this.isDragging.set(false);
    }
    this.dragViewport = null;
    this.dragPointerId = null;

    if (this.suppressNextClick) {
      this.clearSuppressResetTimer();
      this.suppressResetTimer = setTimeout(() => {
        this.suppressNextClick = false;
        this.suppressResetTimer = null;
      }, 0);
    }
  }

  private clearSuppressResetTimer(): void {
    if (this.suppressResetTimer !== null) {
      clearTimeout(this.suppressResetTimer);
      this.suppressResetTimer = null;
    }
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
