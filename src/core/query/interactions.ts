import { useMutation, useQueryClient, type QueryClient, type UseMutationOptions } from '@tanstack/react-query';
import { useCallback } from 'react';

import {
  applyInteraction,
  currentInteraction,
  patchNode,
  supports,
  type Interaction,
  type InteractionPatch,
} from '../content/interactions';
import type { ContentNode, NodeId } from '../content/types';
import type { ContentRepository } from '../api/repository';
import { useRepository } from '../api/repository-context';
import { contentKeys } from './keys';
import { findCachedNode, updateNodeEverywhere } from './node-cache';

export interface InteractVariables {
  /** The node as the UI saw it when the user acted (pre-optimistic for this action). */
  before: ContentNode;
  action: Interaction;
}

interface InteractContext {
  rollback: Interaction;
}

export const interactMutationKey = (id: NodeId) => ['interact', id] as const;

/**
 * The one optimistic pipeline behind likes, bookmarks and votes for every kind:
 *  1. onMutate  — apply the interaction to every cached copy of the node.
 *  2. mutationFn — repository translates it to the kind's REST call.
 *  3. onSuccess — reconcile server-authoritative counts, unless a newer
 *                 interaction on the same node is still queued (avoids flicker).
 *  4. onError   — re-apply the previous value (relative, so concurrent updates survive).
 * Mutations on the same node share a scope and run serially, so toggles hit the
 * server in tap order.
 */
export function interactionMutationOptions(
  client: QueryClient,
  repository: ContentRepository,
  id: NodeId,
): UseMutationOptions<InteractionPatch, Error, InteractVariables, InteractContext> {
  return {
    mutationKey: interactMutationKey(id),
    scope: { id: `interact:${id}` },
    mutationFn: ({ before, action }) => repository.interact(before, action),
    onMutate: async ({ before, action }) => {
      await client.cancelQueries({ queryKey: contentKeys.node(id) });
      const rollback = currentInteraction(before, action.type);
      updateNodeEverywhere(client, id, (n) => applyInteraction(n, action));
      return { rollback };
    },
    onError: (_error, _vars, context) => {
      if (context) updateNodeEverywhere(client, id, (n) => applyInteraction(n, context.rollback));
    },
    onSuccess: (patch) => {
      // This mutation still counts as pending here; >1 means a newer one is queued.
      if (client.isMutating({ mutationKey: interactMutationKey(id) }) > 1) return;
      updateNodeEverywhere(client, id, (n) => patchNode(n, patch));
    },
  };
}

/**
 * Hook for cards: `const { interact } = useNodeInteraction(node.id)` then
 * `interact({ type: 'like', value: !node.viewerState.liked })`.
 */
export function useNodeInteraction(id: NodeId) {
  const client = useQueryClient();
  const repository = useRepository();
  const mutation = useMutation(interactionMutationOptions(client, repository, id));
  const { mutate } = mutation;

  const interact = useCallback(
    (action: Interaction) => {
      const before = findCachedNode(client, id);
      if (!before || !supports(before, action.type)) return;
      mutate({ before, action });
    },
    [client, id, mutate],
  );

  return { interact, isPending: mutation.isPending, error: mutation.error };
}
