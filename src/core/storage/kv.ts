import { isRunningInExpoGo } from 'expo';
import { SQLiteStorage } from 'expo-sqlite/kv-store';

/**
 * Synchronous key-value storage. Two stores keep concerns apart:
 *  - `appStorage`: preferences and small UI state (survives cache resets)
 *  - `queryStorage`: the persisted TanStack Query cache (safe to wipe)
 * Secrets (refresh tokens) belong in expo-secure-store, not here.
 *
 * Backend: MMKV (JSI) in development and production builds. Expo Go does not
 * ship MMKV's native code, so there we fall back to expo-sqlite's synchronous
 * kv-store. MMKV is required lazily so Expo Go never evaluates the module.
 */
export interface KeyValueStore {
  getString(key: string): string | undefined;
  set(key: string, value: string): void;
  remove(key: string): void;
}

function mmkvStore(id: string): KeyValueStore {
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { createMMKV } = require('react-native-mmkv') as typeof import('react-native-mmkv');
  const mmkv = createMMKV({ id });
  return {
    getString: (key) => mmkv.getString(key),
    set: (key, value) => mmkv.set(key, value),
    remove: (key) => {
      mmkv.remove(key);
    },
  };
}

function sqliteStore(id: string): KeyValueStore {
  const db = new SQLiteStorage(`${id}.db`);
  return {
    getString: (key) => db.getItemSync(key) ?? undefined,
    set: (key, value) => db.setItemSync(key, value),
    remove: (key) => {
      db.removeItemSync(key);
    },
  };
}

export const storageBackend: 'mmkv' | 'sqlite' = isRunningInExpoGo() ? 'sqlite' : 'mmkv';

function createStore(id: string): KeyValueStore {
  return storageBackend === 'mmkv' ? mmkvStore(id) : sqliteStore(id);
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
