import type { MarketSave } from "./market-save";

export interface MarketOption {
  label: string;
  effect: string;
  run: () => void;
}

export interface MarketDialogue {
  speaker: string;
  pages: readonly string[];
  options?: readonly MarketOption[];
  onDismiss?: () => void;
}

/** Story handlers issue room operations through the same mounted scene used by doors and combat. */
export interface MarketStoryContext {
  save: MarketSave;
  say: (speaker: string, pages: readonly string[], options?: readonly MarketOption[]) => void;
  changed: () => void;
  restock: () => void;
  snack: () => void;
  refreshEncounter: () => void;
  enterWell: () => void;
  practice: () => void;
  fauneDuel: () => void;
}
