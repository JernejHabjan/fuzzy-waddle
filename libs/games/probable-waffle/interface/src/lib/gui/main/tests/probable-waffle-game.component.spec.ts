import { ComponentFixture, TestBed } from "@angular/core/testing";

import { ProbableWaffleGameComponent } from "../probable-waffle-game.component";
import { GameContainerTestingComponent } from "@fuzzy-waddle/platform-game-host/game-container/game-container.component.spec";
import { gameInstanceClientServiceStub } from "../../../communicators/game-instance-client.service.stub";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";
import { GameContainerComponent } from "@fuzzy-waddle/platform-game-host/game-container/game-container.component";
import { AchievementService } from "../../../services/achievement/achievement.service";
import { achievementServiceStub } from "../../../services/achievement/achievement.service.stub";
import { GameSaveService } from "../../../services/game-save/game-save.service";
import { GameSaveServiceStub } from "../../../services/game-save/game-save.service.stub";
import type Phaser from "phaser";
import { OptionsService } from "../../options/options.service";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { AvatarProviderService } from "@fuzzy-waddle/platform-identity/client/avatar-provider/avatar-provider.service";
import { avatarProviderServiceStub } from "@fuzzy-waddle/platform-identity/client/avatar-provider/avatar-provider.service.stub";
import { By } from "@angular/platform-browser";
import { provideRouter } from "@angular/router";
import {
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility
} from "@fuzzy-waddle/probable-waffle-protocol";

jest.mock("@fuzzy-waddle/probable-waffle-phaser/world/const/game-config", () => ({
  probableWaffleGameConfig: {}
}));

describe("ProbableWaffleGameComponent", () => {
  let component: ProbableWaffleGameComponent;
  let fixture: ComponentFixture<ProbableWaffleGameComponent>;
  const optionsService = { init: jest.fn().mockResolvedValue(undefined) };

  beforeEach(async () => {
    window.sessionStorage.removeItem("fuzzy-waddle:ai-multiplayer-browser-test");
    await TestBed.configureTestingModule({
      providers: [
        provideRouter([]),
        { provide: GameInstanceClientService, useValue: gameInstanceClientServiceStub },
        { provide: AchievementService, useValue: achievementServiceStub },
        { provide: GameSaveService, useValue: new GameSaveServiceStub() },
        { provide: OptionsService, useValue: optionsService },
        { provide: AuthService, useValue: { userId: null } },
        { provide: AvatarProviderService, useValue: avatarProviderServiceStub }
      ],
      imports: [ProbableWaffleGameComponent]
    })
      .overrideComponent(ProbableWaffleGameComponent, {
        remove: {
          imports: [GameContainerComponent]
        },
        add: {
          imports: [GameContainerTestingComponent]
        }
      })
      .compileComponents();

    fixture = TestBed.createComponent(ProbableWaffleGameComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it("should create", () => {
    expect(component).toBeTruthy();
    expect(optionsService.init).toHaveBeenCalled();
  });

  it("publishes a separate local multiplayer observer without replacing the network seed", async () => {
    fixture.destroy();
    await gameInstanceClientServiceStub.createGameInstance(
      "relay-test",
      ProbableWaffleGameInstanceVisibility.Private,
      ProbableWaffleGameInstanceType.SelfHosted
    );
    const originalSeed = gameInstanceClientServiceStub.gameInstance!.gameInstanceMetadata.data.rndSeed;
    const originalId = gameInstanceClientServiceStub.gameInstance!.gameInstanceMetadata.data.gameInstanceId;
    window.sessionStorage.setItem("fuzzy-waddle:ai-multiplayer-browser-test", "1");
    fixture = TestBed.createComponent(ProbableWaffleGameComponent);
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    const container = fixture.debugElement.query(By.directive(GameContainerTestingComponent))
      .componentInstance as GameContainerTestingComponent;
    const game = {} as Phaser.Game;
    container.gameConfig()?.callbacks?.postBoot?.(game);
    const observed = window as typeof window & { __fuzzyWaddleAiMultiplayerBrowserTest?: { game: Phaser.Game } };
    expect(observed.__fuzzyWaddleAiMultiplayerBrowserTest?.game).toBe(game);
    expect(gameInstanceClientServiceStub.gameInstance!.gameInstanceMetadata.data.rndSeed).toBe(originalSeed);
    expect(gameInstanceClientServiceStub.gameInstance!.gameInstanceMetadata.data.gameInstanceId).toBe(originalId);
    fixture.destroy();
    expect(observed.__fuzzyWaddleAiMultiplayerBrowserTest).toBeUndefined();
  });
});
