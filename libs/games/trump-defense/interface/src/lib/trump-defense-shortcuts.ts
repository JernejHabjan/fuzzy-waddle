import type { TowerKind } from "@fuzzy-waddle/trump-defense-gameplay";
import type { TrumpDefensePhase } from "./trump-defense-ui-state";

/** Callbacks invoked by {@link handleTrumpDefenseKeydown} for keyboard shortcuts. */
export interface TrumpDefenseShortcutActions {
  phase: TrumpDefensePhase;
  finalLevel: boolean;
  start: () => void;
  chooseLevel: (index: 1 | 2 | 3) => void;
  returnToSelection: () => void;
  next: () => void;
  retry: () => void;
  pause: () => void;
  buy: (kind: TowerKind) => void;
  upgrade: () => void;
  wall: () => void;
  pan: (dx: number, dz: number) => void;
}

/** Routes global keyboard controls according to the active game phase. */
export function handleTrumpDefenseKeydown(event: KeyboardEvent, actions: TrumpDefenseShortcutActions): void {
  const key = event.key.toLowerCase();
  if ([" ", "arrowup", "arrowdown", "arrowleft", "arrowright"].includes(key)) event.preventDefault();
  if (key === "enter" && actions.phase === "tutorial") return actions.start();
  if (key === "enter" && actions.phase === "selecting") return actions.chooseLevel(1);
  if (key === "enter" && actions.phase === "won") {
    return actions.finalLevel ? actions.returnToSelection() : actions.next();
  }
  if (key === "enter" && (actions.phase === "lost" || actions.phase === "error")) return actions.retry();
  if (key === "p") return actions.pause();
  if (actions.phase !== "playing") return;
  if (key === "b") actions.buy("SniperTower");
  else if (key === "c") actions.buy("Cannon");
  else if (key === "u") actions.upgrade();
  else if (key === " ") actions.wall();
  else {
    const dx = key === "arrowleft" || key === "a" ? -8 : key === "arrowright" || key === "d" ? 8 : 0;
    const dz = key === "arrowup" || key === "w" ? -8 : key === "arrowdown" || key === "s" ? 8 : 0;
    if (dx || dz) actions.pan(dx, dz);
  }
}
