import { Body, Controller, Delete, Get, Param, ParseUUIDPipe, Post, UseGuards } from "@nestjs/common";
import { IsOptional, IsUUID } from "class-validator";
import type { AuthUser } from "@supabase/supabase-js";
import { CurrentUser } from "@fuzzy-waddle/platform-identity/server/auth/current-user";
import { OnlineAccessGuard } from "@fuzzy-waddle/platform-identity/server/auth/guards/online-access.guard";
import { LobbyAdmissionService } from "./lobby-admission.service";

class LobbyInviteDto {
  @IsUUID()
  readonly gameInstanceId!: string;

  @IsOptional()
  @IsUUID()
  readonly friendId?: string;
}

@Controller("probable-waffle/lobby-invitations")
@UseGuards(OnlineAccessGuard)
export class LobbyAdmissionController {
  constructor(private readonly admission: LobbyAdmissionService) {}

  @Get()
  list(@CurrentUser() user: AuthUser) {
    return this.admission.list(user);
  }

  @Post()
  invite(@CurrentUser() user: AuthUser, @Body() dto: LobbyInviteDto) {
    return this.admission.invite(user, dto.gameInstanceId, dto.friendId);
  }

  @Post(":id/accept")
  async accept(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string) {
    return { gameInstanceId: await this.admission.accept(user, id) };
  }

  @Delete(":id")
  decline(@CurrentUser() user: AuthUser, @Param("id", ParseUUIDPipe) id: string): void {
    this.admission.decline(user, id);
  }
}
