import { describe, expect, test } from 'bun:test';

import { applyInteraction } from '../content/interactions';
import { MockAppRepository } from '../mocks/mock-app-repository';
import { USERS } from '../mocks/fixtures';
import { mentionParts } from '../../features/feed/mentions';
import { postToNode } from './adapters';
import { ApiClient, type FetchLike } from './client';
import { HttpAppRepository, TokenStore } from './http-app-repository';
import type { World } from '../content/social';
import type { ArticleNode } from '../content/types';
import type { PostDTO } from './dto';

const base = (over: Partial<PostDTO>): PostDTO => ({
  id: 1,
  author: USERS.tomas,
  body: 'Original',
  visibility: 'public',
  world: null,
  reply_to: null,
  like_count: 2,
  reply_count: 0,
  liked: false,
  bookmarked: false,
  created_at: '2026-12-01T00:00:00Z',
  updated_at: '2026-12-01T00:00:00Z',
  ...over,
});

describe('reposts and quotes', () => {
  test('a plain repost shows the original under the reposter, keyed apart from it', () => {
    const original = base({ id: 5, repost_count: 1 });
    const node = postToNode(base({ id: 9, author: USERS.amara, body: '', repost_of: 5, reposted_post: original }));
    expect(node.id).toBe('post:5');
    expect(node.repostedBy?.handle).toBe('amara');
    expect(node.feedKey).toBe('repost:9');
    expect(node.metrics.reposts).toBe(1);
  });

  test('a quote keeps its own id and embeds the original, or marks it unavailable', () => {
    const quote = postToNode(base({ id: 10, body: 'So true', repost_of: 5, reposted_post: base({ id: 5 }) }));
    expect(quote.id).toBe('post:10');
    expect(quote.quoted).not.toBe('unavailable');
    expect(quote.quoted && quote.quoted !== 'unavailable' ? quote.quoted.id : null).toBe('post:5');
    const gone = postToNode(base({ id: 11, body: 'Hm', repost_of: 6, reposted_post: { id: 6, unavailable: true } }));
    expect(gone.quoted).toBe('unavailable');
  });

  test('repost applies optimistically and toggles back', () => {
    const node = postToNode(base({ repost_count: 3, reposted: false }));
    const on = applyInteraction(node, { type: 'repost', value: true });
    expect(on.viewerState.reposted).toBe(true);
    expect(on.metrics.reposts).toBe(4);
    expect(applyInteraction(on, { type: 'repost', value: false }).metrics.reposts).toBe(3);
  });
});

describe('mentions', () => {
  test('finds @handles but not emails or paths', () => {
    expect(mentionParts('hi @wren and @tomas!').filter((p) => p.handle).map((p) => p.handle)).toEqual(['wren', 'tomas']);
    expect(mentionParts('mail me@example.com or /@x').some((p) => p.handle)).toBe(false);
    expect(mentionParts('plain').map((p) => p.text).join('')).toBe('plain');
  });
});

describe('MockAppRepository safety and Worlds', () => {
  test('block, mute and undo', async () => {
    const repo = new MockAppRepository({ latencyMs: 0 });
    const target = { id: String(USERS.tomas.id), handle: 'tomas' };
    await repo.setRelation(target, 'block', true);
    await repo.setRelation(target, 'mute', true);
    expect((await repo.listRelations()).map((r) => r.kind).sort()).toEqual(['block', 'mute']);
    await repo.setRelation(target, 'block', false);
    expect((await repo.listRelations()).map((r) => r.kind)).toEqual(['mute']);
  });

  test('RSVP switches between answers and withdraws', async () => {
    const repo = new MockAppRepository({ latencyMs: 0 });
    const world = (await repo.listWorlds({ cursor: null })).items[0];
    if (!world) throw new Error('no fixture World');
    const [event] = await repo.listWorldEvents(world);
    if (!event) throw new Error('no event');
    const going = await repo.respondToEvent(world, event.id, 'going');
    expect([going.viewerResponse, going.goingCount]).toEqual(['going', event.goingCount + 1]);
    const interested = await repo.respondToEvent(world, event.id, 'interested');
    expect([interested.goingCount, interested.interestedCount]).toEqual([event.goingCount, event.interestedCount + 1]);
    expect((await repo.respondToEvent(world, event.id, null)).viewerResponse).toBeNull();
  });
});

describe('HttpAppRepository social endpoints', () => {
  function fake(routes: Record<string, unknown>) {
    const calls: string[] = [];
    const fetchImpl: FetchLike = async (url, init) => {
      const method = init?.method ?? 'GET';
      const rest = url.replace('https://api.test/api/v1/', '');
      calls.push(`${method} ${rest}`);
      const key = `${method} ${rest.split('?')[0]}`;
      if (!(key in routes)) return new Response(JSON.stringify({ detail: `no route ${key}` }), { status: 404 });
      return new Response(JSON.stringify(routes[key]), { status: 200 });
    };
    const tokens = new TokenStore();
    return { calls, repo: new HttpAppRepository(new ApiClient({ baseUrl: 'https://api.test', fetchImpl, getAccessToken: tokens.get }), tokens) };
  }
  const world = { slug: 'night-walkers' } as World;
  const user = { id: 3, handle: 'amara', display_name: 'Amara', avatar: null };

  test('World management uses the slug in the path', async () => {
    const { calls, repo } = fake({
      'GET worlds/night-walkers/members/': { count: 1, next: null, previous: null, viewer_role: 'owner', results: [{ id: 1, user, role: 'moderator', joined_at: '2026-12-01T00:00:00Z' }] },
      'GET worlds/night-walkers/events/': { results: [] },
      'GET worlds/night-walkers/announcements/': { results: [] },
    });
    const members = await repo.getWorldMembers(world);
    expect(members.viewerRole).toBe('owner');
    expect(members.members[0]?.user.handle).toBe('amara');
    await repo.listWorldEvents(world);
    await repo.listAnnouncements(world);
    expect(calls).toEqual(['GET worlds/night-walkers/members/', 'GET worlds/night-walkers/events/', 'GET worlds/night-walkers/announcements/']);
  });

  test('article comments are scoped to the author with a query, not in the path', async () => {
    const comment = { id: 8, author: user, parent: null, body: 'Hi @wren', can_delete: true, created_at: '2026-12-01T00:00:00Z' };
    const { calls, repo } = fake({
      'GET blogs/field-notes/comments/': { comments_enabled: true, results: [comment] },
      'POST blogs/field-notes/comments/': comment,
    });
    const article = { article: { slug: 'field-notes' }, author: { id: '12' } } as ArticleNode;
    const listed = await repo.getArticleComments(article);
    expect([listed.enabled, listed.comments[0]?.canDelete]).toEqual([true, true]);
    await repo.addArticleComment(article, 'Hi', null);
    expect(calls).toEqual(['GET blogs/field-notes/comments/?author=12', 'POST blogs/field-notes/comments/?author=12']);
  });

  test('block looks up an existing relation before creating one', async () => {
    const { calls, repo } = fake({ 'GET relations/': { count: 0, next: null, previous: null, results: [] }, 'POST relations/': {} });
    await repo.setRelation({ id: '3', handle: 'amara' }, 'block', true);
    expect(calls).toEqual(['GET relations/?kind=block', 'POST relations/']);
  });
});
