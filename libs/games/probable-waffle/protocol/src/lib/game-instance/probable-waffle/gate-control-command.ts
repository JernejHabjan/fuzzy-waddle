import type { GateControlAction } from "./gate-state";
import type { GameCommandBase } from "./game-command-base";
import { ProbableWaffleGameCommandTypes } from "./probable-waffle-game-command-types";

/** Changes the operating mode or requested position of owned gates. */
export interface GateControlCommand extends GameCommandBase {
  readonly type: typeof ProbableWaffleGameCommandTypes.GateControl;
  readonly action: GateControlAction;
}
