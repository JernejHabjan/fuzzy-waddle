/** Fits the map and information panel inside the canvas area above the progress controls. */
export function getLoadingScreenLayout(width: number, height: number, bodyTop: number, mapFraction: number) {
  const compact = width < 760 || height < 460;
  const stacked = compact && width <= height;
  const margin = compact ? 12 : Math.max(24, Math.min(72, Math.round(width * 0.055)));
  const contentWidth = Math.max(1, Math.min(1180, width - margin * 2));
  const mapX = Math.floor((width - contentWidth) / 2);
  const gap = compact ? 10 : 24;
  const bodyHeight = Math.max(0, height - bodyTop - (compact ? 82 : 104));
  const mapWidth = stacked ? contentWidth : Math.round((contentWidth - gap) * mapFraction);
  const mapHeight = stacked
    ? Math.min(190, Math.floor(bodyHeight * 0.38))
    : compact
      ? bodyHeight
      : Math.max(0, Math.min(Math.round(bodyHeight * 0.72), bodyHeight - 48));
  const panelX = stacked ? mapX : mapX + mapWidth + gap;
  const panelY = stacked ? bodyTop + mapHeight + gap : bodyTop;

  return {
    compact,
    stacked,
    contentWidth,
    mapX,
    mapWidth,
    mapHeight,
    panelX,
    panelY,
    panelWidth: stacked ? contentWidth : Math.max(1, contentWidth - mapWidth - gap),
    panelHeight: Math.max(0, bodyTop + bodyHeight - panelY)
  };
}
