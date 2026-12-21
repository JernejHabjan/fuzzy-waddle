import type { MarketPoint } from "./market-combat";
import { flag } from "./market-room-design";
import type { MarketSave } from "./market-save";
import { vaultLamps } from "./market-vault";
import {
  marketLandmarkLock,
  marketLandmarks,
  marketRooms,
  marketSpotVisible,
  type MarketLandmarkId
} from "./market-world";
import { point, type MarketRoomId, type MarketSpot } from "./market-world-types";

type Errand = { label: string; room: MarketRoomId; at: MarketPoint };
const errand = (label: string, room: MarketRoomId, x: number, y: number): Errand => ({ label, room, at: point(x, y) });

export function marketVaultAvailable(save: MarketSave): boolean {
  return flag(save, "festival-first-delivery") && !flag(save, "vault-commission");
}

export function marketVaultErrand(save: MarketSave, room: MarketRoomId): Errand | undefined {
  if (marketVaultAvailable(save)) {
    return errand("Find Wick in the underground square", "under-market", 6.4, 7.5);
  }
  if (!flag(save, "vault-commission") || flag(save, "vault-reward")) return undefined;
  if (flag(save, "vault-heart")) return errand("Return the heart to Wick", "under-market", 6.4, 7.5);
  if (room === "lamp-vault") return marketErrand(save, room);
  return errand("Take the northwest stairs", "lamp-vault", 6.5, 12.5);
}

export function marketErrand(save: MarketSave, room: MarketRoomId): Errand {
  if (room === "lamp-vault") {
    if (!flag(save, "vault-cleared")) return errand("Drive off the vault monsters", room, 12.5, 10.5);
    const cold = vaultLamps.find(({ lit }) => !flag(save, lit));
    if (cold) return errand(`Relight the ${cold.side.toLowerCase()} lamp`, room, cold.at[0], cold.at[1]);
    if (!flag(save, "vault-heart")) return errand("Recover the lamp heart", room, 15.5, 4.5);
    if (!flag(save, "vault-reward")) return errand("Return the heart to Wick", "under-market", 6.4, 7.5);
    return errand("Return to the underground square", room, 4.5, 12.5);
  }
  if (room === "under-market" && flag(save, "vault-heart") && !flag(save, "vault-reward")) {
    return errand("Return the heart to Wick", room, 6.4, 7.5);
  }
  switch (save.chapter) {
    case "breakfast":
      return errand("Meet Bea at the market", "village", 33, 37.1);
    case "deliver":
      return errand("Take the loaf to the well", "village", 40, 30);
    case "inspect":
      return errand("Investigate the empty bakery patch", "village", 32, 36);
    case "chase":
      return errand("Follow the flour west, or set out an apple", "village", 13, 30);
    case "pantry":
      if (save.doors.includes("receipt-taken")) return errand("Return the receipt to Bea", "village", 33, 37.1);
      if (flag(save, "receipt")) return errand("Pick up the bakery receipt", "checkout", 12, 6);
      if (room === "pantry" && !flag(save, "pantry-cleared"))
        return errand("Dodge the slime’s landing ring, then strike", "pantry", 11, 6);
      if (room === "aisle" && !flag(save, "aisle-cleared"))
        return errand("Step out of the bat’s lane and counter", "aisle", 12.5, 6);
      if (room === "checkout")
        return errand(
          flag(save, "mimic-active")
            ? "Bait Till into both marked barrels"
            : "Check the sneezing chest and the free sample",
          "checkout",
          12,
          5
        );
      return errand("Find the bakery receipt at checkout", "checkout", 12, 5);
    case "library":
      if (room === "gallery" && !flag(save, "gallery-cleared"))
        return errand("Use cover and clear the archer", "gallery", 15, 6);
      if (room === "stacks" && !flag(save, "bookmark"))
        return errand("Find Dot’s bookmark to open the side door", "stacks", 3.4, 5.3);
      return errand(
        room === "registry"
          ? "Match the knights to the floor arrows, then read the registry"
          : "Reach the registry through East Gate",
        "registry",
        13,
        4.4
      );
    case "dispatch":
      if (room === "village" || room === "registry" || room === "study" || room === "inn") {
        return errand("Use the registry address at the well", "village", 40, 30);
      }
      if (flag(save, "dispatch-cleared"))
        return errand("Offer Bram tea and choose a festival venue", "dispatch", 11, 7.6);
      return errand(
        room === "dispatch" ? "Unload Bram at all three bays by charge or stagger" : "Find Bram at the dispatch hall",
        "dispatch",
        11,
        7.1
      );
    case "festival":
      if (save.choices.venue === "common")
        return errand(
          flag(save, "festival-first-delivery")
            ? "Visit your neighbours or replay Bram’s drill"
            : "Join the picnic at Mushroom Common",
          "village",
          40.2,
          8.8
        );
      if (flag(save, "festival-first-delivery") && room === "village")
        return errand("Visit your neighbours or replay Bram’s drill", "village", 43.8, 9);
      return errand("Join the festival at the guest tables", "guest-tables", 11.5, 6.6);
  }
}

/** Find the first accessible doorway on a shortest room route, including the well’s dialogue entrance. */
function firstDoor(from: MarketRoomId, to: MarketRoomId, save: MarketSave): MarketSpot | undefined {
  const queue: { room: MarketRoomId; first?: MarketSpot }[] = [{ room: from }];
  const seen = new Set([from]);
  for (const step of queue) {
    if (step.room === to) return step.first;
    const room = marketRooms[step.room];
    for (const spot of room.spots) {
      if (!marketSpotVisible(room, spot, save)) continue;
      const target =
        spot.id === "well" && flag(save, "poster")
          ? "landing"
          : spot.door && !spot.door.locked?.(save)
            ? spot.door.room
            : undefined;
      if (!target || seen.has(target)) continue;
      queue.push({ room: target, first: step.first ?? spot });
      seen.add(target);
    }
  }
  return undefined;
}

export function marketGuide(
  room: MarketRoomId,
  save: MarketSave,
  pin: MarketLandmarkId | undefined,
  target: Errand
): MarketPoint | undefined {
  const pinned =
    pin && !marketLandmarkLock(pin, save) ? marketLandmarks.find((landmark) => landmark.id === pin) : undefined;
  const goal = pinned ? { room: "village" as const, at: pinned.at } : target;
  if (room === goal.room) return goal.at;
  const best = firstDoor(room, goal.room, save);
  if (best) return best.at;
  // An errand can be behind a prerequisite door. Guide to the appropriate public entrance until it opens.
  if (room === "village") {
    if (target.room === "checkout" || target.room === "pantry") return point(10, 29);
    if (target.room === "registry") return point(66, 14);
    if (target.room === "dispatch" || target.room === "guest-tables") return point(40, 30);
  }
  if (target.room === "checkout" && room === "pantry") return point(17, 1.4);
  if (room === "reading" && target.room === "registry") return point(16.5, 1.5);
  const fallback = firstDoor(room, "village", save);
  return fallback?.at;
}
