import { environment } from "@fuzzy-waddle/environments/environment";
import { isTauri } from "@fuzzy-waddle/platform-game-host/tauri";

export type HomeScreenBackground = "ashfall" | "constellation";
export type WeatherQuality = "off" | "reduced" | "full";
export type WeatherPreview = "scheduled" | "zones" | "peak" | "peak-and-zones";

export class GameSettings {
  lockToScreen: boolean;
  enabledMouseCornerMovement: boolean;
  enableSceneLightingEffects: boolean;
  homeScreenBackground: HomeScreenBackground;
  weatherQuality: WeatherQuality = "full";
  weatherPreview: WeatherPreview = "scheduled";

  constructor() {
    // lockToScreen is disabled by default as it may be annoying for players in a browser environment
    // Note that there's also a jump when lock is disabled, which may cause discomfort to some players
    this.lockToScreen = false;
    // In Tauri the whole window is the game canvas, so edge-scroll is always desirable
    this.enabledMouseCornerMovement = isTauri();
    this.enableSceneLightingEffects = environment.production;
    this.homeScreenBackground = "ashfall";
  }

  init() {
    const fromLocalStorage = GameSettings.loadFromLocalStorage();
    this.lockToScreen = fromLocalStorage.lockToScreen;
    this.enabledMouseCornerMovement = fromLocalStorage.enabledMouseCornerMovement;
    this.enableSceneLightingEffects = fromLocalStorage.enableSceneLightingEffects;
    this.homeScreenBackground = fromLocalStorage.homeScreenBackground;
    this.weatherQuality = fromLocalStorage.weatherQuality;
    this.weatherPreview = fromLocalStorage.weatherPreview;
  }

  saveToLocalStorage() {
    const settingsToSaveJSON = JSON.stringify(this);
    localStorage.setItem("probable-waffle-game-settings", settingsToSaveJSON);
  }

  static loadFromLocalStorage() {
    const defaults = new GameSettings();
    const savedSettingsJSON = localStorage.getItem("probable-waffle-game-settings");
    if (savedSettingsJSON) {
      const parsedSettings = JSON.parse(savedSettingsJSON) as Partial<GameSettings>;
      const settings = new GameSettings();
      settings.lockToScreen = parsedSettings.lockToScreen ?? defaults.lockToScreen;
      settings.enabledMouseCornerMovement =
        parsedSettings.enabledMouseCornerMovement ?? defaults.enabledMouseCornerMovement;
      settings.enableSceneLightingEffects =
        parsedSettings.enableSceneLightingEffects ?? defaults.enableSceneLightingEffects;
      settings.homeScreenBackground =
        parsedSettings.homeScreenBackground === "constellation" ? "constellation" : defaults.homeScreenBackground;
      settings.weatherQuality =
        parsedSettings.weatherQuality === "off" || parsedSettings.weatherQuality === "reduced"
          ? parsedSettings.weatherQuality
          : defaults.weatherQuality;
      const preview = parsedSettings.weatherPreview;
      if (!environment.production && (preview === "zones" || preview === "peak" || preview === "peak-and-zones")) {
        settings.weatherPreview = preview;
      }
      return settings;
    }
    return defaults;
  }
}
