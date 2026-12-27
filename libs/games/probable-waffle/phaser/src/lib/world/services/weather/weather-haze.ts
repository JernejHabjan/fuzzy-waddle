import { weatherStormSeverity } from "./weather-air";
import type { WeatherParticles } from "./weather-particles";
import type { WeatherSample } from "./weather-sample";

export function emitWeatherHaze(
  particles: WeatherParticles,
  sample: WeatherSample,
  x: number,
  y: number,
  wind: number
): void {
  const { kind, intensity } = sample;
  if (kind === "snow") return;
  if ((kind === "blizzard" || kind === "sandstorm") && intensity < 0.25) return;
  if (kind === "ash" && intensity < 0.55) return;
  if (kind === "rain" && intensity < 0.65) return;

  const severity = weatherStormSeverity(intensity);
  const dust = kind === "sandstorm";
  const blizzard = kind === "blizzard";
  const ash = kind === "ash";

  const vx = dust ? 30 + severity * 55 + wind * 14 : blizzard ? 18 + severity * 42 + wind * 12 : wind * 10;
  const vy = ash ? -10 - severity * 8 : -4;
  const alpha = dust
    ? 0.28 + severity * 0.24
    : blizzard
      ? 0.18 + severity * 0.24
      : ash
        ? 0.12 + severity * 0.14
        : 0.1 + severity * 0.1;
  const scale = (dust ? 6 : blizzard ? 5.5 : 5) + severity * 3.5 + Math.random() * 3.5;
  const tint = dust ? 0xb77b44 : blizzard ? 0xc5d7e3 : ash ? 0x5c4a42 : 0x7c98ad;

  particles.spawn("haze", {
    frame: "haze",
    x,
    y,
    vx,
    vy,
    lifespan: (1.35 + Math.random() * 0.75) * (1 - severity * 0.15),
    alpha,
    scale,
    tint,
    zoneOpacity: sample.zoneOpacity
  });
}
