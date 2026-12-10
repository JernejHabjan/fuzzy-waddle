import { weatherEventStrength, weatherProfiles, weatherRegionWeight } from "./weather-profile";

describe("regional weather", () => {
  const [snow, west, south, dunes] = weatherProfiles["MapRiverCrossing"]!;

  it("places the event inside its window and reconstructs its intensity directly", () => {
    const region = snow!;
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

  it("offsets schedules for green pockets within the same match", () => {
    const values = (region: typeof west) =>
      Array.from({ length: 300 }, (_, second) => weatherEventStrength(region!, "river-52", second));
    expect(values(west)).not.toEqual(values(south));
  });

  it("places baseline climates in their map regions and fades across an edge", () => {
    expect(weatherRegionWeight(snow!, 45, 7)).toBe(1);
    expect(weatherRegionWeight(west!, 4, 25)).toBe(1);
    expect(weatherRegionWeight(south!, 41, 40)).toBe(1);
    expect(weatherRegionWeight(dunes!, 22, 23)).toBe(1);
    expect(weatherRegionWeight(west!, 45, 7)).toBe(0);
    expect(weatherRegionWeight(snow!, 45, -4)).toBe(0.5);
  });
});
