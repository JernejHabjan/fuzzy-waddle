import type { MarketPoint } from "./market-combat";
import { dispatch, guestTables, landing, picnicDrill, underground } from "./market-dispatch";
import { gallery, reading, registry, stacks } from "./market-library";
import { aisle, checkout, pantry, spices } from "./market-pantry";
import { flag } from "./market-room-design";
import type { MarketSave } from "./market-save";
import { inn, study, village } from "./market-village";
import {
  marketTileSize,
  point,
  type MarketRoom,
  type MarketRoomId,
  type MarketSpot,
  type MarketZone
} from "./market-world-types";

export const marketRooms: Readonly<Record<MarketRoomId, MarketRoom>> = {
  village,
  inn,
  study,
  pantry,
  aisle,
  spices,
  checkout,
  reading,
  gallery,
  stacks,
  registry,
  landing,
  "under-market": underground,
  "guest-tables": guestTables,
  dispatch,
  "picnic-drill": picnicDrill
};

export const marketLandmarks = [
  { id: "common", label: "Mushroom Common", at: point(40, 8) },
  { id: "old-steps", label: "Old Steps", at: point(14, 14) },
  { id: "east-gate", label: "East Gate", at: point(66, 14) },
  { id: "flour", label: "Flour Lane", at: point(14, 30) },
  { id: "well", label: "Wishing Well", at: point(40, 30) },
  { id: "signwood", label: "Signwood", at: point(66, 30) },
  { id: "market", label: "Market square", at: point(40, 40) },
  { id: "inn", label: "Glasswick Inn", at: point(18, 49) },
  { id: "study", label: "Study", at: point(62, 49) }
] as const;
export type MarketLandmarkId = (typeof marketLandmarks)[number]["id"];

export function marketLandmarkLock(id: MarketLandmarkId, save: MarketSave): string | undefined {
  if (id === "common" && !flag(save, "gate-open")) return "Mushroom Common opens from the registry.";
  return undefined;
}

export function marketSpotVisible(room: MarketRoom, spot: MarketSpot, save: MarketSave): boolean {
  // The missing stall in the opening is drawn as a flower outline. Its investigation temporarily replaces Bea.
  if (room.id === "village" && spot.id === "bea" && save.chapter === "inspect") return false;
  return spot.visible?.(save) !== false;
}

export function entryPoint(room: MarketRoom, entry: string): MarketPoint {
  const found = Object.hasOwn(room.entries, entry) ? room.entries[entry] : undefined;
  return found ?? Object.values(room.entries)[0] ?? point(2, 2);
}

export function inZone(p: MarketPoint, zone: MarketZone, pad = 0): boolean {
  return (
    p.x > zone.x - pad && p.x < zone.x + zone.width + pad && p.y > zone.y - pad && p.y < zone.y + zone.height + pad
  );
}

export function roomObstacles(room: MarketRoom, save: MarketSave): MarketZone[] {
  return [
    ...(room.walls ?? []),
    ...room.props.flatMap(({ at, solid, visible }) =>
      solid && visible?.(save) !== false
        ? [
            {
              x: at.x - solid[0] / 2,
              y: at.y - solid[1] * 0.8,
              width: solid[0],
              height: solid[1]
            }
          ]
        : []
    )
  ];
}

export function roomWalkable(
  room: MarketRoom,
  save: MarketSave,
  p: MarketPoint,
  obstacles = roomObstacles(room, save)
): boolean {
  const margin = room.kind === "outside" ? 9 : 19;
  if (
    p.x < margin ||
    p.y < margin ||
    p.x > room.width * marketTileSize - margin ||
    p.y > room.height * marketTileSize - margin
  ) {
    return false;
  }
  if (room.id === "village" && !flag(save, "gate-open")) {
    // Both approaches can reach the lower stairs while the upper east/west trail remains fenced off.
    const sideApproach =
      (p.x > 10 * marketTileSize && p.x < 18.5 * marketTileSize) ||
      (p.x > 62 * marketTileSize && p.x < 71 * marketTileSize);
    if (p.y < 12.6 * marketTileSize || (p.y < 20 * marketTileSize && !sideApproach)) return false;
  }
  return obstacles.every((zone) => !inZone(p, zone, 4));
}
