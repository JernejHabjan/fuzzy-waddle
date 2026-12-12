import { ObjectNames, ResearchType, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";
import { TechTreeService } from "../tech-tree.service";
import { getPwActorDefinition } from "../../../prefabs/definitions/actor-definitions";

describe("TechTree OR-prerequisites", () => {
  it("unlocks Field when either TivaraGranary or SkaduweeGranary is unlocked", () => {
    const service = new TechTreeService();
    expect(service.getPrerequisites(1, ObjectNames.Field).prereqs.objectNames.length).toBeGreaterThan(0);

    service.registerActorUnlock(1, ObjectNames.TivaraGranary);
    expect(service.getPrerequisites(1, ObjectNames.Field).prereqs.objectNames).toEqual([]);

    const service2 = new TechTreeService();
    service2.registerActorUnlock(2, ObjectNames.SkaduweeGranary);
    expect(service2.getPrerequisites(2, ObjectNames.Field).prereqs.objectNames).toEqual([]);
  });

  it("prefers the player's own faction building when reporting a missing OR-prerequisite", () => {
    const service = new TechTreeService();
    service.registerActorUnlock(2, ObjectNames.FrostForge);
    expect(service.getPrerequisites(2, ObjectNames.Field).prereqs.objectNames).toEqual([ObjectNames.SkaduweeGranary]);
  });

  it("unlocks CommonBoat and VikingBoat when either TivaraDock or SkaduweeDock is unlocked", () => {
    const tivaraTree = new TechTreeService();
    tivaraTree.registerActorUnlock(1, ObjectNames.TivaraDock);
    expect(tivaraTree.getPrerequisites(1, ObjectNames.CommonBoat).prereqs.objectNames).toEqual([]);
    expect(tivaraTree.getPrerequisites(1, ObjectNames.VikingBoat).prereqs.objectNames).toEqual([]);

    const skaduweeTree = new TechTreeService();
    skaduweeTree.registerActorUnlock(2, ObjectNames.SkaduweeDock);
    expect(skaduweeTree.getPrerequisites(2, ObjectNames.CommonBoat).prereqs.objectNames).toEqual([]);
    expect(skaduweeTree.getPrerequisites(2, ObjectNames.VikingBoat).prereqs.objectNames).toEqual([]);
  });

  it("DOMAIN-02 reads ship production from each faction dock rather than its main building", () => {
    for (const dock of [ObjectNames.TivaraDock, ObjectNames.SkaduweeDock]) {
      expect(getPwActorDefinition(dock, 1)?.components?.production?.availableProduceActors).toEqual(
        expect.arrayContaining([ObjectNames.CommonBoat, ObjectNames.VikingBoat])
      );
    }
    for (const main of [ObjectNames.Sandhold, ObjectNames.FrostForge]) {
      expect(getPwActorDefinition(main, 1)?.components?.production?.availableProduceActors).not.toContain(
        ObjectNames.VikingBoat
      );
    }
  });

  it("unlocks siege units when either TivaraSiegeWorkshop or SkaduweeSiegeWorkshop is unlocked", () => {
    const service = new TechTreeService();
    service.registerActorUnlock(1, ObjectNames.TivaraSiegeWorkshop);
    expect(service.getPrerequisites(1, ObjectNames.Catapult).prereqs.objectNames).toEqual([]);
    expect(service.getPrerequisites(1, ObjectNames.Ballista).prereqs.objectNames).toEqual([]);
    expect(service.getPrerequisites(1, ObjectNames.Cannon).prereqs.objectNames).toEqual([]);
  });

  it.each([ObjectNames.TivaraSiegeWorkshop, ObjectNames.SkaduweeSiegeWorkshop])(
    "%s can produce the Heavy Catapult and research both LPC siege upgrades",
    (workshop) => {
      const service = new TechTreeService();
      const upgrades = [ResearchType.CatapultUpgradeLevel2, ResearchType.BallistaUpgradeLevel2];
      service.registerActorUnlock(1, workshop);
      expect(service.getPrerequisites(1, ObjectNames.HeavyCatapult).prereqs.objectNames).toEqual([]);

      const definition = getPwActorDefinition(workshop, 1);
      expect(definition?.components?.production?.availableProduceActors).toContain(ObjectNames.HeavyCatapult);
      expect(definition?.components?.research?.availableResearch).toEqual(expect.arrayContaining(upgrades));
      for (const research of upgrades) service.registerResearchComplete(1, research);

      expect(service.getResearchedLevelForUnit(1, ObjectNames.Catapult)).toBe(2);
      expect(service.getResearchedLevelForUnit(1, ObjectNames.Ballista)).toBe(2);
      expect(service.getResearchedLevelForUnit(1, ObjectNames.HeavyCatapult)).toBe(1);
      expect(getPwActorDefinition(ObjectNames.Catapult, 2)?.components?.animatable?.animations).not.toEqual(
        getPwActorDefinition(ObjectNames.Catapult, 1)?.components?.animatable?.animations
      );
      expect(getPwActorDefinition(ObjectNames.Ballista, 2)?.components?.animatable?.animations).not.toEqual(
        getPwActorDefinition(ObjectNames.Ballista, 1)?.components?.animatable?.animations
      );
    }
  );
  it("trades cost and reload time for Heavy Catapult range and damage", () => {
    const standard = getPwActorDefinition(ObjectNames.Catapult, 2)?.components;
    const heavy = getPwActorDefinition(ObjectNames.HeavyCatapult, 1)?.components;
    const standardWeapon = standard?.attack?.attacks[0];
    const heavyWeapon = heavy?.attack?.attacks[0];

    expect(heavyWeapon?.weaponType).not.toEqual(standardWeapon?.weaponType);
    expect(heavyWeapon?.range).toBeGreaterThan(standardWeapon?.range ?? 0);
    expect(heavyWeapon?.damage).toBeGreaterThan(standardWeapon?.damage ?? 0);
    expect(heavyWeapon?.cooldown).toBeGreaterThan(standardWeapon?.cooldown ?? 0);
    expect(heavy?.productionCost?.resources?.[ResourceType.Wood]).toBeGreaterThan(
      standard?.productionCost?.resources?.[ResourceType.Wood] ?? 0
    );
    expect(heavy?.productionCost?.resources?.[ResourceType.Stone]).toBeGreaterThan(
      standard?.productionCost?.resources?.[ResourceType.Stone] ?? 0
    );
  });
});
