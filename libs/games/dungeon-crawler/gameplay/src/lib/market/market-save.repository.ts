import { decodeMarketSave, type MarketSave } from "./market-save";

const legacyKey = "fuzzy-waddle.the-market-below";
const storeName = "game-saves";
const checkpoint = "autosave";

function legacySave(): MarketSave | null {
  try {
    return decodeMarketSave(JSON.parse(localStorage.getItem(legacyKey) ?? "null"));
  } catch {
    return null;
  }
}

function openDatabase(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open("the-market-below-db", 1);
    request.onupgradeneeded = () => request.result.createObjectStore(storeName);
    request.onblocked = () => {
      request.onsuccess = () => request.result.close();
      reject(new Error("Checkpoint database is blocked"));
    };
    request.onerror = () => reject(request.error);
    request.onsuccess = () => {
      const db = request.result;
      db.onversionchange = () => db.close();
      resolve(db);
    };
  });
}

// Read and import in one transaction so another tab cannot overwrite a newer checkpoint.
async function transact(save?: MarketSave): Promise<MarketSave | null> {
  const db = await openDatabase();
  try {
    return await new Promise<MarketSave | null>((resolve, reject) => {
      const transaction = db.transaction(storeName, "readwrite");
      const store = transaction.objectStore(storeName);
      let result = save ?? null;
      transaction.onabort = () => reject(transaction.error ?? new Error("Checkpoint transaction aborted"));
      transaction.oncomplete = () => resolve(result);
      if (save) {
        store.put(save, checkpoint);
        return;
      }
      const read = store.get(checkpoint);
      read.onsuccess = () => {
        if (read.result !== undefined) {
          result = decodeMarketSave(read.result);
          if (!result) transaction.abort();
          return;
        }
        result = legacySave();
        if (result) store.add(result, checkpoint);
      };
    });
  } finally {
    db.close();
  }
}

export async function loadMarketSave(): Promise<{ save: MarketSave | null; writable: boolean }> {
  try {
    const save = await transact();
    if (save) {
      try {
        localStorage.removeItem(legacyKey);
      } catch {
        // IndexedDB is authoritative even when the browser denies localStorage access.
      }
    }
    return { save, writable: true };
  } catch {
    // Don't overwrite an unreadable checkpoint. Still allow play in this tab.
    return { save: legacySave(), writable: false };
  }
}

export async function storeMarketSave(save: MarketSave): Promise<void> {
  await transact(structuredClone(save));
}
