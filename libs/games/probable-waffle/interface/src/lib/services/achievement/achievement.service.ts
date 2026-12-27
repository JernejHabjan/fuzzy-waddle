import { DestroyRef, inject, Injectable } from "@angular/core";
import { HttpClient, HttpParams } from "@angular/common/http";
import { BehaviorSubject, firstValueFrom, type Observable } from "rxjs";
import { AchievementNotificationService } from "../achievement-notification.service";
import { AudioAtlasService } from "../audio-atlas/audio-atlas.service";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import type { AchievementDto } from "@fuzzy-waddle/probable-waffle-protocol";
import type { UserId } from "@fuzzy-waddle/platform-game-sessions";
import { type AchievementServiceInterface } from "./achievement.service.interface";
import { PROBABLE_WAFFLE_ACHIEVEMENTS } from "./PROBABLE_WAFFLE_ACHIEVEMENTS";
import type { AchievementDefinition } from "./achievement-definition";
import { AchievementType } from "./achievement-type";
import { AchievementPort } from "@fuzzy-waddle/probable-waffle-gameplay/core/ports/achievement.port";
import { environment } from "@fuzzy-waddle/environments/environment";
import { ExponentialBackoff } from "@fuzzy-waddle/platform-game-host/angular/http/exponential-backoff";
import { isTransientHttpOutageError } from "@fuzzy-waddle/platform-game-host/angular/http/http-error-classification";
import { SteamService } from "@fuzzy-waddle/platform-game-host/angular/services/steam.service";

interface AchievementRecord {
  id: number;
  achievement_id: string;
  user_id: string;
  unlocked_at: string;
  metadata: any;
}

@Injectable({
  providedIn: "root"
})
/**
 * Loads and unlocks player achievements while guarding offline/failing backend calls behind
 * {@link ExponentialBackoff} and single-flight request deduplication.
 */
export class AchievementService extends AchievementPort implements AchievementServiceInterface {
  private readonly destroyRef = inject(DestroyRef);
  private readonly notificationService = inject(AchievementNotificationService);
  private readonly audioAtlasService = inject(AudioAtlasService);
  private readonly authService = inject(AuthService);
  private readonly httpClient = inject(HttpClient);
  private readonly steamService = inject(SteamService);
  private readonly retryBackoff = new ExponentialBackoff();
  private readonly rejectedUnlockIds = new Set<AchievementType>();

  private achievements = new BehaviorSubject<AchievementDto[]>([]);
  private achievementsLoaded = false;
  private loadInFlight?: Promise<AchievementDto[]>;
  private loadInFlightUserId?: string;

  /**
   * Observable of user achievements
   */
  public achievements$ = this.achievements.asObservable();

  constructor() {
    super();
    if (typeof window !== "undefined") {
      window.addEventListener("online", this.resetBackoffOnOnline);
      this.destroyRef.onDestroy(() => window.removeEventListener("online", this.resetBackoffOnOnline));
    }
  }

  /**
   * Get all achievements for the current user
   */
  async loadUserAchievements(userId?: UserId): Promise<AchievementDto[]> {
    await this.ensureAuthReady();

    // If no userId is provided, use the current user's ID
    const targetUserId = userId || this.authService.userId;

    if (!targetUserId) {
      console.warn("Cannot load achievements: No user ID provided and no user is logged in");
      return [];
    }

    if (this.loadInFlight && this.loadInFlightUserId === targetUserId) {
      return this.loadInFlight;
    }

    if (!this.retryBackoff.canAttempt()) {
      return this.achievements.value;
    }

    this.loadInFlightUserId = targetUserId;
    this.loadInFlight = this.fetchUserAchievements(targetUserId);
    try {
      return await this.loadInFlight;
    } finally {
      this.loadInFlight = undefined;
      this.loadInFlightUserId = undefined;
    }
  }

