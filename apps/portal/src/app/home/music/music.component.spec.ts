import { ComponentFixture, TestBed } from "@angular/core/testing";
import { MusicComponent } from "./music.component";
import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";
import { HomeNavTestingComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component.spec";

describe("MusicComponent", () => {
  let component: MusicComponent;
  let fixture: ComponentFixture<MusicComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [MusicComponent]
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

  it("offers the original Winter Tale and its chiptune preview as separate tracks", () => {
    const page: HTMLElement = fixture.nativeElement;
    const tracks = Array.from(page.querySelectorAll(".music-item")).map((track) => ({
      name: track.querySelector(".track-name")?.textContent?.trim(),
      path: track.querySelector("audio[controls] source")?.getAttribute("src")
    }));

    expect(tracks).toEqual(
      expect.arrayContaining([
        { name: "Winter Tale", path: "assets/probable-waffle/ost/skaduwee/winter-tale.mp3" },
        {
          name: "Winter Tale (Chiptune Preview)",
          path: "assets/probable-waffle/ost/skaduwee/winter-tale-chiptune-preview.mp3"
        }
      ])
    );
  });
});
