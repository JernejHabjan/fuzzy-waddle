import {
  Component,
  computed,
  HostListener,
  inject,
  signal,
  type OnDestroy,
  type OnInit,
  ChangeDetectionStrategy
} from "@angular/core";
import { ScoreTableComponent } from "./table/score-table.component";
import { ScoreThroughTimeComponent } from "./chart/score-through-time.component";
import { GameInstanceClientService } from "../../communicators/game-instance-client.service";
import { ScoreDataService } from "../../services/score-data.service";
import { ScoreSubmissionService } from "../../services/score-submission.service";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import {
  CampaignMissionOutcome,
  type CampaignMissionRuntimeState,
  type CampaignGameContext,
  type CampaignVictoryCommitRequest,
  GameResultStatus,
  type GameScoreSnapshotDto,
  ProbableWaffleLevels,
  ProbableWafflePlayerType,
  ProbableWaffleGameInstanceType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { CampaignProgressService } from "../campaign/campaign-progress.service";
import { CampaignProfileService } from "../campaign/campaign-profile.service";
import { Router } from "@angular/router";

type OutcomeVariant = "victory" | "defeat" | "tie" | "quit" | "neutral";
type SubmissionStatus = "idle" | "submitting" | "submitted" | "failed";

@Component({
  imports: [ScoreTableComponent, ScoreThroughTimeComponent],
  templateUrl: "./score-screen.component.html",
  changeDetection: ChangeDetectionStrategy.Eager,
  styleUrls: ["./score-screen.component.scss"]
})
export class ScoreScreenComponent implements OnInit, OnDestroy {
  protected activeTab: string = "scoreTable";
  private readonly gameInstanceClientService = inject(GameInstanceClientService);
  private readonly scoreDataService = inject(ScoreDataService);
  private readonly scoreSubmissionService = inject(ScoreSubmissionService);
  private readonly authService = inject(AuthService);
  private readonly campaignProgressService = inject(CampaignProgressService);
  private readonly campaignProfileService = inject(CampaignProfileService);
  private readonly router = inject(Router);
  private destroyed = false;

  protected campaignContext?: CampaignGameContext;
  protected isSkirmish = false;
  protected mapName = "";
  protected gameTypeName = "";
  protected durationLabel = "";
  protected playerCount = 0;
  protected outcomeTitle = "Score Screen";
  protected outcomeVariant: OutcomeVariant = "neutral";
  protected readonly submissionStatus = signal<SubmissionStatus>("idle");

  protected readonly rewardResult = this.campaignProfileService.lastCommitResult;
  protected readonly missionMastery = computed(() =>
    this.campaignContext
      ? this.campaignProfileService.profile().missionMastery[this.campaignContext.missionId]
      : undefined
  );

  protected get currentPlayerNumber(): number | undefined {
    return this.gameInstanceClientService.currentPlayerNumber;
  }

  protected get gameInstanceId(): string | undefined {
    return this.gameInstanceClientService.gameInstance?.gameInstanceMetadata.data.gameInstanceId;
  }

  protected changeTab = (tab: string) => {
    this.activeTab = tab;
  };

  protected leave = async () => {
    await this.gameInstanceClientService.leaveScoreScreen();
  };

  protected returnToSkirmish = async () => {
    await this.gameInstanceClientService.leaveScoreScreen(false);
    await this.router.navigate(["/aota/skirmish"]);
  };

  /**
   * Initializes the score view from the completed game/campaign outcome and coordinates the asynchronous save, replay, and navigation affordances.
   * It keeps presentation decisions local while relying on the game state and campaign services as authorities.
   */
  async ngOnInit() {
    const gameInstance = this.gameInstanceClientService.gameInstance;
    if (!gameInstance) return;

    const playerScores = this.scoreDataService.getAllPlayerScores();
    const gameType = gameInstance.gameInstanceMetadata.data.type;
    const currentUser = this.authService.session?.user;
    const isSpectator = currentUser ? gameInstance.isSpectator(currentUser.id) : false;

    this.isSkirmish = gameType === ProbableWaffleGameInstanceType.Skirmish;
    this.playerCount = playerScores.length;
    this.mapName = this.resolveMapName(gameInstance.gameMode?.data?.map);
    this.gameTypeName = this.resolveGameTypeName(gameType);
    this.durationLabel = this.resolveDurationLabel();

    const currentPlayerScore = playerScores.find(
      (score) => score.playerNumber === this.gameInstanceClientService.currentPlayerNumber
    );
    this.resolveOutcomeBanner(currentPlayerScore?.gameResult, isSpectator);

    const campaignContext = gameInstance.gameInstanceMetadata.data.campaignContext;
    if (campaignContext) {
      this.campaignContext = campaignContext;
      const campaignState = gameInstance.gameState?.data.campaignMission;
      const playerResult = currentPlayerScore?.gameResult;
      const outcome =
        playerResult === GameResultStatus.Win
          ? CampaignMissionOutcome.Victory
          : playerResult === GameResultStatus.Quit
            ? CampaignMissionOutcome.Abandoned
            : CampaignMissionOutcome.Defeat;
      await this.campaignProgressService.recordResult(
        campaignResultCommitRequest(
          campaignContext,
          campaignState,
          outcome,
          gameType === ProbableWaffleGameInstanceType.Replay
        )
      );
    }

    const gameInstanceId = gameInstance.gameInstanceMetadata.data.gameInstanceId;
    if (!gameInstanceId || !currentUser) {
      return;
    }

    if (!this.scoreSubmissionService.shouldSubmitScores(gameInstance, currentUser.id, playerScores)) {
      return;
    }

    const humanPlayerCount = gameInstance.players.filter(
      (p) => p.playerController.data.playerDefinition?.playerType === ProbableWafflePlayerType.Human
    ).length;

    const rawSnapshots = gameInstance.gameState?.data?.scoreSnapshots ?? [];
    const snapshots: GameScoreSnapshotDto[] = rawSnapshots.map((s) => ({
      timestamp: s.timestamp,
      playerScores: Array.from(s.playerScores.entries()).map(([playerNumber, ps]) => ({
        playerNumber,
        ...ps
      }))
    }));

    this.submissionStatus.set("submitting");
    // Do not unsubscribe on destroy so clicking Leave does not abort an in-flight score submission.
    this.scoreSubmissionService
      .submitScores(
        gameInstanceId,
        playerScores,
        {
          gameType: String(gameType),
          mapId: gameInstance.gameMode?.data?.map,
          humanPlayerCount
        },
        snapshots
      )
      .subscribe({
        next: (result) => {
          if (this.destroyed) return;
          this.submissionStatus.set(result.success ? "submitted" : "failed");
        },
        error: () => {
          if (this.destroyed) return;
          this.submissionStatus.set("failed");
        }
      });
  }

  protected formatRewardLabel(rewardId: string): string {
    return rewardId
      .split(/[-_]+/)
      .filter(Boolean)
      .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
      .join(" ");
  }

  protected async returnToCampaign(replayMission: boolean): Promise<void> {
    const context = this.campaignContext;
    await this.gameInstanceClientService.leaveScoreScreen(false);
    await this.router.navigate(
      context && replayMission ? ["/aota/campaign", context.chapterId, context.missionId] : ["/aota/campaign"]
    );
  }

  @HostListener("window:beforeunload")
  async onBeforeUnload() {
    // Best-effort score-screen exit. This should remove only the current player
    // from the finished match, not force-stop the session for other viewers.
    await this.gameInstanceClientService.leaveScoreScreen(false);
  }

  async ngOnDestroy() {
    this.destroyed = true;
  }

  private resolveOutcomeBanner(result: GameResultStatus | undefined, isSpectator: boolean): void {
    if (isSpectator) {
      this.outcomeTitle = "Match Summary";
      this.outcomeVariant = "neutral";
      return;
    }
    switch (result) {
      case GameResultStatus.Win:
        this.outcomeTitle = "Victory";
        this.outcomeVariant = "victory";
        break;
      case GameResultStatus.Loss:
        this.outcomeTitle = "Defeat";
        this.outcomeVariant = "defeat";
        break;
      case GameResultStatus.Tie:
        this.outcomeTitle = "Draw";
        this.outcomeVariant = "tie";
        break;
      case GameResultStatus.Quit:
        this.outcomeTitle = "Match Left";
        this.outcomeVariant = "quit";
        break;
      default:
        this.outcomeTitle = "Score Screen";
        this.outcomeVariant = "neutral";
        break;
    }
  }

  private resolveMapName(mapId: number | undefined): string {
    if (mapId === undefined) return "";
    const level = Object.values(ProbableWaffleLevels).find((l) => l.id === mapId);
    return level?.name ?? "";
  }

  private resolveGameTypeName(gameType: ProbableWaffleGameInstanceType): string {
    const typeNames: Partial<Record<ProbableWaffleGameInstanceType, string>> = {
      [ProbableWaffleGameInstanceType.Matchmaking]: "Matchmaking",
      [ProbableWaffleGameInstanceType.SelfHosted]: "Custom Game",
      [ProbableWaffleGameInstanceType.Skirmish]: "Skirmish",
      [ProbableWaffleGameInstanceType.Campaign]: "Campaign",
      [ProbableWaffleGameInstanceType.InstantGame]: "Instant Game",
      [ProbableWaffleGameInstanceType.Replay]: "Replay"
    };
    return typeNames[gameType] ?? String(gameType);
  }

  private resolveDurationLabel(): string {
    const snapshots = this.scoreDataService.getScoreSnapshots();
    let durationMs = 0;
    if (snapshots.length >= 2) {
      durationMs = Math.max(0, snapshots[snapshots.length - 1]!.timestamp - snapshots[0]!.timestamp);
    } else if (snapshots.length === 1) {
      durationMs = Math.max(0, snapshots[0]!.timestamp);
    } else {
      const simTick = this.gameInstanceClientService.gameInstance?.gameState?.data?.simulationTick;
      if (typeof simTick === "number" && simTick > 0) {
        durationMs = simTick * 50;
      }
    }
    if (durationMs <= 0) return "";
    const totalSeconds = Math.floor(durationMs / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;
    if (hours > 0) return `${hours}h ${minutes}m ${secs}s`;
    if (minutes > 0) return `${minutes}m ${secs}s`;
    return `${secs}s`;
  }
}

export function completedCampaignObjectiveIds(state?: CampaignMissionRuntimeState): string[] {
  return Object.entries(state?.objectives ?? {})
    .filter(([, objective]) => objective.status === "completed")
    .map(([objectiveId]) => objectiveId)
    .sort();
}

export function campaignResultCommitRequest(
  context: CampaignGameContext,
  state: CampaignMissionRuntimeState | undefined,
  outcome: CampaignMissionOutcome,
  replayPlayback: boolean
): CampaignVictoryCommitRequest {
  return {
    runId: context.runId,
    missionId: context.missionId,
    missionRevision: context.missionRevision,
    baseProfileRevision: state?.progression?.baseProfileRevision ?? 0,
    outcome,
    completedObjectiveIds: completedCampaignObjectiveIds(state),
    seenCinematicIds: Object.values(state?.cinematics ?? {})
      .filter((cinematic) => cinematic.stage === "completed")
      .map((cinematic) => cinematic.cinematicId)
      .sort(),
    discoveredRewardIds: [...(state?.claimedRewardIds ?? [])].sort(),
    difficulty: state?.difficulty.difficulty ?? context.difficulty ?? "normal",
    replayPlayback,
    integrity: state?.rewardIntegrity ?? { eligibleForRewards: true, invalidationReasons: [] }
  };
}
