import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";

/** Viewport and map dimensions required to project a map tile onto the HUD minimap. */
export interface MinimapProjectionContext {
  readonly sceneWidth: number;
  readonly sceneHeight: number;
  readonly minimapWidth: number;
  readonly smallMinimapWidth: number;
  readonly minimapSmallScreenBreakpoint: number;
  readonly minimapHideBreakpoint: number;
  readonly minimapMargin: number;
  readonly mapWidthTiles: number;
  readonly mapHeightTiles: number;
}

/**
 * Projects an integer tile coordinate onto its responsive HUD minimap screen center.
 * Returns `null` when the minimap is hidden below its responsive width breakpoint or map bounds are invalid.
 */
export function projectMinimapTileToScreen(
  tile: Vector2Simple,
  context: MinimapProjectionContext
): Vector2Simple | null {
  if (
    context.sceneWidth <= context.minimapHideBreakpoint ||
    context.mapWidthTiles <= 0 ||
    context.mapHeightTiles <= 0
  ) {
    return null;
  }

  const widthInPixels =
    context.sceneWidth > context.minimapSmallScreenBreakpoint ? context.minimapWidth : context.smallMinimapWidth;
  const pixelWidth = widthInPixels / context.mapWidthTiles;
  const pixelHeight = widthInPixels / 2 / context.mapHeightTiles;
  const centerX = widthInPixels / 2 - pixelWidth / 2;

  return {
    x: context.minimapMargin + centerX + (tile.x - tile.y) * (pixelWidth / 2) + pixelWidth / 2,
    y:
      context.sceneHeight -
      widthInPixels / 2 -
      context.minimapMargin +
      (tile.x + tile.y) * (pixelHeight / 2) +
      pixelHeight / 2
  };
}
