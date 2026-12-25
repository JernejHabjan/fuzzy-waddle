import { Body, Controller, Delete, Get, Header, Post, UseGuards } from "@nestjs/common";
import { OnlineAccessGuard } from "@fuzzy-waddle/platform-identity/server/auth/guards/online-access.guard";
import { CurrentUser } from "@fuzzy-waddle/platform-identity/server/auth/current-user";
import { type AuthUser } from "@supabase/supabase-js";
import {
  type MatchmakingActivity,
  type RequestGameSearchForMatchMakingDto
} from "@fuzzy-waddle/probable-waffle-protocol";
import { MatchmakingService } from "./matchmaking.service";

@Controller("probable-waffle/matchmaking")
export class MatchmakingController {
  constructor(private readonly matchmakingService: MatchmakingService) {}

  @Get("activity")
  @Header("Cache-Control", "no-store")
  @UseGuards(OnlineAccessGuard)
  getActivity(): MatchmakingActivity {
    return this.matchmakingService.getActivity();
  }

  @Post("request-game-search-for-matchmaking")
  @UseGuards(OnlineAccessGuard)
  async requestGameSearchForMatchmaking(
    @CurrentUser() user: AuthUser,
    @Body() body: RequestGameSearchForMatchMakingDto
  ): Promise<void> {
    await this.matchmakingService.requestGameSearchForMatchMaking(body, user);
  }

  @Get("status")
  @UseGuards(OnlineAccessGuard)
  status(@CurrentUser() user: AuthUser) {
    return this.matchmakingService.status(user);
  }

  @Delete("stop-request-game-search-for-matchmaking")
  @UseGuards(OnlineAccessGuard)
  async stopRequestGameSearchForMatchmaking(@CurrentUser() user: AuthUser): Promise<void> {
    await this.matchmakingService.stopRequestGameSearchForMatchmaking(user);
  }

  @Post("confirm")
  @UseGuards(OnlineAccessGuard)
  async confirmPartyQueue(@CurrentUser() user: AuthUser): Promise<void> {
    await this.matchmakingService.confirmPartyQueue(user);
  }

  @Post("decline")
  @UseGuards(OnlineAccessGuard)
  async declinePartyQueue(@CurrentUser() user: AuthUser): Promise<void> {
    await this.matchmakingService.declinePartyQueue(user);
  }
}
