export interface SteamStatus {
  readonly enabled: boolean;
  readonly initialized: boolean;
  readonly appId: number | null;
  readonly personaName: string | null;
}

export interface SteamServiceInterface {
  getStatus(): Promise<SteamStatus>;
  unlockAchievement(achievementId: string): Promise<boolean>;
}
