import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import type { PrefabDefinition } from "./prefab-definition";
import { applyLevelOverrides } from "./prefab-definition";
import { tivaraWorkerDefinition } from "../characters/tivara/tivara-worker/tivara-worker.definition";
import { skaduweeWorkerDefinition } from "../characters/skaduwee/skaduwee-worker/skaduwee-worker.definition";
import { skaduweeWorkerMaleDefinition } from "../characters/skaduwee/skaduwee-worker/skaduwee-worker-male/skaduwee-worker-male.definition";
import { skaduweeWorkerFemaleDefinition } from "../characters/skaduwee/skaduwee-worker/skaduwee-worker-female/skaduwee-worker-female.definition";
import { frostForgeDefinition } from "../buildings/skaduwee/FrostForge/frost-forge.definition";
import { infantryInnDefinition } from "../buildings/skaduwee/InfantryInn/infantry-inn.definition";
import { wallDefinition } from "../buildings/tivara/wall/wall.definition";
import { watchTowerDefinition } from "../buildings/tivara/WatchTower/watch-tower.definition";
import { tallStoneTowerDefinition } from "../buildings/tivara/tall-stone-tower/tall-stone-tower.definition";
import { stairsDefinition } from "../buildings/tivara/stairs/stairs.definition";
import { woodenWallDefinition } from "../buildings/shared/wooden-wall/wooden-wall.definition";
import { woodenTowerDefinition } from "../buildings/shared/wooden-tower/wooden-tower.definition";
import { tallWoodenTowerDefinition } from "../buildings/shared/tall-wooden-tower/tall-wooden-tower.definition";
import { woodenStairsDefinition } from "../buildings/shared/wooden-stairs/wooden-stairs.definition";
import { woodenGateDefinition } from "../buildings/shared/wooden-gate/wooden-gate.definition";
import { spikeTrapDefinition } from "../buildings/shared/spike-trap/spike-trap.definition";
import { stoneGateDefinition } from "../buildings/tivara/stone-gate/stone-gate.definition";
import { drawbridgeDefinition } from "../buildings/tivara/drawbridge/drawbridge.definition";
import { moatDefinition } from "../buildings/shared/moat/moat.definition";
import { ankGuardDefinition } from "../buildings/tivara/AnkGuard/ank-guard.definition";
import { olivalDefinition } from "../buildings/tivara/Olival/olival.definition";
import { sandholdDefinition } from "../buildings/tivara/Sandhold/sandhold.definition";
import { templeDefinition } from "../buildings/tivara/Temple/temple.definition";
import { workMillDefinition } from "../buildings/tivara/WorkMill/work-mill.definition";
import { miningCampDefinition } from "../buildings/tivara/MiningCamp/mining-camp.definition";
import { granaryDefinition } from "../buildings/shared/Granary/granary.definition";
import { fieldDefinition } from "../buildings/shared/Field/field.definition";
import { owleryDefinition } from "../buildings/skaduwee/Owlery/owlery.definition";
import { hedgehogDefinition } from "../animals/hedgehog/hedgehog.definition";
import { sheepDefinition } from "../animals/sheep/sheep.definition";
import { badgerDefinition } from "../animals/badger/badger.definition";
import { tunnelingBadgerDefinition } from "../characters/shared/TunnelingBadger/tunneling-badger.definition";
import { badgerTunnelHoleDefinition } from "../buildings/shared/BadgerTunnelHole/badger-tunnel-hole.definition";
import { tunnelTransitGroupDefinition } from "../characters/shared/TunnelTransitGroup/tunnel-transit-group.definition";
import { tivaraSlingshotFemaleDefinition } from "../characters/tivara/tivara-slingshot-female/tivara-slingshot-female.definition";
import { skaduweeOwlDefinition } from "../characters/skaduwee/skaduwee-owl/skaduwee-owl.definition";
import { skaduweeRangedFemaleDefinition } from "../characters/skaduwee/skaduwee-ranged-female/skaduwee-ranged-female.definition";
import { skaduweeMagicianFemaleDefinition } from "../characters/skaduwee/skaduwee-magician-female/skaduwee-magician-female.definition";
import { skaduweeWarriorMaleDefinition } from "../characters/skaduwee/skaduwee-warrior-male/skaduwee-warrior-male.definition";
import { tivaraWorkerFemaleDefinition } from "../characters/tivara/tivara-worker/tivara-worker-female/tivara-worker-female.definition";
import { tivaraWorkerMaleDefinition } from "../characters/tivara/tivara-worker/tivara-worker-male/tivara-worker-male.definition";
import { tivaraMacemanMaleDefinition } from "../characters/tivara/tivara-maceman-male/tivara-maceman-male.definition";
import { mauraiDefinition } from "../characters/campaign/maurai/maurai.definition";
import { garunnDefinition } from "../characters/campaign/garunn/garunn.definition";
import { sivraDefinition } from "../characters/campaign/sivra/sivra.definition";
import { skardinDefinition } from "../characters/campaign/skardin/skardin.definition";
import { generalWarriorDefinition } from "../characters/general/general-warrior/general-warrior.definition";
import { wolfDefinition } from "../animals/wolf/wolf.definition";
import { stagDefinition } from "../animals/stag/stag.definition";
import { boarDefinition } from "../animals/boar/boar.definition";
import { bushDryDefinition } from "../outside/foliage/bushes/bush-dry.definition";
import { fallenTreeDefinition } from "../outside/foliage/tree_trunks/fallen-tree.definition";
import { leaflessTreeDefinition } from "../outside/foliage/trees/large/leafless-tree.definition";
import { orchardTreeDefinition } from "../outside/foliage/trees/tree-variants/orchard-tree.definition";
import { woodTreeVariantDefinition } from "../outside/foliage/trees/tree-variants/wood-tree-variant.definition";
import { tree1Definition } from "../outside/foliage/trees/resources/tree1.definition";
import { tree4Definition } from "../outside/foliage/trees/resources/tree4.definition";
import { tree5Definition } from "../outside/foliage/trees/resources/tree5.definition";
import { tree6Definition } from "../outside/foliage/trees/resources/tree6.definition";
import { tree7Definition } from "../outside/foliage/trees/resources/tree7.definition";
import { tree8Definition } from "../outside/foliage/trees/resources/tree8.definition";
import { tree9Definition } from "../outside/foliage/trees/resources/tree9.definition";
import { tree10Definition } from "../outside/foliage/trees/resources/tree10.definition";
import { tree11Definition } from "../outside/foliage/trees/resources/tree11.definition";
import { mineralsDefinition } from "../outside/resources/minerals/minerals.definition";
import { stonePileDefinition } from "../outside/resources/stone-pile/stone-pile.definition";
import { emberstoneDefinition } from "../buildings/skaduwee/Emberstone/emberstone.definition";
import {
  cropsBeanDefinition,
  cropsCabbageDefinition,
  cropsCucumbersDefinition,
  cropsGrapesDefinition,
  cropsLettuceDefinition,
  cropsPeppersDefinition,
  cropsPineappleDefinition,
  cropsPumpkinDefinition,
  cropsSunflowersDefinition,
  cropsWheatDefinition,
  cropsZucchiniDefinition,
  groundBoletusDefinition,
  groundCarrotDefinition,
  groundChampignonsDefinition,
  groundTurnipDefinition
} from "../outside/crops/crops.definition";
import { centurionDefinition } from "../characters/general/centurion/centurion.definition";
import { cyclopsDefinition } from "../characters/mobs/cyclops/cyclops.definition";
import { minotaurDefinition } from "../characters/mobs/minotaur/minotaur.definition";
import { orcWarriorDefinition } from "../characters/mobs/orcs/orc_warrior/orc-warrior.definition";
import { pirateSwordsmanDefinition } from "../characters/mobs/pirates/pirate_swordsman/pirate-swordsman.definition";
import { zombie1Definition } from "../characters/mobs/zombies/zombie1/zombie1.definition";
import { zombie2Definition } from "../characters/mobs/zombies/zombie2/zombie2.definition";
import { orcBoomerangDefinition } from "../characters/mobs/orcs/orc_boomerang/orc-boomerang.definition";
import { zombie3Definition } from "../characters/mobs/zombies/zombie3/zombie3.definition";
import { orc1Definition } from "../characters/mobs/orc1/orc1.definition";
import { orc2Definition } from "../characters/mobs/orc2/orc2.definition";
import { orc3Definition } from "../characters/mobs/orc3/orc3.definition";
import { plant1Definition } from "../characters/mobs/plant1/plant1.definition";
import { plant2Definition } from "../characters/mobs/plant2/plant2.definition";
import { plant3Definition } from "../characters/mobs/plant3/plant3.definition";
import { vampires1Definition } from "../characters/mobs/vampires1/vampires1.definition";
import { vampires2Definition } from "../characters/mobs/vampires2/vampires2.definition";
import { vampires3Definition } from "../characters/mobs/vampires3/vampires3.definition";
import { skeletonSwordsmanDefinition } from "../characters/mobs/skeleton/skeleton_swordsman/skeleton-swordsman.definition";
import { skeletonScytheDefinition } from "../characters/mobs/skeleton/skeleton_scythe/skeleton-scythe.definition";
import { skeletonMeleeDefinition } from "../characters/mobs/skeleton/skeleton_melee/skeleton-melee.definition";
import { skeletonBowmanDefinition } from "../characters/mobs/skeleton/skeleton_bowman/skeleton-bowman.definition";
import { pirateScimitarDefinition } from "../characters/mobs/pirates/pirate_scimitar/pirate-scimitar.definition";
import { orcMagicianDefinition } from "../characters/mobs/orcs/orc_magician/orc-magician.definition";
import { mummyDefinition } from "../characters/mobs/mummy/mummy.definition";
import { healingTotemDefinition } from "../buildings/tivara/HealingTotem/healing-totem.definition";
import { flySwarmDefinition } from "../spells/fly-swarm/fly-swarm.definition";
import { tivaraMagicianMaleDefinition } from "../characters/tivara/tivara-magician-male/tivara-magician-male.definition";
import { tivaraAlchemistDefinition } from "../characters/tivara/tivara-alchemist/tivara_alchemist.definition";
import { roosterDefinition } from "../animals/rooster/rooster.definition";
import { pigletDefinition } from "../animals/piglet/piglet.definition";
import { chickDefinition } from "../animals/chick/chick.definition";
import { bullDefinition } from "../animals/bull/bull.definition";
import { calfDefinition } from "../animals/calf/calf.definition";
import { lambDefinition } from "../animals/lamb/lamb.definition";
import { hareDefinition } from "../animals/hare/hare.definition";
import { sharkDefinition } from "../animals/shark/shark.definition";
import { sheep2Definition } from "../animals/sheep2/sheep2.definition";
import { turkeyDefinition } from "../animals/turkey/turkey.definition";
import { blackGrouseDefinition } from "../animals/black_grouse/black_grouse.definition";
import { boar2Definition } from "../animals/boar2/boar2.definition";
import { deerDefinition } from "../animals/deer/deer.definition";
import { foxDefinition } from "../animals/fox/fox.definition";
import { sandWormDefinition } from "../characters/mobs/sand_worm/sand_worm.definition";
import { mushroomWarriorDefinition } from "../characters/mobs/mushroom_warrior/mushroom_warrior.definition";
import { medusaDefinition } from "../characters/mobs/medusa/medusa.definition";
import { stoneGolemDefinition } from "../characters/mobs/stone_golem/stone_golem.definition";
import { metalGolemDefinition } from "../characters/mobs/metal_golem/metal_golem.definition";
import { flyingDemonRedDefinition } from "../characters/mobs/flying_demon_red/flying_demon_red.definition";
import { flowerMonsterDefinition } from "../characters/mobs/flower_monster/flower_monster.definition";
import { bansheeDefinition } from "../characters/mobs/banshee/banshee.definition";
import { fireSlimeDefinition } from "../characters/mobs/fire_slime/fire_slime.definition";
import { pumpkinWarlockDefinition } from "../characters/mobs/pumpkin_warlock/pumpkin_warlock.definition";
import { forestWendigoDefinition } from "../characters/mobs/forest_wendigo/forest_wendigo.definition";
import { minotaur2Definition } from "../characters/mobs/minotaur2/minotaur2.definition";
import { flyingDemonBlueDefinition } from "../characters/mobs/flying_demon_blue/flying_demon_blue.definition";
import { smallWaterSlimeDefinition } from "../characters/mobs/small_water_slime/small_water_slime.definition";
import { bigWaterSlimeDefinition } from "../characters/mobs/big_water_slime/big_water_slime.definition";
import { snowWendigoDefinition } from "../characters/mobs/snow_wendigo/snow_wendigo.definition";
import { earthGolemDefinition } from "../characters/mobs/earth_golem/earth_golem.definition";
import { pumpkinWarlockBatDefinition } from "../characters/mobs/pumpkin_warlock_bat/pumpkin_warlock_bat.definition";
import { pumpkinWarlockPumpkinDefinition } from "../characters/mobs/pumpkin_warlock_pumpkin/pumpkin_warlock_pumpkin.definition";
import { vikingBoatDefinition } from "../characters/shared/VikingBoat/viking_boat.definition";
import { commonBoatDefinition } from "../characters/shared/CommonBoat/common_boat.definition";
import { heavyCatapultDefinition } from "../characters/shared/HeavyCatapult/heavy-catapult.definition";
import { catapultDefinition } from "../characters/shared/Catapult/catapult.definition";
import { ballistaDefinition } from "../characters/shared/Ballista/ballista.definition";
import { cannonDefinition } from "../characters/shared/Cannon/cannon.definition";
import { tivaraGranaryDefinition } from "../buildings/tivara/TivaraGranary/tivara-granary.definition";
import { tivaraDockDefinition } from "../buildings/tivara/TivaraDock/tivara-dock.definition";
import { tivaraSiegeWorkshopDefinition } from "../buildings/tivara/TivaraSiegeWorkshop/tivara-siege-workshop.definition";
import { skaduweeGranaryDefinition } from "../buildings/skaduwee/SkaduweeGranary/skaduwee-granary.definition";
import { skaduweeDockDefinition } from "../buildings/skaduwee/SkaduweeDock/skaduwee-dock.definition";
import { skaduweeSiegeWorkshopDefinition } from "../buildings/skaduwee/SkaduweeSiegeWorkshop/skaduwee-siege-workshop.definition";
import { thinIcePiranhasTrapDefinition } from "../buildings/skaduwee/ThinIcePiranhasTrap/thin-ice-piranhas-trap.definition";
import { corpyDefinition } from "../characters/mobs/corpy/corpy.definition";

