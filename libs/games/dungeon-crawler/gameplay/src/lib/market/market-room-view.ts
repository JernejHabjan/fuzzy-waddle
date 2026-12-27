import Phaser from "phaser";
import { AnimationsFaune, AnimationsLizard, AssetsDungeon } from "../assets";
import {
  marketActorOriginY,
  marketAnimation,
  marketArt,
  marketEffectAnimation,
  marketLizardIdle,
  marketLizardRun,
  marketPropTexture,
  marketTexture,
  type MarketActorKey,
  type MarketArtAction,
  type MarketArtDirection,
  type MarketArtKey
} from "./market-art";
import type { MarketCombat, MarketEnemy, MarketPoint } from "./market-combat";
import { marketVaultAvailable } from "./market-errand";
import { statueDirections } from "./market-library";
import { flag } from "./market-room-design";
import type { MarketSave } from "./market-save";
import { paintMarketFlagstones, paintMarketMeadow } from "./market-terrain";
import { drawMarketThreshold } from "./market-threshold";
import { paintMarketVault } from "./market-vault-layout";
import { atLeast } from "./market-village";
import { marketSpotVisible } from "./market-world";
import { marketTileSize, point, type MarketRoom, type MarketSpecialRun } from "./market-world-types";

type RoomProp = Phaser.GameObjects.Image | Phaser.GameObjects.Sprite;
const terrainKey = "market-room-floor";
const enemyActors: Partial<Record<MarketEnemy["kind"], MarketActorKey>> = {
  slime: "slime",
  bat: "bat",
  archer: "archer",
  sentinel: "ogre",
  spore: "slime",
  till: "mimic",
  bram: "ogre"
};

export function marketDirection(vector: MarketPoint): MarketArtDirection {
  if (Math.abs(vector.x) > Math.abs(vector.y)) return vector.x < 0 ? "left" : "right";
  return vector.y < 0 ? "up" : "down";
}

function isActor(key: MarketArtKey): key is MarketActorKey {
  return Object.prototype.hasOwnProperty.call(marketActorOriginY, key);
}

/** Render layers follow foot positions so a player can move behind counters and tree crowns. */
export class MarketRoomView {
  readonly player: Phaser.GameObjects.Sprite;
  private readonly enemySprites = new Map<string, Phaser.GameObjects.Sprite>();
  private readonly roomObjects: Phaser.GameObjects.GameObject[] = [];
  private readonly spots = new Map<string, RoomProp>();
  private terrain?: Phaser.GameObjects.Image;
  private selected?: Phaser.GameObjects.Text;
  private effects?: Phaser.GameObjects.Graphics;
  private readonly fire: Phaser.GameObjects.Sprite[] = [];
  private readonly barrelSprites: Phaser.GameObjects.Image[] = [];
  private puffStart = -Infinity;
  private danceStart = -Infinity;

  constructor(private readonly scene: Phaser.Scene) {
    this.player = this.actor("player", { x: 0, y: 0 });
  }

  load(room: MarketRoom, save: MarketSave, specialRun: MarketSpecialRun = null): void {
    this.clearFire();
    this.clearBarrels();
    this.terrain?.destroy();
    this.terrain = undefined;
    if (this.scene.textures.exists(terrainKey)) this.scene.textures.remove(terrainKey);
    this.drawTerrain(room);
    this.refresh(room, save, specialRun);
    for (const spr of this.enemySprites.values()) spr.destroy();
    this.enemySprites.clear();
    this.puffStart = -Infinity;
    this.danceStart = -Infinity;
  }

