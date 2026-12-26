import {
  Component,
  HostListener,
  computed,
  effect,
  inject,
  signal,
  type OnDestroy,
  type OnInit,
  ChangeDetectionStrategy
} from "@angular/core";
import { toSignal } from "@angular/core/rxjs-interop";
import { FormsModule } from "@angular/forms";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { FactionType, MatchmakingTeamConfiguration } from "@fuzzy-waddle/probable-waffle-protocol";
import { PartyClientService } from "../../../social/party-client.service";
import { FactionSelectorComponent } from "../../shared/faction-selector/faction-selector.component";
import { getFactionThemeKey } from "../../shared/faction-selector/faction-presentation";
import { MatchmakingService } from "./matchmaking.service";

@Component({
  selector: "probable-waffle-matchmaking",
  templateUrl: "./matchmaking.component.html",
  styleUrls: ["./matchmaking.component.scss"],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, FactionSelectorComponent]
})
export class MatchmakingComponent implements OnInit, OnDestroy {
  protected readonly matchmakingService = inject(MatchmakingService);
  protected readonly activity = toSignal(this.matchmakingService.watchActivity());
  protected readonly partyClient = inject(PartyClientService);
  private readonly auth = inject(AuthService);
  private wasConfirming = false;

  protected readonly selectedFaction = signal<FactionType | null>(
    this.matchmakingService.matchmakingOptions.factionType
  );
  protected readonly selectedFactionTheme = computed(() => getFactionThemeKey(this.selectedFaction()));
  protected readonly soloMode = signal(false);
  protected readonly actionBusy = signal(false);
  protected readonly currentParty = computed(() => this.partyClient.state()?.party ?? null);
  protected readonly partySize = computed(() => this.currentParty()?.members.length ?? 0);
  protected readonly inParty = computed(() => this.partySize() > 1);
  protected readonly isPartyLeader = computed(() => {
    const party = this.currentParty();
    return !party || party.leaderId === this.auth.userId;
  });
  protected readonly leaderName = computed(() => {
    const party = this.currentParty();
    if (!party) return "Party leader";
    return party.members.find((m) => m.id === party.leaderId)?.displayName ?? "Party leader";
  });
  protected readonly showMatchmakingForm = computed(() => this.isPartyLeader() || this.soloMode());
  protected readonly effectivePartySize = computed(() => (this.soloMode() ? 1 : this.partySize()));

  protected get canStartSearch(): boolean {
    if (this.matchmakingService.searching || !this.matchmakingService.selectedLevels.length) return false;
    if (!this.showMatchmakingForm()) return false;
    const queue = this.partyClient.queue();
    if (queue.state === "confirming" || queue.state === "queued") return false;
    const size = this.effectivePartySize();
    if (size > 1 && this.matchmakingService.matchmakingOptions.nrOfPlayers < size) return false;
    if (!this.canUseTeamConfiguration(this.matchmakingService.matchmakingOptions.teamConfiguration)) return false;
    return true;
  }

  protected get searchButtonLabel(): string {
    const queue = this.partyClient.queue();
    if (queue.state === "confirming") {
      return `Waiting for party (${queue.approvedCount}/${queue.totalCount})...`;
    }
    if (this.matchmakingService.searching || queue.state === "queued") {
      return this.soloMode() ? "Searching solo..." : this.inParty() ? "Searching with party..." : "Searching...";
    }
    if (this.soloMode()) return "Search solo";
    if (this.inParty()) return `Search as party (${this.partySize()})`;
    return "Search";
  }

  protected setSoloMode(enabled: boolean): void {
    this.soloMode.set(enabled);
    this.matchmakingService.matchmakingOptions.solo = enabled || undefined;
    this.matchmakingService.searchError.set(null);
  }

  protected onFactionSelected(factionType: FactionType | null): void {
    this.selectedFaction.set(factionType);
    this.matchmakingService.matchmakingOptions.factionType = factionType;
    this.matchmakingService.factionChanged();
  }

  protected async confirmReadyCheck(): Promise<void> {
    if (this.actionBusy()) return;
    this.actionBusy.set(true);
    try {
      await this.partyClient.confirmMatchmaking();
    } finally {
      this.actionBusy.set(false);
    }
  }

  protected async declineReadyCheck(): Promise<void> {
    if (this.actionBusy()) return;
    this.actionBusy.set(true);
    try {
      await this.partyClient.declineMatchmaking();
    } finally {
      this.actionBusy.set(false);
    }
  }

  protected canUseTeamConfiguration(config: MatchmakingTeamConfiguration): boolean {
    const size = this.effectivePartySize();
    if (size <= 1) return true;
    const maxTeam = this.maxTeamSize(config);
    return maxTeam === undefined || size <= maxTeam;
  }

  private maxTeamSize(config: MatchmakingTeamConfiguration): number | undefined {
    switch (config) {
      case MatchmakingTeamConfiguration.TwoVsTwo:
        return 2;
      case MatchmakingTeamConfiguration.ThreeVsThree:
        return 3;
      case MatchmakingTeamConfiguration.FourVsFour:
        return 4;
      default:
        return undefined;
    }
  }

  constructor() {
    effect(() => {
      if (!this.inParty() && this.soloMode()) {
        this.setSoloMode(false);
      }
      const size = this.effectivePartySize();
      if (size > 1 && this.matchmakingService.matchmakingOptions.nrOfPlayers < size) {
        const nextSize = this.matchmakingService.nrOfPlayersOptions.find((nr) => nr >= size);
        if (nextSize) this.matchmakingService.nrOfPlayersChanged(nextSize);
      }
      if (!this.canUseTeamConfiguration(this.matchmakingService.matchmakingOptions.teamConfiguration)) {
        const fallback = this.matchmakingService.availableTeamConfigurations.find((cfg) =>
          this.canUseTeamConfiguration(cfg)
        );
        if (fallback) this.matchmakingService.teamConfigurationChanged(fallback);
      }
    });

    effect(() => {
      const queue = this.partyClient.queue();
      if (queue.state === "confirming") {
        this.wasConfirming = true;
      } else if (queue.state === "idle" && this.wasConfirming) {
        this.wasConfirming = false;
        if (this.matchmakingService.searching) {
          this.matchmakingService.searching = false;
          this.matchmakingService.searchError.set("Party matchmaking ready check was cancelled or declined.");
        }
      } else if (queue.state === "queued") {
        this.wasConfirming = false;
      }
    });
  }

  async ngOnInit(): Promise<void> {
    this.selectedFaction.set(this.matchmakingService.matchmakingOptions.factionType);
    this.matchmakingService.matchmakingOptions.solo = undefined;
    await this.matchmakingService.init();
    await this.partyClient.refresh();
  }

  @HostListener("window:beforeunload")
  async onBeforeUnload() {
    await this.ngOnDestroy();
  }

  async ngOnDestroy(): Promise<void> {
    this.matchmakingService.matchmakingOptions.solo = undefined;
    await this.matchmakingService.destroy();
  }
}
