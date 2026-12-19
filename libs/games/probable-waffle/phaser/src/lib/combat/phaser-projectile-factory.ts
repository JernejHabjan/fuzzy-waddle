import { ProjectileType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/projectile-type";
import Phaser from "phaser";
import type { PhaserProjectileGameObject } from "./phaser-projectile-game-object";
import Arrow from "../prefabs/weapons/Arrow";
import BallistaBolt from "../prefabs/weapons/BallistaBolt";
import CannonBall from "../prefabs/weapons/CannonBall";
import CatapultRock from "../prefabs/weapons/CatapultRock";
import CorpyAcidProjectile from "../prefabs/weapons/CorpyAcidProjectile";
import FireArrow from "../prefabs/weapons/FireArrow";
import FireBall from "../prefabs/weapons/FireBall";
import FlowerSpitProjectile from "../prefabs/weapons/FlowerSpitProjectile";
import FrostBolt from "../prefabs/weapons/FrostBolt";
import SandWormAcidProjectile from "../prefabs/weapons/SandWormAcidProjectile";
import SkaduweeOwlFurball from "../prefabs/weapons/SkaduweeOwlFurball";
import SlingshotRock from "../prefabs/weapons/SlingshotRock";
import StinkFish from "../prefabs/weapons/StinkFish";
import TivaraAlchemistVase from "../prefabs/weapons/TivaraAlchemistVase";

/**
 * Maps framework-free projectile types to their concrete Phaser Editor prefabs.
 *
 * Gameplay code owns projectile rules and identifiers; this Phaser project owns
 * the visual classes and is the only layer that should construct them directly.
 */
export class PhaserProjectileFactory {
  static create(scene: Phaser.Scene, projectileType: ProjectileType): PhaserProjectileGameObject | undefined {
    switch (projectileType) {
      case ProjectileType.SlingshotProjectile:
        return new SlingshotRock(scene);
      case ProjectileType.FlowerSpit:
        return new FlowerSpitProjectile(scene);
      case ProjectileType.SandWormAcid:
        return new SandWormAcidProjectile(scene);
      case ProjectileType.ArrowProjectile:
        return new Arrow(scene);
      case ProjectileType.FireArrowProjectile:
        return new FireArrow(scene);
      case ProjectileType.CatapultRockProjectile:
        return new CatapultRock(scene);
      case ProjectileType.HeavyCatapultRockProjectile:
        return new CatapultRock(scene, undefined, undefined, "siege_weapons_heavy_catapult", "projectile.png");
      case ProjectileType.BallistaBoltProjectile:
        return new BallistaBolt(scene);
      case ProjectileType.CannonBallProjectile:
        return new CannonBall(scene);
      case ProjectileType.FireballProjectile:
        return new FireBall(scene);
      case ProjectileType.FurballProjectile:
        return new SkaduweeOwlFurball(scene);
      case ProjectileType.VaseProjectile:
        return new TivaraAlchemistVase(scene);
      case ProjectileType.CorpyAcidProjectile:
        return new CorpyAcidProjectile(scene);
      case ProjectileType.FrostBoltProjectile:
      case ProjectileType.SnowstormProjectile:
        return new FrostBolt(scene);
      case ProjectileType.StinkFishProjectile:
        return new StinkFish(scene);
      default:
        return undefined;
    }
  }
}
