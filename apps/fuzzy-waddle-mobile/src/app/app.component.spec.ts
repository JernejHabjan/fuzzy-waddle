import { provideZonelessChangeDetection } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { SwRefreshComponent } from "@fuzzy-waddle/platform-game-host/angular/components/sw-refresh/sw-refresh.component";
import { SwRefreshTestingComponent } from "@fuzzy-waddle/platform-game-host/angular/components/sw-refresh/sw-refresh.component.spec";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { serverHealthServiceStub } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service.stub";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { authServiceStub } from "@fuzzy-waddle/platform-identity/client/auth/auth.service.stub";
import { PortalShellComponent } from "@fuzzy-waddle/platform-portal-shell";
import { AppComponent } from "./app.component";

describe("Mobile AppComponent", () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [AppComponent, SwRefreshTestingComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([]),
        { provide: ServerHealthService, useValue: serverHealthServiceStub },
        { provide: AuthService, useValue: authServiceStub }
      ]
    })
      .overrideComponent(PortalShellComponent, {
        remove: { imports: [SwRefreshComponent] },
        add: { imports: [SwRefreshTestingComponent] }
      })
      .compileComponents();
  });

  it("renders the portal shell without chat float or party toasts", async () => {
    const fixture = TestBed.createComponent(AppComponent);
    await fixture.whenStable();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector("main router-outlet")).not.toBeNull();
    expect(host.querySelector("fuzzy-waddle-chat-float")).toBeNull();
    expect(host.querySelector("probable-waffle-party-invite-toasts")).toBeNull();
  });
});
