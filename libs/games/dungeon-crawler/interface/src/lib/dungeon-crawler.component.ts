import { Component, ChangeDetectionStrategy, inject } from "@angular/core";
import { Router } from "@angular/router";

import { dungeonCrawlerGameConfig } from "@fuzzy-waddle/dungeon-crawler-gameplay/game-config";
import { LandscapePromptState } from "@fuzzy-waddle/platform-game-host/angular/state/landscape-prompt-state";
import { GameContainerComponent } from "@fuzzy-waddle/platform-game-host/game-container/game-container.component";

@Component({
  selector: "fuzzy-waddle-dungeon-crawler",
  imports: [GameContainerComponent],
  templateUrl: "./dungeon-crawler.component.html",
  styleUrl: "./dungeon-crawler.component.scss",
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: {
    "(window:resize)": "landscapePrompt.refresh()",
    "(window:orientationchange)": "landscapePrompt.refresh()",
    "(market-exit)": "exitToGames()"
  }
})
export class DungeonCrawlerComponent {
  private readonly router = inject(Router);
  protected readonly dungeonCrawlerGameConfig = dungeonCrawlerGameConfig;
  protected readonly landscapePrompt = new LandscapePromptState();

  protected exitToGames(): void {
    void this.router.navigateByUrl("/");
  }
}
