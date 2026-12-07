import { useLocalSearchParams } from 'expo-router';

import { ArticleScreen } from '@/features/blogs/article-screen';

export default function ArticleRoute() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return <ArticleScreen key={slug} slug={slug} />;
}
