import type { PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import type { PlayerStateResources } from "../../game-instance/probable-waffle/player-state-resources";

/** Read-only projection sent locally to the observer and replay HUD. */
export interface ObserverPlayerOverview {
  readonly playerNumber: PlayerNumber;
  readonly name: string;
  readonly color: number;
  readonly resources: Readonly<PlayerStateResources>;
  readonly supply: { readonly used: number; readonly capacity: number };
  readonly production: readonly {
    readonly id: string;
    readonly name: string;
    readonly kind: "unit" | "research" | "spell research";
    readonly icon?: { readonly key: string; readonly frame: string };
    readonly progress: readonly number[];
    /** Units waiting behind active lane heads. One-off research has no quantity. */
    readonly queued?: number;
  }[];
  readonly army: readonly {
    readonly id: string;
    readonly name: string;
    readonly icon?: { readonly key: string; readonly frame: string };
    readonly count: number;
  }[];
}
