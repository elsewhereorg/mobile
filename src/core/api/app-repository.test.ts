import { describe, expect, test } from 'bun:test';

import type { NodeId } from '../content/types';
import { MockAppRepository } from '../mocks/mock-app-repository';
import { ApiClient, type FetchLike } from './client';
import { HttpAppRepository, TokenStore } from './http-app-repository';
import { conversationTitle } from './social-adapters';

const mock = () => new MockAppRepository({ latencyMs: 0 });

describe('MockAppRepository', () => {
  test('a new post leads the home feed and replies thread under it', async () => {
    const repo = mock();
    const post = await repo.createPost({ body: 'Hello from the app', visibility: 'public' });
    const feed = await repo.getHomeFeed({ timeline: 'for-you', cursor: null });
    expect(feed.nodes[0]?.id).toBe(post.id);

    await repo.createPost({ body: 'A reply', visibility: 'public', replyTo: post.id });
    const replies = await repo.getPostReplies(post.id);
    expect(replies.map((r) => r.bodyText)).toEqual(['A reply']);
    expect((await repo.getNode(post.id)).metrics.replies).toBe(1);
  });

  test('drafts stay in Studio until published', async () => {
    const repo = mock();
    const draft = await repo.saveArticle({ slug: null, title: 'Field notes', body: '# Hi', excerpt: '', tags: ['sound'], status: 'draft' });
    expect((await repo.listMyArticles()).some((a) => a.id === draft.id)).toBe(true);
    expect((await repo.listArticles({ cursor: null })).nodes.some((a) => a.id === draft.id)).toBe(false);

    const published = await repo.saveArticle({ slug: draft.article.slug, title: 'Field notes', body: '# Hi', excerpt: '', tags: [], status: 'published' });
    expect(published.id).toBe(draft.id);
    expect((await repo.listArticles({ cursor: null })).nodes.some((a) => a.id === draft.id)).toBe(true);
    expect((await repo.getArticle(draft.article.slug)).article.status).toBe('published');
  });

  test('nested discussion replies come back depth-first', async () => {
    const repo = mock();
    const d = await repo.createDiscussion({ worldId: '1', title: 'Lights?', body: 'Which ones?' });
    const a = await repo.replyToDiscussion(d.id, 'first', null);
    await repo.replyToDiscussion(d.id, 'second', null);
    await repo.replyToDiscussion(d.id, 'under first', a.id);
    const thread = await repo.getThread(d.id);
    expect(thread.children.map((c) => [c.bodyText, c.depth])).toEqual([
      ['first', 1],
      ['under first', 2],
      ['second', 1],
    ]);
  });

  test('answering and accepting updates the question', async () => {
    const repo = mock();
    const q = await repo.createQuestion({ title: 'Why is the sky blue?', body: '', topics: ['physics'] });
    const answer = await repo.answerQuestion(q.id, 'Rayleigh scattering.');
    await repo.acceptAnswer(answer);
    const thread = await repo.getThread(q.id);
    expect(thread.root.kind === 'question' && thread.root.question.acceptedAnswerId).toBe(answer.id);
    expect(thread.children[0]?.kind === 'answer' && thread.children[0].answer.isAccepted).toBe(true);
  });

  test('messages: send, page, and reuse an existing conversation', async () => {
    const repo = mock();
    const sent = await repo.sendMessage('1', 'See you Saturday', null);
    const page = await repo.getMessages('1', null);
    expect(page.items.at(-1)?.id).toBe(sent.id);
    const tomas = (await repo.listConversations()).find((c) => c.id === '1');
    const again = await repo.startConversation([tomas?.participants.find((p) => p.handle === 'tomas')?.id ?? '']);
    expect(again.id).toBe('1');
  });

  test('joining a World updates membership and count', async () => {
    const repo = mock();
    const w = await repo.getWorld('physics-slowly');
    const joined = await repo.setMembership(w, true);
    expect(joined.isMember).toBe(true);
    expect(joined.memberCount).toBe(w.memberCount + 1);
  });
});

