import type InfantryInn from "../../../prefabs/buildings/skaduwee/InfantryInn";
import type { WeatherParticles } from "./weather-particles";

export function emitWeatherRoofDrip(
  particles: WeatherParticles,
  building: InfantryInn,
  isVisible: () => boolean
): void {
  // These eave offsets are relative to the Infantry Inn's authored origin.
  const x = building.x + (Math.random() < 0.5 ? -35 : 22) * building.scaleX;
  const y = building.y - 47 * building.scaleY;
  particles.spawn("air", { frame: "rain", x, y, vy: 115, lifespan: 0.28, scale: 0.47, alpha: 0.7, isVisible });
}
