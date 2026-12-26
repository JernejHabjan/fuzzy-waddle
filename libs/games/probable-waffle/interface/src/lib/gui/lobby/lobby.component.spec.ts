import { ComponentFixture, TestBed } from "@angular/core/testing";

import { LobbyComponent } from "./lobby.component";
import { Component, provideZonelessChangeDetection } from "@angular/core";
import { Subject } from "rxjs";
import {
  FactionType,
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility
} from "@fuzzy-waddle/probable-waffle-protocol";
import { PlayerDefinitionTestingComponent } from "./player-definition/player-definition.component.spec";
import { MapDefinitionTestingComponent } from "./map-definition/map-definition.component.spec";
import { GameModeDefinitionTestingComponent } from "./game-mode-definition/game-mode-definition.component.spec";
import { GameInstanceClientService } from "../../communicators/game-instance-client.service";
import { gameInstanceClientServiceStub } from "../../communicators/game-instance-client.service.stub";
import { SpectatorsGridTestingComponent } from "./spectators-grid/spectators-grid.component.spec";
import { LobbyChatTestingComponent } from "./lobby-chat/lobby-chat.component.spec";
import { PlayerDefinitionComponent } from "./player-definition/player-definition.component";
import { MapDefinitionComponent } from "./map-definition/map-definition.component";
import { GameModeDefinitionComponent } from "./game-mode-definition/game-mode-definition.component";
import { SpectatorsGridComponent } from "./spectators-grid/spectators-grid.component";
import { LobbyChatComponent } from "./lobby-chat/lobby-chat.component";
import { MapBrowserComponent } from "./map-browser/map-browser.component";
import { MapBrowserTestingComponent } from "./map-browser/tests/map-browser.component.spec";
import { PartyClientService } from "../../social/party-client.service";
import { partyClientServiceStub } from "../../social/party-client.service.stub";

@Component({ selector: "probable-waffle-lobby", template: "", standalone: true, imports: [] })
export class LobbyTestingComponent {}

describe("ProbableWaffleLobbyLobbyComponent", () => {
  let component: LobbyComponent;
  let fixture: ComponentFixture<LobbyComponent>;
  let lobbyStateChanges: Subject<void>;
  let service: Omit<typeof gameInstanceClientServiceStub, "lobbyStateChanges"> & { lobbyStateChanges: Subject<void> };

  beforeEach(async () => {
    lobbyStateChanges = new Subject<void>();
    service = { ...gameInstanceClientServiceStub, lobbyStateChanges };
    await TestBed.configureTestingModule({
      providers: [
        provideZonelessChangeDetection(),
        { provide: GameInstanceClientService, useValue: service },
        { provide: PartyClientService, useValue: partyClientServiceStub }
      ],
      imports: [LobbyComponent]
    })
      .overrideComponent(LobbyComponent, {
        remove: {
          imports: [
            PlayerDefinitionComponent,
            MapDefinitionComponent,
            GameModeDefinitionComponent,
            SpectatorsGridComponent,
            LobbyChatComponent,
            MapBrowserComponent
          ]
        },
        add: {
          imports: [
            PlayerDefinitionTestingComponent,
            MapDefinitionTestingComponent,
            GameModeDefinitionTestingComponent,
            SpectatorsGridTestingComponent,
            LobbyChatTestingComponent,
            MapBrowserTestingComponent
          ]
        }
      })
      .compileComponents();

    fixture = TestBed.createComponent(LobbyComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("routes the Skirmish watch choice to the local setup service", async () => {
    service.gameInstance = await service.createGameInstance(
      "Skirmish",
      ProbableWaffleGameInstanceVisibility.Private,
      ProbableWaffleGameInstanceType.Skirmish
    );
    const change = jest.spyOn(service, "setSkirmishObserver");
    expect(component["isSkirmish"]).toBe(true);
    await component["setWatching"](true);
    expect(change).toHaveBeenCalledWith(true);
    change.mockRestore();
  });

  it("refreshes the lobby after a mutable game instance update", async () => {
    await fixture.whenStable();
    service.gameInstance = await service.createGameInstance(
      "Lobby",
      ProbableWaffleGameInstanceVisibility.Public,
      ProbableWaffleGameInstanceType.SelfHosted
    );
    lobbyStateChanges.next();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain("Lobby Chat");
    service.gameInstance.gameInstanceMetadata.data.type = ProbableWaffleGameInstanceType.Skirmish;
    lobbyStateChanges.next();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).not.toContain("Lobby Chat");
  });

  it("hides the invite panel and clears stale status when all friends and party members are in the lobby", async () => {
    const listFriends = jest
      .spyOn(partyClientServiceStub, "listFriends")
      .mockResolvedValue([{ id: "bob-id", displayName: "Bob", avatarUrl: null }]);
    service.gameInstance = await service.createGameInstance(
      "Lobby",
      ProbableWaffleGameInstanceVisibility.Public,
      ProbableWaffleGameInstanceType.SelfHosted
    );
    jest.spyOn(service.gameInstance, "isHost").mockReturnValue(true);
    component["inviteStatus"] = "Everyone in your party is already in this lobby.";
    lobbyStateChanges.next();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector(".lobby-invite-panel")).toBeTruthy();

    service.gameInstance.addPlayer({
      playerNumber: 2,
      playerController: { data: { userId: "bob-id" } }
    } as never);
    lobbyStateChanges.next();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector(".lobby-invite-panel")).toBeNull();
    expect(component["inviteStatus"]).toBe("");
    listFriends.mockRestore();
  });

  it("applies the local player's faction theme to the lobby container backdrop", async () => {
    service.gameInstance = await service.createGameInstance(
      "Skirmish",
      ProbableWaffleGameInstanceVisibility.Private,
      ProbableWaffleGameInstanceType.Skirmish
    );
    service.gameInstance.addPlayer({
      playerNumber: 1,
      playerController: {
        data: {
          playerDefinition: { factionType: FactionType.Skaduwee }
        }
      }
    } as never);
    (service as { currentPlayerNumber?: number }).currentPlayerNumber = 1;

    lobbyStateChanges.next();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector(".lobby-container")?.getAttribute("data-faction-theme")).toBe(
      "skaduwee"
    );
  });
});
