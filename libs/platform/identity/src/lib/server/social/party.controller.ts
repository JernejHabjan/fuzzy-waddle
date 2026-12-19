import { Body, Controller, Get, Post, UseGuards } from "@nestjs/common";
import type { AuthUser } from "@supabase/supabase-js";
import type { PartySnapshot } from "../../social/party";
import { CurrentUser } from "../auth/current-user";
import { OnlineAccessGuard } from "../auth/guards/online-access.guard";
import { PartyCommandDto } from "./party-command.dto";
import { PartyService } from "./party.service";

@Controller("social/party")
@UseGuards(OnlineAccessGuard)
export class PartyController {
  constructor(private readonly service: PartyService) {}

  @Get()
  snapshot(@CurrentUser() user: AuthUser): Promise<PartySnapshot> {
    return this.service.snapshot(user);
  }

  @Post()
  command(@CurrentUser() user: AuthUser, @Body() command: PartyCommandDto): Promise<PartySnapshot> {
    return this.service.command(user, command);
  }
}
