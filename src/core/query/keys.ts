import type { NodeId } from '../content/types';

/**
 * Every query holding ContentNodes lives under the `content` root so the
 * optimistic pipeline can find and patch a node wherever it is cached.
 * Data shapes per key:
 *   node   → ContentNode
 *   thread → NodeThread
 *   feed   → InfiniteData<NodePage>
 */
export const contentKeys = {
  all: ['content'] as const,
  node: (id: NodeId) => ['content', 'node', id] as const,
  thread: (rootId: NodeId) => ['content', 'thread', rootId] as const,
  feeds: () => ['content', 'feed'] as const,
  feed: (name: string, params?: Record<string, string>) =>
    params ? (['content', 'feed', name, params] as const) : (['content', 'feed', name] as const),
};
