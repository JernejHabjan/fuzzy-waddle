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
  getMapMaxPlayers,
  ProbableWaffleGameInstanceType,
  ProbableWaffleLevels,
  ProbableWaffleMapEnum,
  ProbableWafflePlayerType,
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
import { type FactionPresentation, getFactionThemeKey } from "../shared/faction-selector/faction-presentation";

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
  protected inviteBusy = false;
  protected inviteStatus = "";
  protected inviteLoadError = false;
  protected friendsList: readonly PublicSocialProfile[] = [];
  private invitedFriendId: string | null = null;
  private inviteDataLoaded = false;

  private router = inject(Router);
  protected readonly gameInstanceClientService = inject(GameInstanceClientService);
  protected readonly partyClient = inject(PartyClientService);
  private readonly authService = inject(AuthService);
  private readonly cdr = inject(ChangeDetectorRef);
  private readonly toastService = inject(ToastService);

  constructor() {
    // The lobby's forms read nested fields that the communicator mutates in place.
    this.gameInstanceClientService.lobbyStateChanges.pipe(takeUntilDestroyed()).subscribe(() => {
      if (this.isSelfHosted && this.isHost && !this.inviteDataLoaded) {
        void this.loadInviteData();
      }
      this.clearStaleInviteStatus();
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
      if (this.isSelfHosted && this.isHost) {
        void this.loadInviteData();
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
    const inLobby = this.lobbyMemberIds;
    return this.friendsList.filter((friend) => !inLobby.has(friend.id));
  }

  protected get invitablePartyMembers() {
    const inLobby = this.lobbyMemberIds;
    return (
      this.currentParty?.members.filter((member) => member.id !== this.authService.userId && !inLobby.has(member.id)) ??
      []
    );
  }

  protected get canInviteParty(): boolean {
    return this.isPartyLeader && this.invitablePartyMembers.length > 0;
  }

  protected get showInvitePanel(): boolean {
    return this.inviteLoadError || this.canInviteParty || this.invitableFriends.length > 0;
  }

  private get lobbyMemberIds(): Set<string> {
    return new Set(
      this.gameInstanceClientService.gameInstance?.players
        .map((player) => player.playerController.data.userId)
        .filter((id): id is string => !!id) ?? []
    );
  }

  private clearStaleInviteStatus(): void {
    if (!this.inviteStatus) return;
    if (this.invitedFriendId && this.lobbyMemberIds.has(this.invitedFriendId)) {
      this.invitedFriendId = null;
      this.inviteStatus = "";
      return;
    }
    if (this.invitablePartyMembers.length === 0) {
      if (
        this.inviteStatus === "Everyone in your party is already in this lobby." ||
        this.inviteStatus === "Party invited to lobby. Waiting for members to accept."
      ) {
        this.inviteStatus = "";
      }
    }
  }

  protected async loadInviteData(): Promise<void> {
    this.inviteDataLoaded = true;
    this.inviteLoadError = false;
    await this.partyClient.refresh();
    try {
      this.friendsList = await this.partyClient.listFriends();
    } catch {
      this.inviteLoadError = true;
      this.inviteStatus = "Could not load friends.";
    } finally {
      this.clearStaleInviteStatus();
      this.cdr.markForCheck();
    }
  }

  protected async inviteToLobby(friendId?: string): Promise<void> {
    const game = this.gameInstanceClientService.gameInstance;
    const gameId = this.gameInstanceClientService.currentGameInstanceId;
    if (!game || !gameId || this.inviteBusy) return;
    this.inviteBusy = true;
    this.inviteStatus = "";
    this.invitedFriendId = null;
    this.cdr.markForCheck();
    try {
      const targetCount = friendId ? 1 : this.invitablePartyMembers.length;
      if (targetCount === 0) {
        this.inviteStatus = "Everyone in your party is already in this lobby.";
        return;
      }
      await this.ensureOpenSlots(targetCount);
      try {
        await this.partyClient.inviteLobby(gameId, friendId);
      } catch (err) {
        // Another pending reservation may already occupy an open slot; open extra slot(s) if the map has room.
        if (this.isSlotConflict(err)) {
          await this.openExtraSlots(targetCount);
          await this.partyClient.inviteLobby(gameId, friendId);
        } else {
          throw err;
        }
      }
      const friendName = friendId ? this.friendsList.find((f) => f.id === friendId)?.displayName : undefined;
      this.invitedFriendId = friendId ?? null;
      this.inviteStatus = friendName
        ? `Invitation sent to ${friendName}.`
        : "Party invited to lobby. Waiting for members to accept.";
    } catch (error) {
      this.inviteStatus = error instanceof Error ? error.message : "Could not send invitation.";
    } finally {
      this.inviteBusy = false;
      this.cdr.markForCheck();
    }
  }

  private async ensureOpenSlots(requiredCount: number): Promise<void> {
    const game = this.gameInstanceClientService.gameInstance;
    if (!game) return;
    const openSlots = game.players.filter(
      (p) => p.playerController.data.playerDefinition?.playerType === ProbableWafflePlayerType.NetworkOpen
    ).length;
    const missing = requiredCount - openSlots;
    if (missing > 0) {
      await this.openExtraSlots(missing);
    }
  }

  private async openExtraSlots(count: number): Promise<void> {
    const game = this.gameInstanceClientService.gameInstance;
    const mapId = game?.gameMode?.data.map;
    if (!game || !mapId) {
      throw new Error("Select a map before inviting players.");
    }
    const maxPlayers = getMapMaxPlayers(ProbableWaffleLevels[mapId].mapInfo);
    if (game.players.length + count > maxPlayers) {
      throw new Error(`This map only supports ${maxPlayers} players. Choose a larger map or remove a player first.`);
    }
    for (let i = 0; i < count; i++) {
      await this.gameInstanceClientService.playerSlotOpened();
    }
  }

  private isSlotConflict(error: unknown): boolean {
    const msg =
      error instanceof Error
        ? error.message
        : typeof error === "object" && error !== null && "error" in error
          ? String((error as { error?: { message?: string } }).error?.message ?? "")
          : "";
    return msg.toLowerCase().includes("open player slot");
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

  protected get localPlayerFactionTheme(): FactionPresentation["themeKey"] {
    const currentPlayerNumber = this.gameInstanceClientService.currentPlayerNumber;
    if (currentPlayerNumber === undefined) {
      return "random";
    }
    const localPlayer = this.gameInstanceClientService.gameInstance?.players.find(
      (player) => player.playerNumber === currentPlayerNumber
    );
    return getFactionThemeKey(localPlayer?.playerController.data.playerDefinition?.factionType);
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
