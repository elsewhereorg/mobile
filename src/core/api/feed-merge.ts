import type { ContentNode, NodePage } from '../content/types';
import { byNewest } from './adapters';

/**
 * The backend has no unified feed: posts, moments, articles and questions are
 * separate newest-first paginated lists. `mergeFeedPage` performs a k-way merge
 * across them, carrying each source's unconsumed items and next-page cursor in
 * an opaque string cursor so pagination stays exact across page boundaries.
 */

export interface SourcePage {
  nodes: ContentNode[];
  /** Opaque cursor for this source's next page, or null when exhausted. */
  next: string | null;
}

export type FeedSource = (cursor: string | null, signal?: AbortSignal) => Promise<SourcePage>;

interface SourceState {
  buffer: ContentNode[];
  next: string | null;
  done: boolean;
}

type MergeState = Record<string, SourceState>;

/** Guards against a misbehaving source that returns empty pages with a next link forever. */
const MAX_FETCH_ROUNDS = 20;

export async function mergeFeedPage(
  sources: Record<string, FeedSource>,
  cursor: string | null,
  pageSize: number,
  signal?: AbortSignal,
): Promise<NodePage> {
  const keys = Object.keys(sources);
  const state: MergeState = cursor
    ? (JSON.parse(cursor) as MergeState)
    : Object.fromEntries(keys.map((k) => [k, { buffer: [], next: null, done: false }]));
  const firstPage = cursor === null;
  const errors: unknown[] = [];
  const out: ContentNode[] = [];
  let rounds = 0;

  while (out.length < pageSize) {
    // Every live source must have a buffered head before we can pick the newest.
    const starving = keys.filter((k) => state[k]!.buffer.length === 0 && !state[k]!.done);
    if (starving.length > 0) {
      if (++rounds > MAX_FETCH_ROUNDS) break;
      await Promise.all(
        starving.map(async (k) => {
          const s = state[k]!;
          try {
            const page = await sources[k]!(s.next, signal);
            state[k] = { buffer: [...page.nodes], next: page.next, done: page.next === null };
          } catch (err) {
            if (signal?.aborted) throw err;
            // One failing source (e.g. an endpoint needing auth) shouldn't blank the feed.
            errors.push(err);
            state[k] = { buffer: [], next: null, done: true };
          }
        }),
      );
      continue;
    }

    let best: string | null = null;
    for (const k of keys) {
      const head = state[k]!.buffer[0];
      if (head && (best === null || byNewest(head, state[best]!.buffer[0]!) < 0)) best = k;
    }
    if (best === null) break; // all sources exhausted
    out.push(state[best]!.buffer.shift()!);
  }

  // If nothing could be loaded at all, surface the failure instead of an empty feed.
  if (firstPage && out.length === 0 && errors.length > 0 && errors.length >= keys.length) {
    throw errors[0];
  }

  const exhausted = keys.every((k) => state[k]!.done && state[k]!.buffer.length === 0);
  return { nodes: out, nextCursor: exhausted ? null : JSON.stringify(state) };
}

/** Paginate an in-memory, already newest-first list (mock sources). */
export function arraySource(items: ContentNode[], pageSize: number): FeedSource {
  return async (cursor) => {
    const offset = cursor ? Number(cursor) : 0;
    const end = offset + pageSize;
    return { nodes: items.slice(offset, end), next: end < items.length ? String(end) : null };
  };
}
