import { ComponentFixture, TestBed } from "@angular/core/testing";
import {
  campaignResultCommitRequest,
  completedCampaignObjectiveIds,
  ScoreScreenComponent
} from "./score-screen.component";
import { ScoreThroughTimeComponent } from "./chart/score-through-time.component";
import { ScoreThroughTimeTestingComponent } from "./chart/score-through-time.component.spec";
import { GameInstanceClientService } from "../../communicators/game-instance-client.service";
import { gameInstanceClientServiceStub } from "../../communicators/game-instance-client.service.stub";
import { provideRouter } from "@angular/router";
import { CampaignProgressService } from "../campaign/campaign-progress.service";
import { CampaignProgressServiceStub } from "../campaign/campaign-progress.service.stub";
import { CampaignProfileService } from "../campaign/campaign-profile.service";
import { CampaignProfileServiceStub } from "../campaign/campaign-profile.service.stub";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { ScoreSubmissionService } from "../../services/score-submission.service";
import { ProbableWaffleGameInstance, ProbableWaffleGameInstanceType } from "@fuzzy-waddle/probable-waffle-protocol";

describe("ScoreScreenComponent", () => {
  let component: ScoreScreenComponent;
  let fixture: ComponentFixture<ScoreScreenComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ScoreScreenComponent],
      providers: [
        provideRouter([]),
        { provide: GameInstanceClientService, useValue: gameInstanceClientServiceStub },
        { provide: CampaignProgressService, useValue: CampaignProgressServiceStub },
        { provide: CampaignProfileService, useValue: new CampaignProfileServiceStub() }
      ]
    })
      .overrideComponent(ScoreScreenComponent, {
        remove: {
          imports: [ScoreThroughTimeComponent]
        },
        add: {
          imports: [ScoreThroughTimeTestingComponent]
        }
      })
      .compileComponents();

    fixture = TestBed.createComponent(ScoreScreenComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("does not submit a local Skirmish observer result", async () => {
    const game = new ProbableWaffleGameInstance();
    game.gameInstanceMetadata.data.type = ProbableWaffleGameInstanceType.Skirmish;
    gameInstanceClientServiceStub.gameInstance = game;
    const session = jest
      .spyOn(TestBed.inject(AuthService), "session", "get")
      .mockReturnValue({ user: { id: "viewer" } } as never);
    const submit = jest.spyOn(TestBed.inject(ScoreSubmissionService), "submitScores");
    try {
      await component.ngOnInit();
      expect(submit).not.toHaveBeenCalled();
    } finally {
      gameInstanceClientServiceStub.gameInstance = undefined;
      session.mockRestore();
      submit.mockRestore();
    }
  });

  it("formats reward slugs into readable labels", () => {
    expect(component["formatRewardLabel"]("prologue-dreams_story")).toBe("Prologue Dreams Story");
  });

  it("projects completed campaign objectives into stable result order", () => {
    expect(
      completedCampaignObjectiveIds({
        objectives: {
          secondary: { status: "failed" },
          primary: { status: "completed" },
          optional: { status: "completed" }
        }
      } as never)
    ).toEqual(["optional", "primary"]);
  });

  it("projects the frozen progression revision, discoveries, and integrity into the commit request", () => {
    const request = campaignResultCommitRequest(
      {
        campaignId: "ashes-of-the-ancients",
        catalogVersion: 1,
        chapterId: "prologue",
        missionId: "dreams",
        missionRevision: 2,
        runId: "run-1"
      },
      {
        difficulty: { difficulty: "hard" },
        claimedRewardIds: ["story", "secret"],
        cinematics: {
          intro: { cinematicId: "intro", stage: "completed" },
          outro: { cinematicId: "outro", stage: "presenting" }
        },
        progression: { baseProfileRevision: 7 },
        rewardIntegrity: { eligibleForRewards: false, invalidationReasons: ["developer-command"] },
        objectives: {}
      } as never,
      "victory",
      false
    );

    expect(request).toMatchObject({
      missionRevision: 2,
      baseProfileRevision: 7,
      discoveredRewardIds: ["secret", "story"],
      seenCinematicIds: ["intro"],
      difficulty: "hard",
      integrity: { eligibleForRewards: false }
    });
  });
});
