import Phaser from "phaser";
import EditorWeatherArea from "../../scenes/editor-components/EditorWeatherArea";
import type { WeatherKind, WeatherRegion } from "./weather-profile";

const weatherKinds = new Set<string>(["rain", "snow", "blizzard", "sandstorm", "ash"]);

function isWeatherKind(value: string): value is WeatherKind {
  return weatherKinds.has(value);
}

/** Snapshot native editor polygons in overlap priority order after the scene has configured them. */
export function readWeatherAreas(objects: readonly Phaser.GameObjects.GameObject[]): WeatherRegion[] {
  const areas = objects.flatMap((object) => {
    if (!(object instanceof Phaser.GameObjects.Polygon)) return [];
    const area = EditorWeatherArea.getComponent(object);
    if (!area) return [];
    const id = area.areaId.trim();
    const polygon = area.worldPolygon();
    const windowSeconds = area.windowSeconds;
    const minimum = area.minimumDurationSeconds;
    const maximum = area.maximumDurationSeconds;
    if (
      !id ||
      polygon.length < 3 ||
      polygon.some(([x, y]) => !Number.isFinite(x) || !Number.isFinite(y)) ||
      !isWeatherKind(area.weather) ||
      ![windowSeconds, minimum, maximum, area.intensity, area.baselineIntensity, area.priority, area.blendPixels].every(
        Number.isFinite
      ) ||
      minimum <= 0 ||
      maximum < minimum ||
      windowSeconds < maximum
    ) {
      console.warn("Skipping invalid weather area", id);
      return [];
    }
    const region: WeatherRegion = {
      id,
      polygon,
      blendPixels: Math.max(0, area.blendPixels),
      outlineColor: object.fillColor,
      event: {
        kind: area.weather,
        intensity: Phaser.Math.Clamp(area.intensity, 0, 1),
        windowSeconds,
        durationSeconds: [minimum, maximum]
      },
      baseline: isWeatherKind(area.baselineWeather)
        ? { kind: area.baselineWeather, intensity: Phaser.Math.Clamp(area.baselineIntensity, 0, 1) }
        : undefined
    };
    return [{ region, priority: area.priority }];
  });
  return areas.sort((left, right) => right.priority - left.priority).map(({ region }) => region);
}
