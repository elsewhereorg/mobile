import { applyInteraction, supports, type Interaction, type InteractionPatch } from '../content/interactions';
import type { ContentKind, ContentNode, NodeId, NodePage } from '../content/types';
import {
  articleToNode,
  byNewest,
  discussionToNodes,
  momentToNode,
  postToNode,
  questionToNodes,
} from '../api/adapters';
import { arraySource, mergeFeedPage, type FeedSource } from '../api/feed-merge';
import {
  UnsupportedInteractionError,
  type ContentRepository,
  type HomeFeedParams,
  type NodeThread,
} from '../api/repository';
import { ARTICLES, DISCUSSIONS, MOMENTS, POST_REPLIES, POSTS, QUESTIONS, USERS } from './fixtures';

/** Accounts the mock viewer follows, for the Following timeline. */
export const MOCK_FOLLOWING = new Set<string>([USERS.tomas.handle, USERS.amara.handle, USERS.jun.handle]);

/** Small pages so mock mode exercises multi-page merging and infinite scroll. */
const MOCK_SOURCE_PAGE = 2;
const MOCK_FEED_PAGE = 5;

export interface MockRepositoryOptions {
  latencyMs?: number;
  /** 0–1 probability that an interaction fails, to exercise optimistic rollback. */
  failureRate?: number;
  random?: () => number;
}

/** Every fixture, mapped through the production adapters. */
export function buildMockNodes(): ContentNode[] {
  const nodes: ContentNode[] = [
    ...POSTS.map((p) => postToNode(p)),
    ...POST_REPLIES.map((p) => postToNode(p)),
    ...MOMENTS.map((m) => momentToNode(m)),
    ...ARTICLES.map((a) => articleToNode(a)),
  ];
  for (const q of QUESTIONS) {
    const { question, answers } = questionToNodes(q);
    nodes.push(question, ...answers);
  }
  for (const d of DISCUSSIONS) {
    const { discussion, replies } = discussionToNodes(d);
    nodes.push(discussion, ...replies);
  }
  return nodes;
}

/** In-memory ContentRepository with simulated latency and optional failures. */
export class MockContentRepository implements ContentRepository {
  protected readonly store = new Map<NodeId, ContentNode>();
  private readonly latencyMs: number;
  private readonly failureRate: number;
  private readonly random: () => number;

  constructor(options: MockRepositoryOptions = {}) {
    this.latencyMs = options.latencyMs ?? 350;
    this.failureRate = options.failureRate ?? 0;
    this.random = options.random ?? Math.random;
    for (const node of buildMockNodes()) this.store.set(node.id, node);
  }

  /** Top-level nodes of every kind, newest first (seed data for the home feed). */
  allRootNodes(): ContentNode[] {
    return [...this.store.values()].filter((n) => n.depth === 0).sort(byNewest);
  }

  async getHomeFeed({ timeline, cursor }: HomeFeedParams, signal?: AbortSignal): Promise<NodePage> {
    await this.delay(signal);
    const roots = this.allRootNodes();
    const ofKind = (kind: ContentKind) => arraySource(roots.filter((n) => n.kind === kind), MOCK_SOURCE_PAGE);
    const sources: Record<string, FeedSource> =
      timeline === 'following'
        ? {
            posts: arraySource(
              roots.filter((n) => n.kind === 'post' && MOCK_FOLLOWING.has(n.author.handle)),
              MOCK_SOURCE_PAGE,
            ),
          }
        : { posts: ofKind('post'), moments: ofKind('reel'), articles: ofKind('article'), questions: ofKind('question') };
    return mergeFeedPage(sources, cursor, MOCK_FEED_PAGE, signal);
  }

  async getNode(id: NodeId, signal?: AbortSignal): Promise<ContentNode> {
    await this.delay(signal);
    const node = this.store.get(id);
    if (!node) throw new Error(`Mock node not found: ${id}`);
    return node;
  }

  async getThread(rootId: NodeId, signal?: AbortSignal): Promise<NodeThread> {
    await this.delay(signal);
    const root = this.store.get(rootId);
    if (!root) throw new Error(`Mock thread not found: ${rootId}`);
    // Insertion order is depth-first, matching the HTTP adapters' flattening.
    const children = [...this.store.values()].filter((n) => n.rootId === rootId);
    return { root, children };
  }

  async interact(before: ContentNode, action: Interaction): Promise<InteractionPatch> {
    if (!supports(before, action.type)) throw new UnsupportedInteractionError(before, action);
    await this.delay();
    if (this.random() < this.failureRate) throw new Error('Simulated network failure');
    const stored = this.store.get(before.id);
    if (!stored) throw new Error(`Mock node not found: ${before.id}`);
    const next = applyInteraction(stored, action);
    this.store.set(next.id, next);
    return { metrics: next.metrics, viewerState: next.viewerState };
  }

  protected delay(signal?: AbortSignal): Promise<void> {
    if (this.latencyMs <= 0) return Promise.resolve();
    return new Promise((resolve, reject) => {
      const timer = setTimeout(resolve, this.latencyMs);
      signal?.addEventListener('abort', () => {
        clearTimeout(timer);
        reject(signal.reason);
      });
    });
  }
}
