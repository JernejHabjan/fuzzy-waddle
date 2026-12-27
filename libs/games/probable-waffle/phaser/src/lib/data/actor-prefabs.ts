import Hedgehog from "../prefabs/animals/hedgehog/Hedgehog";
import Sheep from "../prefabs/animals/sheep/Sheep";
import GeneralWarrior from "../prefabs/characters/general/general-warrior/GeneralWarrior";
import Maurai from "../prefabs/characters/campaign/maurai/Maurai";
import Garunn from "../prefabs/characters/campaign/garunn/Garunn";
import Sivra from "../prefabs/characters/campaign/sivra/Sivra";
import Skardin from "../prefabs/characters/campaign/skardin/Skardin";
import TivaraMacemanMale from "../prefabs/characters/tivara/tivara-maceman-male/TivaraMacemanMale";
import TivaraMagicianMale from "../prefabs/characters/tivara/tivara-magician-male/TivaraMagicianMale";
import TivaraSlingshotFemale from "../prefabs/characters/tivara/tivara-slingshot-female/TivaraSlingshotFemale";
import TivaraWorkerFemale from "../prefabs/characters/tivara/tivara-worker/tivara-worker-female/TivaraWorkerFemale";
import TivaraWorkerMale from "../prefabs/characters/tivara/tivara-worker/tivara-worker-male/TivaraWorkerMale";
import AnkGuard from "../prefabs/buildings/tivara/AnkGuard";
import Olival from "../prefabs/buildings/tivara/Olival";
import Sandhold from "../prefabs/buildings/tivara/Sandhold";
import Temple from "../prefabs/buildings/tivara/Temple";
import WorkMill from "../prefabs/buildings/tivara/WorkMill";
import SkaduweeOwl from "../prefabs/characters/skaduwee/skaduwee-owl/SkaduweeOwl";
import SkaduweeRangedFemale from "../prefabs/characters/skaduwee/skaduwee-ranged-female/SkaduweeRangedFemale";
import SkaduweeMagicianFemale from "../prefabs/characters/skaduwee/skaduwee-magician-female/SkaduweeMagicianFemale";
import SkaduweeWarriorMale from "../prefabs/characters/skaduwee/skaduwee-warrior-male/SkaduweeWarriorMale";
import SkaduweeWorkerMale from "../prefabs/characters/skaduwee/skaduwee-worker/skaduwee-worker-male/SkaduweeWorkerMale";
import SkaduweeWorkerFemale from "../prefabs/characters/skaduwee/skaduwee-worker/skaduwee-worker-female/SkaduweeWorkerFemale";
import FrostForge from "../prefabs/buildings/skaduwee/FrostForge";
import InfantryInn from "../prefabs/buildings/skaduwee/InfantryInn";
import Owlery from "../prefabs/buildings/skaduwee/Owlery";
import Tree1 from "../prefabs/outside/foliage/trees/resources/Tree1";
import Tree4 from "../prefabs/outside/foliage/trees/resources/Tree4";
import Tree5 from "../prefabs/outside/foliage/trees/resources/Tree5";
import Tree6 from "../prefabs/outside/foliage/trees/resources/Tree6";
import Tree7 from "../prefabs/outside/foliage/trees/resources/Tree7";
import Tree9 from "../prefabs/outside/foliage/trees/resources/Tree9";
import Tree10 from "../prefabs/outside/foliage/trees/resources/Tree10";
import Tree11 from "../prefabs/outside/foliage/trees/resources/Tree11";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import WatchTower from "../prefabs/buildings/tivara/wall/WatchTower";
import TallStoneTower from "../prefabs/buildings/tivara/tall-stone-tower/TallStoneTower";
import Minerals from "../prefabs/outside/resources/minerals/Minerals";
import Wall from "../prefabs/buildings/tivara/wall/Wall";
import Stairs from "../prefabs/buildings/tivara/stairs/Stairs";
import WoodenWall from "../prefabs/buildings/shared/wooden-wall/WoodenWall";
import WoodenStairs from "../prefabs/buildings/shared/wooden-stairs/WoodenStairs";
import WoodenTower from "../prefabs/buildings/shared/wooden-tower/WoodenTower";
import TallWoodenTower from "../prefabs/buildings/shared/tall-wooden-tower/TallWoodenTower";
import WoodenGate from "../prefabs/buildings/shared/wooden-gate/WoodenGate";
import SpikeTrap from "../prefabs/buildings/shared/spike-trap/SpikeTrap";
import StoneGate from "../prefabs/buildings/tivara/stone-gate/StoneGate";
import Drawbridge from "../prefabs/buildings/tivara/drawbridge/Drawbridge";
import Moat from "../prefabs/buildings/shared/moat/Moat";
import StonePile from "../prefabs/outside/resources/stone-pile/StonePile";
import { SkaduweeWorker } from "../prefabs/characters/skaduwee/skaduwee-worker/SkaduweeWorker";
import { TivaraWorker } from "../prefabs/characters/tivara/tivara-worker/TivaraWorker";
import MiningCamp from "../prefabs/buildings/tivara/MiningCamp";
import Emberstone from "../prefabs/buildings/skaduwee/Emberstone";
import Granary from "../prefabs/buildings/shared/Granary";
import Field from "../prefabs/buildings/shared/Field";
import Wolf from "../prefabs/animals/wolf/Wolf";
import Boar from "../prefabs/animals/boar/Boar";
import Stag from "../prefabs/animals/stag/Stag";
import Badger from "../prefabs/animals/badger/Badger";
import Centurion from "../prefabs/characters/general/centurion/Centurion";
import Minotaur from "../prefabs/characters/mobs/minotaur/Minotaur";
import Cyclops from "../prefabs/characters/mobs/cyclops/Cyclops";
import Mummy from "../prefabs/characters/mobs/mummy/Mummy";
import OrcBoomerang from "../prefabs/characters/mobs/orcs/orc_boomerang/OrcBoomerang";
import OrcMagician from "../prefabs/characters/mobs/orcs/orc_magician/OrcMagician";
import OrcWarrior from "../prefabs/characters/mobs/orcs/orc_warrior/OrcWarrior";
import PirateSwordsman from "../prefabs/characters/mobs/pirates/pirate_swordsman/PirateSwordsman";
import SkeletonBowman from "../prefabs/characters/mobs/skeleton/skeleton_bowman/SkeletonBowman";
import SkeletonMelee from "../prefabs/characters/mobs/skeleton/skeleton_melee/SkeletonMelee";
import PirateScimitar from "../prefabs/characters/mobs/pirates/pirate_scimitar/PirateScimitar";
import SkeletonScythe from "../prefabs/characters/mobs/skeleton/skeleton_scythe/SkeletonScythe";
import Zombie1 from "../prefabs/characters/mobs/zombies/zombie1/Zombie1";
import Zombie2 from "../prefabs/characters/mobs/zombies/zombie2/Zombie2";
import SkeletonSwordsman from "../prefabs/characters/mobs/skeleton/skeleton_swordsman/SkeletonSwordsman";
import Zombie3 from "../prefabs/characters/mobs/zombies/zombie3/Zombie3";
import HealingTotem from "../prefabs/buildings/tivara/HealingTotem/HealingTotem";
import FlySwarm from "../prefabs/spells/fly-swarm/FlySwarm";
import TivaraAlchemist from "../prefabs/characters/tivara/tivara-alchemist/TivaraAlchemist";
import Hare from "../prefabs/animals/hare/Hare";
import Shark from "../prefabs/animals/shark/Shark";
import ToxicFrog from "../prefabs/animals/toxic-frog/ToxicFrog";
import TreeBird from "../prefabs/animals/tree-bird/TreeBird";
import WaterSeagull from "../prefabs/animals/water-seagull/WaterSeagull";
import Deer from "../prefabs/animals/deer/Deer";
import Boar2 from "../prefabs/animals/boar2/Boar2";
import Turkey from "../prefabs/animals/turkey/Turkey";
import BlackGrouse from "../prefabs/animals/black_grouse/BlackGrouse";
import Fox from "../prefabs/animals/fox/Fox";
import Sheep2 from "../prefabs/animals/sheep2/Sheep2";
import Rooster from "../prefabs/animals/rooster/Rooster";
import Chick from "../prefabs/animals/chick/Chick";
import Calf from "../prefabs/animals/calf/Calf";
import Bull from "../prefabs/animals/bull/Bull";
import Lamb from "../prefabs/animals/lamb/Lamb";
import Piglet from "../prefabs/animals/piglet/Piglet";
import Banshee from "../prefabs/characters/mobs/banshee/Banshee";
import BigWaterSlime from "../prefabs/characters/mobs/big_water_slime/BigWaterSlime";
import SmallWaterSlime from "../prefabs/characters/mobs/small_water_slime/SmallWaterSlime";
import FireSlime from "../prefabs/characters/mobs/fire_slime/FireSlime";
import StoneGolem from "../prefabs/characters/mobs/stone_golem/StoneGolem";
import MetalGolem from "../prefabs/characters/mobs/metal_golem/MetalGolem";
import EarthGolem from "../prefabs/characters/mobs/earth_golem/EarthGolem";
import Medusa from "../prefabs/characters/mobs/medusa/Medusa";
import Minotaur2 from "../prefabs/characters/mobs/minotaur2/Minotaur2";
import FlyingDemonRed from "../prefabs/characters/mobs/flying_demon_red/FlyingDemonRed";
import FlowerMonster from "../prefabs/characters/mobs/flower_monster/FlowerMonster";
import FlyingDemonBlue from "../prefabs/characters/mobs/flying_demon_blue/FlyingDemonBlue";
import MushroomWarrior from "../prefabs/characters/mobs/mushroom_warrior/MushroomWarrior";
import PumpkinWarlock from "../prefabs/characters/mobs/pumpkin_warlock/PumpkinWarlock";
import PumpkinWarlockBat from "../prefabs/characters/mobs/pumpkin_warlock_bat/PumpkinWarlockBat";
import PumpkinWarlockPumpkin from "../prefabs/characters/mobs/pumpkin_warlock_pumpkin/PumpkinWarlockPumpkin";
import SandWorm from "../prefabs/characters/mobs/sand_worm/SandWorm";
import ForestWendigo from "../prefabs/characters/mobs/forest_wendigo/ForestWendigo";
import SnowWendigo from "../prefabs/characters/mobs/snow_wendigo/SnowWendigo";
import Orc1 from "../prefabs/characters/mobs/orc1/Orc1";
import Orc2 from "../prefabs/characters/mobs/orc2/Orc2";
import Orc3 from "../prefabs/characters/mobs/orc3/Orc3";
import Plant1 from "../prefabs/characters/mobs/plant1/Plant1";
import Plant2 from "../prefabs/characters/mobs/plant2/Plant2";
import Plant3 from "../prefabs/characters/mobs/plant3/Plant3";
import Vampires1 from "../prefabs/characters/mobs/vampires1/Vampires1";
import Vampires2 from "../prefabs/characters/mobs/vampires2/Vampires2";
import Vampires3 from "../prefabs/characters/mobs/vampires3/Vampires3";
import VikingBoat from "../prefabs/characters/shared/VikingBoat/VikingBoat";
import CommonBoat from "../prefabs/characters/shared/CommonBoat/CommonBoat";
import HeavyCatapult from "../prefabs/characters/shared/HeavyCatapult/HeavyCatapult";
import Catapult from "../prefabs/characters/shared/Catapult/Catapult";
import Ballista from "../prefabs/characters/shared/Ballista/Ballista";
import Cannon from "../prefabs/characters/shared/Cannon/Cannon";
import TivaraGranary from "../prefabs/buildings/tivara/TivaraGranary";
import TivaraDock from "../prefabs/buildings/tivara/TivaraDock";
import TivaraSiegeWorkshop from "../prefabs/buildings/tivara/TivaraSiegeWorkshop";
import SkaduweeGranary from "../prefabs/buildings/skaduwee/SkaduweeGranary";
import SkaduweeDock from "../prefabs/buildings/skaduwee/SkaduweeDock";
import SkaduweeSiegeWorkshop from "../prefabs/buildings/skaduwee/SkaduweeSiegeWorkshop";
import ThinIcePiranhasTrap from "../prefabs/buildings/skaduwee/ThinIcePiranhasTrap";
import CropsCabbage from "../prefabs/outside/crops/cabbage/CropsCabbage";
import CropsPeppers from "../prefabs/outside/crops/peppers/CropsPeppers";
import CropsBeans from "../prefabs/outside/crops/beans/CropsBeans";
import CropsCucumbers from "../prefabs/outside/crops/cucumbers/CropsCucumbers";
import CropsGrapes from "../prefabs/outside/crops/grapes/CropsGrapes";
import CropsLettuce from "../prefabs/outside/crops/lettuce/CropsLettuce";
import CropsPineapple from "../prefabs/outside/crops/pineapple/CropsPineapple";
import CropsPumpkin from "../prefabs/outside/crops/pumpkin/CropsPumpkin";
import CropsSunflowers from "../prefabs/outside/crops/sunflowers/CropsSunflowers";
import CropsWheat from "../prefabs/outside/crops/wheat/CropsWheat";
import CropsZucchini from "../prefabs/outside/crops/zucchini/CropsZucchini";
import GroundBoletus from "../prefabs/outside/crops/ground/boletus/GroundBoletus";
import GroundCarrot from "../prefabs/outside/crops/ground/carrot/GroundCarrot";
import GroundChampignons from "../prefabs/outside/crops/ground/champignons/GroundChampignons";
import GroundTurnip from "../prefabs/outside/crops/ground/turnip/GroundTurnip";
import Corpy from "../prefabs/characters/mobs/corpy/Corpy";
import type { ActorMap } from "./actor-map";
import { environmentActorPrefabs } from "./actor-environment-prefabs";
import TunnelingBadger from "../prefabs/characters/shared/TunnelingBadger/TunnelingBadger";
import BadgerTunnelHole from "../prefabs/buildings/shared/BadgerTunnelHole/BadgerTunnelHole";
import TunnelTransitGroup from "../prefabs/characters/shared/TunnelTransitGroup/TunnelTransitGroup";

