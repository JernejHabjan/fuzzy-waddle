import { type RequestGameSearchForMatchMakingDto } from "@fuzzy-waddle/probable-waffle-protocol";
import { type User } from "@supabase/supabase-js";
import { type MatchmakingServiceInterface } from "./matchmaking.service.interface";

export const matchmakingServiceStub = {
  getActivity: () => ({ online: 0, searching: 0, inGame: 0 }),
  async requestGameSearchForMatchMaking(body: RequestGameSearchForMatchMakingDto, user: User): Promise<void> {
    return Promise.resolve();
  },
  async stopRequestGameSearchForMatchmaking(user: User): Promise<void> {
    return Promise.resolve();
  }
} satisfies MatchmakingServiceInterface;
