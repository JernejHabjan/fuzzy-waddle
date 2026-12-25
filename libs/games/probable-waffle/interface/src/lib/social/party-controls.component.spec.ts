import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { asSocialUserId, type PartySnapshot } from "@fuzzy-waddle/platform-identity";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { GameInstanceClientService } from "../communicators/game-instance-client.service";
import { PartyClientService } from "./party-client.service";
import { partyClientServiceStub } from "./party-client.service.stub";
import { PartyControlsComponent } from "./party-controls.component";

describe("PartyControlsComponent", () => {
  it("lets a signed-in player create a party", async () => {
    const command = jest.fn().mockResolvedValue(undefined);
    await TestBed.configureTestingModule({
      imports: [PartyControlsComponent],
      providers: [
        { provide: AuthService, useValue: { userId: "viewer" } },
        { provide: GameInstanceClientService, useValue: { currentGameInstanceId: null } },
        { provide: PartyClientService, useValue: { ...partyClientServiceStub, command } }
      ]
    }).compileComponents();
    const fixture = TestBed.createComponent(PartyControlsComponent);
    fixture.detectChanges();
    fixture.nativeElement.querySelector("button").click();
    expect(command).toHaveBeenCalledWith({ action: "create" });
  });

  it("hides Invite to party for friends who are already in the party", async () => {
    const alice = { id: asSocialUserId("alice"), username: "alice", displayName: "Alice", avatarUrl: null };
    const bob = { id: asSocialUserId("bob"), username: "bob", displayName: "Bob", avatarUrl: null };
    const state = signal<PartySnapshot | null>({
      party: { id: "party-1", leaderId: alice.id, revision: 2, members: [alice, bob] },
      invitations: []
    });

    await TestBed.configureTestingModule({
      imports: [PartyControlsComponent],
      providers: [
        { provide: AuthService, useValue: { userId: alice.id } },
        { provide: GameInstanceClientService, useValue: { currentGameInstanceId: null } },
        { provide: PartyClientService, useValue: { ...partyClientServiceStub, state } }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(PartyControlsComponent);
    fixture.componentRef.setInput("friends", [bob]);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain("Invite to party");
  });
});
