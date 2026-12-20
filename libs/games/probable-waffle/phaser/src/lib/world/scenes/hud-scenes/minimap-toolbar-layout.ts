/** Places visible minimap controls outside the frame using their scaled, rendered dimensions. */
export function computeMinimapToolbarPositions(input: {
  readonly frame: { readonly left: number; readonly right: number; readonly top: number };
  readonly left: readonly { readonly width: number; readonly height: number }[];
  readonly right: readonly { readonly width: number; readonly height: number }[];
}) {
  const gap = 6;
  const edgePadding = 6;
  const width = (items: typeof input.left) =>
    items.reduce((total, item) => total + item.width, 0) + Math.max(0, items.length - 1) * gap;
  const height = (items: typeof input.left) => Math.max(0, ...items.map((item) => item.height));
  const { left, right, frame } = input;
  const split =
    left.length > 0 &&
    right.length > 0 &&
    width(left) + width(right) + 2 * edgePadding + gap > frame.right - frame.left;
  const bottom = frame.top - gap;
  const leftBottom = split ? bottom - height(right) - gap : bottom;
  let leftX = frame.left + edgePadding;
  let rightX = frame.right - edgePadding;
  return {
    left: left.map((item) => {
      const x = leftX;
      leftX += item.width + gap;
      return { x, y: leftBottom - item.height };
    }),
    right: right.map((item) => {
      const x = rightX - item.width;
      rightX = x - gap;
      return { x, y: bottom - item.height };
    }),
    top: Math.min(
      left.length ? leftBottom - height(left) : frame.top,
      right.length ? bottom - height(right) : frame.top
    )
  };
}
