import { Injectable } from "@angular/core";
import { isTauriDesktop } from "../../game/tauri";
import type { SteamServiceInterface, SteamStatus } from "./steam.service.interface";

const DISABLED_STEAM_STATUS: SteamStatus = {
  enabled: false,
  initialized: false,
  appId: null,
  personaName: null
};

/**
 * Bridges Angular games with the optional Tauri Steamworks integration.
 * Safe no-op in web, mobile, and non-Steam desktop builds.
 */
@Injectable({
  providedIn: "root"
})
export class SteamService implements SteamServiceInterface {
  private statusPromise: Promise<SteamStatus> | null = null;

  getStatus(): Promise<SteamStatus> {
    if (!isTauriDesktop()) {
      return Promise.resolve(DISABLED_STEAM_STATUS);
    }
    if (!this.statusPromise) {
      this.statusPromise = this.fetchStatus();
    }
    return this.statusPromise;
  }

  async unlockAchievement(achievementId: string): Promise<boolean> {
    const trimmed = achievementId.trim();
    if (!trimmed || !isTauriDesktop()) {
      return false;
    }
    const status = await this.getStatus();
    if (!status.initialized) {
      return false;
    }
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      return await invoke<boolean>("steam_unlock_achievement", { achievementId: trimmed });
    } catch (error) {
      console.warn("[SteamService] steam_unlock_achievement failed:", error);
      return false;
    }
  }

  private async fetchStatus(): Promise<SteamStatus> {
    try {
      const { invoke } = await import("@tauri-apps/api/core");
      return await invoke<SteamStatus>("get_steam_status");
    } catch (error) {
      console.warn("[SteamService] get_steam_status failed:", error);
      return DISABLED_STEAM_STATUS;
    }
  }
}
