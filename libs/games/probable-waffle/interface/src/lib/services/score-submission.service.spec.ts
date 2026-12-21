import { TestBed } from "@angular/core/testing";
import { provideHttpClient } from "@angular/common/http";
import { HttpTestingController, provideHttpClientTesting } from "@angular/common/http/testing";
import { environment } from "@fuzzy-waddle/environments/environment";
import {
  GameResultStatus,
  ProbableWaffleGameInstance,
  ProbableWaffleGameInstanceType,
  ProbableWafflePlayerType,
  type PlayerScoreData
} from "@fuzzy-waddle/probable-waffle-protocol";
import { ScoreSubmissionService } from "./score-submission.service";

describe("ScoreSubmissionService", () => {
  let service: ScoreSubmissionService;
  let httpTesting: HttpTestingController;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [provideHttpClient(), provideHttpClientTesting()]
    });
    service = TestBed.inject(ScoreSubmissionService);
    httpTesting = TestBed.inject(HttpTestingController);
  });

  afterEach(() => httpTesting.verify());

  it("submits a serializable score payload", () => {
    const response = { success: true, message: "stored" };
    service.submitScores("game-1", []).subscribe((value) => expect(value).toEqual(response));

    const request = httpTesting.expectOne(`${environment.api}api/probable-waffle/game-session/submit-scores`);
    expect(request.request.body).toEqual({
      gameInstanceId: "game-1",
      playerScores: [],
      snapshots: undefined
    });
    request.flush(response);
  });

  it("turns submission errors into a non-fatal result", () => {
    jest.spyOn(console, "error").mockImplementation();
    service
      .submitScores("game-1", [])
      .subscribe((value) => expect(value).toEqual({ success: false, message: "Failed to submit scores" }));

    httpTesting
      .expectOne(`${environment.api}api/probable-waffle/game-session/submit-scores`)
      .flush("failure", { status: 500, statusText: "Server Error" });
  });

  describe("shouldSubmitScores", () => {
    function buildGame(type: ProbableWaffleGameInstanceType): ProbableWaffleGameInstance {
      const game = new ProbableWaffleGameInstance();
      game.gameInstanceMetadata.data.type = type;
      game.players = [
        {
          playerNumber: 1,
          playerController: {
            data: {
              userId: "user-1",
              leftOrKilled: false,
              playerDefinition: { playerType: ProbableWafflePlayerType.Human }
            }
          }
        } as never
      ];
      return game;
    }

    const completeScores: PlayerScoreData[] = [
      {
        playerNumber: 1,
        playerName: "Alice",
        playerType: "Human",
        factionType: "humans",
        gameResult: GameResultStatus.Win,
        eliminated: false,
        finalScore: 500,
        metrics: {}
      }
    ];

    it.each([
      ProbableWaffleGameInstanceType.Skirmish,
      ProbableWaffleGameInstanceType.Campaign,
      ProbableWaffleGameInstanceType.Replay
    ])("rejects non-online game type %s", (type) => {
      expect(service.shouldSubmitScores(buildGame(type), "user-1", completeScores)).toBe(false);
    });

    it("rejects matches with Pending results", () => {
      const pending = [{ ...completeScores[0], gameResult: GameResultStatus.Pending }];
      expect(service.shouldSubmitScores(buildGame(ProbableWaffleGameInstanceType.Matchmaking), "user-1", pending)).toBe(
        false
      );
    });

    it("accepts finalized Matchmaking and SelfHosted matches for human participants", () => {
      expect(
        service.shouldSubmitScores(buildGame(ProbableWaffleGameInstanceType.Matchmaking), "user-1", completeScores)
      ).toBe(true);
      expect(
        service.shouldSubmitScores(buildGame(ProbableWaffleGameInstanceType.SelfHosted), "user-1", completeScores)
      ).toBe(true);
    });
  });
});
