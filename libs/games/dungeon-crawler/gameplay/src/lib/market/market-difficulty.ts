export type MarketDifficulty = "story" | "normal" | "hard";

export const marketDifficultySettings = {
  story: {
    label: "Story",
    description: "More hearts and tea, fewer foes, and longer attack warnings.",
    hearts: 5,
    tea: 3,
    enemyHealth: -1,
    warning: 1.28,
    recovery: 1.22,
    enemySpeed: 0.8,
    hitGrace: 1150
  },
  normal: {
    label: "Normal",
    description: "Mixed encounters and standard supplies.",
    hearts: 4,
    tea: 2,
    enemyHealth: 0,
    warning: 1,
    recovery: 0.85,
    enemySpeed: 1.15,
    hitGrace: 900
  },
  hard: {
    label: "Hard",
    description: "Tougher foes, quicker attacks, and one sip of tea.",
    hearts: 4,
    tea: 1,
    enemyHealth: 1,
    warning: 0.76,
    recovery: 0.65,
    enemySpeed: 1.38,
    hitGrace: 700
  }
} satisfies Record<
  MarketDifficulty,
  {
    label: string;
    description: string;
    hearts: number;
    tea: number;
    enemyHealth: number;
    warning: number;
    recovery: number;
    enemySpeed: number;
    hitGrace: number;
  }
>;