  private async fetchUserAchievements(targetUserId: string): Promise<AchievementDto[]> {
    try {
      const url = `${environment.api}api/achievements/unlocks`;
      const params = new HttpParams().set("userId", targetUserId);
      const unlockedData = await firstValueFrom(this.httpClient.get<AchievementRecord[]>(url, { params }));
      this.retryBackoff.reset();

      const unlockedRecords = unlockedData as AchievementRecord[];
      const unlockedMap = new Map<string, AchievementRecord>();

      // Create a map of unlocked achievements for quick lookup
      unlockedRecords.forEach((record) => {
        unlockedMap.set(record.achievement_id, record);
      });

      // Convert all achievement definitions to DTOs, marking which ones are unlocked
      const achievementList = Object.values(PROBABLE_WAFFLE_ACHIEVEMENTS).map((achievement) => {
        const unlockedRecord = unlockedMap.get(achievement.id);
        return {
          id: achievement.id,
          name: achievement.name,
          description: achievement.description,
          image: achievement.image,
          unlocked: !!unlockedRecord,
          unlockedDate: unlockedRecord ? new Date(unlockedRecord.unlocked_at) : undefined,
          metadata: unlockedRecord?.metadata,
          // Add additional properties from the definition
          category: achievement.category,
          difficulty: achievement.difficulty,
          // Don't show secret achievements unless they're unlocked
          secret: achievement.secret && !unlockedRecord
        };
      });

      // If this is the current user, update the subject
      this.achievements.next(achievementList);
      this.achievementsLoaded = true;

      return achievementList;
    } catch (error) {
      if (isTransientHttpOutageError(error)) {
        this.retryBackoff.recordFailure();
      }
      console.error("Error loading achievements:", error);
      return this.achievements.value;
    }
  }

  /**
   * Get all achievements for the current user (as an Observable)
   */
  getUserAchievements(): Observable<AchievementDto[]> {
    if (!this.achievementsLoaded) {
      void this.loadUserAchievements();
    }
    return this.achievements$;
  }

  /**
   * Unlock an achievement for the user and show a notification
   */
  async unlockAchievement(achievementId: AchievementType, showNotification = true, metadata?: any): Promise<boolean> {
    try {
      // Check if achievement exists
      const achievementDef = PROBABLE_WAFFLE_ACHIEVEMENTS[achievementId];
      if (!achievementDef) {
        console.warn(`Achievement with ID ${achievementId} does not exist`);
        return false;
      }

      // Always mirror unlocks to Steamworks when running inside a Steam desktop build,
      // even if the player has not signed in with a web/Supabase account.
      const unlockedOnSteam = await this.steamService.unlockAchievement(achievementId);

      await this.ensureAuthReady();

      // Make sure we're authenticated for remote profile persistence
      if (!this.authService.isAuthenticated) {
        if (!unlockedOnSteam) {
          console.warn("Cannot unlock achievement: Not authenticated");
        }
        return unlockedOnSteam;
      }

      const userId = this.authService.userId;
      if (!userId) {
        if (!unlockedOnSteam) {
          console.warn("Cannot unlock achievement: No user ID available");
        }
        return unlockedOnSteam;
      }

      if (this.rejectedUnlockIds.has(achievementId) || !this.retryBackoff.canAttempt()) {
        return unlockedOnSteam;
      }

      // Ensure achievements are loaded before checking if already unlocked
      if (!this.achievementsLoaded) {
        await this.loadUserAchievements();
        if (!this.retryBackoff.canAttempt()) {
          return unlockedOnSteam;
        }
      }

      // Check if already unlocked
      if (this.isAchievementUnlocked(achievementId)) {
        // Achievement already unlocked remotely, return whether Steam just unlocked it
        return unlockedOnSteam;
      }

      await firstValueFrom(
        this.httpClient.post<void>(`${environment.api}api/achievements/unlock`, {
          achievementId,
          metadata: metadata || {}
        })
      );
      this.retryBackoff.reset();

      // Reload achievements
      await this.loadUserAchievements();

      if (showNotification) {
        // Show a notification for the unlocked achievement
        this.notificationService.showAchievementNotification({
          title: achievementDef.name,
          description: achievementDef.description,
          spriteId: achievementDef.image,
          autoHide: true,
          autoHideDuration: 5000
        });

        // Play the achievement sound
        await this.audioAtlasService.playSound("achievement");
      }

      return true;
    } catch (error) {
      if (isTransientHttpOutageError(error)) {
        this.retryBackoff.recordFailure();
      } else {
        this.rejectedUnlockIds.add(achievementId);
      }
      console.error("Error unlocking achievement:", error);
      return false;
    }
  }

  private readonly resetBackoffOnOnline = (): void => {
    this.retryBackoff.reset();
  };

  private async ensureAuthReady(): Promise<void> {
    await this.authService.ensureAuthReady();
  }

  /**
   * Check if an achievement is unlocked for the current user
   */
  isAchievementUnlocked(achievementId: AchievementType): boolean {
    return this.achievements.value.some((a) => a.id === achievementId && a.unlocked);
  }

  /**
   * Get achievement definitions
   */
  getAchievementDefinitions(): AchievementDefinition[] {
    return Object.values(PROBABLE_WAFFLE_ACHIEVEMENTS);
  }

  /**
   * Get a specific achievement definition
   */
  getAchievementDefinition(achievementId: AchievementType): AchievementDefinition | null {
    return PROBABLE_WAFFLE_ACHIEVEMENTS[achievementId] || null;
  }
}
