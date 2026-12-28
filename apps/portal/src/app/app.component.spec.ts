import { Component, provideZonelessChangeDetection } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { AppComponent } from "./app.component";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { serverHealthServiceStub } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service.stub";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { authServiceStub } from "@fuzzy-waddle/platform-identity/client/auth/auth.service.stub";
import { SwRefreshTestingComponent } from "@fuzzy-waddle/platform-game-host/angular/components/sw-refresh/sw-refresh.component.spec";
import { SwRefreshComponent } from "@fuzzy-waddle/platform-game-host/angular/components/sw-refresh/sw-refresh.component";
import { PortalShellComponent } from "@fuzzy-waddle/platform-portal-shell";
import { PartyInviteToastsComponent } from "@fuzzy-waddle/probable-waffle-interface/social/party-invite-toasts.component";
import { FriendsService } from "./social/friends.service";
import { friendsServiceStub } from "./social/friends.service.stub";

@Component({ selector: "probable-waffle-party-invite-toasts", template: "" })
class PartyInviteToastsStub {}

describe("AppComponent", () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent, SwRefreshTestingComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: FriendsService, useValue: friendsServiceStub },
        {
          provide: ServerHealthService,
          useValue: serverHealthServiceStub
        },
        {
          provide: AuthService,
          useValue: authServiceStub
        }
      ]
    })
      .overrideComponent(PortalShellComponent, {
        remove: {
          imports: [SwRefreshComponent]
        },
        add: {
          imports: [SwRefreshTestingComponent]
        }
      })
      .overrideComponent(AppComponent, {
        remove: {
          imports: [PartyInviteToastsComponent]
        },
        add: {
          imports: [PartyInviteToastsStub]
        }
      })
      .compileComponents();
  });

  it("renders the portal shell with zoneless change detection", async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await fixture.whenStable();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector("main router-outlet")).not.toBeNull();
  });
});
