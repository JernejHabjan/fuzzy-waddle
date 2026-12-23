import Phaser from "phaser";
type GameObject = Phaser.GameObjects.GameObject;
import { DistanceHelper } from "../../library/distance-helper";
import { getActorComponent } from "../../data/actor-component";
import { OwnerComponent } from "./owner-component";
import { getSceneService } from "../../world/services/scene-component-helpers";
import { ActorIndexSystem } from "../../world/services/ActorIndexSystem";
import { getDayNightRuntimeHooks } from "../../world/services/day-night/day-night-cycle-accessor";
import { type VisionComponentData } from "@fuzzy-waddle/probable-waffle-protocol";
import type { VisionDefinition } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/vision-definition";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { isActorConcealedFromPlayer } from "./building/trap-visibility.helper";

export class VisionComponent {
  /** Emitted on the owning GameObject whenever {@link visibilityByCurrentPlayer} changes. */
  static readonly VisibilityByCurrentPlayerChangedEvent = "vision-visibility-by-current-player-changed";
  private visibleEnemies?: GameObject[];
  private _visibilityByCurrentPlayer = false;
  public visionDefinition: VisionDefinition;

  constructor(
    private readonly gameObject: GameObject,
    initialVisionDefinition: VisionDefinition
  ) {
    this.visionDefinition = {
      ...initialVisionDefinition
    };
  }

  get visibilityByCurrentPlayer(): boolean {
    return this._visibilityByCurrentPlayer;
  }

  set visibilityByCurrentPlayer(visible: boolean) {
    if (this._visibilityByCurrentPlayer === visible) return;
    this._visibilityByCurrentPlayer = visible;
    if (typeof this.gameObject?.emit === "function") {
      this.gameObject.emit(VisionComponent.VisibilityByCurrentPlayerChangedEvent, visible);
    }
  }

  get range() {
    const baseRange = this.visionDefinition.range;
    const dayNightHooks = getDayNightRuntimeHooks(this.gameObject?.scene);
    return dayNightHooks ? dayNightHooks.getEffectiveVisionRange(this.gameObject, baseRange) : baseRange;
  }

  isActorVisible(actor: GameObject): boolean {
    if (!actor.active || actor.scene !== this.gameObject.scene) return false;
    const viewerOwner = getActorComponent(this.gameObject, OwnerComponent)?.getOwner();
    if (isActorConcealedFromPlayer(actor, viewerOwner)) return false;
    const distance = DistanceHelper.getTileDistanceBetweenGameObjects(this.gameObject, actor);
    if (distance === null) {
      return false;
    }
    return distance <= this.range;
  }

  getVisibleHighValueResources(): GameObject[] {
    return []; // todo
  }

  getVisibleEnemies(): GameObject[] {
    const currentActorOwnerComponent = getActorComponent(this.gameObject, OwnerComponent);
    const owner = currentActorOwnerComponent?.getOwner();
    if (!owner) return [];

    // Hoist effective vision range and owner checks out of per-candidate filtering.
    const effectiveRange = this.range;
    const viewerScene = this.gameObject.scene;
    const actorIndex = getSceneService(viewerScene, ActorIndexSystem);
    const candidates = actorIndex ? actorIndex.getEnemyCandidates(this.gameObject, effectiveRange) : [];

    const tempEnemies = candidates.filter((c) => {
      if (!c.active || c.scene !== viewerScene) return false;
      if (isActorConcealedFromPlayer(c, owner)) return false;
      const distance = DistanceHelper.getTileDistanceBetweenGameObjects(this.gameObject, c);
      return distance !== null && distance <= effectiveRange;
    });

    this.visibleEnemies = tempEnemies;
    return this.visibleEnemies;
  }

  getClosestVisibleEnemy(): GameObject | null {
    return this.getVisibleEnemiesByDistance()[0] ?? null;
  }

  /** Orders the visible candidates deterministically for callers that may skip an ineligible target. */
  getVisibleEnemiesByDistance(): GameObject[] {
    return this.getVisibleEnemies().sort((a, b) => this.compareActorsByDistanceThenStableKey(a, b));
  }

  getVisibleFriendlies(): GameObject[] {
    const currentActorOwnerComponent = getActorComponent(this.gameObject, OwnerComponent);
    const owner = currentActorOwnerComponent?.getOwner();
    if (owner === undefined) return [];

    // Use indexed owned actors to get friendlies
    const actorIndex = getSceneService(this.gameObject.scene, ActorIndexSystem);
    if (!actorIndex) return [];

    const ownedActors = actorIndex.getOwnedActors(owner);

    return ownedActors.filter((actor) => {
      if (actor === this.gameObject) return false; // exclude self
      return this.isActorVisible(actor);
    });
  }

  getClosestVisibleFriendly(): GameObject | null {
    const visibleFriendlies = this.getVisibleFriendlies();
    if (visibleFriendlies.length === 0) return null;
    // find the closest friendly
    visibleFriendlies.sort((a, b) => {
      return this.compareActorsByDistanceThenStableKey(a, b);
    });
    return visibleFriendlies[0]!;
  }

  private compareActorsByDistanceThenStableKey(a: GameObject, b: GameObject): number {
    const distanceA = DistanceHelper.getTileDistanceBetweenGameObjects(this.gameObject, a);
    const distanceB = DistanceHelper.getTileDistanceBetweenGameObjects(this.gameObject, b);
    const normalizedDistanceA = distanceA ?? Number.MAX_SAFE_INTEGER;
    const normalizedDistanceB = distanceB ?? Number.MAX_SAFE_INTEGER;
    if (normalizedDistanceA !== normalizedDistanceB) {
      return normalizedDistanceA - normalizedDistanceB;
    }
    // Deterministic tie-break so equal-distance target picks cannot diverge between peers.
    const idA = this.getStableActorSortKey(a);
    const idB = this.getStableActorSortKey(b);
    return idA.localeCompare(idB);
  }

  private getStableActorSortKey(actor: GameObject): string {
    return getActorComponent(actor, IdComponent)?.id ?? actor.name;
  }

  setData(data: Partial<VisionComponentData>) {
    if (data.visibilityByCurrentPlayer !== undefined) this.visibilityByCurrentPlayer = data.visibilityByCurrentPlayer;
  }

  getData(): VisionComponentData {
    return {
      visibilityByCurrentPlayer: this.visibilityByCurrentPlayer
    } satisfies VisionComponentData;
  }
}
