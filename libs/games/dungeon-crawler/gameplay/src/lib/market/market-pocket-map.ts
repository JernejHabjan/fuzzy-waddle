import type { MarketPoint } from "./market-combat";
import type { MarketSave } from "./market-save";
import { marketSpotVisible, roomObstacles, roomRestrictedZones } from "./market-world";
import { marketTileSize, type MarketRoom, type MarketZone } from "./market-world-types";

const rect = ({ x, y, width, height }: MarketZone, attributes = ""): string =>
  `<rect x="${x}" y="${y}" width="${width}" height="${height}" ${attributes}/>`;

/** Project the same world coordinates used by movement, the interaction prompt and the camera. */
export function marketMapPosition(room: MarketRoom, at: MarketPoint): { x: number; y: number } {
  return {
    x: (at.x / (room.width * marketTileSize)) * 100,
    y: (at.y / (room.height * marketTileSize)) * 100
  };
}

export function drawMarketPocketMap(room: MarketRoom, save: MarketSave, player?: MarketPoint): string {
  const width = room.width * marketTileSize;
  const height = room.height * marketTileSize;
  const green = room.kind === "outside" || room.kind === "garden";
  const ink = green ? "#506a46" : "#786050";
  const terrain = green ? "#bdc79b" : "#e4c69c";
  const paths = (room.paths ?? []).map((path) => rect(path, 'rx="19"')).join("");
  const obstacles = roomObstacles(room, save)
    .map((obstacle) => rect(obstacle, 'rx="2"'))
    .join("");
  const features = room.props
    .map(({ art, at, visible }) => {
      if (visible?.(save) === false) return "";
      const { x, y } = at;
      if (art === "tree" || art === "pine")
        return `<path d="M${x} ${y - 22}l-12 20h24Z" fill="#597845" stroke="#799453" stroke-width="3"/>`;
      if (art === "house" || art === "house2")
        return `<path d="M${x - 26} ${y - 16}l26 -24 26 24Z" fill="#9d5840"/><rect x="${x - 17}" y="${y - 16}" width="34" height="16" fill="#f3c683"/>`;
      return "";
    })
    .join("");
  const gates = roomRestrictedZones(room, save)
    .map((wall) => rect(wall))
    .join("");
  const doors = room.spots
    .filter((spot) => marketSpotVisible(room, spot, save) && (spot.door || spot.id === "well"))
    .map(({ at, door, id }) => {
      const locked = Boolean(door?.locked?.(save) || (id === "well" && !save.flags.includes("poster")));
      return `<path d="M${at.x} ${at.y - 9}l9 9-9 9-9-9Z" fill="${locked ? "#9b7364" : "#ffe9b8"}" stroke="${ink}" stroke-width="2"/>`;
    })
    .join("");
  const position = player
    ? `<circle cx="${player.x}" cy="${player.y}" r="8" fill="#723b56" stroke="#fff1d2" stroke-width="3"/>`
    : "";
  const border = green
    ? ""
    : `<rect x="8" y="8" width="${width - 16}" height="${height - 16}"
    fill="none" stroke="#8c7260" stroke-width="16"/>`;
  const hatch = `market-map-hatch-${room.id}`;

  return `<svg aria-hidden="true" focusable="false" viewBox="0 0 ${width} ${height}">
    <defs>
      <pattern id="${hatch}" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(32)">
        <path d="M0 0v22" stroke="#665449" stroke-opacity=".38" stroke-width="6"/>
      </pattern>
    </defs>
    <rect width="${width}" height="${height}" fill="${terrain}"/>
    <g fill="#a08968" fill-opacity=".26">${paths}</g>
    <g fill="#ead1a0">${paths}</g>
    ${border}
    <g fill="${ink}" fill-opacity=".8">${obstacles}</g>
    <g fill="url(#${hatch})">${gates}</g>
    ${features}
    ${doors}
    ${position}
  </svg>`;
}
