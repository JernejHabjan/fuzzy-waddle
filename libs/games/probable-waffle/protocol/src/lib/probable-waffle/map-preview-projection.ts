import type { ProbableWaffleMapData } from "./probable-waffle-map-data";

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