const animals: ActorMap = {
  [ObjectNames.Hedgehog]: Hedgehog,
  [ObjectNames.Sheep]: Sheep,
  [ObjectNames.Wolf]: Wolf,
  [ObjectNames.Boar]: Boar,
  [ObjectNames.Stag]: Stag,
  [ObjectNames.Badger]: Badger,
  [ObjectNames.Bull]: Bull,
  [ObjectNames.Calf]: Calf,
  [ObjectNames.Chick]: Chick,
  [ObjectNames.Lamb]: Lamb,
  [ObjectNames.Piglet]: Piglet,
  [ObjectNames.Rooster]: Rooster,
  [ObjectNames.Sheep2]: Sheep2,
  [ObjectNames.Turkey]: Turkey,
  [ObjectNames.Black_grouse]: BlackGrouse,
  [ObjectNames.Boar2]: Boar2,
  [ObjectNames.Deer]: Deer,
  [ObjectNames.Fox]: Fox,
  [ObjectNames.Hare]: Hare,
  [ObjectNames.Shark]: Shark,
  [ObjectNames.ToxicFrog]: ToxicFrog,
  [ObjectNames.TreeBird]: TreeBird,
  [ObjectNames.WaterSeagull]: WaterSeagull
};

const crops: ActorMap = {
  [ObjectNames.CropsBeans]: CropsBeans,
  [ObjectNames.CropsCabbage]: CropsCabbage,
  [ObjectNames.CropsCucumbers]: CropsCucumbers,
  [ObjectNames.CropsGrapes]: CropsGrapes,
  [ObjectNames.CropsLettuce]: CropsLettuce,
  [ObjectNames.CropsPeppers]: CropsPeppers,
  [ObjectNames.CropsPineapple]: CropsPineapple,
  [ObjectNames.CropsPumpkin]: CropsPumpkin,
  [ObjectNames.CropsSunflowers]: CropsSunflowers,
  [ObjectNames.CropsWheat]: CropsWheat,
  [ObjectNames.CropsZucchini]: CropsZucchini,
  [ObjectNames.GroundBoletus]: GroundBoletus,
  [ObjectNames.GroundCarrot]: GroundCarrot,
  [ObjectNames.GroundChampignons]: GroundChampignons,
  [ObjectNames.GroundTurnip]: GroundTurnip
};

