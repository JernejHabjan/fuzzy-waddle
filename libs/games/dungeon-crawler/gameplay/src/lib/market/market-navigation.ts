import type { MarketCamera } from "./market-camera";
import type { MarketCombat, MarketPoint } from "./market-combat";
import { overlaps } from "./market-combat-geometry";
import type { MarketWarningStyle } from "./market-combat-types";
import { marketErrand, marketGuide } from "./market-errand";
import { flag } from "./market-room-design";
import type { MarketRoomView } from "./market-room-view";
import type { MarketSave } from "./market-save";
import { enemyTells } from "./market-story-underground";
import type { MarketUi } from "./market-ui";
import { marketSpotVisible, type MarketLandmarkId } from "./market-world";
import { point, type MarketRoom, type MarketRoomId, type MarketSpot } from "./market-world-types";

const warningHints: Record<MarketWarningStyle, string> = {
  slime: "Slime landing • Leave the circle",
  bat: "Bat dive • Step out of the lane",
  archer: "Arrow incoming • Take cover or sidestep",
  sentinel: "Sentinel charge • Step out of the lane",
  spore: "Spore burst • Leave the circle",
  till: "Till’s charge • Aim it at a marked barrel",
  bram: "Bram’s charge • Aim it at an empty bay",
  "wick-wall": "Fire wall • Move through the marked gap",
  "wick-circle": "Fire circle • Move away"
};

/** Navigation owns transient map pins, the flour chase marker, and the local interaction prompt. */
export class MarketNavigation {
  private pin?: MarketLandmarkId;
  private flourX = 29;

  constructor(
    private readonly ui: MarketUi,
    private readonly world: MarketRoomView,
    private readonly camera: MarketCamera,
    private readonly combat: MarketCombat
  ) {}

  reset(): void {
    this.pin = undefined;
    this.flourX = 29;
  }

  advanceChase(delta: number, room: MarketRoom, save: MarketSave, player: MarketPoint): void {
    if (room.id !== "village" || save.chapter !== "chase") return;
    const chase = this.flourSlime();
    if (Math.hypot(chase.x - player.x, chase.y - player.y) < 144) {
      this.flourX = Math.max(13.1, this.flourX - 0.0031 * delta);
    }
    this.world.chase(this.flourSlime(), save.settings.reducedMotion);
  }

  nearest(room: MarketRoom, save: MarketSave, player: MarketPoint, practice: boolean): MarketSpot | undefined {
    let best: MarketSpot | undefined;
    let nearest = Infinity;
    for (const spot of room.spots) {
      if (!marketSpotVisible(room, spot, save)) continue;
      if (practice && spot.id !== "drill-exit") continue;
      if (spot.id === "flour-slime" && this.flourX > 13.2) continue;
      const at = this.spotPoint(spot);
      const distance = Math.hypot(at.x - player.x, at.y - player.y);
      if (distance < (spot.range ?? 25) && distance < nearest) {
        best = spot;
        nearest = distance;
      }
    }
    return best;
  }

  showHud(room: MarketRoom, save: MarketSave, player: MarketPoint, practice: boolean, toast: string | undefined): void {
    const spot = this.nearest(room, save, player, practice);
    this.world.mark(spot?.id, spot && this.spotPoint(spot));
    const errand = marketErrand(save, room.id);
    const guide =
      save.chapter === "chase" && room.id === "village" && !this.pin
        ? this.flourSlime()
        : marketGuide(room.id, save, this.pin, errand);
    const returningReceipt =
      room.id === "village" && spot?.id === "bea" && save.doors.includes("receipt-taken") && save.chapter === "pantry";
    const warning = this.combat.warnings.find(({ area, active }) => !active && overlaps(player, area));
    this.ui.hud({
      room: practice ? "Bram’s delivery drill" : room.name,
      subtitle: room.subtitle,
      hearts: this.combat.hearts,
      maxHearts: this.combat.maxHearts,
      tea: this.combat.tea,
      maxTea: this.combat.maxTea,
      objective: practice ? "Unload all three plates" : errand.label,
      prompt: returningReceipt ? "Return the bakery receipt" : spot?.label,
      pulse: flag(save, "poster"),
      dodge: this.combat.dodgeProgress,
      arrow: guide && !practice && !this.ui.modeActive ? this.camera.edgeArrow(guide) : undefined,
      toast: warning ? warningHints[warning.style] : toast
    });
  }

  togglePin(landmark: MarketLandmarkId, save: MarketSave, room: MarketRoomId, player: MarketPoint): void {
    this.pin = this.pin === landmark ? undefined : landmark;
    this.showMap(save, room, player);
  }

  showMap(save: MarketSave, room: MarketRoomId, player: MarketPoint): void {
    this.ui.map(save, room, player, this.pin, marketErrand(save, room).label, flag(save, "dot-help") ? enemyTells : []);
  }

  private spotPoint(spot: MarketSpot): MarketPoint {
    return spot.id === "flour-slime" ? this.flourSlime() : spot.at;
  }

  private flourSlime(): MarketPoint {
    return point(this.flourX, 29.7 + Math.sin((this.flourX - 13.1) / 3.8) * 2.8);
  }
}
