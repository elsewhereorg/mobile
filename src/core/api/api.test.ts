import { describe, expect, test } from 'bun:test';

import type { ContentNode } from '../content/types';
import { buildMockNodes } from '../mocks/mock-repository';
import { DISCUSSIONS, MOMENTS, POSTS, QUESTIONS } from '../mocks/fixtures';
import { discussionToNodes, makeUrlResolver, momentToNode, postToNode, questionToNodes } from './adapters';
import { ApiClient, ApiError } from './client';
import { HttpContentRepository } from './http-repository';

describe('adapters', () => {
  test('mock data covers every content kind with unique namespaced ids', () => {
    const nodes = buildMockNodes();
    const kinds = new Set(nodes.map((n) => n.kind));
    expect([...kinds].sort()).toEqual(['answer', 'article', 'discussion', 'post', 'question', 'reel', 'reply']);
    expect(new Set(nodes.map((n) => n.id)).size).toBe(nodes.length);
  });

  test('post carousel and video media map to MediaAssets', () => {
    const carousel = postToNode(POSTS.find((p) => p.id === 102)!);
    expect(carousel.media).toHaveLength(3);
    expect(carousel.media.every((m) => m.type === 'image')).toBe(true);
    const video = postToNode(POSTS.find((p) => p.id === 103)!);
    expect(video.media[0]?.type).toBe('video');
  });

  test('relative media paths resolve against the API base', () => {
    const resolve = makeUrlResolver('https://elsewhere.test/');
    const node = momentToNode({ ...MOMENTS[0]!, media: '/media/moments/a.mp4' }, resolve);
    expect(node.media[0]?.url).toBe('https://elsewhere.test/media/moments/a.mp4');
    expect(resolve('https://cdn.test/x.png')).toBe('https://cdn.test/x.png');
  });

  test('discussion tree flattens depth-first with parent links and depth', () => {
    const { discussion, replies } = discussionToNodes(DISCUSSIONS[0]!);
    expect(replies.map((r) => [r.id, r.parentId, r.depth])).toEqual([
      ['reply:551', 'discussion:501', 1],
      ['reply:552', 'reply:551', 2],
      ['reply:553', 'reply:552', 3],
      ['reply:554', 'reply:553', 4],
      ['reply:555', 'discussion:501', 1],
      ['reply:556', 'reply:555', 2],
      ['reply:557', 'discussion:501', 1],
    ]);
    expect(replies.every((r) => r.rootId === discussion.id)).toBe(true);
  });

  test('question records its accepted answer', () => {
    const { question, answers } = questionToNodes(QUESTIONS[0]!);
    expect(question.question.acceptedAnswerId).toBe('answer:451');
    expect(answers.every((a) => a.parentId === question.id && a.depth === 1)).toBe(true);
  });
});

/** Tiny fake Django server for the toggle/vote endpoints. */
function fakeServer(state: { liked: boolean; likes: number; vote: -1 | 0 | 1; score: number }) {
  const calls: string[] = [];
  const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    const method = init?.method ?? 'GET';
    calls.push(`${method} ${url.replace('https://api.test/api/v1/', '')}`);
    const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
    if (url.endsWith('/like/') && method === 'POST') {
      state.liked = !state.liked;
      state.likes += state.liked ? 1 : -1;
      return json({ liked: state.liked, like_count: state.likes });
    }
    if (url.includes('/vote')) {
      const value = (JSON.parse(String(init?.body)) as { value: -1 | 1 }).value;
      const next = state.vote === value ? 0 : value;
      state.score += next - state.vote;
      state.vote = next;
      return json({ viewer_vote: state.vote, vote_score: state.score });
    }
    return json({ detail: 'Not found.' }, 404);
  }) as typeof fetch;
  return { calls, repo: new HttpContentRepository(new ApiClient({ baseUrl: 'https://api.test', fetchImpl })) };
}

const nodeById = (id: string): ContentNode => buildMockNodes().find((n) => n.id === id)!;

describe('HttpContentRepository', () => {
  test('post like toggles once when the client view is accurate', async () => {
    const { calls, repo } = fakeServer({ liked: false, likes: 10, vote: 0, score: 0 });
    const before = { ...nodeById('post:106'), viewerState: { ...nodeById('post:106').viewerState, liked: false } };
    const patch = await repo.interact(before, { type: 'like', value: true });
    expect(patch).toEqual({ viewerState: { liked: true }, metrics: { likes: 11 } });
    expect(calls).toEqual(['POST posts/106/like/']);
  });

  test('post like converges when the client view was stale', async () => {
    // Server already liked, but client thinks it is not.
    const { calls, repo } = fakeServer({ liked: true, likes: 10, vote: 0, score: 0 });
    const before = nodeById('post:106'); // liked: false
    const patch = await repo.interact(before, { type: 'like', value: true });
    expect(patch.viewerState?.liked).toBe(true);
    expect(calls).toHaveLength(2);
  });

  test('clearing a discussion vote resends the current value', async () => {
    const { calls, repo } = fakeServer({ liked: false, likes: 0, vote: 1, score: 65 });
    const disc = nodeById('discussion:501');
    const before = { ...disc, viewerState: { ...disc.viewerState, vote: 1 as const } };
    const patch = await repo.interact(before, { type: 'vote', value: 0 });
    expect(patch).toEqual({ viewerState: { vote: 0 }, metrics: { score: 64 } });
    expect(calls).toEqual(['POST discussions/501/vote/']);
  });

  test('stale vote state converges for both set and clear', async () => {
    // Client thinks no vote, server already has +1; user upvotes.
    const a = fakeServer({ liked: false, likes: 0, vote: 1, score: 5 });
    const up = await a.repo.interact(nodeById('discussion:501'), { type: 'vote', value: 1 });
    expect(up.viewerState?.vote).toBe(1);
    // Client thinks +1, server has none; user clears.
    const b = fakeServer({ liked: false, likes: 0, vote: 0, score: 5 });
    const disc = nodeById('discussion:501');
    const cleared = await b.repo.interact({ ...disc, viewerState: { ...disc.viewerState, vote: 1 } }, {
      type: 'vote',
      value: 0,
    });
    expect(cleared.viewerState?.vote).toBe(0);
  });

  test('answer votes go through the parent question', async () => {
    const { calls, repo } = fakeServer({ liked: false, likes: 0, vote: 0, score: 12 });
    await repo.interact(nodeById('answer:452'), { type: 'vote', value: 1 });
    expect(calls).toEqual(['POST questions/401/vote-answer/']);
  });

  test('unsupported interactions are rejected before any request', async () => {
    const { calls, repo } = fakeServer({ liked: false, likes: 0, vote: 0, score: 0 });
    await expect(repo.interact(nodeById('article:301'), { type: 'like', value: true })).rejects.toThrow(
      'not supported',
    );
    expect(calls).toEqual([]);
  });

  test('DRF error bodies surface as ApiError', async () => {
    const api = new ApiClient({
      baseUrl: 'https://api.test',
      fetchImpl: (async () => new Response(JSON.stringify({ detail: 'Nope.' }), { status: 403 })) as unknown as typeof fetch,
    });
    const err = await api.get('posts/1/').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect((err as ApiError).message).toBe('Nope.');
    expect((err as ApiError).isRetryable).toBe(false);
  });
});
