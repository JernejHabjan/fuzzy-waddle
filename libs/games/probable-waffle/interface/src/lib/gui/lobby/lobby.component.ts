import { ChangeDetectorRef, Component, inject, type OnInit, ChangeDetectionStrategy } from "@angular/core";
import { takeUntilDestroyed } from "@angular/core/rxjs-interop";
import { MapDefinitionComponent } from "./map-definition/map-definition.component";
import { PlayerDefinitionComponent } from "./player-definition/player-definition.component";
import { SpectatorsGridComponent } from "./spectators-grid/spectators-grid.component";
import { GameModeDefinitionComponent } from "./game-mode-definition/game-mode-definition.component";
import { LobbyChatComponent } from "./lobby-chat/lobby-chat.component";
import { MapBrowserComponent } from "./map-browser/map-browser.component";
import { FormsModule } from "@angular/forms";
import { Router } from "@angular/router";
import {
  type CampaignDifficulty,
  type CampaignGameContext,
  ProbableWaffleGameInstanceType,
  ProbableWaffleMapEnum,
  ProbableWaffleTerrainVisibility,
  resolveEliminationRule,
  resolveGatherRateMultiplier,
  resolveMatchDayNightMode,
  resolveProbableWaffleTerrainVisibility,
  resolveStartingResourcesPreset,
  resolveTimeLimitMinutes,
  resolveUnitCap
} from "@fuzzy-waddle/probable-waffle-protocol";
import { AOTA_CAMPAIGN_CATALOG } from "../campaign/campaign-catalog";
import { TriggerComponent } from "./trigger/trigger.component";

import { GameInstanceClientService } from "../../communicators/game-instance-client.service";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { ToastService } from "@fuzzy-waddle/platform-game-host/angular/services/toast.service";
import type { PublicSocialProfile } from "@fuzzy-waddle/platform-identity";
import { PartyClientService } from "../../social/party-client.service";

@Component({
  selector: "probable-waffle-lobby",
  templateUrl: "./lobby.component.html",
  styleUrls: ["./lobby.component.scss"],
  standalone: true,
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    MapDefinitionComponent,
    PlayerDefinitionComponent,
    SpectatorsGridComponent,
    GameModeDefinitionComponent,
    LobbyChatComponent,
    MapBrowserComponent,
    FormsModule,
    TriggerComponent
  ]
})
export class LobbyComponent implements OnInit {
  protected mapSearchQuery = "";
  protected selectedMapId: ProbableWaffleMapEnum | null = null;
  protected showGameSetup = false;
  protected showInviteMenu = false;
  protected inviteBusy = false;
  protected inviteStatus = "";
  protected friendsList: readonly PublicSocialProfile[] = [];

