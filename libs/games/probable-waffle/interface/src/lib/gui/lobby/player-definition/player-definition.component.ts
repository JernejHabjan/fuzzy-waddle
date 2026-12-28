import { Component, inject, signal, viewChild, ChangeDetectionStrategy } from "@angular/core";
import { faCheck, faSpinner, faTimes } from "@fortawesome/free-solid-svg-icons";
import {
  FactionType,
  GameSetupHelpers,
  getMapMaxPlayers,
  type PositionPlayerDefinition,
  ProbableWaffleAiDifficulty,
  ProbableWaffleGameInstanceType,
  ProbableWaffleLevels,
  type ProbableWaffleMapData,
  ProbableWafflePlayer,
  type ProbableWafflePlayerDataChangeEventProperty,
  ProbableWafflePlayerType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { type PlayerNumber } from "@fuzzy-waddle/platform-game-sessions";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";

import { FormsModule } from "@angular/forms";
import { FaIconComponent } from "@fortawesome/angular-fontawesome";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { ModalComponent } from "@fuzzy-waddle/platform-game-host/angular/components/modal/modal.component";
import { ProfileComponent } from "@fuzzy-waddle/platform-identity/client/profile/profile.component";
import type { ModalConfig } from "@fuzzy-waddle/platform-game-host/angular/components/modal/modal-config";
import { AtlasSpriteComponent } from "../../../components/atlas-sprite/atlas-sprite.component";
import { FactionSelectorComponent } from "../../shared/faction-selector/faction-selector.component";
import {
  type FactionPresentation,
  getFactionPresentation,
  getFactionThemeKey
} from "../../shared/faction-selector/faction-presentation";

export class PlayerTypeDefinitions {
  static playerTypes = [
    { value: ProbableWafflePlayerType.Human, name: "Human" },
    { value: ProbableWafflePlayerType.AI, name: "AI" },
    { value: ProbableWafflePlayerType.NetworkOpen, name: "Network Open" }
  ];
  static playerTypeLookup = {
    [ProbableWafflePlayerType.Human]: "Human",
    [ProbableWafflePlayerType.AI]: "A.I.",
    [ProbableWafflePlayerType.NetworkOpen]: "Network Open"
  };
}

export class DifficultyDefinitions {
  static difficulties = [
    { name: "Easy", value: ProbableWaffleAiDifficulty.Easy },
    { name: "Normal", value: ProbableWaffleAiDifficulty.Medium },
    { name: "Hard", value: ProbableWaffleAiDifficulty.Hard }
  ];
}

@Component({
  selector: "probable-waffle-player-definition",
  templateUrl: "./player-definition.component.html",
  styleUrls: ["./player-definition.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [
    FormsModule,
    FaIconComponent,
    ModalComponent,
    ProfileComponent,
    AtlasSpriteComponent,
    FactionSelectorComponent
  ]
})
export class PlayerDefinitionComponent {
  private readonly profileModal = viewChild<ModalComponent>("profileModal");
  protected readonly gameInstanceClientService = inject(GameInstanceClientService);
  protected readonly authService = inject(AuthService);
  protected readonly faSpinner = faSpinner;
  protected readonly faCheck = faCheck;
  protected readonly faTimes = faTimes;
  protected PlayerTypeDefinitions = PlayerTypeDefinitions;
  protected PlayerType = ProbableWafflePlayerType;
  protected DifficultyDefinitions = DifficultyDefinitions;
  protected readonly selectedProfileUserId = signal<string | null>(null);
  protected readonly profileModalConfig: ModalConfig = {
    modalTitle: "Player Profile",
    dismissButtonLabel: "Close",
    hideCloseButton: () => true,
    windowClass: "aota-player-profile-modal"
  };

  protected async addAiPlayer() {
    await this.gameInstanceClientService.addAiPlayer();
  }

  protected async openMpSlot() {
    await this.gameInstanceClientService.playerSlotOpened();
  }

  protected async removePlayer(playerNumber: PlayerNumber) {
    await this.gameInstanceClientService.removePlayer(playerNumber);
  }

  get allowOpenSlotForMp(): boolean {
    return (
      this.gameInstanceClientService.gameInstance?.gameInstanceMetadata?.data.type ===
      ProbableWaffleGameInstanceType.SelfHosted
    );
  }

  definition(player: ProbableWafflePlayer): PositionPlayerDefinition {
    return player.playerController.data.playerDefinition!;
  }

  get mapDetails(): ProbableWaffleMapData | null {
    if (!this.map) return null;
    // noinspection UnnecessaryLocalVariableJS
    const mapData = ProbableWaffleLevels[this.map];
    return mapData;
  }

  get map() {
    return this.gameInstanceClientService.gameInstance?.gameMode?.data.map;
  }

  get teams(): (undefined | number)[] {
    if (!this.mapDetails) return [];
    const teams: (undefined | number)[] = this.playerPositions;
    teams.unshift(undefined);
    return teams;
  }

  getColorForPlayer(player: ProbableWafflePlayer): string {
    const gameInstanceId = this.gameInstanceClientService.gameInstance?.gameInstanceMetadata?.data?.gameInstanceId;
    return GameSetupHelpers.getStringColorForPlayer(
      player.playerNumber!,
      getMapMaxPlayers(this.mapDetails!.mapInfo!),
      gameInstanceId
    );
  }

  get playerPositions(): number[] {
    // noinspection UnnecessaryLocalVariableJS
    const positions = new Array(getMapMaxPlayers(this.mapDetails!.mapInfo!)).fill(0).map((n, index) => index + 1);
    return positions;
  }

  get players(): ProbableWafflePlayer[] {
    // noinspection UnnecessaryLocalVariableJS
    const players = this.gameInstanceClientService.gameInstance?.players ?? [];
    return players;
  }

  protected get isCampaignCoop(): boolean {
    return Boolean(
      this.isSelfHosted && this.gameInstanceClientService.gameInstance?.gameInstanceMetadata?.data.campaignContext
    );
  }

  protected get visiblePlayers(): ProbableWafflePlayer[] {
    if (!this.isCampaignCoop) return this.players;
    return this.players.filter((player) => this.definition(player).playerType !== ProbableWafflePlayerType.AI);
  }

  protected getPlayerTypeLabel(player: ProbableWafflePlayer): string {
    const type = this.definition(player).playerType;
    if (this.isCampaignCoop && type === ProbableWafflePlayerType.NetworkOpen) {
      return "Waiting for ally...";
    }
    return PlayerTypeDefinitions.playerTypeLookup[type];
  }

  protected getFactionPresentation(player: ProbableWafflePlayer): FactionPresentation {
    return getFactionPresentation(this.definition(player).factionType);
  }

  protected getFactionTheme(player: ProbableWafflePlayer): FactionPresentation["themeKey"] {
    return getFactionThemeKey(this.definition(player).factionType);
  }

  protected canEditFaction(player: ProbableWafflePlayer): boolean {
    return this.isHost || this.getPlayerIsCurrentPlayer(player);
  }

  protected async onFactionSelected(player: ProbableWafflePlayer, factionType: FactionType | null): Promise<void> {
    const nextFactionType = factionType ?? undefined;
    this.definition(player).factionType = nextFactionType;
    await this.gameInstanceClientService.playerChanged(
      "playerController.data.playerDefinition.factionType" as ProbableWafflePlayerDataChangeEventProperty,
      {
        playerNumber: player.playerNumber,
        playerControllerData: { playerDefinition: { factionType: nextFactionType } as PositionPlayerDefinition }
      }
    );
  }

  get allFilled() {
    return this.players.length === this.playerPositions.length;
  }

  protected onValueChange(property: ProbableWafflePlayerDataChangeEventProperty, player: ProbableWafflePlayer) {
    // timeout so ngModelChange can finish
    setTimeout(async () => {
      const playerDefinition = this.definition(player);
      switch (property) {
        case "playerController.data.playerDefinition.team" as ProbableWafflePlayerDataChangeEventProperty:
          const team = playerDefinition.team;
          await this.gameInstanceClientService.playerChanged(property, {
            playerNumber: player.playerNumber,
            playerControllerData: { playerDefinition: { team } as PositionPlayerDefinition }
          });
          break;
        case "playerController.data.playerDefinition.difficulty" as ProbableWafflePlayerDataChangeEventProperty:
          const difficulty = playerDefinition.difficulty;
          await this.gameInstanceClientService.playerChanged(property, {
            playerNumber: player.playerNumber,
            playerControllerData: { playerDefinition: { difficulty } as PositionPlayerDefinition }
          });
          break;
        default:
          throw new Error(`Unhandled property ${property}`);
      }
      console.log("player state changed", property);
    }, 50);
  }

  changeTeam(player: ProbableWafflePlayer) {
    this.onValueChange(
      "playerController.data.playerDefinition.team" as ProbableWafflePlayerDataChangeEventProperty,
      player
    );
  }

  changeDifficulty(player: ProbableWafflePlayer) {
    this.onValueChange(
      "playerController.data.playerDefinition.difficulty" as ProbableWafflePlayerDataChangeEventProperty,
      player
    );
  }

  getPlayerName(player: ProbableWafflePlayer) {
    const playerNumber = player.playerNumber!;
    const name = this.definition(player).player.playerName ?? `Player ${playerNumber}`;
    return this.getPlayerIsCurrentPlayer(player) ? `${name} (You)` : name;
  }

  protected canViewProfile(player: ProbableWafflePlayer): boolean {
    return (
      this.definition(player).playerType === ProbableWafflePlayerType.Human && !!player.playerController.data.userId
    );
  }

  protected async openPlayerProfile(player: ProbableWafflePlayer): Promise<void> {
    const userId = player.playerController.data.userId;
    if (!userId || !this.canViewProfile(player)) {
      return;
    }

    this.selectedProfileUserId.set(userId);
    await this.profileModal()?.open();
  }

  getPlayerIsCurrentPlayer(player: ProbableWafflePlayer) {
    const currentPlayerNumber = this.gameInstanceClientService.currentPlayerNumber;
    const playerNumber = player.playerNumber;
    // noinspection UnnecessaryLocalVariableJS
    const isCurrentPlayer = currentPlayerNumber === playerNumber;
    return isCurrentPlayer;
  }

  getPlayerIsCreator(player: ProbableWafflePlayer) {
    if (this.definition(player).playerType !== ProbableWafflePlayerType.Human) {
      return false;
    }
    const creatorUserId =
      this.gameInstanceClientService.gameInstance?.gameInstanceMetadata!.data.currentHostUserId ??
      this.gameInstanceClientService.gameInstance?.gameInstanceMetadata!.data.createdBy;
    const userId = player.playerController.data.userId;
    // noinspection UnnecessaryLocalVariableJS
    const isCreator = Boolean(creatorUserId) && creatorUserId === userId;
    return isCreator;
  }

  protected get isHost(): boolean {
    return this.gameInstanceClientService.gameInstance?.isHost(this.authService.userId) ?? false;
  }

  protected get isSelfHosted(): boolean {
    return (
      this.gameInstanceClientService.gameInstance?.gameInstanceMetadata?.data.type ===
      ProbableWaffleGameInstanceType.SelfHosted
    );
  }

  changeReadyStatus(player: ProbableWafflePlayer) {
    const ready = this.definition(player).player.ready;
    this.gameInstanceClientService.playerChanged(
      "playerController.data.playerDefinition.player.ready" as ProbableWafflePlayerDataChangeEventProperty,
      {
        playerNumber: player.playerNumber,
        playerControllerData: {
          playerDefinition: {
            player: { ready }
          } as PositionPlayerDefinition
        }
      }
    );
  }

  getPlayerIsHost(player: ProbableWafflePlayer): boolean {
    if (this.definition(player).playerType !== ProbableWafflePlayerType.Human) {
      return false;
    }
    const userId = player.playerController.data.userId;
    return this.gameInstanceClientService.gameInstance?.isHost(userId) ?? false;
  }
}
