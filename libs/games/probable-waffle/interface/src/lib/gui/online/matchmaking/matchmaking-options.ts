import { FactionType, MatchmakingTeamConfiguration } from "@fuzzy-waddle/probable-waffle-protocol";
import type { MatchmakingLevel } from "./matchmaking-level";

export type MatchmakingOptions = {
  factionType: FactionType | null;
  nrOfPlayers: number;
  partyRevision?: number;
  solo?: boolean;
  teamConfiguration: MatchmakingTeamConfiguration;
  levels: MatchmakingLevel[];
};
