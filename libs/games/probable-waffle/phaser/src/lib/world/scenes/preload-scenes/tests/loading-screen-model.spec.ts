import {
  FactionType,
  ProbableWaffleAiDifficulty,
  ProbableWaffleGameInstanceType,
  ProbableWaffleLevels,
  ProbableWaffleMapEnum,
  ProbableWafflePlayerType,
  type ProbableWaffleGameInstance,
  type ProbableWafflePlayer
} from "@fuzzy-waddle/probable-waffle-protocol";
import {
  buildLoadingScreenModel,
  hslToHexColor,
  resolveLoadingMode,
  SKIRMISH_LOADING_BACKGROUNDS
} from "../loading-screen-model";

function makePlayer(overrides: {
  playerNumber: number;
  userId?: string | null;
  playerName?: string;
  playerType: ProbableWafflePlayerType;
  factionType?: FactionType;
  team?: number;
  playerPosition?: number;
  difficulty?: ProbableWaffleAiDifficulty;
}): ProbableWafflePlayer {
  return {
    playerNumber: overrides.playerNumber,
    playerController: {
      data: {
        userId: overrides.userId ?? null,
        playerDefinition: {
          player: {
            playerNumber: overrides.playerNumber,
            playerName: overrides.playerName,
            playerPosition: overrides.playerPosition,
            joined: true
          },
          playerType: overrides.playerType,
          factionType: overrides.factionType,
          team: overrides.team,
          difficulty: overrides.difficulty
        }
      }
    }
  } as unknown as ProbableWafflePlayer;
}

function makeGameInstance(
  type: ProbableWaffleGameInstanceType,
  players: ProbableWafflePlayer[],
  campaignContext?: ProbableWaffleGameInstance["gameInstanceMetadata"]["data"]["campaignContext"]
): ProbableWaffleGameInstance {
  return {
    gameInstanceMetadata: {
      data: {
        gameInstanceId: "test-game-instance",
        type,
        campaignContext
      }
    },
    players
  } as unknown as ProbableWaffleGameInstance;
}

