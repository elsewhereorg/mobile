
/**
 * Synchronous key-value storage. Two stores keep concerns apart:
 *  - `appStorage`: preferences and small UI state (survives cache resets)
 *  - `queryStorage`: the persisted TanStack Query cache (safe to wipe)
 * Secrets (refresh tokens) belong in expo-secure-store, not here.
 *
 * Web build: localStorage (the native builds use MMKV or expo-sqlite, see kv.ts).
 */
export interface KeyValueStore {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  remove(key: string): void;
}

export const storageBackend = 'localStorage' as const;

function createStore(id: string): KeyValueStore {
  const k = (key: string) => `${id}:${key}`;
  const ls = typeof localStorage === 'undefined' ? null : localStorage;
  return {
    getString: (key) => ls?.getItem(k(key)) ?? undefined,
    set: (key, value) => ls?.setItem(k(key), value),
    remove: (key) => ls?.removeItem(k(key)),
  };
}

export const appStorage = createStore('elsewhere.app');
export const queryStorage = createStore('elsewhere.query-cache');

/** Typed JSON helpers over a store. */
export function createJsonStore(storage: KeyValueStore) {
  return {
    get<T>(key: string): T | undefined {
      const raw = storage.getString(key);
      if (raw === undefined) return undefined;
      try {
        return JSON.parse(raw) as T;
      } catch {
        storage.remove(key);
        return undefined;
      }
    },
    set<T>(key: string, value: T): void {
      storage.set(key, JSON.stringify(value));
    },
    remove(key: string): void {
      storage.remove(key);
    },
  };
}

export const appJson = createJsonStore(appStorage);

/** Adapter matching the Storage-like interface TanStack's sync persister expects. */
export const queryPersistStorage = {
  getItem: (key: string): string | null => queryStorage.getString(key) ?? null,
  setItem: (key: string, value: string): void => queryStorage.set(key, value),
  removeItem: (key: string): void => queryStorage.remove(key),
};
