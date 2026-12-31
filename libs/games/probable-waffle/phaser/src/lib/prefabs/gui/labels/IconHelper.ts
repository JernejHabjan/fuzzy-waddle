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

const campaignPortraitTextures = new Set([
  "campaign-maurai",
  "campaign-garunn",
  "campaign-sivra",
  "campaign-skardin",
  "tivara-magician-male"
]);

/** Use the packed visible pixels for portraits while retaining the padded frame for world animation. */
function campaignPortraitFrame(scene: Phaser.Scene, textureKey: string, baseKey: string, frameName: string): string {
  if (!campaignPortraitTextures.has(baseKey) || !scene.textures.exists(textureKey)) return frameName;

  const texture = scene.textures.get(textureKey);
  if (!texture.has(frameName)) return frameName;
  const frame = texture.get(frameName);
  if (!frame.trimmed) return frameName;

  const portraitFrameName = `__portrait__${frameName}`;
  if (!texture.has(portraitFrameName)) {
    texture.add(portraitFrameName, frame.sourceIndex, frame.cutX, frame.cutY, frame.cutWidth, frame.cutHeight);
  }
  return texture.has(portraitFrameName) ? portraitFrameName : frameName;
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
    const iconFrame = campaignPortraitFrame(image.scene, textureKey, key, frame);
    image.setTexture(textureKey, iconFrame);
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
