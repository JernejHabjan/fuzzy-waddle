import Phaser from "phaser";

/* START OF COMPILED CODE */

/* START-USER-IMPORTS */
import { ProbableWaffleScene } from "../../../core/probable-waffle.scene";
import { setActorData } from "../../../data/actor-data";
import { onSceneInitialized } from "../../../data/game-object-helper";
import { ColliderComponent } from "../../../entity/components/movement/collider-component";
import { getPwActorDefinition } from "../../../prefabs/definitions/actor-definitions";
/* END-USER-IMPORTS */

export default class EditorDecoration {
  constructor(gameObject: Phaser.GameObjects.GameObject) {
    /* START-USER-CTR-CODE */
    const prefabName = gameObject.name;
    // Map startup and save restoration identify actors by their prefab name.
    gameObject.setName("").removeInteractive();
    if (gameObject.scene instanceof ProbableWaffleScene) {
      const initialization = onSceneInitialized(
        gameObject.scene,
        () => {
          if (!this.keepCollider) return;
          const collider = getPwActorDefinition(prefabName, null)?.components?.collider;
          if (collider?.enabled) {
            setActorData(gameObject, [new ColliderComponent(gameObject, collider)], []);
          }
        },
        this
      );
      gameObject.once(Phaser.GameObjects.Events.DESTROY, () => initialization.unsubscribe());
    }
    /* END-USER-CTR-CODE */
  }

  public keepCollider: boolean = false;
}

/* END OF COMPILED CODE */
