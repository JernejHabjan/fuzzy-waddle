import { inject, Injectable } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { HttpClient } from "@angular/common/http";
import { type GameInstanceDataDto, type GameInstanceId } from "@fuzzy-waddle/platform-game-sessions";
import {
  createLittleMuncherSeed,
  type LittleMuncherGameCreate,
  type LittleMuncherGameCreateDto,
  LittleMuncherGameInstance,
  type LittleMuncherGameInstanceData,
  type LittleMuncherLevel
} from "@fuzzy-waddle/little-muncher-protocol";
import { SceneCommunicatorClientService } from "./scene-communicator-client.service";
import { type GameInstanceClientServiceInterface } from "./game-instance-client.service.interface";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { ServerHealthService } from "@fuzzy-waddle/platform-game-host/angular/services/server-health.service";
import { environment } from "@fuzzy-waddle/environments/environment";

@Injectable({
  providedIn: "root"
})
export class GameInstanceClientService implements GameInstanceClientServiceInterface {
  private readonly authService = inject(AuthService);
  private readonly httpClient = inject(HttpClient);
  private readonly serverHealthService = inject(ServerHealthService);
  private readonly sceneCommunicatorClientService = inject(SceneCommunicatorClientService);

  gameInstance?: LittleMuncherGameInstance;
  private ownGameInstance?: LittleMuncherGameInstance;

  async startGame(): Promise<void> {
    this.gameInstance = new LittleMuncherGameInstance({
      gameInstanceMetadataData: { createdBy: this.authService.userId },
      players: [{ playerControllerData: { userId: this.authService.userId } }]
    });
    this.ownGameInstance = this.gameInstance;
    if (this.authService.isAuthenticated && this.serverHealthService.serverAvailable) {
      const url = environment.api + "api/little-muncher/start-game";
      const body: GameInstanceDataDto = { gameInstanceId: this.gameInstanceId! };
      await firstValueFrom(this.httpClient.post<void>(url, body));
    }
  }

  async stopGame() {
    const ownId = this.ownGameInstance?.gameInstanceMetadata?.data.gameInstanceId ?? this.gameInstanceId;
    if (!ownId) return;
    if (this.authService.isAuthenticated && this.serverHealthService.serverAvailable) {
      const url = environment.api + "api/little-muncher/stop-game";
      const body: GameInstanceDataDto = { gameInstanceId: ownId };
      await firstValueFrom(this.httpClient.delete<void>(url, { body }));
    }
    await this.stopLevel("local");
  }

  async startLevel(gameCreate: LittleMuncherGameCreate) {
    if (!this.gameInstanceId) return;
    const seed = createLittleMuncherSeed();
    if (this.authService.isAuthenticated && this.serverHealthService.serverAvailable) {
      const url = environment.api + "api/little-muncher/start-level";
      const body: LittleMuncherGameCreateDto = {
        gameInstanceId: this.gameInstanceId,
        seed,
        ...gameCreate
      };
      await firstValueFrom(this.httpClient.post<void>(url, body));
    }
    await this.openLevel(gameCreate.level, seed);
  }

  async openLevel(littleMuncherLevel: LittleMuncherLevel, seed?: string): Promise<void> {
    if (!this.gameInstance) return;
    this.gameInstance.initGame(
      {
        hill: littleMuncherLevel.hill
      },
      seed
    );
    await this.openLevelCommunication(this.gameInstance.gameInstanceMetadata!.data.gameInstanceId!);
  }

  async openLevelSpectator(gameInstanceData: LittleMuncherGameInstanceData): Promise<void> {
    // create new game instance from data we received from server
    this.gameInstance = new LittleMuncherGameInstance(gameInstanceData);
    await this.openLevelCommunication(this.gameInstance.gameInstanceMetadata!.data.gameInstanceId!);
  }

  private async openLevelCommunication(gameInstanceId: GameInstanceId): Promise<void> {
    await this.sceneCommunicatorClientService.startListeningToEvents(gameInstanceId);
  }

  /**
   * @param removeFrom - if we destroy whole game instance, we don't need to remove game mode from remote again
   */
  async stopLevel(removeFrom: "local" | "localAndRemote"): Promise<void> {
    if (!this.gameInstanceId) return;
    const isSpectating = this.gameInstance?.isSpectator(this.authService.userId) ?? false;
    if (
      this.authService.isAuthenticated &&
      this.serverHealthService.serverAvailable &&
      removeFrom === "localAndRemote" &&
      !isSpectating
    ) {
      const url = environment.api + "api/little-muncher/stop-level";
      const body: GameInstanceDataDto = {
        gameInstanceId: this.gameInstanceId
      };
      await firstValueFrom(this.httpClient.delete<void>(url, { body }));
    }
    this.gameInstance!.stopLevel();
    this.sceneCommunicatorClientService.stopListeningToEvents();
    if (isSpectating && this.ownGameInstance) {
      this.gameInstance = this.ownGameInstance;
    }
  }

  get gameInstanceId(): string | null {
    return this.gameInstance?.gameInstanceMetadata?.data.gameInstanceId ?? null;
  }
}
