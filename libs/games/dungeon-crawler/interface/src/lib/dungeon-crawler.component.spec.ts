import { ComponentFixture, TestBed } from "@angular/core/testing";
import { DungeonCrawlerComponent } from "./dungeon-crawler.component";
import { GameContainerComponent } from "@fuzzy-waddle/platform-game-host/game-container/game-container.component";
import { By } from "@angular/platform-browser";
import { provideRouter } from "@angular/router";

jest.mock("@fuzzy-waddle/dungeon-crawler-gameplay/game-config", () => ({
  dungeonCrawlerGameConfig: {}
}));

function setViewportSize(width: number, height: number): void {
  Object.defineProperty(window, "innerWidth", { value: width, configurable: true });
  Object.defineProperty(window, "innerHeight", { value: height, configurable: true });
  window.dispatchEvent(new Event("resize"));
}

describe("DungeonCrawlerComponent", () => {
  let component: DungeonCrawlerComponent;
  let fixture: ComponentFixture<DungeonCrawlerComponent>;

  beforeEach(async () => {
    setViewportSize(1024, 768);
    await TestBed.configureTestingModule({
      imports: [DungeonCrawlerComponent],
      providers: [provideRouter([])]
    }).compileComponents();

    fixture = TestBed.createComponent(DungeonCrawlerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    fixture.destroy();
    setViewportSize(1024, 768);
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("offers a direct game navigation link even on direct entry", () => {
    const back = (fixture.nativeElement as HTMLElement).querySelector(".dc-navigation a");
    expect(back?.textContent?.trim()).toBe("Back to games");
    expect(back?.getAttribute("href")).toBe("/");
  });

  it("uses the existing host with a resizable canvas and no automatic fullscreen", () => {
    const host = fixture.debugElement.query(By.directive(GameContainerComponent)).injector.get(GameContainerComponent);
    expect(host.fillParent()).toBe(true);
    expect(host.fullscreenOnInit()).toBe(false);
    expect(host.gameData()).toBeUndefined();
  });

  it("prompts mobile portrait users to rotate to landscape and hides once rotated or dismissed", () => {
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector(".dc-rotate-prompt")).toBeNull();

    setViewportSize(390, 844);
    fixture.detectChanges();
    expect(root.querySelector(".dc-rotate-prompt")?.textContent).toContain("Rotate to landscape");

    root.querySelector<HTMLButtonElement>(".dc-rotate-dismiss")?.click();
    fixture.detectChanges();
    expect(root.querySelector(".dc-rotate-prompt")).toBeNull();

    setViewportSize(844, 390);
    fixture.detectChanges();
    setViewportSize(390, 844);
    fixture.detectChanges();
    expect(root.querySelector(".dc-rotate-prompt")).not.toBeNull();

    setViewportSize(844, 390);
    fixture.detectChanges();
    expect(root.querySelector(".dc-rotate-prompt")).toBeNull();
  });
});
