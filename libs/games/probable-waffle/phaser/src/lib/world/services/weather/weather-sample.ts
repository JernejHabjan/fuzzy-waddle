import type { WeatherKind } from "./weather-profile";

/** Intensity and edge fade for one sampled weather effect. */
export type WeatherSample = {
  kind: WeatherKind;
  intensity: number;
  zoneOpacity: (x: number, y: number) => number;
};
