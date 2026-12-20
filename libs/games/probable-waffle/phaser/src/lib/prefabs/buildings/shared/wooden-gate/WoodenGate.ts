import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { type GateOrientation, type GateState, ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import {
  getGateSpriteSwingSide,
  isGateOrientationMirrored
} from "@fuzzy-waddle/probable-waffle-gameplay/entity/components/building/gate-footprint";
import { ConstructionGameObjectInterfaceComponent } from "../../../../entity/components/construction/construction-game-object-interface-component";
import { GateComponent } from "../../../../entity/components/building/gate-component";
import { ActorDataChangedEvent, setActorData } from "../../../../data/actor-data";
import { getActorComponent } from "../../../../data/actor-component";
/* END-USER-IMPORTS */

export default class WoodenGate extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 64, y ?? 144);

    const hitPolygon = new Phaser.Geom.Polygon("0 64 96 16 128 32 128 136 32 176 0 156");

    // foundation
    const foundation = scene.add.image(0, 0, "factions", "buildings/shared/wooden_tower/wooden_tower_foundation.png");
    foundation.setInteractive(hitPolygon, Phaser.Geom.Polygon.Contains);
    foundation.setOrigin(0.5, 0.879);
    foundation.visible = false;
    this.add(foundation);

    // cursor
    const cursor = scene.add.image(0, 0, "factions", "buildings/shared/wooden_gate/wooden_gate_top_left_open.png");
    cursor.setOrigin(0.5, 0.818);
    cursor.visible = false;
    this.add(cursor);

    // gateImage
    const gateImage = scene.add.image(0, 0, "factions", "buildings/shared/wooden_gate/wooden_gate_top_left_open.png");
    gateImage.setInteractive(hitPolygon, Phaser.Geom.Polygon.Contains);
    gateImage.setOrigin(0.5, 0.818);
    this.add(gateImage);

    this.foundation = foundation;
    this.cursor = cursor;
    this.gateImage = gateImage;

    /* START-USER-CTR-CODE */
    this.setup();
    /* END-USER-CTR-CODE */
  }

  private foundation: Phaser.GameObjects.Image;
  private cursor: Phaser.GameObjects.Image;
  private gateImage: Phaser.GameObjects.Image;

  /* START-USER-CODE */
  override name = ObjectNames.WoodenGate;

  private setup() {
    setActorData(
      this,
      [new ConstructionGameObjectInterfaceComponent(this, this.handlePrefabVisibility, this.cursor)],
      []
    );
    this.on(GateComponent.StateChangedEvent, this.syncVisualsFromGateComponent, this);
    this.on(ActorDataChangedEvent, this.syncVisualsFromGateComponent, this);
  }

  private syncVisualsFromGateComponent() {
    const gateComponent = getActorComponent(this, GateComponent);
    const orientation: GateOrientation = gateComponent?.getOrientation() ?? "topLeft";
    const state: GateState = gateComponent?.getState() ?? "open";
    const mirrored = isGateOrientationMirrored(orientation);
    const scaleX = mirrored ? -1 : 1;

    this.gateImage.setScale(scaleX, 1);
    this.cursor.setScale(scaleX, 1);
    this.gateImage.setTexture("factions", this.resolveFrame(orientation, state));
    this.cursor.setTexture("factions", this.resolveFrame(orientation, "open"));
  }

  private resolveFrame(orientation: GateOrientation, state: GateState): string {
    if (state === "closed") {
      return "buildings/shared/wooden_gate/wooden_gate_closed.png";
    }
    const swingSide = getGateSpriteSwingSide(orientation);
    if (state === "closing" || state === "opening") {
      return swingSide === "topLeft"
        ? "buildings/shared/wooden_gate/wooden_gate_top_left_opening_closing.png"
        : "buildings/shared/wooden_gate/wooden_gate_bottom_right_opening_closing.png";
    }
    return swingSide === "topLeft"
      ? "buildings/shared/wooden_gate/wooden_gate_top_left_open.png"
      : "buildings/shared/wooden_gate/wooden_gate_bottom_right_open.png";
  }

  private handlePrefabVisibility = (progress: number | null) => {
    this.cursor.visible = progress === null;
    this.gateImage.visible = progress === 100;
    this.foundation.visible = progress !== null && progress < 100;
    this.syncVisualsFromGateComponent();
  };

  override destroy(fromScene?: boolean) {
    this.off(GateComponent.StateChangedEvent, this.syncVisualsFromGateComponent, this);
    this.off(ActorDataChangedEvent, this.syncVisualsFromGateComponent, this);
    super.destroy(fromScene);
  }
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