const general: ActorMap = {
  [ObjectNames.GeneralWarrior]: GeneralWarrior,
  [ObjectNames.Centurion]: Centurion,
  [ObjectNames.VikingBoat]: VikingBoat,
  [ObjectNames.CommonBoat]: CommonBoat,
  [ObjectNames.Catapult]: Catapult,
  [ObjectNames.HeavyCatapult]: HeavyCatapult,
  [ObjectNames.Ballista]: Ballista,
  [ObjectNames.Cannon]: Cannon
};

const mobs: ActorMap = {
  [ObjectNames.Cyclops]: Cyclops,
  [ObjectNames.Corpy]: Corpy,
  [ObjectNames.Minotaur]: Minotaur,
  [ObjectNames.Mummy]: Mummy,
  [ObjectNames.OrcBoomerang]: OrcBoomerang,
  [ObjectNames.OrcMagician]: OrcMagician,
  [ObjectNames.OrcWarrior]: OrcWarrior,
  [ObjectNames.PirateScimitar]: PirateScimitar,
  [ObjectNames.PirateSwordsman]: PirateSwordsman,
  [ObjectNames.SkeletonBowman]: SkeletonBowman,
  [ObjectNames.SkeletonMelee]: SkeletonMelee,
  [ObjectNames.SkeletonScythe]: SkeletonScythe,
  [ObjectNames.SkeletonSwordsman]: SkeletonSwordsman,
  [ObjectNames.Zombie1]: Zombie1,
  [ObjectNames.Zombie2]: Zombie2,
  [ObjectNames.Zombie3]: Zombie3,
  [ObjectNames.Banshee]: Banshee,
  [ObjectNames.FlowerMonster]: FlowerMonster,
  [ObjectNames.FlyingDemonBlue]: FlyingDemonBlue,
  [ObjectNames.FlyingDemonRed]: FlyingDemonRed,
  [ObjectNames.EarthGolem]: EarthGolem,
  [ObjectNames.StoneGolem]: StoneGolem,
  [ObjectNames.MetalGolem]: MetalGolem,
  [ObjectNames.Medusa]: Medusa,
  [ObjectNames.Minotaur2]: Minotaur2,
  [ObjectNames.MushroomWarrior]: MushroomWarrior,
  [ObjectNames.PumpkinWarlock]: PumpkinWarlock,
  [ObjectNames.PumpkinWarlockBat]: PumpkinWarlockBat,
  [ObjectNames.PumpkinWarlockPumpkin]: PumpkinWarlockPumpkin,
  [ObjectNames.SandWorm]: SandWorm,
  [ObjectNames.SmallWaterSlime]: SmallWaterSlime,
  [ObjectNames.BigWaterSlime]: BigWaterSlime,
  [ObjectNames.FireSlime]: FireSlime,
  [ObjectNames.SnowWendigo]: SnowWendigo,
  [ObjectNames.ForestWendigo]: ForestWendigo,
  [ObjectNames.Orc1]: Orc1,
  [ObjectNames.Orc2]: Orc2,
  [ObjectNames.Orc3]: Orc3,
  [ObjectNames.Plant1]: Plant1,
  [ObjectNames.Plant2]: Plant2,
  [ObjectNames.Plant3]: Plant3,
  [ObjectNames.Vampires1]: Vampires1,
  [ObjectNames.Vampires2]: Vampires2,
  [ObjectNames.Vampires3]: Vampires3
};

