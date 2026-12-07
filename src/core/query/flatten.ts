import type { InfiniteData } from '@tanstack/react-query';

import type { ContentNode, NodePage } from '../content/types';

/** Flatten pages, dropping duplicates that appear when new content shifts server pages. */
export function flattenUnique(data: InfiniteData<NodePage> | undefined): ContentNode[] {
  if (!data) return [];
  const seen = new Set<string>();
  const out: ContentNode[] = [];
  for (const page of data.pages) {
    for (const node of page.nodes) {
      // A plain repost shares its original's id; its feedKey keeps both cards.
      const key = node.feedKey ?? node.id;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push(node);
    }
  }
  return out;
}
