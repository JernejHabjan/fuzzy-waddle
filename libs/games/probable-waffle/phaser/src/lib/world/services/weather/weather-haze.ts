import type { WeatherParticles } from "./weather-particles";
import type { WeatherSample } from "./weather-sample";

export function emitWeatherHaze(
  particles: WeatherParticles,
  sample: WeatherSample,
  x: number,
  y: number,
  wind: number
): void {
  if ((sample.kind !== "blizzard" && sample.kind !== "sandstorm") || sample.intensity < 0.3) return;
  const dust = sample.kind === "sandstorm";
  particles.spawn("haze", {
    frame: "haze",
    x,
    y,
    vx: (dust ? 24 : 12) + wind * 9,
    vy: -4,
    lifespan: 1.5 + Math.random() * 0.8,
    alpha: dust ? 0.34 : 0.2,
    scale: 5 + Math.random() * 3,
    tint: dust ? 0xb77b44 : 0xc5d7e3,
    zoneOpacity: sample.zoneOpacity
  });
}
