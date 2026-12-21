import { HttpClient } from "@angular/common/http";
import { computed, DestroyRef, inject, Injectable, signal } from "@angular/core";
import { firstValueFrom } from "rxjs";
import {
  CampaignMissionOutcome,
  CampaignProfileSyncState,
  type CampaignDifficulty,
  type CampaignLoadout,
  type CampaignMissionId,
  type CampaignProfile,
  type CampaignProfileData,
  type CampaignProfileMergeRequest,
  type CampaignProfileUpdateRequest,
  type CampaignProgressData,
  type CampaignProgressionUpgradeId,
  type CampaignRewardCommitResult,
  type CampaignRunStartRequest,
  type CampaignVictoryCommitRequest,
  type CampaignVictoryCommitResponse
} from "@fuzzy-waddle/probable-waffle-protocol";
import {
  AOTA_CAMPAIGN_CONTENT_REGISTRY,
  AOTA_CAMPAIGN_PROGRESSION_REGISTRY,
  applyCampaignMissionMastery,
  campaignLoadoutSnapshotHash,
  CampaignRewardCommitService,
  createInitialCampaignProfile,
  isCampaignProfile,
  mergeCampaignProfileData,
  profileDataFromLegacyCompletions,
  respecCampaignProgression,
  saveCampaignLoadout
} from "@fuzzy-waddle/probable-waffle-campaign";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { environment } from "@fuzzy-waddle/environments/environment";
import { BackedOffSyncRunner } from "@fuzzy-waddle/platform-game-host/angular/http/backed-off-sync-runner";
import {
  getHttpErrorStatus,
  isTransientHttpOutageError
} from "@fuzzy-waddle/platform-game-host/angular/http/http-error-classification";
import { CampaignProfileServiceInterface } from "./campaign-profile.service.interface";
import { AOTA_CAMPAIGN_CATALOG } from "./campaign-catalog";

const GUEST_PROFILE_KEY = "aota-campaign-profile";
const LEGACY_PROGRESS_KEY = "aota-campaign-progress";

/** Durable, account-scoped runs awaiting the server's atomic reward transaction. */
interface OfflineCampaignState {
  profileData: CampaignProfileData;
  runs: Array<{ start: CampaignRunStartRequest; result?: CampaignVictoryCommitRequest }>;
}

@Injectable({ providedIn: "root" })
/**
 * UI-facing authority for the versioned campaign profile. It exposes one reactive
 * profile/availability view, reconciles guest and authenticated state through the
 * server, and serializes victory commits so UI components cannot become a second mutable
 * progression authority.
 *
 * ```text
 * local guest profile --merge--> server profile --revision--> signals/catalogue UI
 * completed run ------commit---> reward transaction ----------> persisted progress
 * ```
 */
export class CampaignProfileService implements CampaignProfileServiceInterface {
  private readonly authService = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly httpClient = inject(HttpClient);
  private readonly syncRunner = new BackedOffSyncRunner({
    canRun: () => this.authService.isAuthenticated
  });
  private readonly data = signal<CampaignProfileData>(this.readGuestProfile());
  private readonly loadedState = signal(false);
  private readonly errorState = signal<string | undefined>(undefined);
  private readonly syncStateValue = signal<CampaignProfileSyncState>(CampaignProfileSyncState.Guest);
  private readonly lastCommitResultValue = signal<CampaignRewardCommitResult | undefined>(undefined);
  private activeSessionKey?: string;
  private offlineState?: OfflineCampaignState;
  private offlineOwner?: string;
  private offlineAvailable = false;
  private retryTimer?: ReturnType<typeof setTimeout>;

  readonly loaded = this.loadedState.asReadonly();
  readonly profileData = this.data.asReadonly();
  readonly profile = computed(() => this.data().profile);
  readonly error = this.errorState.asReadonly();
  readonly syncState = this.syncStateValue.asReadonly();
  readonly lastCommitResult = this.lastCommitResultValue.asReadonly();

