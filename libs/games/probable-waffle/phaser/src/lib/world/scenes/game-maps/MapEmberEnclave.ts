import Phaser from "phaser";
// You can write more code here
// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck

/* START OF COMPILED CODE */

import GameProbableWaffleScene from "../GameProbableWaffleScene";
import Spawn from "../../../prefabs/buildings/misc/Spawn";
import EditorWeatherArea from "../editor-components/EditorWeatherArea";
import EditorOwner from "../editor-components/EditorOwner";
import BlockObsidianLava5 from "../../../prefabs/outside/nature/block_obsidian_lava/BlockObsidianLava5";
import BushDownwardsLarge from "../../../prefabs/outside/foliage/bushes/BushDownwardsLarge";
import BlockObsidianLava4 from "../../../prefabs/outside/nature/block_obsidian_lava/BlockObsidianLava4";
import Tree6 from "../../../prefabs/outside/foliage/trees/resources/Tree6";
import BushUpwardsLarge from "../../../prefabs/outside/foliage/bushes/BushUpwardsLarge";
import BushDownwardsSmall from "../../../prefabs/outside/foliage/bushes/BushDownwardsSmall";
import BlockStoneWater4 from "../../../prefabs/outside/nature/block_stone_water/BlockStoneWater4";
import AnkGuard from "../../../prefabs/buildings/tivara/AnkGuard";
import Sandhold from "../../../prefabs/buildings/tivara/Sandhold";
import Temple from "../../../prefabs/buildings/tivara/Temple";
import TivaraSlingshotFemale from "../../../prefabs/characters/tivara/tivara-slingshot-female/TivaraSlingshotFemale";
import TivaraWorkerFemale from "../../../prefabs/characters/tivara/tivara-worker/tivara-worker-female/TivaraWorkerFemale";
import TivaraWorkerMale from "../../../prefabs/characters/tivara/tivara-worker/tivara-worker-male/TivaraWorkerMale";
import WorkMill from "../../../prefabs/buildings/tivara/WorkMill";
import SkaduweeMagicianFemale from "../../../prefabs/characters/skaduwee/skaduwee-magician-female/SkaduweeMagicianFemale";
import SkaduweeWorkerMale from "../../../prefabs/characters/skaduwee/skaduwee-worker/skaduwee-worker-male/SkaduweeWorkerMale";
import SoundEffectMarker from "../../../prefabs/buildings/misc/SoundEffectMarker";
import EditorScenarioReference from "../editor-components/EditorScenarioReference";
import ScenarioPoint from "../../../prefabs/scenario/ScenarioPoint";
import ScenarioRegion from "../../../prefabs/scenario/ScenarioRegion";
import ScenarioRoute from "../../../prefabs/scenario/ScenarioRoute";
import ScenarioGroup from "../../../prefabs/scenario/ScenarioGroup";
import ScenarioCameraShot from "../../../prefabs/scenario/ScenarioCameraShot";
import ScenarioSpawnSet from "../../../prefabs/scenario/ScenarioSpawnSet";
import ToxicFrog from "../../../prefabs/animals/toxic-frog/ToxicFrog";
import TreeBird from "../../../prefabs/animals/tree-bird/TreeBird";
import WaterSeagull from "../../../prefabs/animals/water-seagull/WaterSeagull";
import Orc1 from "../../../prefabs/characters/mobs/orc1/Orc1";
import Orc2 from "../../../prefabs/characters/mobs/orc2/Orc2";
import Orc3 from "../../../prefabs/characters/mobs/orc3/Orc3";
import Plant1 from "../../../prefabs/characters/mobs/plant1/Plant1";
import Plant2 from "../../../prefabs/characters/mobs/plant2/Plant2";
import Plant3 from "../../../prefabs/characters/mobs/plant3/Plant3";
import Vampires1 from "../../../prefabs/characters/mobs/vampires1/Vampires1";
import Vampires2 from "../../../prefabs/characters/mobs/vampires2/Vampires2";
import Vampires3 from "../../../prefabs/characters/mobs/vampires3/Vampires3";
import UndeadLandTree1 from "../../../prefabs/outside/environment/undead_land/UndeadLandTree1";
import FenceLeftCorner from "../../../prefabs/outside/architecture/obstruction/FenceLeftCorner";
import FenceRightCorner from "../../../prefabs/outside/architecture/obstruction/FenceRightCorner";
import BridgeStone from "../../../prefabs/outside/architecture/river/BridgeStone";
import BushUpwardsSmall from "../../../prefabs/outside/foliage/bushes/BushUpwardsSmall";
import GoblinHut from "../../../prefabs/outside/environment/goblin/GoblinHut";
import GoblinHut1 from "../../../prefabs/outside/environment/goblin/GoblinHut1";
import GoblinMeatCooking from "../../../prefabs/outside/environment/goblin/GoblinMeatCooking";
import GoblinPot from "../../../prefabs/outside/environment/goblin/GoblinPot";
import GoblinRocksPile from "../../../prefabs/outside/environment/goblin/GoblinRocksPile";
import GoblinStairs from "../../../prefabs/outside/environment/goblin/GoblinStairs";
import GoblinTent from "../../../prefabs/outside/environment/goblin/GoblinTent";
import GoblinTree from "../../../prefabs/outside/environment/goblin/GoblinTree";
import GoblinTreeTrunk from "../../../prefabs/outside/environment/goblin/GoblinTreeTrunk";
import GoblinWoodenHangboard from "../../../prefabs/outside/environment/goblin/GoblinWoodenHangboard";
import HumidBonefire from "../../../prefabs/outside/environment/humid/HumidBonefire";
import HumidCentipede from "../../../prefabs/outside/environment/humid/HumidCentipede";
import HumidCocoonWeb from "../../../prefabs/outside/environment/humid/HumidCocoonWeb";
import HumidDemonScull from "../../../prefabs/outside/environment/humid/HumidDemonScull";
import HumidDinosaurSkeletonFull from "../../../prefabs/outside/environment/humid/HumidDinosaurSkeletonFull";
import HumidDinosaurSkeletonHead from "../../../prefabs/outside/environment/humid/HumidDinosaurSkeletonHead";
import HumidDinosaurSkeletonPart1 from "../../../prefabs/outside/environment/humid/HumidDinosaurSkeletonPart1";
import HumidDinosaurSkeletonPart2 from "../../../prefabs/outside/environment/humid/HumidDinosaurSkeletonPart2";
import HumidHumanSkeleton from "../../../prefabs/outside/environment/humid/HumidHumanSkeleton";
import RockyDragonBonesBody from "../../../prefabs/outside/environment/rocky/RockyDragonBonesBody";
import RockyDragonBonesFull from "../../../prefabs/outside/environment/rocky/RockyDragonBonesFull";
import RockyDragonBonesTail from "../../../prefabs/outside/environment/rocky/RockyDragonBonesTail";
import RockyDragonBonesWing1 from "../../../prefabs/outside/environment/rocky/RockyDragonBonesWing1";
import RockyDragonBonesWing2 from "../../../prefabs/outside/environment/rocky/RockyDragonBonesWing2";
import RockyLianaBridges from "../../../prefabs/outside/environment/rocky/RockyLianaBridges";
import RockyLianaBridges1 from "../../../prefabs/outside/environment/rocky/RockyLianaBridges1";
import RockyLianaBridges2 from "../../../prefabs/outside/environment/rocky/RockyLianaBridges2";
import RockyLianaBridges3 from "../../../prefabs/outside/environment/rocky/RockyLianaBridges3";
import RockyLianaBridges4 from "../../../prefabs/outside/environment/rocky/RockyLianaBridges4";
import RockyLianaBridges5 from "../../../prefabs/outside/environment/rocky/RockyLianaBridges5";
import RockyLianaBridges7 from "../../../prefabs/outside/environment/rocky/RockyLianaBridges7";
import RockyOvalLeafTree3 from "../../../prefabs/outside/environment/rocky/RockyOvalLeafTree3";
import RockyYurt2 from "../../../prefabs/outside/environment/rocky/RockyYurt2";
import ShipwreckShipwreck from "../../../prefabs/outside/environment/shipwreck/ShipwreckShipwreck";
import UndeadLandDeadTreeAnim1 from "../../../prefabs/outside/environment/undead_land/UndeadLandDeadTreeAnim1";
import UndeadLandDeadTreeAnim2 from "../../../prefabs/outside/environment/undead_land/UndeadLandDeadTreeAnim2";
import UndeadLandDeadTreeAnim3 from "../../../prefabs/outside/environment/undead_land/UndeadLandDeadTreeAnim3";
import UndeadLandPileSculls1 from "../../../prefabs/outside/environment/undead_land/UndeadLandPileSculls1";
import GoblinJewel from "../../../prefabs/outside/environment/goblin/GoblinJewel";
import GoblinMushroom from "../../../prefabs/outside/environment/goblin/GoblinMushroom";
import GoblinPlanks from "../../../prefabs/outside/environment/goblin/GoblinPlanks";
import GoblinSkull from "../../../prefabs/outside/environment/goblin/GoblinSkull";
import GoblinSpikes from "../../../prefabs/outside/environment/goblin/GoblinSpikes";
import GoblinThorns from "../../../prefabs/outside/environment/goblin/GoblinThorns";
import HumidBeigeRock from "../../../prefabs/outside/environment/humid/HumidBeigeRock";
import HumidBlueGreenCrystal from "../../../prefabs/outside/environment/humid/HumidBlueGreenCrystal";
import HumidCavemanStatue from "../../../prefabs/outside/environment/humid/HumidCavemanStatue";
import HumidDarkTotem from "../../../prefabs/outside/environment/humid/HumidDarkTotem";
import HumidCrystalBlueGreenVertical from "../../../prefabs/outside/environment/humid/HumidCrystalBlueGreenVertical";
import HumidWhiteCrystalVertical from "../../../prefabs/outside/environment/humid/HumidWhiteCrystalVertical";
import HumidMagicCircle from "../../../prefabs/outside/environment/humid/HumidMagicCircle";
import HumidMushroom from "../../../prefabs/outside/environment/humid/HumidMushroom";
import RockyBlackMushrooms from "../../../prefabs/outside/environment/rocky/RockyBlackMushrooms";
import RockyOrangeMushrooms from "../../../prefabs/outside/environment/rocky/RockyOrangeMushrooms";
import RockyOvalRock from "../../../prefabs/outside/environment/rocky/RockyOvalRock";
import RockyStonePyramid from "../../../prefabs/outside/environment/rocky/RockyStonePyramid";
import WaterLily from "../../../prefabs/outside/foliage/river/WaterLily";
import TallGrass8 from "../../../prefabs/outside/foliage/tall_grass/TallGrass8";
import TreeTrunkLeft from "../../../prefabs/outside/foliage/tree_trunks/TreeTrunkLeft";
import TreeTrunkRight from "../../../prefabs/outside/foliage/tree_trunks/TreeTrunkRight";
import LargeTreeWithLeaves from "../../../prefabs/outside/foliage/trees/large/LargeTreeWithLeaves";
import RampEarthEmpty from "../../../prefabs/outside/nature/ramp/earth/RampEarthEmpty";
import RampEarthPlatformBottom from "../../../prefabs/outside/nature/ramp/earth/RampEarthPlatformBottom";
import RampEarthPlatformLeft from "../../../prefabs/outside/nature/ramp/earth/RampEarthPlatformLeft";
import RampEarthPlatformRight from "../../../prefabs/outside/nature/ramp/earth/RampEarthPlatformRight";
import RampEarthPlatformTop from "../../../prefabs/outside/nature/ramp/earth/RampEarthPlatformTop";
import RampEarthBottomLeft from "../../../prefabs/outside/nature/ramp/earth/RampEarthBottomLeft";
import RampEarthBottomRight from "../../../prefabs/outside/nature/ramp/earth/RampEarthBottomRight";
import RampEarthTopLeft from "../../../prefabs/outside/nature/ramp/earth/RampEarthTopLeft";
import RampEarthTopRight from "../../../prefabs/outside/nature/ramp/earth/RampEarthTopRight";
import RampEarthSpikeBottom from "../../../prefabs/outside/nature/ramp/earth/RampEarthSpikeBottom";
import RampEarthSpikeLeft from "../../../prefabs/outside/nature/ramp/earth/RampEarthSpikeLeft";
import RampEarthSpikeRight from "../../../prefabs/outside/nature/ramp/earth/RampEarthSpikeRight";
import RampEarthSpikeTop from "../../../prefabs/outside/nature/ramp/earth/RampEarthSpikeTop";
import NatureGrass from "../../../prefabs/outside/nature/grass/NatureGrass";
import NatureRock from "../../../prefabs/outside/nature/rocks/NatureRock";
import RockPilesSnow from "../../../prefabs/outside/nature/rock_piles/RockPilesSnow";
import StoneWater1 from "../../../prefabs/outside/nature/stone_water/StoneWater1";
/* START-USER-IMPORTS */
/* END-USER-IMPORTS */

