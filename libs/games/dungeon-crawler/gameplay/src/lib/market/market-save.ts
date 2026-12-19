import type { MarketRoomId } from "./market-world-types";

export const openingSteps = [
  "breakfast",
  "deliver",
  "inspect",
  "chase",
  "pantry",
  "library",
  "dispatch",
  "festival"
] as const;
export type MarketChapter = (typeof openingSteps)[number];
export const marketChoices = {
  snack: ["apple-bread", "pepper-toast"],
  charm: ["swing", "dodge"],
  till: ["fed", "barrels"],
  tillJob: ["tips", "lost-property"],
  nib: ["signs", "advert"],
  wick: ["loaf", "walking-shops"],
  venue: ["common", "guest-tables"]
} as const;
export type MarketChoiceKey = keyof typeof marketChoices;
export type MarketChoices = { [K in MarketChoiceKey]?: (typeof marketChoices)[K][number] };

export const marketFlags = [
  "apple",
  "lure",
  "flour",
  "sample",
  "mimic-active",
  "receipt",
  "pantry-cleared",
  "aisle-cleared",
  "spice-cleared",
  "recipe",
  "spice-door",
  "reading-cleared",
  "gallery-cleared",
  "bookmark",
  "pressed-flower",
  "dot-help",
  "poster",
  "dot-invited",
  "wood-cache",
  "gate-open",
  "dispatch-cleared",
  "parcels",
  "square-cleared",
  "landing-cleared",
  "festival-first-delivery",
  "festival-decor",
  "dessert-a",
  "dessert-b",
  "dessert-c",
  "snack-bea",
  "snack-dot",
  "snack-till",
  "snack-wick",
  "bram-medal",
  "seen-till",
  "seen-nib",
  "seen-wick",
  "seen-bram",
  "flour-training",
  "tea-free",
  "bakery-meal-a",
  "bakery-meal-b",
  "bakery-meal-c",
  "festival-stall"
] as const;
export type MarketFlag = (typeof marketFlags)[number];
export const marketRoomIds = [
  "village",
  "inn",
  "study",
  "pantry",
  "aisle",
  "spices",
  "checkout",
  "reading",
  "gallery",
  "stacks",
  "registry",
  "landing",
  "under-market",
  "guest-tables",
  "dispatch"
] as const satisfies readonly MarketRoomId[];

export const marketSettingsDefaults = {
  reducedMotion: false,
  noFlashes: false,
  music: true,
  effects: true,
  vibration: false
};
export type MarketSettings = typeof marketSettingsDefaults;

/** Only restartable story facts enter local storage. Active attacks and their timers belong to a room attempt. */
export interface MarketSave {
  version: 1;
  chapter: MarketChapter;
  choices: MarketChoices;
  flags: MarketFlag[];
  statues: [number, number, number];
  visited: MarketRoomId[];
  doors: string[];
  safe: { room: MarketRoomId; entry: string };
  settings: MarketSettings;
}

export function newMarketSave(): MarketSave {
  const reducedMotion = typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
  return {
    version: 1,
    chapter: "breakfast",
    choices: {},
    flags: [],
    statues: [3, 0, 1],
    visited: ["inn"],
    doors: [],
    safe: { room: "inn", entry: "bed" },
    settings: { ...marketSettingsDefaults, reducedMotion, noFlashes: reducedMotion }
  };
}

const storageKey = "fuzzy-waddle.the-market-below";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isMember<T extends string>(choices: readonly T[], value: unknown): value is T {
  return typeof value === "string" && choices.some((item) => item === value);
}

/** Reject an unsupported save without guessing its schema, and normalize optional/corrupt fields. */
export function decodeMarketSave(raw: unknown): MarketSave | null {
  if (!isRecord(raw) || raw.version !== 1 || !isMember(openingSteps, raw.chapter)) return null;
  const save = newMarketSave();
  save.chapter = raw.chapter;
  if (isRecord(raw.choices)) {
    for (const [key, values] of Object.entries(marketChoices)) {
      const value = raw.choices[key];
      if (isMember(values, value)) Object.assign(save.choices, { [key]: value });
    }
  }
  if (Array.isArray(raw.flags)) save.flags = [...new Set(raw.flags.filter((value) => isMember(marketFlags, value)))];
  if (Array.isArray(raw.doors))
    save.doors = [...new Set(raw.doors.filter((value): value is string => typeof value === "string"))];
  if (Array.isArray(raw.visited))
    save.visited = [...new Set(raw.visited.filter((value) => isMember(marketRoomIds, value)))];
  if (isRecord(raw.safe) && isMember(marketRoomIds, raw.safe.room) && typeof raw.safe.entry === "string") {
    save.safe = { room: raw.safe.room, entry: raw.safe.entry };
  }
  if (Array.isArray(raw.statues)) {
    save.statues = save.statues.map((fallback, index) => {
      const value: unknown = Array.isArray(raw.statues) ? raw.statues[index] : undefined;
      return typeof value === "number" && Number.isInteger(value) && value >= 0 && value <= 3 ? value : fallback;
    }) as MarketSave["statues"];
  }
  if (isRecord(raw.settings)) {
    for (const key of Object.keys(marketSettingsDefaults) as (keyof MarketSettings)[]) {
      const value = raw.settings[key];
      if (typeof value === "boolean") save.settings[key] = value;
    }
  }
  return save;
}

export function addMarketFlag(save: MarketSave, flag: MarketFlag): void {
  if (!save.flags.includes(flag)) save.flags.push(flag);
}

export function loadMarketSave(): MarketSave | null {
  try {
    return decodeMarketSave(JSON.parse(globalThis.localStorage.getItem(storageKey) ?? "null"));
  } catch {
    return null;
  }
}

export function storeMarketSave(save: MarketSave): boolean {
  try {
    globalThis.localStorage.setItem(storageKey, JSON.stringify(save));
    return true;
  } catch {
    return false;
  }
}
