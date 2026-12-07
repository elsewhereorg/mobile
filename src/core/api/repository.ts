import type { Interaction, InteractionPatch } from '../content/interactions';
import type { ContentNode, NodeId, NodePage } from '../content/types';

export type Timeline = 'for-you' | 'following';

export interface HomeFeedParams {
  timeline: Timeline;
  /** Opaque cursor from the previous page's `nextCursor`; null for the first page. */
  cursor: string | null;
}

/** A root node plus its flattened descendants (question → answers, discussion → reply tree). */
export interface NodeThread {
  root: ContentNode;
  children: ContentNode[];
}

/**
 * The single data-access boundary for content. Feature modules and the query
 * layer depend on this interface, never on REST paths, so the mock and HTTP
 * implementations are interchangeable and the transport can change later.
 */
export interface ContentRepository {
  /** Unified home stream of posts, moments, articles and questions, newest first. */
  getHomeFeed(params: HomeFeedParams, signal?: AbortSignal): Promise<NodePage>;
  getNode(id: NodeId, signal?: AbortSignal): Promise<ContentNode>;
  getThread(rootId: NodeId, signal?: AbortSignal): Promise<NodeThread>;
  /**
   * Persist an interaction. `before` is the node as it was before the optimistic
   * update; the HTTP implementation needs it because several endpoints toggle.
   * Resolves to the server-authoritative values to reconcile into the cache.
   */
  interact(before: ContentNode, action: Interaction): Promise<InteractionPatch>;
}

export class UnsupportedInteractionError extends Error {
  constructor(node: Pick<ContentNode, 'id'>, action: Interaction) {
    super(`${action.type} is not supported for ${node.id}`);
    this.name = 'UnsupportedInteractionError';
  }
}
