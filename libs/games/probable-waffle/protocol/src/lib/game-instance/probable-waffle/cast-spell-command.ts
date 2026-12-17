import type { Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";

import type { ActorId } from "@fuzzy-waddle/platform-game-sessions";

import { ProbableWaffleGameCommandTypes } from "./probable-waffle-game-command-types";
import type { GameCommandBase } from "./game-command-base";
/**
 * The spell definition selects the targeting mode. Unit casts address an actor at the given tile.
 * Point, circle, line and teleport use only the tile. Self casts resolve at the caster's live position.
 */
export interface CastSpellCommand extends GameCommandBase {
  readonly type: typeof ProbableWaffleGameCommandTypes.CastSpell;
  readonly spellType: string;
  readonly targetObjectId?: ActorId;
  readonly tileVec3: Vector3Simple;
}