  refresh(room: MarketRoom, save: MarketSave, specialRun: MarketSpecialRun = null): void {
    for (const prop of this.roomObjects.splice(0)) prop.destroy();
    this.spots.clear();
    this.selected = undefined;
    for (const prop of room.props) {
      if (prop.visible?.(save) !== false)
        this.roomObjects.push(this.drawProp(prop.art, prop.at, prop.scale ?? 1, save));
    }
    for (const spot of room.spots) {
      if (!marketSpotVisible(room, spot, save)) continue;
      if (
        spot.door &&
        (spot.art === "door" || spot.art === "stair" || spot.art === "entrance" || spot.art === "entrance2")
      ) {
        this.roomObjects.push(...drawMarketThreshold(this.scene, room, spot, save));
      } else if (spot.art) {
        const sprite =
          spot.art === "torch" && room.id === "lamp-vault"
            ? this.scene.add
                .image(spot.at.x, spot.at.y, marketTexture, marketArt.torch)
                .setOrigin(0.5, 1)
                .setDepth(spot.at.y + 1)
                .setTint(0x887791)
            : this.drawProp(spot.art, spot.at, spot.art === "ogre" ? 1.65 : 1, save);
        this.roomObjects.push(sprite);
        this.spots.set(spot.id, sprite);
      }
      if (spot.sign) {
        const caveEntrance = spot.art === "entrance" || spot.art === "entrance2";
        const offset = caveEntrance ? 41 : spot.door && !spot.art ? 69 : 31;
        const signText = specialRun === "faune" && spot.id === "vault-square" ? "Well landing" : spot.sign;
        const label = this.text(spot.at, signText, offset);
        const half = label.width / 2 + 3;
        label.x = Phaser.Math.Clamp(label.x, half, room.width * marketTileSize - half);
        label.y = Math.max(label.y, label.height + 2);
        this.roomObjects.push(label);
      }
      if (
        (spot.id === "wick-vault" && marketVaultAvailable(save)) ||
        (spot.id === "landing-scout" && flag(save, "vault-reward") && !flag(save, "faune-duel-won"))
      ) {
        const badge = this.text({ x: spot.at.x - 16, y: spot.at.y }, "!", 30);
        this.roomObjects.push(badge.setFontSize(13).setColor("#ffcc68").setDepth(4100));
      }
    }
    this.effects = this.scene.add.graphics().setDepth(4000);
    this.roomObjects.push(this.effects);
    if (room.id === "village") this.decorateVillage(save);
    if (room.kind === "stone" && room.id !== "lamp-vault") this.decorateStone(room, save);
    if (room.id === "registry") this.drawStatues(save);
  }

  reactToStory(room: MarketRoom, prior: MarketSave["chapter"], save: MarketSave, now: number): void {
    if (room.id === "village" && prior === "deliver" && save.chapter === "inspect") this.puffStart = now;
    if (flag(save, "festival-stall") && (room.id === "village" || room.id === "guest-tables")) this.danceStart = now;
  }

  updateEffects(now: number, room: MarketRoom, save: MarketSave): void {
    const effects = this.effects;
    if (!effects) return;
    effects.clear();
    if (!save.settings.reducedMotion && now - this.puffStart < 950) {
      const progress = Math.max(0, (now - this.puffStart) / 950);
      const positions = [point(32, 35.1), point(52, 35.1), point(44, 43.1)];
      for (const { x, y } of positions) {
        for (let i = 0; i < 9; i++) {
          const angle = (i * Math.PI * 2) / 9;
          effects.fillStyle(i % 2 ? 0xf6dca5 : 0xfcf1ce, 0.8 * (1 - progress));
          effects.fillCircle(
            x + Math.cos(angle) * 28 * progress,
            y + Math.sin(angle) * 20 * progress,
            2 + 5 * progress
          );
        }
      }
    }
    const sinceDance = now - this.danceStart;
    if (sinceDance < 1700) {
      const center = room.id === "village" ? point(41, 8.5) : point(11, 6);
      const wiggle = save.settings.reducedMotion ? 0 : Math.round(Math.sin(sinceDance / 80) * 4);
      if (sinceDance < 1100 && !this.spots.has("walking-shop")) {
        const shop = this.drawProp("stallBakery", center, 1, save);
        this.spots.set("walking-shop", shop);
        this.roomObjects.push(shop);
      }
      const shop = this.spots.get("walking-shop");
      if (shop) {
        shop.x = center.x + wiggle;
        if (sinceDance >= 1100) shop.setVisible(false);
      }
    }
  }

