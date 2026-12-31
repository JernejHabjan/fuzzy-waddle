import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { MusicComponent } from "./music.component";
import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";
import { HomeNavTestingComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component.spec";
import { MusicPlaybackService } from "./player/music-playback.service";
import { createMusicPlaybackServiceStub } from "./player/music-playback.service.stub";
import { CORE_MUSIC_TRACKS, MUSIC_TRACKS } from "../../portal-shell.tokens";

describe("MusicComponent", () => {
  let component: MusicComponent;
  let fixture: ComponentFixture<MusicComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MusicComponent],
      providers: [provideRouter([]), { provide: MusicPlaybackService, useValue: createMusicPlaybackServiceStub() }]
    })
      .overrideComponent(MusicComponent, {
        remove: {
          imports: [HomeNavComponent]
        },
        add: {
          imports: [HomeNavTestingComponent]
        }
      })
      .compileComponents();

    fixture = TestBed.createComponent(MusicComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("renders the default core soundtrack lineup", () => {
    const items = fixture.nativeElement.querySelectorAll(".music-item");
    expect(items.length).toBe(CORE_MUSIC_TRACKS.length);
  });

  it("links track titles to their stable pages", () => {
    const host: HTMLElement = fixture.nativeElement;
    const hrefs = Array.from(host.querySelectorAll<HTMLAnchorElement>(".track-name")).map((link) =>
      link.getAttribute("href")
    );
    expect(hrefs).toEqual(["/music/here-and-there", "/music/its-an-adventure"]);
  });

  it("plays the selected track through the shared player", () => {
    const play = jest.spyOn(TestBed.inject(MusicPlaybackService), "play");
    const host: HTMLElement = fixture.nativeElement;
    host.querySelector<HTMLButtonElement>(".play-track")?.click();
    expect(play).toHaveBeenCalledWith(CORE_MUSIC_TRACKS[0]);
    expect(host.querySelector("audio")).toBeNull();
  });

  it("shows the composer and labels a repository date as added", () => {
    const track = (fixture.nativeElement as HTMLElement).querySelector(".music-item");
    expect(track?.textContent).toContain("Music by Manca Krivec Habjan · Added");
    expect(track?.querySelector("time")?.getAttribute("datetime")).toBe("2023-06-18");
  });

  it("renders tracks provided via MUSIC_TRACKS", async () => {
    TestBed.resetTestingModule();
    await TestBed.configureTestingModule({
      imports: [MusicComponent],
      providers: [
        provideRouter([]),
        {
          provide: MUSIC_TRACKS,
          useValue: [
            {
              slug: "custom-track",
              name: "Custom Track",
              game: "Custom Game",
              note: "Test note",
              path: "assets/test.mp3"
            }
          ]
        }
      ]
    })
      .overrideComponent(MusicComponent, {
        remove: { imports: [HomeNavComponent] },
        add: { imports: [HomeNavTestingComponent] }
      })
      .compileComponents();

    const customFixture = TestBed.createComponent(MusicComponent);
    customFixture.detectChanges();
    expect(customFixture.nativeElement.textContent).toContain("Custom Track");
  });
});
