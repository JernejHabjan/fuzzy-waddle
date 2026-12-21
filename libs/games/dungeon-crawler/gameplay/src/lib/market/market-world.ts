import type { MarketPoint } from "./market-combat";
import { dispatch, guestTables, landing, picnicDrill, underground } from "./market-dispatch";
import { gallery, reading, registry, stacks } from "./market-library";
import { aisle, checkout, pantry, spices } from "./market-pantry";
import { flag, marketSolidFootprint } from "./market-room-design";
import type { MarketSave } from "./market-save";
import { lampVault } from "./market-vault";
import { inn, study, village } from "./market-village";
import {
  marketTileSize,
  point,
  zone,
  type MarketProp,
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
  "lamp-vault": lampVault,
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

function footprint(at: MarketPoint, solid: NonNullable<MarketProp["solid"]>): MarketZone {
  const [width, height] = solid;
  return { x: at.x - width / 2, y: at.y - height * 0.8, width, height };
}

export function roomObstacles(room: MarketRoom, save: MarketSave): MarketZone[] {
  return [
    ...(room.walls ?? []),
    ...room.props.flatMap(({ at, solid, visible }) =>
      solid && visible?.(save) !== false ? [footprint(at, solid)] : []
    ),
    ...room.spots.flatMap((spot) => {
      const solid = spot.art && marketSolidFootprint(spot.art);
      return solid && marketSpotVisible(room, spot, save) ? [footprint(spot.at, solid)] : [];
    })
  ];
}

const closedCommon: readonly MarketZone[] = [
  zone(-1, -1, 82, 13.6),
  zone(-1, 12.6, 11, 7.4),
  zone(18.5, 12.6, 43.5, 7.4),
  zone(71, 12.6, 10, 7.4)
];

export function roomRestrictedZones(room: MarketRoom, save: MarketSave): readonly MarketZone[] {
  return room.id === "village" && !flag(save, "gate-open") ? closedCommon : [];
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
  // The paths to Old Steps and East Gate stay open below the locked Common.
  return (
    roomRestrictedZones(room, save).every((zone) => !inZone(p, zone, 0.01)) &&
    obstacles.every((zone) => !inZone(p, zone, 4))
  );
}
