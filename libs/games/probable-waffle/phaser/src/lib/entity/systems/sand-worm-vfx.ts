import Phaser from "phaser";
import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import { EffectsAnims } from "../../animations/effects";
import { TilemapComponent } from "../../world/tilemap/tilemap.component";
import { playIsometricShockwave } from "./spell-vfx";

const ISO_RATIO = 0.5;
const ERUPTION_SPRITE_WIDTH = 192;
const WARNING_RING_SEGMENTS = 24;
const CRACK_COUNT = 6;

function shakeCameraIfInView(
  scene: Phaser.Scene,
  worldPos: Vector2Simple,
  durationMs: number,
  intensity: number
): void {
  const camera = scene.cameras?.main;
  if (!camera?.shake) return;
  const view = camera.worldView;
  if (view && typeof view.contains === "function" && !view.contains(worldPos.x, worldPos.y)) {
    return;
  }
  camera.shake(durationMs, intensity);
}

/**
 * Plays a ground-shake telegraph warning visible to every player with vision on the target tile.
 * Returns an idempotent cleanup callback for early cancellation (e.g. caster death or scene shutdown).
 */
export function playSandWormWarning(
  scene: Phaser.Scene,
  center: Vector2Simple,
  radiusTiles: number,
  durationMs: number,
  color = 0xe69530
): () => void {
  if (!scene.add?.graphics) return () => undefined;

  const rx = Math.max(24, radiusTiles * TilemapComponent.tileWidth);
  const ry = rx * ISO_RATIO;
  const graphics = scene.add
    .graphics()
    .setPosition(center.x, center.y)
    .setDepth(Math.max(1, center.y - 4));
  const state = { progress: 0 };
  let cleanedUp = false;
  let tremorEvent: Phaser.Time.TimerEvent | undefined;
  let tween: Phaser.Tweens.Tween | undefined;

  const drawWarning = () => {
    if (cleanedUp || !graphics.active) return;
    const p = Math.min(1, Math.max(0, state.progress));
    const pulse = 0.5 + 0.5 * Math.sin(p * Math.PI * 10);
    const jitterX = (Math.sin(p * 70) * 1.5 + Math.cos(p * 110)) * p;
    const jitterY = Math.cos(p * 85) * 1.0 * p;

    graphics.setPosition(center.x + jitterX, center.y + jitterY);
    graphics.clear();

    // Outer translucent warning zone so enemies clearly see the full danger radius.
    graphics.fillStyle(color, 0.14 + 0.14 * pulse);
    graphics.fillEllipse(0, 0, rx * 2, ry * 2);

    // Outer solid danger border.
    graphics.lineStyle(3, color, 0.75 + 0.25 * pulse);
    graphics.strokeEllipse(0, 0, rx * 2, ry * 2);

    // Inner countdown ring expanding outward to signal imminent eruption.
    const innerScale = 0.22 + 0.78 * p;
    graphics.lineStyle(2, 0xffd27d, 0.45 + 0.45 * p);
    graphics.strokeEllipse(0, 0, rx * 2 * innerScale, ry * 2 * innerScale);

    // Dashed warning ticks around the outer perimeter.
    graphics.lineStyle(2, 0xff5522, 0.85);
    for (let i = 0; i < WARNING_RING_SEGMENTS; i += 2) {
      const a0 = (i / WARNING_RING_SEGMENTS) * Math.PI * 2 + p * 0.8;
      const a1 = ((i + 0.7) / WARNING_RING_SEGMENTS) * Math.PI * 2 + p * 0.8;
      graphics.beginPath();
      graphics.moveTo(Math.cos(a0) * rx * 1.02, Math.sin(a0) * ry * 1.02);
      graphics.lineTo(Math.cos(a1) * rx * 1.02, Math.sin(a1) * ry * 1.02);
      graphics.strokePath();
    }

    // Spreading dark fissures in the center as the worm nears the surface.
    const crackLength = 0.18 + 0.55 * p;
    graphics.lineStyle(2, 0x3b2416, 0.5 + 0.4 * p);
    for (let c = 0; c < CRACK_COUNT; c++) {
      const angle = (c / CRACK_COUNT) * Math.PI * 2 + 0.35;
      graphics.beginPath();
      graphics.moveTo(0, 0);
      graphics.lineTo(Math.cos(angle) * rx * crackLength, Math.sin(angle) * ry * crackLength);
      graphics.strokePath();
    }
  };

  const cleanup = () => {
    if (cleanedUp) return;
    cleanedUp = true;
    tween?.stop();
    tremorEvent?.remove(false);
    scene.events?.off?.(Phaser.Scenes.Events.SHUTDOWN, cleanup);
    if (graphics.active) graphics.destroy();
  };

  drawWarning();
  scene.events?.once?.(Phaser.Scenes.Events.SHUTDOWN, cleanup);

  if (scene.tweens?.add) {
    tween = scene.tweens.add({
      targets: state,
      progress: 1,
      duration: Math.max(100, durationMs),
      ease: "Linear",
      onUpdate: drawWarning,
      onComplete: cleanup
    });
  }

  if (scene.time?.addEvent) {
    tremorEvent = scene.time.addEvent({
      delay: 280,
      loop: true,
      callback: () => {
        if (cleanedUp || !scene.sys?.isActive?.()) {
          cleanup();
          return;
        }
        shakeCameraIfInView(scene, center, 180, 0.0022);
        if (!scene.add?.sprite) return;
        for (let i = 0; i < 2; i++) {
          const angle = Math.random() * Math.PI * 2;
          const dist = Math.sqrt(Math.random()) * 0.85;
          const px = center.x + Math.cos(angle) * rx * dist;
          const py = center.y + Math.sin(angle) * ry * dist;
          const puff = EffectsAnims.createAndPlayEffectAnimation(scene, EffectsAnims.ANIM_IMPACT_DEBRIS, px, py);
          puff
            ?.setDepth?.(py + 2)
            ?.setTint?.(0xd9b37c)
            ?.setScale?.(0.65 + Math.random() * 0.35)
            ?.setAlpha?.(0.85);
        }
      }
    });
  }

  return cleanup;
}

