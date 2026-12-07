import type { InfiniteData, QueryClient } from '@tanstack/react-query';

import type { ContentNode, NodeId, NodePage } from '../content/types';
import type { NodeThread } from '../api/repository';
import { contentKeys } from './keys';

type NodeUpdater = (node: ContentNode) => ContentNode;

function isNode(value: unknown): value is ContentNode {
  return typeof value === 'object' && value !== null && 'id' in value && 'kind' in value && 'viewerState' in value;
}

function isThread(value: unknown): value is NodeThread {
  return typeof value === 'object' && value !== null && 'root' in value && 'children' in value;
}

function isInfiniteNodePages(value: unknown): value is InfiniteData<NodePage> {
  return typeof value === 'object' && value !== null && 'pages' in value && Array.isArray(value.pages);
}

/** Replace matching nodes in a list, preserving the array reference when nothing changed. */
function mapList(list: ContentNode[], id: NodeId, update: NodeUpdater): ContentNode[] {
  let changed = false;
  const next = list.map((n) => {
    if (n.id !== id) return n;
    const updated = update(n);
    if (updated !== n) changed = true;
    return updated;
  });
  return changed ? next : list;
}

/**
 * Apply `update` to node `id` inside any supported cache shape. Returns the
 * original reference when untouched so React Query skips re-rendering observers.
 */
export function updateNodeInData<T>(data: T, id: NodeId, update: NodeUpdater): T {
  if (data == null) return data;
  if (isNode(data)) return (data.id === id ? update(data) : data) as T;
  if (isThread(data)) {
    const root = data.root.id === id ? update(data.root) : data.root;
    const children = mapList(data.children, id, update);
    return (root === data.root && children === data.children ? data : { ...data, root, children }) as T;
  }
  if (isInfiniteNodePages(data)) {
    let changed = false;
    const pages = data.pages.map((page) => {
      const nodes = mapList(page.nodes, id, update);
      if (nodes === page.nodes) return page;
      changed = true;
      return { ...page, nodes };
    });
    return (changed ? { ...data, pages } : data) as T;
  }
  return data;
}

/** Patch node `id` in every cached content query (details, threads, feeds). */
export function updateNodeEverywhere(client: QueryClient, id: NodeId, update: NodeUpdater): void {
  client.setQueriesData({ queryKey: contentKeys.all }, (data: unknown) => updateNodeInData(data, id, update));
}

/** First cached copy of node `id`, wherever it lives. */
export function findCachedNode(client: QueryClient, id: NodeId): ContentNode | undefined {
  const direct = client.getQueryData<ContentNode>(contentKeys.node(id));
  if (direct) return direct;
  for (const [, data] of client.getQueriesData({ queryKey: contentKeys.all })) {
    let found: ContentNode | undefined;
    updateNodeInData(data, id, (n) => {
      found ??= n;
      return n;
    });
    if (found) return found;
  }
  return undefined;
}

/** Seed per-node detail entries from a list so detail screens open instantly. */
export function primeNodes(client: QueryClient, nodes: readonly ContentNode[]): void {
  for (const node of nodes) {
    if (client.getQueryData(contentKeys.node(node.id)) === undefined) {
      client.setQueryData(contentKeys.node(node.id), node);
    }
  }
}
