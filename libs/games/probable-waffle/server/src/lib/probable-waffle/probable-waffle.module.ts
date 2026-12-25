import { Module } from "@nestjs/common";
import { GameInstanceController } from "./game-instance/game-instance.controller";
import { LobbyAdmissionController } from "./game-instance/lobby-admission.controller";
import { LobbyAdmissionService } from "./game-instance/lobby-admission.service";
import { LobbyReservations } from "./game-instance/lobby-reservations";
import { GameInstanceService } from "./game-instance/game-instance.service";
import { GameStateServerService } from "./game-instance/game-state-server.service";
import { GameCommandValidatorService } from "./game-instance/multiplayer/game-command-validator.service";
import { TextSanitizationService } from "@fuzzy-waddle/platform-chat/server/content-filters/text-sanitization.service";
import { RoomController } from "./game-room/room.controller";
import { GameInstanceHolderService } from "./game-instance/game-instance-holder.service";
import { RoomGateway } from "./game-room/room.gateway";
import { GameInstanceGateway } from "./game-instance/game-instance.gateway";
import { MatchmakingService } from "./matchmaking/matchmaking.service";
import { ProbableWaffleChatService } from "./chat/probable-waffle-chat.service";
import { MatchmakingController } from "./matchmaking/matchmaking.controller";
import { RoomServerService } from "./game-room/room-server.service";
import { ChatModule } from "@fuzzy-waddle/platform-chat/server/chat/chat.module";
import { GameSessionModule } from "./game-session/game-session.module";
import { AuthModule } from "@fuzzy-waddle/platform-identity/server/auth/auth.module";
import { SocialModule } from "@fuzzy-waddle/platform-identity/server/social/social.module";
import { PlayerDisconnectTrackerService } from "./game-instance/multiplayer/player-disconnect-tracker.service";
import { PauseStateValidatorService } from "./game-instance/multiplayer/pause-state-validator.service";
import { PlayerStateValidatorService } from "./game-instance/multiplayer/player-state-validator.service";
import { GameSaveController } from "./game-save/game-save.controller";
import { GameSaveServerService } from "./game-save/game-save.service";
import { CampaignController } from "./campaign/campaign.controller";
import { CampaignServerService } from "./campaign/campaign.service";
import { ProbableWaffleGameChatAccessService } from "./chat/probable-waffle-game-chat-access.service";
import { SupabaseProviderService } from "@fuzzy-waddle/platform-database-schema/server/supabase-provider/supabase-provider.service";
import { PlayerPreferencesController } from "./player-preferences/player-preferences.controller";
import { PlayerPreferencesService } from "./player-preferences/player-preferences.service";
import { MinimapSignalValidatorService } from "./game-instance/multiplayer/minimap-signal-validator.service";

@Module({
  imports: [AuthModule, ChatModule, GameSessionModule, SocialModule],
  providers: [
    GameInstanceGateway,
    RoomGateway,
    GameInstanceHolderService,
    LobbyReservations,
    LobbyAdmissionService,
    GameInstanceService,
    GameStateServerService,
    GameCommandValidatorService,
    PauseStateValidatorService,
    MinimapSignalValidatorService,
    PlayerStateValidatorService,
    MatchmakingService,
    TextSanitizationService,
    ProbableWaffleChatService,
    RoomServerService,
    PlayerDisconnectTrackerService,
    GameSaveServerService,
    CampaignServerService,
    ProbableWaffleGameChatAccessService,
    PlayerPreferencesService,
    SupabaseProviderService
  ],
  exports: [GameInstanceService],
  controllers: [
    GameInstanceController,
    LobbyAdmissionController,
    RoomController,
    MatchmakingController,
    GameSaveController,
    CampaignController,
    PlayerPreferencesController
  ]
})
export class ProbableWaffleModule {}
