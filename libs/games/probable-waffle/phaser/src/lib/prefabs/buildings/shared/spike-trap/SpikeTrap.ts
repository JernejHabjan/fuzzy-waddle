import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames, type TrapState } from "@fuzzy-waddle/probable-waffle-protocol";
import { ConstructionGameObjectInterfaceComponent } from "../../../../entity/components/construction/construction-game-object-interface-component";
import { TrapComponent } from "../../../../entity/components/building/trap-component";
import { ActorDataChangedEvent, setActorData } from "../../../../data/actor-data";
import { getActorComponent } from "../../../../data/actor-component";
import { DepthHelper } from "../../../../world/services/depth.helper";
/* END-USER-IMPORTS */

export default class SpikeTrap extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 32, y ?? 48);

    const foundationHitPolygon = new Phaser.Geom.Polygon("0 80 32 64 64 80 32 96");
    const trapHitPolygon = new Phaser.Geom.Polygon("32 24 64 48 32 64 0 48");

    // foundation
    const foundation = scene.add.image(0, 0, "factions", "buildings/shared/wooden_wall/foundation/foundation.png");
    foundation.setInteractive(foundationHitPolygon, Phaser.Geom.Polygon.Contains);
    foundation.setOrigin(0.5, 0.8352819626557144);
    foundation.visible = false;
    this.add(foundation);

    // cursor
    const cursor = scene.add.image(0, 0, "factions", "buildings/shared/spike_trap/spike_trap_extended.png");
    cursor.setOrigin(0.5, 0.75);
    cursor.visible = false;
    this.add(cursor);

    // trapImage
    const trapImage = scene.add.image(0, 0, "factions", "buildings/shared/spike_trap/spike_trap_armed.png");
    trapImage.setInteractive(trapHitPolygon, Phaser.Geom.Polygon.Contains);
    trapImage.setOrigin(0.5, 0.75);
    this.add(trapImage);

    this.foundation = foundation;
    this.cursor = cursor;
    this.trapImage = trapImage;

    /* START-USER-CTR-CODE */
    this.setup();
    /* END-USER-CTR-CODE */
  }

  private foundation: Phaser.GameObjects.Image;
  private cursor: Phaser.GameObjects.Image;
  private trapImage: Phaser.GameObjects.Image;

  /* START-USER-CODE */
  override name = ObjectNames.SpikeTrap;

  private setup() {
    setActorData(
      this,
      [new ConstructionGameObjectInterfaceComponent(this, this.handlePrefabVisibility, this.cursor)],
      []
    );
    this.on(TrapComponent.StateChangedEvent, this.syncVisualsFromTrapComponent, this);
    this.on(ActorDataChangedEvent, this.syncVisualsFromTrapComponent, this);
  }

  private syncVisualsFromTrapComponent() {
    const trapComponent = getActorComponent(this, TrapComponent);
    const state: TrapState = trapComponent?.getState() ?? "armed";
    const isExtended = state === "triggered" || state === "expired";

    this.trapImage.setTexture(
      "factions",
      isExtended
        ? "buildings/shared/spike_trap/spike_trap_extended.png"
        : "buildings/shared/spike_trap/spike_trap_armed.png"
    );
    // Subtle semi-transparent profile while armed for owner/allies; full opacity once sprung.
    this.trapImage.setAlpha(isExtended ? 1 : 0.7);
    DepthHelper.setActorDepth(this);
  }

  private handlePrefabVisibility = (progress: number | null) => {
    this.cursor.visible = progress === null;
    this.trapImage.visible = progress === 100;
    this.foundation.visible = progress !== null && progress < 100;
    this.syncVisualsFromTrapComponent();
  };

  override destroy(fromScene?: boolean) {
    this.off(TrapComponent.StateChangedEvent, this.syncVisualsFromTrapComponent, this);
    this.off(ActorDataChangedEvent, this.syncVisualsFromTrapComponent, this);
    super.destroy(fromScene);
  }
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
