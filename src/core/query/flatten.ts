import type { InfiniteData } from '@tanstack/react-query';

import type { ContentNode, NodePage } from '../content/types';

/** Flatten pages, dropping duplicates that appear when new content shifts server pages. */
export function flattenUnique(data: InfiniteData<NodePage> | undefined): ContentNode[] {
  if (!data) return [];
  const seen = new Set<string>();
  const out: ContentNode[] = [];
  for (const page of data.pages) {
    for (const node of page.nodes) {
      if (seen.has(node.id)) continue;
      seen.add(node.id);
      out.push(node);
    }
  }
  return out;
}