  constructor() {
    if (typeof window !== "undefined") {
      window.addEventListener("online", this.resetBackoffOnOnline);
      this.destroyRef.onDestroy(() => window.removeEventListener("online", this.resetBackoffOnOnline));
    }
    this.destroyRef.onDestroy(() => clearTimeout(this.retryTimer));
    const sessionSubscription = this.authService.sessionChanges?.subscribe((session) => {
      if (!session) {
        this.activeSessionKey = undefined;
        this.loadedState.set(false);
        this.syncRunner.resetBackoff();
        return;
      }
      const sessionKey = session.access_token ?? session.user?.id ?? "__authenticated__";
      if (this.activeSessionKey !== sessionKey) {
        this.activeSessionKey = sessionKey;
        this.loadedState.set(false);
        this.syncRunner.resetBackoff();
      }
    });
    if (sessionSubscription) {
      this.destroyRef.onDestroy(() => sessionSubscription.unsubscribe());
    }
  }

  async load(): Promise<void> {
    if (this.loadedState() && this.syncStateValue() !== CampaignProfileSyncState.Error) return;
    const guest = this.readGuestProfile();
    if (!this.authService.isAuthenticated) {
      this.data.set(guest);
      this.loadedState.set(true);
      this.syncStateValue.set(CampaignProfileSyncState.Guest);
      return;
    }
    const owner = this.authService.userId;
    if (!owner) throw new Error("Campaign account identity is unavailable");
    if (this.offlineOwner !== owner) {
      this.offlineOwner = owner;
      this.offlineState = this.readOfflineState(owner);
      this.data.set(this.offlineState?.profileData ?? guest);
    }
    await this.syncRunner.run(async () => {
      this.syncStateValue.set(CampaignProfileSyncState.Loading);
      try {
        if (this.offlineState?.runs.length) {
          await this.reconcileOfflineRuns(owner);
          if (this.authService.userId !== owner) return;
          if (this.offlineState?.runs.length) {
            this.errorState.set(undefined);
            this.syncStateValue.set(CampaignProfileSyncState.Pending);
            return;
          }
          this.offlineAvailable = false;
          this.errorState.set(undefined);
          this.syncStateValue.set(CampaignProfileSyncState.Synced);
          return;
        }
        const remote = await firstValueFrom(
          this.httpClient.get<CampaignProfileData>(`${environment.api}api/probable-waffle/campaign/profile`)
        );
        if (this.authService.userId !== owner) return;
        if (this.offlineState) {
          this.data.set(remote);
          this.offlineState.profileData = remote;
          this.writeOfflineState(owner);
          this.offlineAvailable = false;
          this.errorState.set(undefined);
          this.syncStateValue.set(CampaignProfileSyncState.Synced);
          return;
        }
        const merged = mergeCampaignProfileData(guest, remote);
        this.data.set(merged);
        const reconciled = await firstValueFrom(
          this.httpClient.post<CampaignProfileData>(`${environment.api}api/probable-waffle/campaign/merge`, {
            profile: guest.profile,
            completedMissions: guest.completedMissions
          } satisfies CampaignProfileMergeRequest)
        );
        if (this.authService.userId !== owner) return;
        this.data.set(reconciled);
        this.offlineState = { profileData: reconciled, runs: [] };
        this.writeOfflineState(owner);
        this.offlineAvailable = false;
        this.errorState.set(undefined);
        this.syncStateValue.set(CampaignProfileSyncState.Synced);
      } catch (error) {
        if (this.authService.userId !== owner) return;
        this.offlineAvailable = isTransientHttpOutageError(error);
        this.errorState.set(
          this.offlineAvailable
            ? "Campaign progress is saved locally and will synchronize when the connection returns."
            : "Campaign progress is saved locally, but synchronization stopped because the server rejected it."
        );
        this.syncStateValue.set(CampaignProfileSyncState.Error);
        throw error;
      } finally {
        if (this.authService.userId === owner) this.loadedState.set(true);
      }
    });
    if (this.offlineAvailable && !this.retryTimer) {
      const delay = Math.max(1000, this.syncRunner.nextRetryAt - Date.now());
      this.retryTimer = setTimeout(() => {
        this.retryTimer = undefined;
        if (this.authService.isAuthenticated) void this.load();
      }, delay);
    }
  }

