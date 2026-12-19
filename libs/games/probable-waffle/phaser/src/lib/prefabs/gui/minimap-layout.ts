/** Computed pixel geometry for an isometric minimap grid. */
export interface MinimapLayout {
  readonly widthInPixels: number;
  readonly widthInTiles: number;
  readonly x: number;
  readonly y: number;
  readonly pixelWidth: number;
  readonly pixelHeight: number;
  readonly offsetX: number;
}
