import { DestroyRef, inject, Injectable } from "@angular/core";
import { HttpClient } from "@angular/common/http";
import { firstValueFrom } from "rxjs";
import type { CurrentUserProfileDto } from "../../current-user-profile";
import { environment } from "@fuzzy-waddle/environments/environment";
import { ExponentialBackoff } from "@fuzzy-waddle/platform-game-host/angular/http/exponential-backoff";
import { isTransientHttpOutageError } from "@fuzzy-waddle/platform-game-host/angular/http/http-error-classification";
import { UserAccountStatus } from "@fuzzy-waddle/platform-database-schema";
import { ModerationAccessService } from "./moderation-access.service";
import { AuthService } from "../auth/auth.service";
import type { ICurrentUserProfileService } from "./current-user-profile.service.interface";

@Injectable({
  providedIn: "root"
})
/**
 * Caches user profile lookups, collapses concurrent requests, and backs off behind
 * {@link ExponentialBackoff} when the backend is offline or experiencing a transient outage.
 */
export class CurrentUserProfileService implements ICurrentUserProfileService {
  private readonly destroyRef = inject(DestroyRef);
  private readonly httpClient = inject(HttpClient);
  private readonly moderation = inject(ModerationAccessService);
  private readonly authService = inject(AuthService);
  private readonly retryBackoff = new ExponentialBackoff();
  private cachedProfile: CurrentUserProfileDto | null = null;
  private cachedForUserId: string | null = null;
  private readonly profileCache = new Map<string, CurrentUserProfileDto | null>();
  // The home shell and header can ask for the same profile during bootstrap.
  // Reuse one in-flight request so we do not add duplicate API work to first render.
  private currentProfileRequest: Promise<CurrentUserProfileDto | null> | null = null;
  private readonly userProfileRequests = new Map<string, Promise<CurrentUserProfileDto | null>>();

  constructor() {
    if (typeof window !== "undefined") {
      window.addEventListener("online", this.resetBackoffOnOnline);
      this.destroyRef.onDestroy(() => window.removeEventListener("online", this.resetBackoffOnOnline));
    }
  }

  async getUserProfile(userId?: string | null, forceRefresh = false): Promise<CurrentUserProfileDto | null> {
    await this.authService.ensureAuthReady();

    const currentUserId = this.authService.userId;
    if (!currentUserId) {
      this.clearCache();
      return null;
    }

    if (!userId || userId === currentUserId) {
      return this.getCurrentUserProfile(forceRefresh);
    }

    const cached = this.profileCache.get(userId) ?? null;
    if (!forceRefresh && this.profileCache.has(userId)) {
      return cached;
    }

    if (forceRefresh) {
      this.retryBackoff.reset();
    } else {
      const pendingRequest = this.userProfileRequests.get(userId);
      if (pendingRequest) {
        return await pendingRequest;
      }
      if (!this.retryBackoff.canAttempt()) {
        return cached;
      }
    }

    const url = `${environment.api}api/profile/${userId}`;
    const request = firstValueFrom(this.httpClient.get<CurrentUserProfileDto | null>(url))
      .then((profile) => {
        this.retryBackoff.reset();
        this.profileCache.set(userId, profile);
        return profile;
      })
      .catch((error: unknown) => {
        if (isTransientHttpOutageError(error)) {
          this.retryBackoff.recordFailure();
          return cached;
        }
        throw error;
      })
      .finally(() => {
        this.userProfileRequests.delete(userId);
      });

    this.userProfileRequests.set(userId, request);
    return await request;
  }

  async getCurrentUserProfile(forceRefresh = false): Promise<CurrentUserProfileDto | null> {
    await this.authService.ensureAuthReady();

    const currentUserId = this.authService.userId;
    if (!currentUserId) {
      this.clearCache();
      return null;
    }

    const cached = this.cachedForUserId === currentUserId ? this.cachedProfile : null;
    if (!forceRefresh && cached) {
      return this.withModerationAccess(cached);
    }

    if (forceRefresh) {
      this.retryBackoff.reset();
    } else {
      if (this.currentProfileRequest) {
        return this.withModerationAccess(await this.currentProfileRequest);
      }
      if (!this.retryBackoff.canAttempt()) {
        return cached;
      }
    }

    const url = `${environment.api}api/profile/me`;
    this.currentProfileRequest = firstValueFrom(this.httpClient.get<CurrentUserProfileDto>(url))
      .then((profile) => {
        this.retryBackoff.reset();
        this.cachedProfile = profile;
        this.cachedForUserId = currentUserId;
        return profile;
      })
      .catch((error: unknown) => {
        if (isTransientHttpOutageError(error)) {
          this.retryBackoff.recordFailure();
          return cached;
        }
        throw error;
      })
      .finally(() => {
        this.currentProfileRequest = null;
      });

    return this.withModerationAccess(await this.currentProfileRequest);
  }

  private withModerationAccess(profile: CurrentUserProfileDto | null): CurrentUserProfileDto | null {
    const access = this.moderation.access();
    if (!profile || !access || profile.id !== this.authService.userId) return profile;
    return {
      ...profile,
      ...access,
      accountStatus: access.isBanned
        ? access.bannedUntil
          ? UserAccountStatus.Limited
          : UserAccountStatus.Disabled
        : UserAccountStatus.Active,
      moderationNote: access.isBanned && profile.isBanned ? profile.moderationNote : null
    };
  }

  clearCache(): void {
    this.cachedProfile = null;
    this.cachedForUserId = null;
    this.profileCache.clear();
    this.currentProfileRequest = null;
    this.userProfileRequests.clear();
    this.retryBackoff.reset();
  }

  private readonly resetBackoffOnOnline = (): void => {
    this.retryBackoff.reset();
  };
}
