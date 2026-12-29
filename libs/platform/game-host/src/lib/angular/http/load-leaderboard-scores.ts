import type { ServerHealthServiceInterface } from "../services/server-health.service.interface";

export type LeaderboardResult<Score> =
  | { status: "offline" }
  | { status: "error" }
  | { status: "ready"; scores: Score[] };

/** Ends each refresh with scores, confirmed server unavailability, or a request error. */
export async function loadLeaderboardScores<Score>(
  health: Pick<ServerHealthServiceInterface, "checkHealth" | "serverAvailable">,
  getScores: () => Promise<Score[]>
): Promise<LeaderboardResult<Score>> {
  try {
    await health.checkHealth();
    if (!health.serverAvailable) {
      return { status: "offline" };
    }
    return { status: "ready", scores: await getScores() };
  } catch {
    return { status: "error" };
  }
}
