import type { Vector3Simple } from "@fuzzy-waddle/platform-game-sessions";

import type { ObjectNames } from "./object-names";

import { ProbableWaffleGameCommandTypes } from "./probable-waffle-game-command-types";
import type { GameCommandBase } from "./game-command-base";
import type { GateOrientation } from "./gate-orientation";
/** Creates one construction site and assigns the addressed builders atomically. */
export interface ConstructCommand extends GameCommandBase {
  /** Orientation selected for a rotatable gate, before its footprint is validated. */
  readonly gateOrientation?: GateOrientation;
  readonly type: typeof ProbableWaffleGameCommandTypes.Construct;
  readonly actorName: ObjectNames;
  readonly tileVec3: Vector3Simple;
  readonly siteKey: string;
}
