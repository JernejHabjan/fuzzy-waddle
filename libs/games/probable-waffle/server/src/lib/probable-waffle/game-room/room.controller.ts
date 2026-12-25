import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import { OnlineAccessGuard } from "@fuzzy-waddle/platform-identity/server/auth/guards/online-access.guard";
import { CurrentUser } from "@fuzzy-waddle/platform-identity/server/auth/current-user";
import { type AuthUser } from "@supabase/supabase-js";
import { type ProbableWaffleGetRoomsDto, type ProbableWaffleRoom } from "@fuzzy-waddle/probable-waffle-protocol";
import { RoomServerService } from "./room-server.service";

@Controller("probable-waffle")
export class RoomController {
  constructor(private readonly roomServerService: RoomServerService) {}

  // @Post("join-room")
  // @UseGuards(SupabaseAuthGuard)
  // async joinRoom(
  //   @CurrentUser() user: AuthUser,
  //   @Body() body: ProbableWaffleJoinDto
  // ): Promise<ProbableWaffleGameInstanceData> {
  //   return await this.roomServerService.joinRoom(body, user);
  // }

  @Post("get-rooms")
  @UseGuards(OnlineAccessGuard)
  async getRooms(
    @CurrentUser() user: AuthUser,
    @Body() body: ProbableWaffleGetRoomsDto
  ): Promise<ProbableWaffleRoom[]> {
    return await this.roomServerService.getVisibleRooms(user, body);
  }

  @Get("spectator-rooms")
  @UseGuards(OnlineAccessGuard)
  async getSpectatableRooms(@CurrentUser() user: AuthUser): Promise<ProbableWaffleRoom[]> {
    return await this.roomServerService.getSpectatableRooms(user);
  }
}