  moveActor(
    sprite: Phaser.GameObjects.Sprite,
    kind: MarketActorKey,
    at: MarketPoint,
    action: MarketArtAction,
    direction: MarketArtDirection,
    reduced: boolean
  ): void {
    sprite.setPosition(Math.round(at.x), Math.round(at.y)).setDepth(Math.round(at.y) + 2);
    const key = marketAnimation(kind, action, direction);
    if (!this.scene.anims.exists(key)) return;
    if (!reduced) sprite.play(key, true);
    else {
      const first = this.scene.anims.get(key)?.frames[0];
      sprite.stop();
      if (first) sprite.setFrame(first.textureFrame);
    }
  }

  syncEnemies(combat: MarketCombat, reduced: boolean, playTime = 0): void {
    const activeIds = new Set(combat.enemies.map(({ id }) => id));
    for (const [id, sprite] of this.enemySprites.entries()) {
      if (activeIds.has(id)) continue;
      sprite.destroy();
      this.enemySprites.delete(id);
    }
    for (const enemy of combat.enemies) {
      const alive = enemy.hp > 0 && !(combat.cleared && enemy.kind === "bram");
      const keepFaintedFaune = enemy.kind === "faune" && enemy.hp <= 0;
      let sprite = this.enemySprites.get(enemy.id);
      if (!sprite && (alive || keepFaintedFaune)) {
        if (enemy.kind === "lizard") {
          sprite = this.scene.add
            .sprite(enemy.x, enemy.y, AssetsDungeon.lizard, AnimationsLizard.default)
            .setOrigin(0.5, 0.95)
            .setScale(1.25);
        } else if (enemy.kind === "faune") {
          sprite = this.scene.add
            .sprite(enemy.x, enemy.y, AssetsDungeon.faune, AnimationsFaune.default)
            .setOrigin(0.5, 0.875);
        } else {
          const key = enemyActors[enemy.kind] ?? "slime";
          sprite = this.actor(key, enemy).setScale(enemy.kind === "bram" ? 1.65 : enemy.kind === "archer" ? 1.1 : 1);
          if (enemy.kind === "sentinel") sprite.setTint(0x9fe0fa);
          if (enemy.kind === "spore") sprite.setTint(0xd9ed8a);
        }
        this.enemySprites.set(enemy.id, sprite);
      }
      if (!sprite) continue;
      if (keepFaintedFaune) {
        sprite
          .setVisible(true)
          .setPosition(Math.round(enemy.x), Math.round(enemy.y))
          .setDepth(Math.round(enemy.y) + 2);
        if (!reduced) {
          if (sprite.anims.currentAnim?.key !== AnimationsFaune.faint) sprite.play(AnimationsFaune.faint, true);
        } else {
          sprite.stop().setFrame("faint-4.png");
        }
        continue;
      }
      sprite.setVisible(alive);
      if (alive) {
        if (enemy.kind === "lizard") {
          const hopping = enemy.phase === "attack" || !!enemy.moved;
          const hop = !reduced && hopping ? Math.round(Math.abs(Math.sin(playTime / 85)) * 4) : 0;
          sprite.setPosition(Math.round(enemy.x), Math.round(enemy.y) - hop).setDepth(Math.round(enemy.y) + 2);
          if (enemy.facing.x) sprite.setFlipX(enemy.facing.x < 0);
          if (!reduced) sprite.play(hopping ? marketLizardRun : marketLizardIdle, true);
          else sprite.stop().setFrame(AnimationsLizard.default);
          continue;
        }
        if (enemy.kind === "faune") {
          const dir = marketDirection(enemy.facing);
          const running = !!enemy.moved && (enemy.phase === "idle" || enemy.phase === "recover");
          const anim =
            dir === "up"
              ? running
                ? AnimationsFaune.runUp
                : AnimationsFaune.idleUp
              : dir === "down"
                ? running
                  ? AnimationsFaune.runDown
                  : AnimationsFaune.idleDown
                : running
                  ? AnimationsFaune.runSide
                  : AnimationsFaune.idleSide;
          sprite
            .setPosition(Math.round(enemy.x), Math.round(enemy.y))
            .setDepth(Math.round(enemy.y) + 2)
            .setFlipX(dir === "left");
          if (!reduced) sprite.play(anim, true);
          else {
            const first = this.scene.anims.get(anim)?.frames[0];
            sprite.stop();
            if (first) sprite.setFrame(first.textureFrame);
          }
          continue;
        }
        const key = enemyActors[enemy.kind] ?? "slime";
        const action =
          enemy.phase === "attack" || enemy.phase === "warning"
            ? "attack"
            : enemy.phase === "idle" && enemy.kind !== "spore"
              ? "walk"
              : "idle";
        this.moveActor(sprite, key, enemy, action, marketDirection(enemy.facing), reduced);
      }
    }
  }

