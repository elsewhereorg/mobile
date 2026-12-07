import { useLocalSearchParams } from 'expo-router';

import type { NodeId } from '@/core/content/types';
import { CommentsScreen } from '@/features/moments/comments-screen';

export default function CommentsRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <CommentsScreen reelId={decodeURIComponent(id) as NodeId} />;
}
