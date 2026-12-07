import { useLocalSearchParams } from 'expo-router';

import { WorldScreen } from '@/features/worlds/world-screen';

export default function WorldRoute() {
  const { slug, tab } = useLocalSearchParams<{ slug: string; tab?: string }>();
  return <WorldScreen key={slug} slug={slug} initialTab={tab === 'announcements' || tab === 'events' || tab === 'members' ? tab : 'discussions'} />;
}
