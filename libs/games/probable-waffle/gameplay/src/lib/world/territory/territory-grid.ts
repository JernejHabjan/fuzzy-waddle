import type { TerritoryBiome } from "@fuzzy-waddle/probable-waffle-protocol";
import { getTerritoryRadialJitter } from "./territory-noise";

export interface TerritoryEmitterInput {
  readonly id: string;
  readonly ownerPlayerNumber: number;
  readonly teamId: number;
  readonly biome: TerritoryBiome;
  readonly centerX: number;
  readonly centerY: number;
  readonly maxRadius: number;
  readonly currentRadius: number;
  readonly targetRadius: number;
  readonly spreadRateTilesPerSecond: number;
  readonly recedeRateTilesPerSecond: number;
  readonly claimOrder?: number;
}

export interface TerritoryEmitterRecord {
  readonly id: string;
  readonly ownerPlayerNumber: number;
  teamId: number;
  readonly biome: TerritoryBiome;
  readonly centerX: number;
  readonly centerY: number;
  readonly maxRadius: number;
  currentRadius: number;
  targetRadius: number;
  readonly spreadRateTilesPerSecond: number;
  readonly recedeRateTilesPerSecond: number;
  receding: boolean;
  readonly claimOrder: number;
}

export interface TerritoryTileSnapshot {
  readonly x: number;
  readonly y: number;
  readonly biome: TerritoryBiome | null;
  readonly contested: boolean;
  readonly teamId: number | null;
  readonly coverage: number;
}

export interface TerritoryTileChange {
  readonly x: number;
  readonly y: number;
  readonly previousBiome: TerritoryBiome | null;
  readonly nextBiome: TerritoryBiome | null;
  readonly previousContested: boolean;
  readonly nextContested: boolean;
  readonly nextTeamId: number | null;
  readonly coverage: number;
}

export interface TerritoryStepResult {
  readonly changedTiles: readonly TerritoryTileChange[];
  readonly removedEmitterIds: readonly string[];
  readonly hasAnimatingEmitters: boolean;
}

interface InternalTileCell {
  biome: TerritoryBiome | null;
  contested: boolean;
  teamId: number | null;
  coverage: number;
  /** Emitter ID -> monotonic claim sequence for First-Claim Wins allied resolution. */
  claims: Map<string, number>;
}

const COVERAGE_THRESHOLD = 0.35;
const EDGE_SOFTNESS = 0.85;
const RADIUS_EPSILON = 0.005;

/**
 * Pure deterministic territory grid tracking per-tile faction Sand/Snow coverage,
 * First-Claim Wins allied visual ownership, seamless handoff on emitter death,
 * and enemy contested neutral zones.
 */
export class TerritoryGrid {
  private readonly emitters = new Map<string, TerritoryEmitterRecord>();
  private readonly cells: InternalTileCell[];
  private nextClaimSequence = 1;
  private nextEmitterOrder = 1;

  constructor(
    public readonly width: number,
    public readonly height: number,
    private readonly isTileConvertible: (x: number, y: number) => boolean = () => true
  ) {
    this.cells = Array.from({ length: width * height }, () => ({
      biome: null,
      contested: false,
      teamId: null,
      coverage: 0,
      claims: new Map()
    }));
  }

  /** Registers or updates an emitter and immediately reconciles its covered tiles. */
  registerEmitter(input: TerritoryEmitterInput): TerritoryTileChange[] {
    const existing = this.emitters.get(input.id);
    const claimOrder =
      input.claimOrder ?? existing?.claimOrder ?? this.nextEmitterOrder++;
    if (claimOrder >= this.nextEmitterOrder) {
      this.nextEmitterOrder = claimOrder + 1;
    }

    const record: TerritoryEmitterRecord = {
      id: input.id,
      ownerPlayerNumber: input.ownerPlayerNumber,
      teamId: input.teamId,
      biome: input.biome,
      centerX: input.centerX,
      centerY: input.centerY,
      maxRadius: Math.max(0, input.maxRadius),
      currentRadius: Math.max(0, input.currentRadius),
      targetRadius: Math.max(0, input.targetRadius),
      spreadRateTilesPerSecond: Math.max(0.1, input.spreadRateTilesPerSecond),
      recedeRateTilesPerSecond: Math.max(0.1, input.recedeRateTilesPerSecond),
      receding: false,
      claimOrder
    };
    this.emitters.set(input.id, record);
    return this.recomputeRegion(record.centerX, record.centerY, Math.max(record.maxRadius, record.currentRadius) + 2);
  }

