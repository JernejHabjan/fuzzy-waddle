import { TestBed } from "@angular/core/testing";
import { Component } from "@angular/core";
import { provideRouter, Router } from "@angular/router";
import { BehaviorSubject, EMPTY } from "rxjs";
import type { Session } from "@supabase/supabase-js";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { CurrentUserProfileService } from "@fuzzy-waddle/platform-identity/client/profile-data/current-user-profile.service";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { ChatService } from "@fuzzy-waddle/platform-chat/client/data-access/chat.service";
import { ChatFloatComponent } from "./chat-float.component";

@Component({ template: "" })
class LobbyRouteComponent {}

describe("ChatFloatComponent", () => {
  it("offers Global chat away from rooms and hides it on sign-out or lobby entry", async () => {
    const signedIn = { user: { id: "viewer" } } as Session;
    const sessionChanges = new BehaviorSubject<Session | null>(signedIn);
    const getMessageListener = jest.fn().mockResolvedValue(EMPTY);
    TestBed.configureTestingModule({
      imports: [ChatFloatComponent],
      providers: [
        provideRouter([{ path: "aota/lobby", component: LobbyRouteComponent }]),
        { provide: AuthService, useValue: { userId: "viewer", session: signedIn, sessionChanges } },
        { provide: CurrentUserProfileService, useValue: { getCurrentUserProfile: async () => ({ isBanned: false }) } },
        { provide: ServerHealthService, useValue: { serverAvailable: true } },
        { provide: ChatService, useValue: { getMessageListener } }
      ]
    });
    const fixture = TestBed.createComponent(ChatFloatComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await Promise.resolve();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain("Global chat");
    expect(getMessageListener).toHaveBeenCalledTimes(1);
    sessionChanges.next({ ...signedIn, access_token: "refreshed" });
    await fixture.whenStable();
    expect(getMessageListener).toHaveBeenCalledTimes(1);
    sessionChanges.next({ ...signedIn, user: { ...signedIn.user, id: "another-viewer" } });
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector("button")?.getAttribute("aria-expanded")).toBe("false");
    expect(getMessageListener).toHaveBeenCalledTimes(2);

    await TestBed.inject(Router).navigateByUrl("/aota/lobby");
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector("button")).toBeNull();

    sessionChanges.next(null);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector("button")).toBeNull();
  });
});