const tivaraWorkers: ActorMap = {
  [ObjectNames.TivaraWorker]: TivaraWorker,
  [ObjectNames.TivaraWorkerFemale]: TivaraWorkerFemale,
  [ObjectNames.TivaraWorkerMale]: TivaraWorkerMale
};

const tivaraUnits: ActorMap = {
  [ObjectNames.TivaraMacemanMale]: TivaraMacemanMale,
  [ObjectNames.TivaraMagicianMale]: TivaraMagicianMale,
  [ObjectNames.TivaraSlingshotFemale]: TivaraSlingshotFemale,
  [ObjectNames.TivaraAlchemist]: TivaraAlchemist
};

const tivaraBuildings: ActorMap = {
  [ObjectNames.AnkGuard]: AnkGuard,
  [ObjectNames.Olival]: Olival,
  [ObjectNames.Sandhold]: Sandhold,
  [ObjectNames.Temple]: Temple,
  [ObjectNames.TivaraGranary]: TivaraGranary,
  [ObjectNames.TivaraDock]: TivaraDock,
  [ObjectNames.TivaraSiegeWorkshop]: TivaraSiegeWorkshop,
  [ObjectNames.Stairs]: Stairs,
  [ObjectNames.WoodenStairs]: WoodenStairs,
  [ObjectNames.WoodenTower]: WoodenTower,
  [ObjectNames.TallWoodenTower]: TallWoodenTower,
  [ObjectNames.WoodenWall]: WoodenWall,
  [ObjectNames.WoodenGate]: WoodenGate,
  [ObjectNames.SpikeTrap]: SpikeTrap,
  [ObjectNames.StoneGate]: StoneGate,
  [ObjectNames.Drawbridge]: Drawbridge,
  [ObjectNames.Moat]: Moat,
  [ObjectNames.WatchTower]: WatchTower,
  [ObjectNames.TallStoneTower]: TallStoneTower,
  [ObjectNames.Wall]: Wall,
  [ObjectNames.WorkMill]: WorkMill,
  [ObjectNames.MiningCamp]: MiningCamp,
  [ObjectNames.Granary]: Granary,
  [ObjectNames.Field]: Field
};

