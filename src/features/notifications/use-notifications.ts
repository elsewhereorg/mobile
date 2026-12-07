import { useInfiniteQuery, useMutation, useQuery, useQueryClient, type InfiniteData } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useRepository } from '@/core/api/repository-context';
import type { AppNotification, Page } from '@/core/content/social';
import { appKeys } from '@/core/query/app-queries';

type Pages = InfiniteData<Page<AppNotification>>;

export function useNotifications() {
  const repository = useRepository();
  const query = useInfiniteQuery({
    queryKey: appKeys.notifications,
    queryFn: ({ pageParam }) => repository.listNotifications(pageParam),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  const items = useMemo(() => {
    const seen = new Set<string>();
    return (query.data?.pages ?? []).flatMap((page) => page.items).filter((n) => !seen.has(n.id) && seen.add(n.id));
  }, [query.data]);
  return { ...query, items };
}

export function useUnreadNotificationCount(): number {
  const repository = useRepository();
  const { data } = useQuery({
    queryKey: appKeys.notificationsUnread,
    queryFn: () => repository.unreadNotificationCount(),
    refetchInterval: 60_000,
  });
  return data ?? 0;
}

function markInCache(data: Pages | undefined, match: (n: AppNotification) => boolean): Pages | undefined {
  if (!data) return data;
  const now = new Date().toISOString();
  return { ...data, pages: data.pages.map((page) => ({ ...page, items: page.items.map((n) => (match(n) && !n.readAt ? { ...n, readAt: now } : n)) })) };
}

/** Mark one (`id`) or every notification read, updating the list and badge before the server answers. */
export function useMarkNotificationsRead() {
  const repository = useRepository();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (id: string | null) => (id ? repository.markNotificationRead(id) : repository.markAllNotificationsRead()),
    onMutate: async (id) => {
      await client.cancelQueries({ queryKey: appKeys.notifications });
      const wasUnread = id === null || (client.getQueryData<Pages>(appKeys.notifications)?.pages ?? []).some((p) => p.items.some((n) => n.id === id && !n.readAt));
      client.setQueryData<Pages>(appKeys.notifications, (data) => markInCache(data, (n) => id === null || n.id === id));
      if (wasUnread) client.setQueryData<number>(appKeys.notificationsUnread, (count) => (id === null ? 0 : Math.max(0, (count ?? 0) - 1)));
    },
    onSettled: () => {
      void client.invalidateQueries({ queryKey: appKeys.notifications });
      void client.invalidateQueries({ queryKey: appKeys.notificationsUnread });
    },
  });
}
