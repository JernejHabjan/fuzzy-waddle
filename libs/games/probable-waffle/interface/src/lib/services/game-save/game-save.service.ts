import { inject, Injectable } from "@angular/core";
import { Subject } from "rxjs";
import {
  type CampaignMissionId,
  type EncodedGameSaveRecord,
  GAME_SAVE_FORMAT_VERSION,
  GameSaveKind,
  type GameSaveListEntry,
  type GameSaveRecord,
  GameSaveScope,
  GameSaveSyncState,
  isSupportedGameSaveRecord,
  ProbableWaffleGameInstanceType
} from "@fuzzy-waddle/probable-waffle-protocol";
import { GameSaveRepository } from "./game-save.repository";
import { GameSaveSyncService } from "./game-save-sync.service";
import { GameSaveCodecService } from "./game-save-codec.service";
import { GameSaveServiceInterface } from "./game-save.service.interface";
import type { SaveGameRequest } from "./save-game-request";
import { GameSavePort } from "@fuzzy-waddle/probable-waffle-gameplay/core/ports/game-save.port";
import { migrateGameSaveRecord, unsupportedGameSaveRecord } from "./game-save-migration";

@Injectable({ providedIn: "root" })
/** Defines the game save service contract used by this module; its declared members form the compatible boundary for linked consumers. */
export class GameSaveService extends GameSavePort implements GameSaveServiceInterface {
  private readonly repository = inject(GameSaveRepository);
  private readonly syncService = inject(GameSaveSyncService);
  private readonly codec = inject(GameSaveCodecService);
  private readonly replayWrites = new Map<string, Promise<GameSaveRecord>>();
  private readonly savedSubject = new Subject<GameSaveRecord>();
  readonly saved$ = this.savedSubject.asObservable();

  async save(request: SaveGameRequest): Promise<GameSaveRecord> {
    // Freeze before the first repository await; callers may resume simulation while encryption/storage is pending.
    const detached = { ...request, gameInstanceData: structuredClone(request.gameInstanceData) };
    const archiveId = request.replayArchiveSaveId;
    if (!archiveId || request.scope !== GameSaveScope.Skirmish || request.kind !== GameSaveKind.Archive) {
      return this.saveDetached(detached);
    }

    // A shutdown write can race a manual save that was captured earlier but still awaits storage.
    const pending = this.replayWrites.get(archiveId);
    const write = (pending ? pending.catch(() => undefined) : Promise.resolve()).then(() =>
      this.saveDetached(detached, archiveId)
    );
    this.replayWrites.set(archiveId, write);
    try {
      return await write;
    } finally {
      if (this.replayWrites.get(archiveId) === write) this.replayWrites.delete(archiveId);
    }
  }

  private async saveDetached(request: SaveGameRequest, archiveId?: string): Promise<GameSaveRecord> {
    const now = new Date().toISOString();
    const existing = await this.list();
    const overwrite = archiveId
      ? existing.filter(isSupportedGameSaveRecord).find((record) => record.id === archiveId)
      : request.overwriteSaveId
        ? existing
            .filter(isSupportedGameSaveRecord)
            .find(
              (record) =>
                record.id === request.overwriteSaveId &&
                record.scope === request.scope &&
                record.kind === GameSaveKind.Manual &&
                this.hasMatchingSaveScope(record, request)
            )
        : request.kind === GameSaveKind.Quicksave
          ? existing
              .filter(isSupportedGameSaveRecord)
              .find(
                (record) =>
                  record.kind === GameSaveKind.Quicksave &&
                  record.scope === request.scope &&
                  this.hasMatchingSaveScope(record, request)
              )
          : undefined;
    let gameInstanceData = request.gameInstanceData;
    const thumbnail = archiveId ? request.thumbnail || overwrite?.thumbnail : request.thumbnail;
    if (archiveId && overwrite) {
      const saved = overwrite.gameInstanceData.gameInstanceMetadataData?.startOptions?.replayData;
      const incoming = gameInstanceData.gameInstanceMetadataData?.startOptions?.replayData;
      if (
        overwrite.scope !== GameSaveScope.Skirmish ||
        overwrite.kind !== GameSaveKind.Archive ||
        !saved ||
        !incoming
      ) {
        throw new Error("Skirmish replay archive ID conflicts with an existing save");
      }
      const savedTick = saved.endTick ?? 0;
      const incomingTick = incoming.endTick ?? 0;
      // The final tick can also gain command outcomes after the manual save was captured.
      if (
        savedTick > incomingTick ||
        (savedTick === incomingTick && (saved.commandOutcomes?.length ?? 0) >= (incoming.commandOutcomes?.length ?? 0))
      ) {
        if (thumbnail === overwrite.thumbnail) return overwrite;
        gameInstanceData = overwrite.gameInstanceData;
      }
    }
    const record: GameSaveRecord = {
      id: overwrite?.id ?? archiveId ?? crypto.randomUUID(),
      formatVersion: GAME_SAVE_FORMAT_VERSION,
      scope: request.scope,
      kind: request.kind,
      name: request.name,
      createdAt: overwrite?.createdAt ?? now,
      updatedAt: now,
      revision: (overwrite?.revision ?? 0) + 1,
      syncState: GameSaveSyncState.Local,
      campaign: request.campaign,
      thumbnail,
      gameInstanceData
    };
    await this.repository.upsert(await this.encodeRecord(record));
    await this.retainAutosaves(record);
    this.savedSubject.next(record);
    const sync = this.syncService.flush();
    if (archiveId) {
      // The active pass may have already read storage before this capture was written.
      void sync
        .then(async () => {
          const latest = (await this.repository.list()).find((save) => save.id === record.id);
          if (latest?.revision === record.revision && latest.syncState === GameSaveSyncState.Local) {
            await this.syncService.flush();
          }
        })
        .catch((error: unknown) => console.error("Unable to synchronize Skirmish replay", error));
    }
    return record;
  }

