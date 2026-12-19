export interface MinimapTopRightToolbarLayout {
  readonly chat: { readonly x: number; readonly y: number; readonly scale: number };
  readonly signal: { readonly x: number; readonly y: number; readonly scale: number };
  readonly flatView: { readonly x: number; readonly y: number; readonly scale: number };
}

const BASE_RIGHT_OFFSET = 60;
const BASE_SLOT_STEP = 62;

/**
 * Computes right-to-left top-edge positions for the minimap toolbar buttons (`Chat`, `Signal`, `Flat`).
 * When `Chat` or `Signal` is hidden (for example in skirmish, campaign, or spectator view), remaining
 * buttons slide into the vacated rightmost slots so no awkward empty gaps remain.
 */
export function computeMinimapTopRightToolbarPositions(input: {
  /** Right edge X coordinate of the minimap container in HUD screen coordinates. */
  readonly minimapRight: number;
  /** Top Y coordinate for the minimap top-right toolbar row. */
  readonly topY: number;
  /** Scale factor applied to each toolbar button. */
  readonly scale: number;
  /** Whether the multiplayer chat button is visible. */
  readonly showChat: boolean;
  /** Whether the minimap signal button is visible. */
  readonly showSignal: boolean;
  /** Whether the flattened-view toggle button is visible. */
  readonly showFlatView: boolean;
}): MinimapTopRightToolbarLayout {
  const rightOffset = Math.round(BASE_RIGHT_OFFSET * input.scale);
  const slotStep = Math.round(BASE_SLOT_STEP * input.scale);

  let nextSlot = 0;
  const takeSlotX = (visible: boolean, fallbackSlot: number): number => {
    const slot = visible ? nextSlot++ : fallbackSlot;
    return input.minimapRight - rightOffset - slot * slotStep;
  };

  const chatX = takeSlotX(input.showChat, 0);
  const signalX = takeSlotX(input.showSignal, 1);
  const flatViewX = takeSlotX(input.showFlatView, nextSlot);

  return {
    chat: { x: chatX, y: input.topY, scale: input.scale },
    signal: { x: signalX, y: input.topY, scale: input.scale },
    flatView: { x: flatViewX, y: input.topY, scale: input.scale }
  };
}
