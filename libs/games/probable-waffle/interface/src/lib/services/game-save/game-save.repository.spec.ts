import { TestBed } from "@angular/core/testing";
import {
  GAME_SAVE_FORMAT_VERSION,
  GameSaveKind,
  GameSaveScope,
  GameSaveSyncState,
  type EncodedGameSaveRecord
} from "@fuzzy-waddle/probable-waffle-protocol";
import { GameSaveRepository } from "./game-save.repository";

type GameSaveRepositoryInternals = {
  read(): Promise<EncodedGameSaveRecord[]>;
};

describe("GameSaveRepository", () => {
  function record(
    id: string,
    updatedAt: string,
    syncState: GameSaveSyncState = GameSaveSyncState.Local
  ): EncodedGameSaveRecord {
    return {
      id,
      formatVersion: GAME_SAVE_FORMAT_VERSION,
      scope: GameSaveScope.Skirmish,
      kind: GameSaveKind.Manual,
      createdAt: updatedAt,
      updatedAt,
      revision: 1,
      syncState,
      encodedGameInstanceData: "encoded"
    };
  }

  it("filters tombstones and sorts newest saves first", async () => {
    const repository = TestBed.inject(GameSaveRepository);
    jest
      .spyOn(repository as unknown as GameSaveRepositoryInternals, "read")
      .mockResolvedValue([
        record("older", "2026-01-01T00:00:00.000Z"),
        record("deleted", "2026-03-01T00:00:00.000Z", GameSaveSyncState.Deleted),
        record("newer", "2026-02-01T00:00:00.000Z")
      ]);

    await expect(repository.list()).resolves.toEqual([
      expect.objectContaining({ id: "newer" }),
      expect.objectContaining({ id: "older" })
    ]);
  });

  it("applies sync updates only when the stored revision, timestamp, and sync state still match", async () => {
    const repository = TestBed.inject(GameSaveRepository);
    const stored = new Map<string, EncodedGameSaveRecord>([
      ["archive-1", record("archive-1", "2026-01-01T00:00:00.000Z")]
    ]);
    const close = jest.fn();
    jest
      .spyOn(repository as unknown as { openDatabase(): Promise<IDBDatabase> }, "openDatabase")
      .mockImplementation(async () => {
        return {
          close,
          transaction: () => {
            const transaction: {
              oncomplete?: () => void;
              onerror?: () => void;
              onabort?: () => void;
              objectStore: () => {
                get: (id: string) => { result?: EncodedGameSaveRecord; onsuccess?: () => void };
                put: (value: EncodedGameSaveRecord) => void;
                delete: (id: string) => void;
              };
            } = {
              objectStore: () => ({
                get: (id: string) => {
                  const req: { result?: EncodedGameSaveRecord; onsuccess?: () => void } = { result: stored.get(id) };
                  queueMicrotask(() => {
                    req.onsuccess?.();
                    transaction.oncomplete?.();
                  });
                  return req;
                },
                put: (value: EncodedGameSaveRecord) => {
                  stored.set(value.id, value);
                },
                delete: (id: string) => {
                  stored.delete(id);
                }
              })
            };
            return transaction;
          }
        } as unknown as IDBDatabase;
      });

    const initial = stored.get("archive-1")!;
    const synced = { ...initial, syncState: GameSaveSyncState.Synced };
    await repository.applySyncResult("archive-1", initial, synced);
    expect(stored.get("archive-1")).toEqual(synced);

    // Stale sync result for the earlier Local state must not overwrite the newer revision.
    const newer = { ...synced, revision: 2, updatedAt: "2026-01-02T00:00:00.000Z", syncState: GameSaveSyncState.Local };
    stored.set("archive-1", newer);
    await repository.applySyncResult("archive-1", initial, { ...initial, syncState: GameSaveSyncState.Failed });
    expect(stored.get("archive-1")).toEqual(newer);

    // Matching delete removes the record.
    await repository.applySyncResult("archive-1", newer, undefined);
    expect(stored.has("archive-1")).toBe(false);
    expect(close).toHaveBeenCalledTimes(3);
  });
});