  syncBarrels(combat: MarketCombat): void {
    if (!combat.barrels.length) {
      this.clearBarrels();
      return;
    }
    for (const [index, barrel] of combat.barrels.entries()) {
      const sprite =
        this.barrelSprites[index] ??
        this.scene.add
          .image(barrel.x, barrel.y + 6, marketTexture, marketArt.barrel)
          .setOrigin(0.5, 1)
          .setDepth(barrel.y + 2);
      this.barrelSprites[index] = sprite;
      sprite.setVisible(!barrel.broken);
    }
  }

  syncFire(combat: MarketCombat, settings: MarketSave["settings"]): void {
    const active = combat.warnings.find(
      ({ style, active: burning }) => burning && (style === "wick-wall" || style === "wick-circle")
    );
    if (!active || settings.noFlashes) {
      this.clearFire();
      return;
    }
    const { area } = active;
    if (area.shape === "circle") {
      const { center, radius } = area;
      this.flame(0, "fireCircle", center.x, center.y, 2 * radius, 2 * radius, settings.reducedMotion);
    } else if (area.shape === "wall") {
      const firstEnd = area.gapX - area.gapRadius;
      const secondStart = area.gapX + area.gapRadius;
      if (firstEnd > area.left)
        this.flame(0, "fireWall", (area.left + firstEnd) / 2, area.y, firstEnd - area.left, 22, settings.reducedMotion);
      if (area.right > secondStart)
        this.flame(
          1,
          "fireWall",
          (area.right + secondStart) / 2,
          area.y,
          area.right - secondStart,
          22,
          settings.reducedMotion
        );
    }
  }

  mark(id: string | undefined, at: MarketPoint | undefined, label = "Interact"): void {
    if (!id || !at) {
      this.selected?.setVisible(false);
      return;
    }
    if (!this.selected) {
      this.selected = this.text(at, label, 43)
        .setDepth(4100)
        .setFontSize(8)
        .setColor("#fff0c8")
        .setBackgroundColor("#271d29e8")
        .setPadding(4, 2, 4, 2);
      this.roomObjects.push(this.selected);
    } else if (this.selected.text !== label) {
      this.selected.setText(label);
    }
    this.selected.setVisible(true).setPosition(at.x, at.y - 43);
  }

  chase(at: MarketPoint, reduced: boolean): void {
    const sprite = this.spots.get("flour-slime");
    if (sprite instanceof Phaser.GameObjects.Sprite) this.moveActor(sprite, "slime", at, "walk", "left", reduced);
  }

  destroy(): void {
    this.clearFire();
    this.clearBarrels();
    this.player.destroy();
    this.terrain?.destroy();
    for (const obj of this.roomObjects) obj.destroy();
    for (const sprite of this.enemySprites.values()) sprite.destroy();
    if (this.scene.textures.exists(terrainKey)) this.scene.textures.remove(terrainKey);
  }

