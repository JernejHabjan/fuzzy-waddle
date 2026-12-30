import Phaser from "phaser";
// You can write more code here
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck

/* START OF COMPILED CODE */

import EditorWeatherArea from "../editor-components/EditorWeatherArea";
import Spawn from "../../../prefabs/buildings/misc/Spawn";
import EditorOwner from "../editor-components/EditorOwner";
import Maurai from "../../../prefabs/characters/campaign/maurai/Maurai";
import Garunn from "../../../prefabs/characters/campaign/garunn/Garunn";
import Sivra from "../../../prefabs/characters/campaign/sivra/Sivra";
import Skardin from "../../../prefabs/characters/campaign/skardin/Skardin";
import SkaduweeGranary from "../../../prefabs/buildings/skaduwee/SkaduweeGranary";
import Wall from "../../../prefabs/buildings/tivara/wall/Wall";
import SkaduweeSiegeWorkshop from "../../../prefabs/buildings/skaduwee/SkaduweeSiegeWorkshop";
import WoodenStairs from "../../../prefabs/buildings/shared/wooden-stairs/WoodenStairs";
import ChristmasTree from "../../../prefabs/outside/foliage/trees/resources/special/ChristmasTree";
import Sheep from "../../../prefabs/animals/sheep/Sheep";
import EditorScenarioReference from "../editor-components/EditorScenarioReference";
import Hedgehog from "../../../prefabs/animals/hedgehog/Hedgehog";
import Tree7 from "../../../prefabs/outside/foliage/trees/resources/Tree7";
import Owlery from "../../../prefabs/buildings/skaduwee/Owlery";
import InfantryInn from "../../../prefabs/buildings/skaduwee/InfantryInn";
import AnkGuard from "../../../prefabs/buildings/tivara/AnkGuard";
import Temple from "../../../prefabs/buildings/tivara/Temple";
import SkaduweeWorkerMale from "../../../prefabs/characters/skaduwee/skaduwee-worker/skaduwee-worker-male/SkaduweeWorkerMale";
import SkaduweeWorkerFemale from "../../../prefabs/characters/skaduwee/skaduwee-worker/skaduwee-worker-female/SkaduweeWorkerFemale";
import SkaduweeRangedFemale from "../../../prefabs/characters/skaduwee/skaduwee-ranged-female/SkaduweeRangedFemale";
import SkaduweeWarriorMale from "../../../prefabs/characters/skaduwee/skaduwee-warrior-male/SkaduweeWarriorMale";
import GeneralWarrior from "../../../prefabs/characters/general/general-warrior/GeneralWarrior";
import EditorConvertible from "../editor-components/EditorConvertible";
import TivaraSlingshotFemale from "../../../prefabs/characters/tivara/tivara-slingshot-female/TivaraSlingshotFemale";
import TallGrass1 from "../../../prefabs/outside/foliage/tall_grass/TallGrass1";
import Olival from "../../../prefabs/buildings/tivara/Olival";
import WatchTower from "../../../prefabs/buildings/tivara/wall/WatchTower";
import BushDownwardsSmall from "../../../prefabs/outside/foliage/bushes/BushDownwardsSmall";
import BushDownwardsLarge from "../../../prefabs/outside/foliage/bushes/BushDownwardsLarge";
import BridgeStone from "../../../prefabs/outside/architecture/river/BridgeStone";
import BlockStone2 from "../../../prefabs/outside/nature/block_stone/BlockStone2";
import BlockStone1 from "../../../prefabs/outside/nature/block_stone/BlockStone1";
import BlockStoneTopRightBottomRight from "../../../prefabs/outside/nature/block_stone_grass/BlockStoneTopRightBottomRight";
import TreeTrunk from "../../../prefabs/outside/foliage/tree_trunks/TreeTrunk";
import RampStoneTopRight from "../../../prefabs/outside/nature/ramp/stone/RampStoneTopRight";
import RockPiles5 from "../../../prefabs/outside/nature/rock_piles/RockPiles5";
import RockPiles2 from "../../../prefabs/outside/nature/rock_piles/RockPiles2";
import RockPiles3 from "../../../prefabs/outside/nature/rock_piles/RockPiles3";
import Tree4 from "../../../prefabs/outside/foliage/trees/resources/Tree4";
import Tree6 from "../../../prefabs/outside/foliage/trees/resources/Tree6";
import Tree1 from "../../../prefabs/outside/foliage/trees/resources/Tree1";
import Tree5 from "../../../prefabs/outside/foliage/trees/resources/Tree5";
import BushDry from "../../../prefabs/outside/foliage/bushes/BushDry";
import BushUpwardsSmall from "../../../prefabs/outside/foliage/bushes/BushUpwardsSmall";
import WorkMill from "../../../prefabs/buildings/tivara/WorkMill";
import BlockStoneWater1 from "../../../prefabs/outside/nature/block_stone_water/BlockStoneWater1";
import BlockStoneWater4 from "../../../prefabs/outside/nature/block_stone_water/BlockStoneWater4";
import BlockStoneWater3 from "../../../prefabs/outside/nature/block_stone_water/BlockStoneWater3";
import SkaduweeOwl from "../../../prefabs/characters/skaduwee/skaduwee-owl/SkaduweeOwl";
import Tree10 from "../../../prefabs/outside/foliage/trees/resources/Tree10";
import Tree9 from "../../../prefabs/outside/foliage/trees/resources/Tree9";
import Tree11 from "../../../prefabs/outside/foliage/trees/resources/Tree11";
import FenceTop from "../../../prefabs/outside/architecture/obstruction/FenceTop";
import FenceTopRight from "../../../prefabs/outside/architecture/obstruction/FenceTopRight";
import FenceTopLeft from "../../../prefabs/outside/architecture/obstruction/FenceTopLeft";
import FenceBottomLeft from "../../../prefabs/outside/architecture/obstruction/FenceBottomLeft";
import FenceBottomRight from "../../../prefabs/outside/architecture/obstruction/FenceBottomRight";
import FenceBottom from "../../../prefabs/outside/architecture/obstruction/FenceBottom";
import StonePile from "../../../prefabs/outside/resources/stone-pile/StonePile";
import Minerals from "../../../prefabs/outside/resources/minerals/Minerals";
import TallGrass3 from "../../../prefabs/outside/foliage/tall_grass/TallGrass3";
import TallGrass7 from "../../../prefabs/outside/foliage/tall_grass/TallGrass7";
import TallGrass2 from "../../../prefabs/outside/foliage/tall_grass/TallGrass2";
import TallGrass6 from "../../../prefabs/outside/foliage/tall_grass/TallGrass6";
import TallGrass4 from "../../../prefabs/outside/foliage/tall_grass/TallGrass4";
import TallGrass0 from "../../../prefabs/outside/foliage/tall_grass/TallGrass0";
import TallGrass5 from "../../../prefabs/outside/foliage/tall_grass/TallGrass5";
import Reeds1 from "../../../prefabs/outside/nature/grass/Reeds1";
import TivaraWorkerFemale from "../../../prefabs/characters/tivara/tivara-worker/tivara-worker-female/TivaraWorkerFemale";
import TivaraWorkerMale from "../../../prefabs/characters/tivara/tivara-worker/tivara-worker-male/TivaraWorkerMale";
import Stairs from "../../../prefabs/buildings/tivara/stairs/Stairs";
import Shark from "../../../prefabs/animals/shark/Shark";
import SoundEffectMarker from "../../../prefabs/buildings/misc/SoundEffectMarker";
import WaterSeagull from "../../../prefabs/animals/water-seagull/WaterSeagull";
import SkaduweeMagicianFemale from "../../../prefabs/characters/skaduwee/skaduwee-magician-female/SkaduweeMagicianFemale";
import EditorActorLevel from "../editor-components/EditorActorLevel";
import FenceRightCorner from "../../../prefabs/outside/architecture/obstruction/FenceRightCorner";
import FenceLeftCorner from "../../../prefabs/outside/architecture/obstruction/FenceLeftCorner";
import Tree8 from "../../../prefabs/outside/foliage/trees/resources/Tree8";
import EditorWindSway from "../editor-components/EditorWindSway";
import LeaflessTree from "../../../prefabs/outside/foliage/trees/large/LeaflessTree";
import FallenTree from "../../../prefabs/outside/foliage/tree_trunks/FallenTree";
import RockPiles6 from "../../../prefabs/outside/nature/rock_piles/RockPiles6";
import RockPiles1 from "../../../prefabs/outside/nature/rock_piles/RockPiles1";
import ToxicFrog from "../../../prefabs/animals/toxic-frog/ToxicFrog";
import Wolf from "../../../prefabs/animals/wolf/Wolf";
import Stag from "../../../prefabs/animals/stag/Stag";
import Boar from "../../../prefabs/animals/boar/Boar";
import Badger from "../../../prefabs/animals/badger/Badger";
import Emberstone from "../../../prefabs/buildings/skaduwee/Emberstone";
import MiningCamp from "../../../prefabs/buildings/tivara/MiningCamp";
import FrostForge from "../../../prefabs/buildings/skaduwee/FrostForge";
import Centurion from "../../../prefabs/characters/general/centurion/Centurion";
import Cyclops from "../../../prefabs/characters/mobs/cyclops/Cyclops";
import Minotaur from "../../../prefabs/characters/mobs/minotaur/Minotaur";
import Mummy from "../../../prefabs/characters/mobs/mummy/Mummy";
import OrcBoomerang from "../../../prefabs/characters/mobs/orcs/orc_boomerang/OrcBoomerang";
import OrcMagician from "../../../prefabs/characters/mobs/orcs/orc_magician/OrcMagician";
import OrcWarrior from "../../../prefabs/characters/mobs/orcs/orc_warrior/OrcWarrior";
import PirateScimitar from "../../../prefabs/characters/mobs/pirates/pirate_scimitar/PirateScimitar";
import PirateSwordsman from "../../../prefabs/characters/mobs/pirates/pirate_swordsman/PirateSwordsman";
import SkeletonBowman from "../../../prefabs/characters/mobs/skeleton/skeleton_bowman/SkeletonBowman";
import SkeletonMelee from "../../../prefabs/characters/mobs/skeleton/skeleton_melee/SkeletonMelee";
import SkeletonScythe from "../../../prefabs/characters/mobs/skeleton/skeleton_scythe/SkeletonScythe";
import SkeletonSwordsman from "../../../prefabs/characters/mobs/skeleton/skeleton_swordsman/SkeletonSwordsman";
import Zombie1 from "../../../prefabs/characters/mobs/zombies/zombie1/Zombie1";
import Zombie2 from "../../../prefabs/characters/mobs/zombies/zombie2/Zombie2";
import Zombie3 from "../../../prefabs/characters/mobs/zombies/zombie3/Zombie3";
import TivaraAlchemist from "../../../prefabs/characters/tivara/tivara-alchemist/TivaraAlchemist";
import TivaraMacemanMale from "../../../prefabs/characters/tivara/tivara-maceman-male/TivaraMacemanMale";
import BlackGrouse from "../../../prefabs/animals/black_grouse/BlackGrouse";
import Boar2 from "../../../prefabs/animals/boar2/Boar2";
import Bull from "../../../prefabs/animals/bull/Bull";
import Calf from "../../../prefabs/animals/calf/Calf";
import Chick from "../../../prefabs/animals/chick/Chick";
import Deer from "../../../prefabs/animals/deer/Deer";
import Fox from "../../../prefabs/animals/fox/Fox";
import Hare from "../../../prefabs/animals/hare/Hare";
import Lamb from "../../../prefabs/animals/lamb/Lamb";
import Piglet from "../../../prefabs/animals/piglet/Piglet";
import Rooster from "../../../prefabs/animals/rooster/Rooster";
import Sheep2 from "../../../prefabs/animals/sheep2/Sheep2";
import Turkey from "../../../prefabs/animals/turkey/Turkey";
import Banshee from "../../../prefabs/characters/mobs/banshee/Banshee";
import BigWaterSlime from "../../../prefabs/characters/mobs/big_water_slime/BigWaterSlime";
import FireSlime from "../../../prefabs/characters/mobs/fire_slime/FireSlime";
import SmallWaterSlime from "../../../prefabs/characters/mobs/small_water_slime/SmallWaterSlime";
import EarthGolem from "../../../prefabs/characters/mobs/earth_golem/EarthGolem";
import StoneGolem from "../../../prefabs/characters/mobs/stone_golem/StoneGolem";
import MetalGolem from "../../../prefabs/characters/mobs/metal_golem/MetalGolem";
import Minotaur2 from "../../../prefabs/characters/mobs/minotaur2/Minotaur2";
import Medusa from "../../../prefabs/characters/mobs/medusa/Medusa";
import FlowerMonster from "../../../prefabs/characters/mobs/flower_monster/FlowerMonster";
import FlyingDemonBlue from "../../../prefabs/characters/mobs/flying_demon_blue/FlyingDemonBlue";
import FlyingDemonRed from "../../../prefabs/characters/mobs/flying_demon_red/FlyingDemonRed";
import MushroomWarrior from "../../../prefabs/characters/mobs/mushroom_warrior/MushroomWarrior";
import PumpkinWarlock from "../../../prefabs/characters/mobs/pumpkin_warlock/PumpkinWarlock";
import PumpkinWarlockBat from "../../../prefabs/characters/mobs/pumpkin_warlock_bat/PumpkinWarlockBat";
import PumpkinWarlockPumpkin from "../../../prefabs/characters/mobs/pumpkin_warlock_pumpkin/PumpkinWarlockPumpkin";
import SandWorm from "../../../prefabs/characters/mobs/sand_worm/SandWorm";
import ForestWendigo from "../../../prefabs/characters/mobs/forest_wendigo/ForestWendigo";
import SnowWendigo from "../../../prefabs/characters/mobs/snow_wendigo/SnowWendigo";
import Field from "../../../prefabs/buildings/shared/Field";
import TivaraGranary from "../../../prefabs/buildings/tivara/TivaraGranary";
import TivaraDock from "../../../prefabs/buildings/tivara/TivaraDock";
import TivaraSiegeWorkshop from "../../../prefabs/buildings/tivara/TivaraSiegeWorkshop";
import SkaduweeDock from "../../../prefabs/buildings/skaduwee/SkaduweeDock";
import Catapult from "../../../prefabs/characters/shared/Catapult/Catapult";
import Ballista from "../../../prefabs/characters/shared/Ballista/Ballista";
import Cannon from "../../../prefabs/characters/shared/Cannon/Cannon";
import HeavyCatapult from "../../../prefabs/characters/shared/HeavyCatapult/HeavyCatapult";
import WoodlandTree from "../../../prefabs/outside/foliage/trees/tree-variants/WoodlandTree";
import AutumnTree from "../../../prefabs/outside/foliage/trees/tree-variants/AutumnTree";
import FloweringTree from "../../../prefabs/outside/foliage/trees/tree-variants/FloweringTree";
import MossyTree from "../../../prefabs/outside/foliage/trees/tree-variants/MossyTree";
import BrokenTree from "../../../prefabs/outside/foliage/trees/tree-variants/BrokenTree";
import BurnedTree from "../../../prefabs/outside/foliage/trees/tree-variants/BurnedTree";
import FestiveFir from "../../../prefabs/outside/foliage/trees/tree-variants/FestiveFir";
import SnowyChristmasTree from "../../../prefabs/outside/foliage/trees/tree-variants/SnowyChristmasTree";
import SnowyTree from "../../../prefabs/outside/foliage/trees/tree-variants/SnowyTree";
import TropicalPalm from "../../../prefabs/outside/foliage/trees/tree-variants/TropicalPalm";
import OrnamentalFruitTree from "../../../prefabs/outside/foliage/trees/tree-variants/OrnamentalFruitTree";
import BananaTree from "../../../prefabs/outside/foliage/trees/tree-variants/BananaTree";
import CoconutTree from "../../../prefabs/outside/foliage/trees/tree-variants/CoconutTree";
import LemonTree from "../../../prefabs/outside/foliage/trees/tree-variants/LemonTree";
import PlumTree from "../../../prefabs/outside/foliage/trees/tree-variants/PlumTree";
import RedAppleTree from "../../../prefabs/outside/foliage/trees/tree-variants/RedAppleTree";
import UndeadLandDeadTreeAnim3 from "../../../prefabs/outside/environment/undead_land/UndeadLandDeadTreeAnim3";
import UndeadLandDeadTreeAnim2 from "../../../prefabs/outside/environment/undead_land/UndeadLandDeadTreeAnim2";
import UndeadLandDeadTreeAnim1 from "../../../prefabs/outside/environment/undead_land/UndeadLandDeadTreeAnim1";
import CommonBoat from "../../../prefabs/characters/shared/CommonBoat/CommonBoat";
import VikingBoat from "../../../prefabs/characters/shared/VikingBoat/VikingBoat";
import Corpy from "../../../prefabs/characters/mobs/corpy/Corpy";
import ScenarioPoint from "../../../prefabs/scenario/ScenarioPoint";
import ScenarioRegion from "../../../prefabs/scenario/ScenarioRegion";
import ScenarioRoute from "../../../prefabs/scenario/ScenarioRoute";
import ScenarioGroup from "../../../prefabs/scenario/ScenarioGroup";
import ScenarioCameraShot from "../../../prefabs/scenario/ScenarioCameraShot";
import ScenarioSpawnSet from "../../../prefabs/scenario/ScenarioSpawnSet";
import WoodenGate from "../../../prefabs/buildings/shared/wooden-gate/WoodenGate";
import WoodenTower from "../../../prefabs/buildings/shared/wooden-tower/WoodenTower";
import WoodenWall from "../../../prefabs/buildings/shared/wooden-wall/WoodenWall";
import StoneGate from "../../../prefabs/buildings/tivara/stone-gate/StoneGate";
import Moat from "../../../prefabs/buildings/shared/moat/Moat";
import Drawbridge from "../../../prefabs/buildings/tivara/drawbridge/Drawbridge";
import SpikeTrap from "../../../prefabs/buildings/shared/spike-trap/SpikeTrap";
import ThinIcePiranhasTrap from "../../../prefabs/buildings/skaduwee/ThinIcePiranhasTrap";
import TunnelingBadger from "../../../prefabs/characters/shared/TunnelingBadger/TunnelingBadger";
/* START-USER-IMPORTS */
import TallStoneTower from "../../../prefabs/buildings/tivara/tall-stone-tower/TallStoneTower";
import TallWoodenTower from "../../../prefabs/buildings/shared/tall-wooden-tower/TallWoodenTower";
import GameProbableWaffleScene from "../GameProbableWaffleScene";
import { MAP_RENDER_DEPTH } from "../../tilemap/tilemap.component";
/* END-USER-IMPORTS */

