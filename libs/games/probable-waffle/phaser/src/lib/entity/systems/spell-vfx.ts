import Phaser from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { EffectsAnims } from "../../animations/effects";
import { TilemapComponent } from "../../world/tilemap/tilemap.component";
import { ProjectileType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/projectile-type";
import { PhaserProjectileFactory } from "../../combat/phaser-projectile-factory";
import type { SpellCone } from "./spell-cone";

const BRANCH_FULL_ANIMATION = "mobs_forest_wendigo_branch - full animation";

const ISO_RATIO = 0.5;

function getIsoRatio(): number {
  return ISO_RATIO;
}

/** Plays an expanding isometric ring on the ground. Purely cosmetic and self-cleaning. */
export function playIsometricShockwave(
  scene: Phaser.Scene,
  center: Vector2Simple,
  radiusTiles: number,
  color: number,
  options?: { durationMs?: number; fillAlpha?: number; lineAlpha?: number; lineWidth?: number; riseY?: number }
): void {
  if (!scene.add?.graphics || !scene.tweens?.add) return;
  const durationMs = options?.durationMs ?? 340;
  const fillAlpha = options?.fillAlpha ?? 0.22;
  const lineAlpha = options?.lineAlpha ?? 0.85;
  const lineWidth = options?.lineWidth ?? 3;
  const riseY = options?.riseY ?? 0;

  const maxRx = Math.max(12, radiusTiles * TilemapComponent.tileWidth);
  const maxRy = maxRx * getIsoRatio();
  const graphics = scene.add.graphics().setPosition(center.x, center.y).setDepth(center.y + 2);
  const state = { progress: 0.15 };

  const redraw = () => {
    if (!graphics.active) return;
    const p = state.progress;
    const alpha = Math.max(0, 1 - p);
    const w = maxRx * 2 * p;
    const h = maxRy * 2 * p;
    graphics.clear();
    if (fillAlpha > 0) {
      graphics.fillStyle(color, fillAlpha * alpha);
      graphics.fillEllipse(0, 0, w, h);
    }
    graphics.lineStyle(lineWidth, color, lineAlpha * alpha);
    graphics.strokeEllipse(0, 0, w, h);
    if (riseY !== 0) {
      graphics.y = center.y + riseY * p;
    }
  };

  redraw();
  scene.tweens.add({
    targets: state,
    progress: 1,
    duration: durationMs,
    ease: "Cubic.easeOut",
    onUpdate: redraw,
    onComplete: () => graphics.destroy()
  });
}

/** Shows an expanding scan wave and lingering outline ellipse for Reveal Traps. */
export function playRevealTrapsPulse(
  scene: Phaser.Scene,
  center: Vector2Simple,
  radiusTiles: number,
  color = 0xffd489
): void {
  if (!scene.add?.graphics || !scene.tweens?.add) return;

  playIsometricShockwave(scene, center, radiusTiles, color, {
    durationMs: 900,
    fillAlpha: 0.16,
    lineAlpha: 0.85,
    lineWidth: 2.5
  });

  const rx = Math.max(12, radiusTiles * TilemapComponent.tileWidth);
  const ry = rx * getIsoRatio();
  const outline = scene.add.graphics().setPosition(center.x, center.y).setDepth(center.y + 2);
  outline.fillStyle(color, 0.08);
  outline.fillEllipse(0, 0, rx * 2, ry * 2);
  outline.lineStyle(2, color, 0.7);
  outline.strokeEllipse(0, 0, rx * 2, ry * 2);

  scene.tweens.add({
    targets: outline,
    alpha: 0,
    duration: 2400,
    ease: "Quad.easeIn",
    onComplete: () => outline.destroy()
  });
}

/** Spawns a multi-shard falling icicle blizzard scattered across the isometric ellipse. */
export function playSnowstormBlizzard(scene: Phaser.Scene, targetWorld: Vector2Simple, radiusTiles: number): void {
  if (!scene.add || !scene.tweens?.add || !scene.time?.delayedCall) return;
  const rx = radiusTiles * TilemapComponent.tileWidth;
  const ry = rx * getIsoRatio();
  const shardCount = 12;
  const goldenAngle = 2.399963229728653;

  playIsometricShockwave(scene, targetWorld, radiusTiles, 0x99ddff, {
    durationMs: 520,
    fillAlpha: 0.16,
    lineAlpha: 0.7
  });

  for (let i = 0; i < shardCount; i++) {
    const radial = Math.sqrt((i + 0.5) / shardCount) * 0.92;
    const angle = i * goldenAngle + (Math.random() - 0.5) * 0.35;
    const landX = targetWorld.x + Math.cos(angle) * rx * radial;
    const landY = targetWorld.y + Math.sin(angle) * ry * radial;
    const delay = i * 45 + Math.floor(Math.random() * 35);
    const fallHeight = 175 + Math.random() * 85;
    const windDriftX = -22 - Math.random() * 16;
    const fallDuration = 260 + Math.random() * 130;

    scene.time.delayedCall(delay, () => {
      if (!scene.sys?.isActive?.()) return;
      const shard =
        PhaserProjectileFactory.create(scene, ProjectileType.SnowstormProjectile) ??
        PhaserProjectileFactory.create(scene, ProjectileType.FrostBoltProjectile);
      if (!shard) return;

      scene.add.existing(shard);
      shard.setOrigin(0.5, 0.5);
      shard.setPosition(landX + windDriftX, landY - fallHeight);
      shard.setDepth(landY + 4);
      shard.setScale(0.75 + Math.random() * 0.35);
      shard.setRotation(Phaser.Math.Angle.Between(landX + windDriftX, landY - fallHeight, landX, landY));

      scene.tweens.add({
        targets: shard,
        x: landX,
        y: landY,
        duration: fallDuration,
        ease: "Cubic.easeIn",
        onComplete: () => {
          shard.destroy();
          if (!scene.sys?.isActive?.() || !scene.add?.sprite) return;
          const puff = EffectsAnims.createAndPlayEffectAnimation(scene, EffectsAnims.ANIM_IMPACT_23, landX, landY);
          puff?.setDepth?.(landY + 2)?.setTint?.(0xaaddff)?.setScale?.(0.55 + Math.random() * 0.35)?.setAlpha?.(0.8);
        }
      });
    });
  }
}

/** Always plays an icy burst + shockwave ring when Frost Nova lands, even if no enemies are hit. */
export function playFrostNovaBurst(scene: Phaser.Scene, targetWorld: Vector2Simple, radiusTiles: number): void {
  if (!scene.add) return;
  playIsometricShockwave(scene, targetWorld, radiusTiles, 0x99ddff, {
    durationMs: 360,
    fillAlpha: 0.28,
    lineAlpha: 0.9,
    lineWidth: 3
  });
  playIsometricShockwave(scene, targetWorld, radiusTiles * 0.65, 0xffffff, {
    durationMs: 240,
    fillAlpha: 0.14,
    lineAlpha: 0.75,
    lineWidth: 2
  });

  if (!scene.add?.sprite) return;
  const centerBurst = EffectsAnims.createAndPlayEffectAnimation(
    scene,
    EffectsAnims.ANIM_IMPACT_23,
    targetWorld.x,
    targetWorld.y
  );
  centerBurst?.setDepth?.(targetWorld.y + 3)?.setTint?.(0x99ddff)?.setScale?.(1.15);

  const rx = radiusTiles * TilemapComponent.tileWidth * 0.62;
  const ry = rx * getIsoRatio();
  const ringCount = 5;
  for (let i = 0; i < ringCount; i++) {
    const angle = (i / ringCount) * Math.PI * 2 + 0.3;
    const x = targetWorld.x + Math.cos(angle) * rx;
    const y = targetWorld.y + Math.sin(angle) * ry;
    const sprite = EffectsAnims.createAndPlayEffectAnimation(scene, EffectsAnims.ANIM_IMPACT_23, x, y);
    sprite?.setDepth?.(y + 2)?.setTint?.(0xbbeeff)?.setScale?.(0.65)?.setAlpha?.(0.85);
  }
}

/** Spawns staggered erupting Wendigo branch animations along a Living Branches line. */
export function playLivingBranchesLine(
  scene: Phaser.Scene,
  origin: Vector2Simple,
  aim: Vector2Simple,
  lengthTiles: number,
  tileWidth: number,
  tileHeight: number
): void {
  if (!scene.add?.sprite || !scene.time?.delayedCall) return;
  const dxRaw = (aim.x - origin.x) / tileWidth;
  const dyRaw = (aim.y - origin.y) / tileHeight;
  const dirTileX = dxRaw + dyRaw;
  const dirTileY = dyRaw - dxRaw;
  const mag = Math.hypot(dirTileX, dirTileY);
  if (!mag) return;

  const ux = dirTileX / mag;
  const uy = dirTileY / mag;
  const count = Math.max(3, Math.round(lengthTiles));
  const hasBranchAnim = scene.anims?.exists?.(BRANCH_FULL_ANIMATION) ?? false;

  for (let i = 1; i <= count; i++) {
    const dist = (i / count) * lengthTiles;
    const tx = ux * dist;
    const ty = uy * dist;
    const worldX = origin.x + ((tx - ty) * tileWidth) / 2;
    const worldY = origin.y + ((tx + ty) * tileHeight) / 2;

    scene.time.delayedCall((i - 1) * 55, () => {
      if (!scene.sys?.isActive?.()) return;
      if (hasBranchAnim) {
        const sprite = scene.add.sprite(worldX, worldY, "mobs_wendigo", "branch - full animation/0.png");
        sprite.setOrigin(0.5, 0.8);
        sprite.setDepth(worldY + 2);
        sprite.play(BRANCH_FULL_ANIMATION);
        sprite.once("animationcomplete", () => sprite.destroy());
      } else {
        const fallback = EffectsAnims.createAndPlayEffectAnimation(
          scene,
          EffectsAnims.ANIM_IMPACT_DEBRIS,
          worldX,
          worldY
        );
        fallback.setDepth(worldY + 2).setTint(0x66aa44);
      }
    });
  }
}

/** Plays an expanding earthen shockwave + debris burst around the caster for Stomp. */
export function playStompShockwave(scene: Phaser.Scene, originWorld: Vector2Simple, radiusTiles: number): void {
  if (!scene.add) return;
  playIsometricShockwave(scene, originWorld, radiusTiles, 0xc29966, {
    durationMs: 360,
    fillAlpha: 0.22,
    lineAlpha: 0.9,
    lineWidth: 3
  });
  playIsometricShockwave(scene, originWorld, radiusTiles * 0.7, 0xffe0b2, {
    durationMs: 240,
    fillAlpha: 0.12,
    lineAlpha: 0.75,
    lineWidth: 2
  });

  if (!scene.add?.sprite) return;
  const rx = radiusTiles * TilemapComponent.tileWidth * 0.55;
  const ry = rx * getIsoRatio();
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    const x = originWorld.x + Math.cos(angle) * rx;
    const y = originWorld.y + Math.sin(angle) * ry;
    const debris = EffectsAnims.createAndPlayEffectAnimation(scene, EffectsAnims.ANIM_IMPACT_DEBRIS, x, y);
    debris?.setDepth?.(y + 2)?.setScale?.(0.75)?.setAlpha?.(0.85);
  }
}

