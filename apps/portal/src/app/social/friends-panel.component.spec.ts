import { TestBed } from "@angular/core/testing";
import { Component, input, signal } from "@angular/core";
import { PartyControlsComponent } from "@fuzzy-waddle/probable-waffle-interface";
import { asSocialUserId } from "@fuzzy-waddle/platform-identity";
import { FriendsPanelComponent } from "./friends-panel.component";
import { FriendsService } from "./friends.service";
import { friendsServiceStub } from "./friends.service.stub";

@Component({ selector: "probable-waffle-party-controls", template: "" })
class PartyControlsStub {
  readonly friends = input();
}

describe("FriendsPanelComponent", () => {
  it("searches by exact username and sends a request for the returned user", async () => {
    const profile = {
      id: asSocialUserId("friend"),
      username: "testfriend",
      displayName: "Test Friend",
      avatarUrl: null
    };
    const find = jest.fn().mockResolvedValue(profile);
    const change = jest.fn().mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [FriendsPanelComponent],
      providers: [{ provide: FriendsService, useValue: { ...friendsServiceStub, active: signal(true), find, change } }]
    })
      .overrideComponent(FriendsPanelComponent, {
        remove: { imports: [PartyControlsComponent] },
        add: { imports: [PartyControlsStub] }
      })
      .compileComponents();
    const fixture = TestBed.createComponent(FriendsPanelComponent);
    fixture.detectChanges();
    const input: HTMLInputElement = fixture.nativeElement.querySelector("input");
    input.value = "testfriend";
    input.dispatchEvent(new Event("input", { bubbles: true }));
    fixture.detectChanges();
    fixture.nativeElement.querySelector("form").dispatchEvent(new Event("submit"));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(find).toHaveBeenCalledWith("testfriend");
    const button = Array.from(fixture.nativeElement.querySelectorAll("button") as NodeListOf<HTMLButtonElement>).find(
      (element) => element.textContent?.includes("Send request")
    );
    button?.click();
    expect(change).toHaveBeenCalledWith({ action: "request", userId: profile.id });
  });
});