export default class MapRiverCrossing extends GameProbableWaffleScene {
  constructor() {
    super("MapRiverCrossing");

    /* START-USER-CTR-CODE */
    // Write your code here.
    /* END-USER-CTR-CODE */
  }

  editorCreate(): void {
    // tilemap
    const tilemap = this.add.tilemap("tiles_river_crossing");
    tilemap.addTilesetImage("tiles", "tiles_1");
    tilemap.addTilesetImage("tiles_2", "tiles_2");

    // snowWeatherArea
    const snowWeatherArea = this.add.polygon(736, 528, "576 0 1120 272 608 528 160 528 0 384 96 208");
    snowWeatherArea.setOrigin(0, 0);
    snowWeatherArea.isFilled = true;
    snowWeatherArea.fillAlpha = 0.2;

    // westernGrassWeatherArea
    const westernGrassWeatherArea = this.add.polygon(-1216, 208, "608 0 992 128 960 336 704 496 288 512 0 304");
    westernGrassWeatherArea.setOrigin(0, 0);
    westernGrassWeatherArea.isFilled = true;
    westernGrassWeatherArea.fillAlpha = 0.2;

    // southernGrassWeatherArea
    const southernGrassWeatherArea = this.add.polygon(-512, 1024, "320 0 928 48 1344 128 1344 288 608 656 0 352 0 128");
    southernGrassWeatherArea.setOrigin(0, 0);
    southernGrassWeatherArea.isFilled = true;
    southernGrassWeatherArea.fillAlpha = 0.2;

    // dunesWeatherArea
    const dunesWeatherArea = this.add.polygon(
      -960,
      -112,
      "992 0 1472 240 1184 448 1728 688 1760 928 1280 1136 832 1168 416 1184 0 1008 256 784 608 640 320 336"
    );
    dunesWeatherArea.setOrigin(0, 0);
    dunesWeatherArea.isFilled = true;
    dunesWeatherArea.fillAlpha = 0.2;

    // tilemap_level_1
    tilemap.createLayer("TileMap_level_1", ["tiles", "tiles_2"], 0, 0);

    // maurai
    const maurai = new Maurai(this, 160, 608);
    this.add.existing(maurai);

    // garunn
    const garunn = new Garunn(this, 192, 624);
    this.add.existing(garunn);

    // sivra
    const sivra = new Sivra(this, 224, 640);
    this.add.existing(sivra);

    // skardin
    const skardin = new Skardin(this, 256, 656);
    this.add.existing(skardin);

    // spawn
    const spawn = new Spawn(this, 96, 608);
    this.add.existing(spawn);

    // skaduweeGranary
    const skaduweeGranary = new SkaduweeGranary(this, 576, 1088);
    this.add.existing(skaduweeGranary);

    // wall_6
    const wall_6 = new Wall(this, -448, 256);
    this.add.existing(wall_6);

    // skaduweeSiegeWorkshop
    const skaduweeSiegeWorkshop = new SkaduweeSiegeWorkshop(this, 336, 1120);
    this.add.existing(skaduweeSiegeWorkshop);

    // woodenStairs_2
    const woodenStairs_2 = new WoodenStairs(this, 800, 976);
    this.add.existing(woodenStairs_2);

    // christmasTree
    const christmasTree = new ChristmasTree(this, -288, 1200);
    this.add.existing(christmasTree);

    // spawn_1
    const spawn_1 = new Spawn(this, 1248, 800);
    this.add.existing(spawn_1);

    // christmasTree_1
    const christmasTree_1 = new ChristmasTree(this, -128, 1184);
    this.add.existing(christmasTree_1);

    // sheep_2
    const sheep_2 = new Sheep(this, -184, 1272);
    this.add.existing(sheep_2);

    // hedgehog
    const hedgehog = new Hedgehog(this, 256, 1376);
    this.add.existing(hedgehog);

    // tree_11
    const tree_11 = new Tree7(this, 160, 1328);
    this.add.existing(tree_11);

    // wall_7
    const wall_7 = new Wall(this, -416, 272);
    this.add.existing(wall_7);

    // owlery
    const owlery = new Owlery(this, 992, 880);
    this.add.existing(owlery);

    // infantryInn
    const infantryInn = new InfantryInn(this, 1088, 928);
    this.add.existing(infantryInn);

    // ankGuard
    const ankGuard = new AnkGuard(this, -224, 672);
    this.add.existing(ankGuard);

    // temple
    const temple = new Temple(this, -160, 464);
    this.add.existing(temple);

    // skaduweeWorkerMale
    const skaduweeWorkerMale = new SkaduweeWorkerMale(this, 1472, 816);
    this.add.existing(skaduweeWorkerMale);

    // skaduweeWorkerFemale
    const skaduweeWorkerFemale = new SkaduweeWorkerFemale(this, 512, 864);
    this.add.existing(skaduweeWorkerFemale);

    // skaduweeRangedFemale
    const skaduweeRangedFemale = new SkaduweeRangedFemale(this, 1344, 704);
    this.add.existing(skaduweeRangedFemale);

    // skaduweeWarriorMale
    const skaduweeWarriorMale = new SkaduweeWarriorMale(this, 1504, 816);
    this.add.existing(skaduweeWarriorMale);

    // generalWarrior
    const generalWarrior = new GeneralWarrior(this, 128, 1360);
    this.add.existing(generalWarrior);

    // tivaraSlingshotFemale
    const tivaraSlingshotFemale = new TivaraSlingshotFemale(this, -512, 624);
    this.add.existing(tivaraSlingshotFemale);

    // tallGrass_7
    const tallGrass_7 = new TallGrass1(this, -144, 832);
    this.add.existing(tallGrass_7);

    // olival
    const olival = new Olival(this, 128, 768);
    this.add.existing(olival);

    // watchTower
    const watchTower = new WatchTower(this, -384, 288);
    this.add.existing(watchTower);

    // bushDownwardsSmall
    const bushDownwardsSmall = new BushDownwardsSmall(this, -832, 464);
    this.add.existing(bushDownwardsSmall);

    // bushDownwardsLarge
    const bushDownwardsLarge = new BushDownwardsLarge(this, -576, 400);
    this.add.existing(bushDownwardsLarge);

    // bridgeStone
    const bridgeStone = new BridgeStone(this, -64, 864);
    this.add.existing(bridgeStone);

    // blockStone
    const blockStone = new BlockStone2(this, 0, 32);
    this.add.existing(blockStone);

    // blockStone1
    const blockStone1 = new BlockStone1(this, 64, 32);
    this.add.existing(blockStone1);

    // blockStone_1
    const blockStone_1 = new BlockStone1(this, -32, 48);
    this.add.existing(blockStone_1);

    // blockStone_2
    const blockStone_2 = new BlockStone2(this, 32, 48);
    this.add.existing(blockStone_2);

    // blockStone_3
    const blockStone_3 = new BlockStone2(this, 0, 64);
    this.add.existing(blockStone_3);

    // blockStoneTopRightBottomRight
    const blockStoneTopRightBottomRight = new BlockStoneTopRightBottomRight(this, -64, 64);
    this.add.existing(blockStoneTopRightBottomRight);

    // blockStone_4
    const blockStone_4 = new BlockStone1(this, -32, 80);
    this.add.existing(blockStone_4);

    // treeTrunk
    const treeTrunk = new TreeTrunk(this, -672, 528);
    this.add.existing(treeTrunk);

    // rampStoneTopRight
    const rampStoneTopRight = new RampStoneTopRight(this, -64, 80);
    this.add.existing(rampStoneTopRight);

    // blockStone_5
    const blockStone_5 = new BlockStone2(this, 32, -16);
    this.add.existing(blockStone_5);

    // blockStone_6
    const blockStone_6 = new BlockStone2(this, 64, 0);
    this.add.existing(blockStone_6);

    // rockPiles5
    const rockPiles5 = new RockPiles5(this, 64, 160);
    this.add.existing(rockPiles5);

    // blockStone_7
    const blockStone_7 = new BlockStone2(this, 128, 160);
    this.add.existing(blockStone_7);

    // blockStone_8
    const blockStone_8 = new BlockStone2(this, 128, 128);
    this.add.existing(blockStone_8);

    // blockStone_9
    const blockStone_9 = new BlockStone2(this, 128, 96);
    this.add.existing(blockStone_9);

    // blockStone_10
    const blockStone_10 = new BlockStone2(this, 128, 64);
    this.add.existing(blockStone_10);

    // blockStone_11
    const blockStone_11 = new BlockStone2(this, 128, 32);
    this.add.existing(blockStone_11);

    // rockPiles2
    const rockPiles2 = new RockPiles2(this, 160, 176);
    this.add.existing(rockPiles2);

    // rockPiles3
    const rockPiles3 = new RockPiles3(this, 96, 176);
    this.add.existing(rockPiles3);

    // rockPiles
    const rockPiles = new RockPiles2(this, 128, 192);
    this.add.existing(rockPiles);

    // tree4
    const tree4 = new Tree4(this, 128, 0);
    this.add.existing(tree4);

    // tree7
    const tree7 = new Tree7(this, -736, 400);
    this.add.existing(tree7);

    // tree6
    const tree6 = new Tree6(this, -672, 400);
    this.add.existing(tree6);

    // tree_1
    const tree_1 = new Tree7(this, -608, 448);
    this.add.existing(tree_1);

    // tree_2
    const tree_2 = new Tree4(this, -832, 864);
    this.add.existing(tree_2);

    // tree1
    const tree1 = new Tree1(this, -1152, 800);
    this.add.existing(tree1);

    // tree_3
    const tree_3 = new Tree4(this, -448, 960);
    this.add.existing(tree_3);

    // treeTrunk_1
    const treeTrunk_1 = new TreeTrunk(this, -784, 880);
    this.add.existing(treeTrunk_1);

    // tree_4
    const tree_4 = new Tree5(this, 448, 1328);
    this.add.existing(tree_4);

    // tree_5
    const tree_5 = new Tree6(this, 40, 1432);
    this.add.existing(tree_5);

    // bushDry
    const bushDry = new BushDry(this, 768, 1040);
    this.add.existing(bushDry);

    // bushDry_1
    const bushDry_1 = new BushDry(this, -1056, 944);
    this.add.existing(bushDry_1);

    // bushDry_2
    const bushDry_2 = new BushDry(this, 416, 800);
    this.add.existing(bushDry_2);

    // bushDry_3
    const bushDry_3 = new BushDry(this, -224, 160);
    this.add.existing(bushDry_3);

    // bushUpwardsSmall
    const bushUpwardsSmall = new BushUpwardsSmall(this, -128, 80);
    this.add.existing(bushUpwardsSmall);

    // bushDownwardsSmall_1
    const bushDownwardsSmall_1 = new BushDownwardsSmall(this, 224, 1312);
    this.add.existing(bushDownwardsSmall_1);

    // workMill_1
    const workMill_1 = new WorkMill(this, 624, 1240);
    this.add.existing(workMill_1);

    // bushUpwardsSmall_1
    const bushUpwardsSmall_1 = new BushUpwardsSmall(this, 32, 1440);
    this.add.existing(bushUpwardsSmall_1);

    // bushDry_4
    const bushDry_4 = new BushDry(this, -1024, 768);
    this.add.existing(bushDry_4);

    // tree
    const tree = new Tree5(this, -704, 480);
    this.add.existing(tree);

    // workMill
    const workMill = new WorkMill(this, -544, 512);
    this.add.existing(workMill);

    // blockStone_12
    const blockStone_12 = new BlockStone1(this, 384, 976);
    this.add.existing(blockStone_12);

    // blockStoneWater1
    const blockStoneWater1 = new BlockStoneWater1(this, 416, 928);
    this.add.existing(blockStoneWater1);

    // blockStoneWater4
    const blockStoneWater4 = new BlockStoneWater4(this, 384, 944);
    this.add.existing(blockStoneWater4);

    // blockStoneWater3
    const blockStoneWater3 = new BlockStoneWater3(this, 448, 976);
    this.add.existing(blockStoneWater3);

    // blockStoneWater
    const blockStoneWater = new BlockStoneWater4(this, 416, 992);
    this.add.existing(blockStoneWater);

    // rockPiles_1
    const rockPiles_1 = new RockPiles5(this, 352, 992);
    this.add.existing(rockPiles_1);

    // tree_6
    const tree_6 = new Tree7(this, 384, 1328);
    this.add.existing(tree_6);

    // tree_7
    const tree_7 = new Tree6(this, 320, 1392);
    this.add.existing(tree_7);

    // tree_8
    const tree_8 = new Tree7(this, 512, 1328);
    this.add.existing(tree_8);

    // tree_9
    const tree_9 = new Tree5(this, 384, 1376);
    this.add.existing(tree_9);

    // tree_10
    const tree_10 = new Tree7(this, 192, 1456);
    this.add.existing(tree_10);

    // tree_13
    const tree_13 = new Tree7(this, 128, 1520);
    this.add.existing(tree_13);

    // tree5
    const tree5 = new Tree5(this, -800, 464);
    this.add.existing(tree5);

    // skaduweeOwl
    const skaduweeOwl = new SkaduweeOwl(this, 832, 856);
    this.add.existing(skaduweeOwl);

    // tree10
    const tree10 = new Tree10(this, 320, 672);
    this.add.existing(tree10);

    // tree9
    const tree9 = new Tree9(this, 352, 512);
    this.add.existing(tree9);

    // tree_14
    const tree_14 = new Tree11(this, -256, 176);
    this.add.existing(tree_14);

    // sheep
    const sheep = new Sheep(this, -152, 1248);
    this.add.existing(sheep);

    // fenceTop
    const fenceTop = new FenceTop(this, -192, 1184);
    this.add.existing(fenceTop);

    // fenceTopRight
    const fenceTopRight = new FenceTopRight(this, -160, 1200);
    this.add.existing(fenceTopRight);

    // sheep_1
    const sheep_1 = new Sheep(this, -192, 1232);
    this.add.existing(sheep_1);

    // fenceTopRight_1
    const fenceTopRight_1 = new FenceTopRight(this, -128, 1216);
    this.add.existing(fenceTopRight_1);

    // fenceTopRight_2
    const fenceTopRight_2 = new FenceTopRight(this, -96, 1232);
    this.add.existing(fenceTopRight_2);

    // fenceTopRight_3
    const fenceTopRight_3 = new FenceTopRight(this, -64, 1248);
    this.add.existing(fenceTopRight_3);

    // fenceTopLeft
    const fenceTopLeft = new FenceTopLeft(this, -224, 1200);
    this.add.existing(fenceTopLeft);

    // fenceTopLeft_1
    const fenceTopLeft_1 = new FenceTopLeft(this, -256, 1216);
    this.add.existing(fenceTopLeft_1);

    // fenceTopLeft_2
    const fenceTopLeft_2 = new FenceTopLeft(this, -288, 1232);
    this.add.existing(fenceTopLeft_2);

    // fenceBottomLeft
    const fenceBottomLeft = new FenceBottomLeft(this, -256, 1280);
    this.add.existing(fenceBottomLeft);

    // fenceBottomLeft_3
    const fenceBottomLeft_3 = new FenceBottomLeft(this, -288, 1264);
    this.add.existing(fenceBottomLeft_3);

    // fenceBottomLeft_1
    const fenceBottomLeft_1 = new FenceBottomLeft(this, -224, 1296);
    this.add.existing(fenceBottomLeft_1);

    // fenceBottomLeft_2
    const fenceBottomLeft_2 = new FenceBottomLeft(this, -192, 1312);
    this.add.existing(fenceBottomLeft_2);

    // fenceBottomRight
    const fenceBottomRight = new FenceBottomRight(this, -96, 1296);
    this.add.existing(fenceBottomRight);

    // fenceBottomRight_2
    const fenceBottomRight_2 = new FenceBottomRight(this, -64, 1280);
    this.add.existing(fenceBottomRight_2);

    // fenceBottomRight_1
    const fenceBottomRight_1 = new FenceBottomRight(this, -128, 1312);
    this.add.existing(fenceBottomRight_1);

    // fenceBottom
    const fenceBottom = new FenceBottom(this, -160, 1328);
    this.add.existing(fenceBottom);

    // stonePile
    const stonePile = new StonePile(this, 736, 1200);
    this.add.existing(stonePile);

    // stonePile_1
    const stonePile_1 = new StonePile(this, -544, 304);
    this.add.existing(stonePile_1);

    // stonePile_2
    const stonePile_2 = new StonePile(this, -576, 320);
    this.add.existing(stonePile_2);

    // stonePile_3
    const stonePile_3 = new StonePile(this, -544, 336);
    this.add.existing(stonePile_3);

    // stonePile_4
    const stonePile_4 = new StonePile(this, 736, 1168);
    this.add.existing(stonePile_4);

    // stonePile_5
    const stonePile_5 = new StonePile(this, 704, 1184);
    this.add.existing(stonePile_5);

    // minerals
    const minerals = new Minerals(this, -224, 224);
    this.add.existing(minerals);

    // minerals_1
    const minerals_1 = new Minerals(this, -192, 208);
    this.add.existing(minerals_1);

    // minerals_2
    const minerals_2 = new Minerals(this, -192, 240);
    this.add.existing(minerals_2);

    // minerals_3
    const minerals_3 = new Minerals(this, -160, 224);
    this.add.existing(minerals_3);

    // minerals_4
    const minerals_4 = new Minerals(this, -256, 240);
    this.add.existing(minerals_4);

    // minerals_5
    const minerals_5 = new Minerals(this, -224, 256);
    this.add.existing(minerals_5);

    // tallGrass_5
    const tallGrass_5 = new TallGrass3(this, -400, 800);
    this.add.existing(tallGrass_5);

    // tallGrass7
    const tallGrass7 = new TallGrass7(this, -352, 816);
    this.add.existing(tallGrass7);

    // tallGrass
    const tallGrass = new TallGrass7(this, -320, 832);
    this.add.existing(tallGrass);

    // tallGrass_1
    const tallGrass_1 = new TallGrass7(this, -224, 848);
    this.add.existing(tallGrass_1);

    // tallGrass1
    const tallGrass1 = new TallGrass1(this, -288, 784);
    this.add.existing(tallGrass1);

    // tallGrass_2
    const tallGrass_2 = new TallGrass1(this, -320, 768);
    this.add.existing(tallGrass_2);

    // tallGrass_3
    const tallGrass_3 = new TallGrass1(this, -176, 816);
    this.add.existing(tallGrass_3);

    // tallGrass2
    const tallGrass2 = new TallGrass2(this, -240, 800);
    this.add.existing(tallGrass2);

    // tallGrass_4
    const tallGrass_4 = new TallGrass1(this, -208, 800);
    this.add.existing(tallGrass_4);

    // tallGrass6
    const tallGrass6 = new TallGrass6(this, -288, 848);
    this.add.existing(tallGrass6);

    // tallGrass4
    const tallGrass4 = new TallGrass4(this, -256, 864);
    this.add.existing(tallGrass4);

    // tallGrass3
    const tallGrass3 = new TallGrass3(this, -352, 752);
    this.add.existing(tallGrass3);

    // tallGrass_8
    const tallGrass_8 = new TallGrass1(this, 32, 896);
    this.add.existing(tallGrass_8);

    // tallGrass0
    const tallGrass0 = new TallGrass0(this, 64, 912);
    this.add.existing(tallGrass0);

    // tallGrass5
    const tallGrass5 = new TallGrass5(this, -32, 928);
    this.add.existing(tallGrass5);

    // tallGrass_6
    const tallGrass_6 = new TallGrass3(this, 0, 880);
    this.add.existing(tallGrass_6);

    // reeds1
    const reeds1 = new Reeds1(this, -352, 800);
    this.add.existing(reeds1);

    // reeds
    const reeds = new Reeds1(this, -288, 832);
    this.add.existing(reeds);

    // reeds_1
    const reeds_1 = new Reeds1(this, -256, 784);
    this.add.existing(reeds_1);

    // reeds_2
    const reeds_2 = new Reeds1(this, -160, 800);
    this.add.existing(reeds_2);

    // reeds_3
    const reeds_3 = new Reeds1(this, 64, 896);
    this.add.existing(reeds_3);

    // reeds_4
    const reeds_4 = new Reeds1(this, -224, 832);
    this.add.existing(reeds_4);

    // tivaraWorkerFemale
    const tivaraWorkerFemale = new TivaraWorkerFemale(this, -672, 1024);
    this.add.existing(tivaraWorkerFemale);

    // tivaraWorkerMale
    const tivaraWorkerMale = new TivaraWorkerMale(this, -512, 672);
    this.add.existing(tivaraWorkerMale);

    // wall
    const wall = new Wall(this, 512, 768);
    this.add.existing(wall);

    // stairs
    const stairs = new Stairs(this, 480, 784);
    this.add.existing(stairs);

    // stairs_1
    const stairs_1 = new Stairs(this, 544, 752);
    this.add.existing(stairs_1);

    // stairs_2
    const stairs_2 = new Stairs(this, -480, 272);
    this.add.existing(stairs_2);

    // shark
    const shark = new Shark(this, 928, 480);
    this.add.existing(shark);

    // seagulls
    const seagulls = new SoundEffectMarker(this, 1024, 536);
    this.add.existing(seagulls);

    // waterSeagull
    const waterSeagull = new WaterSeagull(this, 1008, 536);
    this.add.existing(waterSeagull);

    // water flowing
    const water_flowing = new SoundEffectMarker(this, 704, 896);
    this.add.existing(water_flowing);

    // water flowing_1
    const water_flowing_1 = new SoundEffectMarker(this, -32, 896);
    this.add.existing(water_flowing_1);

    // water flowing_2
    const water_flowing_2 = new SoundEffectMarker(this, -704, 672);
    this.add.existing(water_flowing_2);

    // birds
    const birds = new SoundEffectMarker(this, 192, 1376);
    this.add.existing(birds);

    // birds_1
    const birds_1 = new SoundEffectMarker(this, -640, 368);
    this.add.existing(birds_1);

    // skaduweeRangedFemale_1
    const skaduweeRangedFemale_1 = new SkaduweeRangedFemale(this, -224, 768);
    this.add.existing(skaduweeRangedFemale_1);

    // skaduweeMagicianFemale
    const skaduweeMagicianFemale = new SkaduweeMagicianFemale(this, -640, 560);
    this.add.existing(skaduweeMagicianFemale);

    // skaduweeWarriorMale_1
    const skaduweeWarriorMale_1 = new SkaduweeWarriorMale(this, -582, 597);
    this.add.existing(skaduweeWarriorMale_1);

    // skaduweeWorkerFemale_1
    const skaduweeWorkerFemale_1 = new SkaduweeWorkerFemale(this, -576, 656);
    this.add.existing(skaduweeWorkerFemale_1);

    // skaduweeWorkerMale_1
    const skaduweeWorkerMale_1 = new SkaduweeWorkerMale(this, -728, 557);
    this.add.existing(skaduweeWorkerMale_1);

    // skaduweeOwl_1
    const skaduweeOwl_1 = new SkaduweeOwl(this, -416, 592);
    this.add.existing(skaduweeOwl_1);

    // fenceRight_2
    const fenceRight_2 = new FenceRightCorner(this, -48, 1264);
    this.add.existing(fenceRight_2);

    // fenceLeft_1
    const fenceLeft_1 = new FenceLeftCorner(this, -296, 1248);
    this.add.existing(fenceLeft_1);

    // tree8
    const tree8 = new Tree8(this, 1120, 968);
    this.add.existing(tree8);

    // leaflessTree
    const leaflessTree = new LeaflessTree(this, 1296, 904);
    this.add.existing(leaflessTree);

    // treeTrunk_2
    const treeTrunk_2 = new TreeTrunk(this, 1072, 992);
    this.add.existing(treeTrunk_2);

    // fallenTree
    const fallenTree = new FallenTree(this, 1208, 936);
    this.add.existing(fallenTree);

    // rockPiles6
    const rockPiles6 = new RockPiles6(this, 1088, 1040);
    this.add.existing(rockPiles6);

    // rockPiles1
    const rockPiles1 = new RockPiles1(this, 1176, 992);
    this.add.existing(rockPiles1);

    // rockPiles1_1
    const rockPiles1_1 = new RockPiles1(this, 1128, 1016);
    this.add.existing(rockPiles1_1);

    // rockPiles2_1
    const rockPiles2_1 = new RockPiles2(this, 1064, 1024);
    this.add.existing(rockPiles2_1);

    // rockPiles3_1
    const rockPiles3_1 = new RockPiles3(this, 1144, 976);
    this.add.existing(rockPiles3_1);

    // rockPiles5_1
    const rockPiles5_1 = new RockPiles5(this, 1208, 976);
    this.add.existing(rockPiles5_1);

    // rockPiles6_1
    const rockPiles6_1 = new RockPiles6(this, 1184, 960);
    this.add.existing(rockPiles6_1);

    // rockPiles1_2
    const rockPiles1_2 = new RockPiles1(this, 1096, 968);
    this.add.existing(rockPiles1_2);

    // tree7_1
    const tree7_1 = new Tree7(this, 1256, 928);
    this.add.existing(tree7_1);

    // foliage_river_water_lily_png
    const foliage_river_water_lily_png = this.add.image(96, 960, "outside", "foliage/river/water lily.png");
    foliage_river_water_lily_png.scaleX = 0.5;
    foliage_river_water_lily_png.scaleY = 0.5;

    // foliage_river_water_lily_png_1
    const foliage_river_water_lily_png_1 = this.add.image(32, 928, "outside", "foliage/river/water lily.png");
    foliage_river_water_lily_png_1.scaleX = 0.5;
    foliage_river_water_lily_png_1.scaleY = 0.5;
    foliage_river_water_lily_png_1.flipX = true;

    // toxicFrog
    const toxicFrog = new ToxicFrog(this, 32, 928);
    this.add.existing(toxicFrog);

    // toxicFrog_1
    const toxicFrog_1 = new ToxicFrog(this, 96, 960);
    this.add.existing(toxicFrog_1);
    toxicFrog_1.flipX = true;
    toxicFrog_1.flipY = false;

    // toxicFrog_2
    const toxicFrog_2 = new ToxicFrog(this, -184, 848);
    this.add.existing(toxicFrog_2);

    // toxicFrog_3
    const toxicFrog_3 = new ToxicFrog(this, -224, 808);
    this.add.existing(toxicFrog_3);
    toxicFrog_3.flipX = true;
    toxicFrog_3.flipY = false;

    // wolf
    const wolf = new Wolf(this, -320, 1216);
    this.add.existing(wolf);

    // stag
    const stag = new Stag(this, 80, 1400);
    this.add.existing(stag);

    // boar
    const boar = new Boar(this, 224, 1264);
    this.add.existing(boar);

    // badger
    const badger = new Badger(this, 24, 1072);
    this.add.existing(badger);

    // tree_12
    const tree_12 = new Tree7(this, 1424, 712);
    this.add.existing(tree_12);

    // tree_15
    const tree_15 = new Tree7(this, 1280, 656);
    this.add.existing(tree_15);

    // tree_16
    const tree_16 = new Tree1(this, 1568, 800);
    this.add.existing(tree_16);

    // tree_17
    const tree_17 = new Tree4(this, 960, 720);
    this.add.existing(tree_17);

    // emberstone
    const emberstone = new Emberstone(this, 896, 864);
    this.add.existing(emberstone);

    // miningCamp
    const miningCamp = new MiningCamp(this, -96, 160);
    this.add.existing(miningCamp);

    // frostForge
    const frostForge = new FrostForge(this, 672, 560);
    this.add.existing(frostForge);

    // infantryInn_1
    const infantryInn_1 = new InfantryInn(this, 704, 688);
    this.add.existing(infantryInn_1);

    // owlery_1
    const owlery_1 = new Owlery(this, 480, 544);
    this.add.existing(owlery_1);

    // emberstone_1
    const emberstone_1 = new Emberstone(this, 512, 640);
    this.add.existing(emberstone_1);

    // minerals_6
    const minerals_6 = new Minerals(this, 928, 1120);
    this.add.existing(minerals_6);

    // minerals_7
    const minerals_7 = new Minerals(this, 896, 1136);
    this.add.existing(minerals_7);

    // minerals_8
    const minerals_8 = new Minerals(this, 864, 1120);
    this.add.existing(minerals_8);

    // minerals_9
    const minerals_9 = new Minerals(this, 896, 1104);
    this.add.existing(minerals_9);

    // minerals_10
    const minerals_10 = new Minerals(this, 832, 1104);
    this.add.existing(minerals_10);

    // centurion
    const centurion = new Centurion(this, -1472, 800);
    this.add.existing(centurion);

    // cyclops
    const cyclops = new Cyclops(this, -1257, 910);
    this.add.existing(cyclops);

    // minotaur
    const minotaur = new Minotaur(this, -1344, 816);
    this.add.existing(minotaur);

    // mummy
    const mummy = new Mummy(this, -1173, 944);
    this.add.existing(mummy);

    // orcBoomerang
    const orcBoomerang = new OrcBoomerang(this, -1088, 896);
    this.add.existing(orcBoomerang);

    // orcMagician
    const orcMagician = new OrcMagician(this, -1112, 954);
    this.add.existing(orcMagician);

    // orcWarrior
    const orcWarrior = new OrcWarrior(this, -1056, 992);
    this.add.existing(orcWarrior);

    // pirateScimitar
    const pirateScimitar = new PirateScimitar(this, -1016, 1004);
    this.add.existing(pirateScimitar);

    // pirateSwordsman
    const pirateSwordsman = new PirateSwordsman(this, -975, 1016);
    this.add.existing(pirateSwordsman);

    // skeletonBowman
    const skeletonBowman = new SkeletonBowman(this, -908, 1019);
    this.add.existing(skeletonBowman);

    // skeletonMelee
    const skeletonMelee = new SkeletonMelee(this, -870, 1034);
    this.add.existing(skeletonMelee);

    // skeletonScythe
    const skeletonScythe = new SkeletonScythe(this, -841, 1060);
    this.add.existing(skeletonScythe);

    // skeletonSwordsman
    const skeletonSwordsman = new SkeletonSwordsman(this, -800, 1067);
    this.add.existing(skeletonSwordsman);

    // zombie1
    const zombie1 = new Zombie1(this, -942, 894);
    this.add.existing(zombie1);

    // zombie2
    const zombie2 = new Zombie2(this, -918, 904);
    this.add.existing(zombie2);

    // zombie3
    const zombie3 = new Zombie3(this, -886, 905);
    this.add.existing(zombie3);

    // tivaraAlchemist
    const tivaraAlchemist = new TivaraAlchemist(this, -384, 656);
    this.add.existing(tivaraAlchemist);

    // tivaraMacemanMale
    const tivaraMacemanMale = new TivaraMacemanMale(this, -480, 336);
    this.add.existing(tivaraMacemanMale);

    // black_grouse
    const black_grouse = new BlackGrouse(this, -481, 1169);
    this.add.existing(black_grouse);

    // boar2
    const boar2 = new Boar2(this, -492, 1233);
    this.add.existing(boar2);

    // bull
    const bull = new Bull(this, -446, 1127);
    this.add.existing(bull);

    // calf
    const calf = new Calf(this, -516, 1112);
    this.add.existing(calf);

    // chick
    const chick = new Chick(this, -580, 1135);
    this.add.existing(chick);

    // deer
    const deer = new Deer(this, -555, 1085);
    this.add.existing(deer);

    // fox
    const fox = new Fox(this, -384, 1104);
    this.add.existing(fox);

    // hare
    const hare = new Hare(this, -527, 1204);
    this.add.existing(hare);

    // lamb
    const lamb = new Lamb(this, -576, 1184);
    this.add.existing(lamb);

    // piglet
    const piglet = new Piglet(this, -450, 1044);
    this.add.existing(piglet);

    // rooster
    const rooster = new Rooster(this, -341, 1042);
    this.add.existing(rooster);

    // sheep2
    const sheep2 = new Sheep2(this, -384, 1056);
    this.add.existing(sheep2);

    // turkey
    const turkey = new Turkey(this, -277, 1088);
    this.add.existing(turkey);

    // banshee
    const banshee = new Banshee(this, -704, 1152);
    this.add.existing(banshee);

    // bigWaterSlime
    const bigWaterSlime = new BigWaterSlime(this, -708, 1060);
    this.add.existing(bigWaterSlime);

    // fireSlime
    const fireSlime = new FireSlime(this, -638, 1021);
    this.add.existing(fireSlime);

    // smallWaterSlime
    const smallWaterSlime = new SmallWaterSlime(this, -640, 1088);
    this.add.existing(smallWaterSlime);

    // eartGolem
    const eartGolem = new EarthGolem(this, -1008, 640);
    this.add.existing(eartGolem);

    // stoneGolem
    const stoneGolem = new StoneGolem(this, -1184, 664);
    this.add.existing(stoneGolem);

    // metalGolem
    const metalGolem = new MetalGolem(this, -896, 656);
    this.add.existing(metalGolem);

    // minotaur2
    const minotaur2 = new Minotaur2(this, -544, 1008);
    this.add.existing(minotaur2);

    // medusa
    const medusa = new Medusa(this, -208, 336);
    this.add.existing(medusa);

    // flowerMonster
    const flowerMonster = new FlowerMonster(this, 432, 680);
    this.add.existing(flowerMonster);

    // flyingDemonBlue
    const flyingDemonBlue = new FlyingDemonBlue(this, -622, 932);
    this.add.existing(flyingDemonBlue);

    // flyingDemonRed
    const flyingDemonRed = new FlyingDemonRed(this, -340, 936);
    this.add.existing(flyingDemonRed);

    // mushroomWarrior
    const mushroomWarrior = new MushroomWarrior(this, -288, 992);
    this.add.existing(mushroomWarrior);

    // pumpkinWarlock
    const pumpkinWarlock = new PumpkinWarlock(this, -416, 1264);
    this.add.existing(pumpkinWarlock);

    // pumpkinWarlockBat
    const pumpkinWarlockBat = new PumpkinWarlockBat(this, -365, 1306);
    this.add.existing(pumpkinWarlockBat);

    // pumpkinWarlockPumpkin
    const pumpkinWarlockPumpkin = new PumpkinWarlockPumpkin(this, -448, 1312);
    this.add.existing(pumpkinWarlockPumpkin);

    // sandWorm
    const sandWorm = new SandWorm(this, -752, 760);
    this.add.existing(sandWorm);

    // forestWendigo
    const forestWendigo = new ForestWendigo(this, -1072, 720);
    this.add.existing(forestWendigo);

    // snowWendigo
    const snowWendigo = new SnowWendigo(this, -960, 720);
    this.add.existing(snowWendigo);

    // field
    const field = new Field(this, -256, 560);
    this.add.existing(field);

    // tivaraGranary
    const tivaraGranary = new TivaraGranary(this, -64, 232);
    this.add.existing(tivaraGranary);

    // tivaraDock
    const tivaraDock = new TivaraDock(this, 96, 368);
    this.add.existing(tivaraDock);

    // tivaraSiegeWorkshop
    const tivaraSiegeWorkshop = new TivaraSiegeWorkshop(this, -320, 760);
    this.add.existing(tivaraSiegeWorkshop);

    // skaduweeDock
    const skaduweeDock = new SkaduweeDock(this, 1104, 632);
    this.add.existing(skaduweeDock);

    // catapult
    const catapult = new Catapult(this, -480, 760);
    this.add.existing(catapult);

    // ballista
    const ballista = new Ballista(this, -416, 816);
    this.add.existing(ballista);

    // cannon
    const cannon = new Cannon(this, -352, 864);
    this.add.existing(cannon);

    // catapult_1
    const catapult_1 = new Catapult(this, 880, 936);
    this.add.existing(catapult_1);

    // ballista_1
    const ballista_1 = new Ballista(this, 960, 952);
    this.add.existing(ballista_1);

    // cannon_1
    const cannon_1 = new Cannon(this, 880, 1040);
    this.add.existing(cannon_1);

    // heavyCatapult_1
    const heavyCatapult_1 = new HeavyCatapult(this, -512, 944);
    this.add.existing(heavyCatapult_1);

    // eliteCatapult_1
    const eliteCatapult_1 = new Catapult(this, -576, 816);
    this.add.existing(eliteCatapult_1);

    // eliteBallista_1
    const eliteBallista_1 = new Ballista(this, -576, 880);
    this.add.existing(eliteBallista_1);

    // heavyCatapult_2
    const heavyCatapult_2 = new HeavyCatapult(this, 992, 1088);
    this.add.existing(heavyCatapult_2);

    // eliteCatapult_2
    const eliteCatapult_2 = new Catapult(this, 1056, 992);
    this.add.existing(eliteCatapult_2);

    // eliteBallista_2
    const eliteBallista_2 = new Ballista(this, 1056, 1056);
    this.add.existing(eliteBallista_2);

    // woodlandTree
    const woodlandTree = new WoodlandTree(this, -912, 496);
    this.add.existing(woodlandTree);

    // autumnTree
    const autumnTree = new AutumnTree(this, -512, 440);
    this.add.existing(autumnTree);

    // floweringTree
    const floweringTree = new FloweringTree(this, 224, 136);
    this.add.existing(floweringTree);

    // mossyTree
    const mossyTree = new MossyTree(this, -112, 1352);
    this.add.existing(mossyTree);

    // brokenTree
    const brokenTree = new BrokenTree(this, 560, 1312);
    this.add.existing(brokenTree);

    // burnedTree
    const burnedTree = new BurnedTree(this, 320, 968);
    this.add.existing(burnedTree);

    // festiveFir
    const festiveFir = new FestiveFir(this, -48, 1384);
    this.add.existing(festiveFir);

    // snowyChristmasTree
    const snowyChristmasTree = new SnowyChristmasTree(this, 1424, 872);
    this.add.existing(snowyChristmasTree);

    // snowyTree
    const snowyTree = new SnowyTree(this, 1216, 944);
    this.add.existing(snowyTree);

    // tropicalPalm
    const tropicalPalm = new TropicalPalm(this, 416, 528);
    this.add.existing(tropicalPalm);

    // ornamentalFruitTree
    const ornamentalFruitTree = new OrnamentalFruitTree(this, -16, 1456);
    this.add.existing(ornamentalFruitTree);

    // bananaTree
    const bananaTree = new BananaTree(this, 288, 1440);
    this.add.existing(bananaTree);

    // coconutTree
    const coconutTree = new CoconutTree(this, 320, 1432);
    this.add.existing(coconutTree);

    // lemonTree
    const lemonTree = new LemonTree(this, 352, 1416);
    this.add.existing(lemonTree);

    // plumTree
    const plumTree = new PlumTree(this, 400, 1400);
    this.add.existing(plumTree);

    // redAppleTree
    const redAppleTree = new RedAppleTree(this, 432, 1384);
    this.add.existing(redAppleTree);

    // undeadLandDeadTreeAnim3
    const undeadLandDeadTreeAnim3 = new UndeadLandDeadTreeAnim3(this, 181, 803);
    this.add.existing(undeadLandDeadTreeAnim3);

    // undeadLandDeadTreeAnim2
    const undeadLandDeadTreeAnim2 = new UndeadLandDeadTreeAnim2(this, 319, 808);
    this.add.existing(undeadLandDeadTreeAnim2);

    // undeadLandDeadTreeAnim1
    const undeadLandDeadTreeAnim1 = new UndeadLandDeadTreeAnim1(this, 224, 912);
    this.add.existing(undeadLandDeadTreeAnim1);

    // commonBoat
    const commonBoat = new CommonBoat(this, 192, 272);
    this.add.existing(commonBoat);

    // vikingBoat
    const vikingBoat = new VikingBoat(this, 928, 496);
    this.add.existing(vikingBoat);

    // corpy
    const corpy = new Corpy(this, -416, 456);
    this.add.existing(corpy);

    // wakePoint
    const wakePoint = new ScenarioPoint(this, -192, 816);
    this.add.existing(wakePoint);

    // largePondDropPoint
    const largePondDropPoint = new ScenarioPoint(this, 64, 944);
    this.add.existing(largePondDropPoint);

    // frogFallbackPoint
    const frogFallbackPoint = new ScenarioPoint(this, 16, 912);
    this.add.existing(frogFallbackPoint);

    // bridgeCrossingPoint
    const bridgeCrossingPoint = new ScenarioPoint(this, -416, 456);
    this.add.existing(bridgeCrossingPoint);

    // captiveRescuePointA
    const captiveRescuePointA = new ScenarioPoint(this, -672, 608);
    this.add.existing(captiveRescuePointA);

    // captiveRescuePointB
    const captiveRescuePointB = new ScenarioPoint(this, -720, 640);
    this.add.existing(captiveRescuePointB);

    // caveFallbackPoint
    const caveFallbackPoint = new ScenarioPoint(this, -976, 800);
    this.add.existing(caveFallbackPoint);

    // boarClearingPoint
    const boarClearingPoint = new ScenarioPoint(this, 224, 1264);
    this.add.existing(boarClearingPoint);

    // sheepClearingPoint
    const sheepClearingPoint = new ScenarioPoint(this, -176, 1248);
    this.add.existing(sheepClearingPoint);

    // disguisePreparationPoint
    const disguisePreparationPoint = new ScenarioPoint(this, -560, 1088);
    this.add.existing(disguisePreparationPoint);

    // cyclopsApproachPoint
    const cyclopsApproachPoint = new ScenarioPoint(this, -1056, 928);
    this.add.existing(cyclopsApproachPoint);

    // cyclopsExitPoint
    const cyclopsExitPoint = new ScenarioPoint(this, -1392, 960);
    this.add.existing(cyclopsExitPoint);

    // corpyNestFocusPoint
    const corpyNestFocusPoint = new ScenarioPoint(this, 1088, 928);
    this.add.existing(corpyNestFocusPoint);

    // counterattackPointA
    const counterattackPointA = new ScenarioPoint(this, -32, 1184);
    this.add.existing(counterattackPointA);

    // counterattackPointB
    const counterattackPointB = new ScenarioPoint(this, -320, 1152);
    this.add.existing(counterattackPointB);

    // heroRecoveryPoint
    const heroRecoveryPoint = new ScenarioPoint(this, -896, 832);
    this.add.existing(heroRecoveryPoint);

    // bridgeAttackerPoint
    const bridgeAttackerPoint = new ScenarioPoint(this, -496, 480);
    this.add.existing(bridgeAttackerPoint);

    // wakePondRegion
    const wakePondRegion = new ScenarioRegion(this, -288, 736, 256, 224);
    this.add.existing(wakePondRegion);

    // frogPickupRegion
    const frogPickupRegion = new ScenarioRegion(this, -272, 744, 192, 176);
    this.add.existing(frogPickupRegion);

    // frogDropRegion
    const frogDropRegion = new ScenarioRegion(this, -16, 880, 208, 176);
    this.add.existing(frogDropRegion);

    // dryCanyonLoreRegion
    const dryCanyonLoreRegion = new ScenarioRegion(this, -448, 704, 320, 176);
    this.add.existing(dryCanyonLoreRegion);

    // bridgeGuardianRegion
    const bridgeGuardianRegion = new ScenarioRegion(this, -544, 352, 288, 240);
    this.add.existing(bridgeGuardianRegion);

    // captiveRescueRegion
    const captiveRescueRegion = new ScenarioRegion(this, -800, 512, 272, 240);
    this.add.existing(captiveRescueRegion);

    // cyclopsDetectionRegion
    const cyclopsDetectionRegion = new ScenarioRegion(this, -1408, 704, 576, 416);
    this.add.existing(cyclopsDetectionRegion);

    // stealthCorridorRegion
    const stealthCorridorRegion = new ScenarioRegion(this, -1056, 1008, 416, 176);
    this.add.existing(stealthCorridorRegion);

    // caveFallbackRegion
    const caveFallbackRegion = new ScenarioRegion(this, -1056, 736, 224, 224);
    this.add.existing(caveFallbackRegion);

    // boarClearingRegion
    const boarClearingRegion = new ScenarioRegion(this, 128, 1168, 256, 224);
    this.add.existing(boarClearingRegion);

    // sheepClearingRegion
    const sheepClearingRegion = new ScenarioRegion(this, -320, 1120, 352, 256);
    this.add.existing(sheepClearingRegion);

    // disguisePreparationRegion
    const disguisePreparationRegion = new ScenarioRegion(this, -672, 1008, 256, 224);
    this.add.existing(disguisePreparationRegion);

    // cyclopsFoolRegion
    const cyclopsFoolRegion = new ScenarioRegion(this, -1168, 832, 288, 224);
    this.add.existing(cyclopsFoolRegion);

    // cyclopsExitRegion
    const cyclopsExitRegion = new ScenarioRegion(this, -1488, 864, 224, 224);
    this.add.existing(cyclopsExitRegion);

    // counterattackTriggerRegion
    const counterattackTriggerRegion = new ScenarioRegion(this, -352, 1088, 448, 320);
    this.add.existing(counterattackTriggerRegion);

    // cyclopsPatrolRoute
    const cyclopsPatrolRoute = new ScenarioRoute(this, -1200, 928);
    this.add.existing(cyclopsPatrolRoute);

    // stealthRoute
    const stealthRoute = new ScenarioRoute(this, -832, 1056);
    this.add.existing(stealthRoute);

    // bridgeAttackRoute
    const bridgeAttackRoute = new ScenarioRoute(this, -448, 480);
    this.add.existing(bridgeAttackRoute);

    // counterattackRoute
    const counterattackRoute = new ScenarioRoute(this, -160, 1184);
    this.add.existing(counterattackRoute);

    // requiredFrogGroup
    const requiredFrogGroup = new ScenarioGroup(this, -208, 832);
    this.add.existing(requiredFrogGroup);

    // captiveMeleeGroup
    const captiveMeleeGroup = new ScenarioGroup(this, -696, 624);
    this.add.existing(captiveMeleeGroup);

    // missionSheepGroup
    const missionSheepGroup = new ScenarioGroup(this, -176, 1248);
    this.add.existing(missionSheepGroup);

    // disguiseTargetGroup
    const disguiseTargetGroup = new ScenarioGroup(this, -560, 1088);
    this.add.existing(disguiseTargetGroup);

    // pondIntroShot
    const pondIntroShot = new ScenarioCameraShot(this, -160, 848);
    this.add.existing(pondIntroShot);

    // bridgeRevealShot
    const bridgeRevealShot = new ScenarioCameraShot(this, -416, 456);
    this.add.existing(bridgeRevealShot);

    // cyclopsWarningShot
    const cyclopsWarningShot = new ScenarioCameraShot(this, -1257, 910);
    this.add.existing(cyclopsWarningShot);

    // sheepClearingShot
    const sheepClearingShot = new ScenarioCameraShot(this, -176, 1248);
    this.add.existing(sheepClearingShot);

    // counterattackShot
    const counterattackShot = new ScenarioCameraShot(this, -160, 1184);
    this.add.existing(counterattackShot);

    // cyclopsFooledShot
    const cyclopsFooledShot = new ScenarioCameraShot(this, -1120, 928);
    this.add.existing(cyclopsFooledShot);

    // missionOutroShot
    const missionOutroShot = new ScenarioCameraShot(this, -1392, 960);
    this.add.existing(missionOutroShot);

    // captiveSpawnSet
    const captiveSpawnSet = new ScenarioSpawnSet(this, -696, 624);
    this.add.existing(captiveSpawnSet);

    // bridgeBlockerSpawnSet
    const bridgeBlockerSpawnSet = new ScenarioSpawnSet(this, -496, 480);
    this.add.existing(bridgeBlockerSpawnSet);

    // corpyCounterattackSpawnSet
    const corpyCounterattackSpawnSet = new ScenarioSpawnSet(this, -160, 1184);
    this.add.existing(corpyCounterattackSpawnSet);

    // banshee_1
    const banshee_1 = new Banshee(this, -320, 400);
    this.add.existing(banshee_1);

    // woodenGate_1
    const woodenGate_1 = new WoodenGate(this, -32, 744);
    this.add.existing(woodenGate_1);

    // woodenTower_2
    const woodenTower_2 = new WoodenTower(this, 704, 952);
    this.add.existing(woodenTower_2);

    // woodenStairs_1
    const woodenStairs_1 = new WoodenStairs(this, 176, 872);
    this.add.existing(woodenStairs_1);

    // woodenWall_1
    const woodenWall_1 = new WoodenWall(this, -96, 776);
    this.add.existing(woodenWall_1);

    // woodenWall_4
    const woodenWall_4 = new WoodenWall(this, 736, 976);
    this.add.existing(woodenWall_4);

    // woodenTower_1
    const woodenTower_1 = new WoodenTower(this, 128, 888);
    this.add.existing(woodenTower_1);

    // woodenWall_2
    const woodenWall_2 = new WoodenWall(this, -128, 792);
    this.add.existing(woodenWall_2);

    // woodenWall_3
    const woodenWall_3 = new WoodenWall(this, 768, 992);
    this.add.existing(woodenWall_3);

    // woodenGate_2
    const woodenGate_2 = new WoodenGate(this, 704, 1032);
    this.add.existing(woodenGate_2);

    // stoneGate_1
    const stoneGate_1 = new StoneGate(this, -32, 560);
    this.add.existing(stoneGate_1);

    // moat_1
    const moat_1 = new Moat(this, 64, 544);
    this.add.existing(moat_1);

    // moat_2
    const moat_2 = new Moat(this, 32, 560);
    this.add.existing(moat_2);

    // moat_3
    const moat_3 = new Moat(this, 0, 576);
    this.add.existing(moat_3);

    // moat_4
    const moat_4 = new Moat(this, -32, 592);
    this.add.existing(moat_4);

    // moat_5
    const moat_5 = new Moat(this, -64, 608);
    this.add.existing(moat_5);

    // drawbridge_1
    const drawbridge_1 = new Drawbridge(this, 0, 576);
    this.add.existing(drawbridge_1);

    // spikeTrap_1
    const spikeTrap_1 = new SpikeTrap(this, 32, 592);
    this.add.existing(spikeTrap_1);

    // spikeTrap_2
    const spikeTrap_2 = new SpikeTrap(this, 0, 608);
    this.add.existing(spikeTrap_2);

    // spikeTrap_3
    const spikeTrap_3 = new SpikeTrap(this, -32, 624);
    this.add.existing(spikeTrap_3);

    // spikeTrap_4
    const spikeTrap_4 = new SpikeTrap(this, 672, 1008);
    this.add.existing(spikeTrap_4);

    // spikeTrap_5
    const spikeTrap_5 = new SpikeTrap(this, 640, 1024);
    this.add.existing(spikeTrap_5);

    // spikeTrap_6
    const spikeTrap_6 = new SpikeTrap(this, 608, 1040);
    this.add.existing(spikeTrap_6);

    // thinIcePiranhasTrap
    const thinIcePiranhasTrap = new ThinIcePiranhasTrap(this, 464, 1064);
    this.add.existing(thinIcePiranhasTrap);

    // thinIcePiranhasTrap_1
    const thinIcePiranhasTrap_1 = new ThinIcePiranhasTrap(this, 512, 1048);
    this.add.existing(thinIcePiranhasTrap_1);

    // thinIcePiranhasTrap_2
    const thinIcePiranhasTrap_2 = new ThinIcePiranhasTrap(this, 496, 1096);
    this.add.existing(thinIcePiranhasTrap_2);

    // tunnelingBadger_1
    const tunnelingBadger_1 = new TunnelingBadger(this, -448, 880);
    this.add.existing(tunnelingBadger_1);

    // tunnelingBadger_2
    const tunnelingBadger_2 = new TunnelingBadger(this, 960, 1016);
    this.add.existing(tunnelingBadger_2);

    // snowWeatherArea (components)
    const snowWeatherAreaEditorWeatherArea = new EditorWeatherArea(snowWeatherArea);
    snowWeatherAreaEditorWeatherArea.areaId = "snow";
    snowWeatherAreaEditorWeatherArea.weather = "blizzard";
    snowWeatherAreaEditorWeatherArea.windowSeconds = 360;
    snowWeatherAreaEditorWeatherArea.minimumDurationSeconds = 30;
    snowWeatherAreaEditorWeatherArea.maximumDurationSeconds = 55;
    snowWeatherAreaEditorWeatherArea.baselineWeather = "snow";
    snowWeatherAreaEditorWeatherArea.baselineIntensity = 0.45;
    snowWeatherAreaEditorWeatherArea.priority = 40;

    // westernGrassWeatherArea (components)
    const westernGrassWeatherAreaEditorWeatherArea = new EditorWeatherArea(westernGrassWeatherArea);
    westernGrassWeatherAreaEditorWeatherArea.areaId = "western-grass";
    westernGrassWeatherAreaEditorWeatherArea.priority = 30;

    // southernGrassWeatherArea (components)
    const southernGrassWeatherAreaEditorWeatherArea = new EditorWeatherArea(southernGrassWeatherArea);
    southernGrassWeatherAreaEditorWeatherArea.areaId = "southern-grass";
    southernGrassWeatherAreaEditorWeatherArea.priority = 20;

    // dunesWeatherArea (components)
    const dunesWeatherAreaEditorWeatherArea = new EditorWeatherArea(dunesWeatherArea);
    dunesWeatherAreaEditorWeatherArea.areaId = "dunes";
    dunesWeatherAreaEditorWeatherArea.weather = "sandstorm";
    dunesWeatherAreaEditorWeatherArea.windowSeconds = 420;
    dunesWeatherAreaEditorWeatherArea.minimumDurationSeconds = 35;
    dunesWeatherAreaEditorWeatherArea.maximumDurationSeconds = 60;
    dunesWeatherAreaEditorWeatherArea.baselineWeather = "sandstorm";
    dunesWeatherAreaEditorWeatherArea.baselineIntensity = 0.07;
    dunesWeatherAreaEditorWeatherArea.priority = 10;

    // maurai (components)
    const mauraiEditorOwner = new EditorOwner(maurai);
    mauraiEditorOwner.owner_id = "1";

    // garunn (components)
    const garunnEditorOwner = new EditorOwner(garunn);
    garunnEditorOwner.owner_id = "1";

    // sivra (components)
    const sivraEditorOwner = new EditorOwner(sivra);
    sivraEditorOwner.owner_id = "1";

    // skardin (components)
    const skardinEditorOwner = new EditorOwner(skardin);
    skardinEditorOwner.owner_id = "1";

    // spawn (components)
    const spawnEditorOwner = new EditorOwner(spawn);
    spawnEditorOwner.owner_id = "1";

    // skaduweeGranary (components)
    const skaduweeGranaryEditorOwner = new EditorOwner(skaduweeGranary);
    skaduweeGranaryEditorOwner.owner_id = "2";

    // wall_6 (components)
    const wall_6EditorOwner = new EditorOwner(wall_6);
    wall_6EditorOwner.owner_id = "1";

    // skaduweeSiegeWorkshop (components)
    const skaduweeSiegeWorkshopEditorOwner = new EditorOwner(skaduweeSiegeWorkshop);
    skaduweeSiegeWorkshopEditorOwner.owner_id = "2";

    // woodenStairs_2 (components)
    const woodenStairs_2EditorOwner = new EditorOwner(woodenStairs_2);
    woodenStairs_2EditorOwner.owner_id = "2";

    // spawn_1 (components)
    const spawn_1EditorOwner = new EditorOwner(spawn_1);
    spawn_1EditorOwner.owner_id = "2";

    // sheep_2 (components)
    const sheep_2EditorScenarioReference = new EditorScenarioReference(sheep_2);
    sheep_2EditorScenarioReference.scenarioId = "mission-sheep-c";
    sheep_2EditorScenarioReference.tags = "mission-sheep,disguise-source";

    // wall_7 (components)
    const wall_7EditorOwner = new EditorOwner(wall_7);
    wall_7EditorOwner.owner_id = "1";

    // owlery (components)
    const owleryEditorOwner = new EditorOwner(owlery);
    owleryEditorOwner.owner_id = "2";

    // infantryInn (components)
    const infantryInnEditorOwner = new EditorOwner(infantryInn);
    infantryInnEditorOwner.owner_id = "2";
    const infantryInnEditorScenarioReference = new EditorScenarioReference(infantryInn);
    infantryInnEditorScenarioReference.scenarioId = "corpy-nest";
    infantryInnEditorScenarioReference.tags = "corpy-objective";

    // ankGuard (components)
    const ankGuardEditorOwner = new EditorOwner(ankGuard);
    ankGuardEditorOwner.owner_id = "1";

    // temple (components)
    const templeEditorOwner = new EditorOwner(temple);
    templeEditorOwner.owner_id = "1";

    // skaduweeWorkerMale (components)
    const skaduweeWorkerMaleEditorOwner = new EditorOwner(skaduweeWorkerMale);
    skaduweeWorkerMaleEditorOwner.owner_id = "2";

    // skaduweeWorkerFemale (components)
    const skaduweeWorkerFemaleEditorOwner = new EditorOwner(skaduweeWorkerFemale);
    skaduweeWorkerFemaleEditorOwner.owner_id = "2";

    // skaduweeRangedFemale (components)
    const skaduweeRangedFemaleEditorOwner = new EditorOwner(skaduweeRangedFemale);
    skaduweeRangedFemaleEditorOwner.owner_id = "2";

    // skaduweeWarriorMale (components)
    const skaduweeWarriorMaleEditorOwner = new EditorOwner(skaduweeWarriorMale);
    skaduweeWarriorMaleEditorOwner.owner_id = "2";

    // generalWarrior (components)
    new EditorConvertible(generalWarrior);

    // tivaraSlingshotFemale (components)
    const tivaraSlingshotFemaleEditorOwner = new EditorOwner(tivaraSlingshotFemale);
    tivaraSlingshotFemaleEditorOwner.owner_id = "1";

    // olival (components)
    const olivalEditorOwner = new EditorOwner(olival);
    olivalEditorOwner.owner_id = "1";

    // watchTower (components)
    const watchTowerEditorOwner = new EditorOwner(watchTower);
    watchTowerEditorOwner.owner_id = "1";

    // blockStone_5 (prefab fields)
    blockStone_5.z = 32;

    // blockStone_6 (prefab fields)
    blockStone_6.z = 32;

    // blockStone_8 (prefab fields)
    blockStone_8.z = 32;

    // blockStone_9 (prefab fields)
    blockStone_9.z = 64;

    // blockStone_10 (prefab fields)
    blockStone_10.z = 92;

    // blockStone_11 (prefab fields)
    blockStone_11.z = 128;

    // tree4 (prefab fields)
    tree4.z = 160;

    // workMill_1 (components)
    const workMill_1EditorOwner = new EditorOwner(workMill_1);
    workMill_1EditorOwner.owner_id = "2";

    // workMill (components)
    const workMillEditorOwner = new EditorOwner(workMill);
    workMillEditorOwner.owner_id = "1";

    // blockStoneWater1 (prefab fields)
    blockStoneWater1.z = 16;

    // blockStoneWater4 (prefab fields)
    blockStoneWater4.z = 32;

    // skaduweeOwl (components)
    const skaduweeOwlEditorOwner = new EditorOwner(skaduweeOwl);
    skaduweeOwlEditorOwner.owner_id = "2";

    // sheep (components)
    const sheepEditorScenarioReference = new EditorScenarioReference(sheep);
    sheepEditorScenarioReference.scenarioId = "mission-sheep-a";
    sheepEditorScenarioReference.tags = "mission-sheep,disguise-source";

    // sheep_1 (components)
    const sheep_1EditorScenarioReference = new EditorScenarioReference(sheep_1);
    sheep_1EditorScenarioReference.scenarioId = "mission-sheep-b";
    sheep_1EditorScenarioReference.tags = "mission-sheep,disguise-source";

    // tivaraWorkerFemale (components)
    const tivaraWorkerFemaleEditorOwner = new EditorOwner(tivaraWorkerFemale);
    tivaraWorkerFemaleEditorOwner.owner_id = "1";

    // tivaraWorkerMale (components)
    const tivaraWorkerMaleEditorOwner = new EditorOwner(tivaraWorkerMale);
    tivaraWorkerMaleEditorOwner.owner_id = "1";

    // wall (components)
    const wallEditorOwner = new EditorOwner(wall);
    wallEditorOwner.owner_id = "1";

    // stairs (components)
    const stairsEditorOwner = new EditorOwner(stairs);
    stairsEditorOwner.owner_id = "1";

    // stairs_1 (components)
    const stairs_1EditorOwner = new EditorOwner(stairs_1);
    stairs_1EditorOwner.owner_id = "1";

    // stairs_2 (components)
    const stairs_2EditorOwner = new EditorOwner(stairs_2);
    stairs_2EditorOwner.owner_id = "1";

    // seagulls (prefab fields)
    seagulls.sfxType = "seagulls";

    // water_flowing (prefab fields)
    water_flowing.sfxType = "water_flowing";

    // water_flowing_1 (prefab fields)
    water_flowing_1.sfxType = "water_flowing";

    // water_flowing_2 (prefab fields)
    water_flowing_2.sfxType = "water_flowing";

    // birds (prefab fields)
    birds.sfxType = "birds";

    // birds_1 (prefab fields)
    birds_1.sfxType = "birds";

    // skaduweeRangedFemale_1 (components)
    const skaduweeRangedFemale_1EditorOwner = new EditorOwner(skaduweeRangedFemale_1);
    skaduweeRangedFemale_1EditorOwner.owner_id = "1";

    // skaduweeMagicianFemale (components)
    const skaduweeMagicianFemaleEditorOwner = new EditorOwner(skaduweeMagicianFemale);
    skaduweeMagicianFemaleEditorOwner.owner_id = "1";

    // skaduweeWarriorMale_1 (components)
    const skaduweeWarriorMale_1EditorOwner = new EditorOwner(skaduweeWarriorMale_1);
    skaduweeWarriorMale_1EditorOwner.owner_id = "1";
    const skaduweeWarriorMale_1EditorActorLevel = new EditorActorLevel(skaduweeWarriorMale_1);
    skaduweeWarriorMale_1EditorActorLevel.level = 2;

    // skaduweeWorkerFemale_1 (components)
    const skaduweeWorkerFemale_1EditorOwner = new EditorOwner(skaduweeWorkerFemale_1);
    skaduweeWorkerFemale_1EditorOwner.owner_id = "1";

    // skaduweeWorkerMale_1 (components)
    const skaduweeWorkerMale_1EditorOwner = new EditorOwner(skaduweeWorkerMale_1);
    skaduweeWorkerMale_1EditorOwner.owner_id = "1";

    // skaduweeOwl_1 (components)
    const skaduweeOwl_1EditorOwner = new EditorOwner(skaduweeOwl_1);
    skaduweeOwl_1EditorOwner.owner_id = "1";

    // tree8 (components)
    new EditorWindSway(tree8);

    // leaflessTree (components)
    new EditorWindSway(leaflessTree);

    // tree7_1 (components)
    new EditorWindSway(tree7_1);

    // toxicFrog (components)
    const toxicFrogEditorScenarioReference = new EditorScenarioReference(toxicFrog);
    toxicFrogEditorScenarioReference.scenarioId = "pond-frog-c";
    toxicFrogEditorScenarioReference.tags = "mission-frog,pond-frog";

    // toxicFrog_1 (components)
    const toxicFrog_1EditorScenarioReference = new EditorScenarioReference(toxicFrog_1);
    toxicFrog_1EditorScenarioReference.scenarioId = "pond-frog-d";
    toxicFrog_1EditorScenarioReference.tags = "mission-frog,pond-frog";

    // toxicFrog_2 (components)
    const toxicFrog_2EditorScenarioReference = new EditorScenarioReference(toxicFrog_2);
    toxicFrog_2EditorScenarioReference.scenarioId = "dry-frog-a";
    toxicFrog_2EditorScenarioReference.tags = "mission-frog,required-frog";

    // toxicFrog_3 (components)
    const toxicFrog_3EditorScenarioReference = new EditorScenarioReference(toxicFrog_3);
    toxicFrog_3EditorScenarioReference.scenarioId = "dry-frog-b";
    toxicFrog_3EditorScenarioReference.tags = "mission-frog,required-frog";

    // boar (components)
    const boarEditorScenarioReference = new EditorScenarioReference(boar);
    boarEditorScenarioReference.scenarioId = "tusk-boar";
    boarEditorScenarioReference.tags = "quest-boar";

    // emberstone (components)
    const emberstoneEditorOwner = new EditorOwner(emberstone);
    emberstoneEditorOwner.owner_id = "2";

    // miningCamp (components)
    const miningCampEditorOwner = new EditorOwner(miningCamp);
    miningCampEditorOwner.owner_id = "1";

    // frostForge (components)
    const frostForgeEditorOwner = new EditorOwner(frostForge);
    frostForgeEditorOwner.owner_id = "1";

    // infantryInn_1 (components)
    const infantryInn_1EditorOwner = new EditorOwner(infantryInn_1);
    infantryInn_1EditorOwner.owner_id = "1";

    // owlery_1 (components)
    const owlery_1EditorOwner = new EditorOwner(owlery_1);
    owlery_1EditorOwner.owner_id = "1";

    // emberstone_1 (components)
    const emberstone_1EditorOwner = new EditorOwner(emberstone_1);
    emberstone_1EditorOwner.owner_id = "1";

    // centurion (components)
    const centurionEditorOwner = new EditorOwner(centurion);
    centurionEditorOwner.owner_id = "1";

    // cyclops (components)
    const cyclopsEditorOwner = new EditorOwner(cyclops);
    cyclopsEditorOwner.owner_id = "1";
    const cyclopsEditorScenarioReference = new EditorScenarioReference(cyclops);
    cyclopsEditorScenarioReference.scenarioId = "roaming-cyclops";
    cyclopsEditorScenarioReference.tags = "cyclops-patrol,boss-avoidance";

    // minotaur (components)
    const minotaurEditorOwner = new EditorOwner(minotaur);
    minotaurEditorOwner.owner_id = "1";

    // mummy (components)
    const mummyEditorOwner = new EditorOwner(mummy);
    mummyEditorOwner.owner_id = "1";

    // orcBoomerang (components)
    const orcBoomerangEditorOwner = new EditorOwner(orcBoomerang);
    orcBoomerangEditorOwner.owner_id = "1";

    // orcMagician (components)
    const orcMagicianEditorOwner = new EditorOwner(orcMagician);
    orcMagicianEditorOwner.owner_id = "1";

    // orcWarrior (components)
    const orcWarriorEditorOwner = new EditorOwner(orcWarrior);
    orcWarriorEditorOwner.owner_id = "1";

    // pirateScimitar (components)
    const pirateScimitarEditorOwner = new EditorOwner(pirateScimitar);
    pirateScimitarEditorOwner.owner_id = "1";

    // pirateSwordsman (components)
    const pirateSwordsmanEditorOwner = new EditorOwner(pirateSwordsman);
    pirateSwordsmanEditorOwner.owner_id = "1";

    // skeletonBowman (components)
    const skeletonBowmanEditorOwner = new EditorOwner(skeletonBowman);
    skeletonBowmanEditorOwner.owner_id = "1";

    // skeletonMelee (components)
    const skeletonMeleeEditorOwner = new EditorOwner(skeletonMelee);
    skeletonMeleeEditorOwner.owner_id = "1";

    // skeletonScythe (components)
    const skeletonScytheEditorOwner = new EditorOwner(skeletonScythe);
    skeletonScytheEditorOwner.owner_id = "1";

    // skeletonSwordsman (components)
    const skeletonSwordsmanEditorOwner = new EditorOwner(skeletonSwordsman);
    skeletonSwordsmanEditorOwner.owner_id = "1";

    // zombie1 (components)
    const zombie1EditorOwner = new EditorOwner(zombie1);
    zombie1EditorOwner.owner_id = "1";

    // zombie2 (components)
    const zombie2EditorOwner = new EditorOwner(zombie2);
    zombie2EditorOwner.owner_id = "1";

    // zombie3 (components)
    const zombie3EditorOwner = new EditorOwner(zombie3);
    zombie3EditorOwner.owner_id = "1";

    // tivaraAlchemist (components)
    const tivaraAlchemistEditorOwner = new EditorOwner(tivaraAlchemist);
    tivaraAlchemistEditorOwner.owner_id = "1";

    // tivaraMacemanMale (components)
    const tivaraMacemanMaleEditorOwner = new EditorOwner(tivaraMacemanMale);
    tivaraMacemanMaleEditorOwner.owner_id = "1";
    const tivaraMacemanMaleEditorScenarioReference = new EditorScenarioReference(tivaraMacemanMale);
    tivaraMacemanMaleEditorScenarioReference.scenarioId = "tivara-protagonist";
    tivaraMacemanMaleEditorScenarioReference.tags = "required-hero,disguise-target";

    // eartGolem (components)
    const eartGolemEditorOwner = new EditorOwner(eartGolem);
    eartGolemEditorOwner.owner_id = "1";

    // stoneGolem (components)
    const stoneGolemEditorOwner = new EditorOwner(stoneGolem);
    stoneGolemEditorOwner.owner_id = "1";

    // metalGolem (components)
    const metalGolemEditorOwner = new EditorOwner(metalGolem);
    metalGolemEditorOwner.owner_id = "1";

    // medusa (components)
    const medusaEditorOwner = new EditorOwner(medusa);
    medusaEditorOwner.owner_id = "1";

    // flowerMonster (components)
    const flowerMonsterEditorOwner = new EditorOwner(flowerMonster);
    flowerMonsterEditorOwner.owner_id = "1";

    // sandWorm (components)
    const sandWormEditorOwner = new EditorOwner(sandWorm);
    sandWormEditorOwner.owner_id = "1";

    // forestWendigo (components)
    const forestWendigoEditorOwner = new EditorOwner(forestWendigo);
    forestWendigoEditorOwner.owner_id = "1";

    // snowWendigo (components)
    const snowWendigoEditorOwner = new EditorOwner(snowWendigo);
    snowWendigoEditorOwner.owner_id = "1";

    // field (components)
    const fieldEditorOwner = new EditorOwner(field);
    fieldEditorOwner.owner_id = "1";

    // tivaraGranary (components)
    const tivaraGranaryEditorOwner = new EditorOwner(tivaraGranary);
    tivaraGranaryEditorOwner.owner_id = "1";

    // tivaraDock (components)
    const tivaraDockEditorOwner = new EditorOwner(tivaraDock);
    tivaraDockEditorOwner.owner_id = "1";

    // tivaraSiegeWorkshop (components)
    const tivaraSiegeWorkshopEditorOwner = new EditorOwner(tivaraSiegeWorkshop);
    tivaraSiegeWorkshopEditorOwner.owner_id = "1";

    // skaduweeDock (components)
    const skaduweeDockEditorOwner = new EditorOwner(skaduweeDock);
    skaduweeDockEditorOwner.owner_id = "2";

    // catapult (components)
    const catapultEditorOwner = new EditorOwner(catapult);
    catapultEditorOwner.owner_id = "1";

    // ballista (components)
    const ballistaEditorOwner = new EditorOwner(ballista);
    ballistaEditorOwner.owner_id = "1";

    // cannon (components)
    const cannonEditorOwner = new EditorOwner(cannon);
    cannonEditorOwner.owner_id = "1";

    // catapult_1 (components)
    const catapult_1EditorOwner = new EditorOwner(catapult_1);
    catapult_1EditorOwner.owner_id = "2";

    // ballista_1 (components)
    const ballista_1EditorOwner = new EditorOwner(ballista_1);
    ballista_1EditorOwner.owner_id = "2";

    // cannon_1 (components)
    const cannon_1EditorOwner = new EditorOwner(cannon_1);
    cannon_1EditorOwner.owner_id = "2";

    // heavyCatapult_1 (components)
    const heavyCatapult_1EditorOwner = new EditorOwner(heavyCatapult_1);
    heavyCatapult_1EditorOwner.owner_id = "1";

    // eliteCatapult_1 (components)
    const eliteCatapult_1EditorOwner = new EditorOwner(eliteCatapult_1);
    eliteCatapult_1EditorOwner.owner_id = "1";
    const eliteCatapult_1EditorActorLevel = new EditorActorLevel(eliteCatapult_1);
    eliteCatapult_1EditorActorLevel.level = 2;

    // eliteBallista_1 (components)
    const eliteBallista_1EditorOwner = new EditorOwner(eliteBallista_1);
    eliteBallista_1EditorOwner.owner_id = "1";
    const eliteBallista_1EditorActorLevel = new EditorActorLevel(eliteBallista_1);
    eliteBallista_1EditorActorLevel.level = 2;

    // heavyCatapult_2 (components)
    const heavyCatapult_2EditorOwner = new EditorOwner(heavyCatapult_2);
    heavyCatapult_2EditorOwner.owner_id = "2";

    // eliteCatapult_2 (components)
    const eliteCatapult_2EditorOwner = new EditorOwner(eliteCatapult_2);
    eliteCatapult_2EditorOwner.owner_id = "2";
    const eliteCatapult_2EditorActorLevel = new EditorActorLevel(eliteCatapult_2);
    eliteCatapult_2EditorActorLevel.level = 2;

    // eliteBallista_2 (components)
    const eliteBallista_2EditorOwner = new EditorOwner(eliteBallista_2);
    eliteBallista_2EditorOwner.owner_id = "2";
    const eliteBallista_2EditorActorLevel = new EditorActorLevel(eliteBallista_2);
    eliteBallista_2EditorActorLevel.level = 2;

    // commonBoat (components)
    const commonBoatEditorOwner = new EditorOwner(commonBoat);
    commonBoatEditorOwner.owner_id = "1";

    // vikingBoat (components)
    const vikingBoatEditorOwner = new EditorOwner(vikingBoat);
    vikingBoatEditorOwner.owner_id = "1";

    // corpy (components)
    const corpyEditorOwner = new EditorOwner(corpy);
    corpyEditorOwner.owner_id = "1";
    const corpyEditorScenarioReference = new EditorScenarioReference(corpy);
    corpyEditorScenarioReference.scenarioId = "bridge-guardian";
    corpyEditorScenarioReference.tags = "corpy-guardian";

    // wakePoint (prefab fields)
    wakePoint.scenarioId = "wake-point";
    wakePoint.z = 0;

    // largePondDropPoint (prefab fields)
    largePondDropPoint.scenarioId = "large-pond-drop-point";
    largePondDropPoint.z = 0;

    // frogFallbackPoint (prefab fields)
    frogFallbackPoint.scenarioId = "frog-fallback-point";
    frogFallbackPoint.z = 0;

    // bridgeCrossingPoint (prefab fields)
    bridgeCrossingPoint.scenarioId = "bridge-crossing-point";
    bridgeCrossingPoint.z = 0;

    // captiveRescuePointA (prefab fields)
    captiveRescuePointA.scenarioId = "captive-rescue-point-a";
    captiveRescuePointA.z = 0;

    // captiveRescuePointB (prefab fields)
    captiveRescuePointB.scenarioId = "captive-rescue-point-b";
    captiveRescuePointB.z = 0;

    // caveFallbackPoint (prefab fields)
    caveFallbackPoint.scenarioId = "cave-fallback-point";
    caveFallbackPoint.z = 0;

    // boarClearingPoint (prefab fields)
    boarClearingPoint.scenarioId = "boar-clearing-point";
    boarClearingPoint.z = 0;

    // sheepClearingPoint (prefab fields)
    sheepClearingPoint.scenarioId = "sheep-clearing-point";
    sheepClearingPoint.z = 0;

    // disguisePreparationPoint (prefab fields)
    disguisePreparationPoint.scenarioId = "disguise-preparation-point";
    disguisePreparationPoint.z = 0;

    // cyclopsApproachPoint (prefab fields)
    cyclopsApproachPoint.scenarioId = "cyclops-approach-point";
    cyclopsApproachPoint.z = 0;

    // cyclopsExitPoint (prefab fields)
    cyclopsExitPoint.scenarioId = "cyclops-exit-point";
    cyclopsExitPoint.z = 0;

    // corpyNestFocusPoint (prefab fields)
    corpyNestFocusPoint.scenarioId = "corpy-nest-focus-point";
    corpyNestFocusPoint.z = 0;

    // counterattackPointA (prefab fields)
    counterattackPointA.scenarioId = "counterattack-point-a";
    counterattackPointA.z = 0;

    // counterattackPointB (prefab fields)
    counterattackPointB.scenarioId = "counterattack-point-b";
    counterattackPointB.z = 0;

    // heroRecoveryPoint (prefab fields)
    heroRecoveryPoint.scenarioId = "hero-recovery-point";
    heroRecoveryPoint.z = 0;

    // bridgeAttackerPoint (prefab fields)
    bridgeAttackerPoint.scenarioId = "bridge-attacker-point";
    bridgeAttackerPoint.z = 0;

    // wakePondRegion (prefab fields)
    wakePondRegion.scenarioId = "wake-pond-region";
    wakePondRegion.shape = "rectangle";
    wakePondRegion.polygonPoints = "";
    wakePondRegion.elevationPolicy = "any";
    wakePondRegion.elevation = 0;
    wakePondRegion.minimumElevation = 0;
    wakePondRegion.maximumElevation = 0;

    // frogPickupRegion (prefab fields)
    frogPickupRegion.scenarioId = "frog-pickup-region";
    frogPickupRegion.shape = "rectangle";
    frogPickupRegion.polygonPoints = "";
    frogPickupRegion.elevationPolicy = "any";
    frogPickupRegion.elevation = 0;
    frogPickupRegion.minimumElevation = 0;
    frogPickupRegion.maximumElevation = 0;

    // frogDropRegion (prefab fields)
    frogDropRegion.scenarioId = "frog-drop-region";
    frogDropRegion.shape = "rectangle";
    frogDropRegion.polygonPoints = "";
    frogDropRegion.elevationPolicy = "any";
    frogDropRegion.elevation = 0;
    frogDropRegion.minimumElevation = 0;
    frogDropRegion.maximumElevation = 0;

    // dryCanyonLoreRegion (prefab fields)
    dryCanyonLoreRegion.scenarioId = "dry-canyon-lore-region";
    dryCanyonLoreRegion.shape = "rectangle";
    dryCanyonLoreRegion.polygonPoints = "";
    dryCanyonLoreRegion.elevationPolicy = "any";
    dryCanyonLoreRegion.elevation = 0;
    dryCanyonLoreRegion.minimumElevation = 0;
    dryCanyonLoreRegion.maximumElevation = 0;

    // bridgeGuardianRegion (prefab fields)
    bridgeGuardianRegion.scenarioId = "bridge-guardian-region";
    bridgeGuardianRegion.shape = "rectangle";
    bridgeGuardianRegion.polygonPoints = "";
    bridgeGuardianRegion.elevationPolicy = "any";
    bridgeGuardianRegion.elevation = 0;
    bridgeGuardianRegion.minimumElevation = 0;
    bridgeGuardianRegion.maximumElevation = 0;

    // captiveRescueRegion (prefab fields)
    captiveRescueRegion.scenarioId = "captive-rescue-region";
    captiveRescueRegion.shape = "rectangle";
    captiveRescueRegion.polygonPoints = "";
    captiveRescueRegion.elevationPolicy = "any";
    captiveRescueRegion.elevation = 0;
    captiveRescueRegion.minimumElevation = 0;
    captiveRescueRegion.maximumElevation = 0;

    // cyclopsDetectionRegion (prefab fields)
    cyclopsDetectionRegion.scenarioId = "cyclops-detection-region";
    cyclopsDetectionRegion.shape = "rectangle";
    cyclopsDetectionRegion.polygonPoints = "";
    cyclopsDetectionRegion.elevationPolicy = "any";
    cyclopsDetectionRegion.elevation = 0;
    cyclopsDetectionRegion.minimumElevation = 0;
    cyclopsDetectionRegion.maximumElevation = 0;

    // stealthCorridorRegion (prefab fields)
    stealthCorridorRegion.scenarioId = "stealth-corridor-region";
    stealthCorridorRegion.shape = "rectangle";
    stealthCorridorRegion.polygonPoints = "";
    stealthCorridorRegion.elevationPolicy = "any";
    stealthCorridorRegion.elevation = 0;
    stealthCorridorRegion.minimumElevation = 0;
    stealthCorridorRegion.maximumElevation = 0;

    // caveFallbackRegion (prefab fields)
    caveFallbackRegion.scenarioId = "cave-fallback-region";
    caveFallbackRegion.shape = "rectangle";
    caveFallbackRegion.polygonPoints = "";
    caveFallbackRegion.elevationPolicy = "any";
    caveFallbackRegion.elevation = 0;
    caveFallbackRegion.minimumElevation = 0;
    caveFallbackRegion.maximumElevation = 0;

    // boarClearingRegion (prefab fields)
    boarClearingRegion.scenarioId = "boar-clearing-region";
    boarClearingRegion.shape = "rectangle";
    boarClearingRegion.polygonPoints = "";
    boarClearingRegion.elevationPolicy = "any";
    boarClearingRegion.elevation = 0;
    boarClearingRegion.minimumElevation = 0;
    boarClearingRegion.maximumElevation = 0;

    // sheepClearingRegion (prefab fields)
    sheepClearingRegion.scenarioId = "sheep-clearing-region";
    sheepClearingRegion.shape = "rectangle";
    sheepClearingRegion.polygonPoints = "";
    sheepClearingRegion.elevationPolicy = "any";
    sheepClearingRegion.elevation = 0;
    sheepClearingRegion.minimumElevation = 0;
    sheepClearingRegion.maximumElevation = 0;

    // disguisePreparationRegion (prefab fields)
    disguisePreparationRegion.scenarioId = "disguise-preparation-region";
    disguisePreparationRegion.shape = "rectangle";
    disguisePreparationRegion.polygonPoints = "";
    disguisePreparationRegion.elevationPolicy = "any";
    disguisePreparationRegion.elevation = 0;
    disguisePreparationRegion.minimumElevation = 0;
    disguisePreparationRegion.maximumElevation = 0;

    // cyclopsFoolRegion (prefab fields)
    cyclopsFoolRegion.scenarioId = "cyclops-fool-region";
    cyclopsFoolRegion.shape = "rectangle";
    cyclopsFoolRegion.polygonPoints = "";
    cyclopsFoolRegion.elevationPolicy = "any";
    cyclopsFoolRegion.elevation = 0;
    cyclopsFoolRegion.minimumElevation = 0;
    cyclopsFoolRegion.maximumElevation = 0;

    // cyclopsExitRegion (prefab fields)
    cyclopsExitRegion.scenarioId = "cyclops-exit-region";
    cyclopsExitRegion.shape = "rectangle";
    cyclopsExitRegion.polygonPoints = "";
    cyclopsExitRegion.elevationPolicy = "any";
    cyclopsExitRegion.elevation = 0;
    cyclopsExitRegion.minimumElevation = 0;
    cyclopsExitRegion.maximumElevation = 0;

    // counterattackTriggerRegion (prefab fields)
    counterattackTriggerRegion.scenarioId = "counterattack-trigger-region";
    counterattackTriggerRegion.shape = "rectangle";
    counterattackTriggerRegion.polygonPoints = "";
    counterattackTriggerRegion.elevationPolicy = "any";
    counterattackTriggerRegion.elevation = 0;
    counterattackTriggerRegion.minimumElevation = 0;
    counterattackTriggerRegion.maximumElevation = 0;

    // cyclopsPatrolRoute (prefab fields)
    cyclopsPatrolRoute.scenarioId = "cyclops-patrol-route";
    cyclopsPatrolRoute.pointIds = "cyclops-approach-point,hero-recovery-point,cyclops-exit-point";
    cyclopsPatrolRoute.loop = true;
    cyclopsPatrolRoute.facingAngles = "0,180,0";

    // stealthRoute (prefab fields)
    stealthRoute.scenarioId = "stealth-route";
    stealthRoute.pointIds = "captive-rescue-point-a,cave-fallback-point,disguise-preparation-point";
    stealthRoute.loop = false;
    stealthRoute.facingAngles = "0,0,0";

    // bridgeAttackRoute (prefab fields)
    bridgeAttackRoute.scenarioId = "bridge-attack-route";
    bridgeAttackRoute.pointIds = "bridge-attacker-point,bridge-crossing-point";
    bridgeAttackRoute.loop = false;
    bridgeAttackRoute.facingAngles = "0,0";

    // counterattackRoute (prefab fields)
    counterattackRoute.scenarioId = "counterattack-route";
    counterattackRoute.pointIds = "counterattack-point-a,counterattack-point-b,sheep-clearing-point";
    counterattackRoute.loop = false;
    counterattackRoute.facingAngles = "0,0,0";

    // requiredFrogGroup (prefab fields)
    requiredFrogGroup.scenarioId = "required-frog-group";
    requiredFrogGroup.memberActorIds = "dry-frog-a,dry-frog-b";
    requiredFrogGroup.requiredTags = "required-frog";

    // captiveMeleeGroup (prefab fields)
    captiveMeleeGroup.scenarioId = "captive-melee-group";
    captiveMeleeGroup.memberActorIds = "captive-maceman-a,captive-maceman-b";
    captiveMeleeGroup.requiredTags = "rescued-companion";

    // missionSheepGroup (prefab fields)
    missionSheepGroup.scenarioId = "mission-sheep-group";
    missionSheepGroup.memberActorIds = "mission-sheep-a,mission-sheep-b,mission-sheep-c";
    missionSheepGroup.requiredTags = "mission-sheep";

    // disguiseTargetGroup (prefab fields)
    disguiseTargetGroup.scenarioId = "disguise-target-group";
    disguiseTargetGroup.memberActorIds = "tivara-protagonist,captive-maceman-a,captive-maceman-b";
    disguiseTargetGroup.requiredTags = "disguise-target";

    // pondIntroShot (prefab fields)
    pondIntroShot.scenarioId = "pond-intro-shot";
    pondIntroShot.z = 0;
    pondIntroShot.zoom = 0.9;
    pondIntroShot.durationTicks = 90;
    pondIntroShot.letterbox = true;

    // bridgeRevealShot (prefab fields)
    bridgeRevealShot.scenarioId = "bridge-reveal-shot";
    bridgeRevealShot.z = 0;
    bridgeRevealShot.zoom = 0.85;
    bridgeRevealShot.durationTicks = 75;
    bridgeRevealShot.letterbox = true;

    // cyclopsWarningShot (prefab fields)
    cyclopsWarningShot.scenarioId = "cyclops-warning-shot";
    cyclopsWarningShot.z = 0;
    cyclopsWarningShot.zoom = 0.75;
    cyclopsWarningShot.durationTicks = 90;
    cyclopsWarningShot.letterbox = true;

    // sheepClearingShot (prefab fields)
    sheepClearingShot.scenarioId = "sheep-clearing-shot";
    sheepClearingShot.z = 0;
    sheepClearingShot.zoom = 0.85;
    sheepClearingShot.durationTicks = 75;
    sheepClearingShot.letterbox = true;

    // counterattackShot (prefab fields)
    counterattackShot.scenarioId = "counterattack-shot";
    counterattackShot.z = 0;
    counterattackShot.zoom = 0.8;
    counterattackShot.durationTicks = 75;
    counterattackShot.letterbox = true;

    // cyclopsFooledShot (prefab fields)
    cyclopsFooledShot.scenarioId = "cyclops-fooled-shot";
    cyclopsFooledShot.z = 0;
    cyclopsFooledShot.zoom = 0.72;
    cyclopsFooledShot.durationTicks = 105;
    cyclopsFooledShot.letterbox = true;

    // missionOutroShot (prefab fields)
    missionOutroShot.scenarioId = "mission-outro-shot";
    missionOutroShot.z = 0;
    missionOutroShot.zoom = 0.8;
    missionOutroShot.durationTicks = 105;
    missionOutroShot.letterbox = true;

    // captiveSpawnSet (prefab fields)
    captiveSpawnSet.scenarioId = "captive-spawn-set";
    captiveSpawnSet.pointIds = "captive-rescue-point-a,captive-rescue-point-b";

    // bridgeBlockerSpawnSet (prefab fields)
    bridgeBlockerSpawnSet.scenarioId = "bridge-blocker-spawn-set";
    bridgeBlockerSpawnSet.pointIds = "bridge-attacker-point";

    // corpyCounterattackSpawnSet (prefab fields)
    corpyCounterattackSpawnSet.scenarioId = "corpy-counterattack-spawn-set";
    corpyCounterattackSpawnSet.pointIds = "counterattack-point-a,counterattack-point-b";

    // banshee_1 (components)
    const banshee_1EditorOwner = new EditorOwner(banshee_1);
    banshee_1EditorOwner.owner_id = "1";

    // woodenGate_1 (components)
    const woodenGate_1EditorOwner = new EditorOwner(woodenGate_1);
    woodenGate_1EditorOwner.owner_id = "1";

    // woodenTower_2 (components)
    const woodenTower_2EditorOwner = new EditorOwner(woodenTower_2);
    woodenTower_2EditorOwner.owner_id = "2";

    // woodenStairs_1 (components)
    const woodenStairs_1EditorOwner = new EditorOwner(woodenStairs_1);
    woodenStairs_1EditorOwner.owner_id = "1";

    // woodenWall_1 (components)
    const woodenWall_1EditorOwner = new EditorOwner(woodenWall_1);
    woodenWall_1EditorOwner.owner_id = "1";

    // woodenWall_4 (components)
    const woodenWall_4EditorOwner = new EditorOwner(woodenWall_4);
    woodenWall_4EditorOwner.owner_id = "2";

    // woodenTower_1 (components)
    const woodenTower_1EditorOwner = new EditorOwner(woodenTower_1);
    woodenTower_1EditorOwner.owner_id = "1";

    // woodenWall_2 (components)
    const woodenWall_2EditorOwner = new EditorOwner(woodenWall_2);
    woodenWall_2EditorOwner.owner_id = "1";

    // woodenWall_3 (components)
    const woodenWall_3EditorOwner = new EditorOwner(woodenWall_3);
    woodenWall_3EditorOwner.owner_id = "2";

    // woodenGate_2 (components)
    const woodenGate_2EditorOwner = new EditorOwner(woodenGate_2);
    woodenGate_2EditorOwner.owner_id = "2";

    // stoneGate_1 (components)
    const stoneGate_1EditorOwner = new EditorOwner(stoneGate_1);
    stoneGate_1EditorOwner.owner_id = "1";

    // moat_1 (components)
    const moat_1EditorOwner = new EditorOwner(moat_1);
    moat_1EditorOwner.owner_id = "1";

    // moat_2 (components)
    const moat_2EditorOwner = new EditorOwner(moat_2);
    moat_2EditorOwner.owner_id = "1";

    // moat_3 (components)
    const moat_3EditorOwner = new EditorOwner(moat_3);
    moat_3EditorOwner.owner_id = "1";

    // moat_4 (components)
    const moat_4EditorOwner = new EditorOwner(moat_4);
    moat_4EditorOwner.owner_id = "1";

    // moat_5 (components)
    const moat_5EditorOwner = new EditorOwner(moat_5);
    moat_5EditorOwner.owner_id = "1";

    // drawbridge_1 (components)
    const drawbridge_1EditorOwner = new EditorOwner(drawbridge_1);
    drawbridge_1EditorOwner.owner_id = "1";

    // spikeTrap_1 (components)
    const spikeTrap_1EditorOwner = new EditorOwner(spikeTrap_1);
    spikeTrap_1EditorOwner.owner_id = "1";

    // spikeTrap_2 (components)
    const spikeTrap_2EditorOwner = new EditorOwner(spikeTrap_2);
    spikeTrap_2EditorOwner.owner_id = "1";

    // spikeTrap_3 (components)
    const spikeTrap_3EditorOwner = new EditorOwner(spikeTrap_3);
    spikeTrap_3EditorOwner.owner_id = "1";

    // spikeTrap_4 (components)
    const spikeTrap_4EditorOwner = new EditorOwner(spikeTrap_4);
    spikeTrap_4EditorOwner.owner_id = "2";

    // spikeTrap_5 (components)
    const spikeTrap_5EditorOwner = new EditorOwner(spikeTrap_5);
    spikeTrap_5EditorOwner.owner_id = "2";

    // spikeTrap_6 (components)
    const spikeTrap_6EditorOwner = new EditorOwner(spikeTrap_6);
    spikeTrap_6EditorOwner.owner_id = "2";

    // thinIcePiranhasTrap (components)
    const thinIcePiranhasTrapEditorOwner = new EditorOwner(thinIcePiranhasTrap);
    thinIcePiranhasTrapEditorOwner.owner_id = "1";

    // thinIcePiranhasTrap_1 (components)
    const thinIcePiranhasTrap_1EditorOwner = new EditorOwner(thinIcePiranhasTrap_1);
    thinIcePiranhasTrap_1EditorOwner.owner_id = "1";

    // thinIcePiranhasTrap_2 (components)
    const thinIcePiranhasTrap_2EditorOwner = new EditorOwner(thinIcePiranhasTrap_2);
    thinIcePiranhasTrap_2EditorOwner.owner_id = "1";

    // tunnelingBadger_1 (components)
    const tunnelingBadger_1EditorOwner = new EditorOwner(tunnelingBadger_1);
    tunnelingBadger_1EditorOwner.owner_id = "1";

    // tunnelingBadger_2 (components)
    const tunnelingBadger_2EditorOwner = new EditorOwner(tunnelingBadger_2);
    tunnelingBadger_2EditorOwner.owner_id = "2";

    // tallStoneTower_1 & stairs
    const tallStoneTower_1 = new TallStoneTower(this, -128, 624);
    this.add.existing(tallStoneTower_1);
    const tallStoneTower_1EditorOwner = new EditorOwner(tallStoneTower_1);
    tallStoneTower_1EditorOwner.owner_id = "1";

    const tallStoneTowerStairs_1 = new Stairs(this, -160, 608);
    this.add.existing(tallStoneTowerStairs_1);
    const tallStoneTowerStairs_1EditorOwner = new EditorOwner(tallStoneTowerStairs_1);
    tallStoneTowerStairs_1EditorOwner.owner_id = "1";

    // tallWoodenTower_1 & wooden stairs
    const tallWoodenTower_1 = new TallWoodenTower(this, -128, 720);
    this.add.existing(tallWoodenTower_1);
    const tallWoodenTower_1EditorOwner = new EditorOwner(tallWoodenTower_1);
    tallWoodenTower_1EditorOwner.owner_id = "1";

    const tallWoodenTowerStairs_1 = new WoodenStairs(this, -160, 704);
    this.add.existing(tallWoodenTowerStairs_1);
    const tallWoodenTowerStairs_1EditorOwner = new EditorOwner(tallWoodenTowerStairs_1);
    tallWoodenTowerStairs_1EditorOwner.owner_id = "1";

    this.tilemap = tilemap;

    this.events.emit("scene-awake");
  }

