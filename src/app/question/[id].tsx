import { useLocalSearchParams } from 'expo-router';

import type { NodeId } from '@/core/content/types';
import { QuestionScreen } from '@/features/threads/question-screen';

export default function Route() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const nodeId = decodeURIComponent(id) as NodeId;
  return <QuestionScreen key={nodeId} id={nodeId} />;
}
