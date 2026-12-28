import type { WeatherParticles } from "./weather-particles";
import type { WeatherSample } from "./weather-sample";

/** Emphasizes peak storm harshness while keeping low-intensity baseline weather gentle. */
export function weatherStormSeverity(intensity: number): number {
  return Math.max(0, Math.min(1, intensity)) ** 1.5;
}

export function emitWeatherAir(
  particles: WeatherParticles,
  sample: WeatherSample,
  x: number,
  y: number,
  wind: number,
  full: boolean,
  onImpact: (x: number, y: number) => void
): void {
  const severity = weatherStormSeverity(sample.intensity);
  if (sample.kind === "rain") {
    const near = full && Math.random() < 0.25 + severity * 0.25;
    const lifespan = ((near ? 0.16 : 0.24) + Math.random() * 0.11) * (1 - severity * 0.15);
    const vx = wind * (72 + severity * 68);
    const vy = (near ? 580 : 410) * (1 + severity * 0.45);
    particles.spawn("air", {
      frame: "rain",
      x: x - vx * lifespan,
      y: y - vy * lifespan,
      vx,
      vy,
      lifespan,
      rotation: -Math.atan2(vx, vy),
      scale: (near ? 1.08 : 0.68) * (1 + severity * 0.3),
      alpha: Math.min(0.84, (near ? 0.53 : 0.32) + severity * (near ? 0.24 : 0.18)),
      onLand: Math.random() < (full ? 0.3 + severity * 0.28 : 0.18 + severity * 0.14) ? onImpact : undefined
    });
    return;
  }
  const blizzard = sample.kind === "blizzard";
  const dust = sample.kind === "sandstorm";
  const ash = sample.kind === "ash";
  const lifespan = (blizzard || dust ? 0.7 + Math.random() * 1.05 : 0.9 + Math.random() * 1.45) * (1 - severity * 0.22);
  const vx = blizzard
    ? wind * (42 + severity * 68) + severity * 95
    : dust
      ? wind * (40 + severity * 65) + 44 + severity * 110
      : wind * (12 + severity * (ash ? 26 : 18));
  const vy = ash ? -12 - severity * 16 : dust ? 4 + severity * 14 : blizzard ? 36 + severity * 44 : 22 + severity * 16;
  const baseScale = dust ? 0.85 + Math.random() * (full ? 0.55 : 0.25) : 0.42 + Math.random() * (full ? 0.68 : 0.38);
  const scale = baseScale * (1 + severity * (dust ? 0.4 : blizzard ? 0.35 : 0.28));
  const emberChance = 0.09 + severity * 0.16;
  const alpha = dust
    ? Math.min(0.82, 0.48 + severity * 0.28)
    : Math.min(0.88, 0.57 + severity * (blizzard ? 0.26 : 0.22));
  particles.spawn("air", {
    frame: ash ? (Math.random() < emberChance ? "ember" : "ash") : dust ? "grit" : "flake",
    x: x - vx * lifespan * 0.5,
    y: y - vy * lifespan * 0.5,
    vx,
    vy,
    lifespan,
    alpha,
    scale,
    sway: dust ? 1 : (5 + Math.random() * 6) * (1 + severity * 0.4),
    zoneOpacity: sample.zoneOpacity
  });
}
