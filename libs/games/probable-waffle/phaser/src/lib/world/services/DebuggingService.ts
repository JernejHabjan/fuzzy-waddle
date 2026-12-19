import { BehaviorSubject } from "rxjs";

/** Per-scene development debug flags shared across AI, combat, queue, and construction systems. */
export class DebuggingService {
  /** Whether AI pawn debug labels and overlays are enabled. */
  debug: boolean = false;
  /** Emits whenever {@link debug} changes. */
  debugChanged: BehaviorSubject<boolean> = new BehaviorSubject<boolean>(false);
  /** Development-only speed multiplier for production, research, and construction (`1` = normal). */
  fastProductionMultiplier: number = 1;
  /** Development-only flag that bypasses new spell cooldowns when enabled. */
  noCooldowns: boolean = false;
}