  /** Updates an emitter's target radius (e.g., transitioning from construction seed to full spread). */
  setEmitterTargetRadius(id: string, targetRadius: number): void {
    const emitter = this.emitters.get(id);
    if (!emitter || emitter.receding) return;
    emitter.targetRadius = Math.max(0, Math.min(emitter.maxRadius, targetRadius));
  }

  /** Starts receding an emitter inward to zero after destruction. */
  startReceding(id: string): void {
    const emitter = this.emitters.get(id);
    if (!emitter) return;
    emitter.receding = true;
    emitter.targetRadius = 0;
  }

  /** Removes an emitter immediately without recession animation. */
  removeEmitterImmediate(id: string): TerritoryTileChange[] {
    const emitter = this.emitters.get(id);
    if (!emitter) return [];
    const { centerX, centerY, currentRadius, maxRadius } = emitter;
    this.emitters.delete(id);
    return this.recomputeRegion(centerX, centerY, Math.max(currentRadius, maxRadius) + 2);
  }

  /** Advances all active expanding/receding emitters by a fixed simulation step in seconds. */
  step(deltaSeconds: number): TerritoryStepResult {
    if (deltaSeconds <= 0 || this.emitters.size === 0) {
      return { changedTiles: [], removedEmitterIds: [], hasAnimatingEmitters: this.hasAnimatingEmitters() };
    }

    const dirtyRegions: Array<{ cx: number; cy: number; r: number }> = [];
    const removedEmitterIds: string[] = [];

    for (const emitter of this.getOrderedEmitters()) {
      const diff = emitter.targetRadius - emitter.currentRadius;
      if (Math.abs(diff) <= RADIUS_EPSILON) {
        emitter.currentRadius = emitter.targetRadius;
        if (emitter.receding && emitter.currentRadius <= RADIUS_EPSILON) {
          dirtyRegions.push({ cx: emitter.centerX, cy: emitter.centerY, r: emitter.maxRadius + 2 });
          this.emitters.delete(emitter.id);
          removedEmitterIds.push(emitter.id);
        }
        continue;
      }

      const previousRadius = emitter.currentRadius;
      const rate = diff > 0 ? emitter.spreadRateTilesPerSecond : emitter.recedeRateTilesPerSecond;
      const stepDelta = Math.sign(diff) * Math.min(Math.abs(diff), rate * deltaSeconds);
      emitter.currentRadius = Math.max(0, emitter.currentRadius + stepDelta);

      dirtyRegions.push({
        cx: emitter.centerX,
        cy: emitter.centerY,
        r: Math.max(previousRadius, emitter.currentRadius) + 2
      });

      if (emitter.receding && emitter.currentRadius <= RADIUS_EPSILON) {
        emitter.currentRadius = 0;
        this.emitters.delete(emitter.id);
        removedEmitterIds.push(emitter.id);
      }
    }

    const changedByKey = new Map<number, TerritoryTileChange>();
    for (const region of dirtyRegions) {
      for (const change of this.recomputeRegion(region.cx, region.cy, region.r)) {
        const key = change.y * this.width + change.x;
        const prior = changedByKey.get(key);
        changedByKey.set(
          key,
          prior
            ? {
                ...change,
                previousBiome: prior.previousBiome,
                previousContested: prior.previousContested
              }
            : change
        );
      }
    }

    return {
      changedTiles: Array.from(changedByKey.values()),
      removedEmitterIds,
      hasAnimatingEmitters: this.hasAnimatingEmitters()
    };
  }

