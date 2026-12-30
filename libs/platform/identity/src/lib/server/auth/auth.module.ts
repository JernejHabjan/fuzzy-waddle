import { Module } from "@nestjs/common";
import { PassportModule } from "@nestjs/passport";
import { SupabaseStrategy } from "./strategies/supabase.strategy";
import { jwtConstants } from "./constants";
import { ScheduleModule } from "@nestjs/schedule";
import { JwtModule } from "@nestjs/jwt";
import { UserAuthCacheService } from "../cache/user-auth-cache.service.ts/user-auth-cache.service";
import { SupabaseProviderService } from "@fuzzy-waddle/platform-database-schema/server/supabase-provider/supabase-provider.service";
import { SupabaseAuthGuard } from "./guards/supabase-auth.guard";
import { OnlineAccessGuard } from "./guards/online-access.guard";
import { ModeratorAccessGuard } from "./guards/moderator-access.guard";
import { SocketConnectionAuthService } from "./socket-connection-auth.service";
import { ModerationNoticeGateway } from "./moderation-notice.gateway";
import { UserProfilesModule } from "../user-profiles/user-profiles.module";

@Module({
  imports: [
    UserProfilesModule,
    PassportModule,
    JwtModule.register({
      secret: jwtConstants.secret,
      signOptions: { expiresIn: "60s" }
    }),
    ScheduleModule.forRoot()
  ],
  providers: [
    SupabaseStrategy,
    UserAuthCacheService,
    SupabaseProviderService,
    SupabaseAuthGuard,
    OnlineAccessGuard,
    ModeratorAccessGuard,
    SocketConnectionAuthService,
    ModerationNoticeGateway
  ],
  exports: [
    UserProfilesModule,
    SupabaseStrategy,
    SupabaseAuthGuard,
    OnlineAccessGuard,
    ModeratorAccessGuard,
    SocketConnectionAuthService,
    SupabaseProviderService
  ]
})
export class AuthModule {}
