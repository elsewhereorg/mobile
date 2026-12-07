import { describe, expect, test } from 'bun:test';
import { MutationObserver, QueryClient, type InfiniteData } from '@tanstack/react-query';

import type { ContentNode, NodeId, NodePage } from '../content/types';
import type { ContentRepository } from '../api/repository';
import { MockContentRepository } from '../mocks/mock-repository';
import { interactionMutationOptions, type InteractVariables } from './interactions';
import { contentKeys } from './keys';
import { findCachedNode, updateNodeInData } from './node-cache';

const repo = new MockContentRepository({ latencyMs: 0 });
const node = (id: NodeId) => repo.allRootNodes().find((n) => n.id === id)!;

function seededClient() {
  const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
  const post = node('post:106');
  const feed: InfiniteData<NodePage> = { pages: [{ nodes: [post], nextCursor: null }], pageParams: [null] };
  client.setQueryData(contentKeys.feed('home'), feed);
  client.setQueryData(contentKeys.node(post.id), post);
  return { client, post };
}

async function waitFor(predicate: () => boolean, tries = 50) {
  for (let i = 0; i < tries && !predicate(); i++) await new Promise((r) => setTimeout(r, 0));
  if (!predicate()) throw new Error('waitFor timed out');
}

const likesEverywhere = (client: QueryClient, id: NodeId) => {
  const feed = client.getQueryData<InfiniteData<NodePage>>(contentKeys.feed('home'))!;
  const detail = client.getQueryData<ContentNode>(contentKeys.node(id))!;
  return [feed.pages[0]!.nodes[0]!.metrics.likes, detail.metrics.likes];
};

describe('node cache', () => {
  test('keeps references for untouched data', () => {
    const { client } = seededClient();
    const feed = client.getQueryData(contentKeys.feed('home'));
    expect(updateNodeInData(feed, 'post:999', (n) => ({ ...n }))).toBe(feed);
  });

  test('finds nodes inside feeds', () => {
    const { client, post } = seededClient();
    client.removeQueries({ queryKey: contentKeys.node(post.id) });
    expect(findCachedNode(client, post.id)?.id).toBe(post.id);
  });
});

describe('optimistic interaction pipeline', () => {
  test('applies optimistically everywhere, then reconciles with the server', async () => {
    const { client, post } = seededClient();
    let resolve!: () => void;
    const gate = new Promise<void>((r) => (resolve = r));
    const slowRepo: ContentRepository = {
      ...repo,
      getHomeFeed: repo.getHomeFeed.bind(repo),
      getNode: repo.getNode.bind(repo),
      getThread: repo.getThread.bind(repo),
      interact: async () => {
        await gate;
        return { metrics: { likes: 99 }, viewerState: { liked: true } };
      },
    };
    const observer = new MutationObserver(client, interactionMutationOptions(client, slowRepo, post.id));
    const done = observer.mutate({ before: post, action: { type: 'like', value: true } });
    await waitFor(() => findCachedNode(client, post.id)?.viewerState.liked === true);
    expect(likesEverywhere(client, post.id)).toEqual([post.metrics.likes + 1, post.metrics.likes + 1]);
    resolve();
    await done;
    expect(likesEverywhere(client, post.id)).toEqual([99, 99]);
  });

  test('rolls back on failure', async () => {
    const { client, post } = seededClient();
    const failing: ContentRepository = {
      getHomeFeed: repo.getHomeFeed.bind(repo),
      getNode: repo.getNode.bind(repo),
      getThread: repo.getThread.bind(repo),
      interact: async () => {
        throw new Error('offline');
      },
    };
    const observer = new MutationObserver<unknown, Error, InteractVariables, unknown>(
      client,
      interactionMutationOptions(client, failing, post.id) as never,
    );
    await observer.mutate({ before: post, action: { type: 'like', value: true } }).catch(() => {});
    expect(likesEverywhere(client, post.id)).toEqual([post.metrics.likes, post.metrics.likes]);
    expect(findCachedNode(client, post.id)?.viewerState.liked).toBe(false);
  });

  test('rapid double toggle ends in the last requested state', async () => {
    const { client, post } = seededClient();
    const local = new MockContentRepository({ latencyMs: 5 });
    const options = interactionMutationOptions(client, local, post.id);
    const first = new MutationObserver(client, options).mutate({ before: post, action: { type: 'like', value: true } });
    await waitFor(() => findCachedNode(client, post.id)?.viewerState.liked === true);
    const afterFirst = findCachedNode(client, post.id)!;
    const second = new MutationObserver(client, options).mutate({
      before: afterFirst,
      action: { type: 'like', value: false },
    });
    await Promise.all([first, second]);
    const final = findCachedNode(client, post.id)!;
    expect(final.viewerState.liked).toBe(false);
    expect(final.metrics.likes).toBe(post.metrics.likes);
  });
});
