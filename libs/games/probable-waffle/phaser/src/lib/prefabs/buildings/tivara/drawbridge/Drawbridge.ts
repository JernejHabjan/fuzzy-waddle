import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { type DrawbridgeSide, type GateOrientation, ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { isGateOrientationMirrored } from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/gate-footprint";
import { ConstructionGameObjectInterfaceComponent } from "../../../../entity/components/construction/construction-game-object-interface-component";
import { DrawbridgeComponent } from "../../../../entity/components/building/drawbridge-component";
import { ActorDataChangedEvent, setActorData } from "../../../../data/actor-data";
import { getActorComponent } from "../../../../data/actor-component";
/* END-USER-IMPORTS */

export default class Drawbridge extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 64, y ?? 144);

    // foundation
    const foundation = scene.add.image(0, 0, "factions", "buildings/tivara/wall/foundation/foundation_1.png");
    foundation.setInteractive(
      new Phaser.Geom.Polygon("0 70 32 52 64 70 64 84 32 98 0 84"),
      Phaser.Geom.Polygon.Contains
    );
    foundation.setOrigin(0.5, 0.8352819626557144);
    foundation.visible = false;
    this.add(foundation);

    // cursor
    const cursor = scene.add.image(
      -10,
      46,
      "factions",
      "buildings/tivara/stone_gate/drawbridge/bottom_right/drawbridge_front1.png"
    );
    cursor.setOrigin(0.5, 0.818);
    cursor.visible = false;
    this.add(cursor);

    // drawbridgeImage
    const drawbridgeImage = scene.add.image(
      -10,
      46,
      "factions",
      "buildings/tivara/stone_gate/drawbridge/bottom_right/drawbridge_front1.png"
    );
    drawbridgeImage.setInteractive(
      new Phaser.Geom.Polygon("24 80 80 56 120 76 120 116 64 140 24 116"),
      Phaser.Geom.Polygon.Contains
    );
    drawbridgeImage.setOrigin(0.5, 0.818);
    this.add(drawbridgeImage);

    this.foundation = foundation;
    this.cursor = cursor;
    this.drawbridgeImage = drawbridgeImage;

    /* START-USER-CTR-CODE */
    this.setup();
    /* END-USER-CTR-CODE */
  }

  private foundation: Phaser.GameObjects.Image;
  private cursor: Phaser.GameObjects.Image;
  private drawbridgeImage: Phaser.GameObjects.Image;

  /* START-USER-CODE */
  override name = ObjectNames.Drawbridge;

  private setup() {
    setActorData(
      this,
      [new ConstructionGameObjectInterfaceComponent(this, this.handlePrefabVisibility, this.cursor)],
      []
    );
    this.on(DrawbridgeComponent.StateChangedEvent, this.syncVisualsFromDrawbridgeComponent, this);
    this.on(ActorDataChangedEvent, this.syncVisualsFromDrawbridgeComponent, this);
  }

  private syncVisualsFromDrawbridgeComponent() {
    const drawbridge = getActorComponent(this, DrawbridgeComponent);
    const side: DrawbridgeSide = drawbridge?.getSide() ?? "front";
    const orientation: GateOrientation = drawbridge?.getOrientation() ?? "bottomRight";
    const frameIndex: 1 | 2 | 3 | 4 | 5 = drawbridge?.getFrameIndex() ?? 1;
    const mirrored = isGateOrientationMirrored(orientation);
    const scaleX = mirrored ? -1 : 1;

    const offsetX = side === "front" ? -10 * scaleX : 14 * scaleX;
    const offsetY = side === "front" ? 46 : 12;

    this.drawbridgeImage.setPosition(offsetX, offsetY);
    this.cursor.setPosition(offsetX, offsetY);
    this.drawbridgeImage.setScale(scaleX, 1);
    this.cursor.setScale(scaleX, 1);

    this.drawbridgeImage.setTexture("factions", this.resolveFrame(side, frameIndex));
    this.cursor.setTexture("factions", this.resolveFrame(side, 1));
  }

  private resolveFrame(side: DrawbridgeSide, frameIndex: 1 | 2 | 3 | 4 | 5): string {
    return side === "back"
      ? `buildings/tivara/stone_gate/drawbridge/top_left/drawbridge_back${frameIndex}.png`
      : `buildings/tivara/stone_gate/drawbridge/bottom_right/drawbridge_front${frameIndex}.png`;
  }

  private handlePrefabVisibility = (progress: number | null) => {
    this.cursor.visible = progress === null;
    this.drawbridgeImage.visible = progress === 100;
    this.foundation.visible = progress !== null && progress < 100;
    this.syncVisualsFromDrawbridgeComponent();
  };

  override destroy(fromScene?: boolean) {
    this.off(DrawbridgeComponent.StateChangedEvent, this.syncVisualsFromDrawbridgeComponent, this);
    this.off(ActorDataChangedEvent, this.syncVisualsFromDrawbridgeComponent, this);
    super.destroy(fromScene);
  }
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
