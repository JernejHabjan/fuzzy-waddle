import type { Vector2Simple } from "@fuzzy-waddle/platform-game-sessions";
import type { MinimapLayout } from "./minimap-layout";

/** Viewport and map dimensions required to project a map tile onto the HUD minimap. */
export interface MinimapProjectionContext {
  readonly sceneWidth: number;
  readonly sceneHeight: number;
  readonly minimapWidth: number;
  readonly smallMinimapWidth: number;
  readonly minimapSmallScreenBreakpoint: number;
  readonly minimapHideBreakpoint: number;
  readonly minimapMargin: number;
  readonly minimapContentScale?: number;
  readonly mapWidthTiles: number;
  readonly mapHeightTiles: number;
}

/** Insets the isometric diamond without moving its center within the HUD frame. */
export function resolveMinimapViewport(context: Omit<MinimapProjectionContext, "mapWidthTiles" | "mapHeightTiles">) {
  const outerWidth =
    context.sceneWidth > context.minimapSmallScreenBreakpoint ? context.minimapWidth : context.smallMinimapWidth;
  const widthInPixels = Math.round(outerWidth * (context.minimapContentScale ?? 1));
  const inset = outerWidth - widthInPixels;
  return {
    widthInPixels,
    x: context.minimapMargin + inset / 2,
    y: context.sceneHeight - outerWidth / 2 - context.minimapMargin + inset / 4
  };
}

/** Projects a tile coordinate onto its HUD minimap screen center using an existing {@link MinimapLayout}. */
export function projectMinimapTileInLayout(
  tile: Vector2Simple,
  layout: Pick<MinimapLayout, "x" | "y" | "offsetX" | "pixelWidth" | "pixelHeight">
): Vector2Simple {
  return {
    x: layout.x + layout.offsetX + (tile.x - tile.y) * (layout.pixelWidth / 2) + layout.pixelWidth / 2,
    y: layout.y + (tile.x + tile.y) * (layout.pixelHeight / 2) + layout.pixelHeight / 2
  };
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

  const { widthInPixels, x, y } = resolveMinimapViewport(context);
  const pixelWidth = widthInPixels / context.mapWidthTiles;
  const pixelHeight = widthInPixels / 2 / context.mapHeightTiles;

  return projectMinimapTileInLayout(tile, {
    x,
    y,
    offsetX: widthInPixels / 2 - pixelWidth / 2,
    pixelWidth,
    pixelHeight
  });
}
