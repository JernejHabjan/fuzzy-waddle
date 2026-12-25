import { inject, Injectable, Injector, signal } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { catchError, exhaustMap, type Observable, of, Subscription, timer } from "rxjs";
import { AuthenticatedSocketService } from "@fuzzy-waddle/platform-chat/client/data-access/authenticated-socket.service";
import { PartyClientService } from "../../../social/party-client.service";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";
import {
  FactionType,
  getMapMaxPlayers,
  type MatchmakingActivity,
  MatchmakingTeamConfiguration,
  type ProbableWaffleGameFoundEvent,
  ProbableWaffleLevels
} from "@fuzzy-waddle/probable-waffle-protocol";
import { type IMatchmakingService } from "./matchmaking.service.interface";
import { environment } from "@fuzzy-waddle/environments/environment";
import type { MatchmakingLevel } from "./matchmaking-level";
import type { MatchmakingOptions } from "./matchmaking-options";

@Injectable({
  providedIn: "root"
})
export class MatchmakingService implements IMatchmakingService {
  // Socket callbacks and countdown timers must notify every view that reads this service.
  private readonly searchingState = signal(false);
  readonly searchError = signal<string | null>(null);
  private readonly injector = inject(Injector);
  private readonly gameFoundState = signal(false);
  private readonly navigatingTextState = signal<string | undefined>(undefined);

  get searching(): boolean {
    return this.searchingState();
  }
  set searching(value: boolean) {
    this.searchingState.set(value);
  }
  get gameFound(): boolean {
    return this.gameFoundState();
  }
  set gameFound(value: boolean) {
    this.gameFoundState.set(value);
  }
  get navigatingText(): string | undefined {
    return this.navigatingTextState();
  }
  set navigatingText(value: string | undefined) {
    this.navigatingTextState.set(value);
  }
  readonly matchmakingOptions: MatchmakingOptions;
  private readonly http = inject(HttpClient);
  private readonly sockets = inject(AuthenticatedSocketService);
  readonly gameInstanceClientService = inject(GameInstanceClientService);
  private gameFoundSubscription?: Subscription;
  private searchOperation?: Promise<void>;
  private countdownTimers: number[] = [];
  private readonly excludeDevMaps = true;

  constructor() {
    const levels = this.levels;
    const firstNrOfPlayersOption = this.nrOfPlayersOptions[0];
    if (!firstNrOfPlayersOption) {
      throw new Error("No levels available for matchmaking");
    }
    this.matchmakingOptions = {
      factionType: this.lastPlayedFactionType,
      nrOfPlayers: firstNrOfPlayersOption,
      teamConfiguration: MatchmakingTeamConfiguration.FreeForAll,
      levels
    };
    this.nrOfPlayersChanged(firstNrOfPlayersOption);
  }

  async init(): Promise<void> {
    this.clearCountdownTimers();
    this.gameFound = false;
    this.navigatingText = undefined;
    this.searching = false;
    await this.sockets.getSocket();
  }

  async destroy(): Promise<void> {
    this.clearCountdownTimers();
    if (this.gameFound) {
      this.gameFoundSubscription?.unsubscribe();
      return;
    }
    await this.cancelSearching();
  }

  /** The lobby owns the subscription and stops polling when it is destroyed. */
  watchActivity(): Observable<MatchmakingActivity | null> {
    const url = environment.api + "api/probable-waffle/matchmaking/activity";
    return timer(0, 10_000).pipe(
      exhaustMap(() => this.http.get<MatchmakingActivity>(url, { timeout: 8000 }).pipe(catchError(() => of(null))))
    );
  }

  private get lastPlayedFactionType(): FactionType | null {
    // load it from local storage
    const factionType = localStorage.getItem("last-played-faction-type");
    if (factionType) {
      // try parse in FactionType enum
      // convert to int
      const factionTypeInt = parseInt(factionType, 10);
      const factionTypeEnum = FactionType[factionTypeInt];
      if (factionTypeEnum) {
        return factionTypeInt;
      }
    }
    return null;
  }

  factionChanged() {
    localStorage.setItem("last-played-faction-type", this.matchmakingOptions.factionType?.toString() ?? "");
  }

  private get levels(): MatchmakingLevel[] {
    return Object.values(ProbableWaffleLevels)
      .filter((level) => !level.testOnly && (environment.production || this.excludeDevMaps ? !level.devOnly : true))
      .map((level) => ({
        id: level.id,
        name: level.name,
        checked: true,
        imagePath: level.presentation.imagePath,
        enabled: true,
        nrOfPlayers: getMapMaxPlayers(level.mapInfo)
      }));
  }

  get nrOfPlayersOptions(): number[] {
    const capacities = this.levels.map(({ nrOfPlayers }) => nrOfPlayers);
    const supported = new Set(capacities);
    for (const size of [4, 6, 8]) {
      if (capacities.some((capacity) => capacity >= size)) supported.add(size);
    }
    return [...supported].sort((a, b) => a - b);
  }

  get availableLevels(): MatchmakingLevel[] {
    return this.matchmakingOptions.levels.filter((level) => level.enabled);
  }

  async startSearching() {
    if (this.searching || this.searchOperation) return;
    this.searchError.set(null);
    this.searching = true;
    const operation = (this.searchOperation = this.requestSearch());
    try {
      await operation;
    } finally {
      if (this.searchOperation === operation) this.searchOperation = undefined;
    }
  }

