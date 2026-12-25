import { HttpClient } from "@angular/common/http";
import { DestroyRef, inject, Injectable } from "@angular/core";
import { firstValueFrom } from "rxjs";
import { AuthService } from "@fuzzy-waddle/platform-identity/client/auth/auth.service";
import { environment } from "@fuzzy-waddle/environments/environment";
import { BackedOffSyncRunner } from "@fuzzy-waddle/platform-game-host/angular/http/backed-off-sync-runner";
import { GameSaveRepository } from "./game-save.repository";
import { GameSaveScope, GameSaveSyncState, type EncodedGameSaveRecord } from "@fuzzy-waddle/probable-waffle-protocol";
import { GameSaveSyncServiceInterface } from "./game-save-sync.service.interface";
import type { RemoteGameSaveRecord } from "./remote-game-save-record";

@Injectable({ providedIn: "root" })
/**
 * Synchronizes queued local saves with the remote API using {@link BackedOffSyncRunner} so offline or
 * failing backend requests back off cleanly instead of causing retry storms.
 */
export class GameSaveSyncService implements GameSaveSyncServiceInterface {
  private readonly authService = inject(AuthService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly httpClient = inject(HttpClient);
  private readonly repository = inject(GameSaveRepository);
  private readonly syncRunner = new BackedOffSyncRunner({
    canRun: () => this.authService.isAuthenticated
  });
  /** Tracks the current session identity so duplicate emissions do not clear active backoff. */
  private activeSessionKey?: string;

  constructor() {
    // A save queued while offline must retry when connectivity returns even if the player does not save again.
    if (typeof window !== "undefined") {
      window.addEventListener("online", this.flushOnReconnect);
      this.destroyRef.onDestroy(() => window.removeEventListener("online", this.flushOnReconnect));
    }
    const sessionSubscription = this.authService.sessionChanges?.subscribe((session) => {
      if (!session) {
        this.activeSessionKey = undefined;
        this.syncRunner.resetBackoff();
        this.syncRunner.clearRejectedItems();
        return;
      }
      const sessionKey = session.access_token ?? session.user?.id ?? "__authenticated__";
      if (this.activeSessionKey !== sessionKey) {
        this.activeSessionKey = sessionKey;
        this.syncRunner.resetBackoff();
      }
      void this.flush();
    });
    if (sessionSubscription) {
      this.destroyRef.onDestroy(() => sessionSubscription.unsubscribe());
    }
  }

  /**
   * Pulls remote saves and uploads unsynced local records when authenticated and outside the active backoff
   * window. Concurrent callers share the active sync pass.
   */
  flush(): Promise<void> {
    return this.syncRunner.run(async (context) => {
      await this.pullAndMerge();
      const pendingSaves = (await this.repository.listIncludingDeleted()).filter(
        (save) => save.syncState !== GameSaveSyncState.Synced
      );
      await context.runBatch(pendingSaves, {
        getItemKey: (save) => save.id,
        getItemRevision: (save) => save.revision,
        process: (save) => this.uploadSave(this.toSyncPayload(save)),
        onSuccess: async (save) => {
          await this.repository.applySyncResult(
            save.id,
            save,
            save.syncState === GameSaveSyncState.Deleted ? undefined : { ...save, syncState: GameSaveSyncState.Synced }
          );
        },
        onFailure: async (save) => {
          // Preserve Deleted tombstones on failure so offline deletes are not resurrected into the load list.
          if (save.syncState !== GameSaveSyncState.Deleted && save.syncState !== GameSaveSyncState.Failed) {
            await this.repository.applySyncResult(save.id, save, { ...save, syncState: GameSaveSyncState.Failed });
          }
        }
      });
    });
  }

  private readonly flushOnReconnect = (): void => {
    this.syncRunner.resetBackoff();
    void this.flush();
  };

  /**
   * Pulls remote save metadata and merges newer server revisions into IndexedDB. Throws on HTTP failure so
   * {@link syncRunner} aborts queued POST uploads and enters exponential backoff.
   */
  private async pullAndMerge(): Promise<void> {
    const remoteRecords = await firstValueFrom(
      this.httpClient.get<RemoteGameSaveRecord[]>(`${environment.api}api/probable-waffle/game-saves`)
    );
    const local = new Map((await this.repository.listIncludingDeleted()).map((record) => [record.id, record]));
    for (const remote of remoteRecords) {
      const localRecord = local.get(remote.id);
      if (
        localRecord &&
        (localRecord.revision > remote.revision ||
          (localRecord.revision === remote.revision && localRecord.updatedAt >= remote.updated_at))
      )
        continue;
      if (remote.is_deleted) {
        await this.repository.applySyncResult(remote.id, localRecord, undefined);
        continue;
      }
      const campaign =
        remote.scope === GameSaveScope.Campaign &&
        remote.campaign_chapter_id &&
        remote.campaign_mission_id &&
        remote.campaign_run_id
          ? {
              ...(remote.campaign_id ? { campaignId: remote.campaign_id } : {}),
              chapterId: remote.campaign_chapter_id,
              missionId: remote.campaign_mission_id,
              runId: remote.campaign_run_id,
              ...(remote.campaign_mission_revision ? { missionRevision: remote.campaign_mission_revision } : {}),
              ...(remote.campaign_runtime_schema_version
                ? { runtimeSchemaVersion: remote.campaign_runtime_schema_version }
                : {}),
              ...(remote.campaign_profile_revision !== null
                ? { profileRevision: remote.campaign_profile_revision }
                : {}),
              selectedLoadoutIds: [...(remote.campaign_loadout_ids ?? [])].sort(),
              loadoutSnapshotHash: remote.campaign_loadout_snapshot_hash ?? "",
              ...(remote.campaign_checkpoint_id ? { checkpointId: remote.campaign_checkpoint_id } : {}),
              ...(remote.campaign_participant_count ? { participantCount: remote.campaign_participant_count } : {}),
              participantProgressionSnapshots: structuredClone(remote.campaign_participant_progression_snapshots ?? [])
            }
          : undefined;
      if (remote.scope === GameSaveScope.Campaign && !campaign) continue;
      const record: EncodedGameSaveRecord = {
        id: remote.id,
        formatVersion: remote.format_version,
        scope: remote.scope,
        kind: remote.kind,
        name: remote.name ?? undefined,
        createdAt: remote.created_at,
        updatedAt: remote.updated_at,
        revision: remote.revision,
        syncState: GameSaveSyncState.Synced,
        campaign,
        thumbnail: remote.thumbnail ?? undefined,
        encodedGameInstanceData: remote.encoded_game_instance_data
      };
      await this.repository.applySyncResult(remote.id, localRecord, record);
    }
  }

  /** Serializes a local save record into the API upsert payload expected by `GameSaveController`. */
  private toSyncPayload(save: EncodedGameSaveRecord): object {
    return {
      id: save.id,
      scope: save.scope,
      kind: save.kind,
      name: save.name,
      revision: save.revision,
      formatVersion: save.formatVersion,
      isDeleted: save.syncState === GameSaveSyncState.Deleted,
      thumbnail: save.thumbnail,
      encodedGameInstanceData: save.encodedGameInstanceData,
      campaignChapterId: save.campaign?.chapterId,
      campaignId: save.campaign?.campaignId,
      campaignMissionId: save.campaign?.missionId,
      campaignRunId: save.campaign?.runId,
      campaignMissionRevision: save.campaign?.missionRevision,
      campaignRuntimeSchemaVersion: save.campaign?.runtimeSchemaVersion,
      campaignProfileRevision: save.campaign?.profileRevision,
      campaignLoadoutIds: save.campaign?.selectedLoadoutIds,
      campaignLoadoutSnapshotHash: save.campaign?.loadoutSnapshotHash,
      campaignCheckpointId: save.campaign?.checkpointId,
      campaignParticipantCount: save.campaign?.participantCount,
      campaignParticipantProgressionSnapshots: save.campaign?.participantProgressionSnapshots
    };
  }

  // payload.encodedGameInstanceData contains the full serialized game/campaign runtime state, so
  // this request can exceed Express/body-parser's default 100kb limit. The API endpoint
  // (GameSaveController) relies on a raised JSON body-size limit configured in apps/api/src/main.ts
  // (app.useBodyParser); if save sizes keep growing, that limit needs to grow (or saves need to be
  // compressed/diffed) alongside this upload.
  private async uploadSave(payload: object): Promise<void> {
    await firstValueFrom(this.httpClient.post(`${environment.api}api/probable-waffle/game-saves`, payload));
  }
}