  /** Documents the has matching save scope member and its declared contract at this boundary. */
  private hasMatchingSaveScope(record: GameSaveRecord, request: SaveGameRequest): boolean {
    if (record.scope === GameSaveScope.Skirmish) return request.scope === GameSaveScope.Skirmish;
    return (
      request.scope === GameSaveScope.Campaign &&
      record.campaign?.chapterId === request.campaign?.chapterId &&
      record.campaign?.missionId === request.campaign?.missionId &&
      record.campaign?.runId === request.campaign?.runId
    );
  }

  async list(): Promise<GameSaveListEntry[]> {
    const records = await this.repository.list();
    const decoded = await Promise.all(
      records.map(async (record) => {
        if (
          record.formatVersion !== 1 &&
          record.formatVersion !== 2 &&
          record.formatVersion !== GAME_SAVE_FORMAT_VERSION
        ) {
          return unsupportedGameSaveRecord(record, `Save format ${record.formatVersion} is not supported`).record;
        }
        try {
          const gameInstanceData = await this.codec.decode(record.encodedGameInstanceData);
          const migration = migrateGameSaveRecord(record, gameInstanceData);
          if (migration.status === "supported" && migration.migrated) {
            await this.repository.upsert(await this.encodeRecord(migration.record));
          }
          return migration.record;
        } catch (error) {
          console.error(`Unable to decode save ${record.id}`, error);
          return unsupportedGameSaveRecord(record, "Save payload could not be decoded").record;
        }
      })
    );
    return decoded;
  }

  async continueCampaignMission(missionId: CampaignMissionId): Promise<GameSaveRecord | undefined> {
    return (await this.list())
      .filter(isSupportedGameSaveRecord)
      .find(
        (record) =>
          record.scope === GameSaveScope.Campaign &&
          record.kind !== GameSaveKind.Archive &&
          record.campaign?.missionId === missionId &&
          record.gameInstanceData.gameInstanceMetadataData?.type !== ProbableWaffleGameInstanceType.Replay
      );
  }

  async rename(id: string, name: string): Promise<void> {
    const record = (await this.list()).filter(isSupportedGameSaveRecord).find((candidate) => candidate.id === id);
    if (!record || record.kind !== GameSaveKind.Manual) return;
    const encoded = (await this.repository.list()).find((candidate) => candidate.id === id);
    if (!encoded) return;
    await this.repository.upsert({
      ...encoded,
      ...record,
      encodedGameInstanceData: encoded.encodedGameInstanceData,
      name,
      updatedAt: new Date().toISOString(),
      revision: record.revision + 1,
      syncState: GameSaveSyncState.Local
    });
    void this.syncService.flush();
  }

  async delete(id: string): Promise<void> {
    await this.repository.markDeleted(id);
    void this.syncService.flush();
  }

  async exportSave(id: string): Promise<string | undefined> {
    const record = (await this.repository.list()).find((candidate) => candidate.id === id);
    return record ? JSON.stringify(record) : undefined;
  }

  /** Documents the retain autosaves member and its declared contract at this boundary. */
  private async retainAutosaves(newest: GameSaveRecord): Promise<void> {
    if (newest.kind !== GameSaveKind.Autosave) return;
    const scopeKey =
      newest.scope === GameSaveScope.Campaign
        ? newest.campaign?.missionId
        : newest.gameInstanceData.gameInstanceMetadataData?.gameInstanceId;
    const autosaves = (await this.list())
      .filter(isSupportedGameSaveRecord)
      .filter(
        (record) =>
          record.kind === GameSaveKind.Autosave &&
          record.scope === newest.scope &&
          (record.scope === GameSaveScope.Campaign
            ? record.campaign?.missionId === scopeKey && record.campaign?.runId === newest.campaign?.runId
            : record.gameInstanceData.gameInstanceMetadataData?.gameInstanceId === scopeKey)
      );
    await Promise.all(autosaves.slice(10).map((record) => this.delete(record.id)));
  }

  private async encodeRecord(record: GameSaveRecord): Promise<EncodedGameSaveRecord> {
    const { gameInstanceData, ...metadata } = record;
    return { ...metadata, encodedGameInstanceData: await this.codec.encode(gameInstanceData) };
  }
}
