export type MarketTutorialStepId = "move" | "interact" | "swing" | "dodge" | "tea" | "map" | "pause";

export interface MarketTutorialStep {
  id: MarketTutorialStepId;
  title: string;
  text: string;
  anchor?: "stick" | "use" | "attack" | "dodge" | "tea" | "map" | "pause";
  /** Optional steps show a dismiss button so players are never blocked before unlocking or needing the action. */
  skippableStep: boolean;
}

export interface MarketTutorialContext {
  touch: boolean;
  promptVisible: boolean;
  mapUnlocked: boolean;
  hasTea: boolean;
}

export const marketTutorialOrder: readonly MarketTutorialStepId[] = [
  "move",
  "interact",
  "swing",
  "dodge",
  "tea",
  "map",
  "pause"
];

/**
 * Tracks progressive, action-driven tutorial steps for The Market Below.
 * Completing any action early marks that step done so players never repeat controls they already used.
 */
export class MarketTutorial {
  private readonly completed = new Set<MarketTutorialStepId>();
  private done = false;
  private movedDistance = 0;

  constructor(done = false) {
    this.done = done;
  }

  get isDone(): boolean {
    return this.done;
  }

  /** Syncs completion state when loading a save, starting a new game, or toggling tutorial hints in Settings. */
  reset(done: boolean): void {
    this.completed.clear();
    this.movedDistance = 0;
    this.done = done;
  }

  /** Records player movement distance; completes the move step once the player actually moves a short distance. */
  recordMove(distance: number): boolean {
    if (this.done || distance <= 0 || this.completed.has("move")) return false;
    this.movedDistance += distance;
    if (this.movedDistance < 8) return false;
    return this.complete("move");
  }

  /** Marks an action complete. Returns true when this finishes the final remaining step. */
  complete(step: MarketTutorialStepId): boolean {
    if (this.done || this.completed.has(step)) return false;
    this.completed.add(step);
    if (this.nextId() === undefined) {
      this.done = true;
      return true;
    }
    return false;
  }

  /** Advances past the currently displayed step (used by the "Next" / "Done" button on optional HUD callouts). */
  advance(): boolean {
    const id = this.nextId();
    return id ? this.complete(id) : false;
  }

  /** Marks the entire tutorial finished immediately. */
  skip(): void {
    this.done = true;
  }

  current(ctx: MarketTutorialContext): MarketTutorialStep | undefined {
    if (this.done) return undefined;
    const id = this.nextId();
    if (!id) return undefined;
    return describeStep(id, ctx);
  }

  index(): number {
    const id = this.nextId();
    return id ? marketTutorialOrder.indexOf(id) + 1 : marketTutorialOrder.length;
  }

  readonly total = marketTutorialOrder.length;

  private nextId(): MarketTutorialStepId | undefined {
    return marketTutorialOrder.find((id) => !this.completed.has(id));
  }
}

function describeStep(id: MarketTutorialStepId, ctx: MarketTutorialContext): MarketTutorialStep {
  switch (id) {
    case "move":
      return {
        id,
        title: "Move",
        text: ctx.touch ? "Drag the left stick to move" : "Use WASD or arrow keys to move",
        anchor: ctx.touch ? "stick" : undefined,
        skippableStep: false
      };
    case "interact":
      return {
        id,
        title: "Interact",
        text: ctx.promptVisible
          ? ctx.touch
            ? "Tap the Interact button below"
            : "Press E or click the Interact button"
          : 'Walk near a door, note, or person until "Interact" appears',
        anchor: ctx.promptVisible ? "use" : undefined,
        skippableStep: !ctx.promptVisible
      };
    case "swing":
      return {
        id,
        title: "Swing",
        text: ctx.touch ? "Tap Swing, or drag it to aim" : "Click in the world or press J to swing",
        anchor: ctx.touch ? "attack" : undefined,
        skippableStep: false
      };
    case "dodge":
      return {
        id,
        title: "Dodge",
        text: ctx.touch ? "Tap Dodge to roll past attacks" : "Press Space to dodge attacks",
        anchor: ctx.touch ? "dodge" : undefined,
        skippableStep: false
      };
    case "tea":
      return {
        id,
        title: "Tea",
        text: ctx.hasTea
          ? ctx.touch
            ? "Tap Tea to restore hearts"
            : "Press Q to sip tea and heal"
          : "Refill tea at the inn or wishing well",
        anchor: ctx.touch ? "tea" : undefined,
        skippableStep: true
      };
    case "map":
      return {
        id,
        title: "Map",
        text: ctx.mapUnlocked
          ? ctx.touch
            ? "Tap Map to pin landmarks"
            : "Press M to open your pocket map"
          : ctx.touch
            ? "Tap Map once unlocked after your first delivery"
            : "Press M once the map unlocks after delivery",
        anchor: "map",
        skippableStep: true
      };
    case "pause":
      return {
        id,
        title: "Pause & Settings",
        text: ctx.touch
          ? "Tap Pause for settings or to replay hints"
          : "Press Esc to pause, adjust settings, or replay hints",
        anchor: "pause",
        skippableStep: true
      };
  }
}
