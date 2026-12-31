import { signal } from "@angular/core";
import { TestBed } from "@angular/core/testing";
import { provideRouter, Router, withComponentInputBinding } from "@angular/router";
import { RouterTestingHarness } from "@angular/router/testing";
import { CORE_MUSIC_TRACKS, type MusicTrack } from "../../../music-track";
import { buildPortalRoutes } from "../../../portal-shell.routes";
import { MusicPlaybackService } from "../player/music-playback.service";
import { createMusicPlaybackServiceStub } from "../player/music-playback.service.stub";

describe("music track routes", () => {
  const activeTrack = signal<MusicTrack | null>(null);
  const playing = signal(false);
  const play = jest.fn((track: MusicTrack) => {
    activeTrack.set(track);
    playing.set(true);
  });
  const togglePlayback = jest.fn(() => playing.update((value) => !value));

  beforeEach(() => {
    jest.clearAllMocks();
    activeTrack.set(null);
    playing.set(false);
    TestBed.configureTestingModule({
      providers: [
        provideRouter(buildPortalRoutes({ gameRoutes: [] }), withComponentInputBinding()),
        {
          provide: MusicPlaybackService,
          useValue: {
            ...createMusicPlaybackServiceStub(),
            track: activeTrack.asReadonly(),
            isPlaying: playing.asReadonly(),
            play,
            togglePlayback
          }
        }
      ]
    });
  });

  it("loads the shareable page and keeps audio silent until the visitor presses Play", async () => {
    const harness = await RouterTestingHarness.create("/music/here-and-there");
    const page = harness.routeNativeElement;

    expect(page?.querySelector("h1")?.textContent).toBe("Here and There");
    expect(page?.querySelector("nav a")?.getAttribute("href")).toBe("/music");
    expect(page?.textContent).toContain("Music by Manca Krivec Habjan · Added");
    expect(page?.querySelector("time")?.getAttribute("datetime")).toBe("2023-06-18");
    expect(page?.querySelector(".track-stage")?.getAttribute("data-game")).toBe("fly-squasher");
    expect(page?.querySelector(".track-ambience")?.getAttribute("aria-hidden")).toBe("true");
    expect(play).not.toHaveBeenCalled();

    const player = page?.querySelector<HTMLButtonElement>(".track-play");
    player?.click();
    harness.detectChanges();
    expect(play).toHaveBeenCalledWith(CORE_MUSIC_TRACKS[0]);
    expect(player?.getAttribute("aria-label")).toBe("Pause Here and There");

    player?.click();
    harness.detectChanges();
    expect(togglePlayback).toHaveBeenCalledTimes(1);
    expect(player?.getAttribute("aria-label")).toBe("Play Here and There");
  });

  it("leaves an active song playing while browsing another track and switches only on Play", async () => {
    const harness = await RouterTestingHarness.create("/music/here-and-there");
    harness.routeNativeElement?.querySelector<HTMLButtonElement>(".track-play")?.click();
    expect(activeTrack()).toBe(CORE_MUSIC_TRACKS[0]);

    await harness.navigateByUrl("/music/its-an-adventure");
    expect(harness.routeNativeElement?.querySelector("h1")?.textContent).toBe("It's an Adventure");
    expect(harness.routeNativeElement?.querySelector(".track-stage")?.getAttribute("data-game")).toBe("little-muncher");
    expect(activeTrack()).toBe(CORE_MUSIC_TRACKS[0]);
    expect(playing()).toBe(true);
    expect(play).toHaveBeenCalledTimes(1);

    harness.routeNativeElement?.querySelector<HTMLButtonElement>(".track-play")?.click();
    expect(activeTrack()).toBe(CORE_MUSIC_TRACKS[1]);
  });

  it("opens track pages with the trailing slash used by static directory indexes", async () => {
    const harness = await RouterTestingHarness.create("/music/here-and-there/?source=share#track");
    expect(TestBed.inject(Router).url).toBe("/music/here-and-there?source=share#track");
    expect(harness.routeNativeElement?.querySelector("h1")?.textContent).toBe("Here and There");
    expect(play).not.toHaveBeenCalled();

    await harness.navigateByUrl("/music/");
    expect(TestBed.inject(Router).url).toBe("/music");
    expect(harness.routeNativeElement?.querySelector("h1")?.textContent).toBe("Music Library");
  });

  it("redirects unknown tracks to the music library", async () => {
    const harness = await RouterTestingHarness.create("/music/no-such-track");
    expect(TestBed.inject(Router).url).toBe("/music");
    expect(harness.routeNativeElement?.querySelector("h1")?.textContent).toBe("Music Library");
    expect(play).not.toHaveBeenCalled();
  });
});
