import { resolveHudElementVisibility, type HudVisibilityContext } from "./hud-visibility-state";

function createBaseContext(overrides: Partial<HudVisibilityContext> = {}): HudVisibilityContext {
  return {
    campaignUiSuppressed: false,
    isObserverView: false,
    hasVisibleResources: true,
    sceneWidth: 1600,
    actorInfoSmallScreenBreakpoint: 1200,
    minimapHideBreakpoint: 500,
    isProduction: false,
    enabledNavigationDebugToggle: true,
    isSinglePlayerSpeedSupported: true,
    isChatSupported: true,
    hasCampaignObjectives: true,
    ...overrides
  };
}

describe("resolveHudElementVisibility", () => {
  it("hides every non-cinematic HUD element and dynamic overlays while campaign UI is suppressed", () => {
    const result = resolveHudElementVisibility(createBaseContext({ campaignUiSuppressed: true }));

    expect(Object.values(result.elements).every((visible) => visible === false)).toBe(true);
    expect(result.suppressDynamicOverlays).toBe(true);
    expect(result.layoutGameSpeedModifierVisible).toBe(true);
  });

  it("keeps resources hidden after cinematics end when the scenario policy hides all resource counters", () => {
    const result = resolveHudElementVisibility(
      createBaseContext({
        campaignUiSuppressed: false,
        hasVisibleResources: false,
        isSinglePlayerSpeedSupported: false,
        isChatSupported: false
      })
    );

    expect(result.elements.resources).toBe(false);
    expect(result.elements.minimap).toBe(true);
    expect(result.elements.flatViewButton).toBe(true);
    expect(result.elements.actorActions).toBe(true);
    expect(result.elements.actorInfo).toBe(true);
    expect(result.elements.campaignObjectives).toBe(true);
    expect(result.elements.aiControllerDebugPanel).toBe(true);
    expect(result.suppressDynamicOverlays).toBe(false);
  });

  it("applies observer view restrictions while preserving minimap and game actions", () => {
    const result = resolveHudElementVisibility(
      createBaseContext({
        isObserverView: true,
        hasVisibleResources: true
      })
    );

    expect(result.elements.resources).toBe(false);
    expect(result.elements.actorActions).toBe(false);
    expect(result.elements.groupContainer).toBe(false);
    expect(result.elements.idleWorkersButton).toBe(false);
    expect(result.elements.gameSpeedModifier).toBe(false);
    expect(result.elements.aiControllerDebugPanel).toBe(false);
    expect(result.elements.minimap).toBe(true);
    expect(result.elements.flatViewButton).toBe(true);
    expect(result.elements.gameActions).toBe(true);
  });

  it("respects responsive breakpoints when unsuppressed", () => {
    const result = resolveHudElementVisibility(
      createBaseContext({
        sceneWidth: 480,
        isProduction: true
      })
    );

    expect(result.elements.minimap).toBe(false);
    expect(result.elements.actorInfo).toBe(false);
    expect(result.elements.groupContainer).toBe(false);
    expect(result.elements.idleWorkersButton).toBe(false);
    expect(result.elements.gameSpeedModifier).toBe(false);
    expect(result.elements.chatButton).toBe(false);
    expect(result.elements.flatViewButton).toBe(false);
    expect(result.elements.aiControllerDebugPanel).toBe(false);
    expect(result.elements.navigationDebugToggle).toBe(false);
    expect(result.elements.resources).toBe(true);
  });
});
