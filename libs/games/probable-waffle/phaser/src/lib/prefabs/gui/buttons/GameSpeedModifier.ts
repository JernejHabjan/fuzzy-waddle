import Phaser from "phaser";
// You can write more code here

/* START OF COMPILED CODE */

import OnPointerUpScript from "@fuzzy-waddle/platform-game-host/phaser/script-nodes-basic/OnPointerUpScript";
import EmitEventActionScript from "@fuzzy-waddle/platform-game-host/phaser/script-nodes-basic/EmitEventActionScript";
import OnPointerDownScript from "@fuzzy-waddle/platform-game-host/phaser/script-nodes-basic/OnPointerDownScript";
import PushActionScript from "@fuzzy-waddle/platform-game-host/phaser/script-nodes/PushActionScript";
/* START-USER-IMPORTS */
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import HudProbableWaffle from "../../../world/scenes/hud-scenes/HudProbableWaffle";
import { environment } from "@fuzzy-waddle/environments/environment";
import { getSceneService } from "../../../world/services/scene-component-helpers";
import { SimulationTickService } from "../../../world/services/simulation-tick.service";
import { hasMultiplayerCommandRelay } from "../../../data/scene-data";
/* END-USER-IMPORTS */

export default class GameSpeedModifier extends Phaser.GameObjects.Container {
  constructor(scene: Phaser.Scene, x?: number, y?: number) {
    super(scene, x ?? 0, y ?? 0);

    // speedButton
    const speedButton = scene.add.container(26, 15);
    speedButton.setInteractive(
      new Phaser.Geom.Rectangle(-23, -13, 46, 25.429332302435576),
      Phaser.Geom.Rectangle.Contains
    );
    this.add(speedButton);

    // game_action_bg
    const game_action_bg = scene.add.nineslice(
      0,
      0,
      "gui",
      "cryos_mini_gui/buttons/button_small.png",
      25,
      20,
      3,
      3,
      3,
      3
    );
    game_action_bg.scaleX = 2.0762647352357817;
    game_action_bg.scaleY = 1.5492262688240692;
    speedButton.add(game_action_bg);

    // speedLabel
    const speedLabel = scene.add.text(0, -1, "", {});
    speedLabel.setOrigin(0.5, 0.5);
    speedLabel.text = "1x";
    speedLabel.setStyle({ color: "#000000ff", fontFamily: "disposabledroid", fontSize: "17px", resolution: 10 });
    speedButton.add(speedLabel);

    // onPointerUpScript_menu_9
    const onPointerUpScript_menu_9 = new OnPointerUpScript(speedButton);

    // emitActorAction
    const emitActorAction = new EmitEventActionScript(onPointerUpScript_menu_9);

    // onPointerDownScript
    const onPointerDownScript = new OnPointerDownScript(speedButton);

    // action_click
    new PushActionScript(onPointerDownScript);

    // emitActorAction (prefab fields)
    emitActorAction.eventName = "action";

    this.speedButton = speedButton;
    this.speedLabel = speedLabel;

    /* START-USER-CTR-CODE */
    this.scene.events.on(Phaser.Scenes.Events.SHUTDOWN, this.destroy, this);
    this.init();
    /* END-USER-CTR-CODE */
  }

  private speedButton: Phaser.GameObjects.Container;
  private speedLabel: Phaser.GameObjects.Text;

  /* START-USER-CODE */
  private readonly speeds = environment.production ? [1, 1.5] : [1, 1.5, 100];
  private speedIndex = 0;
  private mainSceneWithActors?: ProbableWaffleScene;

  private init(): void {
    this.mainSceneWithActors = (this.scene as HudProbableWaffle).probableWaffleScene;
    this.speedButton.on("action", this.cycleGameSpeed, this);
  }

  private cycleGameSpeed(): void {
    if (
      !this.mainSceneWithActors ||
      this.mainSceneWithActors.isSpectator ||
      this.mainSceneWithActors.baseGameData.inputRevoked ||
      !this.isSinglePlayerSpeedControlEnabled()
    ) {
      return;
    }

    this.speedIndex = (this.speedIndex + 1) % this.speeds.length;
    const speed = this.speeds[this.speedIndex]!;
    this.mainSceneWithActors.time.timeScale = speed;
    this.mainSceneWithActors.anims.globalTimeScale = speed;
    this.mainSceneWithActors.tweens.timeScale = speed;

    const simulationTickService = getSceneService(this.mainSceneWithActors, SimulationTickService);
    simulationTickService?.setSimulationTimeScale(speed);
    this.speedLabel.setText(`${speed}x`);
  }

  private isSinglePlayerSpeedControlEnabled(): boolean {
    if (!this.mainSceneWithActors) {
      return false;
    }

    return !hasMultiplayerCommandRelay(this.mainSceneWithActors);
  }

  /* END-USER-CODE */
}

/* END OF COMPILED CODE */

// You can write more code here
