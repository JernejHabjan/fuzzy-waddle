import { Component, HostListener, inject, type OnDestroy, type OnInit, ChangeDetectionStrategy } from "@angular/core";
import { FactionDefinitions } from "@fuzzy-waddle/probable-waffle-phaser";
import { toSignal } from "@angular/core/rxjs-interop";

import { FormsModule } from "@angular/forms";
import { MatchmakingService } from "./matchmaking.service";

@Component({
  selector: "probable-waffle-matchmaking",
  templateUrl: "./matchmaking.component.html",
  styleUrls: ["./matchmaking.component.scss"],
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule]
})
export class MatchmakingComponent implements OnInit, OnDestroy {
  protected readonly FactionDefinitions = FactionDefinitions;
  protected readonly matchmakingService = inject(MatchmakingService);
  protected readonly activity = toSignal(this.matchmakingService.watchActivity());

  async ngOnInit(): Promise<void> {
    await this.matchmakingService.init();
  }

  @HostListener("window:beforeunload")
  async onBeforeUnload() {
    await this.ngOnDestroy();
  }

  async ngOnDestroy(): Promise<void> {
    await this.matchmakingService.destroy();
  }
}