  async startRun(
    missionId: CampaignMissionId,
    difficulty: CampaignDifficulty = "normal"
  ): Promise<CampaignRunStartRequest> {
    await this.load();
    if (this.authService.isAuthenticated && this.errorState() && !this.offlineAvailable)
      throw new Error(this.errorState());
    const profile = this.profile();
    const selectedLoadoutIds = [...profile.activeLoadoutIds].sort();
    const mission = AOTA_CAMPAIGN_CATALOG.chapters
      .flatMap((chapter) => chapter.missions)
      .find((candidate) => candidate.id === missionId);
    if (!mission) throw new Error(`Campaign mission ${missionId} is not in the catalogue`);
    const completed = new Set(this.data().completedMissions.map((completion) => completion.missionId));
    const requiresDeveloperOverride =
      mission.availability !== "playable" || mission.prerequisites.some((prerequisite) => !completed.has(prerequisite));
    if (environment.production && requiresDeveloperOverride) {
      throw new Error(`Campaign mission ${missionId} is locked or planned`);
    }
    const request: CampaignRunStartRequest = {
      runId: crypto.randomUUID(),
      missionId,
      missionRevision: AOTA_CAMPAIGN_CONTENT_REGISTRY.getMission(missionId).revision,
      difficulty,
      baseProfileRevision: profile.progression.revision,
      selectedLoadoutIds,
      loadoutSnapshotHash: campaignLoadoutSnapshotHash(profile.progression.revision, selectedLoadoutIds),
      developerOverride: !environment.production && requiresDeveloperOverride
    };
    if (this.authService.isAuthenticated) {
      const owner = this.authService.userId;
      if (!owner) throw new Error("Campaign account identity is unavailable");
      const state = this.offlineState ?? { profileData: this.data(), runs: [] };
      const nextState: OfflineCampaignState = { ...state, runs: [...state.runs, { start: request }] };
      this.writeOfflineState(owner, nextState);
      this.offlineState = nextState;
      if (!this.offlineAvailable) {
        try {
          await firstValueFrom(this.httpClient.post(`${environment.api}api/probable-waffle/campaign/runs`, request));
        } catch (error) {
          if (!isTransientHttpOutageError(error)) {
            this.offlineState.runs = this.offlineState.runs.filter((run) => run.start.runId !== request.runId);
            this.writeOfflineState(owner);
            throw error;
          }
          this.offlineAvailable = true;
          this.errorState.set("Campaign progress is saved locally and will synchronize when the connection returns.");
          this.syncStateValue.set(CampaignProfileSyncState.Error);
        }
      }
    }
    return request;
  }

