import type { MarketCamera } from "./market-camera";
import type { MarketCombat, MarketPoint } from "./market-combat";
import { overlaps } from "./market-combat-geometry";
import type { MarketWarningStyle } from "./market-combat-types";
import { marketErrand, marketGuide, marketVaultAvailable, marketVaultErrand } from "./market-errand";
import { flag } from "./market-room-design";
import type { MarketRoomView } from "./market-room-view";
import type { MarketSave } from "./market-save";
import { enemyTells } from "./market-story-underground";
import type { MarketTutorialStep } from "./market-tutorial";
import type { MarketUi } from "./market-ui";
import { marketSpotVisible, type MarketLandmarkId } from "./market-world";
import {
  point,
  type MarketRoom,
  type MarketRoomId,
  type MarketSpecialRun,
  type MarketSpot
} from "./market-world-types";

const warningHints: Record<MarketWarningStyle, string> = {
  slime: "Slime landing • Leave the circle",
  bat: "Bat dive • Step out of the lane",
  archer: "Arrow incoming • Take cover or sidestep",
  sentinel: "Sentinel charge • Step out of the lane",
  lizard: "Lizard lunge • Step out of the lane",
  faune: "Knife throw • Take cover behind a pillar or dodge",
  spore: "Spore burst • Leave the circle",
  till: "Till’s charge • Aim it at a marked barrel",
  bram: "Bram’s charge • Aim it at an empty bay",
  "wick-wall": "Fire wall • Move through the marked gap",
  "wick-circle": "Fire circle • Move away"
};

/** Navigation owns transient map pins, the flour chase marker, and the local interaction prompt. */
export class MarketNavigation {
  private pin?: MarketLandmarkId;
  private trackingVault = false;
  private flourX = 29;

  constructor(
    private readonly ui: MarketUi,
    private readonly world: MarketRoomView,
    private readonly camera: MarketCamera,
    private readonly combat: MarketCombat
  ) {}

  reset(): void {
    this.pin = undefined;
    this.trackingVault = false;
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

  nearest(
    room: MarketRoom,
    save: MarketSave,
    player: MarketPoint,
    specialRun: MarketSpecialRun
  ): MarketSpot | undefined {
    let best: MarketSpot | undefined;
    let nearest = Infinity;
    for (const spot of room.spots) {
      if (!marketSpotVisible(room, spot, save)) continue;
      if (specialRun === "bram" && spot.id !== "drill-exit") continue;
      if (specialRun === "faune" && spot.id !== "vault-square") continue;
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

  showHud(
    room: MarketRoom,
    save: MarketSave,
    player: MarketPoint,
    specialRun: MarketSpecialRun,
    toast: string | undefined,
    tutorial?: (promptVisible: boolean) => { step: MarketTutorialStep; index: number; total: number } | undefined
  ): void {
    const spot = this.nearest(room, save, player, specialRun);
    this.world.mark(spot?.id, spot && this.spotPoint(spot), this.ui.touch ? "Interact" : "E · Interact");
    const errand = marketErrand(save, room.id);
    const vault = specialRun ? undefined : marketVaultErrand(save, room.id);
    const available = !!vault && marketVaultAvailable(save);
    const tracked = vault && (!available || this.trackingVault) ? vault : errand;
    const guide =
      save.chapter === "chase" && room.id === "village" && !this.pin
        ? this.flourSlime()
        : marketGuide(room.id, save, this.pin, tracked);
    const returningReceipt =
      room.id === "village" && spot?.id === "bea" && save.doors.includes("receipt-taken") && save.chapter === "pantry";
    const warning = this.combat.warnings.find(({ area, active }) => !active && overlaps(player, area));
    const resolvedTutorial = tutorial?.(!!spot);
    this.ui.hud({
      room:
        specialRun === "bram"
          ? "Bram’s delivery drill"
          : specialRun === "faune"
            ? "Faune’s night-shift trial"
            : room.name,
      subtitle: specialRun === "faune" ? "Lit Lamp Vault • Sparring duel" : room.subtitle,
      hearts: this.combat.hearts,
      maxHearts: this.combat.maxHearts,
      tea: this.combat.tea,
      maxTea: this.combat.maxTea,
      objective:
        specialRun === "bram"
          ? "Unload all three plates"
          : specialRun === "faune"
            ? "Outrun Faune’s knives and lizards"
            : errand.label,
      vaultAvailable: available,
      vaultStatus: vault && !available && vault.label !== errand.label ? `Lamp Vault · ${vault.label}` : undefined,
      prompt:
        specialRun === "faune" && spot?.id === "vault-square"
          ? "Leave the trial"
          : returningReceipt
            ? "Return the bakery receipt"
            : spot?.label,
      pulse: flag(save, "poster"),
      dodge: this.combat.dodgeProgress,
      arrow:
        guide && !specialRun && !this.ui.modeActive
          ? this.camera.edgeArrow(guide, this.ui.headerBottom + 24)
          : undefined,
      toast: warning ? warningHints[warning.style] : toast,
      tutorial: resolvedTutorial ? { ...resolvedTutorial, reducedMotion: save.settings.reducedMotion } : undefined
    });
  }

  togglePin(landmark: MarketLandmarkId, save: MarketSave, room: MarketRoomId, player: MarketPoint): void {
    this.pin = this.mapPin(save, room) === landmark ? undefined : landmark;
    this.trackingVault = false;
    this.showMap(save, room, player);
  }

  trackVault(): void {
    this.pin = undefined;
    this.trackingVault = true;
  }

  showMap(save: MarketSave, room: MarketRoomId, player: MarketPoint): void {
    const vault = marketVaultErrand(save, room);
    const guide =
      this.trackingVault && marketVaultAvailable(save)
        ? room === "village"
          ? "Descend the well and talk to Wick in the underground square."
          : "Talk to Wick on the left side of the underground square."
        : vault && !marketVaultAvailable(save)
          ? `Lamp Vault · ${vault.label}`
          : marketErrand(save, room).label;
    this.ui.map(save, room, player, this.mapPin(save, room), guide, flag(save, "dot-help") ? enemyTells : []);
  }

  private mapPin(save: MarketSave, room: MarketRoomId): MarketLandmarkId | undefined {
    return this.pin ?? (room === "village" && this.trackingVault && marketVaultAvailable(save) ? "well" : undefined);
  }

  private spotPoint(spot: MarketSpot): MarketPoint {
    return spot.id === "flour-slime" ? this.flourSlime() : spot.at;
  }

  private flourSlime(): MarketPoint {
    return point(this.flourX, 29.7 + Math.sin((this.flourX - 13.1) / 3.8) * 2.8);
  }
}
