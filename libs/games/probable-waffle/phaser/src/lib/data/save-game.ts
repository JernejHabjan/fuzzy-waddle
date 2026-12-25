import { filter, Subscription } from "rxjs";
import GameProbableWaffleScene from "../world/scenes/GameProbableWaffleScene";
import { getSceneService } from "../world/services/scene-component-helpers";
import type { SaveGamePayload } from "./save-game-payload";
import { type AllScenesEventData } from "@fuzzy-waddle/probable-waffle-protocol";
import { SimulationTickService } from "../world/services/simulation-tick.service";
import { evaluateCampaignSaveEligibility } from "./campaign-save-eligibility";
import { GameSessionState } from "@fuzzy-waddle/platform-game-sessions";
import { ReplayRecorderService } from "../world/services/replay/replay-recorder.service";
import { captureWorldStateSnapshot } from "./capture-world-state-snapshot";

export class SaveGame {
  private saveGameSubscription: Subscription;
  private saveInProgress = false;
  private disposed = false;

  constructor(private scene: GameProbableWaffleScene) {
    this.saveGameSubscription = scene.communicator.allScenes
      .pipe(filter((event): event is Extract<AllScenesEventData, { name: "save-game" }> => event.name === "save-game"))
      .subscribe((event) => this.onSaveGame(event.data));
    scene.input.keyboard?.on("keydown", this.handleQuickSaveShortcut, this);
    scene.onShutdown.subscribe(() => this.destroy());
  }

  /** Documents the event member and its declared contract at this boundary. */
  private readonly handleQuickSaveShortcut = (event: KeyboardEvent): void => {
    if (!event.ctrlKey || event.code !== "KeyS" || event.repeat) return;
    // Prevent the browser's Save Page action while the Phaser game owns the keyboard shortcut.
    event.preventDefault();
    this.scene.communicator.allScenes.emit({ name: "save-game", data: { kind: "quicksave" } });
  };

  /**
   * Serialization stays in Phaser because only the scene can produce a coherent actor snapshot.
   * Automatic snapshots are rejected during pauses and while another save is running so they never
   * capture a modal-paused or partially serialized simulation.
   */
  private async onSaveGame(request: Pick<SaveGamePayload, "kind" | "checkpointId"> = { kind: "manual" }) {
    const kind = request.kind ?? "manual";
    if (this.disposed || this.saveInProgress || this.scene.isSpectator) return;
    if (kind === "autosave" && !request.checkpointId && !this.canAutosave()) return;
    const tickService = getSceneService(this.scene, SimulationTickService);
    const metadata = this.scene.baseGameData.gameInstance.gameInstanceMetadata.data;
    const isNetworkCoop = Boolean(metadata.campaignContext && (metadata.campaignContext.humanParticipantCount ?? 1) > 1);
    const eligibility = evaluateCampaignSaveEligibility({
      sceneActive: this.scene.sys.isActive(),
      sessionState: metadata.sessionState,
      runtime: this.scene.baseGameData.gameInstance.gameState?.data.campaignMission,
      pauseReasons: tickService?.getPauseReasons() ?? [],
      request: { kind, checkpointId: request.checkpointId },
      isNetworkCoop,
      isHost: this.scene.isHost
    });
    if (!eligibility.eligible) {
      if (kind !== "autosave") {
        this.scene.communicator.utilityEvents.emit({ name: "save-game-rejected", data: eligibility });
      }
      return;
    }
    this.saveInProgress = true;
    try {
      // Thumbnail capture and the save-name dialog may span many ticks. Never combine old actors with later live banks/AI.
      const gameInstanceData = captureWorldStateSnapshot(this.scene);
      const replay =
        kind !== "autosave" ? getSceneService(this.scene, ReplayRecorderService)?.captureArchive() : undefined;
      const thumbnail = await this.takeScreenshot();
      if (this.disposed) return;
      this.scene.communicator.utilityEvents.emit({
        name: "save-game",
        data: {
          thumbnail,
          gameInstanceData,
          kind,
          ...(replay ? { replay } : {}),
          ...(request.checkpointId ? { checkpointId: request.checkpointId } : {})
        } satisfies SaveGamePayload
      });
    } finally {
      this.saveInProgress = false;
    }
  }

  /** Documents the can autosave member and its declared contract at this boundary. */
  private canAutosave(): boolean {
    const tickService = getSceneService(this.scene, SimulationTickService);
    return (
      this.scene.sys.isActive() &&
      this.scene.baseGameData.gameInstance.gameInstanceMetadata.data.sessionState === GameSessionState.InProgress &&
      tickService !== undefined &&
      !tickService.isPaused
    );
  }

  private async takeScreenshot() {
    return new Promise<string>((resolve) => {
      this.scene.game.renderer.snapshot(
        (snapshot) => {
          const imageElement = snapshot as HTMLImageElement;
          // get base64 image
          const base64Image = imageElement.src;
          resolve(base64Image);
        },
        "image/jpeg",
        0.2
      );
    });
  }

  private destroy() {
    this.disposed = true;
    this.saveGameSubscription.unsubscribe();
    this.scene.input.keyboard?.off("keydown", this.handleQuickSaveShortcut, this);
  }
}
