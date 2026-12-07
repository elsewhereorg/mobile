import { createContext, useContext } from 'react';

import type { NodeId } from '@/core/content/types';

/**
 * The single feed item whose video may play. Set from FlashList viewability,
 * so at most one inline player exists at a time; off-screen cells hold only a poster.
 */
export const ActiveMediaContext = createContext<NodeId | null>(null);

export function useIsActiveMedia(id: NodeId): boolean {
  return useContext(ActiveMediaContext) === id;
}
