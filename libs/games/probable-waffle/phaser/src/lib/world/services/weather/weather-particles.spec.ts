import { weatherParticleOpacity } from "./weather-particles";

describe("weather particle opacity", () => {
  it.each(["air", "haze"] as const)("fades %s in from the first rendered frame", (band) => {
    expect(weatherParticleOpacity(band, 0)).toBe(0);
    expect(weatherParticleOpacity(band, 0.02)).toBeLessThan(weatherParticleOpacity(band, 0.25));
  });

  it("shows surface impacts immediately", () => {
    expect(weatherParticleOpacity("surface", 0)).toBe(1);
  });
});