  private router = inject(Router);
  protected readonly gameInstanceClientService = inject(GameInstanceClientService);
  protected readonly partyClient = inject(PartyClientService);
  private readonly authService = inject(AuthService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly toastService = inject(ToastService);

  constructor() {
    // The lobby's forms read nested fields that the communicator mutates in place.
    this.gameInstanceClientService.lobbyStateChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      this.cdr.markForCheck();
    });
  }

  ngOnInit() {
    // Check if there's already a map selected in the game instance
    setTimeout(() => {
      const mapId = this.gameInstanceClientService.gameInstance?.gameMode?.data.map;
      if (mapId) {
        this.selectedMapId = mapId;
        this.cdr.detectChanges();
      }
    });
  }

  toggleGameSetup() {
    this.showGameSetup = !this.showGameSetup;
  }

  filterMaps() {
    // Pass the current search query to the map browser component
    // The actual filtering logic is handled in the map browser component
    // This method is called when the search input changes
    if (this.mapSearchQuery !== null && this.mapSearchQuery !== undefined) {
      // We could add debounce logic here if needed
    }
  }

  protected readonly campaignDifficulties: readonly CampaignDifficulty[] = ["story", "normal", "hard"];

  protected get campaignContext(): CampaignGameContext | undefined {
    return this.gameInstanceClientService.gameInstance?.gameInstanceMetadata?.data.campaignContext;
  }

  protected get isCampaignCoop(): boolean {
    return Boolean(this.campaignContext && this.isSelfHosted);
  }

  protected get campaignMissionTitle(): string {
    const missionId = this.campaignContext?.missionId;
    if (!missionId) return "Campaign Mission";
    const mission = AOTA_CAMPAIGN_CATALOG.chapters
      .flatMap((chapter) => chapter.missions)
      .find((entry) => entry.id === missionId);
    return mission?.title ?? missionId;
  }

  protected get isHost(): boolean {
    return this.gameInstanceClientService.gameInstance?.isHost(this.authService.userId) ?? false;
  }

  protected get currentParty() {
    return this.partyClient.state()?.party ?? null;
  }

  protected get isPartyLeader(): boolean {
    const party = this.currentParty;
    return !!party && party.leaderId === this.authService.userId;
  }

  protected get invitableFriends(): readonly PublicSocialProfile[] {
    const inLobby = new Set(
      this.gameInstanceClientService.gameInstance?.players
        .map((player) => player.playerController.data.userId)
        .filter((id): id is string => !!id) ?? []
    );
    return this.friendsList.filter((friend) => !inLobby.has(friend.id));
  }

  protected async toggleInviteMenu(): Promise<void> {
    this.showInviteMenu = !this.showInviteMenu;
    this.inviteStatus = "";
    this.cdr.markForCheck();
    if (!this.showInviteMenu) return;
    await this.partyClient.refresh();
    try {
      this.friendsList = await this.partyClient.listFriends();
    } catch {
      this.inviteStatus = "Could not load friends.";
    } finally {
      this.cdr.markForCheck();
    }
  }

  protected async inviteToLobby(friendId?: string): Promise<void> {
    const gameId = this.gameInstanceClientService.currentGameInstanceId;
    if (!gameId || this.inviteBusy) return;
    this.inviteBusy = true;
    this.inviteStatus = "";
    try {
      await this.partyClient.inviteLobby(gameId, friendId);
      this.inviteStatus = friendId ? "Lobby invitation sent." : "Party invited to lobby.";
    } catch (error) {
      this.inviteStatus = error instanceof Error ? error.message : "Could not send invitation.";
    } finally {
      this.inviteBusy = false;
      this.cdr.markForCheck();
    }
  }

  protected async setCampaignDifficulty(difficulty: CampaignDifficulty): Promise<void> {
    const context = this.campaignContext;
    if (!context || !this.isHost) return;
    await this.gameInstanceClientService.gameInstanceMetadataChanged("campaignContext", {
      campaignContext: { ...context, difficulty }
    });
  }

  protected get isSelfHosted(): boolean {
    return (
      this.gameInstanceClientService.gameInstance?.gameInstanceMetadata?.data.type ===
      ProbableWaffleGameInstanceType.SelfHosted
    );
  }

  protected get isSkirmish(): boolean {
    return (
      this.gameInstanceClientService.gameInstance?.gameInstanceMetadata.data.type ===
      ProbableWaffleGameInstanceType.Skirmish
    );
  }

  protected get isWatching(): boolean {
    return this.gameInstanceClientService.currentPlayerNumber === undefined;
  }

  protected async setWatching(watch: boolean): Promise<void> {
    try {
      await this.gameInstanceClientService.setSkirmishObserver(watch);
    } catch (error) {
      this.toastService.showWarning(
        "Cannot change match role",
        error instanceof Error ? error.message : "Setup failed."
      );
    } finally {
      this.cdr.markForCheck();
    }
  }

  async leaveLobby() {
    await this.gameInstanceClientService.leaveLobby();
  }

  deselectMap() {
    this.selectedMapId = null;
  }

  protected get matchRuleSummary(): string[] {
    const mode = this.gameInstanceClientService.gameInstance?.gameMode?.data;
    if (!mode) return [];
    const timeLimit = resolveTimeLimitMinutes(mode.tieConditions?.maximumTimeLimitInMinutes);
    const unitCap = resolveUnitCap(mode.mapTuning?.unitCap);
    const startingRes = resolveStartingResourcesPreset(mode.startingResources);
    const gatherRate = resolveGatherRateMultiplier(mode.gatherRateMultiplier);
    const visibility = resolveProbableWaffleTerrainVisibility(mode.terrainVisibility);
    const elimination = resolveEliminationRule(mode.loseConditions);
    const dayNight = resolveMatchDayNightMode(mode.dayNightMode);

    const visibilityLabel =
      visibility === ProbableWaffleTerrainVisibility.HideTerrain
        ? "Fog"
        : visibility === ProbableWaffleTerrainVisibility.AlwaysVisible
          ? "All visible"
          : "Explored";
    const startingResLabel =
      startingRes === "low"
        ? "Low res"
        : startingRes === "high"
          ? "High res"
          : startingRes === "deathmatch"
            ? "Deathmatch"
            : "Standard res";
    const dayNightLabel =
      dayNight === "always-day" ? "Always day" : dayNight === "always-night" ? "Always night" : "Default cycle";

    return [
      timeLimit === undefined ? "Time: Unlimited" : `Time: ${timeLimit}m`,
      unitCap === undefined ? "Cap: Unlimited" : `Cap: ${unitCap}`,
      startingResLabel,
      `Gather: ${gatherRate}x`,
      `Vision: ${visibilityLabel}`,
      elimination === "all-actors" ? "Annihilation" : "Buildings",
      dayNightLabel
    ];
  }
}
