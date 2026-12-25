import {
  FactionType,
  GameSetupHelpers,
  ProbableWaffleAiDifficulty,
  ProbableWaffleGameInstanceType,
  ProbableWafflePlayerType,
  type ProbableWaffleGameInstance,
  type ProbableWaffleMapData,
  type ProbableWafflePlayer
} from "@fuzzy-waddle/probable-waffle-protocol";
import { FactionDefinitions } from "@fuzzy-waddle/probable-waffle-gameplay";
import { AOTA_CAMPAIGN_CONTENT_REGISTRY } from "../../../campaign/campaign-content";

/** Loading presentation mode derived from {@link ProbableWaffleGameInstanceType}. */
export type LoadingScreenMode = "campaign" | "skirmish" | "multiplayer" | "replay";

/** Per-player display card rendered on skirmish and multiplayer loading screens. */
export interface LoadingPlayerCard {
  readonly playerNumber: number;
  readonly userId: string | null;
  readonly displayName: string;
  readonly playerType: ProbableWafflePlayerType;
  readonly isHuman: boolean;
  readonly isAi: boolean;
  readonly factionType?: FactionType;
  readonly factionName: string;
  readonly team?: number;
  readonly playerPosition?: number;
  readonly colorHex: number;
  readonly colorCss: string;
  readonly avatarSeed: string;
  readonly avatarTextureKey: string;
  /** Stable identifier matching ReadyBarrier's player ready keys. */
  readonly readyKey: string;
}

/** Mission briefing metadata rendered on campaign loading screens. */
export interface CampaignLoadingInfo {
  readonly campaignTitle: string;
  readonly chapterTitle: string;
  readonly missionTitle: string;
  readonly environment: string;
  readonly factionLabel: string;
  readonly difficultyLabel: string;
  readonly briefing: string;
  readonly objectiveSummaries: readonly string[];
}

/** Immutable view-model consumed by Boot and PreloadProbableWaffle views. */
export interface LoadingScreenModel {
  readonly mode: LoadingScreenMode;
  readonly modeBadge: string;
  readonly requiresContinueToStart: boolean;
  readonly isNetworkedMultiplayer: boolean;
  readonly mapName: string;
  readonly mapDescription: string;
  readonly mapDimensionsLabel: string;
  readonly mapThumbnailPath: string;
  readonly mapThumbnailTextureKey: string;
  readonly backgroundImagePath: string;
  readonly backgroundTextureKey: string;
  readonly mapInfo: ProbableWaffleMapData["mapInfo"];
  readonly players: readonly LoadingPlayerCard[];
  readonly spectators: readonly string[];
  readonly campaign?: CampaignLoadingInfo;
}

// TODO(#951): Replace AI-generated skirmish/multiplayer loading background images with final human-authored artwork.
export const SKIRMISH_LOADING_BACKGROUNDS: readonly [string, ...string[]] = [
  "assets/probable-waffle/loading/skirmish-river-valley.png",
  "assets/probable-waffle/loading/skirmish-volcanic-highlands.png",
  "assets/probable-waffle/loading/skirmish-coastal-citadel.png"
];

const SESSION_SKIRMISH_BACKGROUND_INDEX = Math.floor(Math.random() * SKIRMISH_LOADING_BACKGROUNDS.length);

/** Converts HSL (h: 0-360, s: 0-100, l: 0-100) into a 24-bit integer and CSS hex string. */
export function hslToHexColor(hue: number, saturation: number, lightness: number): { hex: number; css: string } {
  const s = Math.max(0, Math.min(100, saturation)) / 100;
  const l = Math.max(0, Math.min(100, lightness)) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const hPrime = (((hue % 360) + 360) % 360) / 60;
  const x = c * (1 - Math.abs((hPrime % 2) - 1));

  let r1 = 0;
  let g1 = 0;
  let b1 = 0;
  if (hPrime < 1) {
    [r1, g1, b1] = [c, x, 0];
  } else if (hPrime < 2) {
    [r1, g1, b1] = [x, c, 0];
  } else if (hPrime < 3) {
    [r1, g1, b1] = [0, c, x];
  } else if (hPrime < 4) {
    [r1, g1, b1] = [0, x, c];
  } else if (hPrime < 5) {
    [r1, g1, b1] = [x, 0, c];
  } else {
    [r1, g1, b1] = [c, 0, x];
  }

  const m = l - c / 2;
  const r = Math.round((r1 + m) * 255);
  const g = Math.round((g1 + m) * 255);
  const b = Math.round((b1 + m) * 255);
  const hex = (r << 16) | (g << 8) | b;
  const css = `#${hex.toString(16).padStart(6, "0")}`;
  return { hex, css };
}

