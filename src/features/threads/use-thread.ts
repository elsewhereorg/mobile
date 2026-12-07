import { useQuery } from '@tanstack/react-query';

import { useRepository } from '@/core/api/repository-context';
import type { NodeId } from '@/core/content/types';
import { contentKeys } from '@/core/query/keys';

export function useThread(rootId: NodeId) {
  const repository = useRepository();
  return useQuery({ queryKey: contentKeys.thread(rootId), queryFn: ({ signal }) => repository.getThread(rootId, signal) });
}