/** Creates the minimal persisted definition shared by simple environment actors. */
function createBasicActorDefinition(
  color: number | null,
  withCollider: boolean,
  width: number,
  height: number,
  originX: number,
  originY: number
): PrefabDefinition {
  return {
    components: {
      representable: { width, height, origin: { x: originX, y: originY } },
      objectDescriptor: { color },
      ...(withCollider ? { collider: { enabled: true } } : {})
    }
  };
}

export const pwActorDefinitions: {
  [key in ObjectNames]: PrefabDefinition;
} = {
  // Animals
  Hedgehog: hedgehogDefinition,
  Sheep: sheepDefinition,
  Badger: badgerDefinition,
  Boar: boarDefinition,
  Stag: stagDefinition,
  Wolf: wolfDefinition,
  Bull: bullDefinition,
  Calf: calfDefinition,
  Chick: chickDefinition,
  Lamb: lambDefinition,
  Piglet: pigletDefinition,
  Rooster: roosterDefinition,
  Sheep2: sheep2Definition,
  Turkey: turkeyDefinition,
  Black_grouse: blackGrouseDefinition,
  Boar2: boar2Definition,
  Deer: deerDefinition,
  Fox: foxDefinition,
  Hare: hareDefinition,
  Shark: sharkDefinition,
  // Units - mobs and generic
  GeneralWarrior: generalWarriorDefinition,
  Maurai: mauraiDefinition,
  Garunn: garunnDefinition,
  Sivra: sivraDefinition,
  Skardin: skardinDefinition,
  CommonBoat: commonBoatDefinition,
  TunnelingBadger: tunnelingBadgerDefinition,
  BadgerTunnelHole: badgerTunnelHoleDefinition,
  TunnelTransitGroup: tunnelTransitGroupDefinition,
  VikingBoat: vikingBoatDefinition,
  Catapult: catapultDefinition,
  HeavyCatapult: heavyCatapultDefinition,
  Ballista: ballistaDefinition,
  Cannon: cannonDefinition,
  Centurion: centurionDefinition,
  Cyclops: cyclopsDefinition,
  Corpy: corpyDefinition,
  Minotaur: minotaurDefinition,
  Mummy: mummyDefinition,
  OrcBoomerang: orcBoomerangDefinition,
  OrcMagician: orcMagicianDefinition,
  OrcWarrior: orcWarriorDefinition,
  PirateScimitar: pirateScimitarDefinition,
  PirateSwordsman: pirateSwordsmanDefinition,
  SkeletonBowman: skeletonBowmanDefinition,
  SkeletonMelee: skeletonMeleeDefinition,
  SkeletonScythe: skeletonScytheDefinition,
  SkeletonSwordsman: skeletonSwordsmanDefinition,
  Zombie1: zombie1Definition,
  Zombie2: zombie2Definition,
  Zombie3: zombie3Definition,
  Banshee: bansheeDefinition,
  FlowerMonster: flowerMonsterDefinition,
  FlyingDemonBlue: flyingDemonBlueDefinition,
  FlyingDemonRed: flyingDemonRedDefinition,
  EarthGolem: earthGolemDefinition,
  StoneGolem: stoneGolemDefinition,
  MetalGolem: metalGolemDefinition,
  Medusa: medusaDefinition,
  Minotaur2: minotaur2Definition,
  MushroomWarrior: mushroomWarriorDefinition,
  PumpkinWarlock: pumpkinWarlockDefinition,
  PumpkinWarlockBat: pumpkinWarlockBatDefinition,
  PumpkinWarlockPumpkin: pumpkinWarlockPumpkinDefinition,
  SandWorm: sandWormDefinition,
  SmallWaterSlime: smallWaterSlimeDefinition,
  BigWaterSlime: bigWaterSlimeDefinition,
  FireSlime: fireSlimeDefinition,
  SnowWendigo: snowWendigoDefinition,
  ForestWendigo: forestWendigoDefinition,
  Orc1: orc1Definition,
  Orc2: orc2Definition,
  Orc3: orc3Definition,
  Plant1: plant1Definition,
  Plant2: plant2Definition,
  Plant3: plant3Definition,
  Vampires1: vampires1Definition,
  Vampires2: vampires2Definition,
  Vampires3: vampires3Definition,
  // Tivara
  // Tivara buildings
  Sandhold: sandholdDefinition,
  AnkGuard: ankGuardDefinition,
  Olival: olivalDefinition,
  Temple: templeDefinition,
  TivaraGranary: tivaraGranaryDefinition,
  TivaraDock: tivaraDockDefinition,
  TivaraSiegeWorkshop: tivaraSiegeWorkshopDefinition,
  // Tivara units
  TivaraMacemanMale: tivaraMacemanMaleDefinition,
  TivaraMagicianMale: tivaraMagicianMaleDefinition,
  TivaraAlchemist: tivaraAlchemistDefinition,
  TivaraSlingshotFemale: tivaraSlingshotFemaleDefinition,
  TivaraWorker: tivaraWorkerDefinition,
  TivaraWorkerFemale: tivaraWorkerFemaleDefinition,
  TivaraWorkerMale: tivaraWorkerMaleDefinition,
  // Skaduwee
  // Skaduwee buildings
  FrostForge: frostForgeDefinition,
  Emberstone: emberstoneDefinition,
  InfantryInn: infantryInnDefinition,
  Owlery: owleryDefinition,
  SkaduweeGranary: skaduweeGranaryDefinition,
  SkaduweeDock: skaduweeDockDefinition,
  SkaduweeSiegeWorkshop: skaduweeSiegeWorkshopDefinition,
  ThinIcePiranhasTrap: thinIcePiranhasTrapDefinition,
  // Skaduwee units
  SkaduweeOwl: skaduweeOwlDefinition,
  SkaduweeRangedFemale: skaduweeRangedFemaleDefinition,
  SkaduweeMagicianFemale: skaduweeMagicianFemaleDefinition,
  SkaduweeWarriorMale: skaduweeWarriorMaleDefinition,
  SkaduweeWorkerMale: skaduweeWorkerMaleDefinition,
  SkaduweeWorker: skaduweeWorkerDefinition,
  SkaduweeWorkerFemale: skaduweeWorkerFemaleDefinition,
  // Shared faction
  WorkMill: workMillDefinition,
  MiningCamp: miningCampDefinition,
  Granary: granaryDefinition,
  Field: fieldDefinition,
  Stairs: stairsDefinition,
  WatchTower: watchTowerDefinition,
  TallStoneTower: tallStoneTowerDefinition,
  Wall: wallDefinition,
  WoodenStairs: woodenStairsDefinition,
  WoodenTower: woodenTowerDefinition,
  TallWoodenTower: tallWoodenTowerDefinition,
  WoodenWall: woodenWallDefinition,
  WoodenGate: woodenGateDefinition,
  SpikeTrap: spikeTrapDefinition,
  StoneGate: stoneGateDefinition,
  Drawbridge: drawbridgeDefinition,
  Moat: moatDefinition,
  // Resources
  Minerals: mineralsDefinition,
  StonePile: stonePileDefinition,
  // Trees
  Tree1: tree1Definition,
  Tree4: tree4Definition,
  Tree5: tree5Definition,
  Tree6: tree6Definition,
  Tree7: tree7Definition,
  Tree9: tree9Definition,
  Tree10: tree10Definition,
  Tree11: tree11Definition,
  // Crops
  CropsBeans: cropsBeanDefinition,
  CropsCabbage: cropsCabbageDefinition,
  CropsCucumbers: cropsCucumbersDefinition,
  CropsGrapes: cropsGrapesDefinition,
  CropsLettuce: cropsLettuceDefinition,
  CropsPeppers: cropsPeppersDefinition,
  CropsPineapple: cropsPineappleDefinition,
  CropsPumpkin: cropsPumpkinDefinition,
  CropsSunflowers: cropsSunflowersDefinition,
  CropsWheat: cropsWheatDefinition,
  CropsZucchini: cropsZucchiniDefinition,
  GroundBoletus: groundBoletusDefinition,
  GroundCarrot: groundCarrotDefinition,
  GroundChampignons: groundChampignonsDefinition,
  GroundTurnip: groundTurnipDefinition,
  // Environment and map actors
  BlockObsidian1: createBasicActorDefinition(0x49463c, true, 64, 64, 0.5, 0.7522906265785319),
  BlockObsidian2: createBasicActorDefinition(0x49463c, true, 64, 64, 0.5, 0.7522906265785319),
  BlockObsidianLava1: createBasicActorDefinition(0xbd3c00, true, 64, 64, 0.5, 0.5),
  BlockObsidianLava2: createBasicActorDefinition(0xbd3c00, true, 64, 64, 0.5, 0.5),
  BlockObsidianLava3: createBasicActorDefinition(0xbd3c00, true, 64, 64, 0.5, 0.5),
  BlockObsidianLava4: createBasicActorDefinition(0xbd3c00, true, 64, 64, 0.5, 0.5),
  BlockObsidianLava5: createBasicActorDefinition(0xbd3c00, true, 64, 64, 0.5, 0.5),
  BlockStone1: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.7522906265785319),
  BlockStone2: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.7522906265785319),
  BlockStoneEmpty: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.7522906265785319),
  BlockStoneGrassBottomLeft: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.7522906265785319),
  BlockStoneGrassBottomLeftBottomRight: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.7522906265785319),
  BlockStoneGrassBottomRight: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.7522906265785319),
  BlockStoneTopLeft: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.7522906265785319),
  BlockStoneTopLeftBottomLeft: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.7522906265785319),
  BlockStoneTopLeftTopRight: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.7522906265785319),
  BlockStoneTopRight: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.7522906265785319),
  BlockStoneTopRightBottomRight: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.7522906265785319),
  BlockStoneWater1: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.5),
  BlockStoneWater2: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.5),
  BlockStoneWater3: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.5),
  BlockStoneWater4: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.5),
  BlockStoneWater5: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.5),
  BlockStoneWater6: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.5),
  BushDry: bushDryDefinition,
  ChimneyLarge: createBasicActorDefinition(0x95a083, true, 32, 48, 0.5, 0.833333),
  ChimneyShort: createBasicActorDefinition(0x95a083, true, 32, 32, 0.5, 0.75),
  ChristmasTree: createBasicActorDefinition(0xc6c209, true, 64, 128, 0.5, 0.8475971974696084),
  CursedLandBones1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  CursedLandEyePlant1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  CursedLandFetus1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  CursedLandJawsPlant1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  CursedLandManyEyesPlant1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  CursedLandMeatFlower1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  CursedLandPustules1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  CursedLandRock11: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  CursedLandRock31: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  CursedLandRockEyes1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  CursedLandRuins1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  CursedLandSpikePlant1: createBasicActorDefinition(null, false, 64, 64, 0.5275892851677826, 0.6051562528691418),
  CursedLandTentaclePlant1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  CursedLandTubularPlant1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  CursedLandVeins1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  DesertCactus: createBasicActorDefinition(null, false, 64, 64, 0.5588044426667722, 0.9087719952002851),
  WoodlandTree: woodTreeVariantDefinition({
    name: "Woodland Tree",
    frame: "nature/trees_and_bushes/Tree1.png",
    width: 96,
    height: 128,
    originY: 0.712221977893015
  }),
  AutumnTree: woodTreeVariantDefinition({
    name: "Autumn Tree",
    frame: "nature/trees_and_bushes/Autumn_tree1.png",
    width: 96,
    height: 128,
    originY: 0.7188039822867112
  }),
  BrokenTree: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.94),
  BurnedTree: woodTreeVariantDefinition({
    name: "Burned Tree",
    frame: "nature/trees_and_bushes/Burned_tree1.png",
    width: 96,
    height: 128,
    originY: 0.6868902935606641
  }),
  FestiveFir: woodTreeVariantDefinition({
    name: "Festive Fir",
    frame: "nature/trees_and_bushes/Christmas_tree1.png",
    width: 96,
    height: 128,
    originY: 0.7258671907375716
  }),
  FloweringTree: woodTreeVariantDefinition({
    name: "Flowering Tree",
    frame: "nature/trees_and_bushes/Flower_tree1.png",
    width: 96,
    height: 128,
    originY: 0.7014723137329911
  }),
  OrnamentalFruitTree: woodTreeVariantDefinition({
    name: "Ornamental Fruit Tree",
    frame: "nature/trees_and_bushes/Fruit_tree1.png",
    width: 96,
    height: 128,
    originY: 0.7140652523030335
  }),
  MossyTree: woodTreeVariantDefinition({
    name: "Mossy Tree",
    frame: "nature/trees_and_bushes/Moss_tree1.png",
    width: 96,
    height: 128,
    originY: 0.7170224014701089
  }),
  TropicalPalm: woodTreeVariantDefinition({
    name: "Tropical Palm",
    frame: "nature/trees_and_bushes/Palm_tree1_1.png",
    width: 64,
    height: 96,
    originY: 0.7019563475153865
  }),
  SnowyTree: woodTreeVariantDefinition({
    name: "Snowy Tree",
    frame: "nature/trees_and_bushes/Snow_tree1.png",
    width: 64,
    height: 96,
    originY: 0.94
  }),
  SnowyChristmasTree: woodTreeVariantDefinition({
    name: "Snowy Christmas Tree",
    frame: "nature/trees_and_bushes/Snow_christmass_tree1.png",
    width: 96,
    height: 128,
    originY: 0.7016318509210274
  }),
  BananaTree: orchardTreeDefinition("Banana Tree", "nature/trees_and_bushes/banana_tree/5.png"),
  CoconutTree: orchardTreeDefinition("Coconut Tree", "nature/trees_and_bushes/coconut_tree/4.png"),
  LemonTree: orchardTreeDefinition("Lemon Tree", "nature/trees_and_bushes/lemon_tree/4.png"),
  PlumTree: orchardTreeDefinition("Plum Tree", "nature/trees_and_bushes/plum_tree/4.png"),
  RedAppleTree: orchardTreeDefinition("Red Apple Tree", "nature/trees_and_bushes/red_apple_tree/5.png"),
  DesertPalm: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.9158243241419852),
  DesertSandstone: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  DoorsLeft: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.7562223169114354),
  DoorsRight: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  FallenTree: fallenTreeDefinition,
  FenceBottom: createBasicActorDefinition(0x6e4b1e, true, 64, 80, 0.5, 0.9565384869491129),
  FenceBottomLeft: createBasicActorDefinition(0x6e4b1e, true, 64, 80, 0.5, 0.9655744749875858),
  FenceBottomRight: createBasicActorDefinition(0x6e4b1e, true, 64, 80, 0.5, 0.9508781860291352),
  FenceTop: createBasicActorDefinition(0x6e4b1e, true, 64, 80, 0.5, 0.6024709370786073),
  FenceTopLeft: createBasicActorDefinition(0x6e4b1e, true, 64, 80, 0.5, 0.6050170621690105),
  FenceTopRight: createBasicActorDefinition(0x6e4b1e, true, 64, 80, 0.5, 0.6022534552698261),
  GoblinBarrelLying: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinBarrelStanding: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinBench: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinCart: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinCartTrack: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.5480337464748444),
  GoblinCartWithGold: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinCatapult: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinChestClosed: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinChestEmpty: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinChestGold: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinChestMonster: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinFenceBottom: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinFenceNwSe: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinFire: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.8153818599791065),
  GoblinFlag: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinFlag1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinFlag2: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinFlag3: createBasicActorDefinition(null, false, 64, 64, 0.4867921525149099, 0.41540119704438716),
  GoblinFlag4: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinGold: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinGoldWithJewels: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinGrass1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinGrass2: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinGrass3: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinGrass4: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinTile1: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTile2: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTile3: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTile4: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTileGrass1: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTileGrass2: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTileGrass3: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTileGrass4: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTileGrass5: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTileGrass6: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTileGrass7: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTileGrass8: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTileSoil1: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTileSoil2: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTileSoil3: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTileSoil4: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTileWater1: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTileWater2: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTileWater3: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTileWater4: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  Height1: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  Height2: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  Height3: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  Height4: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  Hollow: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  HollowBottom: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  HollowLeft: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  HollowRight: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  HumidWhiteCrystal: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  LeaflessTree: leaflessTreeDefinition,
  LeavesLarge: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  LeavesSmall: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  RampStoneBottomLeft: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  RampStoneBottomRight: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  RampStoneTopLeft: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.5),
  RampStoneTopRight: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.5),
  Reeds1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.5),
  RockPiles1: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  RockPiles2: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  RockPiles3: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  RockPiles5: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  RockPiles6: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  RockyStonePyramid3: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  StoneEmpty: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  StoneFull: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  TallGrass0: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  TallGrass1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  TallGrass2: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  TallGrass3: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  TallGrass4: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  TallGrass5: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  TallGrass6: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  TallGrass7: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  Tree8: tree8Definition,
  TreeTrunk: createBasicActorDefinition(0xaa865a, false, 64, 32, 0.5, 0.5),
  UndeadLandBones1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  UndeadLandBrokenTree1: createBasicActorDefinition(null, false, 64, 64, 0.4866264377315464, 0.5092758791678353),
  UndeadLandCrystal1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  UndeadLandDeadArm1: createBasicActorDefinition(null, false, 64, 64, 0.7125471975048574, 0.7575909713394592),
  UndeadLandDeadTree1: createBasicActorDefinition(null, false, 64, 64, 0.565145270198637, 0.7480259009030716),
  UndeadLandGrave1: createBasicActorDefinition(null, false, 64, 64, 0.5274700589255896, 0.5796856346613444),
  UndeadLandPlant1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.5915223111108794),
  UndeadLandRock1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.6707611555554397),
  UndeadLandRuin1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.7086947178268274),
  UndeadLandThornPlant1: createBasicActorDefinition(null, false, 64, 64, 0.5926900705233009, 0.6437153857999482),
  UndeadLandTree1: createBasicActorDefinition(null, false, 64, 64, 0.4837223025231291, 0.6848892100925162),
  ToxicFrog: createBasicActorDefinition(null, false, 48, 48, 0.5, 0.6793875931157105),
  TreeBird: createBasicActorDefinition(null, false, 32, 32, 0.5, 1),
  WaterSeagull: createBasicActorDefinition(null, false, 32, 32, 0.5, 1),
  FenceLeftCorner: createBasicActorDefinition(0x6e4b1e, true, 64, 80, 0.5, 0.7659976629828391),
  FenceRightCorner: createBasicActorDefinition(0x6e4b1e, true, 64, 80, 0.5, 0.7808154089604854),
  BridgeStone: createBasicActorDefinition(0x95a083, false, 320, 192, 0.5, 0.5),
  BushDownwardsLarge: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  BushDownwardsSmall: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  BushUpwardsLarge: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  BushUpwardsSmall: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinHut: createBasicActorDefinition(null, true, 96, 96, 0.5, 0.75),
  GoblinHut1: createBasicActorDefinition(null, true, 96, 96, 0.5, 0.75),
  GoblinMeatCooking: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinPot: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinRocksPile: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinStairs: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinTent: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  GoblinTree: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.8699462599704869),
  GoblinTreeTrunk: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinWoodenHangboard: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  HumidBonefire: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.5018722073416056),
  HumidCentipede: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.5307866160105204),
  HumidCocoonWeb: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  HumidDemonScull: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.6237364379909451),
  HumidDinosaurSkeletonFull: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.44646962174216465),
  HumidDinosaurSkeletonHead: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.5181964042270264),
  HumidDinosaurSkeletonPart1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.4328278069890035),
  HumidDinosaurSkeletonPart2: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.38951669520075227),
  HumidHumanSkeleton: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.5721609646886137),
  RockyDragonBonesBody: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.528504056763795),
  RockyDragonBonesFull: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.42813267081524337),
  RockyDragonBonesTail: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.4396242440050106),
  RockyDragonBonesWing1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.5586486533635069),
  RockyDragonBonesWing2: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.4479826031615001),
  RockyLianaBridges: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.5511911863373297),
  RockyLianaBridges1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.4507282331711294),
  RockyLianaBridges2: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.47265030653860896),
  RockyLianaBridges3: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  RockyLianaBridges4: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.5266219058919913),
  RockyLianaBridges5: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.5542756776113289),
  RockyLianaBridges7: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.41885262496191134),
  RockyOvalLeafTree3: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  RockyYurt2: createBasicActorDefinition(null, true, 64, 64, 0.5, 0.75),
  ShipwreckShipwreck: createBasicActorDefinition(null, true, 128, 128, 0.5, 0.75),
  UndeadLandDeadTreeAnim1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.5),
  UndeadLandDeadTreeAnim2: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.5),
  UndeadLandDeadTreeAnim3: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.5),
  UndeadLandPileSculls1: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.5850593986890723),
  GoblinJewel: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinMushroom: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinPlanks: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinSkull: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinSpikes: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  GoblinThorns: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  HumidBeigeRock: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  HumidBlueGreenCrystal: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  HumidCavemanStatue: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  HumidDarkTotem: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.6819186255104187),
  HumidCrystalBlueGreenVertical: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.3),
  HumidWhiteCrystalVertical: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.3),
  HumidMagicCircle: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.5),
  HumidMushroom: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  RockyBlackMushrooms: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  RockyOrangeMushrooms: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  RockyOvalRock: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.53),
  RockyStonePyramid: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  WaterLily: createBasicActorDefinition(null, false, 80, 40, 0.5, 0.5),
  TallGrass8: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  TreeTrunkLeft: createBasicActorDefinition(null, false, 38, 23, 0.5, 0.5),
  TreeTrunkRight: createBasicActorDefinition(null, false, 41, 22, 0.5, 0.5),
  LargeTreeWithLeaves: createBasicActorDefinition(0x2e6f31, true, 192, 192, 0.5, 0.85),
  RampEarthEmpty: createBasicActorDefinition(0x8b6b43, true, 64, 64, 0.5, 0.75),
  RampEarthPlatformBottom: createBasicActorDefinition(0x8b6b43, true, 64, 64, 0.5, 0.75),
  RampEarthPlatformLeft: createBasicActorDefinition(0x8b6b43, true, 64, 64, 0.5, 0.75),
  RampEarthPlatformRight: createBasicActorDefinition(0x8b6b43, true, 64, 64, 0.5, 0.75),
  RampEarthPlatformTop: createBasicActorDefinition(0x8b6b43, true, 64, 64, 0.5, 0.5),
  RampEarthBottomLeft: createBasicActorDefinition(0x8b6b43, true, 64, 64, 0.5, 0.75),
  RampEarthBottomRight: createBasicActorDefinition(0x8b6b43, true, 64, 64, 0.5, 0.75),
  RampEarthTopLeft: createBasicActorDefinition(0x8b6b43, true, 64, 64, 0.5, 0.5),
  RampEarthTopRight: createBasicActorDefinition(0x8b6b43, true, 64, 64, 0.5, 0.5),
  RampEarthSpikeBottom: createBasicActorDefinition(0x8b6b43, true, 64, 64, 0.5, 0.75),
  RampEarthSpikeLeft: createBasicActorDefinition(0x8b6b43, true, 64, 64, 0.5, 0.75),
  RampEarthSpikeRight: createBasicActorDefinition(0x8b6b43, true, 64, 64, 0.5, 0.75),
  RampEarthSpikeTop: createBasicActorDefinition(0x8b6b43, true, 64, 64, 0.5, 0.5),
  NatureGrass: createBasicActorDefinition(null, false, 64, 64, 0.5, 0.75),
  NatureRock: createBasicActorDefinition(0x95a083, true, 64, 64, 0.5, 0.75),
  RockPilesSnow: createBasicActorDefinition(0xdce6f0, true, 64, 64, 0.5, 0.75),
  StoneWater1: createBasicActorDefinition(0x95a083, true, 64, 32, 0.5, 0.5),
  // Spells
  HealingTotem: healingTotemDefinition,
  FlySwarm: flySwarmDefinition
};

