import { ComponentFixture, TestBed } from "@angular/core/testing";
import { provideRouter } from "@angular/router";
import { LittleMuncherHillEnum, LittleMuncherScoreDto } from "@fuzzy-waddle/little-muncher-protocol";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { HighScoreComponent } from "./high-score.component";
import { HighScoreService } from "./high-score.service";

describe("HighScoreComponent", () => {
  let fixture: ComponentFixture<HighScoreComponent>;
  let host: HTMLElement;
  const highScoreService = { getScores: jest.fn<Promise<LittleMuncherScoreDto[]>, []>().mockResolvedValue([]) };
  const serverHealthService = {
    serverAvailable: true,
    checkHealth: jest.fn<Promise<void>, []>().mockResolvedValue(undefined)
  };

  beforeEach(async () => {
    jest.clearAllMocks();
    serverHealthService.serverAvailable = true;
    await TestBed.configureTestingModule({
      imports: [HighScoreComponent],
      providers: [
        provideRouter([]),
        { provide: HighScoreService, useValue: highScoreService },
        { provide: ServerHealthService, useValue: serverHealthService }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(HighScoreComponent);
    host = fixture.nativeElement;
  });

  async function render(): Promise<void> {
    fixture.detectChanges();
    await renderCompletedRequests();
  }

  async function renderCompletedRequests(): Promise<void> {
    await Promise.allSettled(serverHealthService.checkHealth.mock.results.map(({ value }) => value));
    await Promise.allSettled(highScoreService.getScores.mock.results.map(({ value }) => value));
    fixture.detectChanges();
  }

  it("checks server health and shows an empty successful leaderboard", async () => {
    await render();

    expect(serverHealthService.checkHealth).toHaveBeenCalledTimes(1);
    expect(highScoreService.getScores).toHaveBeenCalledTimes(1);
    expect(host.textContent).toContain("No scores posted yet");
    expect(host.textContent).not.toContain("Loading score data");
  });

  it("shows server unavailability after an unsuccessful health probe", async () => {
    serverHealthService.serverAvailable = false;

    await render();

    expect(highScoreService.getScores).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("Server unavailable");
    expect(host.textContent).not.toContain("Loading score data");
  });

  it("handles a rejected health check without trying to load scores", async () => {
    serverHealthService.checkHealth.mockRejectedValueOnce(new Error("Health check failed"));

    await render();

    expect(highScoreService.getScores).not.toHaveBeenCalled();
    expect(host.querySelector('[role="alert"]')?.textContent).toContain("Couldn’t load scores");
    expect(host.textContent).not.toContain("Loading score data");
  });

  it("lets a user retry after a score request fails", async () => {
    highScoreService.getScores
      .mockRejectedValueOnce(new Error("Gateway timed out"))
      .mockResolvedValueOnce([new LittleMuncherScoreDto(30, LittleMuncherHillEnum.Stefka, "Test player", "player-id")]);

    await render();

    expect(host.querySelector('[role="alert"]')?.textContent).toContain("Couldn’t load scores");
    expect(host.textContent).not.toContain("Loading score data");

    const retry = host.querySelector<HTMLButtonElement>(".leaderboard-empty button");
    expect(retry?.textContent).toContain("Try again");
    retry?.click();
    await renderCompletedRequests();

    expect(highScoreService.getScores).toHaveBeenCalledTimes(2);
    expect(host.querySelector(".leaderboard-card")?.textContent).toContain("Test player");
    expect(host.querySelector('[role="alert"]')).toBeNull();
  });
});
