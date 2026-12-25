import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { asSocialUserId, type PartySnapshot } from "@fuzzy-waddle/platform-identity";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { GameInstanceClientService } from "../communicators/game-instance-client.service";
import { PartyClientService } from "./party-client.service";
import { partyClientServiceStub } from "./party-client.service.stub";
import { PartyInviteToastsComponent } from "./party-invite-toasts.component";

describe("PartyInviteToastsComponent", () => {
  it("shows a party invitation popup with accept and decline actions", async () => {
    const command = jest.fn().mockResolvedValue(undefined);
    const state = signal<PartySnapshot | null>({
      party: null,
      invitations: [
        {
          id: "inv-1",
          partyId: "party-1",
          inviter: {
            id: asSocialUserId("alice"),
            username: "alice",
            displayName: "Alice",
            avatarUrl: null
          },
          expiresAt: new Date(Date.now() + 60_000).toISOString()
        }
      ]
    });

    await TestBed.configureTestingModule({
      imports: [PartyInviteToastsComponent],
      providers: [
        { provide: AuthService, useValue: { userId: "bob" } },
        { provide: GameInstanceClientService, useValue: { currentGameInstanceId: null } },
        { provide: PartyClientService, useValue: { ...partyClientServiceStub, state, command } }
      ]
    }).compileComponents();

    const fixture = TestBed.createComponent(PartyInviteToastsComponent);
    fixture.detectChanges();

    const buttons: HTMLButtonElement[] = Array.from(fixture.nativeElement.querySelectorAll("button"));
    expect(fixture.nativeElement.textContent).toContain("Alice invited you to a party.");
    buttons.find((b) => b.textContent?.includes("Accept"))?.click();
    expect(command).toHaveBeenCalledWith({ action: "accept", invitationId: "inv-1" });
    await fixture.whenStable();
    buttons.find((b) => b.textContent?.includes("Decline"))?.click();
    expect(command).toHaveBeenCalledWith({ action: "decline", invitationId: "inv-1" });
  });

  it("notifies members on join, leave, leadership transfer, and disband", () => {
    const alice = { id: asSocialUserId("alice"), username: "alice", displayName: "Alice", avatarUrl: null };
    const bob = { id: asSocialUserId("bob"), username: "bob", displayName: "Bob", avatarUrl: null };
    const state = signal<PartySnapshot | null>({
      party: { id: "party-1", leaderId: alice.id, revision: 1, members: [alice] },
      invitations: []
    });

    TestBed.configureTestingModule({
      imports: [PartyInviteToastsComponent],
      providers: [
        { provide: AuthService, useValue: { userId: alice.id } },
        { provide: GameInstanceClientService, useValue: { currentGameInstanceId: null } },
        { provide: PartyClientService, useValue: { ...partyClientServiceStub, state } }
      ]
    });

    const fixture = TestBed.createComponent(PartyInviteToastsComponent);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain("joined your party");

    state.set({
      party: { id: "party-1", leaderId: alice.id, revision: 2, members: [alice, bob] },
      invitations: []
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Bob joined your party.");

    state.set({
      party: { id: "party-1", leaderId: bob.id, revision: 3, members: [alice, bob] },
      invitations: []
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Bob is now the party leader.");

    state.set({
      party: { id: "party-1", leaderId: alice.id, revision: 4, members: [alice] },
      invitations: []
    });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Bob left the party.");
    expect(fixture.nativeElement.textContent).toContain("You are now the party leader.");

    state.set({ party: null, invitations: [] });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Your party was disbanded or you are no longer in it.");
  });

  it("clears notices without firing a disband toast when signing out", () => {
    const alice = { id: asSocialUserId("alice"), username: "alice", displayName: "Alice", avatarUrl: null };
    const state = signal<PartySnapshot | null>({
      party: { id: "party-1", leaderId: alice.id, revision: 1, members: [alice] },
      invitations: []
    });

    TestBed.configureTestingModule({
      imports: [PartyInviteToastsComponent],
      providers: [
        { provide: AuthService, useValue: { userId: alice.id } },
        { provide: GameInstanceClientService, useValue: { currentGameInstanceId: null } },
        { provide: PartyClientService, useValue: { ...partyClientServiceStub, state } }
      ]
    });

    const fixture = TestBed.createComponent(PartyInviteToastsComponent);
    fixture.detectChanges();

    state.set(null);
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).not.toContain("disbanded");
  });
});
