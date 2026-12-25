import {
  Component,
  HostListener,
  computed,
  effect,
  inject,
  type OnDestroy,
  type OnInit,
  ChangeDetectionStrategy
} from "@angular/core";
import { FormsModule } from "@angular/forms";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { FactionDefinitions } from "@fuzzy-waddle/probable-waffle-phaser";
import { RoomsService } from "../../../communicators/rooms/rooms.service";
import { PartyClientService } from "../../../social/party-client.service";
import { MatchmakingService } from "./matchmaking.service";

@Component({
  selector: "probable-waffle-matchmaking",
  templateUrl: "./matchmaking.component.html",
  styleUrls: ["./matchmaking.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule]
})
export class MatchmakingComponent implements OnInit, OnDestroy {
  protected readonly FactionDefinitions = FactionDefinitions;
  protected readonly matchmakingService = inject(MatchmakingService);
  protected readonly roomsService = inject(RoomsService);
  protected readonly partyClient = inject(PartyClientService);
  private readonly auth = inject(AuthService);

  protected readonly currentParty = computed(() => this.partyClient.state()?.party ?? null);
  protected readonly partySize = computed(() => this.currentParty()?.members.length ?? 0);
  protected readonly inParty = computed(() => this.partySize() > 1);
  protected readonly isPartyLeader = computed(() => {
    const party = this.currentParty();
    return !party || party.leaderId === this.auth.userId;
  });
  protected get canStartSearch(): boolean {
    if (this.matchmakingService.searching || !this.matchmakingService.selectedLevels.length) return false;
    if (!this.isPartyLeader()) return false;
    if (this.partySize() > 1 && this.matchmakingService.matchmakingOptions.nrOfPlayers < this.partySize()) return false;
    return true;
  }

  protected get searchButtonLabel(): string {
    if (this.matchmakingService.searching) {
      return this.inParty() ? "Searching with party..." : "Searching...";
    }
    if (!this.isPartyLeader()) return "Waiting for leader...";
    if (this.inParty()) return `Search as party (${this.partySize()})`;
    return "Search";
  }

  constructor() {
    effect(() => {
      const size = this.partySize();
      if (size > 1 && this.matchmakingService.matchmakingOptions.nrOfPlayers < size) {
        const nextSize = this.matchmakingService.nrOfPlayersOptions.find((nr) => nr >= size);
        if (nextSize) this.matchmakingService.nrOfPlayersChanged(nextSize);
      }
    });
  }

  async ngOnInit(): Promise<void> {
    await this.matchmakingService.init();
    await this.partyClient.refresh();
  }

  @HostListener("window:beforeunload")
  async onBeforeUnload() {
    await this.ngOnDestroy();
  }

  async ngOnDestroy(): Promise<void> {
    await this.matchmakingService.destroy();
  }
}
