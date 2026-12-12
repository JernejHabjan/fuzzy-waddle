import { Component, inject, ChangeDetectionStrategy } from "@angular/core";
import { GameInstanceClientService } from "../../../communicators/game-instance-client.service";
import {
  ProbableWaffleGameInstanceType,
  ProbableWaffleGameInstanceVisibility
} from "@fuzzy-waddle/probable-waffle-protocol";
import { Router } from "@angular/router";

import { FormsModule } from "@angular/forms";

@Component({
  selector: "probable-waffle-host",
  templateUrl: "./host.component.html",
  styleUrls: ["./host.component.scss"],
  changeDetection: ChangeDetectionStrategy.Eager,
  imports: [FormsModule]
})
export class HostComponent {
  protected readonly visibilityOptions = ProbableWaffleGameInstanceVisibility;
  protected readonly gameInstanceClientService = inject(GameInstanceClientService);
  private readonly router = inject(Router);

  protected gameModeLobby: {
    lobbyName: string;
    visibility: ProbableWaffleGameInstanceVisibility;
    allowObservers: boolean;
  } = {
    lobbyName: "",
    visibility: ProbableWaffleGameInstanceVisibility.Public,
    allowObservers: true
  };

  protected async createLobby() {
    await this.gameInstanceClientService.createGameInstance(
      this.gameModeLobby.lobbyName,
      this.gameModeLobby.visibility,
      ProbableWaffleGameInstanceType.SelfHosted,
      {
        allowObservers:
          this.gameModeLobby.visibility === this.visibilityOptions.Private || this.gameModeLobby.allowObservers
      }
    );
    await this.gameInstanceClientService.addSelfAsPlayer();
    await this.gameInstanceClientService.navigateToLobbyOrDirectlyToGame();
  }
}