describe("loading-screen-model", () => {
  const mapInfo = ProbableWaffleLevels[ProbableWaffleMapEnum.RiverCrossing];

  it("converts HSL values to exact 24-bit hex and CSS color strings", () => {
    expect(hslToHexColor(0, 100, 50)).toEqual({ hex: 0xff0000, css: "#ff0000" });
    expect(hslToHexColor(120, 100, 50)).toEqual({ hex: 0x00ff00, css: "#00ff00" });
    expect(hslToHexColor(240, 100, 50)).toEqual({ hex: 0x0000ff, css: "#0000ff" });
  });

  it("maps game instance types to loading modes", () => {
    expect(resolveLoadingMode(ProbableWaffleGameInstanceType.Campaign)).toBe("campaign");
    expect(resolveLoadingMode(ProbableWaffleGameInstanceType.Skirmish)).toBe("skirmish");
    expect(resolveLoadingMode(ProbableWaffleGameInstanceType.SelfHosted)).toBe("multiplayer");
    expect(resolveLoadingMode(ProbableWaffleGameInstanceType.Matchmaking)).toBe("multiplayer");
    expect(resolveLoadingMode(ProbableWaffleGameInstanceType.Replay)).toBe("replay");
  });

  it("builds campaign briefing metadata and requires Space to continue", () => {
    const gameInstance = makeGameInstance(
      ProbableWaffleGameInstanceType.Campaign,
      [
        makePlayer({
          playerNumber: 1,
          userId: "user-1",
          playerName: "Commander",
          playerType: ProbableWafflePlayerType.Human,
          factionType: FactionType.Tivara,
          playerPosition: 0
        })
      ],
      {
        campaignId: "ashes-of-the-ancients",
        catalogVersion: 1,
        chapterId: "two-homelands",
        missionId: "cyclops-and-sheep",
        missionRevision: 1,
        runId: "run-1",
        difficulty: "hard",
        selectedLoadoutIds: [],
        loadoutSnapshotHash: "hash",
        seenCinematicIds: []
      } as ProbableWaffleGameInstance["gameInstanceMetadata"]["data"]["campaignContext"]
    );

    const model = buildLoadingScreenModel(gameInstance, mapInfo);

    expect(model.mode).toBe("campaign");
    expect(model.requiresContinueToStart).toBe(true);
    expect(model.isNetworkedMultiplayer).toBe(false);
    expect(model.modeBadge).toBe("CAMPAIGN • HARD");
    expect(model.campaign?.missionTitle).toBe("Cyclops & Sheep");
    expect(model.campaign?.briefing).toContain("Cyclops");
    expect(model.campaign?.objectiveSummaries.length).toBeGreaterThan(0);
    expect(model.backgroundImagePath).toBe("assets/probable-waffle/campaign/chapters/two-homelands.webp");
    expect(model.backgroundTextureKey).toBe(
      `loading-bg-${encodeURIComponent("assets/probable-waffle/campaign/chapters/two-homelands.webp")}`
    );
  });

  it("builds skirmish and multiplayer player cards with factions, teams, start positions, and excludes open slots", () => {
    const gameInstance = makeGameInstance(ProbableWaffleGameInstanceType.SelfHosted, [
      makePlayer({
        playerNumber: 2,
        playerType: ProbableWafflePlayerType.AI,
        factionType: FactionType.Skaduwee,
        difficulty: ProbableWaffleAiDifficulty.Hard,
        team: 2,
        playerPosition: 1
      }),
      makePlayer({
        playerNumber: 3,
        playerType: ProbableWafflePlayerType.NetworkOpen
      }),
      makePlayer({
        playerNumber: 1,
        userId: "user-alpha",
        playerName: "Alice",
        playerType: ProbableWafflePlayerType.Human,
        factionType: FactionType.Tivara,
        team: 1,
        playerPosition: 0
      })
    ]);

    const model = buildLoadingScreenModel(gameInstance, mapInfo, 1);

    expect(model.mode).toBe("multiplayer");
    expect(model.requiresContinueToStart).toBe(false);
    expect(model.isNetworkedMultiplayer).toBe(true);
    expect(model.backgroundImagePath).toBe(SKIRMISH_LOADING_BACKGROUNDS[1]);
    expect(model.backgroundTextureKey).toBe(`loading-bg-${encodeURIComponent(SKIRMISH_LOADING_BACKGROUNDS[1])}`);
    expect(model.players).toHaveLength(2);

    const [p1, p2] = model.players;
    expect(p1?.displayName).toBe("Alice");
    expect(p1?.factionName).toBe("Tivara");
    expect(p1?.playerPosition).toBe(0);
    expect(p1?.readyKey).toBe("user:user-alpha");
    expect(p1?.avatarTextureKey).toBe("loading-avatar-user-alpha");

    expect(p2?.displayName).toBe("AI (Hard)");
    expect(p2?.factionName).toBe("Skaduwee");
    expect(p2?.playerPosition).toBe(1);
    expect(p2?.readyKey).toBe("player:2");
    expect(p2?.avatarTextureKey).toBe(`loading-bot-avatar-${encodeURIComponent(p2?.avatarSeed ?? "")}`);
    expect(model.spectators).toEqual([]);
  });

  it("exposes spectator display names on the loading screen model (#1023)", () => {
    const gameInstance = makeGameInstance(ProbableWaffleGameInstanceType.Skirmish, [
      makePlayer({
        playerNumber: 1,
        playerName: "Player 1",
        playerType: ProbableWafflePlayerType.AI
      }),
      makePlayer({
        playerNumber: 2,
        playerName: "Player 2",
        playerType: ProbableWafflePlayerType.AI
      })
    ]);
    gameInstance.spectators = [
      { data: { userId: "host", displayName: "Jernej" } } as never,
      { data: { userId: null, displayName: "   " } } as never
    ];

    const model = buildLoadingScreenModel(gameInstance, mapInfo, 0);
    expect(model.spectators).toEqual(["Jernej", "Spectator 2"]);
  });
});
