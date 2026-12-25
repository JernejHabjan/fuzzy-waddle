import { inject, Injectable } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { Observable, of } from "rxjs";
import { catchError, map } from "rxjs/operators";
import {
  GameResultStatus,
  type GameScoreSnapshotDto,
  type PlayerScoreData,
  type ProbableWaffleGameInstance,
  ProbableWaffleGameInstanceType,
  ProbableWafflePlayerType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { environment } from "@fuzzy-waddle/environments/environment";

const ONLINE_SUBMISSION_TYPES = new Set<ProbableWaffleGameInstanceType>([
  ProbableWaffleGameInstanceType.Matchmaking,
  ProbableWaffleGameInstanceType.SelfHosted,
  ProbableWaffleGameInstanceType.InstantGame
]);

@Injectable({
  providedIn: "root"
})
export class ScoreSubmissionService {
  private readonly http = inject(HttpClient);

  /**
   * Determines whether this client should submit scores for a completed online match.
   * Server-side submission is idempotent, so any participating human client can safely submit
   * once all player results are finalized (covering 1v1, team wins, and ties).
   */
  shouldSubmitScores(
    gameInstance: ProbableWaffleGameInstance,
    currentUserId: string,
    playerScores: PlayerScoreData[]
  ): boolean {
    const gameType = gameInstance.gameInstanceMetadata.data.type;
    if (!ONLINE_SUBMISSION_TYPES.has(gameType)) return false;
    if (gameInstance.isSpectator(currentUserId)) return false;
    if (playerScores.length === 0) return false;
    if (playerScores.some((score) => score.gameResult === GameResultStatus.Pending)) return false;

    const isHumanParticipant = gameInstance.players.some(
      (p) =>
        p.playerController.data.playerDefinition?.playerType !== ProbableWafflePlayerType.AI &&
        p.playerController.data.userId === currentUserId
    );
    return isHumanParticipant;
  }

  /**
   * Check if current user is the last human player to exit
   * Kept for callers/tests inspecting human exit state.
   */
  isLastHumanPlayer(gameInstance: ProbableWaffleGameInstance, currentUserId: string): boolean {
    // Get all human players
    const humanPlayers = gameInstance.players.filter(
      (p) => p.playerController.data.playerDefinition?.playerType !== ProbableWafflePlayerType.AI
    );

    if (humanPlayers.length === 0) return false;

    // Get other human players (exclude current user)
    const otherHumans = humanPlayers.filter((p) => p.playerController.data.userId !== currentUserId);

    // If no other humans, current user is last
    if (otherHumans.length === 0) return true;

    // Check if all other humans have left or been killed
    return otherHumans.every((p) => p.playerController.data.leftOrKilled === true);
  }

  /**
   * Submit scores for all players in a game
   * Idempotent - safe to call multiple times
   */
  submitScores(
    gameInstanceId: string,
    playerScores: PlayerScoreData[],
    sessionMeta?: { gameType?: string; mapId?: number; humanPlayerCount?: number },
    snapshots?: GameScoreSnapshotDto[]
  ): Observable<{ success: boolean; message: string }> {
    const url = environment.api + "api/probable-waffle/game-session/submit-scores";

    const payload = {
      gameInstanceId,
      playerScores,
      ...sessionMeta,
      snapshots
    };

    return this.http.post<{ success: boolean; message: string }>(url, payload).pipe(
      map((response) => {
        console.log("Scores submitted successfully:", response.message);
        return response;
      }),
      catchError((error) => {
        console.error("Failed to submit scores:", error);
        // Score submission is non-critical; return a non-fatal failure so callers can proceed
        return of({ success: false, message: "Failed to submit scores" });
      })
    );
  }
}
