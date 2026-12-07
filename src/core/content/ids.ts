import type { ContentKind, ContentNode, NodeId, NodeOfKind } from './types';

const KINDS: readonly ContentKind[] = [
  'post',
  'reel',
  'article',
  'question',
  'answer',
  'discussion',
  'reply',
];

export function isContentKind(value: string): value is ContentKind {
  return (KINDS as readonly string[]).includes(value);
}

export function nodeId(kind: ContentKind, remoteId: string | number): NodeId {
  return `${kind}:${String(remoteId)}`;
}

export function parseNodeId(id: string): { kind: ContentKind; remoteId: string } {
  const sep = id.indexOf(':');
  const kind = sep > 0 ? id.slice(0, sep) : '';
  const remoteId = id.slice(sep + 1);
  if (!isContentKind(kind) || remoteId.length === 0) {
    throw new Error(`Invalid NodeId: ${id}`);
  }
  return { kind, remoteId };
}

export function isKind<K extends ContentKind>(node: ContentNode, kind: K): node is NodeOfKind<K> {
  return node.kind === kind;
}
