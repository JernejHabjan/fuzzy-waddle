import { provideZonelessChangeDetection } from "@angular/core";
import {
  GAME_SAVE_FORMAT_VERSION,
  SKIRMISH_REPLAY_COMPATIBILITY,
  SKIRMISH_REPLAY_FORMAT,
  GameSaveKind,
  GameSaveScope,
  GameSaveSyncState,
  ProbableWaffleGameInstanceType,
  ProbableWaffleLevels,
  ProbableWaffleMapEnum,
  type ProbableWaffleGameInstanceData
} from "@fuzzy-waddle/probable-waffle-protocol";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { ReplayComponent } from "./replay.component";
import { GameLengthPipe } from "../../pipes/game-length.pipe";
import { gameInstanceClientServiceStub } from "../../communicators/game-instance-client.service.stub";
import { GameInstanceClientService } from "../../communicators/game-instance-client.service";
import { provideRouter } from "@angular/router";
import { GameSaveService } from "../../services/game-save/game-save.service";
import { GameSaveServiceStub } from "../../services/game-save/game-save.service.stub";

describe("ReplayComponent", () => {
  let component: ReplayComponent;
  let fixture: ComponentFixture<ReplayComponent>;
  const saves = new GameSaveServiceStub();

  beforeEach(async () => {
    saves.records = [];
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        provideZonelessChangeDetection(),
        { provide: GameInstanceClientService, useValue: gameInstanceClientServiceStub },
        { provide: GameSaveService, useValue: saves }
      ],
      imports: [ReplayComponent, GameLengthPipe]
    }).compileComponents();

    fixture = TestBed.createComponent(ReplayComponent);
    component = fixture.componentInstance;
  });

  it("should create", () => {
    fixture.detectChanges();
    expect(component).toBeTruthy();
  });

  it("lists compatible Skirmish archives, excludes campaign archives, and launches the selected replay", async () => {
    saves.records = [
      {
        id: "replay",
        formatVersion: GAME_SAVE_FORMAT_VERSION,
        scope: GameSaveScope.Skirmish,
        kind: GameSaveKind.Archive,
        createdAt: "2026-01-01",
        updatedAt: "2026-01-01",
        revision: 1,
        syncState: GameSaveSyncState.Local,
        gameInstanceData: {
          gameInstanceMetadataData: {
            type: ProbableWaffleGameInstanceType.Replay,
            gameInstanceId: "test",
            rndSeed: 1,
            startOptions: {
              replayData: {
                version: SKIRMISH_REPLAY_FORMAT,
                compatibilityVersion: SKIRMISH_REPLAY_COMPATIBILITY,
                mapId: ProbableWaffleMapEnum.RiverCrossing,
                seed: 1,
                endTick: 30,
                players: [],
                commands: [],
                commandOutcomes: [],
                debugData: { tickDigests: [], desyncDiagnostics: [] }
              }
            }
          },
          gameModeData: { map: ProbableWaffleMapEnum.RiverCrossing }
        } as ProbableWaffleGameInstanceData
      }
    ];
    const skirmish = saves.records[0];
    saves.records.push({ ...skirmish, id: "campaign", scope: GameSaveScope.Campaign });
    const launch = jest.spyOn(gameInstanceClientServiceStub, "startReplay");
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain("Loading replays");
    await Promise.resolve();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain(ProbableWaffleLevels[ProbableWaffleMapEnum.RiverCrossing].name);
    expect(fixture.nativeElement.textContent).toContain("0:01");
    const watchButtons = Array.from(
      fixture.nativeElement.querySelectorAll("button") as NodeListOf<HTMLButtonElement>
    ).filter((button) => button.textContent?.trim() === "Watch");
    expect(watchButtons).toHaveLength(1);
    watchButtons[0].click();
    expect(launch).toHaveBeenCalledWith(skirmish.gameInstanceData);
    launch.mockRestore();
  });
});
