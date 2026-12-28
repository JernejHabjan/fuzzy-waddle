import Phaser from "phaser";
import type { ActorId, Vector2Simple, Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { ActorDefinition } from "@fuzzy-waddle/probable-waffle-protocol";
import { getActorComponent } from "../../data/actor-component";
import { isGameObjectActiveInActiveScene } from "../../data/game-object-helper";
import { HealthComponent } from "../../entity/components/combat/components/health-component";
import { ActorTranslateComponent } from "../../entity/components/movement/actor-translate-component";
import { FlyingComponent } from "../../entity/components/movement/flying-component";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { RepresentableComponent } from "../../entity/components/representable-component";
import { getTileCoordsUnderObjectAtTile } from "../../library/tile-under-object";
import { TilemapComponent } from "../tilemap/tilemap.component";
import { ActorIndexSystem } from "./ActorIndexSystem";
import { getSceneComponent, getSceneService } from "./scene-component-helpers";

interface Reservation {
  actorId: ActorId;
  keys: string[];
}

interface AirReservation extends Reservation {
  token: number;
}

export interface MovementOccupancyOptions {
  /**
   * Destination reservations reserve final formation slots, not traversable space.
   * Recovery pathing should usually ignore them so a crowded group does not turn
   * its own assigned endpoints into temporary walls while units are still moving.
   */
  includeDestinationReservations?: boolean;
  /**
   * Fellow actors moving as part of the same group command whose current footprints
   * should not prevent other members from claiming their vacated tiles (destination
   * reservations still strictly prevent two members from claiming the same slot).
   */
  ignoreCurrentOccupancyActorIds?: ReadonlySet<ActorId>;
}

export interface MovementOccupancyDebugEntry {
  actorId: ActorId;
  tiles: Vector2Simple[];
  heightLayer: number;
  source: "current" | "step" | "destination";
}

export interface MovementDynamicBlocker {
  tile: Vector2Simple;
  heightLayer: number;
}

export interface MovementReservationResult {
  reserved: boolean;
  blockers: ActorId[];
}

/**
 * Owns dynamic actor footprint reservations separately from static terrain navigation.
 * Occupancy keys include logical height so floor and wall actors can share the same x/y tile.
 * Step reservations prevent two actors from tweening into the same height layer
 * at once; destination reservations keep group commands from assigning the same
 * final footprint before movement starts. Current occupancy and active steps
 * block traversal; destination reservations only block other destination claims.
 */
export class MovementOccupancyService {
  // Keep the bypass centralized so movement debugging can disable dynamic
  // blockers without changing pathfinding or movement-system call sites.
  private static readonly DISABLED = false;
  private readonly stepReservations = new Map<ActorId, Reservation>();
  private readonly destinationReservations = new Map<ActorId, Reservation>();
  // Actors paused in choke-point congestion waits; lets trailing units distinguish
  // an active single-file queue from a permanently parked stationary blocker.
  private readonly activeWaitingActors = new Set<ActorId>();
  // Air destinations deliberately do not participate in ground occupancy or
  // navigation. They only keep flyers on the same logical flight layer from
  // receiving the same final formation slot.
  private readonly airDestinationReservations = new Map<ActorId, AirReservation>();
  private nextAirReservationToken = 1;

  constructor(private readonly scene: Phaser.Scene) {
    scene.events.once(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
  }

  /**
   * Projects the actor's current footprint pattern onto a candidate center
   * tile. Multi-tile units must reserve every covered tile, not only the
   * logical center used by pathfinding.
   */
  getActorFootprintAtTile(actor: Phaser.GameObjects.GameObject, centerTile: Vector2Simple): Vector2Simple[] {
    const tilemap = getSceneComponent(this.scene, TilemapComponent)?.tilemap;
    if (!tilemap) return [centerTile];
    return getTileCoordsUnderObjectAtTile(tilemap, actor, centerTile);
  }

  isFootprintFree(
    actorId: ActorId,
    footprint: Vector2Simple[],
    heightLayer: number,
    options?: MovementOccupancyOptions
  ): boolean {
    if (MovementOccupancyService.DISABLED) return true;
    return this.getBlockingActors(actorId, footprint, heightLayer, options).length === 0;
  }

  tryReserveStep(actorId: ActorId, footprint: Vector2Simple[], heightLayer: number): MovementReservationResult {
    if (MovementOccupancyService.DISABLED) return { reserved: true, blockers: [] };
    return this.reserve(actorId, footprint, heightLayer, this.stepReservations, {
      includeDestinationReservations: false
    });
  }

  reserveDestination(
    actorId: ActorId,
    footprint: Vector2Simple[],
    heightLayer: number,
    options?: MovementOccupancyOptions
  ): boolean {
    if (MovementOccupancyService.DISABLED) return true;
    return this.reserve(actorId, footprint, heightLayer, this.destinationReservations, options).reserved;
  }

  releaseStep(actorId: ActorId): void {
    this.stepReservations.delete(actorId);
  }

  releaseDestination(actorId: ActorId): void {
    this.destinationReservations.delete(actorId);
  }

  releaseAll(actorId: ActorId): void {
    this.releaseStep(actorId);
    this.releaseDestination(actorId);
    this.releaseAirDestination(actorId);
    this.activeWaitingActors.delete(actorId);
  }

  /**
   * Claims a single final tile for a flying actor without consulting terrain,
   * ground footprints, or ground reservations. Reservations are layer-scoped so
   * future altitude systems can safely reuse the same horizontal coordinate.
   */
  reserveAirDestination(actorId: ActorId, tile: Vector2Simple, heightLayer: number): number | undefined {
    if (!this.isAirDestinationAvailable(actorId, tile, heightLayer)) return undefined;
    if (MovementOccupancyService.DISABLED) return 0;
    const key = this.toKey(tile, heightLayer);
    const token = this.nextAirReservationToken++;
    this.airDestinationReservations.set(actorId, { actorId, keys: [key], token });
    return token;
  }

  /** Read-only reservation probe for a flyer deciding whether it has room to spread out. */
  isAirDestinationAvailable(actorId: ActorId, tile: Vector2Simple, heightLayer: number): boolean {
    if (MovementOccupancyService.DISABLED) return true;
    const key = this.toKey(tile, heightLayer);
    for (const reservation of this.airDestinationReservations.values()) {
      if (reservation.actorId !== actorId && reservation.keys.includes(key)) return false;
    }
    return true;
  }

  /** Identify the reservation owned by a movement so cancellation cannot release its replacement. */
  getAirDestinationToken(actorId: ActorId): number | undefined {
    return this.airDestinationReservations.get(actorId)?.token;
  }

  /** Snapshot the claimed tile; movement tokens are local and must not be persisted. */
  getAirDestination(actorId: ActorId): Vector3Simple | null {
    const key = this.airDestinationReservations.get(actorId)?.keys[0];
    if (!key) return null;
    const [x, y, z] = key.split(",").map(Number);
    return { x: x!, y: y!, z: z! };
  }

  /** Replace air claims as a batch before resumed commands can allocate destinations. */
  restoreAirDestinations(actors: readonly ActorDefinition[]): void {
    this.airDestinationReservations.clear();
    const ordered = [...actors].sort((a, b) => {
      const left = a.id?.id ?? "";
      const right = b.id?.id ?? "";
      return left < right ? -1 : left > right ? 1 : 0;
    });
    for (const actor of ordered) {
      const id = actor.id?.id;
      const tile = actor.airDestination;
      if (!id || !tile || !Number.isFinite(tile.x) || !Number.isFinite(tile.y) || !Number.isFinite(tile.z)) continue;
      this.reserveAirDestination(id, tile, tile.z);
    }
  }

  /** Discard a slot when another movement sends the actor elsewhere. */
  releaseAirDestinationUnlessMatching(actorId: ActorId, tile: Vector2Simple, heightLayer: number): void {
    const reservation = this.airDestinationReservations.get(actorId);
    if (reservation && !reservation.keys.includes(this.toKey(tile, heightLayer))) {
      this.airDestinationReservations.delete(actorId);
    }
  }

  /**
   * Releases the current air-formation slot when its order ends or is replaced.
   * A token prevents a cancelled older tween from clearing its replacement's slot.
   */
  releaseAirDestination(actorId: ActorId, token?: number): void {
    if (token !== undefined && this.airDestinationReservations.get(actorId)?.token !== token) return;
    this.airDestinationReservations.delete(actorId);
  }

  getBlockingActors(
    actorId: ActorId,
    footprint: Vector2Simple[],
    heightLayer: number,
    options: MovementOccupancyOptions = {}
  ): ActorId[] {
    if (MovementOccupancyService.DISABLED) return [];
    const includeDestinationReservations = options.includeDestinationReservations ?? true;
    const keys = footprint.map((tile) => this.toKey(tile, heightLayer));
    const blockers = new Set<ActorId>();

    this.collectReservationBlockers(blockers, actorId, keys, this.stepReservations);
    if (includeDestinationReservations) {
      this.collectReservationBlockers(blockers, actorId, keys, this.destinationReservations);
    }
    this.collectCurrentOccupancyBlockers(
      blockers,
      actorId,
      footprint,
      heightLayer,
      options.ignoreCurrentOccupancyActorIds
    );

    return Array.from(blockers).sort();
  }

  /** Fast-path set of `"x,y,heightLayer"` keys for callers that only perform membership checks. */
  getDynamicBlockerKeySetForActor(actorId: ActorId, options: MovementOccupancyOptions = {}): ReadonlySet<string> {
    if (MovementOccupancyService.DISABLED) return new Set();
    const includeDestinationReservations = options.includeDestinationReservations ?? true;
    const blockedKeys = new Set<string>();

    const tilemap = getSceneComponent(this.scene, TilemapComponent)?.tilemap;
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    if (tilemap && actorIndex) {
      for (const actor of actorIndex.getAllIdActors()) {
        if (!isGameObjectActiveInActiveScene(actor)) continue;
        if (!isGroundOccupant(actor)) continue;
        const otherId = getActorComponent(actor, IdComponent)?.id;
        if (!otherId || otherId === actorId) continue;
        const heightLayer = this.getActorHeightLayer(actor);
        const footprint = actorIndex.getActorFootprint(actor);
        for (let i = 0; i < footprint.length; i++) {
          const tile = footprint[i]!;
          blockedKeys.add(`${tile.x},${tile.y},${heightLayer}`);
        }
      }
    }

    for (const reservation of this.stepReservations.values()) {
      if (reservation.actorId === actorId) continue;
      for (let i = 0; i < reservation.keys.length; i++) {
        blockedKeys.add(reservation.keys[i]!);
      }
    }

    if (includeDestinationReservations) {
      for (const reservation of this.destinationReservations.values()) {
        if (reservation.actorId === actorId) continue;
        for (let i = 0; i < reservation.keys.length; i++) {
          blockedKeys.add(reservation.keys[i]!);
        }
      }
    }

    return blockedKeys;
  }

  getDynamicBlockersForActor(actorId: ActorId, options: MovementOccupancyOptions = {}): MovementDynamicBlocker[] {
    if (MovementOccupancyService.DISABLED) return [];
    const blockedKeys = this.getDynamicBlockerKeySetForActor(actorId, options);
    const result: MovementDynamicBlocker[] = [];
    for (const key of blockedKeys) {
      const firstComma = key.indexOf(",");
      const secondComma = key.indexOf(",", firstComma + 1);
      const x = Number(key.slice(0, firstComma));
      const y = Number(key.slice(firstComma + 1, secondComma));
      const heightLayer = Math.round(Number(key.slice(secondComma + 1)));
      result.push({ tile: { x, y }, heightLayer });
    }
    return result.sort((a, b) => {
      if (a.heightLayer !== b.heightLayer) return a.heightLayer - b.heightLayer;
      if (a.tile.y !== b.tile.y) return a.tile.y - b.tile.y;
      return a.tile.x - b.tile.x;
    });
  }

  getDebugSnapshot(): MovementOccupancyDebugEntry[] {
    if (MovementOccupancyService.DISABLED) return [];
    const entries: MovementOccupancyDebugEntry[] = [];
    entries.push(...this.getCurrentOccupancyDebugEntries());
    entries.push(...this.getReservationDebugEntries(this.stepReservations, "step"));
    entries.push(...this.getReservationDebugEntries(this.destinationReservations, "destination"));
    return entries.sort((a, b) => {
      if (a.heightLayer !== b.heightLayer) return a.heightLayer - b.heightLayer;
      if (a.actorId !== b.actorId) return a.actorId.localeCompare(b.actorId);
      return a.source.localeCompare(b.source);
    });
  }

  hasActiveStepReservation(actorId: ActorId): boolean {
    if (MovementOccupancyService.DISABLED) return false;
    return this.stepReservations.has(actorId);
  }

  hasAnyActiveStepReservation(actorIds: ActorId[]): boolean {
    if (MovementOccupancyService.DISABLED) return false;
    return actorIds.some((actorId) => this.hasActiveStepReservation(actorId));
  }

  /** Marks whether an actor is paused in a bounded congestion wait behind another moving actor. */
  setActorWaiting(actorId: ActorId, waiting: boolean): void {
    if (waiting) this.activeWaitingActors.add(actorId);
    else this.activeWaitingActors.delete(actorId);
  }

  /** True when at least one blocker is either stepping or queued behind an active mover. */
  hasAnyActiveTransit(actorIds: ActorId[]): boolean {
    if (MovementOccupancyService.DISABLED) return false;
    return actorIds.some((actorId) => this.stepReservations.has(actorId) || this.activeWaitingActors.has(actorId));
  }

  private reserve(
    actorId: ActorId,
    footprint: Vector2Simple[],
    heightLayer: number,
    reservations: Map<ActorId, Reservation>,
    options?: MovementOccupancyOptions
  ): MovementReservationResult {
    const keys = footprint.map((tile) => this.toKey(tile, heightLayer));
    const blockers = this.getBlockingActors(actorId, footprint, heightLayer, options);
    if (blockers.length > 0) {
      return { reserved: false, blockers };
    }
    reservations.set(actorId, { actorId, keys });
    return { reserved: true, blockers: [] };
  }

  private collectReservationBlockers(
    blockers: Set<ActorId>,
    actorId: ActorId,
    keys: string[],
    reservations: Map<ActorId, Reservation>
  ): void {
    const keySet = new Set(keys);
    for (const reservation of reservations.values()) {
      if (reservation.actorId === actorId) continue;
      if (reservation.keys.some((key) => keySet.has(key))) {
        blockers.add(reservation.actorId);
      }
    }
  }

  private collectCurrentOccupancyBlockers(
    blockers: Set<ActorId>,
    actorId: ActorId,
    footprint: readonly Vector2Simple[],
    heightLayer: number,
    ignoreActorIds?: ReadonlySet<ActorId>
  ): void {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    if (!actorIndex) return;
    for (const actor of actorIndex.getActiveActorsAtTiles(footprint, isGroundOccupant)) {
      const id = getActorComponent(actor, IdComponent)?.id;
      if (!id || id === actorId || ignoreActorIds?.has(id)) continue;

      // Use the actor's live logical height so units standing on walls/stairs
      // block only that elevated layer instead of the ground below.
      if (this.getActorHeightLayer(actor) === Math.round(heightLayer)) blockers.add(id);
    }
  }

  private getCurrentOccupancyDebugEntries(): MovementOccupancyDebugEntry[] {
    const tilemap = getSceneComponent(this.scene, TilemapComponent)?.tilemap;
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    if (!tilemap || !actorIndex) return [];

    const entries: MovementOccupancyDebugEntry[] = [];
    for (const actor of actorIndex.getAllIdActors()) {
      if (!isGameObjectActiveInActiveScene(actor)) continue;
      if (!isGroundOccupant(actor)) continue;

      const actorId = getActorComponent(actor, IdComponent)?.id;
      if (!actorId) continue;
      entries.push({
        actorId,
        tiles: actorIndex
          .getActorFootprint(actor)
          .map((tile) => ({ ...tile }))
          .sort((a, b) => a.y - b.y || a.x - b.x),
        heightLayer: this.getActorHeightLayer(actor),
        source: "current"
      });
    }
    return entries;
  }

  private getReservationDebugEntries(
    reservations: Map<ActorId, Reservation>,
    source: "step" | "destination"
  ): MovementOccupancyDebugEntry[] {
    return Array.from(reservations.values()).map((reservation) => {
      const parsed = reservation.keys.map((key) => {
        const [x, y, z] = key.split(",").map(Number);
        return { tile: { x: x!, y: y! }, heightLayer: z! };
      });
      return {
        actorId: reservation.actorId,
        tiles: parsed.map((entry) => entry.tile).sort((a, b) => (a.y !== b.y ? a.y - b.y : a.x - b.x)),
        heightLayer: parsed[0]?.heightLayer ?? 0,
        source
      };
    });
  }

  private getActorHeightLayer(actor: Phaser.GameObjects.GameObject): number {
    // Dynamic blockers must use the actor's current rendered/logical z layer,
    // not the target tile height, so units on walls do not block ground tiles.
    const z = getActorComponent(actor, RepresentableComponent)?.logicalWorldTransform.z ?? 0;
    return Math.round(z);
  }

  private toKey(tile: Vector2Simple, heightLayer: number): string {
    return `${tile.x},${tile.y},${Math.round(heightLayer)}`;
  }

  private destroy(): void {
    this.stepReservations.clear();
    this.destinationReservations.clear();
    this.airDestinationReservations.clear();
    this.activeWaitingActors.clear();
  }
}

function isGroundOccupant(actor: Phaser.GameObjects.GameObject): boolean {
  return (
    !!getActorComponent(actor, ActorTranslateComponent) &&
    !!getActorComponent(actor, RepresentableComponent) &&
    !getActorComponent(actor, FlyingComponent) &&
    !getActorComponent(actor, HealthComponent)?.killed
  );
}