  /**
   * Commits an eligible victory through a local optimistic transaction or the server's
   * atomic profile/reward endpoint. It preserves the latest reactive profile on conflict,
   * records the result for UI feedback, and never treats a failed or stale commit as a
   * completed reward claim.
   */
  async commitVictory(request: CampaignVictoryCommitRequest): Promise<CampaignRewardCommitResult | undefined> {
    const queuedOwner = this.offlineState?.runs.some((run) => run.start.runId === request.runId)
      ? this.offlineOwner
      : undefined;
    const sessionChanged = !!queuedOwner && this.authService.userId !== queuedOwner;
    if (!sessionChanged) await this.load();
    if (request.replayPlayback) {
      const result: CampaignRewardCommitResult = {
        runId: request.runId,
        status: "rejected",
        profile: this.profile().progression,
        appliedRewardIds: [],
        skippedRewardIds: [...request.discoveredRewardIds].sort(),
        warnings: [],
        rejectionReason: "Replay playback cannot commit rewards"
      };
      this.lastCommitResultValue.set(result);
      return result;
    }
    const owner = queuedOwner ?? (this.authService.isAuthenticated ? this.authService.userId : null);
    const queuedRun = owner ? this.offlineState?.runs.find((run) => run.start.runId === request.runId) : undefined;
    if (owner && !queuedRun) throw new Error("Campaign run was not found in the local queue");
    const current = sessionChanged && this.offlineState ? this.offlineState.profileData : this.data();
    if (current.profile.committedRunIds.includes(request.runId)) {
      const result: CampaignRewardCommitResult = {
        runId: request.runId,
        status: "already-committed",
        profile: current.profile.progression,
        appliedRewardIds: [],
        skippedRewardIds: [],
        warnings: []
      };
      this.lastCommitResultValue.set(result);
      return result;
    }
    const result = new CampaignRewardCommitService(AOTA_CAMPAIGN_PROGRESSION_REGISTRY).commit(
      owner ?? "guest",
      current.profile.progression,
      request,
      AOTA_CAMPAIGN_CONTENT_REGISTRY.getRewards(request.missionId)
    );
    let profile: CampaignProfile = {
      ...current.profile,
      progression: result.profile,
      seenCinematicIds: [...new Set([...current.profile.seenCinematicIds, ...(request.seenCinematicIds ?? [])])].sort()
    };
    if (result.status === "committed") {
      profile = applyCampaignMissionMastery(profile, request, new Date().toISOString());
      profile = { ...profile, committedRunIds: [...profile.committedRunIds, request.runId].sort() };
    }
    const completedMissions =
      request.outcome === CampaignMissionOutcome.Victory && result.status === "committed"
        ? mergeCampaignProfileData(current, {
            profile,
            completedMissions: [{ missionId: request.missionId, completedAt: new Date().toISOString() }]
          }).completedMissions
        : current.completedMissions;
    const next = { profile, completedMissions } satisfies CampaignProfileData;
    if (owner && queuedRun && this.offlineState) {
      const eligibleResult = request.outcome === CampaignMissionOutcome.Victory && request.integrity.eligibleForRewards;
      const runs = eligibleResult
        ? this.offlineState.runs.map((run) =>
            run.start.runId === request.runId ? { ...run, result: sortedCommitRequest(request) } : run
          )
        : this.offlineState.runs.filter((run) => run.start.runId !== request.runId);
      const nextState: OfflineCampaignState = { profileData: next, runs };
      this.writeOfflineState(owner, nextState);
      this.offlineState = nextState;
      if (!sessionChanged) {
        this.data.set(next);
        this.syncStateValue.set(CampaignProfileSyncState.Error);
        await this.load();
      } else {
        this.errorState.set("Campaign progress is saved locally. Sign in to the same account to synchronize it.");
      }
    } else {
      this.data.set(next);
      this.writeGuestProfile(next);
    }
    this.lastCommitResultValue.set(result);
    return result;
  }

  async selectActiveLoadouts(loadoutIds: readonly string[]): Promise<void> {
    const current = this.data();
    const selected = [...new Set(loadoutIds)]
      .filter((id) => current.profile.progression.loadouts[id] !== undefined)
      .sort();
    const next: CampaignProfileData = {
      ...current,
      profile: {
        ...current.profile,
        activeLoadoutIds: selected,
        progression: { ...current.profile.progression, revision: current.profile.progression.revision + 1 }
      }
    };
    await this.persistProfile(current.profile.progression.revision, next);
  }

  async saveLoadout(loadout: CampaignLoadout): Promise<boolean> {
    const current = this.data();
    const result = saveCampaignLoadout(current.profile.progression, loadout);
    if (!result.accepted) {
      this.errorState.set(result.reason);
      return false;
    }
    return this.persistProfile(current.profile.progression.revision, {
      ...current,
      profile: { ...current.profile, progression: result.profile }
    });
  }

