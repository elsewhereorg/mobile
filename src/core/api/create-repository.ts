import { config } from '../config';
import { MockAppRepository } from '../mocks/mock-app-repository';
import type { AppRepository } from './app-repository';
import { ApiClient } from './client';
import { filePart } from './file-part';
import { HttpAppRepository, TokenStore } from './http-app-repository';

// Kept apart from repository-context so hooks (and their tests) don't load native modules.

export function createMockRepository(): AppRepository {
  return new MockAppRepository({ latencyMs: config.mockLatencyMs });
}

/** A repository for the Elsewhere server at `baseUrl` (no trailing slash, no /api). */
export function createHttpRepository(baseUrl: string): AppRepository {
  const tokens = new TokenStore();
  // Assigned below; the client's 401 handler needs the repository's refresh().
  let repository: HttpAppRepository | null = null;
  const origin = new URL(baseUrl).origin;
  const api = new ApiClient({
    baseUrl,
    getAccessToken: tokens.get,
    onUnauthorized: () => repository?.refresh() ?? Promise.resolve(false),
    // Django's CSRF check on HTTPS requires a Referer/Origin it trusts; the API's own origin always is.
    // (Browsers ignore these and send the page's own origin; see the README on web.)
    defaultHeaders: { Referer: `${baseUrl}/`, Origin: origin },
    filePart,
  });
  repository = new HttpAppRepository(api, tokens);
  return repository;
}
