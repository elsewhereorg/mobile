import { useLocalSearchParams } from 'expo-router';

import { WorldScreen } from '@/features/worlds/world-screen';

export default function WorldRoute() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return <WorldScreen key={slug} slug={slug} />;
}
