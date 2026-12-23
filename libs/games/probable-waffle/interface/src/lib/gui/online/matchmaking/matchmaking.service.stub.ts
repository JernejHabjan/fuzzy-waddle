import { FactionType, MatchmakingTeamConfiguration } from "@fuzzy-waddle/probable-waffle-protocol";
import { type IMatchmakingService } from "./matchmaking.service.interface";
import type { MatchmakingLevel } from "./matchmaking-level";
import { of } from "rxjs";

export const matchmakingServiceStub = {
  searching: false,
  matchmakingOptions: {
    factionType: FactionType.Skaduwee,
    nrOfPlayers: 0,
    teamConfiguration: MatchmakingTeamConfiguration.FreeForAll,
    levels: []
  },
  gameFound: false,
  watchActivity: () => of({ online: 0, searching: 0, inGame: 0 }),
  cancelSearching(): Promise<void> {
    return Promise.resolve();
  },
  toggleMap(level: MatchmakingLevel) {
    //
  },
  nrOfPlayersChanged(nr: number) {},
  startSearching(): Promise<void> {
    return Promise.resolve();
  },
  navigatingText: "",
  init(): Promise<void> {
    return Promise.resolve();
  },
  destroy(): Promise<void> {
    return Promise.resolve();
  },
  factionChanged() {
    //
  }
} satisfies IMatchmakingService;
