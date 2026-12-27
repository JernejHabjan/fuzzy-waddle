import type { MarketEncounter } from "./market-combat";
import { door, flag, prop, spot } from "./market-room-design";
import type { MarketFlag, MarketSave } from "./market-save";
import { vaultLayout, vaultWalls } from "./market-vault-layout";
import { point, zone, type MarketRoom } from "./market-world-types";

/** The two relic tiles from the dungeon's Assets layer mark the survey lamps. */
export const vaultLamps = [
  { side: "West", at: [4.5, 5.5], lit: "vault-west-lamp" },
  { side: "East", at: [19.5, 6.5], lit: "vault-east-lamp" }
] as const satisfies readonly { side: string; at: readonly [number, number]; lit: MarketFlag }[];

const vaultEncounter: MarketEncounter = {
  bounds: zone(3, 3, 22, 11),
  cover: vaultWalls,
  enemies: [
    { id: "vault-lizard-west", kind: "lizard", ...point(12.5, 10.5) },
    { id: "vault-lizard-north", kind: "lizard", ...point(15.5, 6.5) },
    { id: "vault-lizard-east", kind: "lizard", requiresDifficulty: "normal", ...point(19.5, 7.5) },
    { id: "vault-lizard-hard", kind: "lizard", requiresDifficulty: "hard", ...point(18.5, 11.5) }
  ]
};

/** Optional sparring duel in the relit vault against Faune and her trained cellar-lizards. */
export const fauneDuelEncounter: MarketEncounter = {
  bounds: zone(3, 3, 22, 11),
  cover: vaultWalls,
  practice: true,
  enemies: [
    { id: "faune", kind: "faune", ...point(17.5, 7.5) },
    { id: "faune-lizard-south", kind: "lizard", ...point(14.5, 11.5) },
    { id: "faune-lizard-north", kind: "lizard", requiresDifficulty: "normal", ...point(13.5, 5.5) },
    { id: "faune-lizard-hard", kind: "lizard", requiresDifficulty: "hard", ...point(19.5, 11.5) }
  ]
};

export const lampVault: MarketRoom = {
  id: "lamp-vault",
  name: "Lamp vault",
  subtitle: "Old market foundations",
  kind: "stone",
  width: vaultLayout.width,
  height: vaultLayout.height,
  walls: vaultWalls,
  entries: { square: point(6.5, 12.5) },
  props: [
    ...vaultLamps.map(({ at: [x, y], lit }) => ({
      ...prop("torch", x, y),
      visible: (save: MarketSave) => flag(save, lit)
    })),
    { ...prop("vaultChestOpen", 15.5, 4.5), visible: (save) => flag(save, "vault-heart") }
  ],
  spots: [
    door("vault-square", "Underground square", 4.5, 12.5, "under-market", "vault"),
    ...vaultLamps.map(({ side, at: [x, y], lit }) => ({
      ...spot(lit, `Inspect the ${side.toLowerCase()} lamp`, x, y, "torch", `${side} lamp`),
      visible: (save: MarketSave) => !flag(save, lit)
    })),
    {
      ...spot("vault-heart", "Open the lamp chest", 15.5, 4.5, "vaultChest", "Lamp chest"),
      visible: (save: MarketSave) => !flag(save, "vault-heart")
    }
  ],
  encounter: (save) => (flag(save, "vault-cleared") ? null : vaultEncounter)
};
