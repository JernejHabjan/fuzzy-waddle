import { ComponentFixture, TestBed } from "@angular/core/testing";
import { DungeonCrawlerComponent } from "./dungeon-crawler.component";
import { GameContainerComponent } from "@fuzzy-waddle/platform-game-host/game-container/game-container.component";
import { By } from "@angular/platform-browser";

jest.mock("@fuzzy-waddle/dungeon-crawler-gameplay/game-config", () => ({
  dungeonCrawlerGameConfig: {}
}));

describe("DungeonCrawlerComponent", () => {
  let component: DungeonCrawlerComponent;
  let fixture: ComponentFixture<DungeonCrawlerComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [DungeonCrawlerComponent]
    }).compileComponents();

    fixture = TestBed.createComponent(DungeonCrawlerComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("uses the existing host with a resizable canvas and no automatic fullscreen", () => {
    const host = fixture.debugElement.query(By.directive(GameContainerComponent)).injector.get(GameContainerComponent);
    expect(host.fillParent()).toBe(true);
    expect(host.fullscreenOnInit()).toBe(false);
    expect(host.gameData()).toBeUndefined();
  });
});
