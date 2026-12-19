import type { WeatherParticles } from "./weather-particles";

export function emitWeatherImpact(
  particles: WeatherParticles,
  x: number,
  y: number,
  surface: "water" | "land" | undefined,
  isVisible: () => boolean
): void {
  if (!surface || !isVisible()) return;
  const water = surface === "water";
  particles.spawn("surface", {
    frame: water ? "ring" : "splash",
    x,
    y,
    lifespan: water ? 0.43 + Math.random() * 0.22 : 0.16,
    alpha: water ? 0.59 : 0.46,
    scale: water ? 0.27 : 0.6,
    endScale: water ? 0.72 : 0.84,
    isVisible
  });
}
