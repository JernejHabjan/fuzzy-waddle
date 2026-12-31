import { ComponentFixture, TestBed } from "@angular/core/testing";
import { DungeonCrawlerComponent } from "./dungeon-crawler.component";
import { GameContainerComponent } from "@fuzzy-waddle/platform-game-host/game-container/game-container.component";
import { By } from "@angular/platform-browser";
import { Router, provideRouter } from "@angular/router";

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

  it("navigates back to the game catalog when the menu emits market-exit without rendering a top bar", () => {
    const router = TestBed.inject(Router);
    const navigateSpy = jest.spyOn(router, "navigateByUrl").mockResolvedValue(true);
    const root = fixture.nativeElement as HTMLElement;
    expect(root.querySelector(".dc-navigation")).toBeNull();

    root.querySelector("fuzzy-waddle-game-container")?.dispatchEvent(new CustomEvent("market-exit", { bubbles: true }));
    expect(navigateSpy).toHaveBeenCalledWith("/");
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