/** Plays animated cone pulses radiating from the caster (Medusa Gaze / Banshee Scream). */
export function playConeWave(scene: Phaser.Scene, cone: SpellCone, color: number, pulses = 2): void {
  if (!scene.add?.graphics || !scene.tweens?.add || !scene.time?.delayedCall) return;

  for (let p = 0; p < pulses; p++) {
    scene.time.delayedCall(p * 95, () => {
      if (!scene.sys?.isActive?.()) return;
      const graphics = scene.add.graphics().setDepth(cone.origin.y + 3);
      const state = { scale: 0.2 };

      const redraw = () => {
        if (!graphics.active) return;
        const s = state.scale;
        const alpha = Math.max(0, 1 - s);
        const scaledPoints = cone.polygon.map(
          (pt) =>
            new Phaser.Math.Vector2(
              cone.origin.x + (pt.x - cone.origin.x) * s,
              cone.origin.y + (pt.y - cone.origin.y) * s
            )
        );
        graphics.clear();
        graphics.fillStyle(color, 0.28 * alpha);
        graphics.fillPoints(scaledPoints, true);
        graphics.lineStyle(2.5, color, 0.9 * alpha);
        graphics.strokePoints(scaledPoints, true);
      };

      redraw();
      scene.tweens.add({
        targets: state,
        scale: 1,
        duration: 320,
        ease: "Cubic.easeOut",
        onUpdate: redraw,
        onComplete: () => graphics.destroy()
      });
    });
  }
}

/** Plays a rising green-gold heal burst on a healed actor. */
export function playHealBurst(scene: Phaser.Scene, targetWorld: Vector2Simple, color = 0x44ff99): void {
  if (!scene.add) return;
  playIsometricShockwave(scene, targetWorld, 0.7, color, {
    durationMs: 420,
    fillAlpha: 0.2,
    lineAlpha: 0.9,
    lineWidth: 2,
    riseY: -22
  });
  if (!scene.add?.sprite) return;
  const sprite = EffectsAnims.createAndPlayEffectAnimation(
    scene,
    EffectsAnims.ANIM_IMPACT_23,
    targetWorld.x,
    targetWorld.y - 10
  );
  sprite
    ?.setDepth?.(targetWorld.y + 3)
    ?.setTint?.(color)
    ?.setBlendMode?.(Phaser.BlendModes.ADD)
    ?.setScale?.(0.8)
    ?.setAlpha?.(0.85);
}
