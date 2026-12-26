import Phaser from "phaser";
import { GameSetupHelpers } from "@fuzzy-waddle/probable-waffle-protocol";
import { getCurrentPlayerNumber } from "../../../data/scene-data";
import { getOrCreateTeamColorTextureKey } from "../../../world/services/team-color-texture.service";

function resolveDefaultHudTeamColor(scene: Phaser.Scene | undefined): number | undefined {
  if (!scene) return undefined;
  const gameScene = (scene as { probableWaffleScene?: Phaser.Scene }).probableWaffleScene ?? scene;
  const playerNumber = getCurrentPlayerNumber(gameScene);
  if (!playerNumber || playerNumber < 1) return undefined;
  return GameSetupHelpers.getHexColorForPlayer(playerNumber);
}

export class IconHelper {
  static setIcon(
    image: Phaser.GameObjects.Image,
    key: string,
    frame: string,
    origin: { x: number; y: number },
    size: { maxWidth: number; maxHeight: number },
    teamColorHex?: number
  ) {
    const resolvedColor = teamColorHex ?? resolveDefaultHudTeamColor(image.scene);
    const textureKey =
      resolvedColor !== undefined ? getOrCreateTeamColorTextureKey(image.scene, key, resolvedColor) : key;
    image.setTexture(textureKey, frame);
    image.setOrigin(origin.x, origin.y);

    const { maxWidth, maxHeight } = size;
    const aspectRatio = image.width / image.height;

    let newWidth = maxWidth;
    let newHeight = maxHeight;

    if (aspectRatio > 1) {
      // Image is wider than tall
      newHeight = maxWidth / aspectRatio;
    } else {
      // Image is taller than wide
      newWidth = maxHeight * aspectRatio;
    }

    image.setDisplaySize(newWidth, newHeight);
  }
}
