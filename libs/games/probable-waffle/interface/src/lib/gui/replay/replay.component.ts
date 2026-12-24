import { ChangeDetectionStrategy, Component, inject, signal, type OnInit } from "@angular/core";
import { HomeNavComponent } from "@fuzzy-waddle/platform-identity/client/home-nav/home-nav.component";
import { GameInstanceClientService } from "../../communicators/game-instance-client.service";
import {
  type GameSaveRecord,
  type ProbableWaffleGameInstanceData,
  PROBABLE_WAFFLE_TICK_INTERVAL_MS,
  GameSaveScope,
  isSupportedGameSaveRecord,
  ProbableWaffleGameInstanceType,
  ProbableWaffleLevels,
  skirmishReplayCompatibilityError,
  skirmishReplayStartTick
} from "@fuzzy-waddle/probable-waffle-protocol";
import { GameSaveService } from "../../services/game-save/game-save.service";
import { DatePipe } from "@angular/common";

@Component({
  selector: "probable-waffle-replay",
  imports: [HomeNavComponent, DatePipe],
  templateUrl: "./replay.component.html",
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrls: ["./replay.component.scss"]
})
export class ReplayComponent implements OnInit {
  private readonly gameSaveService = inject(GameSaveService);
  private readonly gameInstanceClientService = inject(GameInstanceClientService);
  protected readonly records = signal<{ save: GameSaveRecord; mapName: string; duration: string; error?: string }[]>(
    []
  );
  protected readonly busy = signal(false);
  protected readonly error = signal<string | undefined>(undefined);

  async ngOnInit(): Promise<void> {
    await this.run(() => this.loadRecords());
  }

  protected async startReplay(save: GameSaveRecord): Promise<void> {
    await this.run(() => this.gameInstanceClientService.startReplay(save.gameInstanceData));
  }

  protected async deleteReplay(save: GameSaveRecord): Promise<void> {
    await this.run(async () => {
      await this.gameSaveService.delete(save.id);
      await this.loadRecords();
    });
  }

  private async loadRecords(): Promise<void> {
    const entries = (await this.gameSaveService.list()).filter(isSupportedGameSaveRecord);
    this.records.set(
      entries
        .filter(
          ({ scope, campaign, gameInstanceData: data }) =>
            scope === GameSaveScope.Skirmish &&
            !campaign &&
            !data.gameInstanceMetadataData?.campaignContext &&
            !data.gameStateData?.campaignMission &&
            !data.gameInstanceMetadataData?.startOptions?.replayData?.campaignContext &&
            data.gameInstanceMetadataData?.type === ProbableWaffleGameInstanceType.Replay
        )
        .map((save) => {
          const map = save.gameInstanceData.gameModeData?.map;
          return {
            save,
            mapName: map !== undefined ? (ProbableWaffleLevels[map]?.name ?? "Unknown map") : "Unknown map",
            duration: this.getDuration(save.gameInstanceData),
            error: skirmishReplayCompatibilityError(save.gameInstanceData)
          };
        })
    );
  }

  private getDuration(data: ProbableWaffleGameInstanceData): string {
    const start = skirmishReplayStartTick(data);
    const end = data.gameInstanceMetadataData?.startOptions?.replayData?.endTick;
    if (end === undefined || !Number.isSafeInteger(end) || end < start) return "—";

    const seconds = Math.floor(((end - start) * PROBABLE_WAFFLE_TICK_INTERVAL_MS) / 1000);
    const minutes = Math.floor(seconds / 60);
    return `${minutes}:${String(seconds % 60).padStart(2, "0")}`;
  }

  private async run(action: () => Promise<void>): Promise<void> {
    if (this.busy()) return;
    this.busy.set(true);
    this.error.set(undefined);
    try {
      await action();
    } catch (error) {
      this.error.set(error instanceof Error ? error.message : "The replay operation failed.");
    } finally {
      this.busy.set(false);
    }
  }
}
