import {
  ProbableWaffleGameInstance,
  ProbableWaffleUserInfo,
  type ReplayViewerSettings
} from "@fuzzy-waddle/probable-waffle-protocol";
import { type BaseGameData } from "@fuzzy-waddle/platform-game-host/phaser/game/base-game-data";
import type { AvatarProviderPort } from "./ports/avatar-provider";
import type { ProbableWaffleCommunicatorServiceInterface } from "./ports/probable-waffle-communicator";

export type ProbableWaffleGameData = BaseGameData<
  ProbableWaffleCommunicatorServiceInterface,
  ProbableWaffleGameInstance,
  ProbableWaffleUserInfo
> & {
  readonly replayViewer?: ReplayViewerSettings;
  /** Viewer-only player used to resolve presentation visibility. */
  replayPerspectivePlayerNumber?: number;
  /** Local presentation capability after the human has been eliminated; never persisted. */
  observerAfterDefeat?: boolean;
  /** Prevents commands while an eliminated player chooses whether to keep watching. */
  inputRevoked?: boolean;
  /** Optional host-provided avatar generator used by loading screens to render player portraits. */
  avatarProvider?: AvatarProviderPort;
};
