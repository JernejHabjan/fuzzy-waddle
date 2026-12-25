import type { MarketCombatEvent } from "./market-combat";
import { flag } from "./market-room-design";
import { addMarketFlag, type MarketFlag, type MarketSave } from "./market-save";
import { openingStory } from "./market-story-opening";
import { undergroundStory } from "./market-story-underground";
import { vaultStory } from "./market-story-vault";
import { villageStory } from "./market-story-village";
import type { MarketRoomId } from "./market-world-types";

export const marketStory = { ...openingStory, ...villageStory, ...undergroundStory, ...vaultStory };

const clearFlags: Partial<Record<MarketRoomId, MarketFlag>> = {
  pantry: "pantry-cleared",
  aisle: "aisle-cleared",
  spices: "spice-cleared",
  checkout: "receipt",
  gallery: "gallery-cleared",
  registry: "reading-cleared",
  dispatch: "dispatch-cleared",
  "lamp-vault": "vault-cleared"
};
const clearMessages: Partial<Record<MarketRoomId, string>> = {
  pantry: "Pantry clear • The aisle is open",
  aisle: "Aisle clear • Checkout is open",
  checkout: "Till dropped the bakery receipt",
  gallery: "Gallery clear • The registry is open",
  registry: "Registry clear • The shelves are quiet again",
  dispatch: "All parcels unloaded • Bring Bram a cup of tea",
  "lamp-vault": "Vault clear • Relight the lamps"
};

/** Record the outcome before any dialogue or save point can reload the encounter. */
export function recordClear(save: MarketSave, room: MarketRoomId, event: MarketCombatEvent): string | undefined {
  const key = clearFlags[room];
  if (event.type !== "clear" || !key || flag(save, key)) return undefined;
  addMarketFlag(save, key);
  if (room === "checkout") save.choices.till = "barrels";
  return clearMessages[room] ?? "Room clear";
}

export function currentSnack(save: MarketSave): MarketSave["choices"]["snack"] {
  const meal =
    save.chapter === "pantry"
      ? "bakery-meal-a"
      : save.chapter === "library"
        ? "bakery-meal-b"
        : save.chapter === "dispatch"
          ? "bakery-meal-c"
          : undefined;
  return meal && flag(save, meal) ? save.choices.snack : undefined;
}
