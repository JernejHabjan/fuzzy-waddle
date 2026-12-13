import type { WeatherParticles } from "./weather-particles";
import type { WeatherSample } from "./weather-sample";

export function emitWeatherAir(
  particles: WeatherParticles,
  sample: WeatherSample,
  x: number,
  y: number,
  wind: number,
  full: boolean,
  onImpact: (x: number, y: number) => void
): void {
  if (sample.kind === "rain") {
    const near = full && Math.random() < 0.3;
    const lifespan = (near ? 0.18 : 0.26) + Math.random() * 0.12;
    const vx = wind * 72;
    const vy = near ? 580 : 410;
    particles.spawn("air", {
      frame: "rain",
      x: x - vx * lifespan,
      y: y - vy * lifespan,
      vx,
      vy,
      lifespan,
      rotation: -Math.atan2(vx, vy),
      scale: near ? 1.08 : 0.68,
      alpha: near ? 0.53 : 0.32,
      onLand: Math.random() < (full ? 0.32 : 0.18) ? onImpact : undefined
    });
    return;
  }
  const blizzard = sample.kind === "blizzard";
  const dust = sample.kind === "sandstorm";
  const ash = sample.kind === "ash";
  const lifespan = 0.9 + Math.random() * 1.45;
  const vx = wind * (blizzard || dust ? 37 : 12) + (dust ? 44 : 0);
  const vy = ash ? -12 : dust ? 4 : blizzard ? 36 : 22;
  const scale = dust ? 0.85 + Math.random() * (full ? 0.55 : 0.25) : 0.42 + Math.random() * (full ? 0.68 : 0.38);
  particles.spawn("air", {
    frame: ash ? (Math.random() < 0.09 ? "ember" : "ash") : dust ? "grit" : "flake",
    x: x - vx * lifespan * 0.5,
    y: y - vy * lifespan * 0.5,
    vx,
    vy,
    lifespan,
    alpha: dust ? 0.48 : 0.57,
    scale,
    sway: dust ? 1 : 5 + Math.random() * 6,
    zoneOpacity: sample.zoneOpacity
  });
}