describe('HttpAppRepository', () => {
  function fake(routes: Record<string, unknown>) {
    const calls: { method: string; url: string; headers: Record<string, string>; body: unknown }[] = [];
    const fetchImpl: FetchLike = async (url, init) => {
      const method = init?.method ?? 'GET';
      calls.push({ method, url, headers: (init?.headers ?? {}) as Record<string, string>, body: init?.body });
      const key = `${method} ${url.replace('https://api.test/api/v1/', '').split('?')[0]}`;
      if (!(key in routes)) return new Response(JSON.stringify({ detail: `no route ${key}` }), { status: 404 });
      return new Response(JSON.stringify(routes[key]), { status: 200 });
    };
    const tokens = new TokenStore();
    const repo = new HttpAppRepository(new ApiClient({ baseUrl: 'https://api.test', fetchImpl, getAccessToken: tokens.get }), tokens);
    return { calls, repo, tokens };
  }

  const user = { id: 7, handle: 'wren', display_name: 'Wren', avatar: '/media/a.jpg', bio: '', cover: null, website: '', created_at: '2026-01-01T00:00:00Z' };

  test('sign-in sends the CSRF token, stores the access token and loads the profile', async () => {
    const { calls, repo, tokens } = fake({
      'GET auth/csrf/': { csrfToken: 'csrf-1' },
      'POST auth/token/': { access: 'jwt-1' },
      'GET auth/me/': user,
      'GET profiles/wren/': { ...user, follower_count: 3, following_count: 4, is_following: false },
    });
    const viewer = await repo.signIn('w@example.test', 'pw');
    expect(tokens.get()).toBe('jwt-1');
    expect(viewer.followerCount).toBe(3);
    expect(viewer.avatarUrl).toBe('https://api.test/media/a.jpg');
    const login = calls.find((c) => c.url.endsWith('auth/token/'));
    expect(login?.headers['X-CSRFToken']).toBe('csrf-1');
    expect(calls.find((c) => c.url.endsWith('auth/me/'))?.headers.Authorization).toBe('Bearer jwt-1');
  });

  test('messages are requested newest first and returned oldest first', async () => {
    const msg = (id: number) => ({ id, conversation: 3, sender: user, body: `m${id}`, attachment: null, reply_to: null, created_at: `2026-01-0${id}T00:00:00Z`, edited_at: null });
    const { calls, repo } = fake({ 'GET messages/': { count: 2, next: null, previous: null, results: [msg(2), msg(1)] } });
    const page = await repo.getMessages('3', null);
    expect(page.items.map((m) => m.body)).toEqual(['m1', 'm2']);
    expect(calls[0]?.url).toContain('ordering=-created_at');
  });

  test('moment uploads are multipart with the file field', async () => {
    const moment = { id: 9, author: user, kind: 'post', story: {}, caption: 'hi', media: '/m.jpg', media_type: 'image', alt_text: '', visibility: 'public', like_count: 0, comment_count: 0, view_count: 0, liked: false, viewed: false, created_at: '2026-01-01T00:00:00Z', expires_at: null };
    const { calls, repo } = fake({ 'POST moments/': moment });
    const node = await repo.createMoment({
      caption: 'hi',
      altText: '',
      kind: 'post',
      media: { uri: 'file:///a.jpg', fileName: 'a.jpg', mimeType: 'image/jpeg', type: 'image', width: 10, height: 10, durationMs: null },
    });
    expect(node.id).toBe('reel:9' as NodeId);
    expect(calls[0]?.body).toBeInstanceOf(FormData);
    expect(calls[0]?.headers['Content-Type']).toBeUndefined();
  });
});

test('uploads encode files with the platform file encoder', async () => {
  // expo/fetch (the global fetch on native since SDK 52+) rejects RN-style { uri } parts.
  let body: unknown;
  const api = new ApiClient({
    baseUrl: 'https://api.test',
    fetchImpl: async (_url, init) => {
      body = init?.body;
      return new Response('{}', { status: 201 });
    },
    filePart: (file) => new Blob([`bytes of ${file.uri}`], { type: file.type }),
  });
  await api.upload('moments/', { caption: 'hi' }, { media: { uri: 'file:///a.jpg', name: 'a.jpg', type: 'image/jpeg' } });
  const part = (body as FormData).get('media');
  expect(part).toBeInstanceOf(Blob);
  expect((part as File).name).toBe('a.jpg');
  expect((part as File).type).toBe('image/jpeg');
  expect(await (part as File).text()).toBe('bytes of file:///a.jpg');
});

test('conversation titles fall back to the other participants', () => {
  const a = { id: '1', handle: 'a', displayName: 'Ann', avatarUrl: null };
  const b = { id: '2', handle: 'b', displayName: 'Bo', avatarUrl: null };
  const c = { id: 'c', title: '', isGroup: false, participants: [a, b], lastMessage: null, unreadCount: 0, updatedAt: '' };
  expect(conversationTitle(c, '1')).toBe('Bo');
  expect(conversationTitle({ ...c, title: 'Crew' }, '1')).toBe('Crew');
});

describe('deep-link path safety', () => {
  const routes = { 'POST auth/logout/': {} };
  const calls: string[] = [];
  const repo = new HttpAppRepository(
    new ApiClient({
      baseUrl: 'https://api.test',
      fetchImpl: async (url, init) => {
        calls.push(`${init?.method ?? 'GET'} ${url}`);
        return new Response(JSON.stringify(routes), { status: 200 });
      },
    }),
    new TokenStore(),
  );

  test.each(['../../auth/logout', '1/../../auth/logout', '1?x=1', '%2e%2e', 'abc'])('rejects conversation id %p', async (bad) => {
    await expect(repo.markRead(bad)).rejects.toThrow('That link is not valid.');
    await expect(repo.getNode(`post:${bad}` as NodeId)).rejects.toThrow('That link is not valid.');
    expect(calls).toEqual([]);
  });

  test('rejects dot-segment slugs and foreign absolute URLs', async () => {
    await expect(repo.getArticle('..')).rejects.toThrow('That link is not valid.');
    await expect(repo.listArticles({ cursor: 'https://evil.test/api/v1/blogs/' })).rejects.toThrow('Unexpected link.');
    expect(calls).toEqual([]);
  });

  test('numeric ids still work', async () => {
    await repo.markRead('42');
    expect(calls).toEqual(['POST https://api.test/api/v1/conversations/42/mark-read/']);
  });
});
