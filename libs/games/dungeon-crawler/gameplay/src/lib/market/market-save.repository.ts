import { decodeMarketSave, type MarketSave } from "./market-save";

const storeName = "game-saves";
const checkpoint = "autosave";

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

async function transact(save?: MarketSave): Promise<MarketSave | null> {
  const db = await openDatabase();
  try {
    return await new Promise<MarketSave | null>((resolve, reject) => {
      const transaction = db.transaction(storeName, save ? "readwrite" : "readonly");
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
        if (read.result === undefined) return;
        result = decodeMarketSave(read.result);
        if (!result) transaction.abort();
      };
    });
  } finally {
    db.close();
  }
}

export async function loadMarketSave(): Promise<{ save: MarketSave | null; writable: boolean }> {
  try {
    return { save: await transact(), writable: true };
  } catch {
    // Don't overwrite an unreadable checkpoint. Still allow play in this tab.
    return { save: null, writable: false };
  }
}

export async function storeMarketSave(save: MarketSave): Promise<void> {
  await transact(structuredClone(save));
}
