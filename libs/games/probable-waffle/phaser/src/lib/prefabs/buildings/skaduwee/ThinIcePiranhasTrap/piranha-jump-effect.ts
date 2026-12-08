import Phaser from "phaser";
import { MAP_RENDER_DEPTH } from "../../../../world/tilemap/tilemap.component";

interface PiranhaJumpSpec {
  readonly frameOpen: string;
  readonly frameClosed: string;
  readonly offsetX: number;
  readonly offsetY: number;
  readonly jumpHeight: number;
  readonly delayMs: number;
  readonly durationMs: number;
}

const PIRANHA_JUMP_SPECS: readonly PiranhaJumpSpec[] = [
  {
    frameOpen: "piranhas/piranha_red1.png",
    frameClosed: "piranhas/piranha_red2.png",
    offsetX: 0,
    offsetY: 0,
    jumpHeight: 42,
    delayMs: 0,
    durationMs: 320
  },
  {
    frameOpen: "piranhas/piranha_blue1.png",
    frameClosed: "piranhas/piranha_blue2.png",
    offsetX: -12,
    offsetY: 4,
    jumpHeight: 34,
    delayMs: 70,
    durationMs: 290
  },
  {
    frameOpen: "piranhas/piranha_green1.png",
    frameClosed: "piranhas/piranha_green2.png",
    offsetX: 12,
    offsetY: -3,
    jumpHeight: 36,
    delayMs: 130,
    durationMs: 300
  }
];

/**
 * Pure presentation effect played when a Thin Ice Piranhas Trap springs:
 * spawns piranhas leaping vertically out of the cracked ice and splashing back down.
 * Also places a fallback ground broken-ice decal when the map lacks the `tiles_2` tileset.
 */
export function playThinIcePiranhaJumpEffect(
  scene: Phaser.Scene,
  worldX: number,
  worldY: number,
  tileReplaced: boolean
): void {
  if (!scene.sys?.isActive?.()) return;

  if (!tileReplaced && scene.textures?.exists("factions")) {
    const fallbackDecal = scene.add.image(
      worldX,
      worldY,
      "factions",
      "buildings/skaduwee/thin_ice_piranhas_trap/ice_broken.png"
    );
    fallbackDecal.setOrigin(0.5, 0.5);
    fallbackDecal.setDepth(MAP_RENDER_DEPTH.terrain + 0.5);
  }

  if (!scene.textures?.exists("animals") || !scene.tweens) return;

  const activeSprites: Phaser.GameObjects.Image[] = [];
  const activeTweens: Phaser.Tweens.Tween[] = [];
  const activeTimers: Phaser.Time.TimerEvent[] = [];

  const cleanupAll = () => {
    activeTimers.forEach((timer) => timer.remove(false));
    activeTimers.length = 0;
    activeTweens.forEach((tween) => tween.stop());
    activeTweens.length = 0;
    activeSprites.forEach((sprite) => {
      if (sprite.scene) sprite.destroy();
    });
    activeSprites.length = 0;
  };

  scene.events?.once(Phaser.Scenes.Events.SHUTDOWN, cleanupAll);

  let remaining = PIRANHA_JUMP_SPECS.length;
  const onOneComplete = (sprite: Phaser.GameObjects.Image) => {
    if (sprite.scene) sprite.destroy();
    remaining -= 1;
    if (remaining <= 0) {
      scene.events?.off(Phaser.Scenes.Events.SHUTDOWN, cleanupAll);
      activeSprites.length = 0;
      activeTweens.length = 0;
      activeTimers.length = 0;
    }
  };

  for (const spec of PIRANHA_JUMP_SPECS) {
    const startX = worldX + spec.offsetX;
    const startY = worldY + spec.offsetY;
    const sprite = scene.add.image(startX, startY, "animals", spec.frameOpen);
    sprite.setOrigin(0.5, 0.5);
    sprite.setDepth(worldY + 64);
    sprite.setAlpha(0);
    activeSprites.push(sprite);

    const tween = scene.tweens.add({
      targets: sprite,
      y: startY - spec.jumpHeight,
      alpha: { from: 0.95, to: 1 },
      duration: spec.durationMs,
      delay: spec.delayMs,
      ease: "Quad.easeOut",
      yoyo: true,
      onYoyo: () => {
        if (sprite.scene) {
          sprite.setFrame(spec.frameClosed);
          sprite.setFlipY(true);
        }
      },
      onComplete: () => onOneComplete(sprite)
    });
    activeTweens.push(tween);

    if (scene.time?.delayedCall) {
      const chompTimer = scene.time.delayedCall(spec.delayMs + Math.floor(spec.durationMs * 0.5), () => {
        if (sprite.scene) sprite.setFrame(spec.frameClosed);
      });
      activeTimers.push(chompTimer);
    }
  }
}
