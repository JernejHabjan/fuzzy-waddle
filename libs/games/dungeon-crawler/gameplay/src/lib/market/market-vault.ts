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
    { id: "vault-lizard", kind: "sentinel", appearance: "lizard", ...point(12.5, 10.5) },
    { id: "vault-bat", kind: "bat", ...point(16, 5.5) },
    { id: "vault-spore", kind: "spore", ...point(20, 7.5) },
    {
      id: "vault-lizard-east",
      kind: "sentinel",
      appearance: "lizard",
      requiresDifficulty: "hard",
      ...point(18.5, 10.5)
    }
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
