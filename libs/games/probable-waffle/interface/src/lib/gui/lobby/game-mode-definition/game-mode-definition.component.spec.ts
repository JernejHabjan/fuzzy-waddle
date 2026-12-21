import { ComponentFixture, TestBed } from "@angular/core/testing";
import { GameModeDefinitionComponent } from "./game-mode-definition.component";
import { FormsModule } from "@angular/forms";
import { Component, provideZonelessChangeDetection } from "@angular/core";
import {
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility,
  ProbableWaffleMapEnum
} from "@fuzzy-waddle/probable-waffle-protocol";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";
import { gameInstanceClientServiceStub } from "../../../communicators/game-instance-client.service.stub";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { authServiceStub } from "@fuzzy-waddle/platform-identity/client/auth/auth.service.stub";

@Component({
  selector: "probable-waffle-game-mode-definition",
  template: "",
  standalone: true,
  imports: []
})
export class GameModeDefinitionTestingComponent {}

describe("GameModeDefinitionComponent", () => {
  let component: GameModeDefinitionComponent;
  let fixture: ComponentFixture<GameModeDefinitionComponent>;
  let service: typeof gameInstanceClientServiceStub;

  beforeEach(async () => {
    service = { ...gameInstanceClientServiceStub };
    await TestBed.configureTestingModule({
      imports: [GameModeDefinitionComponent, FormsModule],
      providers: [
        provideZonelessChangeDetection(),
        { provide: GameInstanceClientService, useValue: service },
        { provide: AuthService, useValue: authServiceStub }
      ]
    }).compileComponents();

    fixture = TestBed.createComponent(GameModeDefinitionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
  });

  it("sends each newly selected setup value", async () => {
    const instance = await service.createGameInstance(
      "Lobby",
      ProbableWaffleGameInstanceVisibility.Public,
      ProbableWaffleGameInstanceType.SelfHosted
    );
    if (!instance.gameMode) throw new Error("Expected game mode");
    instance.gameMode.data.map = ProbableWaffleMapEnum.RiverCrossing;
    jest.spyOn(instance, "isHost").mockReturnValue(true);
    service.gameInstance = instance;
    const send = jest.spyOn(service, "gameModeChanged");
    fixture.destroy();
    fixture = TestBed.createComponent(GameModeDefinitionComponent);
    fixture.detectChanges();
    await fixture.whenStable();

    const unitCapSelect = fixture.nativeElement.querySelector("#unitCap") as HTMLSelectElement;
    // Options: 50 (0), 75 (1), 100 (2), 150 (3), 200 (4), Unlimited (5)
    unitCapSelect.selectedIndex = 3;
    unitCapSelect.dispatchEvent(new Event("change"));
    expect(send).toHaveBeenLastCalledWith("mapTuning.unitCap", { mapTuning: { unitCap: 150 } });

    unitCapSelect.selectedIndex = 5;
    unitCapSelect.dispatchEvent(new Event("change"));
    expect(send).toHaveBeenLastCalledWith("mapTuning.unitCap", { mapTuning: { unitCap: undefined } });

    const timeLimitSelect = fixture.nativeElement.querySelector("#timeLimit") as HTMLSelectElement;
    // Options: Unlimited (0), 15 (1), 30 (2), ...
    timeLimitSelect.selectedIndex = 0;
    timeLimitSelect.dispatchEvent(new Event("change"));
    expect(send).toHaveBeenLastCalledWith("tieConditions.maximumTimeLimitInMinutes", {
      tieConditions: { maximumTimeLimitInMinutes: undefined }
    });

    const gatherRateSelect = fixture.nativeElement.querySelector("#gatherRate") as HTMLSelectElement;
    // Options: 0.75 (0), 1 (1), 1.5 (2), 2 (3)
    gatherRateSelect.selectedIndex = 2;
    gatherRateSelect.dispatchEvent(new Event("change"));
    expect(send).toHaveBeenLastCalledWith("gatherRateMultiplier", { gatherRateMultiplier: 1.5 });

    expect(fixture.nativeElement.querySelector("#aiAdvantageResources")).toBeNull();
    expect(fixture.nativeElement.querySelector("#reducedIncome")).toBeNull();

    send.mockRestore();
    service.gameInstance = undefined;
  });
});
