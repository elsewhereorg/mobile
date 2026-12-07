import { useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import * as Haptics from 'expo-haptics';
import { useMemo } from 'react';

import { useRepository } from '@/core/api/repository-context';
import type { World } from '@/core/content/social';
import { appKeys } from '@/core/query/app-queries';

export function useWorlds(query: string) {
  const repository = useRepository();
  const q = useInfiniteQuery({
    queryKey: appKeys.worlds(query),
    queryFn: ({ pageParam }) => repository.listWorlds({ cursor: pageParam, query }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
  const worlds = useMemo(() => q.data?.pages.flatMap((p) => p.items) ?? [], [q.data]);
  return { ...q, worlds };
}

export function useWorld(slug: string) {
  const repository = useRepository();
  return useQuery({ queryKey: appKeys.world(slug), queryFn: () => repository.getWorld(slug) });
}

/** Join or leave, optimistically, then reconcile with the server's member count. */
export function useMembership() {
  const repository = useRepository();
  const client = useQueryClient();
  return useMutation({
    mutationFn: ({ world, join }: { world: World; join: boolean }) => repository.setMembership(world, join),
    onMutate: ({ world, join }) => {
      void Haptics.selectionAsync();
      client.setQueryData<World>(appKeys.world(world.slug), (w) =>
        w ? { ...w, isMember: join, memberCount: w.memberCount + (join ? 1 : -1) } : w,
      );
    },
    onSettled: (updated, _err, { world }) => {
      if (updated) client.setQueryData(appKeys.world(world.slug), updated);
      void client.invalidateQueries({ queryKey: appKeys.worldsAll });
      void client.invalidateQueries({ queryKey: appKeys.world(world.slug) });
    },
  });
}
