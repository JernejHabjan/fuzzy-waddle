import type Phaser from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { AttackData } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/attack-data";
import { getActorComponent } from "../../../data/actor-component";
import { getGameObjectCurrentTile, isGameObjectActiveInActiveScene } from "../../../data/game-object-helper";
import { DistanceHelper } from "../../../library/distance-helper";
import { getTileCoordsUnderObject } from "../../../library/tile-under-object";
import { getSceneComponent } from "../../../world/services/scene-component-helpers";
import { TilemapComponent } from "../../../world/tilemap/tilemap.component";
import { FlyingComponent } from "../movement/flying-component";
import { getHighGroundRangeBonus } from "./high-ground.helper";

type AttackRange = Pick<AttackData, "range" | "minRange" | "canTargetAir" | "highGroundRangeBonus">;

/** Target geometry and weapon constraints sampled together for one combat decision. */
export interface AttackRangeCheck {
  /** Center of the target in logical tile coordinates. */
  readonly targetTile: Vector2Simple;
  /** Whether a tile lies inside the target's footprint, including its center. */
  coversTargetTile(tile: Vector2Simple): boolean;
  /** Whether a compatible weapon can fire from this tile at the attacker's current altitude. */
  canAttackFrom(tile: Vector2Simple): boolean;
}

/** Physical weapon admission, independent of the length/reachability of an approach route. */
export function isWithinAttackRange(
  attacker: Phaser.GameObjects.GameObject,
  target: Phaser.GameObjects.GameObject,
  attack: AttackRange | null
): boolean {
  if (!attack) return false;
  const range = getAttackRangeCheck(attacker, target, [attack]);
  if (!range) return false;
  const from = getGameObjectCurrentTile(attacker);
  return !!from && range.canAttackFrom(from);
}

/** Snapshots the target geometry and compatible weapon ranges for testing possible approach tiles. */
export function getAttackRangeCheck(
  attacker: Phaser.GameObjects.GameObject,
  target: Phaser.GameObjects.GameObject,
  attacks: readonly AttackRange[]
): AttackRangeCheck | undefined {
  if (
    !isGameObjectActiveInActiveScene(attacker) ||
    !isGameObjectActiveInActiveScene(target) ||
    attacker.scene !== target.scene
  )
    return undefined;
  const targetFlying = !!getActorComponent(target, FlyingComponent);
  const compatibleAttacks = targetFlying ? attacks.filter((attack) => attack.canTargetAir) : attacks;
  if (!compatibleAttacks.length) return undefined;
  const to = getGameObjectCurrentTile(target);
  if (!to) return undefined;
  const tilemap = getSceneComponent(attacker.scene, TilemapComponent)?.tilemap;
  // Ground buildings are attacked at their occupied edge. Air targets have no ground footprint to attack.
  const footprint = tilemap && !targetFlying ? getTileCoordsUnderObject(tilemap, target) : [];
  const positions = footprint.length ? footprint : [to];
  const height = DistanceHelper.getFlyingHeightInTiles(target) - DistanceHelper.getFlyingHeightInTiles(attacker);
  const ranges = compatibleAttacks.map((attack) => ({
    min: attack.minRange,
    max: attack.range + getHighGroundRangeBonus(attacker, target, attack)
  }));
  return {
    targetTile: to,
    coversTargetTile: (tile) =>
      (tile.x === to.x && tile.y === to.y) || positions.some((position) => position.x === tile.x && position.y === tile.y),
    canAttackFrom: (from) => {
      let distance = Infinity;
      for (const position of positions)
        distance = Math.min(distance, Math.hypot(position.x - from.x, position.y - from.y, height));
      // Preserve the native whole-tile distance rule; render interpolation must not introduce a new weapon balance rule.
      distance = Math.floor(distance);
      return ranges.some(({ min, max }) => distance >= min && distance <= max);
    }
  };
}