export default class MapEmberEnclave extends GameProbableWaffleScene {
  constructor() {
    super("MapEmberEnclave");

    /* START-USER-CTR-CODE */
    // Write your code here.
    /* END-USER-CTR-CODE */
  }

  /**
   * Materializes the Ember Enclave editor scene: map layers, navigation, authored
   * scenario markers, actors, and campaign presentation anchors. The generated setup
   * remains declarative; campaign code addresses these objects only through stable
   * scenario IDs registered after the scene has finished creating them.
   */
  editorCreate(): void {
    // tilemap
    const tilemap = this.add.tilemap("tiles_ember_enclave");
    tilemap.addTilesetImage("tiles", "tiles_1");
    tilemap.addTilesetImage("tiles_2", "tiles_2");

    // tilemap_level_1
    tilemap.createLayer("TileMap_level_1", ["tiles_2", "tiles"], 0, 0);

    // volcanoWeatherArea
    const volcanoWeatherArea = this.add.polygon(-1888, -144, "1920 0 3840 960 1920 1920 0 960", 15505498, 0.2);
    volcanoWeatherArea.setOrigin(0, 0);
    const volcanoWeatherAreaEditorWeatherArea = new EditorWeatherArea(volcanoWeatherArea);
    volcanoWeatherAreaEditorWeatherArea.areaId = "volcano";
    volcanoWeatherAreaEditorWeatherArea.weather = "ash";
    volcanoWeatherAreaEditorWeatherArea.windowSeconds = 240;
    volcanoWeatherAreaEditorWeatherArea.minimumDurationSeconds = 25;
    volcanoWeatherAreaEditorWeatherArea.maximumDurationSeconds = 45;
    volcanoWeatherAreaEditorWeatherArea.baselineWeather = "ash";
    volcanoWeatherAreaEditorWeatherArea.baselineIntensity = 0.28;
    volcanoWeatherAreaEditorWeatherArea.priority = 10;

    // spawn_2
    const spawn_2 = new Spawn(this, -176, 1264);
    this.add.existing(spawn_2);

    // spawn_1
    const spawn_1 = new Spawn(this, 464, 848);
    this.add.existing(spawn_1);

    // spawn
    const spawn = new Spawn(this, -848, 576);
    this.add.existing(spawn);

    // blockObsidianLava5
    const blockObsidianLava5 = new BlockObsidianLava5(this, -960, 800);
    this.add.existing(blockObsidianLava5);

    // bushDownwardsLarge
    const bushDownwardsLarge = new BushDownwardsLarge(this, 32, 704);
    this.add.existing(bushDownwardsLarge);

    // blockObsidianLava4
    const blockObsidianLava4 = new BlockObsidianLava4(this, 224, 544);
    this.add.existing(blockObsidianLava4);

    // tree6
    const tree6 = new Tree6(this, 0, 736);
    this.add.existing(tree6);

    // bushUpwardsLarge
    const bushUpwardsLarge = new BushUpwardsLarge(this, -64, 768);
    this.add.existing(bushUpwardsLarge);

    // bushDownwardsSmall
    const bushDownwardsSmall = new BushDownwardsSmall(this, 64, 752);
    this.add.existing(bushDownwardsSmall);

    // blockStoneWater4
    const blockStoneWater4 = new BlockStoneWater4(this, 0, 816);
    this.add.existing(blockStoneWater4);

    // ankGuard
    const ankGuard = new AnkGuard(this, 704, 752);
    this.add.existing(ankGuard);

    // sandhold
    const sandhold = new Sandhold(this, 480, 656);
    this.add.existing(sandhold);

    // sandhold_1
    const sandhold_1 = new Sandhold(this, -576, 448);
    this.add.existing(sandhold_1);

    // temple
    const temple = new Temple(this, -1168, 688);
    this.add.existing(temple);

    // tivaraSlingshotFemale
    const tivaraSlingshotFemale = new TivaraSlingshotFemale(this, 672, 880);
    this.add.existing(tivaraSlingshotFemale);

    // tivaraWorkerFemale
    const tivaraWorkerFemale = new TivaraWorkerFemale(this, -992, 720);
    this.add.existing(tivaraWorkerFemale);

    // tivaraWorkerMale
    const tivaraWorkerMale = new TivaraWorkerMale(this, -576, 688);
    this.add.existing(tivaraWorkerMale);

    // workMill
    const workMill = new WorkMill(this, -128, 736);
    this.add.existing(workMill);

    // workMill_1
    const workMill_1 = new WorkMill(this, 192, 704);
    this.add.existing(workMill_1);

    // skaduweeMagicianFemale
    const skaduweeMagicianFemale = new SkaduweeMagicianFemale(this, 48, 1328);
    this.add.existing(skaduweeMagicianFemale);

    // skaduweeWorkerMale
    const skaduweeWorkerMale = new SkaduweeWorkerMale(this, -368, 1328);
    this.add.existing(skaduweeWorkerMale);

    // workMill_2
    const workMill_2 = new WorkMill(this, -80, 864);
    this.add.existing(workMill_2);

    // lavaSfx
    const lavaSfx = new SoundEffectMarker(this, -640, 656);
    this.add.existing(lavaSfx);

    // lavaSfx_1
    const lavaSfx_1 = new SoundEffectMarker(this, -608, 912);
    this.add.existing(lavaSfx_1);

    // lavaSfx_2
    const lavaSfx_2 = new SoundEffectMarker(this, -1056, 816);
    this.add.existing(lavaSfx_2);

    // tivaraRallyPoint
    const tivaraRallyPoint = new ScenarioPoint(this, -992, 720);
    this.add.existing(tivaraRallyPoint);
    tivaraRallyPoint.z = 0;
    tivaraRallyPoint.scenarioId = "tivara-rally-point";

    // tivaraBattlePoint
    const tivaraBattlePoint = new ScenarioPoint(this, -352, 800);
    this.add.existing(tivaraBattlePoint);
    tivaraBattlePoint.z = 0;
    tivaraBattlePoint.scenarioId = "tivara-battle-point";

    // skaduweeRallyPoint
    const skaduweeRallyPoint = new ScenarioPoint(this, -176, 1264);
    this.add.existing(skaduweeRallyPoint);
    skaduweeRallyPoint.z = 0;
    skaduweeRallyPoint.scenarioId = "skaduwee-rally-point";

    // skaduweeBattlePoint
    const skaduweeBattlePoint = new ScenarioPoint(this, -96, 896);
    this.add.existing(skaduweeBattlePoint);
    skaduweeBattlePoint.z = 0;
    skaduweeBattlePoint.scenarioId = "skaduwee-battle-point";

    // battleFocusPoint
    const battleFocusPoint = new ScenarioPoint(this, -160, 816);
    this.add.existing(battleFocusPoint);
    battleFocusPoint.z = 0;
    battleFocusPoint.scenarioId = "battle-focus-point";

    // volcanoFocusPoint
    const volcanoFocusPoint = new ScenarioPoint(this, -640, 656);
    this.add.existing(volcanoFocusPoint);
    volcanoFocusPoint.z = 0;
    volcanoFocusPoint.scenarioId = "volcano-focus-point";

    // ashFallbackPoint
    const ashFallbackPoint = new ScenarioPoint(this, -512, 768);
    this.add.existing(ashFallbackPoint);
    ashFallbackPoint.z = 0;
    ashFallbackPoint.scenarioId = "ash-fallback-point";

    // eruptionPoint
    const eruptionPoint = new ScenarioPoint(this, -448, 736);
    this.add.existing(eruptionPoint);
    eruptionPoint.z = 0;
    eruptionPoint.scenarioId = "eruption-point";

    // tivaraCommandRegion
    const tivaraCommandRegion = new ScenarioRegion(this, -1056, 640, 320, 256);
    this.add.existing(tivaraCommandRegion);
    tivaraCommandRegion.shape = "rectangle";
    tivaraCommandRegion.polygonPoints = "";
    tivaraCommandRegion.elevationPolicy = "any";
    tivaraCommandRegion.elevation = 0;
    tivaraCommandRegion.minimumElevation = 0;
    tivaraCommandRegion.maximumElevation = 0;
    tivaraCommandRegion.scenarioId = "tivara-command-region";

    // skaduweeCommandRegion
    const skaduweeCommandRegion = new ScenarioRegion(this, -352, 1120, 384, 320);
    this.add.existing(skaduweeCommandRegion);
    skaduweeCommandRegion.shape = "rectangle";
    skaduweeCommandRegion.polygonPoints = "";
    skaduweeCommandRegion.elevationPolicy = "any";
    skaduweeCommandRegion.elevation = 0;
    skaduweeCommandRegion.minimumElevation = 0;
    skaduweeCommandRegion.maximumElevation = 0;
    skaduweeCommandRegion.scenarioId = "skaduwee-command-region";

    // battleRegion
    const battleRegion = new ScenarioRegion(this, -416, 704, 640, 352);
    this.add.existing(battleRegion);
    battleRegion.shape = "rectangle";
    battleRegion.polygonPoints = "";
    battleRegion.elevationPolicy = "any";
    battleRegion.elevation = 0;
    battleRegion.minimumElevation = 0;
    battleRegion.maximumElevation = 0;
    battleRegion.scenarioId = "battle-region";

    // eruptionHazardRegion
    const eruptionHazardRegion = new ScenarioRegion(this, -576, 576, 320, 320);
    this.add.existing(eruptionHazardRegion);
    eruptionHazardRegion.shape = "rectangle";
    eruptionHazardRegion.polygonPoints = "";
    eruptionHazardRegion.elevationPolicy = "any";
    eruptionHazardRegion.elevation = 0;
    eruptionHazardRegion.minimumElevation = 0;
    eruptionHazardRegion.maximumElevation = 0;
    eruptionHazardRegion.scenarioId = "eruption-hazard-region";

    // lavaHazardRegion
    const lavaHazardRegion = new ScenarioRegion(this, -1120, 704, 576, 320);
    this.add.existing(lavaHazardRegion);
    lavaHazardRegion.shape = "rectangle";
    lavaHazardRegion.polygonPoints = "";
    lavaHazardRegion.elevationPolicy = "any";
    lavaHazardRegion.elevation = 0;
    lavaHazardRegion.minimumElevation = 0;
    lavaHazardRegion.maximumElevation = 0;
    lavaHazardRegion.scenarioId = "lava-hazard-region";

    // volcanoHazardRegion
    const volcanoHazardRegion = new ScenarioRegion(this, -960, 480, 1024, 704);
    this.add.existing(volcanoHazardRegion);
    volcanoHazardRegion.shape = "rectangle";
    volcanoHazardRegion.polygonPoints = "";
    volcanoHazardRegion.elevationPolicy = "any";
    volcanoHazardRegion.elevation = 0;
    volcanoHazardRegion.minimumElevation = 0;
    volcanoHazardRegion.maximumElevation = 0;
    volcanoHazardRegion.scenarioId = "volcano-hazard-region";

    // tivaraChargeRoute
    const tivaraChargeRoute = new ScenarioRoute(this, -672, 736);
    this.add.existing(tivaraChargeRoute);
    tivaraChargeRoute.pointIds = "tivara-rally-point,tivara-battle-point";
    tivaraChargeRoute.loop = false;
    tivaraChargeRoute.facingAngles = "0,0";
    tivaraChargeRoute.scenarioId = "tivara-charge-route";

    // skaduweeChargeRoute
    const skaduweeChargeRoute = new ScenarioRoute(this, -128, 1088);
    this.add.existing(skaduweeChargeRoute);
    skaduweeChargeRoute.pointIds = "skaduwee-rally-point,skaduwee-battle-point";
    skaduweeChargeRoute.loop = false;
    skaduweeChargeRoute.facingAngles = "0,0";
    skaduweeChargeRoute.scenarioId = "skaduwee-charge-route";

    // tivaraRallyGroup
    const tivaraRallyGroup = new ScenarioGroup(this, -896, 672);
    this.add.existing(tivaraRallyGroup);
    tivaraRallyGroup.memberActorIds = "tivara-dream-captain,tivara-dream-fighter";
    tivaraRallyGroup.requiredTags = "tivara-dream-army";
    tivaraRallyGroup.scenarioId = "tivara-rally-group";

    // skaduweeRallyGroup
    const skaduweeRallyGroup = new ScenarioGroup(this, -240, 1216);
    this.add.existing(skaduweeRallyGroup);
    skaduweeRallyGroup.memberActorIds = "skaduwee-dream-captain,skaduwee-dream-fighter";
    skaduweeRallyGroup.requiredTags = "skaduwee-dream-army";
    skaduweeRallyGroup.scenarioId = "skaduwee-rally-group";

    // dreamIntroShot
    const dreamIntroShot = new ScenarioCameraShot(this, -512, 768);
    this.add.existing(dreamIntroShot);
    dreamIntroShot.z = 0;
    dreamIntroShot.zoom = 0.75;
    dreamIntroShot.durationTicks = 90;
    dreamIntroShot.letterbox = true;
    dreamIntroShot.scenarioId = "dream-intro-shot";

    // tivaraRallyShot
    const tivaraRallyShot = new ScenarioCameraShot(this, -896, 704);
    this.add.existing(tivaraRallyShot);
    tivaraRallyShot.z = 0;
    tivaraRallyShot.zoom = 1;
    tivaraRallyShot.durationTicks = 60;
    tivaraRallyShot.letterbox = false;
    tivaraRallyShot.scenarioId = "tivara-rally-shot";

    // skaduweeRallyShot
    const skaduweeRallyShot = new ScenarioCameraShot(this, -176, 1216);
    this.add.existing(skaduweeRallyShot);
    skaduweeRallyShot.z = 0;
    skaduweeRallyShot.zoom = 1;
    skaduweeRallyShot.durationTicks = 60;
    skaduweeRallyShot.letterbox = false;
    skaduweeRallyShot.scenarioId = "skaduwee-rally-shot";

    // battleFocusShot
    const battleFocusShot = new ScenarioCameraShot(this, -160, 816);
    this.add.existing(battleFocusShot);
    battleFocusShot.z = 0;
    battleFocusShot.zoom = 0.8;
    battleFocusShot.durationTicks = 90;
    battleFocusShot.letterbox = true;
    battleFocusShot.scenarioId = "battle-focus-shot";

    // volcanoOverwhelmsShot
    const volcanoOverwhelmsShot = new ScenarioCameraShot(this, -640, 656);
    this.add.existing(volcanoOverwhelmsShot);
    volcanoOverwhelmsShot.z = 0;
    volcanoOverwhelmsShot.zoom = 0.7;
    volcanoOverwhelmsShot.durationTicks = 90;
    volcanoOverwhelmsShot.letterbox = true;
    volcanoOverwhelmsShot.scenarioId = "volcano-overwhelms-shot";

    // ashesTitleShot
    const ashesTitleShot = new ScenarioCameraShot(this, -512, 768);
    this.add.existing(ashesTitleShot);
    ashesTitleShot.z = 0;
    ashesTitleShot.zoom = 0.6;
    ashesTitleShot.durationTicks = 120;
    ashesTitleShot.letterbox = true;
    ashesTitleShot.scenarioId = "ashes-title-shot";

    // dreamReinforcementWave
    const dreamReinforcementWave = new ScenarioSpawnSet(this, -448, 736);
    this.add.existing(dreamReinforcementWave);
    dreamReinforcementWave.pointIds = "eruption-point,battle-focus-point";
    dreamReinforcementWave.scenarioId = "dream-reinforcement-wave";

    // spawn_2 (components)
    const spawn_2EditorOwner = new EditorOwner(spawn_2);
    spawn_2EditorOwner.owner_id = "3";

    // spawn_1 (components)
    const spawn_1EditorOwner = new EditorOwner(spawn_1);
    spawn_1EditorOwner.owner_id = "2";

    // spawn (components)
    const spawnEditorOwner = new EditorOwner(spawn);
    spawnEditorOwner.owner_id = "1";

    // ankGuard (components)
    const ankGuardEditorOwner = new EditorOwner(ankGuard);
    ankGuardEditorOwner.owner_id = "2";

    // sandhold (components)
    const sandholdEditorOwner = new EditorOwner(sandhold);
    sandholdEditorOwner.owner_id = "2";

    // sandhold_1 (components)
    const sandhold_1EditorOwner = new EditorOwner(sandhold_1);
    sandhold_1EditorOwner.owner_id = "1";

    // temple (components)
    const templeEditorOwner = new EditorOwner(temple);
    templeEditorOwner.owner_id = "1";

    // tivaraSlingshotFemale (components)
    const tivaraSlingshotFemaleEditorOwner = new EditorOwner(tivaraSlingshotFemale);
    tivaraSlingshotFemaleEditorOwner.owner_id = "2";

    // tivaraWorkerFemale (components)
    const tivaraWorkerFemaleEditorOwner = new EditorOwner(tivaraWorkerFemale);
    tivaraWorkerFemaleEditorOwner.owner_id = "1";

    // tivaraWorkerMale (components)
    const tivaraWorkerMaleEditorOwner = new EditorOwner(tivaraWorkerMale);
    tivaraWorkerMaleEditorOwner.owner_id = "1";

    // workMill (components)
    const workMillEditorOwner = new EditorOwner(workMill);
    workMillEditorOwner.owner_id = "1";

    // workMill_1 (components)
    const workMill_1EditorOwner = new EditorOwner(workMill_1);
    workMill_1EditorOwner.owner_id = "2";

    // skaduweeMagicianFemale (components)
    const skaduweeMagicianFemaleEditorOwner = new EditorOwner(skaduweeMagicianFemale);
    skaduweeMagicianFemaleEditorOwner.owner_id = "3";

    // skaduweeWorkerMale (components)
    const skaduweeWorkerMaleEditorOwner = new EditorOwner(skaduweeWorkerMale);
    skaduweeWorkerMaleEditorOwner.owner_id = "3";

    // workMill_2 (components)
    const workMill_2EditorOwner = new EditorOwner(workMill_2);
    workMill_2EditorOwner.owner_id = "3";

    // tivaraWorkerFemale (components)
    const tivaraWorkerFemaleEditorScenarioReference = new EditorScenarioReference(tivaraWorkerFemale);
    tivaraWorkerFemaleEditorScenarioReference.scenarioId = "tivara-dream-captain";
    tivaraWorkerFemaleEditorScenarioReference.tags = "tivara-dream-army,dream-captain";

    // tivaraWorkerMale (components)
    const tivaraWorkerMaleEditorScenarioReference = new EditorScenarioReference(tivaraWorkerMale);
    tivaraWorkerMaleEditorScenarioReference.scenarioId = "tivara-dream-fighter";
    tivaraWorkerMaleEditorScenarioReference.tags = "tivara-dream-army";

    // tivaraSlingshotFemale (components)
    const tivaraSlingshotFemaleEditorScenarioReference = new EditorScenarioReference(tivaraSlingshotFemale);
    tivaraSlingshotFemaleEditorScenarioReference.scenarioId = "tivara-opposition-captain";
    tivaraSlingshotFemaleEditorScenarioReference.tags = "tivara-scripted-army,dream-captain";

    // skaduweeMagicianFemale (components)
    const skaduweeMagicianFemaleEditorScenarioReference = new EditorScenarioReference(skaduweeMagicianFemale);
    skaduweeMagicianFemaleEditorScenarioReference.scenarioId = "skaduwee-dream-captain";
    skaduweeMagicianFemaleEditorScenarioReference.tags = "skaduwee-dream-army,dream-captain";

    // skaduweeWorkerMale (components)
    const skaduweeWorkerMaleEditorScenarioReference = new EditorScenarioReference(skaduweeWorkerMale);
    skaduweeWorkerMaleEditorScenarioReference.scenarioId = "skaduwee-dream-fighter";
    skaduweeWorkerMaleEditorScenarioReference.tags = "skaduwee-dream-army";

    // lavaSfx (prefab fields)
    lavaSfx.sfxType = "lava";

    // lavaSfx_1 (prefab fields)
    lavaSfx_1.sfxType = "lava";

    // lavaSfx_2 (prefab fields)
    lavaSfx_2.sfxType = "lava";

    // showcase_toxicFrog
    const showcase_toxicFrog = new ToxicFrog(this, 0, 64);
    this.add.existing(showcase_toxicFrog);

    // showcase_treeBird
    const showcase_treeBird = new TreeBird(this, 64, 96);
    this.add.existing(showcase_treeBird);

    // showcase_waterSeagull
    const showcase_waterSeagull = new WaterSeagull(this, 128, 128);
    this.add.existing(showcase_waterSeagull);

    // showcase_orc1
    const showcase_orc1 = new Orc1(this, 192, 160);
    this.add.existing(showcase_orc1);

    // showcase_orc2
    const showcase_orc2 = new Orc2(this, 256, 192);
    this.add.existing(showcase_orc2);

    // showcase_orc3
    const showcase_orc3 = new Orc3(this, 320, 224);
    this.add.existing(showcase_orc3);

    // showcase_plant1
    const showcase_plant1 = new Plant1(this, 384, 256);
    this.add.existing(showcase_plant1);

    // showcase_plant2
    const showcase_plant2 = new Plant2(this, 448, 288);
    this.add.existing(showcase_plant2);

    // showcase_plant3
    const showcase_plant3 = new Plant3(this, 512, 320);
    this.add.existing(showcase_plant3);

    // showcase_vampires1
    const showcase_vampires1 = new Vampires1(this, 576, 352);
    this.add.existing(showcase_vampires1);

    // showcase_vampires2
    const showcase_vampires2 = new Vampires2(this, -64, 96);
    this.add.existing(showcase_vampires2);

    // showcase_vampires3
    const showcase_vampires3 = new Vampires3(this, 0, 128);
    this.add.existing(showcase_vampires3);

    // showcase_undeadLandTree1
    const showcase_undeadLandTree1 = new UndeadLandTree1(this, 64, 160);
    this.add.existing(showcase_undeadLandTree1);

    // showcase_fenceLeftCorner
    const showcase_fenceLeftCorner = new FenceLeftCorner(this, 128, 192);
    this.add.existing(showcase_fenceLeftCorner);

    // showcase_fenceRightCorner
    const showcase_fenceRightCorner = new FenceRightCorner(this, 192, 224);
    this.add.existing(showcase_fenceRightCorner);

    // showcase_bridgeStone
    const showcase_bridgeStone = new BridgeStone(this, 256, 256);
    this.add.existing(showcase_bridgeStone);

    // showcase_bushUpwardsSmall
    const showcase_bushUpwardsSmall = new BushUpwardsSmall(this, 320, 288);
    this.add.existing(showcase_bushUpwardsSmall);

    // showcase_goblinHut
    const showcase_goblinHut = new GoblinHut(this, 384, 320);
    this.add.existing(showcase_goblinHut);

    // showcase_goblinHut1
    const showcase_goblinHut1 = new GoblinHut1(this, 448, 352);
    this.add.existing(showcase_goblinHut1);

    // showcase_goblinMeatCooking
    const showcase_goblinMeatCooking = new GoblinMeatCooking(this, 512, 384);
    this.add.existing(showcase_goblinMeatCooking);

    // showcase_goblinPot
    const showcase_goblinPot = new GoblinPot(this, -128, 128);
    this.add.existing(showcase_goblinPot);

    // showcase_goblinRocksPile
    const showcase_goblinRocksPile = new GoblinRocksPile(this, -64, 160);
    this.add.existing(showcase_goblinRocksPile);

    // showcase_goblinStairs
    const showcase_goblinStairs = new GoblinStairs(this, 0, 192);
    this.add.existing(showcase_goblinStairs);

    // showcase_goblinTent
    const showcase_goblinTent = new GoblinTent(this, 64, 224);
    this.add.existing(showcase_goblinTent);

    // showcase_goblinTree
    const showcase_goblinTree = new GoblinTree(this, 128, 256);
    this.add.existing(showcase_goblinTree);

    // showcase_goblinTreeTrunk
    const showcase_goblinTreeTrunk = new GoblinTreeTrunk(this, 192, 288);
    this.add.existing(showcase_goblinTreeTrunk);

    // showcase_goblinWoodenHangboard
    const showcase_goblinWoodenHangboard = new GoblinWoodenHangboard(this, 256, 320);
    this.add.existing(showcase_goblinWoodenHangboard);

    // showcase_humidBonefire
    const showcase_humidBonefire = new HumidBonefire(this, 320, 352);
    this.add.existing(showcase_humidBonefire);

    // showcase_humidCentipede
    const showcase_humidCentipede = new HumidCentipede(this, 384, 384);
    this.add.existing(showcase_humidCentipede);

    // showcase_humidCocoonWeb
    const showcase_humidCocoonWeb = new HumidCocoonWeb(this, 448, 416);
    this.add.existing(showcase_humidCocoonWeb);

    // showcase_humidDemonScull
    const showcase_humidDemonScull = new HumidDemonScull(this, -192, 160);
    this.add.existing(showcase_humidDemonScull);

    // showcase_humidDinosaurSkeletonFull
    const showcase_humidDinosaurSkeletonFull = new HumidDinosaurSkeletonFull(this, -128, 192);
    this.add.existing(showcase_humidDinosaurSkeletonFull);

    // showcase_humidDinosaurSkeletonHead
    const showcase_humidDinosaurSkeletonHead = new HumidDinosaurSkeletonHead(this, -64, 224);
    this.add.existing(showcase_humidDinosaurSkeletonHead);

    // showcase_humidDinosaurSkeletonPart1
    const showcase_humidDinosaurSkeletonPart1 = new HumidDinosaurSkeletonPart1(this, 0, 256);
    this.add.existing(showcase_humidDinosaurSkeletonPart1);

    // showcase_humidDinosaurSkeletonPart2
    const showcase_humidDinosaurSkeletonPart2 = new HumidDinosaurSkeletonPart2(this, 64, 288);
    this.add.existing(showcase_humidDinosaurSkeletonPart2);

    // showcase_humidHumanSkeleton
    const showcase_humidHumanSkeleton = new HumidHumanSkeleton(this, 128, 320);
    this.add.existing(showcase_humidHumanSkeleton);

    // showcase_rockyDragonBonesBody
    const showcase_rockyDragonBonesBody = new RockyDragonBonesBody(this, 192, 352);
    this.add.existing(showcase_rockyDragonBonesBody);

    // showcase_rockyDragonBonesFull
    const showcase_rockyDragonBonesFull = new RockyDragonBonesFull(this, 256, 384);
    this.add.existing(showcase_rockyDragonBonesFull);

    // showcase_rockyDragonBonesTail
    const showcase_rockyDragonBonesTail = new RockyDragonBonesTail(this, 320, 416);
    this.add.existing(showcase_rockyDragonBonesTail);

    // showcase_rockyDragonBonesWing1
    const showcase_rockyDragonBonesWing1 = new RockyDragonBonesWing1(this, 384, 448);
    this.add.existing(showcase_rockyDragonBonesWing1);

    // showcase_rockyDragonBonesWing2
    const showcase_rockyDragonBonesWing2 = new RockyDragonBonesWing2(this, -256, 192);
    this.add.existing(showcase_rockyDragonBonesWing2);

    // showcase_rockyLianaBridges
    const showcase_rockyLianaBridges = new RockyLianaBridges(this, -192, 224);
    this.add.existing(showcase_rockyLianaBridges);

    // showcase_rockyLianaBridges1
    const showcase_rockyLianaBridges1 = new RockyLianaBridges1(this, -128, 256);
    this.add.existing(showcase_rockyLianaBridges1);

    // showcase_rockyLianaBridges2
    const showcase_rockyLianaBridges2 = new RockyLianaBridges2(this, -64, 288);
    this.add.existing(showcase_rockyLianaBridges2);

    // showcase_rockyLianaBridges3
    const showcase_rockyLianaBridges3 = new RockyLianaBridges3(this, 0, 320);
    this.add.existing(showcase_rockyLianaBridges3);

    // showcase_rockyLianaBridges4
    const showcase_rockyLianaBridges4 = new RockyLianaBridges4(this, 64, 352);
    this.add.existing(showcase_rockyLianaBridges4);

    // showcase_rockyLianaBridges5
    const showcase_rockyLianaBridges5 = new RockyLianaBridges5(this, 128, 384);
    this.add.existing(showcase_rockyLianaBridges5);

    // showcase_rockyLianaBridges7
    const showcase_rockyLianaBridges7 = new RockyLianaBridges7(this, 192, 416);
    this.add.existing(showcase_rockyLianaBridges7);

    // showcase_rockyOvalLeafTree3
    const showcase_rockyOvalLeafTree3 = new RockyOvalLeafTree3(this, 256, 448);
    this.add.existing(showcase_rockyOvalLeafTree3);

    // showcase_rockyYurt2
    const showcase_rockyYurt2 = new RockyYurt2(this, 320, 480);
    this.add.existing(showcase_rockyYurt2);

    // showcase_shipwreckShipwreck
    const showcase_shipwreckShipwreck = new ShipwreckShipwreck(this, -320, 224);
    this.add.existing(showcase_shipwreckShipwreck);

    // showcase_undeadLandDeadTreeAnim1
    const showcase_undeadLandDeadTreeAnim1 = new UndeadLandDeadTreeAnim1(this, -256, 256);
    this.add.existing(showcase_undeadLandDeadTreeAnim1);

    // showcase_undeadLandDeadTreeAnim2
    const showcase_undeadLandDeadTreeAnim2 = new UndeadLandDeadTreeAnim2(this, -192, 288);
    this.add.existing(showcase_undeadLandDeadTreeAnim2);

    // showcase_undeadLandDeadTreeAnim3
    const showcase_undeadLandDeadTreeAnim3 = new UndeadLandDeadTreeAnim3(this, -128, 320);
    this.add.existing(showcase_undeadLandDeadTreeAnim3);

    // showcase_undeadLandPileSculls1
    const showcase_undeadLandPileSculls1 = new UndeadLandPileSculls1(this, -64, 352);
    this.add.existing(showcase_undeadLandPileSculls1);

    // showcase_goblinJewel
    const showcase_goblinJewel = new GoblinJewel(this, 0, 384);
    this.add.existing(showcase_goblinJewel);

    // showcase_goblinMushroom
    const showcase_goblinMushroom = new GoblinMushroom(this, 64, 416);
    this.add.existing(showcase_goblinMushroom);

    // showcase_goblinPlanks
    const showcase_goblinPlanks = new GoblinPlanks(this, 128, 448);
    this.add.existing(showcase_goblinPlanks);

    // showcase_goblinSkull
    const showcase_goblinSkull = new GoblinSkull(this, 192, 480);
    this.add.existing(showcase_goblinSkull);

    // showcase_goblinSpikes
    const showcase_goblinSpikes = new GoblinSpikes(this, 256, 512);
    this.add.existing(showcase_goblinSpikes);

    // showcase_goblinThorns
    const showcase_goblinThorns = new GoblinThorns(this, -384, 256);
    this.add.existing(showcase_goblinThorns);

    // showcase_humidBeigeRock
    const showcase_humidBeigeRock = new HumidBeigeRock(this, -320, 288);
    this.add.existing(showcase_humidBeigeRock);

    // showcase_humidBlueGreenCrystal
    const showcase_humidBlueGreenCrystal = new HumidBlueGreenCrystal(this, -256, 320);
    this.add.existing(showcase_humidBlueGreenCrystal);

    // showcase_humidCavemanStatue
    const showcase_humidCavemanStatue = new HumidCavemanStatue(this, -192, 352);
    this.add.existing(showcase_humidCavemanStatue);

    // showcase_humidDarkTotem
    const showcase_humidDarkTotem = new HumidDarkTotem(this, -128, 384);
    this.add.existing(showcase_humidDarkTotem);

    // showcase_humidCrystalBlueGreenVertical
    const showcase_humidCrystalBlueGreenVertical = new HumidCrystalBlueGreenVertical(this, -64, 416);
    this.add.existing(showcase_humidCrystalBlueGreenVertical);

    // showcase_humidWhiteCrystalVertical
    const showcase_humidWhiteCrystalVertical = new HumidWhiteCrystalVertical(this, 0, 448);
    this.add.existing(showcase_humidWhiteCrystalVertical);

    // showcase_humidMagicCircle
    const showcase_humidMagicCircle = new HumidMagicCircle(this, 64, 480);
    this.add.existing(showcase_humidMagicCircle);

    // showcase_humidMushroom
    const showcase_humidMushroom = new HumidMushroom(this, 128, 512);
    this.add.existing(showcase_humidMushroom);

    // showcase_rockyBlackMushrooms
    const showcase_rockyBlackMushrooms = new RockyBlackMushrooms(this, 192, 544);
    this.add.existing(showcase_rockyBlackMushrooms);

    // showcase_rockyOrangeMushrooms
    const showcase_rockyOrangeMushrooms = new RockyOrangeMushrooms(this, -448, 288);
    this.add.existing(showcase_rockyOrangeMushrooms);

    // showcase_rockyOvalRock
    const showcase_rockyOvalRock = new RockyOvalRock(this, -384, 320);
    this.add.existing(showcase_rockyOvalRock);

    // showcase_rockyStonePyramid
    const showcase_rockyStonePyramid = new RockyStonePyramid(this, -320, 352);
    this.add.existing(showcase_rockyStonePyramid);

    // showcase_waterLily
    const showcase_waterLily = new WaterLily(this, -256, 384);
    this.add.existing(showcase_waterLily);

    // showcase_tallGrass8
    const showcase_tallGrass8 = new TallGrass8(this, -192, 416);
    this.add.existing(showcase_tallGrass8);

    // showcase_treeTrunkLeft
    const showcase_treeTrunkLeft = new TreeTrunkLeft(this, -128, 448);
    this.add.existing(showcase_treeTrunkLeft);

    // showcase_treeTrunkRight
    const showcase_treeTrunkRight = new TreeTrunkRight(this, -64, 480);
    this.add.existing(showcase_treeTrunkRight);

    // showcase_largeTreeWithLeaves
    const showcase_largeTreeWithLeaves = new LargeTreeWithLeaves(this, 0, 512);
    this.add.existing(showcase_largeTreeWithLeaves);

    // showcase_rampEarthEmpty
    const showcase_rampEarthEmpty = new RampEarthEmpty(this, 64, 544);
    this.add.existing(showcase_rampEarthEmpty);

    // showcase_rampEarthPlatformBottom
    const showcase_rampEarthPlatformBottom = new RampEarthPlatformBottom(this, 128, 576);
    this.add.existing(showcase_rampEarthPlatformBottom);

    // showcase_rampEarthPlatformLeft
    const showcase_rampEarthPlatformLeft = new RampEarthPlatformLeft(this, -512, 320);
    this.add.existing(showcase_rampEarthPlatformLeft);

    // showcase_rampEarthPlatformRight
    const showcase_rampEarthPlatformRight = new RampEarthPlatformRight(this, -448, 352);
    this.add.existing(showcase_rampEarthPlatformRight);

    // showcase_rampEarthPlatformTop
    const showcase_rampEarthPlatformTop = new RampEarthPlatformTop(this, -384, 384);
    this.add.existing(showcase_rampEarthPlatformTop);

    // showcase_rampEarthBottomLeft
    const showcase_rampEarthBottomLeft = new RampEarthBottomLeft(this, -320, 416);
    this.add.existing(showcase_rampEarthBottomLeft);

    // showcase_rampEarthBottomRight
    const showcase_rampEarthBottomRight = new RampEarthBottomRight(this, -256, 448);
    this.add.existing(showcase_rampEarthBottomRight);

    // showcase_rampEarthTopLeft
    const showcase_rampEarthTopLeft = new RampEarthTopLeft(this, -192, 480);
    this.add.existing(showcase_rampEarthTopLeft);

    // showcase_rampEarthTopRight
    const showcase_rampEarthTopRight = new RampEarthTopRight(this, -128, 512);
    this.add.existing(showcase_rampEarthTopRight);

    // showcase_rampEarthSpikeBottom
    const showcase_rampEarthSpikeBottom = new RampEarthSpikeBottom(this, -64, 544);
    this.add.existing(showcase_rampEarthSpikeBottom);

    // showcase_rampEarthSpikeLeft
    const showcase_rampEarthSpikeLeft = new RampEarthSpikeLeft(this, 0, 576);
    this.add.existing(showcase_rampEarthSpikeLeft);

    // showcase_rampEarthSpikeRight
    const showcase_rampEarthSpikeRight = new RampEarthSpikeRight(this, 64, 608);
    this.add.existing(showcase_rampEarthSpikeRight);

    // showcase_rampEarthSpikeTop
    const showcase_rampEarthSpikeTop = new RampEarthSpikeTop(this, -576, 352);
    this.add.existing(showcase_rampEarthSpikeTop);

    // showcase_natureGrass
    const showcase_natureGrass = new NatureGrass(this, -512, 384);
    this.add.existing(showcase_natureGrass);

    // showcase_natureRock
    const showcase_natureRock = new NatureRock(this, -448, 416);
    this.add.existing(showcase_natureRock);

    // showcase_rockPilesSnow
    const showcase_rockPilesSnow = new RockPilesSnow(this, -384, 448);
    this.add.existing(showcase_rockPilesSnow);

    // showcase_stoneWater1
    const showcase_stoneWater1 = new StoneWater1(this, -320, 480);
    this.add.existing(showcase_stoneWater1);

    this.tilemap = tilemap;

    this.events.emit("scene-awake");
  }

