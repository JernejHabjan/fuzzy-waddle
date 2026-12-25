import { TestBed } from "@angular/core/testing";
import {
  type CampaignGameSaveContext,
  type ProbableWaffleGameInstanceData,
  type SaveGameRequest,
  ProbableWaffleGameInstance,
  ProbableWaffleGameInstanceType,
  SKIRMISH_REPLAY_COMPATIBILITY,
  SKIRMISH_REPLAY_FORMAT
} from "@fuzzy-waddle/probable-waffle-protocol";
import {
  AOTA_CAMPAIGN_CONTENT_REGISTRY,
  ASHES_OF_THE_ANCIENTS_CAMPAIGN_ID,
  createCampaignMissionRuntimeState
} from "@fuzzy-waddle/probable-waffle-campaign";
import { GameSaveService } from "../game-save.service";
import { GameSaveCodecService } from "../game-save-codec.service";
import { GameSaveCodecServiceStub } from "../game-save-codec.service.stub";
import { GameSaveRepository } from "../game-save.repository";
import { GameSaveRepositoryStub } from "../game-save.repository.stub";

describe("GameSaveService", () => {
  let service: GameSaveService;
  const runtime = createCampaignMissionRuntimeState(
    ASHES_OF_THE_ANCIENTS_CAMPAIGN_ID,
    AOTA_CAMPAIGN_CONTENT_REGISTRY.getMission("dreams")
  );
  const data = {
    gameInstanceMetadataData: { gameInstanceId: "run-1" },
    gameStateData: { campaignMission: runtime }
  } as ProbableWaffleGameInstanceData;
  const campaign = (runId = "run-1"): CampaignGameSaveContext => ({
    campaignId: ASHES_OF_THE_ANCIENTS_CAMPAIGN_ID,
    chapterId: "prologue",
    missionId: "dreams",
    runId,
    missionRevision: runtime.missionRevision,
    runtimeSchemaVersion: runtime.schemaVersion,
    profileRevision: 0,
    participantCount: 1
  });
  beforeEach(() => {
    localStorage.clear();
    TestBed.configureTestingModule({
      providers: [
        { provide: GameSaveCodecService, useClass: GameSaveCodecServiceStub },
        { provide: GameSaveRepository, useClass: GameSaveRepositoryStub }
      ]
    });
    service = TestBed.inject(GameSaveService);
  });
  it("freezes the world before repository awaits while the caller resumes simulation", async () => {
    const input = structuredClone(data);
    const state = input.gameStateData;
    if (!state) throw new Error("missing test game state");
    state.simulationTick = 200;
    const pending = service.save({
      scope: "campaign",
      kind: "quicksave",
      gameInstanceData: input,
      campaign: campaign()
    });
    state.simulationTick = 900;
    const saved = await pending;
    expect(saved.gameInstanceData.gameStateData?.simulationTick).toBe(200);
    expect(saved.gameInstanceData).not.toBe(input);
  });
  it("continues from the newest valid manual or automatic campaign save", async () => {
    await service.save({
      scope: "campaign",
      kind: "manual",
      name: "Before battle",
      gameInstanceData: data,
      campaign: campaign()
    });
    const record = await service.continueCampaignMission("dreams");
    expect(record?.name).toBe("Before battle");
  });
  it("retains at most ten autosaves for a campaign mission", async () => {
    for (let index = 0; index < 11; index++)
      await service.save({
        scope: "campaign",
        kind: "autosave",
        gameInstanceData: data,
        campaign: campaign()
      });
    expect((await service.list()).length).toBe(10);
  });
  it("retains ten autosaves independently for separate mission runs", async () => {
    for (let index = 0; index < 11; index++) {
      await service.save({
        scope: "campaign",
        kind: "autosave",
        gameInstanceData: data,
        campaign: campaign("run-a")
      });
      await service.save({
        scope: "campaign",
        kind: "autosave",
        gameInstanceData: data,
        campaign: campaign("run-b")
      });
    }
    expect((await service.list()).length).toBe(20);
  });
  it("overwrites only a named save from the same campaign mission", async () => {
    const original = await service.save({
      scope: "campaign",
      kind: "manual",
      name: "Before battle",
      gameInstanceData: data,
      campaign: campaign()
    });
    const replacement = await service.save({
      scope: "campaign",
      kind: "manual",
      name: "After battle",
      overwriteSaveId: original.id,
      gameInstanceData: data,
      campaign: campaign()
    });
    expect(replacement.id).toBe(original.id);
    expect(replacement.revision).toBe(2);
    expect((await service.list()).map((save) => save.name)).toEqual(["After battle"]);
  });
  it("keeps one quicksave slot for the current campaign mission", async () => {
    const first = await service.save({
      scope: "campaign",
      kind: "quicksave",
      name: "Quick Save",
      gameInstanceData: data,
      campaign: campaign()
    });
    const second = await service.save({
      scope: "campaign",
      kind: "quicksave",
      name: "Quick Save",
      gameInstanceData: data,
      campaign: campaign()
    });
    expect(second.id).toBe(first.id);
    expect(second.revision).toBe(2);
    expect((await service.list()).filter((save) => save.kind === "quicksave")).toHaveLength(1);
  });

  it("keeps the longest capture from each recording when manual saves and shutdown overlap", async () => {
    const game = new ProbableWaffleGameInstance();
    const metadata = game.gameInstanceMetadata.data;
    metadata.type = ProbableWaffleGameInstanceType.Replay;
    const capture = (replayArchiveSaveId: string, endTick: number, thumbnail?: string): SaveGameRequest => {
      metadata.startOptions = {
        ...metadata.startOptions,
        replayData: {
          version: SKIRMISH_REPLAY_FORMAT,
          compatibilityVersion: SKIRMISH_REPLAY_COMPATIBILITY,
          seed: metadata.rndSeed,
          endTick,
          players: [],
          commands: []
        }
      };
      return { scope: "skirmish", kind: "archive", gameInstanceData: game.data, replayArchiveSaveId, thumbnail };
    };

    const manual = service.save(capture("first-recording", 100, "thumbnail"));
    const finished = service.save(capture("first-recording", 400, ""));
    const lateManual = service.save(capture("first-recording", 200, "thumbnail"));
    const otherMatch = service.save(capture("second-recording", 300));
    const [first, latest, late, other] = await Promise.all([manual, finished, lateManual, otherMatch]);

    expect(await service.list()).toHaveLength(2);
    expect(latest).toMatchObject({ id: first.id, createdAt: first.createdAt, revision: 2, thumbnail: first.thumbnail });
    expect(late).toEqual(latest);
    expect(late.gameInstanceData.gameInstanceMetadataData?.startOptions.replayData?.endTick).toBe(400);
    expect(other.id).not.toBe(first.id);
  });
  it("does not offer a campaign replay archive as a continue save", async () => {
    await service.save({
      scope: "campaign",
      kind: "archive",
      gameInstanceData: {
        ...data,
        gameInstanceMetadataData: {
          ...data.gameInstanceMetadataData,
          type: ProbableWaffleGameInstanceType.Replay
        }
      } as ProbableWaffleGameInstanceData,
      campaign: campaign()
    });
    expect(await service.continueCampaignMission("dreams")).toBeUndefined();
  });
});
