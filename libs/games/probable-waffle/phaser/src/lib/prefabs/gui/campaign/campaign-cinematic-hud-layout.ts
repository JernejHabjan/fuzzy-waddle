const CINEMATIC_BASE_WIDTH = 1280;
const CINEMATIC_BASE_HEIGHT = 720;
const CINEMATIC_TOP_BAR_HEIGHT = 86;
const CINEMATIC_BOTTOM_BAR_HEIGHT = 132;
const CINEMATIC_MIN_SCALE = 0.5;

/** Local-space rectangle positioned inside the scaled {@link CampaignCinematicHud} container. */
export interface CampaignCinematicLocalRect {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

/** Container transform and full-bleed viewport bounds for {@link CampaignCinematicHud}. */
export interface CampaignCinematicHudLayout {
  readonly scale: number;
  readonly containerX: number;
  readonly containerY: number;
  /** Top letterbox bar anchored with origin (0, 0) to the top-left of the viewport. */
  readonly topBar: CampaignCinematicLocalRect;
  /** Bottom letterbox bar anchored with origin (0, 1) to the bottom-left of the viewport. */
  readonly bottomBar: CampaignCinematicLocalRect;
  /** Full-viewport backdrop centered inside the dialogue log panel. */
  readonly logOverlay: {
    readonly width: number;
    readonly height: number;
  };
}

/**
 * Computes the centered 16:9 safe-area scale for cinematic text/subtitles while stretching
 * letterbox bars and modal backdrops across the full viewport on any aspect ratio.
 */
export function computeCampaignCinematicHudLayout(
  viewportWidth: number,
  viewportHeight: number
): CampaignCinematicHudLayout {
  const safeWidth = Math.max(1, viewportWidth);
  const safeHeight = Math.max(1, viewportHeight);
  const scale = Math.max(
    CINEMATIC_MIN_SCALE,
    Math.min(safeWidth / CINEMATIC_BASE_WIDTH, safeHeight / CINEMATIC_BASE_HEIGHT)
  );
  const containerX = (safeWidth - CINEMATIC_BASE_WIDTH * scale) / 2;
  const containerY = (safeHeight - CINEMATIC_BASE_HEIGHT * scale) / 2;
  const localLeft = -containerX / scale;
  const localTop = -containerY / scale;
  const localWidth = safeWidth / scale;
  const localHeight = safeHeight / scale;
  const localBottom = localTop + localHeight;

  return {
    scale,
    containerX,
    containerY,
    topBar: {
      x: localLeft,
      y: localTop,
      width: localWidth,
      height: Math.max(CINEMATIC_TOP_BAR_HEIGHT, CINEMATIC_TOP_BAR_HEIGHT - localTop)
    },
    bottomBar: {
      x: localLeft,
      y: localBottom,
      width: localWidth,
      height: Math.max(CINEMATIC_BOTTOM_BAR_HEIGHT, CINEMATIC_BOTTOM_BAR_HEIGHT + (localBottom - CINEMATIC_BASE_HEIGHT))
    },
    logOverlay: {
      width: localWidth,
      height: localHeight
    }
  };
}
