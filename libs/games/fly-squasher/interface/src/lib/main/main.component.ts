import { Component, inject, type OnDestroy, type OnInit, input, ChangeDetectionStrategy } from "@angular/core";
import { flySquasherGameConfig } from "@fuzzy-waddle/fly-squasher-gameplay/consts/game-config";
import { FlySquasherGameInstance, FlySquasherLevels, FlySquasherUserInfo } from "@fuzzy-waddle/fly-squasher-protocol";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { type FlySquasherGameData } from "@fuzzy-waddle/fly-squasher-gameplay/fly-squasher-game-data";
import { FlySquasherCommunicatorService } from "@fuzzy-waddle/fly-squasher-gameplay/fly-squasher-communicator.service";
import { SceneCommunicatorClientService } from "./scene-communicator-client.service";
import { AppBackLinkDirective } from "@fuzzy-waddle/platform-game-host/angular/directives/app-back-link.directive";

import { GameContainerComponent } from "@fuzzy-waddle/platform-game-host/game-container/game-container.component";
import { AngularHost } from "@fuzzy-waddle/platform-game-host/angular/consts";

@Component({
  templateUrl: "./main.component.html",
  styleUrls: ["./main.component.scss"],
  imports: [GameContainerComponent, AppBackLinkDirective],
  providers: [
    {
      provide: FlySquasherCommunicatorService,
      useFactory: () => new FlySquasherCommunicatorService()
    },
    SceneCommunicatorClientService
  ],
  changeDetection: ChangeDetectionStrategy.Eager,
  host: AngularHost.contentFlexFullHeight
})
export class MainComponent implements OnInit, OnDestroy {
  private readonly authService = inject(AuthService);
  private readonly communicatorService = inject(FlySquasherCommunicatorService);
  private readonly sceneCommunicatorClientService = inject(SceneCommunicatorClientService);

  protected readonly flySquasherGameConfig = flySquasherGameConfig;
  protected gameData!: FlySquasherGameData;
  readonly level = input.required<string>();

  ngOnInit(): void {
    const levelData = Object.values(FlySquasherLevels).find((level) => level.id === Number.parseInt(this.level()))!;

    const gameSessionInstance = new FlySquasherGameInstance({
      gameModeData: {
        level: levelData
      }
    });
    this.gameData = {
      gameInstance: gameSessionInstance,
      communicator: this.communicatorService,
      components: [],
      user: new FlySquasherUserInfo(this.authService.userId)
    };
    this.sceneCommunicatorClientService.startCommunication();
  }

  ngOnDestroy(): void {
    this.sceneCommunicatorClientService.stopCommunication();
  }
}
