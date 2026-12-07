import type { ContentNode } from '@/core/content/types';

/**
 * FlashList recycling buckets. Cells are only reused within a bucket, so each
 * value should correspond to a structurally distinct card layout.
 */
export type FeedItemType =
  | 'post-text'
  | 'post-gallery' // one or more images (single image or carousel)
  | 'post-video'
  | 'reel-video'
  | 'reel-image'
  | 'article'
  | 'question'
  | 'other';

export function getFeedItemType(node: ContentNode): FeedItemType {
  const first = node.media[0];
  switch (node.kind) {
    case 'post':
      if (!first) return 'post-text';
      return first.type === 'video' ? 'post-video' : 'post-gallery';
    case 'reel':
      return first?.type === 'video' ? 'reel-video' : 'reel-image';
    case 'article':
      return 'article';
    case 'question':
      return 'question';
    default:
      return 'other';
  }
}
