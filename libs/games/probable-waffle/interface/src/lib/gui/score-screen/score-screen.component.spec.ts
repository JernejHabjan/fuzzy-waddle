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
import { GameSaveService } from "../../services/game-save/game-save.service";
import { GameSaveServiceStub } from "../../services/game-save/game-save.service.stub";
import {
  GAME_SAVE_FORMAT_VERSION,
  GameSaveKind,
  type GameSaveRecord,
  GameSaveScope,
  GameSaveSyncState,
  ProbableWaffleGameInstance,
  ProbableWaffleGameInstanceType,
  ProbableWaffleLevels,
  SKIRMISH_REPLAY_COMPATIBILITY,
  SKIRMISH_REPLAY_FORMAT
} from "@fuzzy-waddle/probable-waffle-protocol";

describe("ScoreScreenComponent", () => {
  let component: ScoreScreenComponent;
  let fixture: ComponentFixture<ScoreScreenComponent>;
  let gameSaveService: GameSaveServiceStub;

  beforeEach(async () => {
    gameSaveService = new GameSaveServiceStub();
    await TestBed.configureTestingModule({
      imports: [ScoreScreenComponent],
      providers: [
        provideRouter([]),
        { provide: GameInstanceClientService, useValue: gameInstanceClientServiceStub },
        { provide: CampaignProgressService, useValue: CampaignProgressServiceStub },
        { provide: CampaignProfileService, useValue: new CampaignProfileServiceStub() },
        { provide: GameSaveService, useValue: gameSaveService }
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

  it("shows View Replay when a matching Skirmish replay becomes available and launches it", async () => {
    const game = new ProbableWaffleGameInstance();
    game.gameInstanceMetadata.data.type = ProbableWaffleGameInstanceType.Skirmish;
    game.gameInstanceMetadata.data.gameInstanceId = "skirmish-match-1";
    game.gameInstanceMetadata.data.rndSeed = 12345;
    gameInstanceClientServiceStub.gameInstance = game;

    const mapId = Object.values(ProbableWaffleLevels)[0]!.id;
    const replayData = structuredClone(game.data);
    replayData.gameModeData = { map: mapId } as never;
    const replayInstance = new ProbableWaffleGameInstance(replayData);
    replayInstance.gameInstanceMetadata.data.type = ProbableWaffleGameInstanceType.Replay;
    replayInstance.gameInstanceMetadata.data.startOptions = {
      ...replayInstance.gameInstanceMetadata.data.startOptions,
      replayData: {
        version: SKIRMISH_REPLAY_FORMAT,
        compatibilityVersion: SKIRMISH_REPLAY_COMPATIBILITY,
        seed: replayInstance.gameInstanceMetadata.data.rndSeed,
        mapId,
        endTick: 120,
        players: [],
        commands: [],
        commandOutcomes: [],
        debugData: { tickDigests: [], desyncDiagnostics: [] }
      }
    };
    const replayRecord: GameSaveRecord = {
      id: "replay-1",
      formatVersion: GAME_SAVE_FORMAT_VERSION,
      scope: GameSaveScope.Skirmish,
      kind: GameSaveKind.Archive,
      name: "Skirmish Replay",
      createdAt: "2026-01-01T00:00:00.000Z",
      updatedAt: "2026-01-01T00:00:00.000Z",
      revision: 1,
      syncState: GameSaveSyncState.Local,
      gameInstanceData: replayInstance.data
    };
    const leaveSpy = jest.spyOn(gameInstanceClientServiceStub, "leaveScoreScreen").mockResolvedValue();
    const startReplaySpy = jest.spyOn(gameInstanceClientServiceStub, "startReplay").mockResolvedValue();

    try {
      fixture.destroy();
      const replayFixture = TestBed.createComponent(ScoreScreenComponent);
      replayFixture.detectChanges();
      await replayFixture.whenStable();
      expect(replayFixture.nativeElement.textContent).not.toContain("View Replay");

      gameSaveService.savedSubject.next(replayRecord);
      replayFixture.detectChanges();
      const button = Array.from(
        replayFixture.nativeElement.querySelectorAll("button") as NodeListOf<HTMLButtonElement>
      ).find((candidate) => candidate.textContent?.trim() === "View Replay");
      expect(button).toBeDefined();

      button?.click();
      await Promise.resolve();
      await Promise.resolve();
      expect(leaveSpy).toHaveBeenCalledWith(false);
      expect(startReplaySpy).toHaveBeenCalledWith(replayRecord.gameInstanceData);
      replayFixture.destroy();
    } finally {
      gameInstanceClientServiceStub.gameInstance = undefined;
      leaveSpy.mockRestore();
      startReplaySpy.mockRestore();
    }
  });
});
