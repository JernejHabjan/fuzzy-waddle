import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";
import { ConstructionGameObjectInterfaceComponent } from "../../../entity/components/construction/construction-game-object-interface-component";
import { TrapComponent, type TrapTriggeredEventPayload } from "../../../entity/components/building/trap-component";
import { getActorComponent } from "../../../data/actor-component";
import { ActorDataChangedEvent, setActorData } from "../../../data/actor-data";
import { MAP_RENDER_DEPTH } from "../../../world/tilemap/tilemap.component";
import { playThinIcePiranhaJumpEffect } from "./ThinIcePiranhasTrap/piranha-jump-effect";
/* END-USER-IMPORTS */

export default class ThinIcePiranhasTrap extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 32, y ?? 16);

    this.setInteractive(new Phaser.Geom.Polygon("0 -16 32 0 0 16 -32 0"), Phaser.Geom.Polygon.Contains);

    // trapCursor
    const trapCursor = scene.add.image(0, 0, "factions", "buildings/skaduwee/thin_ice_piranhas_trap/ice_broken.png");
    trapCursor.visible = false;
    this.add(trapCursor);

    // trapFoundation
    const trapFoundation = scene.add.image(
      0,
      0,
      "factions",
      "buildings/skaduwee/thin_ice_piranhas_trap/ice_broken.png"
    );
    trapFoundation.alpha = 0.55;
    trapFoundation.visible = false;
    this.add(trapFoundation);

    // trapArmed
    const trapArmed = scene.add.image(0, 0, "factions", "buildings/skaduwee/thin_ice_piranhas_trap/ice_broken.png");
    trapArmed.alpha = 0.45;
    this.add(trapArmed);

    this.trapCursor = trapCursor;
    this.trapFoundation = trapFoundation;
    this.trapArmed = trapArmed;

    /* START-USER-CTR-CODE */
    this.setup();
    /* END-USER-CTR-CODE */
  }

  private trapCursor: Phaser.GameObjects.Image;
  private trapFoundation: Phaser.GameObjects.Image;
  private trapArmed: Phaser.GameObjects.Image;

  /* START-USER-CODE */
  override name = ObjectNames.ThinIcePiranhasTrap;
  private lastAssignedDepth = 0;

  private setup() {
    setActorData(
      this,
      [new ConstructionGameObjectInterfaceComponent(this, this.handlePrefabVisibility, this.trapCursor)],
      []
    );
    this.on(TrapComponent.TriggeredEvent, this.handleTrapTriggered, this);
    this.on(TrapComponent.StateChangedEvent, this.syncTrapAlpha, this);
    this.on(ActorDataChangedEvent, this.syncTrapAlpha, this);
  }

  override setDepth(value: number): this {
    this.lastAssignedDepth = value;
    // Keep cursor preview above the placement grid while placed traps lie flat on ice below units.
    return super.setDepth(this.trapCursor?.visible ? value : MAP_RENDER_DEPTH.terrain + 0.5);
  }

  private handlePrefabVisibility = (progress: number | null) => {
    this.trapCursor.visible = progress === null;
    this.trapFoundation.visible = progress !== null && progress < 100;
    this.trapArmed.visible = progress === 100;
    this.setDepth(this.lastAssignedDepth);
  };

  private syncTrapAlpha(): void {
    this.trapArmed.setAlpha(getActorComponent(this, TrapComponent)?.getState() === "triggered" ? 1 : 0.45);
  }

  private handleTrapTriggered = (payload: TrapTriggeredEventPayload) => {
    if (!this.scene || !this.visible) return;
    playThinIcePiranhaJumpEffect(this.scene, payload.worldX, payload.worldY);
  };

  override destroy(fromScene?: boolean) {
    this.off(TrapComponent.TriggeredEvent, this.handleTrapTriggered, this);
    this.off(TrapComponent.StateChangedEvent, this.syncTrapAlpha, this);
    this.off(ActorDataChangedEvent, this.syncTrapAlpha, this);
    super.destroy(fromScene);
  }
  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