  async respec(upgradeIds: readonly CampaignProgressionUpgradeId[]): Promise<boolean> {
    const current = this.data();
    const result = respecCampaignProgression(
      current.profile.progression,
      upgradeIds,
      AOTA_CAMPAIGN_PROGRESSION_REGISTRY
    );
    if (!result.accepted) {
      this.errorState.set(result.reason);
      return false;
    }
    return this.persistProfile(current.profile.progression.revision, {
      ...current,
      profile: { ...current.profile, progression: result.profile }
    });
  }

  async markCinematicSeen(cinematicId: string): Promise<void> {
    const current = this.data();
    if (current.profile.seenCinematicIds.includes(cinematicId)) return;
    const next = {
      ...current,
      profile: {
        ...current.profile,
        seenCinematicIds: [...current.profile.seenCinematicIds, cinematicId].sort()
      }
    } satisfies CampaignProfileData;
    this.data.set(next);
    if (this.authService.isAuthenticated && this.offlineOwner && this.offlineState) {
      this.offlineState.profileData = next;
      this.writeOfflineState(this.offlineOwner);
      if (this.offlineState.runs.length) return;
    } else {
      this.writeGuestProfile(next);
    }
    if (this.authService.isAuthenticated) {
      await this.syncRunner.run(async () => {
        const profileData = await firstValueFrom(
          this.httpClient.post<CampaignProfileData>(`${environment.api}api/probable-waffle/campaign/merge`, {
            profile: next.profile,
            completedMissions: next.completedMissions
          } satisfies CampaignProfileMergeRequest)
        );
        this.data.set(profileData);
        if (this.offlineOwner && this.offlineState) {
          this.offlineState.profileData = profileData;
          this.writeOfflineState(this.offlineOwner);
        }
      });
    }
  }

  /**
   * Commits a profile edit through optimistic revision control when signed in, or stores
   * it locally for a guest. A stale server revision intentionally leaves the current data
   * untouched and reports a recoverable UI error, preventing one device from silently
   * overwriting another device's progression or loadout.
   */
  private async persistProfile(baseProfileRevision: number, next: CampaignProfileData): Promise<boolean> {
    if (this.authService.isAuthenticated) {
      if (this.offlineState?.runs.length) {
        this.errorState.set("Finish synchronizing campaign runs before editing your loadout.");
        return false;
      }
      this.syncStateValue.set(CampaignProfileSyncState.Pending);
      try {
        const profileData = await firstValueFrom(
          this.httpClient.put<CampaignProfileData>(`${environment.api}api/probable-waffle/campaign/profile`, {
            baseProfileRevision,
            profile: next.profile
          } satisfies CampaignProfileUpdateRequest)
        );
        this.syncRunner.resetBackoff();
        this.data.set(profileData);
        if (this.offlineOwner && this.offlineState) {
          this.offlineState.profileData = profileData;
          this.writeOfflineState(this.offlineOwner);
        }
        this.errorState.set(undefined);
        this.syncStateValue.set(CampaignProfileSyncState.Synced);
        return true;
      } catch (error) {
        if (getHttpErrorStatus(error) === 409) {
          this.errorState.set("Campaign profile changed on another device. Reload before editing loadouts.");
        } else if (isTransientHttpOutageError(error)) {
          this.errorState.set("Campaign profile could not be synchronized. Reconnect and try again.");
        } else {
          this.errorState.set("Campaign profile update was rejected. Reload and try again.");
        }
        this.syncStateValue.set(CampaignProfileSyncState.Error);
        return false;
      }
    }
    this.data.set(next);
    this.writeGuestProfile(next);
    return true;
  }

