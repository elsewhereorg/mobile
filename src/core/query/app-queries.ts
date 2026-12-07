import { useInfiniteQuery, useQuery, type QueryClient } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';

import { useRepository } from '../api/repository-context';
import type { AppRepository } from '../api/app-repository';
import type { ContentNode, NodeId, NodePage } from '../content/types';
import { flattenUnique } from './flatten';
import { contentKeys } from './keys';

/** Non-content queries (people, Worlds, messaging). Not persisted to disk. */
export const appKeys = {
  viewer: ['app', 'viewer'] as const,
  profile: (handle: string) => ['app', 'profile', handle] as const,
  profilePage: (handle: string) => ['app', 'profile', handle, 'page'] as const,
  worlds: (query: string) => ['app', 'worlds', query] as const,
  worldsAll: ['app', 'worlds'] as const,
  world: (slug: string) => ['app', 'world', slug] as const,
  conversations: ['app', 'conversations'] as const,
  notifications: ['app', 'notifications'] as const,
  notificationsUnread: ['app', 'notifications', 'unread'] as const,
  messages: (id: string) => ['app', 'messages', id] as const,
  comments: (id: NodeId) => ['app', 'comments', id] as const,
  studio: ['app', 'studio'] as const,
  search: (query: string) => ['app', 'search', query] as const,
  people: (query: string) => ['app', 'people', query] as const,
  article: (slug: string, authorId?: string | null) => ['content', 'article', slug, authorId ?? ''] as const,
  relations: ['app', 'relations'] as const,
  articleComments: (id: NodeId) => ['app', 'article-comments', id] as const,
  worldMembers: (slug: string) => ['app', 'world', slug, 'members'] as const,
  worldEvents: (slug: string) => ['app', 'world', slug, 'events'] as const,
  worldAnnouncements: (slug: string) => ['app', 'world', slug, 'announcements'] as const,
  replies: (id: NodeId) => ['content', 'thread', 'replies', id] as const,
};

export function useViewer() {
  const repository = useRepository();
  return useQuery({ queryKey: appKeys.viewer, queryFn: () => repository.getViewer(), staleTime: 5 * 60_000 });
}

/** The signed-in viewer, for screens that only render once signed in. */
export function useViewerId(): string | null {
  return useViewer().data?.id ?? null;
}

/**
 * Any paged list of ContentNodes, cached under the `content` root so likes and
 * votes made elsewhere update it through the optimistic interaction pipeline.
 */
export function useNodeList(
  name: string,
  params: Record<string, string>,
  fetchPage: (repository: AppRepository, cursor: string | null) => Promise<NodePage>,
  options: { enabled?: boolean } = {},
) {
  const repository = useRepository();
  const query = useInfiniteQuery({
    queryKey: contentKeys.feed(name, params),
    queryFn: ({ pageParam }) => fetchPage(repository, pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled: options.enabled,
  });
  const nodes = useMemo(() => flattenUnique(query.data), [query.data]);
  const [isUserRefreshing, setUserRefreshing] = useState(false);
  const { refetch, hasNextPage, isFetchingNextPage, fetchNextPage } = query;
  const refresh = useCallback(async () => {
    setUserRefreshing(true);
    try {
      await refetch();
    } finally {
      setUserRefreshing(false);
    }
  }, [refetch]);
  const loadMore = useCallback(() => {
    if (hasNextPage && !isFetchingNextPage) void fetchNextPage();
  }, [hasNextPage, isFetchingNextPage, fetchNextPage]);
  return { ...query, nodes, refresh, isUserRefreshing, loadMore };
}

/** After creating content, refetch every list that might show it. */
export function invalidateContentLists(client: QueryClient): Promise<void> {
  return client.invalidateQueries({ queryKey: contentKeys.all });
}

/** Remove a deleted node from every cached list and detail. */
export function forgetNode(client: QueryClient, node: ContentNode): void {
  client.setQueriesData({ queryKey: contentKeys.feeds() }, (data: unknown) => {
    if (!data || typeof data !== 'object' || !('pages' in data)) return data;
    const d = data as { pages: NodePage[] };
    return { ...d, pages: d.pages.map((p) => ({ ...p, nodes: p.nodes.filter((n) => n.id !== node.id) })) };
  });
  client.removeQueries({ queryKey: contentKeys.node(node.id) });
  client.removeQueries({ queryKey: contentKeys.thread(node.id) });
}

