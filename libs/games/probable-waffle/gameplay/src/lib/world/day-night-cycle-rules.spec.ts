import { FactionType, ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import {
  computeDayNightDamageMultiplier,
  computeEffectiveVisionRange,
  computeRestingHealPerSecond,
  DAY_NIGHT_SLEEPING_AGGRO_RANGE,
  getDayNightPhaseSummary,
  getLightPoolRadiusTiles,
  isDiurnalSleepMob,
  isDiurnalSleepWildlife,
  isNocturnalMob,
  isNocturnalWildlife,
  resolveDayNightPhase,
  resolveNormalizedCycleTime
} from "./day-night-cycle-rules";

describe("day-night-cycle-rules", () => {
  describe("resolveDayNightPhase", () => {
    it("maps midnight, dawn, midday, and dusk into discrete phases", () => {
      expect(resolveDayNightPhase(0)).toBe("night");
      expect(resolveDayNightPhase(0.17)).toBe("night");
      expect(resolveDayNightPhase(0.2)).toBe("dawn");
      expect(resolveDayNightPhase(0.5)).toBe("day");
      expect(resolveDayNightPhase(0.75)).toBe("dusk");
      expect(resolveDayNightPhase(0.9)).toBe("night");
      expect(resolveDayNightPhase(1.5)).toBe("day");
    });
  });

  describe("resolveNormalizedCycleTime", () => {
    it("respects standard, always-day, and always-night modes", () => {
      expect(resolveNormalizedCycleTime(150_000, 300_000, 0, "standard")).toBeCloseTo(0.5);
      expect(resolveNormalizedCycleTime(0, 300_000, 0, "always-day")).toBe(0.5);
      expect(resolveNormalizedCycleTime(150_000, 300_000, 0.5, "always-night")).toBe(0);
    });
  });

  describe("actor classification", () => {
    it("classifies light pools, diurnal sleepers, and nocturnal actors", () => {
      expect(getLightPoolRadiusTiles(ObjectNames.Sandhold)).toBeGreaterThan(0);
      expect(getLightPoolRadiusTiles(ObjectNames.GoblinFire)).toBeGreaterThan(0);
      expect(isDiurnalSleepMob(ObjectNames.OrcWarrior)).toBe(true);
      expect(isDiurnalSleepWildlife(ObjectNames.Deer)).toBe(true);
      expect(isNocturnalWildlife(ObjectNames.Wolf)).toBe(true);
      expect(isNocturnalMob(ObjectNames.SkeletonMelee)).toBe(true);
    });
  });

  describe("computeEffectiveVisionRange", () => {
    it("reduces standard ground unit vision at night unless exempt or in a light pool", () => {
      expect(
        computeEffectiveVisionRange({
          baseRange: 8,
          phase: "night",
          objectName: ObjectNames.TivaraMacemanMale,
          factionType: FactionType.Tivara,
          asymmetryProfile: "skirmish",
          isSleeping: false,
          inLightPool: false
        })
      ).toBe(6);

      expect(
        computeEffectiveVisionRange({
          baseRange: 8,
          phase: "night",
          objectName: ObjectNames.TivaraMacemanMale,
          factionType: FactionType.Tivara,
          asymmetryProfile: "skirmish",
          isSleeping: false,
          inLightPool: true
        })
      ).toBe(8);

      expect(
        computeEffectiveVisionRange({
          baseRange: 10,
          phase: "night",
          objectName: ObjectNames.WatchTower,
          factionType: FactionType.Tivara,
          asymmetryProfile: "skirmish",
          isSleeping: false,
          inLightPool: false
        })
      ).toBe(10);

      expect(
        computeEffectiveVisionRange({
          baseRange: 10,
          phase: "night",
          objectName: ObjectNames.SkaduweeOwl,
          factionType: FactionType.Skaduwee,
          asymmetryProfile: "skirmish",
          isSleeping: false,
          inLightPool: false
        })
      ).toBe(10);
    });

    it("shrinks sleeping diurnal mob aggro range and boosts nocturnal mobs at night", () => {
      expect(
        computeEffectiveVisionRange({
          baseRange: 9,
          phase: "night",
          objectName: ObjectNames.OrcWarrior,
          asymmetryProfile: "skirmish",
          isSleeping: true,
          inLightPool: false
        })
      ).toBe(DAY_NIGHT_SLEEPING_AGGRO_RANGE);

      expect(
        computeEffectiveVisionRange({
          baseRange: 8,
          phase: "night",
          objectName: ObjectNames.SkeletonMelee,
          asymmetryProfile: "skirmish",
          isSleeping: false,
          inLightPool: false
        })
      ).toBe(10);
    });

    it("keeps skirmish faction vision identical while differentiating campaign mode", () => {
      const skirmishTivara = computeEffectiveVisionRange({
        baseRange: 8,
        phase: "night",
        objectName: ObjectNames.TivaraMacemanMale,
        factionType: FactionType.Tivara,
        asymmetryProfile: "skirmish",
        isSleeping: false,
        inLightPool: false
      });
      const skirmishSkaduwee = computeEffectiveVisionRange({
        baseRange: 8,
        phase: "night",
        objectName: ObjectNames.SkaduweeWarriorMale,
        factionType: FactionType.Skaduwee,
        asymmetryProfile: "skirmish",
        isSleeping: false,
        inLightPool: false
      });
      expect(skirmishTivara).toBe(skirmishSkaduwee);

      expect(
        computeEffectiveVisionRange({
          baseRange: 8,
          phase: "night",
          objectName: ObjectNames.SkaduweeWarriorMale,
          factionType: FactionType.Skaduwee,
          asymmetryProfile: "campaign",
          isSleeping: false,
          inLightPool: false
        })
      ).toBe(7);

      expect(
        computeEffectiveVisionRange({
          baseRange: 8,
          phase: "day",
          objectName: ObjectNames.TivaraMacemanMale,
          factionType: FactionType.Tivara,
          asymmetryProfile: "campaign",
          isSleeping: false,
          inLightPool: false
        })
      ).toBe(9);
    });
  });

  describe("computeDayNightDamageMultiplier", () => {
    it("keeps competitive skirmish faction damage symmetric at 1.0", () => {
      expect(
        computeDayNightDamageMultiplier({
          phase: "day",
          objectName: ObjectNames.TivaraMacemanMale,
          factionType: FactionType.Tivara,
          asymmetryProfile: "skirmish"
        })
      ).toBe(1);

      expect(
        computeDayNightDamageMultiplier({
          phase: "night",
          objectName: ObjectNames.SkaduweeWarriorMale,
          factionType: FactionType.Skaduwee,
          asymmetryProfile: "skirmish"
        })
      ).toBe(1);
    });

    it("empowers nocturnal mobs at night and faction identity in campaign mode", () => {
      expect(
        computeDayNightDamageMultiplier({
          phase: "night",
          objectName: ObjectNames.Banshee,
          asymmetryProfile: "skirmish"
        })
      ).toBe(1.15);

      expect(
        computeDayNightDamageMultiplier({
          phase: "day",
          objectName: ObjectNames.TivaraMacemanMale,
          factionType: FactionType.Tivara,
          asymmetryProfile: "campaign"
        })
      ).toBe(1.12);

      expect(
        computeDayNightDamageMultiplier({
          phase: "night",
          objectName: ObjectNames.SkaduweeWarriorMale,
          factionType: FactionType.Skaduwee,
          asymmetryProfile: "campaign"
        })
      ).toBe(1.12);
    });
  });

  describe("computeRestingHealPerSecond", () => {
    it("heals idle units near support structures at night and never when active or isolated", () => {
      expect(
        computeRestingHealPerSecond({
          phase: "night",
          factionType: FactionType.Tivara,
          asymmetryProfile: "skirmish",
          nearSupportStructure: true,
          isIdle: true
        })
      ).toBe(2);

      expect(
        computeRestingHealPerSecond({
          phase: "night",
          factionType: FactionType.Tivara,
          asymmetryProfile: "skirmish",
          nearSupportStructure: true,
          isIdle: false
        })
      ).toBe(0);

      expect(
        computeRestingHealPerSecond({
          phase: "night",
          factionType: FactionType.Skaduwee,
          asymmetryProfile: "campaign",
          nearSupportStructure: true,
          isIdle: true
        })
      ).toBe(3);
    });
  });

  describe("getDayNightPhaseSummary", () => {
    it("returns readable labels and mode-appropriate tooltips", () => {
      expect(getDayNightPhaseSummary("night", "skirmish").label).toBe("Night");
      expect(getDayNightPhaseSummary("night", "campaign").tooltip).toContain("Skaduwee");
      expect(getDayNightPhaseSummary("day", "campaign").tooltip).toContain("Tivara");
    });
  });
});
