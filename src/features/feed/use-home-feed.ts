import { useInfiniteQuery } from '@tanstack/react-query';
import { useCallback, useMemo, useState } from 'react';

import { useRepository } from '@/core/api/repository-context';
import type { Timeline } from '@/core/api/repository';
import { flattenUnique } from '@/core/query/flatten';
import { contentKeys } from '@/core/query/keys';

export { flattenUnique };

export function useHomeFeed(timeline: Timeline) {
  const repository = useRepository();
  const query = useInfiniteQuery({
    queryKey: contentKeys.feed('home', { timeline }),
    queryFn: ({ pageParam, signal }) => repository.getHomeFeed({ timeline, cursor: pageParam }, signal),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });

  const nodes = useMemo(() => flattenUnique(query.data), [query.data]);

  // Pull-to-refresh state is tracked separately so background refetches don't show the spinner.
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
