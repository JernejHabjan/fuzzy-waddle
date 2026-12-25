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
import { DecimalPipe } from "@angular/common";
import type { Subscription } from "rxjs";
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
  type GameSaveRecord,
  GameSaveScope,
  GameSetupHelpers,
  type GameScoreSnapshotDto,
  isSupportedGameSaveRecord,
  type PlayerScoreData,
  ProbableWaffleLevels,
  ProbableWafflePlayerType,
  ProbableWaffleGameInstanceType,
  skirmishReplayCompatibilityError,
  STANDARD_METRICS
} from "@fuzzy-waddle/probable-waffle-protocol";
import { CampaignProgressService } from "../campaign/campaign-progress.service";
import { CampaignProfileService } from "../campaign/campaign-profile.service";
import { GameSaveService } from "../../services/game-save/game-save.service";
import { Router } from "@angular/router";

type OutcomeVariant = "victory" | "defeat" | "tie" | "quit" | "neutral";
type SubmissionStatus = "idle" | "submitting" | "submitted" | "failed";

interface ScoreBreakdownSegment {
  label: string;
  value: number;
  percent: number;
  colorClass: string;
}

interface MatchHonor {
  title: string;
  playerName: string;
  playerColor: string;
  value: number;
  unit: string;
}

interface SpotlightSummary {
  isSelf: boolean;
  playerName: string;
  rank: number;
  totalPlayers: number;
  finalScore: number;
  unitsKilled: number;
  unitsLost: number;
  damageDealt: number;
  healingDone: number;
  resourcesCollected: number;
  resourcesSpent: number;
  maxArmy: number;
  maxBuildings: number;
  breakdown: ScoreBreakdownSegment[];
}