  declare public tilemap: Phaser.Tilemaps.Tilemap;

  /* START-USER-CODE */

  // Write your code here

  createGradientSky() {
    // Create a graphics object
    const graphics = this.add.graphics();

    // Get camera bounds to ensure the gradient covers the entire viewable area
    const camera = this.cameras.main;
    const cameraBounds = camera.getBounds();

    // Make the gradient significantly larger to account for camera zoom out
    // Use the camera bounds with a generous multiplier to ensure coverage
    const width = Math.max(this.scale.width, cameraBounds.width) * 3;
    const height = Math.max(this.scale.height, cameraBounds.height) * 3;

    // Define gradient colors
    const topColor = 0x87ceeb;
    const bottomColor = 0x12110f;

    // Center the gradient
    const x = -width / 2;
    const y = -height / 2;

    // Draw gradient
    graphics.fillGradientStyle(topColor, topColor, bottomColor, bottomColor);
    graphics.fillRect(x, y, width, height);

    // Keep the gradient fixed to the camera (doesn't scroll with the world)
    graphics.setScrollFactor(0);

    graphics.setDepth(MAP_RENDER_DEPTH.backdrop);
  }

  override create() {
    this.editorCreate();
    super.create();
    // Add the backdrop after the initial isometric depth sort so it keeps its authored depth.
    this.createGradientSky();
  }

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
