import type Phaser from "phaser";
import { AssetsDungeon } from "../assets";
import type { MarketCombat } from "./market-combat";
import { clamp, interpolate, magnitude, offset, unit } from "./market-combat-geometry";
import type {
  MarketCombatCue,
  MarketCombatEvent,
  MarketCombatWarning,
  MarketPoint,
  MarketWarningStyle
} from "./market-combat-types";

interface MarketCombatViewSettings {
  delta?: number;
  reducedMotion?: boolean;
  noFlashes?: boolean;
}

const warningColors: Record<MarketWarningStyle, number> = {
  slime: 0xffd26f,
  bat: 0xe7bdff,
  archer: 0xff9c69,
  sentinel: 0x9fe0fa,
  lizard: 0x9ef09a,
  faune: 0x7ce8ff,
  spore: 0xd9ed8a,
  till: 0xfbbc79,
  bram: 0xffcf70,
  "wick-wall": 0xfb9364,
  "wick-circle": 0xfb9364
};

const effectDuration: Partial<Record<MarketCombatCue, number>> = {
  "swing-hit": 260,
  "swing-miss": 220,
  dodge: 200,
  "dodge-pass": 330,
  hit: 420,
  tea: 450,
  pulse: 330,
  parcel: 550,
  stagger: 640,
  barrel: 360
};

export class MarketCombatView {
  private readonly scene: Phaser.Scene;
  private readonly ground: Phaser.GameObjects.Graphics;
  private readonly overlay: Phaser.GameObjects.Graphics;
  private readonly knives: Phaser.GameObjects.Image[] = [];
  private readonly healthTrails = new Map<string, number>();
  private effects: { event: MarketCombatEvent; elapsed: number; duration: number }[] = [];

  constructor(scene: Phaser.Scene, groundDepth = 4, overlayDepth = 60) {
    this.scene = scene;
    this.ground = scene.add.graphics().setDepth(groundDepth);
    this.overlay = scene.add.graphics().setDepth(overlayDepth);
  }

  reset(): void {
    this.effects = [];
    this.healthTrails.clear();
    this.ground.clear();
    this.overlay.clear();
    for (const knife of this.knives) knife.setVisible(false);
  }

  render(
    combat: MarketCombat,
    player: MarketPoint,
    events: readonly MarketCombatEvent[],
    settings: MarketCombatViewSettings = {}
  ): void {
    this.ground.clear();
    this.overlay.clear();

    let knifeIndex = 0;
    for (const warning of combat.warnings) {
      this.drawWarning(warning, !!settings.reducedMotion);
      if (warning.style === "faune" && warning.active && warning.area.shape === "lane") {
        const tip = interpolate(warning.area.from, warning.area.to, warning.progress);
        const angle = Math.atan2(warning.area.to.y - warning.area.from.y, warning.area.to.x - warning.area.from.x);
        const knife =
          this.knives[knifeIndex] ??
          this.scene.add
            .image(tip.x, tip.y, AssetsDungeon.knife)
            .setOrigin(0.5, 0.5)
            .setScale(1.15)
            .setDepth(this.overlay.depth - 1);
        this.knives[knifeIndex++] = knife;
        knife
          .setVisible(true)
          .setPosition(tip.x, tip.y - 6)
          .setRotation(angle);
      }
    }
    for (let i = knifeIndex; i < this.knives.length; i++) this.knives[i]?.setVisible(false);
    for (const bay of combat.bays) {
      const color = bay.lit ? 0xabf0a2 : 0xe7c58c;
      this.ground.fillStyle(color, bay.lit ? 0.3 : 0.12).fillRoundedRect(bay.x - 15, bay.y - 14, 30, 28, 4);
      this.ground.lineStyle(2, color, 0.95).strokeRoundedRect(bay.x - 15, bay.y - 14, 30, 28, 4);
      if (bay.lit) this.ground.fillStyle(color, 1).fillRect(bay.x - 4, bay.y - 4, 8, 8);
    }

    for (const barrel of combat.barrels) {
      const color = barrel.broken ? 0xb88868 : 0xffc777;
      this.ground.lineStyle(2, color, 1).strokeCircle(barrel.x, barrel.y, 13);
      this.ground.lineBetween(barrel.x - 7, barrel.y + 6, barrel.x + 7, barrel.y - 6);
      if (barrel.broken) this.ground.lineBetween(barrel.x - 7, barrel.y - 6, barrel.x + 7, barrel.y + 6);
    }

    const delta = Math.min(100, Math.max(0, settings.delta ?? 16));
    for (const enemy of combat.enemies) {
      if (enemy.hp <= 0) continue;
      if (combat.targetId === enemy.id)
        this.ground.lineStyle(2, 0xb7f3ed, 0.94).strokeEllipse(enemy.x, enemy.y, 22, 10);
      if (combat.cleared) continue;
      if (enemy.kind === "bram")
        this.drawBar(enemy.x, enemy.y - 35, 38, combat.staggerProgress, combat.staggerProgress, 0xffd47c);
      else if (enemy.kind !== "till") {
        const hp = enemy.hp / enemy.maxHp;
        const trail = Math.max(hp, (this.healthTrails.get(enemy.id) ?? 1) - delta / 650);
        this.healthTrails.set(enemy.id, trail);
        const boss = enemy.kind === "faune";
        this.drawBar(enemy.x, enemy.y - (boss ? 28 : 23), boss ? 34 : 24, hp, trail, boss ? 0x7ce8ff : 0xfd8278);
      }
    }

    if (combat.graceRemaining) {
      const alpha =
        settings.noFlashes || settings.reducedMotion
          ? 0.9
          : 0.5 + 0.42 * Math.abs(Math.cos(combat.graceRemaining / 85));
      this.overlay.lineStyle(2, 0xffb594, alpha).strokeEllipse(player.x, player.y - 9, 23, 31);
    }

    this.effects = this.effects.filter((effect) => {
      effect.elapsed += delta;
      return effect.elapsed < effect.duration;
    });
    for (const event of events) {
      const duration = effectDuration[event.type];
      if (duration) this.effects.push({ event, elapsed: 0, duration });
    }
    for (const effect of this.effects) {
      const progress = effect.elapsed / effect.duration;
      this.drawEffect(effect.event, settings.reducedMotion ? 0 : progress, settings.noFlashes ? 0.85 : 1 - progress);
    }
  }

