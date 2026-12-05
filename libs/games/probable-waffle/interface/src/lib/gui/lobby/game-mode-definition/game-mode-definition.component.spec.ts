import { ComponentFixture, TestBed } from "@angular/core/testing";
import { GameModeDefinitionComponent } from "./game-mode-definition.component";
import { FormsModule } from "@angular/forms";
import { Component, provideZonelessChangeDetection } from "@angular/core";
import { ProbableWaffleGameInstanceType, ProbableWaffleGameInstanceVisibility, ProbableWaffleMapEnum } from "@fuzzy-waddle/probable-waffle-protocol";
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

  it("sends each newly entered setup value", async () => {
    const instance = await service.createGameInstance(
      "Lobby", ProbableWaffleGameInstanceVisibility.Public, ProbableWaffleGameInstanceType.SelfHosted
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
    const input = fixture.nativeElement.querySelector("#unitCap") as HTMLInputElement;
    input.value = "150";
    input.dispatchEvent(new Event("input"));
    expect(send).toHaveBeenLastCalledWith("mapTuning.unitCap", { mapTuning: { unitCap: 150 } });
    input.value = "175";
    input.dispatchEvent(new Event("input"));
    expect(send).toHaveBeenLastCalledWith("mapTuning.unitCap", { mapTuning: { unitCap: 175 } });
    send.mockRestore();
    service.gameInstance = undefined;
  });
});
