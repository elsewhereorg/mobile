import { useLocalSearchParams } from 'expo-router';

import type { NodeId } from '@/core/content/types';
import { DiscussionScreen } from '@/features/threads/discussion-screen';

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const nodeId = decodeURIComponent(id) as NodeId;
  return <DiscussionScreen key={nodeId} id={nodeId} />;
}
