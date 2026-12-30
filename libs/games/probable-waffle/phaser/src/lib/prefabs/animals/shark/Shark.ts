import Phaser from "phaser";
import { getGameObjectCurrentTile, onObjectReady } from "../../../data/game-object-helper";
import { SharkBehavior } from "./shark-behavior";
import { SharkWake } from "./shark-wake";
import { FogOfWarComponent } from "../../../world/tilemap/fog-of-war.component";
import { getSceneComponent, getSceneService } from "../../../world/services/scene-component-helpers";
import { NavigationService } from "../../../world/services/navigation.service";
import { TerrainType } from "../../../world/services/navigation-terrain-type";
import { ObjectNames } from "@fuzzy-waddle/probable-waffle-protocol";

/** Water animal whose behavior is attached after actor systems are ready. */
export default class Shark extends Phaser.GameObjects.Sprite {
  constructor(scene: Phaser.Scene, x?: number, y?: number, texture?: string, frame?: number | string) {
    super(scene, x ?? 8, y ?? 14, texture ?? "hunt_animals", frame ?? "Shark/fin/s.png");

    this.setOrigin(0.5, 0.875);
    onObjectReady(this, this.init, this);
  }

  private init(): void {
    new SharkBehavior(this);
    const fog = getSceneComponent(this.scene, FogOfWarComponent);
    const navigation = getSceneService(this.scene, NavigationService);
    if (!fog || !navigation) return;
    new SharkWake(
      this,
      () => {
        const tile = getGameObjectCurrentTile(this);
        return tile && navigation.getTerrainTypeAtTile(tile) === TerrainType.Water ? tile : undefined;
      },
      ({ x, y }) => fog.isTileCurrentlyRevealed(x, y)
    );
  }

  /** Shared identity used by actor definitions, {@link ActorIndexSystem}, and presentation consumers. */
  override name = ObjectNames.Shark;
}
