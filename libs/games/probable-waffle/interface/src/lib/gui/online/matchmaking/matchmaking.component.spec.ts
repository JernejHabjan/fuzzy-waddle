import { PartyClientService } from "../../../social/party-client.service";
import { partyClientServiceStub } from "../../../social/party-client.service.stub";
import { ComponentFixture, TestBed } from "@angular/core/testing";

import { MatchmakingComponent } from "./matchmaking.component";
import { FormsModule } from "@angular/forms";
import { Component, provideZonelessChangeDetection } from "@angular/core";
import { Subject } from "rxjs";
import { MatchmakingService } from "./matchmaking.service";
import {
  FactionType,
  type MatchmakingActivity,
  type ProbableWaffleGameFoundEvent
} from "@fuzzy-waddle/probable-waffle-protocol";
import { provideHttpClient } from "@angular/common/http";
import { AuthenticatedSocketService } from "@fuzzy-waddle/platform-chat/client/data-access/authenticated-socket.service";
import { createAuthenticatedSocketServiceStub } from "@fuzzy-waddle/platform-chat/client/data-access/authenticated-socket.service.stub";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";
import { gameInstanceClientServiceStub } from "../../../communicators/game-instance-client.service.stub";
import { AtlasService } from "../../../services/atlas/atlas.service";
import { atlasServiceStub } from "../../../services/atlas/atlas.service.stub";

@Component({ selector: "probable-waffle-matchmaking", template: "", standalone: true, imports: [] })
export class MatchmakingTestingComponent {}

describe("MatchmakingComponent", () => {
  let component: MatchmakingComponent;
  let fixture: ComponentFixture<MatchmakingComponent>;
  let activity: Subject<MatchmakingActivity | null>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      providers: [
        { provide: PartyClientService, useValue: partyClientServiceStub },
        provideZonelessChangeDetection(),
        provideHttpClient(),
        { provide: AuthenticatedSocketService, useValue: createAuthenticatedSocketServiceStub },
        { provide: GameInstanceClientService, useValue: gameInstanceClientServiceStub },
        { provide: AtlasService, useValue: atlasServiceStub }
      ],
      imports: [MatchmakingComponent, FormsModule]
    }).compileComponents();

    activity = new Subject();
    jest.spyOn(TestBed.inject(MatchmakingService), "watchActivity").mockReturnValue(activity);
    fixture = TestBed.createComponent(MatchmakingComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("toggles the card, updates the Search button, and shows the map for the new player count", async () => {
    const root: HTMLElement = fixture.nativeElement;
    const cards = () => [...root.querySelectorAll<HTMLButtonElement>(".map-card")];
    const search = root.querySelector<HTMLButtonElement>(".btn-primary");
    const result = () => cards().map((card) => card.getAttribute("aria-label"));
    expect(result()).toEqual(["River Crossing"]);
    expect(cards()[0]?.getAttribute("aria-pressed")).toBe("true");

    cards()[0]?.querySelector("img")?.click();
    await fixture.whenStable();
    expect(cards()[0]?.getAttribute("aria-pressed")).toBe("false");
    expect(search?.disabled).toBe(true);

    const playerCounts = [...root.querySelectorAll<HTMLInputElement>('input[name="nrOfPlayers"]')];
    playerCounts
      .find((input) => input.value === "3")
      ?.closest("label")
      ?.click();
    await fixture.whenStable();
    expect(result()).toEqual(["Ember Enclave"]);
    expect(cards()[0]?.getAttribute("aria-pressed")).toBe("true");
    expect(search?.disabled).toBe(false);

    await TestBed.inject(MatchmakingService).startSearching();
    await fixture.whenStable();
    expect(cards()[0]?.disabled).toBe(true);
  });

  it("shows all activity counts including zero, handles failure, and releases the subscription", async () => {
    const root: HTMLElement = fixture.nativeElement;
    const counts = () => [...root.querySelectorAll(".lobby-activity dd")].map((cell) => cell.textContent);
    expect(counts()).toEqual(["—", "—", "—"]);

    activity.next({ online: 9, searching: 2, inGame: 0 });
    await fixture.whenStable();
    expect(counts()).toEqual(["9", "2", "0"]);

    activity.next(null);
    await fixture.whenStable();
    expect(counts()).toEqual(["—", "—", "—"]);
    expect(root.textContent).toContain("Player activity is temporarily unavailable");

    fixture.destroy();
    expect(activity.observed).toBe(false);
  });

  it("renders a found match and countdown updates without another UI event", async () => {
    const found = new Subject<ProbableWaffleGameFoundEvent>();
    jest.spyOn(gameInstanceClientServiceStub, "getGameFoundListener").mockResolvedValueOnce(found);
    const service = TestBed.inject(MatchmakingService);
    await service.startSearching();
    found.next({ gameInstanceId: "match", userIds: [] });
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain("Joining game in 3 seconds");
    await new Promise<void>((resolve) => window.setTimeout(resolve, 1000));
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain("Joining game in 2 seconds");
  });

  it("updates matchmaking faction theme and persists choice when a faction card is selected", async () => {
    const service = TestBed.inject(MatchmakingService);
    const factionChangedSpy = jest.spyOn(service, "factionChanged");
    const root: HTMLElement = fixture.nativeElement;

    const skaduweeInput = root.querySelector<HTMLInputElement>(
      '.faction-card[data-faction-theme="skaduwee"] input[type="radio"]'
    );
    skaduweeInput?.click();
    await fixture.whenStable();

    expect(service.matchmakingOptions.factionType).toBe(FactionType.Skaduwee);
    expect(factionChangedSpy).toHaveBeenCalledTimes(1);
    expect(root.querySelector(".matchmaking")?.getAttribute("data-faction-theme")).toBe("skaduwee");
  });
});
