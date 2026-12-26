import { Component, provideZonelessChangeDetection } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { SwRefreshComponent } from "@fuzzy-waddle/platform-game-host/angular/components/sw-refresh/sw-refresh.component";
import { SwRefreshTestingComponent } from "@fuzzy-waddle/platform-game-host/angular/components/sw-refresh/sw-refresh.component.spec";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { serverHealthServiceStub } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service.stub";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { authServiceStub } from "@fuzzy-waddle/platform-identity/client/auth/auth.service.stub";
import { PortalShellComponent } from "./portal-shell.component";

@Component({
  imports: [PortalShellComponent],
  template: `<fuzzy-waddle-portal-shell><div class="slot-marker">slot</div></fuzzy-waddle-portal-shell>`
})
class PortalShellHostComponent {}

describe("PortalShellComponent", () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PortalShellHostComponent, PortalShellComponent, SwRefreshTestingComponent],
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

  it("renders the shell router outlet and projects extra overlay content", async () => {
    const fixture = TestBed.createComponent(PortalShellHostComponent);
    await fixture.whenStable();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector("main router-outlet")).not.toBeNull();
    expect(host.querySelector(".slot-marker")?.textContent).toBe("slot");
  });
});
