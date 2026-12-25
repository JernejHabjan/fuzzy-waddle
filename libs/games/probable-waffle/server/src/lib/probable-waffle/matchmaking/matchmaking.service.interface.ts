import {
  type MatchmakingActivity,
  type RequestGameSearchForMatchMakingDto
} from "@fuzzy-waddle/probable-waffle-protocol";
import { type User } from "@supabase/supabase-js";

export interface MatchmakingServiceInterface {
  getActivity(): MatchmakingActivity;
  requestGameSearchForMatchMaking(body: RequestGameSearchForMatchMakingDto, user: User): Promise<void>;
  stopRequestGameSearchForMatchmaking(user: User): Promise<void>;
}