  private actor(kind: MarketActorKey, at: MarketPoint): Phaser.GameObjects.Sprite {
    return this.scene.add
      .sprite(at.x, at.y, marketTexture, marketArt[kind])
      .setOrigin(0.5, marketActorOriginY[kind])
      .setDepth(at.y + 2);
  }

  private flame(
    index: number,
    kind: "fireWall" | "fireCircle",
    x: number,
    y: number,
    width: number,
    height: number,
    reduced: boolean
  ): void {
    const sprite =
      this.fire[index] ?? this.scene.add.sprite(x, y, marketTexture, marketArt[kind]).setAlpha(0.75).setDepth(6);
    this.fire[index] = sprite;
    sprite.setPosition(x, y).setDisplaySize(width, height);
    if (!reduced && this.scene.anims.exists(marketEffectAnimation[kind]))
      sprite.play(marketEffectAnimation[kind], true);
  }

  private clearFire(): void {
    for (const flame of this.fire.splice(0)) flame?.destroy();
  }

  private clearBarrels(): void {
    for (const barrel of this.barrelSprites.splice(0)) barrel.destroy();
  }

  private drawProp(art: MarketArtKey, at: MarketPoint, scale: number, save: MarketSave): RoomProp {
    if (isActor(art)) {
      const sprite = this.actor(art, at).setScale(scale);
      this.moveActor(sprite, art, at, "idle", "down", save.settings.reducedMotion);
      return sprite;
    }
    if (art === "torch" && !save.settings.reducedMotion) {
      return this.scene.add
        .sprite(at.x, at.y, marketTexture, marketArt.torch)
        .setOrigin(0.5, 1)
        .setDepth(at.y + 1)
        .play(marketEffectAnimation.torch, true);
    }
    return this.scene.add
      .image(at.x, at.y, marketPropTexture(art), marketArt[art])
      .setOrigin(0.5, art === "scout" ? 0.875 : 1)
      .setDepth(at.y + 1)
      .setScale(scale);
  }

  private text(at: MarketPoint, label: string, offset: number): Phaser.GameObjects.Text {
    // Render text at a higher backing resolution with linear filtering so zoomed-in world labels stay crisp.
    const dpr = typeof window === "undefined" ? 1 : window.devicePixelRatio || 1;
    const resolution = Math.min(4, Math.max(3, Math.ceil(dpr * 2)));
    const text = this.scene.add
      .text(at.x, at.y - offset, label, {
        fontFamily: '"Trebuchet MS", system-ui, sans-serif',
        fontSize: "9px",
        resolution,
        color: "#ffe6b0",
        stroke: "#2e2332",
        strokeThickness: 2,
        padding: { x: 2, y: 2 },
        align: "center"
      })
      .setOrigin(0.5, 1)
      .setDepth(2400);
    text.texture.setFilter(Phaser.Textures.FilterMode.LINEAR);
    return text;
  }

  private drawTerrain(room: MarketRoom): void {
    const texture = this.scene.textures.createCanvas(
      terrainKey,
      room.width * marketTileSize,
      room.height * marketTileSize
    );
    if (!texture) return;
    if (room.id === "lamp-vault") {
      paintMarketVault(texture);
    } else if (room.kind === "outside" || room.kind === "garden") {
      paintMarketMeadow(texture.getContext(), room);
    } else {
      if (room.kind === "stone") paintMarketFlagstones(texture.getContext(), room);
      for (let y = 0; y < room.height; y++) {
        for (let x = 0; x < room.width; x++) {
          const border = x === 0 || y === 0 || x + 1 === room.width || y + 1 === room.height;
          if (!border && room.kind === "stone") continue;
          const frame = border ? marketArt.wall : marketArt.indoors;
          texture.drawFrame(marketTexture, frame, x * marketTileSize, y * marketTileSize, false);
        }
      }
    }
    texture.refresh();
    this.terrain = this.scene.add.image(0, 0, terrainKey).setOrigin(0, 0).setDepth(-10);
  }