/**
 * Plays the colossal Dune-style sand worm maw eruption, bite shockwaves, debris bursts, and fading crater.
 * Purely cosmetic and self-cleaning.
 */
export function playSandWormEruption(scene: Phaser.Scene, center: Vector2Simple, radiusTiles: number): void {
  if (!scene.add || scene.sys?.isActive?.() === false) return;

  shakeCameraIfInView(scene, center, 340, 0.006);

  // Expanding sand & dust shockwaves across the full zone.
  playIsometricShockwave(scene, center, radiusTiles, 0xd9a05b, {
    durationMs: 480,
    fillAlpha: 0.24,
    lineAlpha: 0.9,
    lineWidth: 4
  });
  playIsometricShockwave(scene, center, radiusTiles * 0.72, 0xf2d9a6, {
    durationMs: 320,
    fillAlpha: 0.16,
    lineAlpha: 0.8,
    lineWidth: 3
  });

  // Colossal sand worm head & jaws animation scaled to span the 5–6 tile diameter.
  if (scene.add.sprite) {
    const hasWormAnim = scene.anims?.exists?.(EffectsAnims.ANIM_SAND_WORM_ERUPTION) ?? false;
    if (hasWormAnim) {
      const targetDiameterPx = Math.max(ERUPTION_SPRITE_WIDTH, radiusTiles * 2 * TilemapComponent.tileWidth);
      const scale = targetDiameterPx / ERUPTION_SPRITE_WIDTH;
      const wormSprite = scene.add.sprite(
        center.x,
        center.y,
        "effects_1",
        "sand-worm-eruption/sand-worm-eruption1.png"
      );
      wormSprite.setOrigin(0.5, 0.64);
      wormSprite.setScale(scale);
      wormSprite.setDepth(center.y + 6);
      wormSprite.play(EffectsAnims.ANIM_SAND_WORM_ERUPTION);
      wormSprite.once("animationcomplete", () => {
        if (wormSprite.active) wormSprite.destroy();
      });
    }

    // Radial debris ring exploding outward from the crater rim.
    const rx = radiusTiles * TilemapComponent.tileWidth * 0.78;
    const ry = rx * ISO_RATIO;
    const burstCount = 8;
    for (let i = 0; i < burstCount; i++) {
      const angle = (i / burstCount) * Math.PI * 2 + 0.2;
      const bx = center.x + Math.cos(angle) * rx;
      const by = center.y + Math.sin(angle) * ry;
      const debris = EffectsAnims.createAndPlayEffectAnimation(scene, EffectsAnims.ANIM_IMPACT_DEBRIS, bx, by);
      debris
        ?.setDepth?.(by + 4)
        ?.setTint?.(0xd6ae72)
        ?.setScale?.(1.1)
        ?.setAlpha?.(0.92);
    }
  }

  // Fading sunken sand crater decal left behind after the worm submerges.
  if (scene.add.graphics && scene.tweens?.add) {
    const craterRx = radiusTiles * TilemapComponent.tileWidth * 0.82;
    const craterRy = craterRx * ISO_RATIO;
    const crater = scene.add
      .graphics()
      .setPosition(center.x, center.y)
      .setDepth(Math.max(1, center.y - 5));
    crater.fillStyle(0x6b4e2b, 0.55);
    crater.fillEllipse(0, 0, craterRx * 2, craterRy * 2);
    crater.fillStyle(0x2d1d12, 0.7);
    crater.fillEllipse(0, 0, craterRx * 1.4, craterRy * 1.4);
    crater.lineStyle(3, 0xc79e63, 0.65);
    crater.strokeEllipse(0, 0, craterRx * 2, craterRy * 2);

    scene.tweens.add({
      targets: crater,
      alpha: 0,
      delay: 750,
      duration: 1400,
      ease: "Quad.easeOut",
      onComplete: () => {
        if (crater.active) crater.destroy();
      }
    });
  }
}
