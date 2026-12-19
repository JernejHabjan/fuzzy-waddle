import { clamp, overlaps } from "./market-combat-geometry";
import type { MarketAttackArea, MarketCombatWarning, MarketPoint, MarketRect } from "./market-combat-types";

type WickSpell = "wick-wall" | "wick-circle";
type WickArea = Extract<MarketAttackArea, { shape: "wall" | "circle" }>;

/** Wick's hazard advances with combat time. Its warning and damage use the same locked geometry. */
export class MarketWickHazards {
  private nextAt = Infinity;
  private nextSpell: WickSpell = "wick-wall";
  private hazard?: { style: WickSpell; area: WickArea; starts: number; ends: number; contacted: boolean };

  reset(): void {
    this.hazard = undefined;
    this.nextAt = Infinity;
    this.nextSpell = "wick-wall";
  }

  pause(elapsed: number): void {
    this.nextAt += elapsed;
    if (!this.hazard) return;
    this.hazard.starts += elapsed;
    this.hazard.ends += elapsed;
  }

  afterParcel(now: number, parcelsDelivered: number): void {
    this.nextSpell = parcelsDelivered === 1 ? "wick-wall" : "wick-circle";
    this.hazard = undefined;
    this.nextAt = now + 500;
  }

  warning(now: number): MarketCombatWarning | undefined {
    const hazard = this.hazard;
    if (!hazard) return undefined;
    const active = now >= hazard.starts;
    const progress = active ? (now - hazard.starts) / (hazard.ends - hazard.starts) : 1 - (hazard.starts - now) / 800;
    return { style: hazard.style, area: hazard.area, active, progress: clamp(progress, 0, 1) };
  }

  step(
    now: number,
    bounds: MarketRect,
    player: MarketPoint,
    parcelsDelivered: number,
    onWarn: () => void,
    onContact: (source: MarketPoint) => boolean
  ): void {
    if (this.hazard && now >= this.hazard.ends) this.hazard = undefined;
    if (!this.hazard && now >= this.nextAt) {
      const style = this.nextSpell;
      const area: WickArea =
        style === "wick-circle"
          ? { shape: "circle", center: { x: player.x, y: player.y }, radius: 34 }
          : {
              shape: "wall",
              left: bounds.x,
              right: bounds.x + bounds.width,
              y: clamp(player.y, bounds.y + 20, bounds.y + bounds.height - 20),
              gapX: clamp(player.x, bounds.x + 14, bounds.x + bounds.width - 14),
              gapRadius: 28,
              radius: 13
            };
      this.hazard = { style, area, starts: now + 800, ends: now + 1710, contacted: false };
      if (parcelsDelivered >= 2) this.nextSpell = style === "wick-circle" ? "wick-wall" : "wick-circle";
      this.nextAt = now + 2900;
      onWarn();
    }
    const hazard = this.hazard;
    if (!hazard || now < hazard.starts || hazard.contacted || !overlaps(player, hazard.area)) return;
    const source = hazard.area.shape === "wall" ? { x: hazard.area.gapX, y: hazard.area.y } : hazard.area.center;
    hazard.contacted = onContact(source);
  }
}