  private decorateVillage(save: MarketSave): void {
    const foot = (art: MarketArtKey, x: number, y: number, scale = 1) => {
      this.roomObjects.push(this.drawProp(art, point(x, y), scale, save));
    };
    const pots = [point(32, 36), point(52, 36), point(44, 44)];
    for (const [i, p] of pots.entries()) {
      if (!atLeast(save, "inspect") || atLeast(save, i === 0 ? "library" : i === 1 ? "dispatch" : "festival")) continue;
      const g = this.scene.add.graphics().setDepth(1);
      g.fillStyle(0xffe6a1, 0.14).fillRoundedRect(p.x - 16, p.y - 18, 32, 18, 4);
      g.lineStyle(1, 0xffe6a1, 0.7).strokeRoundedRect(p.x - 16, p.y - 18, 32, 18, 4);
      this.roomObjects.push(g);
      for (const dx of [-13, 0, 13]) foot("flower", (p.x + dx) / 16, p.y / 16 + 0.3, 0.62);
    }
    if (!flag(save, "gate-open")) for (let x = 19; x <= 61; x += 2) foot("bush", x, 19.8);
    for (const [x, y] of [
      [35, 7],
      [47, 7],
      [48, 10.1],
      [41, 11],
      [34, 11]
    ] as const)
      foot("stump", x, y, 0.8);
    foot("visitor2", 34.6, 43.7);
    foot("visitor3", 48.5, 41.3);
    if (save.chapter === "breakfast" || save.chapter === "deliver") {
      foot("visitor", 29, 38.5);
      foot("visitor", 51, 37.5);
      foot("visitor2", 44, 45.1);
      foot("visitor3", 46, 37.8);
    }
    if (save.choices.venue === "common") {
      foot("mimic", 40.1, 10.6);
      foot("skeleton", 37, 8.4);
      foot("goblin", 44.8, 8.7);
      foot("slime", 45.7, 10.4);
      foot("bat", 36.1, 9.4);
      if (flag(save, "festival-decor")) foot("banner", 45, 11.6);
    }
  }

  private decorateStone(room: MarketRoom, save: MarketSave): void {
    for (const [x, y] of [
      [2.3, 4.5],
      [room.width - 2.3, 4.5],
      [2.4, room.height - 2.5]
    ] as const) {
      this.roomObjects.push(this.drawProp("torch", point(x, y), 0.7, save));
    }
  }

  private drawStatues(save: MarketSave): void {
    const marks = this.scene.add.graphics().setDepth(2);
    const arrows = ["↑", "→", "↓", "←"] as const;
    const directions = [
      [0, -1],
      [1, 0],
      [0, 1],
      [-1, 0]
    ] as const;
    const positions = [point(9, 7.5), point(6, 10), point(18, 9.6)] as const;
    for (const index of [0, 1, 2] as const) {
      const at = positions[index];
      const goalDirection = statueDirections[index];
      const current = save.statues[index];
      const correct = current === goalDirection;
      const color = correct ? 0x97e2ac : 0xf3cb8b;
      const [dx, dy] = directions[goalDirection];
      marks.lineStyle(1.5, color, 0.9).strokeCircle(at.x, at.y, 13);
      const tip = { x: at.x + dx * 23, y: at.y + dy * 23 };
      const tail = { x: at.x + dx * 12, y: at.y + dy * 12 };
      marks
        .fillStyle(color, 1)
        .fillTriangle(tip.x, tip.y, tail.x - dy * 4, tail.y + dx * 4, tail.x + dy * 4, tail.y - dx * 4);
      const facing = this.text(at, arrows[current] ?? "↑", 23)
        .setColor(correct ? "#bcf5c7" : "#ffe7b0")
        .setBackgroundColor("#28232e")
        .setPadding(3, 0, 3, 0)
        .setFontSize(13);
      this.roomObjects.push(facing);
    }
    this.roomObjects.push(marks);
  }
}
