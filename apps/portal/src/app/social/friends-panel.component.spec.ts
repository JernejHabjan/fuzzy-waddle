import { provideHttpClient } from "@angular/common/http";
import { provideHttpClientTesting } from "@angular/common/http/testing";
import { Component, input, signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { asFriendshipId, asSocialUserId, FriendshipDirection } from "@fuzzy-waddle/platform-identity";
import { FriendRelationshipStatus } from "@fuzzy-waddle/platform-database-schema";
import {
  GameInstanceClientService,
  PartyClientService,
  PartyControlsComponent,
  partyClientServiceStub
} from "@fuzzy-waddle/probable-waffle-interface";
import { FriendsPanelComponent } from "./friends-panel.component";
import { FriendsService } from "./friends.service";
import { friendsServiceStub } from "./friends.service.stub";

@Component({ selector: "probable-waffle-party-controls", template: "" })
class PartyControlsStub {
  readonly friends = input();
  readonly inGameUserIds = input();
}

const gameInstanceClientMock = {
  joinGameInstanceAsSpectator: jest.fn().mockResolvedValue(undefined),
  navigateToLobbyOrDirectlyToGame: jest.fn().mockResolvedValue(undefined)
};

describe("FriendsPanelComponent", () => {
  it("searches a display-name fragment and sends a request for the selected match", async () => {
    const profile = {
      id: asSocialUserId("friend"),
      username: "testfriend",
      displayName: "Test Friend",
      avatarUrl: null
    };
    const search = jest
      .fn()
      .mockResolvedValue([
        profile,
        { ...profile, id: asSocialUserId("other"), username: "otherfriend", displayName: "Another Friend" }
      ]);
    const change = jest.fn().mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [FriendsPanelComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        { provide: FriendsService, useValue: { ...friendsServiceStub, active: signal(true), search, change } },
        { provide: PartyClientService, useValue: partyClientServiceStub },
        { provide: GameInstanceClientService, useValue: gameInstanceClientMock }
      ]
    })
      .overrideComponent(FriendsPanelComponent, {
        remove: { imports: [PartyControlsComponent] },
        add: { imports: [PartyControlsStub] }
      })
      .compileComponents();
    const fixture = TestBed.createComponent(FriendsPanelComponent);
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector("input");
    input.value = "Friend";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    fixture.detectChanges();
    fixture.nativeElement.querySelector("form").dispatchEvent(new Event("submit"));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(search).toHaveBeenCalledWith("Friend");
    expect(fixture.nativeElement.querySelectorAll(".search-result")).toHaveLength(2);
    expect(fixture.nativeElement.textContent).toContain("Another Friend");
    const button = Array.from(fixture.nativeElement.querySelectorAll("button") as NodeListOf<HTMLButtonElement>).find(
      (element) => element.textContent?.includes("Send request")
    );
    button?.click();
    expect(change).toHaveBeenCalledWith({ action: "request", userId: profile.id });
  });

  it("keeps friend management in a collapsed disclosure and removes the selected friend", async () => {
    const id = asFriendshipId("relationship");
    const userId = asSocialUserId("friend");
    const change = jest.fn().mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [FriendsPanelComponent],
      providers: [
        provideHttpClient(),
        provideHttpClientTesting(),
        {
          provide: FriendsService,
          useValue: {
            ...friendsServiceStub,
            active: signal(true),
            available: signal(true),
            change,
            snapshot: signal({
              friends: { [userId]: "online" },
              blocks: [],
              relationships: [
                {
                  id,
                  status: FriendRelationshipStatus.Accepted,
                  direction: FriendshipDirection.Friend,
                  user: { id: userId, displayName: "Test Friend", username: "testfriend", avatarUrl: null }
                }
              ]
            })
          }
        },
        { provide: PartyClientService, useValue: partyClientServiceStub },
        { provide: GameInstanceClientService, useValue: gameInstanceClientMock }
      ]
    })
      .overrideComponent(FriendsPanelComponent, {
        remove: { imports: [PartyControlsComponent] },
        add: { imports: [PartyControlsStub] }
      })
      .compileComponents();
    const fixture = TestBed.createComponent(FriendsPanelComponent);
    fixture.detectChanges();

    const disclosure: HTMLDetailsElement = fixture.nativeElement.querySelector(".friend-actions");
    expect(disclosure.open).toBe(false);
    expect(disclosure.querySelector("summary")?.getAttribute("aria-label")).toBe("More actions for Test Friend");
    disclosure.open = true;
    disclosure.querySelector("button")?.click();
    expect(disclosure.open).toBe(false);
    expect(change).toHaveBeenCalledWith({ action: "remove", relationshipId: id });
    await fixture.whenStable();
  });
});