  /** Re-evaluates all tiles (e.g., after map tile convertibility changes like digging/refilling a moat). */
  recomputeAll(): TerritoryTileChange[] {
    return this.recomputeBounds(0, 0, this.width - 1, this.height - 1);
  }

  /** Re-evaluates a single tile when its underlying terrain convertibility changed. */
  recomputeTile(x: number, y: number): TerritoryTileChange[] {
    if (!this.inBounds(x, y)) return [];
    return this.recomputeBounds(x, y, x, y);
  }

  hasAnimatingEmitters(): boolean {
    for (const emitter of this.emitters.values()) {
      if (Math.abs(emitter.targetRadius - emitter.currentRadius) > RADIUS_EPSILON || emitter.receding) {
        return true;
      }
    }
    return false;
  }

  getEmitter(id: string): Readonly<TerritoryEmitterRecord> | undefined {
    return this.emitters.get(id);
  }

  getOrderedEmitters(): TerritoryEmitterRecord[] {
    return Array.from(this.emitters.values()).sort(
      (a, b) => a.claimOrder - b.claimOrder || a.id.localeCompare(b.id)
    );
  }

  getTileState(x: number, y: number): TerritoryTileSnapshot | undefined {
    if (!this.inBounds(x, y)) return undefined;
    const cell = this.cells[y * this.width + x]!;
    return {
      x,
      y,
      biome: cell.biome,
      contested: cell.contested,
      teamId: cell.teamId,
      coverage: cell.coverage
    };
  }

  /** True when tile (x, y) is covered by teamId and NOT contested by an enemy team. */
  isTileInTeamTerritory(x: number, y: number, teamId: number): boolean {
    if (!this.inBounds(x, y)) return false;
    const cell = this.cells[y * this.width + x]!;
    return !cell.contested && cell.teamId === teamId;
  }

