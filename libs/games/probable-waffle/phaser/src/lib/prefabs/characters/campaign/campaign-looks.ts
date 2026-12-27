import Maurai from "./maurai/Maurai";
import { isMauraiLook } from "./maurai/maurai-looks";
import Garunn from "./garunn/Garunn";
import { isGarunnLook } from "./garunn/garunn-looks";
import Sivra from "./sivra/Sivra";
import { isSivraLook } from "./sivra/sivra-looks";
import Skardin from "./skardin/Skardin";
import { isSkardinLook } from "./skardin/skardin-looks";

export function getCampaignLook(actor: unknown): string | undefined {
  if (actor instanceof Maurai || actor instanceof Garunn || actor instanceof Sivra || actor instanceof Skardin) {
    return actor.look;
  }
  return undefined;
}

export function applyCampaignLook(actor: unknown, look: string): boolean {
  if (actor instanceof Maurai && isMauraiLook(look)) {
    actor.setLook(look);
    return true;
  }
  if (actor instanceof Garunn && isGarunnLook(look)) {
    actor.setLook(look);
    return true;
  }
  if (actor instanceof Sivra && isSivraLook(look)) {
    actor.setLook(look);
    return true;
  }
  if (actor instanceof Skardin && isSkardinLook(look)) {
    actor.setLook(look);
    return true;
  }
  return false;
}
