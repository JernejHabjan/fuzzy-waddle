/** Inputs that determine authoritative non-cinematic HUD visibility in {@link HudProbableWaffle}. */
export interface HudVisibilityContext {
  /** Whether full-HUD campaign cinematic suppression is active. */
  readonly campaignUiSuppressed: boolean;
  /** Whether the local player is in spectator or post-defeat observer view. */
  readonly isObserverView: boolean;
  /** Whether the active scenario resource HUD policy has at least one visible counter. */
  readonly hasVisibleResources: boolean;
  /** Current viewport width in CSS/canvas pixels. */
  readonly sceneWidth: number;
  /** Viewport width threshold above which desktop-only actor panels appear. */
  readonly actorInfoSmallScreenBreakpoint: number;
  /** Viewport width threshold above which the minimap column appears. */
  readonly minimapHideBreakpoint: number;
  /** Whether the build is running in production mode (hides debug controls). */
  readonly isProduction: boolean;
  /** Whether the optional navigation debug toggle is enabled. */
  readonly enabledNavigationDebugToggle: boolean;
  /** Whether the active game instance type supports local game speed controls. */
  readonly isSinglePlayerSpeedSupported: boolean;
  /** Whether multiplayer chat controls are available for the active match. */
  readonly isChatSupported: boolean;
  /** Whether campaign objective UI has been initialized for this match. */
  readonly hasCampaignObjectives: boolean;
}

/** Resolved visibility flags for every non-cinematic HUD surface managed by {@link HudProbableWaffle}. */
export interface HudVisibilityState {
  /** Whether the speed modifier occupies vertical layout space when HUD UI is unsuppressed. */
  readonly layoutGameSpeedModifierVisible: boolean;
  /** Visibility applied directly to each HUD container/control. */
  readonly elements: {
    readonly actorActions: boolean;
    readonly actorInfo: boolean;
    readonly minimap: boolean;
    readonly gameActions: boolean;
    readonly resources: boolean;
    readonly aiControllerDebugPanel: boolean;
    readonly navigationDebugToggle: boolean;
    readonly gameSpeedModifier: boolean;
    readonly hudMessages: boolean;
    readonly groupContainer: boolean;
    readonly idleWorkersButton: boolean;
    readonly chatButton: boolean;
    readonly campaignObjectives: boolean;
  };
  /** Whether self-updating overlays (day/night clock, chat toasts) must stay hidden. */
  readonly suppressDynamicOverlays: boolean;
}

/**
 * Resolves authoritative visibility for every non-cinematic HUD surface from current layout,
 * observer mode, scenario policy, and cinematic suppression state. Keeping this as one pure
 * computation prevents startup/resize ordering from re-showing suppressed or policy-hidden UI.
 */
export function resolveHudElementVisibility(context: HudVisibilityContext): HudVisibilityState {
  const showDesktopActorPanels = context.sceneWidth > context.actorInfoSmallScreenBreakpoint;
  const showMinimapColumn = context.sceneWidth > context.minimapHideBreakpoint;
  const baseGameSpeedModifier = !context.isObserverView && context.isSinglePlayerSpeedSupported && showMinimapColumn;

  if (context.campaignUiSuppressed) {
    return {
      layoutGameSpeedModifierVisible: baseGameSpeedModifier,
      elements: {
        actorActions: false,
        actorInfo: false,
        minimap: false,
        gameActions: false,
        resources: false,
        aiControllerDebugPanel: false,
        navigationDebugToggle: false,
        gameSpeedModifier: false,
        hudMessages: false,
        groupContainer: false,
        idleWorkersButton: false,
        chatButton: false,
        campaignObjectives: false
      },
      suppressDynamicOverlays: true
    };
  }

  return {
    layoutGameSpeedModifierVisible: baseGameSpeedModifier,
    elements: {
      actorActions: !context.isObserverView,
      actorInfo: showDesktopActorPanels,
      minimap: showMinimapColumn,
      gameActions: true,
      resources: !context.isObserverView && context.hasVisibleResources,
      aiControllerDebugPanel: !context.isProduction && !context.isObserverView,
      navigationDebugToggle: !context.isProduction && context.enabledNavigationDebugToggle,
      gameSpeedModifier: baseGameSpeedModifier,
      hudMessages: true,
      groupContainer: !context.isObserverView && showDesktopActorPanels,
      idleWorkersButton: !context.isObserverView && showMinimapColumn,
      chatButton: context.isChatSupported && showMinimapColumn,
      campaignObjectives: context.hasCampaignObjectives
    },
    suppressDynamicOverlays: false
  };
}
