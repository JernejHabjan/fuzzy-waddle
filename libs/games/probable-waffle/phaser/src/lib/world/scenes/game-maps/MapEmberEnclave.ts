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