  public declare tilemap: Phaser.Tilemaps.Tilemap;

  /* START-USER-CODE */

  override create() {
    this.editorCreate();

    super.create();

    this.applySmokeTint();
    this.spawnClouds();
  }

  private applySmokeTint() {
    const tint = 0xcccccc;
    this.children.each(function (child: any) {
      // if tilemap, then skip
      if (child instanceof Phaser.Tilemaps.TilemapLayer) {
        return;
      }

      if (child.setTint) {
        child.setTint(tint); // Apply a dark tint
      }
      if (child instanceof Phaser.GameObjects.Container) {
        child.list.forEach((child: any) => {
          if (child.setTint) {
            child.setTint(tint); // Apply a dark tint
          }
        });
      }
    });
    console.log("tinted for effect");
  }

  /**
   * Creates the decorative cloud layer after the authored map and gameplay anchors exist.
   * The effect is local presentation only and is intentionally excluded from deterministic campaign state.
   */
  private spawnClouds() {
    // Get tilemap dimensions
    const tilemapWidth = this.tilemap.widthInPixels;
    const tilemapHeight = this.tilemap.heightInPixels;

    // Function to spawn a single cloud
    const spawnSingleCloud = (startOffScreen = true) => {
      const cloud = this.add.image(0, 0, "factions", "buildings/skaduwee/infantry_inn/cloud-vertical.png");

      // Rotate cloud to be horizontal
      cloud.setAngle(90);
      // we can use random here as it's just visual variation
      cloud.setAlpha(0.05 + Math.random() * 0.05);
      cloud.setOrigin(0, 0);
      cloud.setDepth(1000000);

      // Randomize cloud position within the tilemap area
      const randomY = Phaser.Math.Between(-tilemapHeight / 4, tilemapHeight);

      // If starting off-screen, position clouds left of the map
      let randomX;
      if (startOffScreen) {
        randomX = -Phaser.Math.Between(0, tilemapWidth); // Starts off-screen
      } else {
        randomX = Phaser.Math.Between(0, tilemapWidth); // Starts somewhere on-screen
      }

      cloud.setPosition(randomX, randomY);
      const scale = Phaser.Math.Between(4, 20);
      cloud.setScale(scale);

      // Tween cloud to move across the map
      this.tweens.add({
        targets: cloud,
        x: tilemapWidth + 200, // Moves beyond the right edge of the map
        duration: 20000 + scale * 3000, // Larger clouds move slower
        repeat: -1,

        onComplete: () => {
          // Reset cloud position after completing the tween
          cloud.setPosition(randomX, randomY);
        }
      });
    };

    // Spawn multiple clouds
    const numClouds = 100; // Adjust the number of clouds as needed
    for (let i = 0; i < numClouds; i++) {
      const startOffScreen = i < numClouds / 2; // Half of the clouds start on-screen
      spawnSingleCloud(startOffScreen); // Randomize spawn time
    }
  }

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
