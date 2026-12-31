import { TestBed } from "@angular/core/testing";
import { Component, input } from "@angular/core";
import { provideRouter, Router } from "@angular/router";
import { BehaviorSubject, Subject } from "rxjs";
import type { Session } from "@supabase/supabase-js";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { CurrentUserProfileService } from "@fuzzy-waddle/platform-identity/client/profile-data/current-user-profile.service";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { ChatService } from "@fuzzy-waddle/platform-chat/client/data-access/chat.service";
import { HomeChatComponent } from "./home-chat.component";
import { ChatComponent } from "@fuzzy-waddle/platform-chat/client/components/chat.component";
import type { ChatMessage } from "@fuzzy-waddle/platform-chat";
import { ModerationAccessService } from "@fuzzy-waddle/platform-identity/client/profile-data/moderation-access.service";
import { moderationAccessServiceStub } from "@fuzzy-waddle/platform-identity/client/profile-data/moderation-access.service.stub";

@Component({ template: "" })
class LobbyRouteComponent {}

@Component({ selector: "fuzzy-waddle-chat", template: "" })
class ChatStub {
  readonly messageListener = input();
}

describe("HomeChatComponent", () => {
  it("keeps Chat closed by default, marks unread messages, and hides it during Market Below gameplay", async () => {
    const signedIn = { user: { id: "viewer" } } as Session;
    const sessionChanges = new BehaviorSubject<Session | null>(signedIn);
    const messages = new Subject<ChatMessage>();
    const getMessageListener = jest.fn().mockResolvedValue(messages);
    TestBed.configureTestingModule({
      imports: [HomeChatComponent],
      providers: [
        provideRouter([
          { path: "", component: LobbyRouteComponent },
          { path: "dungeon-crawler", component: LobbyRouteComponent }
        ]),
        { provide: AuthService, useValue: { userId: "viewer", session: signedIn, sessionChanges } },
        { provide: CurrentUserProfileService, useValue: { getCurrentUserProfile: async () => ({ isBanned: false }) } },
        { provide: ModerationAccessService, useValue: moderationAccessServiceStub },
        { provide: ServerHealthService, useValue: { serverAvailable: true } },
        { provide: ChatService, useValue: { getMessageListener } }
      ]
    }).overrideComponent(HomeChatComponent, { remove: { imports: [ChatComponent] }, add: { imports: [ChatStub] } });
    const fixture = TestBed.createComponent(HomeChatComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    await Promise.resolve();
    fixture.detectChanges();
    await fixture.whenStable();
    const toggle = fixture.nativeElement.querySelector(".chat-toggle") as HTMLButtonElement;
    expect(toggle.textContent).toContain("Chat");
    expect(toggle.getAttribute("aria-expanded")).toBe("false");
    expect(fixture.nativeElement.querySelector(".chat-panel")).toBeNull();
    expect(getMessageListener).toHaveBeenCalledTimes(1);
    messages.next({ userId: "another-player" } as ChatMessage);
    await fixture.whenStable();
    expect(toggle.textContent).toContain("1");
    expect(toggle.textContent).toContain("unread message");
    toggle.click();
    await fixture.whenStable();
    expect(toggle.getAttribute("aria-expanded")).toBe("true");
    expect(fixture.nativeElement.querySelector(".chat-panel")?.textContent).toContain("Global chat");
    sessionChanges.next({ ...signedIn, access_token: "refreshed" });
    await fixture.whenStable();
    expect(getMessageListener).toHaveBeenCalledTimes(1);
    sessionChanges.next({ ...signedIn, user: { ...signedIn.user, id: "another-viewer" } });
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector("button")?.getAttribute("aria-expanded")).toBe("false");
    expect(getMessageListener).toHaveBeenCalledTimes(2);

    (fixture.nativeElement.querySelector(".chat-toggle") as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector(".chat-panel")).not.toBeNull();

    await TestBed.inject(Router).navigateByUrl("/dungeon-crawler");
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector("button")).toBeNull();

    await TestBed.inject(Router).navigateByUrl("/");
    await fixture.whenStable();
    await Promise.resolve();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector(".chat-toggle")?.getAttribute("aria-expanded")).toBe("false");
    expect(fixture.nativeElement.querySelector(".chat-panel")).toBeNull();

    sessionChanges.next(null);
    await fixture.whenStable();
    expect(fixture.nativeElement.querySelector("button")).toBeNull();
  });
});