  private readonly resetBackoffOnOnline = (): void => {
    this.syncRunner.resetBackoff();
    if (this.authService.isAuthenticated) {
      this.syncStateValue.set(CampaignProfileSyncState.Error);
      void this.load();
    }
  };

  /** Replays only completed runs, in order, retaining every item until the server confirms it. */
  private async reconcileOfflineRuns(owner: string): Promise<void> {
    const state = this.offlineState;
    if (!state) return;
    while (true) {
      const index = state.runs.findIndex((entry) => entry.result !== undefined);
      if (index < 0) return;
      const run = state.runs[index];
      if (!run?.result) return;
      await firstValueFrom(this.httpClient.post(`${environment.api}api/probable-waffle/campaign/runs`, run.start));
      if (this.offlineState !== state || this.authService.userId !== owner) return;
      const response = await firstValueFrom(
        this.httpClient.post<CampaignVictoryCommitResponse>(
          `${environment.api}api/probable-waffle/campaign/results`,
          run.result
        )
      );
      if (this.offlineState !== state || this.authService.userId !== owner) return;
      if (response.result.status !== "committed" && response.result.status !== "already-committed") {
        throw new Error(response.result.rejectionReason ?? "Campaign result was rejected");
      }
      state.runs.splice(index, 1);
      if (!state.runs.some((entry) => entry.result)) {
        state.profileData = response.profileData;
        this.data.set(response.profileData);
      }
      this.writeOfflineState(owner);
    }
  }

  private readOfflineState(owner: string): OfflineCampaignState | undefined {
    const stored = localStorage.getItem(`aota-campaign-offline:${owner}`);
    if (!stored) return undefined;
    const state = JSON.parse(stored) as OfflineCampaignState;
    if (
      !state.profileData ||
      !isCampaignProfile(state.profileData.profile) ||
      !Array.isArray(state.profileData.completedMissions) ||
      !Array.isArray(state.runs)
    ) {
      throw new Error("Saved offline campaign data is invalid and has been preserved");
    }
    return state;
  }

  private writeOfflineState(owner: string, state = this.offlineState): void {
    if (state) localStorage.setItem(`aota-campaign-offline:${owner}`, JSON.stringify(state));
  }

  private readGuestProfile(): CampaignProfileData {
    try {
      const stored = JSON.parse(
        localStorage.getItem(GUEST_PROFILE_KEY) ?? "null"
      ) as Partial<CampaignProfileData> | null;
      if (stored && isCampaignProfile(stored.profile) && Array.isArray(stored.completedMissions)) {
        return { profile: stored.profile, completedMissions: stored.completedMissions };
      }
      const legacy = JSON.parse(localStorage.getItem(LEGACY_PROGRESS_KEY) ?? "null") as CampaignProgressData | null;
      return profileDataFromLegacyCompletions(legacy?.completedMissions ?? [], AOTA_CAMPAIGN_PROGRESSION_REGISTRY);
    } catch {
      return { profile: createInitialCampaignProfile(AOTA_CAMPAIGN_PROGRESSION_REGISTRY), completedMissions: [] };
    }
  }

  private writeGuestProfile(data: CampaignProfileData): void {
    localStorage.setItem(GUEST_PROFILE_KEY, JSON.stringify(data));
  }
}

function sortedCommitRequest(request: CampaignVictoryCommitRequest): CampaignVictoryCommitRequest {
  return {
    ...request,
    completedObjectiveIds: [...request.completedObjectiveIds].sort(),
    seenCinematicIds: [...(request.seenCinematicIds ?? [])].sort(),
    discoveredRewardIds: [...request.discoveredRewardIds].sort(),
    ...(request.mapGraphMutations?.length
      ? {
          mapGraphMutations: [...request.mapGraphMutations].sort((left, right) =>
            left.mutationId.localeCompare(right.mutationId)
          )
        }
      : {}),
    integrity: { ...request.integrity, invalidationReasons: [...request.integrity.invalidationReasons].sort() }
  };
}
