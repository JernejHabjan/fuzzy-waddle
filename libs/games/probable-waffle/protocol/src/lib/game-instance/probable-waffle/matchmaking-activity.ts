/** Aggregate player counts for the current server. */
export interface MatchmakingActivity {
  /** Signed-in users with an active presence, including reconnect grace. */
  online: number;
  /** Online users waiting in a matchmaking queue. */
  searching: number;
  /** Online human participants in launched games, including the loading countdown. */
  inGame: number;
}
