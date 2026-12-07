import type { ContentKind, ContentNode, Metrics, ViewerState, Vote } from './types';

/**
 * One interaction vocabulary for every content kind. The optimistic pipeline
 * applies these locally with `applyInteraction`, and the repository translates
 * them into whichever REST call the kind actually uses.
 */
export type Interaction =
  | { type: 'like'; value: boolean }
  | { type: 'bookmark'; value: boolean }
  | { type: 'repost'; value: boolean }
  | { type: 'vote'; value: Vote };

export type InteractionType = Interaction['type'];

/** Which interactions the backend supports per kind (mirrors the Django viewsets). */
export const CAPABILITIES: Record<ContentKind, readonly InteractionType[]> = {
  post: ['like', 'bookmark', 'repost'],
  reel: ['like'],
  article: [],
  question: [],
  answer: ['vote'],
  discussion: ['vote'],
  reply: [],
};

export function supports(node: Pick<ContentNode, 'kind'>, type: InteractionType): boolean {
  return CAPABILITIES[node.kind].includes(type);
}

/** The server-authoritative fields an interaction can change. */
export interface InteractionPatch {
  metrics?: Partial<Metrics>;
  viewerState?: Partial<ViewerState>;
}

/** Optimistically compute the node after an interaction. Pure; returns the same node if nothing changes. */
export function applyInteraction<N extends ContentNode>(node: N, action: Interaction): N {
  switch (action.type) {
    case 'like': {
      if (node.viewerState.liked === action.value) return node;
      const delta = action.value ? 1 : -1;
      return patchNode(node, {
        viewerState: { liked: action.value },
        metrics: { likes: Math.max(0, node.metrics.likes + delta) },
      });
    }
    case 'bookmark': {
      if (node.viewerState.bookmarked === action.value) return node;
      const delta = action.value ? 1 : -1;
      return patchNode(node, {
        viewerState: { bookmarked: action.value },
        metrics: { bookmarks: Math.max(0, node.metrics.bookmarks + delta) },
      });
    }
    case 'repost': {
      if (node.viewerState.reposted === action.value) return node;
      const delta = action.value ? 1 : -1;
      return patchNode(node, {
        viewerState: { reposted: action.value },
        metrics: { reposts: Math.max(0, node.metrics.reposts + delta) },
      });
    }
    case 'vote': {
      if (node.viewerState.vote === action.value) return node;
      return patchNode(node, {
        viewerState: { vote: action.value },
        metrics: { score: node.metrics.score - node.viewerState.vote + action.value },
      });
    }
  }
}

/**
 * The viewer's current value for an interaction, as an Interaction. Rolling back
 * by re-applying this (rather than restoring absolute counts) stays correct even
 * if other updates to the node landed while the mutation was in flight.
 */
export function currentInteraction(node: ContentNode, type: InteractionType): Interaction {
  switch (type) {
    case 'like':
      return { type, value: node.viewerState.liked };
    case 'bookmark':
      return { type, value: node.viewerState.bookmarked };
    case 'repost':
      return { type, value: node.viewerState.reposted };
    case 'vote':
      return { type, value: node.viewerState.vote };
  }
}

export function patchNode<N extends ContentNode>(node: N, patch: InteractionPatch): N {
  return {
    ...node,
    metrics: patch.metrics ? { ...node.metrics, ...patch.metrics } : node.metrics,
    viewerState: patch.viewerState ? { ...node.viewerState, ...patch.viewerState } : node.viewerState,
  };
}
