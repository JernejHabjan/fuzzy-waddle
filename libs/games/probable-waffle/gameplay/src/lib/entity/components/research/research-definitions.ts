import type { ResearchData } from "./research-data";
import { SpellType } from "../combat/spell-type";
import { ObjectNames, ResearchType, ResourceType } from "@fuzzy-waddle/probable-waffle-protocol";

export const researchDefinitions: Record<ResearchType, ResearchData> = {
  [ResearchType.SnowstormSpell]: {
    type: ResearchType.SnowstormSpell,
    name: "Snowstorm",
    description: "Unlocks the Snowstorm spell for Magicians",
    unlocksSpell: SpellType.Snowstorm,
    cost: { [ResourceType.Minerals]: 100, [ResourceType.Wood]: 50 },
    researchTime: 30000,
    icon: { key: "factions", frame: "spell_icons/snowstorm.png" }, // TODO(#951) Replace AI-generated placeholder icon
    requiredBuilding: ObjectNames.InfantryInn,
    refundFactor: 0.5
  },

  [ResearchType.FirestormSpell]: {
    type: ResearchType.FirestormSpell,
    name: "Firestorm",
    description: "Unlocks the Firestorm spell for Tivara slingshot units",
    unlocksSpell: SpellType.Firestorm,
    cost: { [ResourceType.Minerals]: 150, [ResourceType.Wood]: 75 },
    researchTime: 45000,
    icon: { key: "factions", frame: "spell_icons/firestorm.png" }, // TODO(#951) Replace AI-generated placeholder icon
    requiredBuilding: ObjectNames.AnkGuard,
    refundFactor: 0.5
  },

  [ResearchType.FrostNovaSpell]: {
    type: ResearchType.FrostNovaSpell,
    name: "Frost Nova",
    description: "Unlocks the Frost Nova slow spell for Tivara slingshot units",
    unlocksSpell: SpellType.FrostNova,
    cost: { [ResourceType.Minerals]: 75, [ResourceType.Wood]: 25 },
    researchTime: 20000,
    icon: { key: "factions", frame: "spell_icons/frost_nova.png" }, // TODO(#951) Replace AI-generated placeholder icon
    requiredBuilding: ObjectNames.AnkGuard,
    refundFactor: 0.5
  },

  [ResearchType.SandWormSpell]: {
    type: ResearchType.SandWormSpell,
    name: "Sand Worm",
    description: "Unlocks the colossal Sand Worm ambush spell for Tivara slingshot units",
    unlocksSpell: SpellType.SandWorm,
    cost: { [ResourceType.Minerals]: 175, [ResourceType.Wood]: 75 },
    researchTime: 45000,
    icon: { key: "factions", frame: "spell_icons/sand_worm.png" }, // TODO(#951) Replace placeholder icon
    requiredBuilding: ObjectNames.AnkGuard,
    refundFactor: 0.5
  },

  [ResearchType.BansheeTeleport]: {
    type: ResearchType.BansheeTeleport,
    name: "Phase Shift",
    description: "Unlocks Phase Shift, allowing Banshees to instantly teleport to a nearby target location.",
    unlocksSpell: SpellType.BansheeTeleport,
    cost: { [ResourceType.Minerals]: 150, [ResourceType.Wood]: 75 },
    researchTime: 45000,
    icon: { key: "factions", frame: "spell_icons/banshee_teleport.png" }, // TODO(#951) Replace AI-generated placeholder icon
    requiredBuilding: ObjectNames.InfantryInn,
    refundFactor: 0.5
  },

  [ResearchType.WendigoBranches]: {
    type: ResearchType.WendigoBranches,
    name: "Living Branches",
    description: "Unlocks Living Branches, allowing Wendigos to summon branches that damage and hinder nearby enemies.",
    unlocksSpell: SpellType.WendigoBranches,
    cost: { [ResourceType.Minerals]: 75, [ResourceType.Wood]: 25 },
    researchTime: 20000,
    icon: { key: "factions", frame: "spell_icons/wendigo_branches.png" }, // TODO(#951) Replace AI-generated placeholder icon
    requiredBuilding: ObjectNames.InfantryInn, // todo also ankguard
    refundFactor: 0.5
  },

  [ResearchType.HealingLightSpell]: {
    type: ResearchType.HealingLightSpell,
    name: "Healing Light",
    description: "Unlocks instant healing spell for Healers",
    unlocksSpell: SpellType.HealingLight,
    cost: { [ResourceType.Minerals]: 50, [ResourceType.Stone]: 25 },
    researchTime: 20000,
    icon: { key: "factions", frame: "spell_icons/healing_light.png" }, // TODO(#951) Replace AI-generated placeholder icon
    requiredBuilding: ObjectNames.InfantryInn,
    refundFactor: 0.5
  },

  [ResearchType.HealingRainSpell]: {
    type: ResearchType.HealingRainSpell,
    name: "Healing Rain",
    description: "Unlocks the Healing Rain zone for Tivara slingshot units",
    unlocksSpell: SpellType.HealingRain,
    cost: { [ResourceType.Minerals]: 125, [ResourceType.Stone]: 50 },
    researchTime: 40000,
    icon: { key: "factions", frame: "spell_icons/healing_rain.png" }, // TODO(#951) Replace AI-generated placeholder icon
    requiredBuilding: ObjectNames.AnkGuard,
    refundFactor: 0.5
  },

  [ResearchType.HealingTotemSpell]: {
    type: ResearchType.HealingTotemSpell,
    name: "Healing Totem",
    description: "Unlocks totem summoning spell for Shamans",
    unlocksSpell: SpellType.HealingTotem,
    cost: { [ResourceType.Minerals]: 100, [ResourceType.Wood]: 100 },
    researchTime: 35000,
    icon: { key: "factions", frame: "spell_icons/healing_totem.png" }, // TODO(#951) Replace AI-generated placeholder icon
    requiredBuilding: ObjectNames.InfantryInn,
    refundFactor: 0.5
  },

  [ResearchType.TivaraSlingshotUpgradeLevel2]: {
    type: ResearchType.TivaraSlingshotUpgradeLevel2,
    name: "Cursed Banshee Elite",
    description: "Upgrades all Cursed Banshees to Elite rank with improved weapons and armor",
    upgradesUnit: { unitType: ObjectNames.TivaraSlingshotFemale, targetLevel: 2 },
    cost: { [ResourceType.Minerals]: 200, [ResourceType.Wood]: 150 },
    researchTime: 40000,
    icon: { key: "factions", frame: "character_icons/tivara/slingshot_female_lvl2.png" },
    requiredBuilding: ObjectNames.Sandhold,
    refundFactor: 0.5
  },

  [ResearchType.TivaraSlingshotUpgradeLevel3]: {
    type: ResearchType.TivaraSlingshotUpgradeLevel3,
    name: "Cursed Banshee Master",
    description: "Upgrades all Cursed Banshees to Master rank with devastating power",
    upgradesUnit: { unitType: ObjectNames.TivaraSlingshotFemale, targetLevel: 3 },
    cost: { [ResourceType.Minerals]: 400, [ResourceType.Wood]: 300, [ResourceType.Stone]: 200 },
    researchTime: 60000,
    icon: { key: "factions", frame: "character_icons/tivara/slingshot_female_lvl3.png" },
    requiredBuilding: ObjectNames.Sandhold,
    refundFactor: 0.5,
    prerequisiteResearch: [ResearchType.TivaraSlingshotUpgradeLevel2]
  },

  [ResearchType.TivaraMacemanUpgradeLevel2]: {
    type: ResearchType.TivaraMacemanUpgradeLevel2,
    name: "Anubian Mauler Elite",
    description: "Upgrades all Anubian Maulers to Elite rank with stronger weapons and heavier armor",
    upgradesUnit: { unitType: ObjectNames.TivaraMacemanMale, targetLevel: 2 },
    cost: { [ResourceType.Minerals]: 175 },
    researchTime: 30000,
    icon: { key: "factions", frame: "character_icons/tivara/maceman_male_lvl2.png" },
    requiredBuilding: ObjectNames.Sandhold,
    refundFactor: 0.5
  },

  [ResearchType.TivaraMacemanUpgradeLevel3]: {
    type: ResearchType.TivaraMacemanUpgradeLevel3,
    name: "Anubian Mauler Master",
    description: "Upgrades all Anubian Maulers to Master rank with devastating melee power",
    upgradesUnit: { unitType: ObjectNames.TivaraMacemanMale, targetLevel: 3 },
    cost: { [ResourceType.Minerals]: 350, [ResourceType.Stone]: 150 },
    researchTime: 50000,
    icon: { key: "factions", frame: "character_icons/tivara/maceman_male_lvl3.png" },
    requiredBuilding: ObjectNames.Sandhold,
    refundFactor: 0.5,
    prerequisiteResearch: [ResearchType.TivaraMacemanUpgradeLevel2]
  },

  [ResearchType.TivaraMagicianUpgradeLevel2]: {
    type: ResearchType.TivaraMagicianUpgradeLevel2,
    name: "Dune Conjurer Elite",
    description: "Upgrades all Dune Conjurers to Elite rank with amplified fire and desert magic",
    upgradesUnit: { unitType: ObjectNames.TivaraMagicianMale, targetLevel: 2 },
    cost: { [ResourceType.Minerals]: 200, [ResourceType.Wood]: 150 },
    researchTime: 40000,
    icon: { key: "tivara-magician-male", frame: "tivara_magician_male_lvl2/idle/south/01.png" },
    requiredBuilding: ObjectNames.Sandhold,
    refundFactor: 0.5
  },

  [ResearchType.TivaraMagicianUpgradeLevel3]: {
    type: ResearchType.TivaraMagicianUpgradeLevel3,
    name: "Dune Conjurer Master",
    description: "Upgrades all Dune Conjurers to Master rank with devastating scorching sorcery",
    upgradesUnit: { unitType: ObjectNames.TivaraMagicianMale, targetLevel: 3 },
    cost: { [ResourceType.Minerals]: 400, [ResourceType.Wood]: 300, [ResourceType.Stone]: 200 },
    researchTime: 60000,
    icon: { key: "tivara-magician-male", frame: "tivara_magician_male_lvl3/idle/south/01.png" },
    requiredBuilding: ObjectNames.Sandhold,
    refundFactor: 0.5,
    prerequisiteResearch: [ResearchType.TivaraMagicianUpgradeLevel2]
  },

  [ResearchType.SkaduweeWarriorUpgradeLevel2]: {
    type: ResearchType.SkaduweeWarriorUpgradeLevel2,
    name: "Garruk Elite",
    description: "Upgrades all Garruks to Elite rank with sharper axes and battle-hardened armor",
    upgradesUnit: { unitType: ObjectNames.SkaduweeWarriorMale, targetLevel: 2 },
    cost: { [ResourceType.Minerals]: 175 },
    researchTime: 30000,
    icon: { key: "factions", frame: "character_icons/skaduwee/warrior_male_lvl2.png" },
    requiredBuilding: ObjectNames.Sandhold,
    refundFactor: 0.5
  },

  [ResearchType.SkaduweeWarriorUpgradeLevel3]: {
    type: ResearchType.SkaduweeWarriorUpgradeLevel3,
    name: "Garruk Master",
    description: "Upgrades all Garruks to Master rank with overwhelming destructive force",
    upgradesUnit: { unitType: ObjectNames.SkaduweeWarriorMale, targetLevel: 3 },
    cost: { [ResourceType.Minerals]: 350, [ResourceType.Stone]: 150 },
    researchTime: 50000,
    icon: { key: "factions", frame: "character_icons/skaduwee/warrior_male_lvl3.png" },
    requiredBuilding: ObjectNames.Sandhold,
    refundFactor: 0.5,
    prerequisiteResearch: [ResearchType.SkaduweeWarriorUpgradeLevel2]
  },

  [ResearchType.SkaduweeMagicianUpgradeLevel2]: {
    type: ResearchType.SkaduweeMagicianUpgradeLevel2,
    name: "Umbramancer Elite",
    description: "Upgrades all Umbramancers to Elite rank with amplified shadow and frost energies",
    upgradesUnit: { unitType: ObjectNames.SkaduweeMagicianFemale, targetLevel: 2 },
    cost: { [ResourceType.Minerals]: 200, [ResourceType.Wood]: 150 },
    researchTime: 40000,
    icon: { key: "factions", frame: "character_icons/skaduwee/magician_female_lvl2.png" },
    requiredBuilding: ObjectNames.Sandhold,
    refundFactor: 0.5
  },

  [ResearchType.SkaduweeMagicianUpgradeLevel3]: {
    type: ResearchType.SkaduweeMagicianUpgradeLevel3,
    name: "Umbramancer Master",
    description: "Upgrades all Umbramancers to Master rank with catastrophic void-fueled sorcery",
    upgradesUnit: { unitType: ObjectNames.SkaduweeMagicianFemale, targetLevel: 3 },
    cost: { [ResourceType.Minerals]: 400, [ResourceType.Wood]: 300, [ResourceType.Stone]: 200 },
    researchTime: 60000,
    icon: { key: "factions", frame: "character_icons/skaduwee/magician_female_lvl3.png" },
    requiredBuilding: ObjectNames.Sandhold,
    refundFactor: 0.5,
    prerequisiteResearch: [ResearchType.SkaduweeMagicianUpgradeLevel2]
  },

  [ResearchType.SkaduweeRangedUpgradeLevel2]: {
    type: ResearchType.SkaduweeRangedUpgradeLevel2,
    name: "Ravenmark Elite",
    description: "Upgrades all Ravenmarks to Elite rank with superior bows and keener aim",
    upgradesUnit: { unitType: ObjectNames.SkaduweeRangedFemale, targetLevel: 2 },
    cost: { [ResourceType.Minerals]: 175, [ResourceType.Wood]: 100 },
    researchTime: 35000,
    icon: { key: "factions", frame: "character_icons/skaduwee/ranged_female_lvl2.png" },
    requiredBuilding: ObjectNames.Sandhold,
    refundFactor: 0.5
  },

  [ResearchType.SkaduweeRangedUpgradeLevel3]: {
    type: ResearchType.SkaduweeRangedUpgradeLevel3,
    name: "Ravenmark Master",
    description: "Upgrades all Ravenmarks to Master rank with deadly precision and fearsome range",
    upgradesUnit: { unitType: ObjectNames.SkaduweeRangedFemale, targetLevel: 3 },
    cost: { [ResourceType.Minerals]: 350, [ResourceType.Wood]: 200, [ResourceType.Stone]: 150 },
    researchTime: 55000,
    icon: { key: "factions", frame: "character_icons/skaduwee/ranged_female_lvl3.png" },
    requiredBuilding: ObjectNames.Sandhold,
    refundFactor: 0.5,
    prerequisiteResearch: [ResearchType.SkaduweeRangedUpgradeLevel2]
  },

  [ResearchType.CatapultUpgradeLevel2]: {
    type: ResearchType.CatapultUpgradeLevel2,
    name: "Elite Catapult",
    description: "Upgrades all Catapults with increased durability.",
    upgradesUnit: { unitType: ObjectNames.Catapult, targetLevel: 2 },
    cost: { [ResourceType.Wood]: 100, [ResourceType.Stone]: 75 },
    researchTime: 30000,
    icon: { key: "siege_weapons_catapult", frame: "level2/move/s/0.png" },
    requiredAnyBuildings: [ObjectNames.TivaraSiegeWorkshop, ObjectNames.SkaduweeSiegeWorkshop],
    refundFactor: 0.5
  },

  [ResearchType.BallistaUpgradeLevel2]: {
    type: ResearchType.BallistaUpgradeLevel2,
    name: "Elite Ballista",
    description: "Upgrades all Ballistas with increased durability.",
    upgradesUnit: { unitType: ObjectNames.Ballista, targetLevel: 2 },
    cost: { [ResourceType.Wood]: 100, [ResourceType.Stone]: 75 },
    researchTime: 30000,
    icon: { key: "siege_weapons_ballista", frame: "level2/move/s/0.png" },
    requiredAnyBuildings: [ObjectNames.TivaraSiegeWorkshop, ObjectNames.SkaduweeSiegeWorkshop],
    refundFactor: 0.5
  },

  [ResearchType.CommonBoatUpgradeLevel2]: {
    type: ResearchType.CommonBoatUpgradeLevel2,
    name: "Common Boat Elite",
    description: "Upgrades all Common Boats to Elite rank with increased durability and carrying capacity",
    upgradesUnit: { unitType: ObjectNames.CommonBoat, targetLevel: 2 },
    cost: { [ResourceType.Wood]: 80, [ResourceType.Stone]: 50 },
    researchTime: 25000,
    icon: { key: "units", frame: "common/boat/common_boat-24.png" },
    requiredAnyBuildings: [ObjectNames.TivaraDock, ObjectNames.SkaduweeDock],
    refundFactor: 0.5
  },

  [ResearchType.VikingBoatUpgradeLevel2]: {
    type: ResearchType.VikingBoatUpgradeLevel2,
    name: "Viking Boat Elite",
    description: "Upgrades all Viking Boats to Elite rank, replacing volleys with devastating fire arrow salvos",
    upgradesUnit: { unitType: ObjectNames.VikingBoat, targetLevel: 2 },
    cost: { [ResourceType.Wood]: 150, [ResourceType.Stone]: 100, [ResourceType.Minerals]: 75 },
    researchTime: 40000,
    icon: { key: "units", frame: "common/viking-ship/ship9.png" },
    requiredAnyBuildings: [ObjectNames.TivaraDock, ObjectNames.SkaduweeDock],
    refundFactor: 0.5
  }
};
