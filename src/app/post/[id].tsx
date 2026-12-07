import { useLocalSearchParams } from 'expo-router';

import type { NodeId } from '@/core/content/types';
import { PostScreen } from '@/features/threads/post-screen';

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const nodeId = decodeURIComponent(id) as NodeId;
  return <PostScreen key={nodeId} id={nodeId} />;
}
