import { TestBed } from "@angular/core/testing";
import { ActorPhysicalType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/components/actor-physical-type";
import { HIGH_GROUND_THRESHOLD } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/high-ground-constants";
import { SpellType } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/combat/spell-type";
import { FactionType, ObjectNames, ResearchType } from "@fuzzy-waddle/probable-waffle-protocol";
import { LearnCatalogService } from "./learn-catalog.service";

describe("LearnCatalogService", () => {
  let service: LearnCatalogService;

  beforeEach(() => {
    TestBed.configureTestingModule({});
    service = TestBed.inject(LearnCatalogService);
  });

  it("derives both playable factions with main halls, units, buildings, and tech trees", () => {
    const catalog = service.getCatalog();

    expect(catalog.factions.map((f) => f.factionType)).toEqual([FactionType.Tivara, FactionType.Skaduwee]);

    const tivara = service.getFaction(FactionType.Tivara);
    const skaduwee = service.getFaction(FactionType.Skaduwee);

    expect(tivara?.mainBuildingId).toBe(ObjectNames.Sandhold);
    expect(tivara?.workerId).toBe(ObjectNames.TivaraWorker);
    expect(tivara?.unitIds).toContain(ObjectNames.TivaraMacemanMale);
    expect(tivara?.unitIds).toContain(ObjectNames.TivaraSlingshotFemale);
    expect(tivara?.buildingIds).toContain(ObjectNames.AnkGuard);
    expect(tivara?.buildingIds).toContain(ObjectNames.Temple);
    expect(tivara?.techTreeTiers.length).toBeGreaterThanOrEqual(2);

    expect(skaduwee?.mainBuildingId).toBe(ObjectNames.FrostForge);
    expect(skaduwee?.workerId).toBe(ObjectNames.SkaduweeWorker);
    expect(skaduwee?.unitIds).toContain(ObjectNames.SkaduweeOwl);
    expect(skaduwee?.unitIds).toContain(ObjectNames.SkaduweeMagicianFemale);
    expect(skaduwee?.buildingIds).toContain(ObjectNames.InfantryInn);
    expect(skaduwee?.buildingIds).toContain(ObjectNames.Owlery);
    expect(skaduwee?.buildingIds).toContain(ObjectNames.ThinIcePiranhasTrap);
  });

  it("derives multi-level unit overrides, spells, and upgrade deltas directly from definitions", () => {
    const mauler = service.getActor(ObjectNames.TivaraMacemanMale);
    expect(mauler).toBeDefined();
    expect(mauler?.name).toBe("Anubian Mauler");
    expect(mauler?.maxLevel).toBe(3);
    expect(mauler?.levels.map((l) => l.maxHealth)).toEqual([150, 200, 280]);
    expect(mauler?.levels.map((l) => l.attacks[0]?.damage)).toEqual([6, 8, 11]);
    expect(mauler?.upgradeIds).toContain(ResearchType.TivaraMacemanUpgradeLevel2);
    expect(mauler?.upgradeIds).toContain(ResearchType.TivaraMacemanUpgradeLevel3);

    const maulerElite = service.getUpgrade(ResearchType.TivaraMacemanUpgradeLevel2);
    expect(maulerElite?.statChanges).toEqual(expect.arrayContaining(["Health: 150 -> 200", "Damage: 6 -> 8"]));

    const commonBoat = service.getActor(ObjectNames.CommonBoat);
    expect(commonBoat?.levels.map((l) => l.containerCapacity)).toEqual([4, 6]);

    const umbramancer = service.getActor(ObjectNames.SkaduweeMagicianFemale);
    expect(umbramancer?.spellIds).toContain(SpellType.Snowstorm);
    const snowstorm = service.getSpell(SpellType.Snowstorm);
    expect(snowstorm?.requiresResearch).toBe(ResearchType.SnowstormSpell);
    expect(snowstorm?.researchedAtBuildingIds).toContain(ObjectNames.InfantryInn);
  });

  it("uses rank artwork for upgraded characters and siege units while preserving base roster portraits", () => {
    const banshee = service.getActor(ObjectNames.TivaraSlingshotFemale);
    const catapult = service.getActor(ObjectNames.Catapult);
    const ballista = service.getActor(ObjectNames.Ballista);

    expect(banshee?.sprite).toEqual({ atlasKey: "factions", frame: "character_icons/tivara/slingshot_female.png" });
    expect(banshee?.levels[1]?.sprite).toEqual({
      atlasKey: "factions",
      frame: "character_icons/tivara/slingshot_female_lvl2.png"
    });
    expect(banshee?.levels[2]?.sprite).toEqual({
      atlasKey: "factions",
      frame: "character_icons/tivara/slingshot_female_lvl3.png"
    });
    expect(catapult?.sprite?.frame).toBe("level1/move/s/0.png");
    expect(catapult?.levels[1]?.sprite).toEqual({ atlasKey: "siege_weapons_catapult", frame: "level2/move/s/0.png" });
    expect(ballista?.levels[1]?.sprite).toEqual({ atlasKey: "siege_weapons_ballista", frame: "level2/move/s/0.png" });
  });

  it("derives building production, research, placement rules, and special traits", () => {
    const ankGuard = service.getActor(ObjectNames.AnkGuard);
    expect(ankGuard?.kind).toBe("building");
    expect(ankGuard?.producesUnitIds).toContain(ObjectNames.TivaraMacemanMale);
    expect(ankGuard?.researchesUpgradeIds).toContain(ResearchType.FirestormSpell);
    expect(ankGuard?.unlocksActorIds).toContain(ObjectNames.Temple);

    const tivaraDock = service.getActor(ObjectNames.TivaraDock);
    expect(tivaraDock?.placementRule).toContain("Coastal");
    expect(tivaraDock?.producesUnitIds).toEqual(
      expect.arrayContaining([ObjectNames.CommonBoat, ObjectNames.VikingBoat])
    );

    const watchTower = service.getActor(ObjectNames.WatchTower);
    expect(watchTower?.physicalType).toBe(ActorPhysicalType.Structural);
    expect(watchTower?.attacks).toEqual([]);
    expect(watchTower?.navigableHeight).toBeGreaterThan(0);

    const tivara = service.getFaction(FactionType.Tivara)!;
    const stoneWallNode = tivara.techTreeTiers
      .flatMap((tier) => tier.nodes)
      .find((node) => node.buildingId === ObjectNames.Wall);
    expect(stoneWallNode?.tier).toBe(1);
    expect(stoneWallNode?.requiresAllOf).not.toContain(ObjectNames.WoodenWall);
  });

  it("derives meaningful combat matchups for flying, ranged, siege, and melee units", () => {
    const owl = service.getActor(ObjectNames.SkaduweeOwl);
    expect(owl?.movementDomain).toBe("flying");
    expect(owl?.strongAgainst.some((entry) => entry.summary.toLowerCase().includes("ground-only"))).toBe(true);
    expect(owl?.weakAgainst.some((entry) => entry.summary.toLowerCase().includes("anti-air"))).toBe(true);

    const catapult = service.getActor(ObjectNames.Catapult);
    expect(catapult?.unitRole).toBe("siege");
    expect(catapult?.strongAgainst.some((entry) => entry.summary.toLowerCase().includes("structures"))).toBe(true);
    expect(catapult?.weakAgainst.some((entry) => entry.reason.toLowerCase().includes("minimum range"))).toBe(true);
  });

  it("keeps all cross-referenced actor links valid and populates live mechanics constants", () => {
    const catalog = service.getCatalog();
    const allIds = new Set(Object.keys(catalog.actorsById));

    for (const actor of Object.values(catalog.actorsById)) {
      if (!actor) continue;
      for (const id of [
        ...actor.prerequisitesAllOf,
        ...actor.prerequisitesAnyOf.flat(),
        ...actor.producedByBuildingIds,
        ...actor.producesUnitIds,
        ...actor.constructsBuildingIds,
        ...actor.unlocksActorIds,
        ...actor.strongAgainst.flatMap((m) => m.targetActorIds),
        ...actor.weakAgainst.flatMap((m) => m.targetActorIds)
      ]) {
        expect(allIds.has(id)).toBe(true);
      }
    }

    const highGroundGuide = catalog.mechanics.find((article) => article.id === "high-ground-elevation");
    expect(highGroundGuide).toBeDefined();
    expect(highGroundGuide?.keyFacts.some((fact) => fact.value.includes(String(HIGH_GROUND_THRESHOLD)))).toBe(true);
    for (const article of catalog.mechanics) {
      for (const relatedId of article.relatedActorIds) {
        expect(allIds.has(relatedId)).toBe(true);
      }
    }
  });
});