  destroy(): void {
    this.reset();
    for (const knife of this.knives.splice(0)) knife.destroy();
    this.ground.destroy();
    this.overlay.destroy();
  }

  private drawBar(x: number, y: number, width: number, value: number, trail: number, color: number): void {
    const start = x - width / 2;
    this.overlay
      .fillStyle(0x191320, 0.9)
      .fillRect(start - 1, y - 1, width + 2, 5)
      .fillStyle(0xf8cb9f, 0.8)
      .fillRect(start, y, width * trail, 3)
      .fillStyle(color, 1)
      .fillRect(start, y, width * value, 3);
    if (width > 30) {
      this.overlay.lineStyle(1, 0x191320, 0.85);
      for (let tick = 1; tick < 4; tick++)
        this.overlay.lineBetween(start + (width * tick) / 4, y, start + (width * tick) / 4, y + 3);
    }
  }

  private drawWarning(warning: MarketCombatWarning, reducedMotion: boolean): void {
    const { area, active, style } = warning;
    const color = warningColors[style];
    const progress = warning.progress;
    this.ground.fillStyle(color, active ? 0.34 : 0.11).lineStyle(2, color, 0.94);

    switch (area.shape) {
      case "circle": {
        const { center, radius } = area;
        this.ground.fillCircle(center.x, center.y, radius);
        if (style === "slime" && !active) {
          this.ground.fillStyle(color, 0.97);
          for (let dot = 0; dot < 18; dot++) {
            const angle = (dot / 18) * 2 * Math.PI;
            this.ground.fillCircle(center.x + Math.cos(angle) * radius, center.y + Math.sin(angle) * radius, 1.65);
          }
        } else {
          this.ground.strokeCircle(center.x, center.y, radius);
          if (style === "spore") {
            this.ground.lineBetween(center.x - 6, center.y, center.x + 6, center.y);
            this.ground.lineBetween(center.x, center.y - 6, center.x, center.y + 6);
          }
        }
        if (!reducedMotion && !active) {
          this.ground.lineStyle(1, color, 0.83).strokeCircle(center.x, center.y, radius * (1 - 0.68 * progress));
        }
        break;
      }
      case "wall": {
        const start = area.gapX - area.gapRadius;
        const end = area.gapX + area.gapRadius;
        const top = area.y - area.radius;
        const height = area.radius * 2;
        if (start > area.left)
          this.ground
            .fillRect(area.left, top, start - area.left, height)
            .strokeRect(area.left, top, start - area.left, height);
        if (end < area.right)
          this.ground.fillRect(end, top, area.right - end, height).strokeRect(end, top, area.right - end, height);
        const passage = clamp(area.gapX, area.left + 8, area.right - 8);
        this.ground.lineStyle(2, 0xadf4cc, 0.95);
        this.ground.lineBetween(passage, top, passage, top + height);
        this.ground.lineBetween(passage - 4, top + 5, passage, top);
        this.ground.lineBetween(passage + 4, top + 5, passage, top);
        this.ground.lineBetween(passage - 4, top + height - 5, passage, top + height);
        this.ground.lineBetween(passage + 4, top + height - 5, passage, top + height);
        break;
      }
      case "lane": {
        const length = magnitude(offset(area.from, area.to));
        const forward = unit(offset(area.from, area.to));
        const cross = { x: -forward.y * area.radius, y: forward.x * area.radius };
        this.ground.beginPath();
        this.ground.moveTo(area.from.x + cross.x, area.from.y + cross.y);
        this.ground.lineTo(area.to.x + cross.x, area.to.y + cross.y);
        this.ground.lineTo(area.to.x - cross.x, area.to.y - cross.y);
        this.ground.lineTo(area.from.x - cross.x, area.from.y - cross.y);
        this.ground.closePath();
        this.ground.fillPath();
        this.ground.fillCircle(area.from.x, area.from.y, area.radius);
        this.ground.fillCircle(area.to.x, area.to.y, area.radius);
        if (style !== "bat") this.ground.strokePath();
        for (let distance = 4; distance < length - 2; distance += style === "bram" ? 14 : 12) {
          const start = interpolate(area.from, area.to, distance / length);
          if (style === "bram" || style === "till" || style === "sentinel" || style === "lizard") {
            this.ground.lineBetween(
              start.x + cross.x,
              start.y + cross.y,
              start.x - cross.x + forward.x * 5,
              start.y - cross.y + forward.y * 5
            );
          } else {
            this.ground.lineBetween(start.x, start.y, start.x + forward.x * 6, start.y + forward.y * 6);
          }
        }
        if (style === "archer" && active) {
          const tip = interpolate(area.from, area.to, progress);
          this.ground.fillStyle(0xffecc0, 1).fillCircle(tip.x, tip.y, 4);
        }
        if (style === "bram" && !active && (reducedMotion || progress < 0.16 || (progress > 0.44 && progress < 0.6))) {
          this.ground.lineStyle(3, color, 1).strokeEllipse(area.from.x, area.from.y, 32, 13);
        }
        break;
      }
    }
  }