/** Maps a game instance type to the corresponding loading screen mode. */
export function resolveLoadingMode(type: ProbableWaffleGameInstanceType): LoadingScreenMode {
  switch (type) {
    case ProbableWaffleGameInstanceType.Campaign:
      return "campaign";
    case ProbableWaffleGameInstanceType.Matchmaking:
    case ProbableWaffleGameInstanceType.SelfHosted:
      return "multiplayer";
    case ProbableWaffleGameInstanceType.Replay:
      return "replay";
    case ProbableWaffleGameInstanceType.Skirmish:
    case ProbableWaffleGameInstanceType.InstantGame:
    default:
      return "skirmish";
  }
}

/** Builds a deterministic, Phaser-independent loading screen model from the active game instance and map. */
export function buildLoadingScreenModel(
  gameInstance: ProbableWaffleGameInstance,
  mapInfo: ProbableWaffleMapData,
  skirmishBackgroundIndex: number = SESSION_SKIRMISH_BACKGROUND_INDEX
): LoadingScreenModel {
  const metadata = gameInstance.gameInstanceMetadata.data;
  const mode = resolveLoadingMode(metadata.type);
  const isNetworkedMultiplayer =
    metadata.type === ProbableWaffleGameInstanceType.Matchmaking ||
    metadata.type === ProbableWaffleGameInstanceType.SelfHosted;
  const maxPlayers = Math.max(1, mapInfo.mapInfo.startPositionsOnTile.length);
  const gameInstanceId = metadata.gameInstanceId;

  const players = buildPlayerCards(gameInstance.players, maxPlayers, gameInstanceId);
  const spectators = (gameInstance.spectators ?? []).map((spectator, index) => {
    const trimmed = spectator.data.displayName?.trim();
    return trimmed || `Spectator ${index + 1}`;
  });
  const campaignResult = mode === "campaign" ? buildCampaignInfo(gameInstance, mapInfo) : undefined;
  const campaign = campaignResult?.info;
  const normalizedIndex =
    ((skirmishBackgroundIndex % SKIRMISH_LOADING_BACKGROUNDS.length) + SKIRMISH_LOADING_BACKGROUNDS.length) %
    SKIRMISH_LOADING_BACKGROUNDS.length;
  const fallbackBackground = SKIRMISH_LOADING_BACKGROUNDS[normalizedIndex] ?? SKIRMISH_LOADING_BACKGROUNDS[0];
  const backgroundImagePath = campaignResult?.chapterArtworkPath || fallbackBackground;

  return {
    mode,
    modeBadge: resolveModeBadge(mode, campaign?.difficultyLabel),
    requiresContinueToStart: mode === "campaign",
    isNetworkedMultiplayer,
    mapName: mapInfo.name,
    mapDescription: mapInfo.presentation.description,
    mapDimensionsLabel: `${mapInfo.mapInfo.widthTiles} x ${mapInfo.mapInfo.heightTiles} • ${maxPlayers} Players`,
    mapThumbnailPath: mapInfo.presentation.imagePath,
    mapThumbnailTextureKey: `loading-map-thumb-${mapInfo.id}`,
    backgroundImagePath,
    backgroundTextureKey: `loading-bg-${encodeURIComponent(backgroundImagePath)}`,
    mapInfo: mapInfo.mapInfo,
    players,
    spectators,
    campaign
  };
}

function resolveModeBadge(mode: LoadingScreenMode, difficultyLabel?: string): string {
  switch (mode) {
    case "campaign":
      return difficultyLabel ? `CAMPAIGN • ${difficultyLabel.toUpperCase()}` : "CAMPAIGN";
    case "multiplayer":
      return "MULTIPLAYER";
    case "replay":
      return "REPLAY";
    case "skirmish":
      return "SKIRMISH";
  }
}

function buildPlayerCards(
  players: readonly ProbableWafflePlayer[],
  maxPlayers: number,
  gameInstanceId: string | undefined
): LoadingPlayerCard[] {
  const cards: LoadingPlayerCard[] = [];

  for (const player of players) {
    const def = player.playerController.data.playerDefinition;
    if (!def || def.playerType === ProbableWafflePlayerType.NetworkOpen) {
      continue;
    }

    const playerNumber = def.player.playerNumber;
    const isHuman = def.playerType === ProbableWafflePlayerType.Human;
    const isAi = def.playerType === ProbableWafflePlayerType.AI;
    const userId = player.playerController.data.userId ?? null;
    const factionName = resolveFactionName(def.factionType);
    const displayName = resolvePlayerDisplayName(def.player.playerName, playerNumber, isAi, def.difficulty);
    const color = resolvePlayerColor(playerNumber, maxPlayers, gameInstanceId);
    const avatarSeed = userId ?? `pw-p${playerNumber}-${displayName}`;
    const readyKey = userId ? `user:${userId}` : `player:${playerNumber}`;

    cards.push({
      playerNumber,
      userId,
      displayName,
      playerType: def.playerType,
      isHuman,
      isAi,
      factionType: def.factionType,
      factionName,
      team: def.team,
      playerPosition: def.player.playerPosition,
      colorHex: color.hex,
      colorCss: color.css,
      avatarSeed,
      avatarTextureKey: `${isAi ? "loading-bot-avatar" : "loading-avatar"}-${encodeURIComponent(avatarSeed)}`,
      readyKey
    });
  }

  return cards.sort((a, b) => {
    const teamA = a.team ?? Number.MAX_SAFE_INTEGER;
    const teamB = b.team ?? Number.MAX_SAFE_INTEGER;
    if (teamA !== teamB) return teamA - teamB;
    return a.playerNumber - b.playerNumber;
  });
}