const leveledActorDefinitionCache = new Map<string, PrefabDefinition>();
const representableLevelOverrideCache = new Map<string, boolean>();

/**
 * Returns true only when the actor's static definition has a level override that modifies `components.representable`.
 * Allows hot bounds lookups to skip researched-level queries for actors whose bounds never change with level.
 */
export function hasRepresentableLevelOverride(name: ObjectNames | string): boolean {
  const cached = representableLevelOverrideCache.get(name);
  if (cached !== undefined) return cached;
  const base = pwActorDefinitions[name as ObjectNames];
  if (!base) return false;
  const overrides = base.meta?.levelOverrides;
  const hasOverride = overrides
    ? Object.values(overrides).some((override) => override?.components?.representable !== undefined)
    : false;
  representableLevelOverrideCache.set(name, hasOverride);
  return hasOverride;
}

/**
 * Returns the actor definition for the given name, optionally with level overrides applied.
 * Returned definitions are shared cached instances and must be treated as read-only by callers.
 * Use this everywhere instead of direct pwActorDefinitions[name] access.
 * @param name - The actor ObjectName
 * @param level - The level to apply overrides for (> 1 triggers level-specific overrides), or null for base definition
 */
export function getPwActorDefinition(name: ObjectNames | string, level: number | null): PrefabDefinition | undefined {
  const base = pwActorDefinitions[name as ObjectNames];
  if (!base) return undefined;
  if (!level || level <= 1) return base;
  const cacheKey = `${name}:${level}`;
  const cached = leveledActorDefinitionCache.get(cacheKey);
  if (cached) return cached;
  const merged = applyLevelOverrides(base, level);
  leveledActorDefinitionCache.set(cacheKey, merged);
  return merged;
}
