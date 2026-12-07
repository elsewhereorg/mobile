import { describe, expect, test } from 'bun:test';

import type { ContentNode, NodePage } from '../content/types';
import { MockContentRepository } from '../mocks/mock-repository';
import { byNewest } from './adapters';
import { arraySource, mergeFeedPage, type FeedSource } from './feed-merge';

const repo = new MockContentRepository({ latencyMs: 0 });
const roots = repo.allRootNodes();
const byKind = (kind: ContentNode['kind']) => roots.filter((n) => n.kind === kind);

async function drain(sources: Record<string, FeedSource>, pageSize: number) {
  const pages: NodePage[] = [];
  let cursor: string | null = null;
  do {
    const page = await mergeFeedPage(sources, cursor, pageSize);
    pages.push(page);
    cursor = page.nextCursor;
  } while (cursor && pages.length < 50);
  return pages;
}

describe('mergeFeedPage', () => {
  test('interleaves every source newest-first across page boundaries, without loss or duplicates', async () => {
    const sources = {
      posts: arraySource(byKind('post'), 2),
      reels: arraySource(byKind('reel'), 3),
      articles: arraySource(byKind('article'), 1),
      questions: arraySource(byKind('question'), 2),
    };
    const pages = await drain(sources, 4);
    const all = pages.flatMap((p) => p.nodes);
    const feedKinds = new Set(['post', 'reel', 'article', 'question']);
    const expected = roots.filter((n) => feedKinds.has(n.kind)).sort(byNewest);
    expect(all.map((n) => n.id)).toEqual(expected.map((n) => n.id));
    expect(pages.slice(0, -1).every((p) => p.nodes.length === 4)).toBe(true);
    expect(pages.at(-1)!.nextCursor).toBeNull();
  });

  test('the cursor survives a JSON round trip (persisted pageParams)', async () => {
    const sources = { posts: arraySource(byKind('post'), 2), reels: arraySource(byKind('reel'), 2) };
    const first = await mergeFeedPage(sources, null, 3);
    const revived = JSON.parse(JSON.stringify(first.nextCursor)) as string;
    const second = await mergeFeedPage(sources, revived, 3);
    const ids = [...first.nodes, ...second.nodes].map((n) => n.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  test('a failing source is dropped; the rest still load', async () => {
    const failing: FeedSource = async () => {
      throw new Error('401');
    };
    const page = await mergeFeedPage({ posts: arraySource(byKind('post'), 10), questions: failing }, null, 50);
    expect(page.nodes.length).toBe(byKind('post').length);
    expect(page.nodes.every((n) => n.kind === 'post')).toBe(true);
  });

  test('all sources failing surfaces the error', async () => {
    const failing: FeedSource = async () => {
      throw new Error('offline');
    };
    await expect(mergeFeedPage({ a: failing, b: failing }, null, 5)).rejects.toThrow('offline');
  });

  test('a source returning endless empty pages cannot hang the merge', async () => {
    const empty: FeedSource = async (cursor) => ({ nodes: [], next: String(Number(cursor ?? 0) + 1) });
    const page = await mergeFeedPage({ empty }, null, 5);
    expect(page.nodes).toEqual([]);
  });
});

describe('MockContentRepository.getHomeFeed', () => {
  test('for-you covers posts, moments, articles and questions', async () => {
    let cursor: string | null = null;
    const kinds = new Set<string>();
    do {
      const page = await repo.getHomeFeed({ timeline: 'for-you', cursor });
      page.nodes.forEach((n) => kinds.add(n.kind));
      cursor = page.nextCursor;
    } while (cursor);
    expect([...kinds].sort()).toEqual(['article', 'post', 'question', 'reel']);
  });

  test('following contains only posts by followed accounts', async () => {
    const page = await repo.getHomeFeed({ timeline: 'following', cursor: null });
    expect(page.nodes.length).toBeGreaterThan(0);
    expect(page.nodes.every((n) => n.kind === 'post' && ['tomas', 'amara', 'jun'].includes(n.author.handle))).toBe(
      true,
    );
  });
});
