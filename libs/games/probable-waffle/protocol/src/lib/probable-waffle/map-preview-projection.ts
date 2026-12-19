import type { Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { ProbableWaffleMapData } from "./probable-waffle-map-data";

function roundTileCoord(value: number): number {
  const rounded = Math.round(value * 10_000) / 10_000;
  return Object.is(rounded, -0) ? 0 : rounded;
}

/**
 * Converts Phaser isometric world coordinates to tile coordinates matching
 * Phaser's IsometricWorldToTileXY (tile (0,0) top-center at x = tileWidth / 2, y = 0).
 */
export function worldToIsometricTile(
  worldX: number,
  worldY: number,
  tileWidth: number,
  tileHeight: number
): Vector3Simple {
  if (tileWidth <= 0 || tileHeight <= 0) {
    throw new Error(`Invalid tile dimensions: ${tileWidth}x${tileHeight}`);
  }
  const halfW = tileWidth / 2;
  const halfH = tileHeight / 2;
  const adjustedX = worldX - halfW;
  const tileX = (adjustedX / halfW + worldY / halfH) / 2;
  const tileY = (worldY / halfH - adjustedX / halfW) / 2;
  return {
    x: roundTileCoord(tileX),
    y: roundTileCoord(tileY),
    z: 0
  };
}

/** Fitted map thumbnail rectangle inside a target preview container. */
export interface MapPreviewLayout {
  readonly scale: number;
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
  readonly drawWidth: number;
  readonly drawHeight: number;
}

/** Projected 2D marker coordinate in the same coordinate space as {@link MapPreviewLayout}. */
export interface MapPreviewPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * Fits a map thumbnail inside a target box while preserving aspect ratio and centering it.
 * Returns null when either the container or source image has non-positive dimensions.
 */
export function computeMapPreviewLayout(
  containerWidth: number,
  containerHeight: number,
  imageWidth: number,
  imageHeight: number
): MapPreviewLayout | null {
  if (containerWidth <= 0 || containerHeight <= 0 || imageWidth <= 0 || imageHeight <= 0) {
    return null;
  }

  const scale = Math.min(containerWidth / imageWidth, containerHeight / imageHeight);
  const drawWidth = imageWidth * scale;
  const drawHeight = imageHeight * scale;
  const x = (containerWidth - drawWidth) / 2;
  const y = (containerHeight - drawHeight) / 2;

  return {
    scale,
    x,
    y,
    width: imageWidth,
    height: imageHeight,
    drawWidth,
    drawHeight
  };
}

/**
 * Projects isometric tile start positions onto a fitted map thumbnail rectangle.
 * Shared by the Angular lobby map preview and the Phaser loading screen so markers match.
 */
export function projectStartPositionsToPreview(
  mapInfo: ProbableWaffleMapData["mapInfo"],
  layout: MapPreviewLayout
): MapPreviewPoint[] {
  const { widthTiles, heightTiles, startPositionsOnTile } = mapInfo;
  if (widthTiles <= 0 || heightTiles <= 0) {
    return [];
  }

  const imageTileWidth = layout.width / widthTiles;
  const imageTileHeight = layout.height / heightTiles;
  const worldWidthHalf = (widthTiles * imageTileWidth) / 2;

  return startPositionsOnTile.map((startPosition) => {
    const isoXTileXY = ((startPosition.x - startPosition.y) * imageTileWidth) / 2;
    const isoYTileXY = ((startPosition.x + startPosition.y) * imageTileHeight) / 2 - startPosition.z * imageTileHeight;

    const isoWorldX = worldWidthHalf + isoXTileXY + imageTileWidth / 2;
    const isoWorldY = isoYTileXY;

    return {
      x: isoWorldX * layout.scale + layout.x,
      y: isoWorldY * layout.scale + layout.y
    };
  });
}
