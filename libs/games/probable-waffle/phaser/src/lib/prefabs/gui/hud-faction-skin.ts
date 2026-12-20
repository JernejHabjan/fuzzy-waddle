import { FactionType } from "@fuzzy-waddle/probable-waffle-protocol";

export type HudFactionSkin = "tivara" | "skaduwee";

export function resolveHudFactionSkin(faction: FactionType | undefined): HudFactionSkin | undefined {
  switch (faction) {
    case FactionType.Tivara:
      return "tivara";
    case FactionType.Skaduwee:
      return "skaduwee";
    default:
      return undefined;
  }
}
