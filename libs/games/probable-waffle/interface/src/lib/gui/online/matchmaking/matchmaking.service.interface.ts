import type { MatchmakingLevel } from "./matchmaking-level";
import type { MatchmakingOptions } from "./matchmaking-options";
import type { MatchmakingActivity } from "@fuzzy-waddle/probable-waffle-protocol";
import type { Observable } from "rxjs";

export interface IMatchmakingService {
  searching: boolean;
  matchmakingOptions: MatchmakingOptions;
  gameFound: boolean;
  navigatingText: string | undefined;

  watchActivity(): Observable<MatchmakingActivity | null>;
  init(): Promise<void>;
  destroy(): Promise<void>;

  startSearching(): Promise<void>;
  cancelSearching(): Promise<void>;

  factionChanged(): void;
  nrOfPlayersChanged(nr: number): void;
  toggleMap(level: MatchmakingLevel): void;
}
