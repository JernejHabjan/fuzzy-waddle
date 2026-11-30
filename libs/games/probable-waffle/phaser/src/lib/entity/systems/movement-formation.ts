import type { ActorId, Vector2Simple, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { MovementTerrainType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/movement/movement-terrain-type";
import { getGameObjectCurrentTile, isGameObjectActiveInActiveScene } from "../../data/game-object-helper";
import { getActorComponent } from "../../data/actor-component";
import { FlyingComponent } from "../components/movement/flying-component";
import type { AttackRangeCheck } from "../components/combat/attack-range";
import { RepresentableComponent } from "../components/representable-component";
import { getSceneComponent, getSceneService } from "../../world/services/scene-component-helpers";
import { TilemapComponent } from "../../world/tilemap/tilemap.component";
import { ActorIndexSystem } from "../../world/services/ActorIndexSystem";
import { getAirFormationCandidateForActor, getAirFormationCandidates } from "../../world/services/air-formation";
import { getTileCoordsUnderObject } from "../../library/tile-under-object";
import type { MovementRuntime } from "./movement-runtime";

// Formation expansion stops after a bounded connected-component search so large
// move groups do not flood-fill an entire platform while assigning destinations.
const FORMATION_MAX_CONNECTED_CELLS = 96;
const AIR_FORMATION_MAX_RADIUS = 16;

/** Selects and reserves a connected formation slot using the original actor ordering and native reachability calls. */
export class MovementFormation {
  constructor(private readonly runtime: MovementRuntime) {}

  /**
   * Prevents units from clumping up in the same point.
   * It places units in a classic RTS game formation, arranging them in a grid around the target tile.
   * Recheck command authority after each awaited lookup before reserving a tile.
   * Todo - this is not the most efficient way to do this:
   * Todo - instead of finding tileVec3 here, we should rework "command.issued.move"
   * Todo - to send the target tileVec3 for each actor
   */
  async getTileVec3ByDynamicFlocking(
    tileVec3: Vector3Simple,
    selectedActorObjectIds: readonly ActorId[],
    mayReserve: () => boolean = () => true
  ): Promise<Vector3Simple> {
    if (getActorComponent(this.runtime.gameObject, FlyingComponent)) {
      return this.getAirDestination(tileVec3, selectedActorObjectIds);
    }
    const unitCount = selectedActorObjectIds.length;
    if (unitCount < 2) {
      return tileVec3;
    }

    const idComponent = getActorComponent(this.runtime.gameObject, IdComponent);
    if (!idComponent || !this.runtime.navigationService) return tileVec3;

    const ownId = idComponent.id;
    const ownIndex = selectedActorObjectIds.findIndex((id) => id === ownId);

    if (ownIndex === -1) {
      console.warn(
        `[MovementSystem] getTileVec3ByDynamicFlocking: ownId (${ownId}) not found in selectedActorObjectIds. ` +
          "This should not happen if logic is correct. Returning original tileVec3.",
        { ownId, selectedActorObjectIds, tileVec3 }
      );
      return tileVec3; // Should not happen if logic is correct
    }

    const formationPoints = this.getConnectedFormationPoints(tileVec3, unitCount);

    // Sort the selected units by their ID to ensure a consistent order
    const sortedSelectedIds = [...selectedActorObjectIds].sort();
    const ownSortedIndex = sortedSelectedIds.findIndex((id) => id === ownId);

    // Sort formation points by distance to the original target tile
    formationPoints.sort((a, b) => {
      const distA = Math.sqrt(Math.pow(a.x - tileVec3.x, 2) + Math.pow(a.y - tileVec3.y, 2));
      const distB = Math.sqrt(Math.pow(b.x - tileVec3.x, 2) + Math.pow(b.y - tileVec3.y, 2));
      if (distA !== distB) return distA - distB;
      // Deterministic tie-break for equal-distance points keeps formation assignment stable.
      if (a.y !== b.y) return a.y - b.y;
      return a.x - b.x;
    });

    const terrainType =
      this.runtime.actorTranslateComponent?.actorTranslateDefinition.movementTerrainType ?? MovementTerrainType.Ground;
    const targetHeight = this.runtime.navigationService.getNavigableHeightAtTile(tileVec3);
    const sameHeightFormationPoints: Vector2Simple[] = [];
    const otherHeightFormationPoints: Vector2Simple[] = [];
    for (const point of formationPoints) {
      const pointHeight = this.runtime.navigationService.getNavigableHeightAtTile(point);
      if (pointHeight === targetHeight) {
        sameHeightFormationPoints.push(point);
      } else {
        otherHeightFormationPoints.push(point);
      }
    }

    // Assign a unique formation point to this unit based on its sorted index
    const orderedCandidateGroups = [sameHeightFormationPoints, otherHeightFormationPoints];
    for (const candidateGroup of orderedCandidateGroups) {
      if (candidateGroup.length === 0) continue;
      const candidateStartIndex = ownSortedIndex % candidateGroup.length;
      const orderedCandidates = [
        ...candidateGroup.slice(candidateStartIndex),
        ...candidateGroup.slice(0, candidateStartIndex)
      ];

      for (const assignedPoint of orderedCandidates) {
        const destinationTile: Vector2Simple = { x: assignedPoint.x, y: assignedPoint.y };

        // Check if the assigned point is valid and reachable
        if (this.runtime.navigationService.isTileNavigable(destinationTile, terrainType)) {
          const movementOccupancy = this.runtime.movementOccupancyService;
          const destinationHeight = this.runtime.navigationService.getNavigableHeightAtTile(destinationTile);
          const dynamicBlockers =
            movementOccupancy?.getDynamicBlockersForActor(ownId, {
              includeDestinationReservations: false
            }) ?? [];
          const path = await this.runtime.navigationService.findPathFromGameObjectToTileAvoidingDynamicBlockers(
            this.runtime.gameObject,
            destinationTile,
            dynamicBlockers
          );
          // EasyStar returns [] at the destination. Keep that legal slot instead of moving an arrived unit aside.
          // Recheck after the asynchronous query: a stale empty path cannot prove arrival or survive disposal.
          if (!mayReserve() || !isGameObjectActiveInActiveScene(this.runtime.gameObject)) return tileVec3;
          const currentTile = path?.length === 0 ? getGameObjectCurrentTile(this.runtime.gameObject) : undefined;
          const arrived = currentTile?.x === destinationTile.x && currentTile?.y === destinationTile.y;
          if (path !== null && (path.length > 0 || arrived)) {
            const footprint = movementOccupancy?.getActorFootprintAtTile(this.runtime.gameObject, destinationTile);
            if (footprint && !movementOccupancy?.reserveDestination(ownId, footprint, destinationHeight)) {
              continue;
            }
            return {
              x: destinationTile.x,
              y: destinationTile.y,
              z: destinationHeight
            } satisfies Vector3Simple;
          }
        }
      }
    }

    // Fallback to original target if no suitable position is found
    return tileVec3;
  }

  /** Reserve a flight-layer slot until another destination replaces it or the actor is destroyed. */
  getAirDestination(tile: Vector3Simple, selectedIds: readonly ActorId[]): Vector3Simple {
    const candidates = this.orderAirCandidates(this.getAirCandidates(tile), selectedIds);
    return this.findAirSlot(candidates, tile.z) ?? tile;
  }

  /** Reserve a nearby tile around a friendly target's center using the command selection. */
  getAirMoveDestination(targetTile: Vector2Simple, actorIds: readonly ActorId[]): Vector3Simple | undefined {
    const distance = (tile: Vector2Simple) => Math.abs(tile.x - targetTile.x) + Math.abs(tile.y - targetTile.y);
    const candidates = this.getAirCandidates(targetTile)
      .filter((tile) => !this.sameAirTile(tile, targetTile))
      .sort((a, b) => distance(a) - distance(b));
    const ordered = this.orderAirCandidates(candidates, actorIds);
    return this.findAirSlot(ordered, 0) ?? (ordered[0] && { ...ordered[0], z: 0 });
  }

  /** Reserve the closest firing position outside the target, sharing an outside tile only if necessary. */
  getAirAttackDestination(range: AttackRangeCheck): Vector3Simple | undefined {
    const actor = this.runtime.gameObject;
    const currentTile = getGameObjectCurrentTile(actor);
    const origin = currentTile ?? range.targetTile;
    const distance = (tile: Vector2Simple) => Math.hypot(tile.x - origin.x, tile.y - origin.y);
    const candidates = this.getAirAttackCandidates(range).sort((a, b) => distance(a) - distance(b));
    const z = this.getCurrentFlightLayer();
    const slot = this.findAirSlot(candidates, z);
    if (slot) return slot;
    const fallback =
      currentTile && !range.coversTargetTile(currentTile) && range.canAttackFrom(currentTile)
        ? currentTile
        : candidates[0];
    return fallback && { ...fallback, z };
  }

  /** Vacate the target footprint, or split up a selected group when a free firing tile exists. */
  shouldSpreadForAirAttack(range: AttackRangeCheck, actorIds: readonly ActorId[]): boolean {
    const actor = this.runtime.gameObject;
    const current = getGameObjectCurrentTile(actor);
    if (!current) return false;
    if (range.coversTargetTile(current)) return this.getAirAttackCandidates(range).length > 0;
    if (!actorIds.length) return false;
    const id = getActorComponent(actor, IdComponent)?.id;
    const index = getSceneService(actor.scene, ActorIndexSystem);
    if (!id || !index) return false;
    const overlaps = actorIds.some((otherId) => {
      if (otherId >= id) return false;
      const other = index.getActorById(otherId);
      if (!other || !isGameObjectActiveInActiveScene(other) || !getActorComponent(other, FlyingComponent)) return false;
      const tile = getGameObjectCurrentTile(other);
      return !!tile && this.sameAirTile(current, tile);
    });
    return overlaps && !!this.findAirSlot(this.getAirAttackCandidates(range), this.getCurrentFlightLayer(), true);
  }

  private getAirAttackCandidates(range: AttackRangeCheck): Vector2Simple[] {
    return this.getAirCandidates(range.targetTile).filter(
      (tile) => !range.coversTargetTile(tile) && range.canAttackFrom(tile)
    );
  }

  /** Preserve the altitude used to calculate weapon range on the way to the firing position. */
  private getCurrentFlightLayer(): number {
    return getActorComponent(this.runtime.gameObject, RepresentableComponent)?.logicalWorldTransform.z ?? 0;
  }

  private getAirCandidates(tile: Vector2Simple): Vector2Simple[] {
    const actor = this.runtime.gameObject;
    const tilemap = this.runtime.tileMapComponent?.tilemap ?? getSceneComponent(actor.scene, TilemapComponent)?.tilemap;
    if (!tilemap || !(tilemap.width > 0) || !(tilemap.height > 0)) return [];
    return getAirFormationCandidates(
      tile,
      {
        minX: 0,
        maxX: tilemap.width - 1,
        minY: 0,
        maxY: tilemap.height - 1
      },
      AIR_FORMATION_MAX_RADIUS
    );
  }

  private orderAirCandidates(candidates: Vector2Simple[], selectedIds: readonly ActorId[]): Vector2Simple[] {
    if (!candidates.length || selectedIds.length < 2) return candidates;
    const actor = this.runtime.gameObject;
    const id = getActorComponent(actor, IdComponent)?.id;
    if (!id) return candidates;
    const index = getSceneService(actor.scene, ActorIndexSystem);
    const flyers = selectedIds.filter((selectedId) => {
      const selected = index?.getActorById(selectedId);
      return selected && getActorComponent(selected, FlyingComponent);
    });
    const preferred = getAirFormationCandidateForActor(id, flyers.length ? flyers : [id], candidates);
    if (!preferred) return candidates;
    return preferred === candidates[0] ? candidates : [preferred, ...candidates.filter((tile) => tile !== preferred)];
  }

  private findAirSlot(candidates: Vector2Simple[], z: number, probeOnly = false): Vector3Simple | undefined {
    const actor = this.runtime.gameObject;
    const id = getActorComponent(actor, IdComponent)?.id;
    const occupancy = this.runtime.movementOccupancyService;
    if (!id || !occupancy || !candidates.length) return undefined;
    const occupied = this.getOccupiedAirTiles();
    for (const candidate of candidates) {
      if (occupied.has(`${candidate.x},${candidate.y}`)) continue;
      const available = probeOnly
        ? occupancy.isAirDestinationAvailable(id, candidate, z)
        : occupancy.reserveAirDestination(id, candidate, z) !== undefined;
      if (available) return { ...candidate, z };
    }
    return undefined;
  }

  /** Sample live flyer footprints once per search, independent of ground occupants and reservations. */
  private getOccupiedAirTiles(): Set<string> {
    const actor = this.runtime.gameObject;
    const index = getSceneService(actor.scene, ActorIndexSystem);
    const tilemap = this.runtime.tileMapComponent?.tilemap ?? getSceneComponent(actor.scene, TilemapComponent)?.tilemap;
    const occupied = new Set<string>();
    if (!index || !tilemap) return occupied;
    for (const other of index.getAllIdActors()) {
      if (other === actor || !isGameObjectActiveInActiveScene(other) || !getActorComponent(other, FlyingComponent)) {
        continue;
      }
      for (const tile of getTileCoordsUnderObject(tilemap, other)) {
        occupied.add(`${tile.x},${tile.y}`);
      }
    }
    return occupied;
  }

  private sameAirTile(a: Vector2Simple, b: Vector2Simple): boolean {
    return a.x === b.x && a.y === b.y;
  }

  private getConnectedFormationPoints(tileVec3: Vector3Simple, unitCount: number): Vector2Simple[] {
    const navigationService = this.runtime.navigationService;
    if (!navigationService) return [{ x: tileVec3.x, y: tileVec3.y }];
    // Prefer connected same-height positions so formations do not assign some
    // units to the ground while others are standing on walls or stairs.
    const connectedSameHeight = navigationService.getConnectedNavigableTiles(
      { x: tileVec3.x, y: tileVec3.y },
      { sameHeightOnly: true, maxTiles: FORMATION_MAX_CONNECTED_CELLS }
    );
    if (connectedSameHeight.length >= unitCount) {
      return connectedSameHeight;
    }
    const connectedAnyHeight = navigationService.getConnectedNavigableTiles(
      { x: tileVec3.x, y: tileVec3.y },
      { sameHeightOnly: false, maxTiles: FORMATION_MAX_CONNECTED_CELLS }
    );
    return connectedSameHeight.concat(
      connectedAnyHeight.filter(
        (point) => !connectedSameHeight.some((sameHeight) => sameHeight.x === point.x && sameHeight.y === point.y)
      )
    );
  }
}
