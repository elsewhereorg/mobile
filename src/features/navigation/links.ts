import { router, type Href } from 'expo-router';

import type { ContentNode } from '@/core/content/types';
import { to } from './paths';

export { chatHref, profileHref, to, worldHref } from './paths';

/** Where tapping a piece of content leads. */
export function nodeHref(node: ContentNode): Href | null {
  const id = encodeURIComponent(node.id);
  switch (node.kind) {
    case 'post':
      return to(`/post/${id}`);
    case 'reel':
      return to(`/comments/${id}`);
    case 'article':
      return to(`/article/${encodeURIComponent(node.article.slug)}?author=${encodeURIComponent(node.author.id)}`);
    case 'question':
      return to(`/question/${id}`);
    case 'answer':
      return node.parentId ? to(`/question/${encodeURIComponent(node.parentId)}`) : null;
    case 'discussion':
      return to(`/discussion/${id}`);
    case 'reply':
      return node.rootId ? to(`/discussion/${encodeURIComponent(node.rootId)}`) : null;
  }
}

export function openNode(node: ContentNode): void {
  const href = nodeHref(node);
  if (href) router.push(href);
}