const skaduweeWorkers: ActorMap = {
  [ObjectNames.SkaduweeWorker]: SkaduweeWorker,
  [ObjectNames.SkaduweeWorkerMale]: SkaduweeWorkerMale,
  [ObjectNames.SkaduweeWorkerFemale]: SkaduweeWorkerFemale
};

const skaduweeUnits: ActorMap = {
  [ObjectNames.SkaduweeOwl]: SkaduweeOwl,
  [ObjectNames.SkaduweeRangedFemale]: SkaduweeRangedFemale,
  [ObjectNames.SkaduweeMagicianFemale]: SkaduweeMagicianFemale,
  [ObjectNames.SkaduweeWarriorMale]: SkaduweeWarriorMale
};

const skaduweeBuildings: ActorMap = {
  [ObjectNames.FrostForge]: FrostForge,
  [ObjectNames.InfantryInn]: InfantryInn,
  [ObjectNames.Owlery]: Owlery,
  [ObjectNames.Emberstone]: Emberstone,
  [ObjectNames.SkaduweeGranary]: SkaduweeGranary,
  [ObjectNames.SkaduweeDock]: SkaduweeDock,
  [ObjectNames.SkaduweeSiegeWorkshop]: SkaduweeSiegeWorkshop,
  [ObjectNames.ThinIcePiranhasTrap]: ThinIcePiranhasTrap,
  [ObjectNames.WorkMill]: WorkMill,
  [ObjectNames.WatchTower]: WatchTower,
  [ObjectNames.TallStoneTower]: TallStoneTower,
  [ObjectNames.Wall]: Wall,
  [ObjectNames.Stairs]: Stairs,
  [ObjectNames.WoodenStairs]: WoodenStairs,
  [ObjectNames.WoodenTower]: WoodenTower,
  [ObjectNames.TallWoodenTower]: TallWoodenTower,
  [ObjectNames.WoodenWall]: WoodenWall,
  [ObjectNames.WoodenGate]: WoodenGate,
  [ObjectNames.SpikeTrap]: SpikeTrap,
  [ObjectNames.StoneGate]: StoneGate,
  [ObjectNames.Drawbridge]: Drawbridge,
  [ObjectNames.Moat]: Moat,
  [ObjectNames.MiningCamp]: MiningCamp,
  [ObjectNames.Granary]: Granary,
  [ObjectNames.Field]: Field
};