function resolvePlayerColor(
  playerNumber: number,
  maxPlayers: number,
  gameInstanceId: string | undefined
): { hex: number; css: string } {
  if (playerNumber <= 0) {
    return { hex: 0x94a3b8, css: "#94a3b8" };
  }
  const hsl = GameSetupHelpers.getHslColorForPlayer(playerNumber, maxPlayers, gameInstanceId);
  return hslToHexColor(hsl.hue, hsl.saturation, hsl.lightness);
}

function resolveFactionName(factionType: FactionType | undefined): string {
  const match = FactionDefinitions.factions.find((entry) => entry.type === factionType);
  if (match) {
    return match.value.name;
  }
  return factionType === undefined ? "Random" : "Unknown";
}

function resolvePlayerDisplayName(
  playerName: string | undefined,
  playerNumber: number,
  isAi: boolean,
  difficulty: ProbableWaffleAiDifficulty | undefined
): string {
  const trimmed = playerName?.trim();
  if (trimmed) {
    return trimmed;
  }
  if (isAi) {
    return `AI (${resolveDifficultyLabel(difficulty)})`;
  }
  return `Player ${playerNumber}`;
}

function resolveDifficultyLabel(difficulty: ProbableWaffleAiDifficulty | undefined): string {
  switch (difficulty) {
    case ProbableWaffleAiDifficulty.Easy:
      return "Easy";
    case ProbableWaffleAiDifficulty.Hard:
      return "Hard";
    case ProbableWaffleAiDifficulty.Medium:
    default:
      return "Normal";
  }
}

function buildCampaignInfo(
  gameInstance: ProbableWaffleGameInstance,
  mapInfo: ProbableWaffleMapData
): { info: CampaignLoadingInfo; chapterArtworkPath?: string } {
  const ctx = gameInstance.gameInstanceMetadata.data.campaignContext;
  if (!ctx) {
    return {
      info: {
        campaignTitle: "Campaign",
        chapterTitle: "",
        missionTitle: mapInfo.name,
        environment: "",
        factionLabel: "",
        difficultyLabel: "Normal",
        briefing: mapInfo.presentation.description,
        objectiveSummaries: []
      }
    };
  }

  let missionTitle = mapInfo.name;
  let environment = "";
  let factionLabel = "";
  let briefing = mapInfo.presentation.description;
  let objectiveSummaries: readonly string[] = [];
  let chapterTitle = "";
  let chapterArtworkPath: string | undefined;
  let campaignTitle = "Ashes of the Ancients";

  try {
    const mission = AOTA_CAMPAIGN_CONTENT_REGISTRY.getMission(ctx.missionId);
    missionTitle = mission.catalogue.title;
    environment = mission.catalogue.environment;
    factionLabel = formatCampaignFaction(mission.catalogue.faction);
    briefing = mission.catalogue.briefing;
    objectiveSummaries = mission.catalogue.objectiveSummaries;
  } catch {
    // Fall back to map metadata if the mission id is not registered in the static bundle.
  }

  try {
    const campaign = AOTA_CAMPAIGN_CONTENT_REGISTRY.getCampaign(ctx.campaignId);
    const chapter = campaign.chapters.find((entry) => entry.id === ctx.chapterId);
    if (chapter) {
      chapterTitle = chapter.title;
      // TODO(#951): Replace AI-generated campaign chapter artwork with final human-authored assets.
      chapterArtworkPath = chapter.artwork?.desktopSrc;
    }
  } catch {
    // Keep default campaign title when registry lookup fails.
  }

  return {
    info: {
      campaignTitle,
      chapterTitle,
      missionTitle,
      environment,
      factionLabel,
      difficultyLabel: capitalize(ctx.difficulty ?? "normal"),
      briefing,
      objectiveSummaries
    },
    chapterArtworkPath
  };
}

function formatCampaignFaction(faction: string): string {
  if (!faction) return "";
  return faction
    .split("-")
    .map((part) => capitalize(part))
    .join(" ");
}

function capitalize(value: string): string {
  if (!value) return "";
  return value.charAt(0).toUpperCase() + value.slice(1);
}