  /** True when tile (x, y) is inside or 8-neighbor adjacent to non-contested teamId territory. */
  isTileTouchingTeamTerritory(x: number, y: number, teamId: number): boolean {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        if (this.isTileInTeamTerritory(x + dx, y + dy, teamId)) {
          return true;
        }
      }
    }
    return false;
  }

  /** Samples smooth continuous coverage [0, 1] for an emitter at fractional tile coordinates. */
  sampleEmitterCoverageAt(emitter: Readonly<TerritoryEmitterRecord>, fx: number, fy: number): number {
    if (emitter.currentRadius <= RADIUS_EPSILON) return 0;
    const distance = Math.hypot(fx - emitter.centerX, fy - emitter.centerY) + getTerritoryRadialJitter(fx, fy);
    const raw = (emitter.currentRadius - distance) / EDGE_SOFTNESS;
    return raw <= 0 ? 0 : raw >= 1 ? 1 : raw;
  }

  /** Returns the First-Claim sequence number for an emitter on tile (x, y), if claimed. */
  getTileClaimSequence(x: number, y: number, emitterId: string): number | undefined {
    if (!this.inBounds(x, y)) return undefined;
    return this.cells[y * this.width + x]!.claims.get(emitterId);
  }

  /** Returns a canonical deterministic digest of emitter & tile state for multiplayer state hashing. */
  getCanonicalDigest(): string {
    const emitterPart = this.getOrderedEmitters()
      .map(
        (e) =>
          `${e.id}:${e.teamId}:${e.biome}:${Math.round(e.centerX * 10)}:${Math.round(e.centerY * 10)}:${Math.round(e.currentRadius * 100)}:${e.receding ? 1 : 0}`
      )
      .join("|");
    let sandCount = 0;
    let snowCount = 0;
    let contestedCount = 0;
    let hash = 5381;
    for (let i = 0; i < this.cells.length; i++) {
      const cell = this.cells[i]!;
      if (cell.contested) contestedCount++;
      else if (cell.biome === "sand") sandCount++;
      else if (cell.biome === "snow") snowCount++;
      const code = cell.contested ? 3 : cell.biome === "sand" ? 1 : cell.biome === "snow" ? 2 : 0;
      if (code !== 0) {
        hash = ((hash << 5) + hash + (i * 7 + code + (cell.teamId ?? 0) * 13)) | 0;
      }
    }
    return `v1:${sandCount},${snowCount},${contestedCount},${hash >>> 0}:${emitterPart}`;
  }

  private inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  private recomputeRegion(centerX: number, centerY: number, radius: number): TerritoryTileChange[] {
    const minX = Math.max(0, Math.floor(centerX - radius));
    const maxX = Math.min(this.width - 1, Math.ceil(centerX + radius));
    const minY = Math.max(0, Math.floor(centerY - radius));
    const maxY = Math.min(this.height - 1, Math.ceil(centerY + radius));
    return this.recomputeBounds(minX, minY, maxX, maxY);
  }

  private recomputeBounds(minX: number, minY: number, maxX: number, maxY: number): TerritoryTileChange[] {
    const orderedEmitters = this.getOrderedEmitters();
    const changes: TerritoryTileChange[] = [];

    for (let y = minY; y <= maxY; y++) {
      for (let x = minX; x <= maxX; x++) {
        const cell = this.cells[y * this.width + x]!;
        const previousBiome = cell.biome;
        const previousContested = cell.contested;
        const previousTeamId = cell.teamId;
        const previousCoverage = cell.coverage;

        if (!this.isTileConvertible(x, y)) {
          cell.claims.clear();
          cell.biome = null;
          cell.contested = false;
          cell.teamId = null;
          cell.coverage = 0;
          if (previousBiome !== null || previousContested || previousTeamId !== null) {
            changes.push({
              x,
              y,
              previousBiome,
              nextBiome: null,
              previousContested,
              nextContested: false,
              nextTeamId: null,
              coverage: 0
            });
          }
          continue;
        }

        const fx = x + 0.5;
        const fy = y + 0.5;
        const activeIds = new Set<string>();
        const teams = new Set<number>();
        let maxCoverage = 0;
        let firstEmitter: TerritoryEmitterRecord | null = null;
        let firstSeq = Infinity;

        for (const emitter of orderedEmitters) {
          const bound = emitter.currentRadius + 1.6;
          if (Math.abs(fx - emitter.centerX) > bound || Math.abs(fy - emitter.centerY) > bound) {
            continue;
          }
          const coverage = this.sampleEmitterCoverageAt(emitter, fx, fy);
          if (coverage < COVERAGE_THRESHOLD) continue;

          activeIds.add(emitter.id);
          teams.add(emitter.teamId);
          if (coverage > maxCoverage) maxCoverage = coverage;

          let seq = cell.claims.get(emitter.id);
          if (seq === undefined) {
            seq = this.nextClaimSequence++;
            cell.claims.set(emitter.id, seq);
          }
          if (seq < firstSeq) {
            firstSeq = seq;
            firstEmitter = emitter;
          }
        }

        for (const existingId of cell.claims.keys()) {
          if (!activeIds.has(existingId)) {
            cell.claims.delete(existingId);
          }
        }

        const contested = teams.size > 1;
        const nextBiome: TerritoryBiome | null = contested ? null : (firstEmitter?.biome ?? null);
        const nextTeamId: number | null = contested || teams.size === 0 ? null : Array.from(teams)[0]!;
        const nextCoverage = contested ? 0 : maxCoverage;

        cell.biome = nextBiome;
        cell.contested = contested;
        cell.teamId = nextTeamId;
        cell.coverage = nextCoverage;

        if (
          previousBiome !== nextBiome ||
          previousContested !== contested ||
          previousTeamId !== nextTeamId ||
          Math.abs(previousCoverage - nextCoverage) > 0.05
        ) {
          changes.push({
            x,
            y,
            previousBiome,
            nextBiome,
            previousContested,
            nextContested: contested,
            nextTeamId,
            coverage: nextCoverage
          });
        }
      }
    }

    return changes;
  }
}
