import { Component, provideZonelessChangeDetection } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter, Router } from "@angular/router";
import { SwRefreshComponent } from "@fuzzy-waddle/platform-game-host/angular/components/sw-refresh/sw-refresh.component";
import { SwRefreshTestingComponent } from "@fuzzy-waddle/platform-game-host/angular/components/sw-refresh/sw-refresh.component.spec";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { serverHealthServiceStub } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service.stub";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { authServiceStub } from "@fuzzy-waddle/platform-identity/client/auth/auth.service.stub";
import { MusicPlaybackService } from "./home/music/player/music-playback.service";
import { CORE_MUSIC_TRACKS } from "./music-track";
import { PortalShellComponent } from "./portal-shell.component";

@Component({
  imports: [PortalShellComponent],
  template: `<fuzzy-waddle-portal-shell><div class="slot-marker">slot</div></fuzzy-waddle-portal-shell>`
})
class PortalShellHostComponent {}

@Component({ template: "<p>Other route</p>" })
class OtherRouteComponent {}

describe("PortalShellComponent", () => {
  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [PortalShellHostComponent, PortalShellComponent, SwRefreshTestingComponent],
      providers: [
        provideZonelessChangeDetection(),
        provideRouter([{ path: "other", component: OtherRouteComponent }]),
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

  it("keeps the active media element playing across router outlet changes", async () => {
    jest.spyOn(HTMLMediaElement.prototype, "play").mockResolvedValue(undefined);
    jest.spyOn(HTMLMediaElement.prototype, "pause").mockImplementation(() => undefined);
    jest.spyOn(HTMLMediaElement.prototype, "load").mockImplementation(() => undefined);
    try {
      const fixture = TestBed.createComponent(PortalShellHostComponent);
      const host: HTMLElement = fixture.nativeElement;
      const playback = TestBed.inject(MusicPlaybackService);
      fixture.detectChanges();

      const firstTrack = CORE_MUSIC_TRACKS[0];
      if (!firstTrack) throw new Error("Missing test soundtrack");
      playback.play(firstTrack);
      await fixture.whenStable();
      expect(host.querySelector("aside audio")).toBe(playback.audio);

      await TestBed.inject(Router).navigateByUrl("/other");
      expect(host.querySelector("main")?.textContent).toContain("Other route");
      expect(host.querySelector("aside audio")).toBe(playback.audio);
      expect(playback.track()).toBe(firstTrack);
      expect(playback.audio.play).toHaveBeenCalledTimes(1);
      expect(playback.audio.pause).not.toHaveBeenCalled();
    } finally {
      TestBed.resetTestingModule();
      jest.restoreAllMocks();
    }
  });

  it("renders the shell router outlet and projects extra overlay content", async () => {
    const fixture = TestBed.createComponent(PortalShellHostComponent);
    await fixture.whenStable();

    const host: HTMLElement = fixture.nativeElement;
    expect(host.querySelector("main router-outlet")).not.toBeNull();
    expect(host.querySelector(".slot-marker")?.textContent).toBe("slot");
  });
});
