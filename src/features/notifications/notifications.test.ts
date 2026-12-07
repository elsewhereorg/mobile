import { describe, expect, test } from 'bun:test';

import { ApiClient, type FetchLike } from '@/core/api/client';
import { HttpAppRepository, TokenStore } from '@/core/api/http-app-repository';
import { MockAppRepository } from '@/core/mocks/mock-app-repository';
import { notificationHref, parsePushData } from './notification-links';

describe('notificationHref', () => {
  test('routes each target to its screen with an encoded node id', () => {
    expect(notificationHref({ targetType: 'post', targetId: '7' })).toBe('/post/post%3A7');
    expect(notificationHref({ targetType: 'moment', targetId: '8' })).toBe('/comments/reel%3A8');
    expect(notificationHref({ targetType: 'discussion', targetId: '9' })).toBe('/discussion/discussion%3A9');
    expect(notificationHref({ targetType: 'question', targetId: '10' })).toBe('/question/question%3A10');
    expect(notificationHref({ targetType: 'conversation', targetId: '11' })).toBe('/chat/11');
  });

  test('profiles use the actor handle, since the target id is a user number', () => {
    expect(notificationHref({ targetType: 'profile', targetId: '5', actorHandle: 'wren' })).toBe('/profile/wren');
    expect(notificationHref({ targetType: 'profile', targetId: '5' })).toBeNull();
  });

  test('Worlds open the tab the notification is about', () => {
    expect(notificationHref({ targetType: 'world', targetId: 'night-walkers' })).toBe('/world/night-walkers');
    expect(notificationHref({ targetType: 'world', targetId: 'night-walkers', kind: 'announcement' })).toBe('/world/night-walkers?tab=announcements');
    expect(notificationHref({ targetType: 'world', targetId: 'night-walkers', kind: 'world_role' })).toBe('/world/night-walkers?tab=members');
    expect(notificationHref({ targetType: 'world', targetId: '../admin' })).toBeNull();
  });

  test('articles carry their author, since slugs are unique per author', () => {
    expect(notificationHref({ targetType: 'article', targetId: '12/field-notes' })).toBe('/article/field-notes?author=12');
    expect(notificationHref({ targetType: 'article', targetId: 'field-notes' })).toBeNull();
    expect(notificationHref({ targetType: 'article', targetId: '12/../x' })).toBeNull();
  });

  test('targets without a screen, and non-numeric ids, go nowhere', () => {
    expect(notificationHref({ targetType: 'report', targetId: '3' })).toBeNull();
    expect(notificationHref({ targetType: 'password_reset', targetId: '3' })).toBeNull();
    expect(notificationHref({ targetType: 'post', targetId: '../settings' })).toBeNull();
  });
});

describe('parsePushData', () => {
  test('reads the server push payload', () => {
    expect(parsePushData({ id: 4, kind: 'like', target_type: 'post', target_id: '7' })).toEqual({ id: '4', kind: 'like', targetType: 'post', targetId: '7' });
  });
  test('rejects anything else', () => {
    expect(parsePushData(null)).toBeNull();
    expect(parsePushData({ id: 4, target_type: 'post' })).toBeNull();
    expect(parsePushData('post:7')).toBeNull();
  });
});

