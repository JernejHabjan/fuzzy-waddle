import type { SteamServiceInterface, SteamStatus } from "./steam.service.interface";

export class SteamServiceStub implements SteamServiceInterface {
  status: SteamStatus = {
    enabled: false,
    initialized: false,
    appId: null,
    personaName: null
  };

  readonly unlockedAchievements: string[] = [];

  async getStatus(): Promise<SteamStatus> {
    return this.status;
  }

  async unlockAchievement(achievementId: string): Promise<boolean> {
    if (!this.status.initialized || !achievementId.trim()) {
      return false;
    }
    this.unlockedAchievements.push(achievementId);
    return true;
  }
}
