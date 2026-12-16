import type Phaser from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { IdComponent } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/id-component";
import { getActorComponent } from "../../../data/actor-component";
import { getGameObjectCurrentTile } from "../../../data/game-object-helper";
import { arePlayersAllied } from "../../../data/player-relation";
import { emitEventSelection, getCurrentPlayerNumber } from "../../../data/scene-data";
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { getSceneService } from "../scene-component-helpers";
import { ActorIndexSystem } from "../ActorIndexSystem";
import { NavigationService } from "../navigation.service";
import { OwnerComponent } from "../../../entity/components/owner-component";
import { HealthComponent } from "../../../entity/components/combat/components/health-component";
import { ContainerComponent } from "../../../entity/components/building/container-component";
import { AnimationActorComponent } from "../../../entity/components/animation/animation-actor-component";
import { PawnAiController } from "../../../prefabs/ai-agents/controller/pawn-ai-controller";
import {
  findTunnelPath,
  killTrappedUnit,
  spawnTunnelHoleAtTile,
  syncActorPositionAlongPath
} from "./tunnel-network-actor-helpers";

const DEFAULT_BADGER_DIG_TILE_DURATION_MS = 1680;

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
      pathGraphics?: Phaser.GameObjects.Graphics;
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
    this.hideDiggingBadgerChrome(badger, badgerId);
    const anim = getActorComponent(badger, AnimationActorComponent);
    anim?.playCustomAnimation("burrow", {
      forceRestart: true,
      repeat: 0,
      returnToIdle: false,
      onComplete: () => {
        if (badger.active && this.activeDigs.has(badgerId)) {
          anim.playCustomAnimation("tunnel", {
            forceRestart: true,
            repeat: -1,
            returnToIdle: false
          });
        }
      }
    });

    const pathGraphics = this.createDigPathGraphics(path, owner);
    this.activeDigs.set(badgerId, {
      badgerId,
      entranceHoleId,
      ownerPlayerNumber: owner,
      pathTiles: path,
      currentPathIndex: 0,
      elapsedTileMs: 0,
      tileMoveDurationMs: DEFAULT_BADGER_DIG_TILE_DURATION_MS,
      pathGraphics
    });
    return true;
  }

  stepActiveDigs(dt: number): boolean {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    if (!actorIndex) return false;
    let spawnedExitHole = false;

    for (const [badgerId, dig] of Array.from(this.activeDigs.entries())) {
      const badger = actorIndex.getActorById(badgerId);
      const entrance = actorIndex.getActorById(dig.entranceHoleId);
      const entranceDead =
        !entrance || !entrance.active || (getActorComponent(entrance, HealthComponent)?.killed ?? false);

      if (!badger || !badger.active || getActorComponent(badger, HealthComponent)?.killed) {
        dig.pathGraphics?.destroy();
        this.activeDigs.delete(badgerId);
        continue;
      }

      if (entranceDead) {
        dig.pathGraphics?.destroy();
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
        dig.pathGraphics?.destroy();
        this.activeDigs.delete(badgerId);
        const exitTile = dig.pathTiles[dig.pathTiles.length - 1]!;
        spawnTunnelHoleAtTile(this.scene, exitTile, dig.ownerPlayerNumber);
        spawnedExitHole = true;
        killTrappedUnit(badger);
      }
    }
    return spawnedExitHole;
  }

  killBadgersDiggingFromEntrance(entranceHoleId: string): void {
    const actorIndex = getSceneService(this.scene, ActorIndexSystem);
    for (const [badgerId, dig] of Array.from(this.activeDigs.entries())) {
      if (dig.entranceHoleId !== entranceHoleId) continue;
      dig.pathGraphics?.destroy();
      this.activeDigs.delete(badgerId);
      const badger = actorIndex?.getActorById(badgerId);
      if (badger && badger.active) {
        killTrappedUnit(badger);
      }
    }
  }

  clear(): void {
    for (const dig of this.activeDigs.values()) {
      dig.pathGraphics?.destroy();
    }
    this.activeDigs.clear();
  }

  private hideDiggingBadgerChrome(badger: Phaser.GameObjects.GameObject, badgerId: string): void {
    badger.setData?.("tunnelDigging", true);
    badger.disableInteractive?.();
    badger.emit(ContainerComponent.GameObjectVisibilityChanged, false);
    if (this.scene instanceof ProbableWaffleScene && this.scene.communicator?.playerChanged) {
      emitEventSelection(this.scene, "selection.removed", [badgerId]);
    }
  }

  private createDigPathGraphics(pathTiles: Vector2Simple[], ownerPlayerNumber: number): Phaser.GameObjects.Graphics | undefined {
    if (!this.scene.add?.graphics) return undefined;
    const viewerPlayer = this.scene instanceof ProbableWaffleScene ? getCurrentPlayerNumber(this.scene) : undefined;
    if (viewerPlayer !== undefined && !arePlayersAllied(this.scene, viewerPlayer, ownerPlayerNumber)) {
      return undefined;
    }

    const nav = getSceneService(this.scene, NavigationService);
    if (!nav) return undefined;

    const points = pathTiles
      .map((tile) => nav.getTileWorldCenter(tile))
      .filter((pt): pt is Vector2Simple => !!pt);
    if (points.length < 2) return undefined;

    const graphics = this.scene.add.graphics();
    graphics.lineStyle(3, 0xd99b43, 0.55);
    for (let i = 0; i < points.length - 1; i++) {
      const a = points[i]!;
      const b = points[i + 1]!;
      const midX = a.x + (b.x - a.x) * 0.65;
      const midY = a.y + (b.y - a.y) * 0.65;
      graphics.lineBetween(a.x, a.y, midX, midY);
    }
    const end = points[points.length - 1]!;
    graphics.strokeCircle(end.x, end.y, 12);
    graphics.setDepth(5);
    return graphics;
  }
}
