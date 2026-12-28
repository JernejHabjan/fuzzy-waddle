/** Mutable retry counters shared by recursive execution of one native path; never saved or relayed. */
export interface BlockedStepRecoveryState {
  /** Movement cancellation generation captured by the path owner. */
  generation?: number;
  /** Congestion waits already used at each blocked x/y tile within this path execution. */
  waitAttemptsByTile: Map<string, number>;
  /** Local sidesteps used across recursive recovery, capped by the path executor. */
  sideStepAttempts: number;
  /** Direct repath escalations used across recursive recovery; per-repath wait retries are separate. */
  repathAttempts: number;
  /** A fallback must stay near the original target and may be selected only once per order. */
  fallbackAttempted: boolean;
  /** Repaths caused by static navigation changes (walls/buildings placed on the route), capped by the path executor. */
  routeChangeRepathAttempts?: number;
  /** Navigation revision at which the remaining route was last confirmed traversable. */
  validatedNavigationRevision?: number;
  /** Cooperative friendly-yield nudges attempted on narrow elevated choke points. */
  yieldAttempts?: number;
}