@Component({
  imports: [DecimalPipe, ScoreTableComponent, ScoreThroughTimeComponent],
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
  private readonly gameSaveService = inject(GameSaveService);
  private readonly router = inject(Router);
  private destroyed = false;
  private replaySubscription?: Subscription;

  protected campaignContext?: CampaignGameContext;
  protected isSkirmish = false;
  protected mapName = "";
  protected gameTypeName = "";
  protected durationLabel = "";
  protected playerCount = 0;
  protected spectatorNames: readonly string[] = [];
  protected outcomeEyebrow = "Match Complete";
  protected outcomeTitle = "Score Screen";
  protected outcomeVariant: OutcomeVariant = "neutral";
  protected spotlight: SpotlightSummary | null = null;
  protected matchHonors: MatchHonor[] = [];
  protected readonly submissionStatus = signal<SubmissionStatus>("idle");
  protected readonly availableReplay = signal<GameSaveRecord | undefined>(undefined);
  protected readonly startingReplay = signal(false);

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

  protected viewReplay = async () => {
    const replay = this.availableReplay();
    if (!replay || this.startingReplay()) return;
    this.startingReplay.set(true);
    try {
      await this.gameInstanceClientService.leaveScoreScreen(false);
      await this.gameInstanceClientService.startReplay(replay.gameInstanceData);
    } finally {
      if (!this.destroyed) this.startingReplay.set(false);
    }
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
    const isSpectator =
      gameInstance.isSpectator(currentUser?.id ?? null) ||
      this.gameInstanceClientService.currentPlayerNumber === undefined;

    this.isSkirmish = gameType === ProbableWaffleGameInstanceType.Skirmish;
    this.playerCount = playerScores.length;
    this.spectatorNames = (gameInstance.spectators ?? []).map((spectator, index) => {
      const trimmed = spectator.data.displayName?.trim();
      return trimmed || `Spectator ${index + 1}`;
    });
    this.mapName = this.resolveMapName(gameInstance.gameMode?.data?.map);
    this.gameTypeName = this.resolveGameTypeName(gameType);
    this.durationLabel = this.resolveDurationLabel();

    const currentPlayerScore = playerScores.find(
      (score) => score.playerNumber === this.gameInstanceClientService.currentPlayerNumber
    );
    const campaignContext = gameInstance.gameInstanceMetadata.data.campaignContext;
    this.resolveOutcomeBanner(currentPlayerScore?.gameResult, isSpectator, !!campaignContext);
    this.spotlight = this.buildSpotlight(playerScores, currentPlayerScore, isSpectator);
    this.matchHonors = this.buildMatchHonors(playerScores, gameInstance.gameInstanceMetadata.data.gameInstanceId);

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
      const isReplay = gameType === ProbableWaffleGameInstanceType.Replay;
      const isJoiningCoopAlly =
        !isReplay &&
        (campaignContext.humanParticipantCount ?? 1) > 1 &&
        Boolean(currentUser?.id) &&
        gameInstance.gameInstanceMetadata.data.createdBy !== currentUser?.id;
      try {
        const effectiveContext = isJoiningCoopAlly
          ? {
              ...campaignContext,
              runId: await this.campaignProgressService.startRun(campaignContext.missionId)
            }
          : campaignContext;
        await this.campaignProgressService.recordResult(
          campaignResultCommitRequest(effectiveContext, campaignState, outcome, isReplay)
        );
      } catch (error) {
        console.error("Failed to commit campaign mission result", error);
      }
    }

    const gameInstanceId = gameInstance.gameInstanceMetadata.data.gameInstanceId;
    if (!campaignContext && gameInstanceId) {
      this.watchAvailableReplay(gameInstanceId);
    }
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
    this.replaySubscription?.unsubscribe();
  }

  private watchAvailableReplay(gameInstanceId: string): void {
    this.replaySubscription?.unsubscribe();
    this.replaySubscription = this.gameSaveService.saved$.subscribe((record) => {
      if (!this.destroyed && this.isMatchingReplay(record, gameInstanceId)) {
        this.availableReplay.set(record);
      }
    });
    void this.loadAvailableReplay(gameInstanceId);
  }

  private async loadAvailableReplay(gameInstanceId: string): Promise<void> {
    try {
      const match = (await this.gameSaveService.list())
        .filter(isSupportedGameSaveRecord)
        .find((record) => this.isMatchingReplay(record, gameInstanceId));
      if (!this.destroyed && match && (this.availableReplay()?.revision ?? 0) < match.revision) {
        this.availableReplay.set(match);
      }
    } catch {
      // Score screen remains usable even if local save storage is unavailable.
    }
  }

  private isMatchingReplay(record: GameSaveRecord, gameInstanceId: string): boolean {
    return (
      record.scope === GameSaveScope.Skirmish &&
      !record.campaign &&
      record.gameInstanceData.gameInstanceMetadataData?.gameInstanceId === gameInstanceId &&
      record.gameInstanceData.gameInstanceMetadataData?.type === ProbableWaffleGameInstanceType.Replay &&
      !skirmishReplayCompatibilityError(record.gameInstanceData)
    );
  }

  private buildSpotlight(
    allScores: PlayerScoreData[],
    currentPlayerScore: PlayerScoreData | undefined,
    isSpectator: boolean
  ): SpotlightSummary | null {
    if (allScores.length === 0) return null;
    const sorted = [...allScores].sort((a, b) => b.finalScore - a.finalScore);
    const target = !isSpectator && currentPlayerScore ? currentPlayerScore : sorted[0]!;
    const rank = sorted.findIndex((p) => p.playerNumber === target.playerNumber) + 1;
    const m = target.metrics;

    const unitsPts = (m[STANDARD_METRICS.UNITS_PRODUCED] || 0) * 10 + (m[STANDARD_METRICS.UNITS_KILLED] || 0) * 15;
    const buildingsPts =
      (m[STANDARD_METRICS.BUILDINGS_CONSTRUCTED] || 0) * 50 + (m[STANDARD_METRICS.BUILDINGS_DESTROYED] || 0) * 75;
    const resourcesCollected =
      (m[STANDARD_METRICS.RESOURCES_COLLECTED_MINERALS] || 0) +
      (m[STANDARD_METRICS.RESOURCES_COLLECTED_STONE] || 0) +
      (m[STANDARD_METRICS.RESOURCES_COLLECTED_WOOD] || 0) +
      (m[STANDARD_METRICS.RESOURCES_COLLECTED_FOOD] || 0);
    const resourcesSpent =
      (m[STANDARD_METRICS.RESOURCES_SPENT_MINERALS] || 0) +
      (m[STANDARD_METRICS.RESOURCES_SPENT_STONE] || 0) +
      (m[STANDARD_METRICS.RESOURCES_SPENT_WOOD] || 0) +
      (m[STANDARD_METRICS.RESOURCES_SPENT_FOOD] || 0);
    const economyPts = Math.floor(resourcesCollected / 10);
    const combatPts =
      Math.floor((m[STANDARD_METRICS.DAMAGE_DEALT] || 0) / 100) +
      Math.floor((m[STANDARD_METRICS.HEALING_DONE] || 0) / 100);
    const totalPts = Math.max(1, unitsPts + buildingsPts + economyPts + combatPts);

    const breakdown: ScoreBreakdownSegment[] = [
      { label: "Units", value: unitsPts, percent: Math.round((unitsPts / totalPts) * 100), colorClass: "seg-units" },
      {
        label: "Buildings",
        value: buildingsPts,
        percent: Math.round((buildingsPts / totalPts) * 100),
        colorClass: "seg-buildings"
      },
      {
        label: "Economy",
        value: economyPts,
        percent: Math.round((economyPts / totalPts) * 100),
        colorClass: "seg-economy"
      },
      {
        label: "Combat",
        value: combatPts,
        percent: Math.round((combatPts / totalPts) * 100),
        colorClass: "seg-combat"
      }
    ];

    return {
      isSelf: !isSpectator && !!currentPlayerScore,
      playerName: target.playerName,
      rank,
      totalPlayers: allScores.length,
      finalScore: target.finalScore,
      unitsKilled: m[STANDARD_METRICS.UNITS_KILLED] || 0,
      unitsLost: m[STANDARD_METRICS.UNITS_LOST] || 0,
      damageDealt: m[STANDARD_METRICS.DAMAGE_DEALT] || 0,
      healingDone: m[STANDARD_METRICS.HEALING_DONE] || 0,
      resourcesCollected,
      resourcesSpent,
      maxArmy: m[STANDARD_METRICS.MAX_ARMY_SIZE] || 0,
      maxBuildings: m[STANDARD_METRICS.MAX_BUILDING_COUNT] || 0,
      breakdown
    };
  }

  private buildMatchHonors(allScores: PlayerScoreData[], gameInstanceId?: string): MatchHonor[] {
    if (allScores.length === 0) return [];
    const sorted = [...allScores].sort((a, b) => b.finalScore - a.finalScore);
    const totalPlayers = Math.max(sorted.length, ...sorted.map((p) => p.playerNumber), 1);
    const colorOf = (p: PlayerScoreData) =>
      GameSetupHelpers.getStringColorForPlayer(p.playerNumber, totalPlayers, gameInstanceId);

    const pickLeader = (title: string, unit: string, selector: (p: PlayerScoreData) => number): MatchHonor | null => {
      let best: PlayerScoreData | null = null;
      let bestValue = 0;
      for (const p of sorted) {
        const value = selector(p);
        if (value > bestValue) {
          bestValue = value;
          best = p;
        }
      }
      if (!best || bestValue <= 0) return null;
      return {
        title,
        playerName: best.playerName,
        playerColor: colorOf(best),
        value: bestValue,
        unit
      };
    };

    const candidates = [
      pickLeader("Top Commander", "kills", (p) => p.metrics[STANDARD_METRICS.UNITS_KILLED] || 0),
      pickLeader(
        "Economic Powerhouse",
        "gathered",
        (p) =>
          (p.metrics[STANDARD_METRICS.RESOURCES_COLLECTED_MINERALS] || 0) +
          (p.metrics[STANDARD_METRICS.RESOURCES_COLLECTED_STONE] || 0) +
          (p.metrics[STANDARD_METRICS.RESOURCES_COLLECTED_WOOD] || 0) +
          (p.metrics[STANDARD_METRICS.RESOURCES_COLLECTED_FOOD] || 0)
      ),
      pickLeader("Master Builder", "built", (p) => p.metrics[STANDARD_METRICS.BUILDINGS_CONSTRUCTED] || 0),
      pickLeader("Top Healer", "healed", (p) => p.metrics[STANDARD_METRICS.HEALING_DONE] || 0)
    ];

    return candidates.filter((h): h is MatchHonor => h !== null).slice(0, 4);
  }

  private resolveOutcomeBanner(result: GameResultStatus | undefined, isSpectator: boolean, isCampaign: boolean): void {
    this.outcomeEyebrow = isSpectator ? "Observer Summary" : isCampaign ? "Campaign Chronicle" : "Battle Report";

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
    ...(state?.pendingMapMutations?.length
      ? {
          mapGraphMutations: [...state.pendingMapMutations].sort((left, right) =>
            left.mutationId.localeCompare(right.mutationId)
          )
        }
      : {}),
    difficulty: state?.difficulty.difficulty ?? context.difficulty ?? "normal",
    replayPlayback,
    integrity: state?.rewardIntegrity ?? { eligibleForRewards: true, invalidationReasons: [] }
  };
}
