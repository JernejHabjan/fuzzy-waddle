import { type WeatherRegion, weatherEventStrength, weatherRegionWeight } from "./weather-profile";

describe("regional weather", () => {
  const region: WeatherRegion = {
    id: "weather-test",
    polygon: [
      [0, 0],
      [200, 0],
      [200, 200],
      [0, 200]
    ],
    blendPixels: 40,
    outlineColor: 0xffffff,
    event: { kind: "blizzard", intensity: 1, windowSeconds: 360, durationSeconds: [30, 55] }
  };

  it("places the event inside its window and reconstructs its intensity directly", () => {
    const strength = (second: number) => weatherEventStrength(region, "river-52", second);
    const values = Array.from({ length: 360 }, (_, second) => strength(second));
    const first = values.findIndex((value) => value > 0);
    const last = values.findLastIndex((value) => value > 0);

    expect(first).toBeGreaterThanOrEqual(20);
    expect(last).toBeLessThan(340);
    expect(last - first).toBeGreaterThanOrEqual(28);
    expect(last - first).toBeLessThanOrEqual(55);
    expect(values).toContain(1);
    expect(strength(first + 3)).toBe(values[first + 3]);
    expect(strength(360)).toBe(0);
  });

  it("supports short authored events", () => {
    const short = { ...region, event: { ...region.event, windowSeconds: 8, durationSeconds: [6, 6] as const } };
    expect(weatherEventStrength(short, "test", 0)).toBe(0);
    expect(weatherEventStrength(short, "test", 4)).toBe(1);
    expect(weatherEventStrength(short, "test", 8)).toBe(0);
  });

  it("offsets schedules for different areas within the same match", () => {
    const values = (area: WeatherRegion) =>
      Array.from({ length: 360 }, (_, second) => weatherEventStrength(area, "river-52", second));
    expect(values(region)).not.toEqual(values({ ...region, id: "other-area" }));
  });

  it("fades across the edge of the authored polygon", () => {
    expect(weatherRegionWeight(region, 100, 100)).toBe(1);
    expect(weatherRegionWeight(region, 100, -20)).toBe(0);
    expect(weatherRegionWeight(region, 100, 0)).toBe(0.5);
  });
});
