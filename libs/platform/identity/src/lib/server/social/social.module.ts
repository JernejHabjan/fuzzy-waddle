import { Module } from "@nestjs/common";
import { AuthModule } from "../auth/auth.module";
import { SocialController } from "./social.controller";
import { SocialRepository } from "./social.repository";
import { SocialService } from "./social.service";
import { PresenceService } from "./presence.service";
import { PresenceGateway } from "./presence.gateway";
import { PartyController } from "./party.controller";
import { PartyGateway } from "./party.gateway";
import { PartyService } from "./party.service";

@Module({
  imports: [AuthModule],
  controllers: [SocialController, PartyController],
  providers: [SocialRepository, SocialService, PresenceService, PresenceGateway, PartyService, PartyGateway],
  exports: [SocialService, PresenceService, PartyService]
})
export class SocialModule {}