  private drawEffect(event: MarketCombatEvent, progress: number, alpha: number): void {
    const { x, y, direction, type } = event;
    switch (type) {
      case "hit": {
        const toward = direction && magnitude(direction) ? direction : { x: 0, y: 1 };
        const cross = { x: -toward.y * 5, y: toward.x * 5 };
        this.overlay
          .fillStyle(0xffa27a, alpha)
          .fillTriangle(
            x + toward.x * 29,
            y + toward.y * 29,
            x + toward.x * 18 + cross.x,
            y + toward.y * 18 + cross.y,
            x + toward.x * 18 - cross.x,
            y + toward.y * 18 - cross.y
          );
        break;
      }
      case "swing-hit":
        this.overlay.lineStyle(2, 0xfff0cc, alpha).strokeEllipse(x, y - 9, 24, 28);
        this.drawSpark(x, y - 13, 7 + progress * 6, 0xffd892, alpha);
        break;
      case "swing-miss": {
        if (!direction) break;
        const cross = { x: -direction.y, y: direction.x };
        this.overlay.lineStyle(2, 0xffefd0, alpha);
        this.overlay.beginPath();
        this.overlay.moveTo(x + direction.x * 20 - cross.x * 12, y - 8 + direction.y * 20 - cross.y * 12);
        this.overlay.lineTo(x + direction.x * 25, y - 8 + direction.y * 25);
        this.overlay.lineTo(x + direction.x * 20 + cross.x * 12, y - 8 + direction.y * 20 + cross.y * 12);
        this.overlay.strokePath();
        break;
      }
      case "dodge":
        this.overlay.lineStyle(2, 0xa2e9fd, alpha * 0.6).strokeEllipse(x, y - 9, 15, 23);
        if (direction) this.overlay.strokeEllipse(x + direction.x * 10, y - 9 + direction.y * 10, 15, 23);
        break;
      case "dodge-pass":
        this.drawSpark(x, y - 13, 7 + progress * 8, 0xa9f4f9, alpha);
        break;
      case "pulse":
        this.ground.lineStyle(3, 0x9addee, alpha).strokeCircle(x, y, 42 + progress * 34);
        break;
      case "tea":
      case "parcel":
        this.drawSpark(x, y - 17 - progress * 9, 11, 0xc3eea3, alpha);
        break;
      case "stagger":
        for (const side of [-1, 0, 1]) this.drawSpark(x + side * 11, y - 28 - (side ? 0 : 6), 4, 0xffdc83, alpha);
        break;
      case "barrel":
        this.drawSpark(x, y - 9, 10 + progress * 8, 0xffcd8d, alpha);
        break;
    }
  }

  private drawSpark(x: number, y: number, radius: number, color: number, alpha: number): void {
    this.overlay.lineStyle(2, color, alpha);
    this.overlay.lineBetween(x - radius, y, x + radius, y);
    this.overlay.lineBetween(x, y - radius, x, y + radius);
  }
}