describe('HttpAppRepository notifications and push', () => {
  function fake(routes: Record<string, unknown>) {
    const calls: { method: string; path: string; body: unknown; auth: string | undefined }[] = [];
    const fetchImpl: FetchLike = async (url, init) => {
      const method = init?.method ?? 'GET';
      const path = url.replace('https://api.test/api/v1/', '').split('?')[0] ?? '';
      calls.push({ method, path, body: typeof init?.body === 'string' ? JSON.parse(init.body) : init?.body, auth: (init?.headers as Record<string, string> | undefined)?.Authorization });
      const key = `${method} ${path}`;
      if (!(key in routes)) return new Response(JSON.stringify({ detail: `no route ${key}` }), { status: 404 });
      return new Response(JSON.stringify(routes[key]), { status: 200 });
    };
    const tokens = new TokenStore();
    const repo = new HttpAppRepository(new ApiClient({ baseUrl: 'https://api.test', fetchImpl, getAccessToken: tokens.get }), tokens);
    return { calls, repo, tokens };
  }

  const device = { token: 'ExpoPushToken[abc]', platform: 'ios', created_at: '2026-01-01T00:00:00Z', last_seen_at: '2026-01-01T00:00:00Z' };

  test('lists notifications with the actor and resolved avatar', async () => {
    const { repo } = fake({
      'GET notifications/': {
        count: 1,
        next: 'https://api.test/api/v1/notifications/?page=2',
        previous: null,
        results: [{ id: 3, kind: 'like', message: '@amara liked your post', actor: { id: 2, handle: 'amara', display_name: '', avatar: '/media/a.jpg' }, target_type: 'post', target_id: '7', read_at: null, created_at: '2026-01-02T00:00:00Z' }],
      },
    });
    const page = await repo.listNotifications(null);
    expect(page.nextCursor).toContain('page=2');
    expect(page.items[0]).toMatchObject({ id: '3', targetType: 'post', targetId: '7', readAt: null });
    expect(page.items[0]?.actor).toEqual({ id: '2', handle: 'amara', displayName: 'amara', avatarUrl: 'https://api.test/media/a.jpg' });
  });

  test('the first registration returns the minted install secret; later ones send it', async () => {
    const first = fake({ 'POST push-devices/': { ...device, install_id: 'secret-from-server' } });
    expect(await first.repo.registerPushDevice({ token: device.token, platform: 'ios', installId: null })).toEqual({ installId: 'secret-from-server' });
    expect(first.calls[0]?.body).toEqual({ token: device.token, platform: 'ios' });

    const again = fake({ 'POST push-devices/': device });
    expect(await again.repo.registerPushDevice({ token: device.token, platform: 'ios', installId: 'secret-from-server' })).toEqual({ installId: null });
    expect(again.calls[0]?.body).toEqual({ token: device.token, platform: 'ios', install_id: 'secret-from-server' });
  });

  test('sign-out stops pushes to this device before logging out', async () => {
    const { calls, repo } = fake({
      'POST push-devices/': device,
      [`DELETE push-devices/${encodeURIComponent(device.token)}/`]: {},
      'GET auth/csrf/': { csrfToken: 'c' },
      'POST auth/logout/': {},
    });
    await repo.registerPushDevice({ token: device.token, platform: 'ios', installId: 'x'.repeat(40) });
    await repo.signOut();
    const order = calls.map((c) => `${c.method} ${c.path}`);
    expect(order.indexOf(`DELETE push-devices/${encodeURIComponent(device.token)}/`)).toBeGreaterThan(-1);
    expect(order.indexOf(`DELETE push-devices/${encodeURIComponent(device.token)}/`)).toBeLessThan(order.indexOf('POST auth/logout/'));
  });

  test('a registration that lands after sign-out switches its device off with the access token it started with', async () => {
    const calls: { key: string; auth: string | undefined }[] = [];
    let answerRegistration: () => void = () => {};
    const registrationAnswered = new Promise<void>((resolve) => {
      answerRegistration = resolve;
    });
    const fetchImpl: FetchLike = async (url, init) => {
      const key = `${init?.method ?? 'GET'} ${url.replace('https://api.test/api/v1/', '')}`;
      calls.push({ key, auth: (init?.headers as Record<string, string> | undefined)?.Authorization });
      if (key === 'POST push-devices/') {
        await registrationAnswered;
        return new Response(JSON.stringify(device), { status: 201 });
      }
      return new Response(JSON.stringify(key === 'GET auth/csrf/' ? { csrfToken: 'c' } : {}), { status: 200 });
    };
    const tokens = new TokenStore();
    tokens.set('jwt-1');
    const repo = new HttpAppRepository(new ApiClient({ baseUrl: 'https://api.test', fetchImpl, getAccessToken: tokens.get }), tokens);

    repo.pushSignOutWaitMs = 10;
    const registering = repo.registerPushDevice({ token: device.token, platform: 'ios', installId: null });
    await repo.signOut();
    expect(tokens.get()).toBeNull();
    expect(calls.some((c) => c.key.startsWith('DELETE'))).toBe(false);

    answerRegistration();
    await registering;
    const disable = calls.find((c) => c.key.startsWith('DELETE'));
    expect(disable).toEqual({ key: `DELETE push-devices/${encodeURIComponent(device.token)}/`, auth: 'Bearer jwt-1' });
  });

  function gated() {
    const calls: { key: string; auth: string | undefined }[] = [];
    let answer: () => void = () => {};
    const answered = new Promise<void>((resolve) => {
      answer = resolve;
    });
    const fetchImpl: FetchLike = async (url, init) => {
      const key = `${init?.method ?? 'GET'} ${url.replace('https://api.test/api/v1/', '')}`;
      calls.push({ key, auth: (init?.headers as Record<string, string> | undefined)?.Authorization });
      if (key === 'POST push-devices/') {
        await answered;
        return new Response(JSON.stringify(device), { status: 201 });
      }
      return new Response(JSON.stringify(key === 'GET auth/csrf/' ? { csrfToken: 'c' } : {}), { status: 200 });
    };
    const tokens = new TokenStore();
    tokens.set('jwt-a');
    const repo = new HttpAppRepository(new ApiClient({ baseUrl: 'https://api.test', fetchImpl, getAccessToken: tokens.get }), tokens);
    return { calls, repo, tokens, answer };
  }

  test('a registration that lands during the sign-out wait is disabled before logout', async () => {
    const { calls, repo, answer } = gated();
    const registering = repo.registerPushDevice({ token: device.token, platform: 'ios', installId: null });
    setTimeout(answer, 5);
    await repo.signOut();
    await registering;
    const keys = calls.map((c) => c.key);
    const disable = keys.indexOf(`DELETE push-devices/${encodeURIComponent(device.token)}/`);
    expect(disable).toBeGreaterThan(-1);
    expect(disable).toBeLessThan(keys.indexOf('POST auth/logout/'));
  });

  test('a late registration leaves the token alone once someone else has signed in', async () => {
    const { calls, repo, tokens, answer } = gated();
    repo.pushSignOutWaitMs = 10;
    const registering = repo.registerPushDevice({ token: device.token, platform: 'ios', installId: null });
    await repo.signOut();
    tokens.set('jwt-b');
    answer();
    await registering;
    expect(calls.some((c) => c.key.startsWith('DELETE'))).toBe(false);
  });

  test('a registration that never answers does not block sign-out', async () => {
    const calls: string[] = [];
    const fetchImpl: FetchLike = async (url, init) => {
      const key = `${init?.method ?? 'GET'} ${url.replace('https://api.test/api/v1/', '')}`;
      calls.push(key);
      if (key === 'POST push-devices/') return new Promise<Response>(() => {});
      return new Response(JSON.stringify(key === 'GET auth/csrf/' ? { csrfToken: 'c' } : {}), { status: 200 });
    };
    const tokens = new TokenStore();
    tokens.set('jwt');
    const repo = new HttpAppRepository(new ApiClient({ baseUrl: 'https://api.test', fetchImpl, getAccessToken: tokens.get }), tokens);
    repo.pushSignOutWaitMs = 10;
    void repo.registerPushDevice({ token: device.token, platform: 'ios', installId: null });
    await repo.signOut();
    expect(tokens.get()).toBeNull();
    expect(calls).toContain('POST auth/logout/');
  });

  test('read and read-all hit the server actions', async () => {
    const { calls, repo } = fake({ 'POST notifications/3/read/': {}, 'POST notifications/read_all/': {}, 'GET notifications/unread-count/': { count: 4 } });
    await repo.markNotificationRead('3');
    await repo.markAllNotificationsRead();
    expect(await repo.unreadNotificationCount()).toBe(4);
    expect(calls.map((c) => `${c.method} ${c.path}`)).toEqual(['POST notifications/3/read/', 'POST notifications/read_all/', 'GET notifications/unread-count/']);
  });
});

describe('MockAppRepository notifications', () => {
  test('read-all clears the unread count', async () => {
    const repo = new MockAppRepository({ latencyMs: 0 });
    expect(await repo.unreadNotificationCount()).toBeGreaterThan(0);
    await repo.markAllNotificationsRead();
    expect(await repo.unreadNotificationCount()).toBe(0);
    expect((await repo.listNotifications(null)).items.every((n) => n.readAt)).toBe(true);
  });
});