const resources: ActorMap = {
  [ObjectNames.Tree1]: Tree1,
  [ObjectNames.Tree4]: Tree4,
  [ObjectNames.Tree5]: Tree5,
  [ObjectNames.Tree6]: Tree6,
  [ObjectNames.Tree7]: Tree7,
  [ObjectNames.Tree9]: Tree9,
  [ObjectNames.Tree10]: Tree10,
  [ObjectNames.Tree11]: Tree11,
  [ObjectNames.Minerals]: Minerals,
  [ObjectNames.StonePile]: StonePile
};

const spells: ActorMap = {
  [ObjectNames.HealingTotem]: HealingTotem,
  [ObjectNames.FlySwarm]: FlySwarm,
  [ObjectNames.TunnelingBadger]: TunnelingBadger,
  [ObjectNames.BadgerTunnelHole]: BadgerTunnelHole,
  [ObjectNames.TunnelTransitGroup]: TunnelTransitGroup
};

export const actorPrefabs: ActorMap = {
  [ObjectNames.Maurai]: Maurai,
  [ObjectNames.Garunn]: Garunn,
  [ObjectNames.Sivra]: Sivra,
  [ObjectNames.Skardin]: Skardin,
  ...animals,
  ...crops,
  ...general,
  ...mobs,
  ...tivaraWorkers,
  ...tivaraUnits,
  ...tivaraBuildings,
  ...skaduweeWorkers,
  ...skaduweeUnits,
  ...skaduweeBuildings,
  ...resources,
  ...environmentActorPrefabs,
  ...spells
};
