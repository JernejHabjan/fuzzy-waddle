export type GameCreditScope =
  | "aota"
  | "market-below"
  | "trump-defense"
  | "little-muncher"
  | "fly-squasher"
  | "shared";

export type AttributionFilterScope = GameCreditScope | "all";

export interface Attribution {
  type: string;
  name: string;
  url?: string;
  reason?: string;
  obtained?: string;
  license?: {
    name?: string;
    url?: string;
  };
  author?: string;
  games?: GameCreditScope[];
}

export interface GroupedAttribution {
  type: string;
  items: Attribution[];
}

export const GAME_CREDIT_SCOPES: readonly { id: AttributionFilterScope; label: string }[] = [
  { id: "all", label: "All Games" },
  { id: "aota", label: "Ashes of the Ancients" },
  { id: "market-below", label: "The Market Below" },
  { id: "trump-defense", label: "Trump Defense 2016" },
  { id: "little-muncher", label: "Little Muncher" },
  { id: "fly-squasher", label: "Fly Squasher" },
  { id: "shared", label: "Shared / Platform" }
];

export function filterAttributionsByGame(
  attributions: readonly Attribution[],
  scope: AttributionFilterScope,
  includeShared = false
): Attribution[] {
  if (scope === "all") {
    return [...attributions];
  }
  return attributions.filter((entry) => {
    const games = entry.games;
    if (!games || games.length === 0) {
      return includeShared || scope === "shared";
    }
    if (games.includes(scope)) {
      return true;
    }
    return includeShared && games.includes("shared");
  });
}

export function groupAttributionsByType(attributions: readonly Attribution[]): GroupedAttribution[] {
  const grouped: Record<string, Attribution[]> = {};
  for (const attribution of attributions) {
    if (!grouped[attribution.type]) {
      grouped[attribution.type] = [];
    }
    grouped[attribution.type]!.push(attribution);
  }
  return Object.keys(grouped)
    .sort()
    .map((type) => ({
      type,
      items: grouped[type]!.sort((a, b) => a.name.localeCompare(b.name))
    }));
}
