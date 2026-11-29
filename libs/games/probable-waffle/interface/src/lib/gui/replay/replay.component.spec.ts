import { provideZonelessChangeDetection } from "@angular/core";
import { GAME_SAVE_FORMAT_VERSION, GameSaveKind, GameSaveScope, GameSaveSyncState,
  ProbableWaffleGameInstanceType, type ProbableWaffleGameInstanceData } from "@fuzzy-waddle/probable-waffle-protocol";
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
    }).overrideComponent(ReplayComponent, { set: { template: "{{ gameInstanceDataRecords.length }}" } }).compileComponents();

    fixture = TestBed.createComponent(ReplayComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("renders asynchronously loaded replay records", async () => {
    saves.records = [{
      id: "replay", formatVersion: GAME_SAVE_FORMAT_VERSION, scope: GameSaveScope.Skirmish,
      kind: GameSaveKind.Manual, createdAt: "2026-01-01", updatedAt: "2026-01-01", revision: 1,
      syncState: GameSaveSyncState.Local,
      gameInstanceData: {
        gameInstanceMetadataData: { type: ProbableWaffleGameInstanceType.Replay }
      } as ProbableWaffleGameInstanceData
    }];
    await component.ngOnInit();
    await fixture.whenStable();
    expect(fixture.nativeElement.textContent).toContain("1");
  });
});
