import {
  isProbableWafflePlayerPreferences,
  sanitizeProbableWafflePlayerPreferences,
  type ProbableWafflePlayerPreferences
} from "./player-preferences";
import {
  ProbableWaffleTerrainVisibility,
  resolveProbableWaffleTerrainVisibility
} from "../game-instance/probable-waffle/game-mode";

const validPreferences: ProbableWafflePlayerPreferences = {
  version: 1,
  lockToScreen: false,
  enabledMouseCornerMovement: false,
  enableSceneLightingEffects: true,
  homeScreenBackground: "ashfall",
  automaticallySaveReplays: false,
  profanityFilter: true,
  showPing: false,
  showActionsPerMinute: false,
  showFps: false,
  showTimeElapsed: false,
  defaultCameraDistance: 1,
  maximumCameraDistance: 0.5,
  enableSubtitles: true,
  defaultSinglePlayerSpeed: "normal"
};

describe("isProbableWafflePlayerPreferences", () => {
  it("accepts a valid preference document and rejects malformed values", () => {
    expect(isProbableWafflePlayerPreferences(validPreferences)).toBe(true);
    expect(isProbableWafflePlayerPreferences({ version: 1, showFps: true })).toBe(false);
    expect(isProbableWafflePlayerPreferences(null)).toBe(false);
  });

  it("strips undeclared keys and clamps defaultCameraDistance within maximumCameraDistance", () => {
    const dirty = {
      ...validPreferences,
      defaultCameraDistance: 0.5 as const,
      maximumCameraDistance: 1 as const,
      weatherQuality: "reduced",
      extraUnknown: true
    };
    const sanitized = sanitizeProbableWafflePlayerPreferences(dirty);
    expect(sanitized).toEqual({
      ...validPreferences,
      defaultCameraDistance: 1,
      maximumCameraDistance: 1
    });
    expect("weatherQuality" in sanitized).toBe(false);
    expect("extraUnknown" in sanitized).toBe(false);
  });
});

describe("resolveProbableWaffleTerrainVisibility", () => {
  it("resolves default and undefined to MapExplored while preserving explicit modes", () => {
    expect(resolveProbableWaffleTerrainVisibility(undefined)).toBe(ProbableWaffleTerrainVisibility.MapExplored);
    expect(resolveProbableWaffleTerrainVisibility(ProbableWaffleTerrainVisibility.Default)).toBe(
      ProbableWaffleTerrainVisibility.MapExplored
    );
    expect(resolveProbableWaffleTerrainVisibility(ProbableWaffleTerrainVisibility.HideTerrain)).toBe(
      ProbableWaffleTerrainVisibility.HideTerrain
    );
    expect(resolveProbableWaffleTerrainVisibility(ProbableWaffleTerrainVisibility.AlwaysVisible)).toBe(
      ProbableWaffleTerrainVisibility.AlwaysVisible
    );
  });
});
