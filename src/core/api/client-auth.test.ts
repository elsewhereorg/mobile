import { describe, expect, test } from 'bun:test';

import { ApiClient, ApiError, type FetchLike } from './client';

describe('ApiClient credentials', () => {
  function client(status: number) {
    const seen: (string | undefined)[] = [];
    let refreshes = 0;
    const fetchImpl: FetchLike = async (_url, init) => {
      seen.push((init?.headers as Record<string, string>).Authorization);
      return new Response('{}', { status });
    };
    const api = new ApiClient({
      baseUrl: 'https://api.test',
      fetchImpl,
      getAccessToken: () => 'current-session',
      onUnauthorized: async () => {
        refreshes += 1;
        return true;
      },
    });
    return { api, seen, refreshes: () => refreshes };
  }

  test('an explicit Authorization header is sent instead of the current session token', async () => {
    const { api, seen } = client(200);
    await api.request('push-devices/x/', { method: 'DELETE', headers: { Authorization: 'Bearer older' } });
    await api.delete('push-devices/x/');
    expect(seen).toEqual(['Bearer older', 'Bearer current-session']);
  });

  test('skipAuthRefresh stops the refresh-and-retry on 401', async () => {
    const { api, seen, refreshes } = client(401);
    await expect(api.request('push-devices/x/', { method: 'DELETE', skipAuthRefresh: true })).rejects.toBeInstanceOf(ApiError);
    expect(refreshes()).toBe(0);
    expect(seen).toHaveLength(1);
  });
});
