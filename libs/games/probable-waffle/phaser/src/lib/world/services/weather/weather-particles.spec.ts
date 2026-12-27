import { emitWeatherAir, weatherStormSeverity } from "./weather-air";
import { emitWeatherHaze } from "./weather-haze";
import { weatherParticleOpacity, type WeatherParticles } from "./weather-particles";

describe("weather particle opacity", () => {
  it.each(["air", "haze"] as const)("fades %s in from the first rendered frame", (band) => {
    expect(weatherParticleOpacity(band, 0)).toBe(0);
    expect(weatherParticleOpacity(band, 0.02)).toBeLessThan(weatherParticleOpacity(band, 0.25));
  });

  it("shows surface impacts immediately", () => {
    expect(weatherParticleOpacity("surface", 0)).toBe(1);
  });
});

describe("peak weather intensity scaling", () => {
  it("keeps low intensity mild and ramps harshly toward peak", () => {
    expect(weatherStormSeverity(0)).toBe(0);
    expect(weatherStormSeverity(0.25)).toBeLessThan(0.15);
    expect(weatherStormSeverity(1)).toBe(1);
  });

  it("scales air particle velocity, alpha, and size up at peak storm intensity", () => {
    const spawned: Array<{ vx?: number; vy?: number; alpha: number; scale: number }> = [];
    const particles = {
      spawn: jest.fn((_band: string, config: { vx?: number; vy?: number; alpha: number; scale: number }) => {
        spawned.push(config);
      })
    } as unknown as WeatherParticles;

    const randomSpy = jest.spyOn(Math, "random").mockReturnValue(0.5);
    try {
      emitWeatherAir(
        particles,
        { kind: "blizzard", intensity: 0.2, zoneOpacity: () => 1 },
        100,
        100,
        2,
        true,
        jest.fn()
      );
      emitWeatherAir(particles, { kind: "blizzard", intensity: 1, zoneOpacity: () => 1 }, 100, 100, 2, true, jest.fn());
    } finally {
      randomSpy.mockRestore();
    }

    expect(spawned).toHaveLength(2);
    expect(spawned[1]!.vx!).toBeGreaterThan(spawned[0]!.vx! * 2);
    expect(spawned[1]!.alpha).toBeGreaterThan(spawned[0]!.alpha);
    expect(spawned[1]!.scale).toBeGreaterThan(spawned[0]!.scale);
  });

  it("emits denser haze at peak blizzard/sandstorm and adds peak ash/rain mist", () => {
    const spawned: Array<{ alpha: number; tint?: number }> = [];
    const particles = {
      spawn: jest.fn((_band: string, config: { alpha: number; tint?: number }) => {
        spawned.push(config);
      })
    } as unknown as WeatherParticles;

    emitWeatherHaze(particles, { kind: "rain", intensity: 0.3, zoneOpacity: () => 1 }, 10, 10, 1);
    expect(spawned).toHaveLength(0);

    emitWeatherHaze(particles, { kind: "rain", intensity: 0.9, zoneOpacity: () => 1 }, 10, 10, 1);
    emitWeatherHaze(particles, { kind: "ash", intensity: 0.9, zoneOpacity: () => 1 }, 10, 10, 1);
    emitWeatherHaze(particles, { kind: "sandstorm", intensity: 0.3, zoneOpacity: () => 1 }, 10, 10, 1);
    emitWeatherHaze(particles, { kind: "sandstorm", intensity: 1, zoneOpacity: () => 1 }, 10, 10, 1);

    expect(spawned).toHaveLength(4);
    expect(spawned[3]!.alpha).toBeGreaterThan(spawned[2]!.alpha);
  });
});
