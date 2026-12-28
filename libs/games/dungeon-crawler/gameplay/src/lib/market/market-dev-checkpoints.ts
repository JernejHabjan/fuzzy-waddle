import { newMarketSave, type MarketSave, type MarketSettings } from "./market-save";

type CheckpointStory = Pick<MarketSave, "chapter" | "safe"> & Partial<Pick<MarketSave, "flags" | "doors" | "choices">>;

const libraryPass = {
  flags: ["flour", "receipt"],
  doors: ["receipt-taken"],
  choices: { charm: "swing" }
} satisfies Partial<CheckpointStory>;
const dispatchFlags = ["flour", "receipt", "bookmark", "poster", "gate-open"] as const;
const festivalFlags = [...dispatchFlags, "dispatch-cleared", "parcels"] as const;
const vaultFlags = [...festivalFlags, "festival-first-delivery", "vault-commission"] as const;

const checkpoints = [
  [
    "First delivery",
    "Take Bea’s loaf to the Wishing Well.",
    {
      chapter: "deliver",
      safe: { room: "village", entry: "square" }
    }
  ],
  [
    "Pantry entrance",
    "Fight the hopping slime and look for the receipt.",
    {
      chapter: "pantry",
      safe: { room: "pantry", entry: "cellar" },
      flags: ["flour"]
    }
  ],
  [
    "Library entrance",
    "Start inside East Gate with Bea’s library pass.",
    {
      ...libraryPass,
      chapter: "library",
      safe: { room: "reading", entry: "east" }
    }
  ],
  [
    "Bram’s delivery fight",
    "Enter Dispatch Hall before unloading the parcels.",
    {
      ...libraryPass,
      chapter: "dispatch",
      safe: { room: "dispatch", entry: "square" },
      flags: [...dispatchFlags]
    }
  ],
  [
    "Festival at Mushroom Common",
    "Join the picnic before its first delivery.",
    {
      ...libraryPass,
      chapter: "festival",
      safe: { room: "village", entry: "common" },
      choices: { ...libraryPass.choices, venue: "common", wick: "loaf" },
      flags: [...festivalFlags]
    }
  ],
  [
    "Wick’s vault offer",
    "Meet Wick in the underground square after the festival.",
    {
      ...libraryPass,
      chapter: "festival",
      safe: { room: "under-market", entry: "guests" },
      choices: { ...libraryPass.choices, venue: "common", wick: "loaf" },
      flags: [...festivalFlags, "festival-first-delivery"]
    }
  ],
  [
    "Lamp Vault fight",
    "Enter the vault with Wick’s key and Faune’s spooked lizards still active.",
    {
      ...libraryPass,
      chapter: "festival",
      safe: { room: "lamp-vault", entry: "square" },
      choices: { ...libraryPass.choices, venue: "common", wick: "loaf" },
      flags: [...vaultFlags]
    }
  ],
  [
    "Lamp Vault puzzle",
    "Start after combat with both lamps still unlit.",
    {
      ...libraryPass,
      chapter: "festival",
      safe: { room: "lamp-vault", entry: "square" },
      choices: { ...libraryPass.choices, venue: "common", wick: "loaf" },
      flags: [...vaultFlags, "vault-cleared"]
    }
  ],
  [
    "Faune’s night-shift trial",
    "Meet Faune at Well Landing after relighting the vault to start her duel.",
    {
      ...libraryPass,
      chapter: "festival",
      safe: { room: "landing", entry: "square" },
      choices: { ...libraryPass.choices, venue: "common", wick: "loaf" },
      flags: [...vaultFlags, "vault-cleared", "vault-west-lamp", "vault-east-lamp", "vault-heart", "vault-reward"]
    }
  ]
] satisfies [string, string, CheckpointStory][];

/** Each selection gets independent story state and a copy of the title screen's settings. */
export const marketDevCheckpoints = checkpoints.map(([label, detail, story]: [string, string, CheckpointStory]) => ({
  label,
  detail,
  create: (settings: MarketSettings): MarketSave => ({
    ...newMarketSave(),
    ...structuredClone(story),
    visited: story.safe.room === "village" ? ["village"] : ["village", story.safe.room],
    settings: { ...settings }
  })
}));
