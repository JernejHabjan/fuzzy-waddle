import { FactionType } from "@fuzzy-waddle/probable-waffle-protocol";

export interface FactionPresentation {
  readonly value: FactionType | null;
  readonly themeKey: "random" | "tivara" | "skaduwee";
  readonly name: string;
  readonly subtitle: string;
  readonly shortTagline: string;
  readonly overview: string;
  readonly playstyleHighlights: readonly string[];
  readonly accentColor: string;
  readonly heroSprite: {
    readonly atlasKey: string;
    readonly frame: string;
    readonly label: string;
  };
  readonly secondarySprite: {
    readonly atlasKey: string;
    readonly frame: string;
    readonly label: string;
  };
  readonly featuredUnits: readonly {
    readonly atlasKey: string;
    readonly frame: string;
    readonly label: string;
  }[];
}

/** Curated narrative framing per playable faction, shared between Learn, Lobby, and Matchmaking. */
export const FACTION_LORE_BY_TYPE: Record<
  FactionType,
  Pick<FactionPresentation, "subtitle" | "overview" | "playstyleHighlights" | "accentColor">
> = {
  [FactionType.Tivara]: {
    subtitle: "Desert Citadel & Ritual Siegecraft",
    overview:
      "Rooted in ancient sands and ritual stonework, Tivara blends resilient melee frontlines with cursed ranged " +
      "casters, venomous desert beasts, and formidable fortifications.",
    playstyleHighlights: [
      "Durable Anubian Mauler frontlines backed by spell-wielding Cursed Banshees",
      "Hall of Echoing Rites unlocks specialized creatures like Alchemists, Corpys, and Medusas",
      "Strong fire, frost, and healing rain spells for sustained pitched battles"
    ],
    accentColor: "#f0c46b"
  },
  [FactionType.Skaduwee]: {
    subtitle: "Shadow Frost & Swift Dominion",
    overview:
      "Emerging from frozen shadows, Skaduwee combines long-range Ravenmark archers and high-impact Umbramancers " +
      "with swift aerial Mirks, elusive Banshees, and icy ambush traps.",
    playstyleHighlights: [
      "Superior aerial scouting and harassment via the Owlery (Mirks & Banshees)",
      "High-output frost sorcery, freeze crowd-control, and healing support from Umbramancers",
      "Exclusive Thin Ice Piranhas traps and shadow ambush tactics"
    ],
    accentColor: "#63c6e8"
  }
};

const RANDOM_PRESENTATION: FactionPresentation = {
  value: null,
  themeKey: "random",
  name: "Random",
  subtitle: "Assigned at Match Start",
  shortTagline: "Mystery Pick",
  overview: "Leave fate to the sands and frost — randomly assigns either Tivara or Skaduwee when the match begins.",
  playstyleHighlights: [
    "Adapts to any matchup with a surprise faction reveal on match start",
    "Tests mastery across both desert siegecraft and shadow frost armies"
  ],
  accentColor: "#b8a8d9",
  heroSprite: {
    atlasKey: "factions",
    frame: "character_icons/tivara/maceman_male_lvl3.png",
    label: "Tivara Anubian Mauler"
  },
  secondarySprite: {
    atlasKey: "factions",
    frame: "character_icons/skaduwee/magician_female_lvl3.png",
    label: "Skaduwee Umbramancer"
  },
  featuredUnits: []
};

const TIVARA_PRESENTATION: FactionPresentation = {
  value: FactionType.Tivara,
  themeKey: "tivara",
  name: "Tivara",
  subtitle: FACTION_LORE_BY_TYPE[FactionType.Tivara].subtitle,
  shortTagline: "Desert Siege",
  overview: FACTION_LORE_BY_TYPE[FactionType.Tivara].overview,
  playstyleHighlights: FACTION_LORE_BY_TYPE[FactionType.Tivara].playstyleHighlights,
  accentColor: FACTION_LORE_BY_TYPE[FactionType.Tivara].accentColor,
  heroSprite: {
    atlasKey: "factions",
    frame: "character_icons/tivara/maceman_male_lvl3.png",
    label: "Anubian Mauler"
  },
  secondarySprite: {
    atlasKey: "factions",
    frame: "building_icons/tivara/sandhold.png",
    label: "Sandhold"
  },
  featuredUnits: [
    {
      atlasKey: "factions",
      frame: "character_icons/tivara/maceman_male_lvl3.png",
      label: "Anubian Mauler"
    },
    {
      atlasKey: "factions",
      frame: "character_icons/tivara/slingshot_female_lvl3.png",
      label: "Cursed Banshee"
    },
    {
      atlasKey: "factions",
      frame: "character_icons/tivara/archer_female.png",
      label: "Desert Archer"
    }
  ]
};

const SKADUWEE_PRESENTATION: FactionPresentation = {
  value: FactionType.Skaduwee,
  themeKey: "skaduwee",
  name: "Skaduwee",
  subtitle: FACTION_LORE_BY_TYPE[FactionType.Skaduwee].subtitle,
  shortTagline: "Shadow Frost",
  overview: FACTION_LORE_BY_TYPE[FactionType.Skaduwee].overview,
  playstyleHighlights: FACTION_LORE_BY_TYPE[FactionType.Skaduwee].playstyleHighlights,
  accentColor: FACTION_LORE_BY_TYPE[FactionType.Skaduwee].accentColor,
  heroSprite: {
    atlasKey: "factions",
    frame: "character_icons/skaduwee/magician_female_lvl3.png",
    label: "Umbramancer"
  },
  secondarySprite: {
    atlasKey: "factions",
    frame: "building_icons/skaduwee/frost_forge.png",
    label: "Frost Forge"
  },
  featuredUnits: [
    {
      atlasKey: "factions",
      frame: "character_icons/skaduwee/magician_female_lvl3.png",
      label: "Umbramancer"
    },
    {
      atlasKey: "factions",
      frame: "character_icons/skaduwee/ranged_female_lvl3.png",
      label: "Ravenmark"
    },
    {
      atlasKey: "factions",
      frame: "character_icons/skaduwee/owl.png",
      label: "Mirk Owl"
    }
  ]
};

export const FACTION_PRESENTATIONS: readonly FactionPresentation[] = [
  RANDOM_PRESENTATION,
  TIVARA_PRESENTATION,
  SKADUWEE_PRESENTATION
];

const PRESENTATION_BY_TYPE: Record<FactionType, FactionPresentation> = {
  [FactionType.Tivara]: TIVARA_PRESENTATION,
  [FactionType.Skaduwee]: SKADUWEE_PRESENTATION
};

export function getFactionPresentation(factionType: FactionType | null | undefined): FactionPresentation {
  if (factionType === null || factionType === undefined) {
    return RANDOM_PRESENTATION;
  }
  return PRESENTATION_BY_TYPE[factionType] ?? RANDOM_PRESENTATION;
}

export function getFactionThemeKey(factionType: FactionType | null | undefined): FactionPresentation["themeKey"] {
  return getFactionPresentation(factionType).themeKey;
}
