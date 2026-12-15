import type Phaser from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getActorComponent } from "../../../data/actor-component";
import { getGameObjectCurrentTile } from "../../../data/game-object-helper";
import { getSceneService } from "../scene-component-helpers";
import { ActorIndexSystem } from "../ActorIndexSystem";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { AnimationActorComponent } from "../../../entity/components/animation/animation-actor-component";
import { PawnAiController } from "../../../prefabs/ai-agents/controller/pawn-ai-controller";
import {
  findTunnelPath,
  killTrappedUnit,
  spawnTunnelHoleAtTile,
  syncActorPositionAlongPath
} from "./tunnel-network-actor-helpers";

const DEFAULT_BADGER_DIG_TILE_DURATION_MS = 280;

/**
 * Tracks active TunnelingBadger dig operations from entrance hole creation
 * through underground traversal to exit hole creation and badger burial.
 */
export class TunnelBadgerDigController {
  private readonly activeDigs = new Map<
    string,
    {
      badgerId: string;
      entranceHoleId: string;
      ownerPlayerNumber: number;
      pathTiles: Vector2Simple[];
      currentPathIndex: number;
      elapsedTileMs: number;
      tileMoveDurationMs: number;
    }
  >();

  constructor(private readonly scene: Phaser.Scene) {}

  isBadgerDigging(badgerId: string): boolean {
    return this.activeDigs.has(badgerId);
  }

  startBadgerDig(badger: Phaser.GameObjects.GameObject, targetTile: Vector2Simple): boolean {
    const badgerId = getActorComponent(badger, IdComponent)?.id;
    const owner = getActorComponent(badger, OwnerComponent)?.getOwner();
    if (!badgerId || owner === undefined || this.activeDigs.has(badgerId)) return false;

    const fromTile = getGameObjectCurrentTile(badger);
    if (!fromTile) return false;
    const roundedTarget = { x: Math.round(targetTile.x), y: Math.round(targetTile.y) };
    if (fromTile.x === roundedTarget.x && fromTile.y === roundedTarget.y) return false;

    const path = findTunnelPath(this.scene, fromTile, roundedTarget);
    if (!path || path.length < 2) return false;

    const entranceHole = spawnTunnelHoleAtTile(this.scene, fromTile, owner);
    const entranceHoleId = entranceHole ? getActorComponent(entranceHole, IdComponent)?.id : undefined;
    if (!entranceHole || !entranceHoleId) return false;

    getActorComponent(badger, PawnAiController)?.blackboard.resetAll();
    const anim = getActorComponent(badger, AnimationActorComponent);
    anim?.playCustomAnimation("burrow", {
      onComplete: () => {
        if (badger.active && this.activeDigs.has(badgerId)) {
          anim.playCustomAnimation("tunnel");
        }
      }
    });

    this.activeDigs.set(badgerId, {
      badgerId,
      entranceHoleId,
      ownerPlayerNumber: owner,
      pathTiles: path,
      currentPathIndex: 0,
      elapsedTileMs: 0,
      tileMoveDurationMs: DEFAULT_BADGER_DIG_TILE_DURATION_MS
    });
    return true;
  }

  stepActiveDigs(dt: number): void {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    if (!actorIndex) return;

    for (const [badgerId, dig] of Array.from(this.activeDigs.entries())) {
      const badger = actorIndex.getActorById(badgerId);
      const entrance = actorIndex.getActorById(dig.entranceHoleId);
      const entranceDead =
        !entrance || !entrance.active || (getActorComponent(entrance, HealthComponent)?.killed ?? false);

      if (!badger || !badger.active || getActorComponent(badger, HealthComponent)?.killed) {
        this.activeDigs.delete(badgerId);
        continue;
      }

      if (entranceDead) {
        this.activeDigs.delete(badgerId);
        killTrappedUnit(badger);
        continue;
      }

      dig.elapsedTileMs += dt;
      while (dig.elapsedTileMs >= dig.tileMoveDurationMs && dig.currentPathIndex < dig.pathTiles.length - 1) {
        dig.elapsedTileMs -= dig.tileMoveDurationMs;
        dig.currentPathIndex++;
      }

      syncActorPositionAlongPath(
        this.scene,
        badger,
        dig.pathTiles,
        dig.currentPathIndex,
        Math.min(1, dig.elapsedTileMs / dig.tileMoveDurationMs)
      );

      if (dig.currentPathIndex >= dig.pathTiles.length - 1) {
        this.activeDigs.delete(badgerId);
        const exitTile = dig.pathTiles[dig.pathTiles.length - 1]!;
        spawnTunnelHoleAtTile(this.scene, exitTile, dig.ownerPlayerNumber);
        killTrappedUnit(badger);
      }
    }
  }

  killBadgersDiggingFromEntrance(entranceHoleId: string): void {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    for (const [badgerId, dig] of Array.from(this.activeDigs.entries())) {
      if (dig.entranceHoleId !== entranceHoleId) continue;
      this.activeDigs.delete(badgerId);
      const badger = actorIndex?.getActorById(badgerId);
      if (badger && badger.active) {
        killTrappedUnit(badger);
      }
    }
  }

  clear(): void {
    this.activeDigs.clear();
  }
}
