import GameProbableWaffleScene from "../GameProbableWaffleScene";
import Spawn from "../../../prefabs/buildings/misc/Spawn";
import EditorOwner from "../editor-components/EditorOwner";
import Tree6 from "../../../prefabs/outside/foliage/trees/resources/Tree6";
import StonePile from "../../../prefabs/outside/resources/stone-pile/StonePile";
import Minerals from "../../../prefabs/outside/resources/minerals/Minerals";

/** Eight mirrored bases on the same flat terrain as the open-economy fixture. */
export default class MapOpenFrontier extends GameProbableWaffleScene {
  constructor() {
    super("MapOpenFrontier");
  }

  editorCreate(): void {
    const tilemap = this.add.tilemap("tiles_ai_open_economy");
    tilemap.addTilesetImage("tiles", "tiles_1");
    tilemap.createLayer("TileMap_level_1", ["tiles"], 0, 0);

    // Odd spawn IDs are on the west side and even IDs are on the east side.
    const spawns = [
      ["1", 32, 272],
      ["2", 32, 1328],
      ["3", -1024, 800],
      ["4", 1088, 800],
      ["5", -448, 544],
      ["6", 512, 1056],
      ["7", 288, 528],
      ["8", -224, 1072]
    ] as const;
    for (const [ownerId, x, y] of spawns) {
      const spawn = new Spawn(this, x, y);
      this.add.existing(spawn);
      new EditorOwner(spawn).owner_id = ownerId;
    }

    for (const [x, y] of [
      [0, 160],
      [0, 384],
      [64, 1440],
      [64, 1216],
      [-1056, 688],
      [-1056, 912],
      [1120, 912],
      [1120, 688],
      [-480, 432],
      [-480, 656],
      [544, 1168],
      [544, 944],
      [256, 416],
      [256, 640],
      [-192, 1184],
      [-192, 960]
    ])
      this.add.existing(new Tree6(this, x, y));
    for (const [x, y] of [
      [-160, 240],
      [224, 1360],
      [-1216, 768],
      [1280, 832],
      [-640, 512],
      [704, 1088],
      [96, 496],
      [-32, 1104]
    ])
      this.add.existing(new StonePile(this, x, y));
    for (const [x, y] of [
      [224, 304],
      [-160, 1296],
      [-832, 832],
      [896, 768],
      [-256, 576],
      [320, 1024],
      [480, 560],
      [-416, 1040]
    ])
      this.add.existing(new Minerals(this, x, y));

    this.tilemap = tilemap;
    this.events.emit("scene-awake");
  }

  override create(): void {
    this.editorCreate();
    super.create();
  }
}
