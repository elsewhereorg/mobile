import { useQueryClient } from '@tanstack/react-query';
import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';

import { createHttpRepository, createMockRepository } from './api/create-repository';
import { RepositoryProvider } from './api/repository-context';
import { config } from './config';
import type { ServerInfo } from './server';
import { appJson } from './storage/kv';

const STORAGE_KEY = 'server';

interface ServerContextValue {
  /** The connected server, or null before one is chosen. Always null in mock mode. */
  server: ServerInfo | null;
  connect(info: ServerInfo): void;
  /** Forget the server (and its cached content) and return to the welcome screen. */
  disconnect(): void;
}

const ServerContext = createContext<ServerContextValue | null>(null);

export function ServerProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient();
  const [server, setServer] = useState<ServerInfo | null>(() => appJson.get<ServerInfo>(STORAGE_KEY) ?? null);

  const value = useMemo<ServerContextValue>(() => {
    // Cached content and the viewer belong to the old server; drop them (the persister follows).
    const switchTo = (next: ServerInfo | null) => {
      queryClient.clear();
      if (next) appJson.set(STORAGE_KEY, next);
      else appJson.remove(STORAGE_KEY);
      setServer(next);
    };
    return { server, connect: switchTo, disconnect: () => switchTo(null) };
  }, [server, queryClient]);

  return <ServerContext.Provider value={value}>{children}</ServerContext.Provider>;
}

export function useServer(): ServerContextValue {
  const ctx = useContext(ServerContext);
  if (!ctx) throw new Error('useServer must be used inside <ServerProvider>');
  return ctx;
}

/** Provides the repository for the connected server (or the mock backend in mock mode). */
export function ServerRepositoryProvider({ url, children }: { url: string | null; children: ReactNode }) {
  const repository = useMemo(() => (config.useMocks || !url ? createMockRepository() : createHttpRepository(url)), [url]);
  return (
    <RepositoryProvider key={url ?? 'mock'} repository={repository}>
      {children}
    </RepositoryProvider>
  );
}
