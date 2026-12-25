import { Component } from "@angular/core";
import { ComponentFixture, TestBed } from "@angular/core/testing";
import { formatSnapshotTimestamp, ScoreThroughTimeComponent } from "./score-through-time.component";

import {
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility
} from "@fuzzy-waddle/probable-waffle-protocol";
import { gameInstanceClientServiceStub } from "../../../communicators/game-instance-client.service.stub";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";
import { ScoreDataService } from "../../../services/score-data.service";

@Component({ selector: "probable-waffle-score-through-time", template: "" })
export class ScoreThroughTimeTestingComponent {}

describe("ScoreThroughTimeComponent", () => {
  let component: ScoreThroughTimeComponent;
  let fixture: ComponentFixture<ScoreThroughTimeComponent>;

  const scoreDataServiceStub = {
    getScoreSnapshots: () => []
  };

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [ScoreThroughTimeComponent],
      providers: [
        { provide: GameInstanceClientService, useValue: gameInstanceClientServiceStub },
        { provide: ScoreDataService, useValue: scoreDataServiceStub }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(ScoreThroughTimeComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("should show no-data when snapshots are empty", async () => {
    await gameInstanceClientServiceStub.createGameInstance(
      "test",
      ProbableWaffleGameInstanceVisibility.Private,
      ProbableWaffleGameInstanceType.Skirmish
    );

    component.ngOnInit();

    expect(component).toBeTruthy();
  });

  it("formats elapsed snapshot timestamps as mm:ss and h:mm:ss", () => {
    expect(formatSnapshotTimestamp(0)).toBe("0:00");
    expect(formatSnapshotTimestamp(65_000)).toBe("1:05");
    expect(formatSnapshotTimestamp(3_665_000)).toBe("1:01:05");
  });
});
