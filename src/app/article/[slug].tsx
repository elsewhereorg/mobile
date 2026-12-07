import { useLocalSearchParams } from 'expo-router';

import { ArticleScreen } from '@/features/blogs/article-screen';

export default function ArticleRoute() {
  const { slug, author } = useLocalSearchParams<{ slug: string; author?: string }>();
  return <ArticleScreen key={`${author ?? ''}/${slug}`} slug={slug} authorId={author ?? null} />;
}
