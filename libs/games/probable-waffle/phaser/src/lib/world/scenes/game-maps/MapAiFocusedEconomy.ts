import Phaser from "phaser";
import GameProbableWaffleScene from "../GameProbableWaffleScene";
import Spawn from "../../../prefabs/buildings/misc/Spawn";
import EditorOwner from "../editor-components/EditorOwner";

/** Small empty economy test map: scenarios supply their own sources, orders and workers. */
export default class MapAiFocusedEconomy extends GameProbableWaffleScene {
  public declare tilemap: Phaser.Tilemaps.Tilemap;

  constructor() {
    super("MapAiFocusedEconomy");
  }

  editorCreate(): void {
    const tilemap = this.add.tilemap("tiles_ai_focused_economy");
    tilemap.addTilesetImage("tiles", "tiles_1");
    tilemap.createLayer("TileMap_level_1", ["tiles"], 0, 0);
    const first = new Spawn(this, 32, 672);
    this.add.existing(first);
    new EditorOwner(first).owner_id = "1";
    const second = new Spawn(this, -192, 256);
    this.add.existing(second);
    new EditorOwner(second).owner_id = "2";
    this.tilemap = tilemap;
    this.events.emit("scene-awake");
  }

  override create(): void {
    this.editorCreate();
    super.create();
  }
}