  private async requestSearch(): Promise<void> {
    try {
      const partyClient = this.injector.get(PartyClientService);
      await partyClient.refresh();
      if (!this.searching) return;
      const party = partyClient.state()?.party;
      this.matchmakingOptions.partyRevision = this.matchmakingOptions.solo ? undefined : party?.revision;
      const gameFoundListener = await this.gameInstanceClientService.getGameFoundListener();
      if (!this.searching) return;
      this.gameFoundSubscription = gameFoundListener.subscribe(this.onGameFound);
      const recovered = partyClient.queue();
      if (recovered.state === "matched") {
        await this.onGameFound({ userIds: [], gameInstanceId: recovered.gameInstanceId });
      } else {
        await this.gameInstanceClientService.requestGameSearchForMatchmaking(this.matchmakingOptions);
        await partyClient.refresh();
      }
    } catch {
      if (!this.searching) return;
      this.searching = false;
      this.gameFoundSubscription?.unsubscribe();
      this.searchError.set("Could not start matchmaking. Check your party and map selection.");
    }
  }

  get selectedLevels(): MatchmakingLevel[] {
    return this.matchmakingOptions.levels.filter((level) => level.checked);
  }

  private onGameFound = async ($event: ProbableWaffleGameFoundEvent) => {
    const partyClient = this.injector.get(PartyClientService);
    if (!partyClient.claimMatch($event.gameInstanceId)) return;
    this.gameFound = true;
    this.searching = false;
    this.gameFoundSubscription?.unsubscribe();

    try {
      await this.gameInstanceClientService.joinGameInstanceAsPlayerForMatchmaking($event.gameInstanceId);
    } catch {
      partyClient.releaseMatch($event.gameInstanceId);
      this.gameFound = false;
      this.searchError.set("Could not join your match. Try again.");
      return;
    }

    this.navigatingText = "Joining game in 3 seconds...";
    this.countdownTimers.push(window.setTimeout(() => (this.navigatingText = "Joining game in 2 seconds..."), 1000));
    this.countdownTimers.push(window.setTimeout(() => (this.navigatingText = "Joining game in 1 second..."), 2000));
    this.countdownTimers.push(
      window.setTimeout(async () => await this.gameInstanceClientService.navigateToLobbyOrDirectlyToGame(), 3000)
    );
  };

  async cancelSearching() {
    if (!this.searching) return;
    this.searching = false;
    this.gameFoundSubscription?.unsubscribe();
    // Let an already dispatched start settle before cancelling its ticket.
    const pending = this.searchOperation ?? Promise.resolve();
    const operation = (this.searchOperation = pending.then(async () => {
      await this.gameInstanceClientService.stopRequestGameSearchForMatchmaking();
      await this.injector.get(PartyClientService).refresh();
    }));
    try {
      await operation;
    } catch {
      this.searchError.set("Could not cancel matchmaking. Try again.");
      this.searching = true;
    } finally {
      if (this.searchOperation === operation) this.searchOperation = undefined;
    }
  }

  private clearCountdownTimers(): void {
    this.countdownTimers.forEach((timer) => clearTimeout(timer));
    this.countdownTimers = [];
  }

  nrOfPlayersChanged(nr: number): void {
    this.matchmakingOptions.nrOfPlayers = nr;
    const available = this.availableTeamConfigurations;
    if (!available.includes(this.matchmakingOptions.teamConfiguration)) {
      this.matchmakingOptions.teamConfiguration = available[0] ?? MatchmakingTeamConfiguration.FreeForAll;
    }
    this.updateMapAvailability();
  }

  teamConfigurationChanged(teamConfig: MatchmakingTeamConfiguration): void {
    this.matchmakingOptions.teamConfiguration = teamConfig;
  }

  /** Team maps can use a pair of authored spawns for each occupied position on either team. */
  private updateMapAvailability(): void {
    const { nrOfPlayers, teamConfiguration, levels } = this.matchmakingOptions;
    for (const level of levels) {
      level.enabled =
        teamConfiguration === MatchmakingTeamConfiguration.FreeForAll
          ? level.nrOfPlayers === nrOfPlayers
          : level.nrOfPlayers >= nrOfPlayers;
      level.checked = level.enabled;
    }
  }

  get availableTeamConfigurations(): MatchmakingTeamConfiguration[] {
    const { nrOfPlayers, levels } = this.matchmakingOptions;
    const configurations: MatchmakingTeamConfiguration[] = [];
    if (levels.some((level) => level.nrOfPlayers === nrOfPlayers)) {
      configurations.push(MatchmakingTeamConfiguration.FreeForAll);
    }
    if (levels.some((level) => level.nrOfPlayers >= nrOfPlayers)) {
      if (nrOfPlayers === 4) configurations.push(MatchmakingTeamConfiguration.TwoVsTwo);
      else if (nrOfPlayers === 6) configurations.push(MatchmakingTeamConfiguration.ThreeVsThree);
      else if (nrOfPlayers === 8) configurations.push(MatchmakingTeamConfiguration.FourVsFour);
    }
    return configurations;
  }

  getTeamConfigurationName(config: MatchmakingTeamConfiguration): string {
    switch (config) {
      case MatchmakingTeamConfiguration.FreeForAll:
        return "Free For All";
      case MatchmakingTeamConfiguration.TwoVsTwo:
        return "2v2";
      case MatchmakingTeamConfiguration.ThreeVsThree:
        return "3v3";
      case MatchmakingTeamConfiguration.FourVsFour:
        return "4v4";
      default:
        return config;
    }
  }

  toggleMap(level: MatchmakingLevel) {
    if (level.enabled && !this.searching && !this.gameFound) level.checked = !level.checked;
  }
}
