import { router } from 'expo-router';
import { ScrollView, StyleSheet } from 'react-native';

import { Chip } from '@/ui/kit';
import { to } from '../navigation/links';

export type ComposeKind = 'post' | 'moment' | 'article' | 'question' | 'discussion';

const KINDS: { kind: ComposeKind; label: string; path: string }[] = [
  { kind: 'post', label: 'Post', path: '/compose' },
  { kind: 'moment', label: 'Moment', path: '/new-moment' },
  { kind: 'article', label: 'Article', path: '/write' },
  { kind: 'question', label: 'Question', path: '/ask' },
  { kind: 'discussion', label: 'Discussion', path: '/new-discussion' },
];

/** One composer entry point for every kind of content the web app can publish. */
export function KindSwitch({ current }: { current: ComposeKind }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
      {KINDS.map((k) => (
        <Chip
          key={k.kind}
          label={k.label}
          selected={k.kind === current}
          onPress={k.kind === current ? undefined : () => router.replace(to(k.path))}
        />
      ))}
    </ScrollView>
  );
}

const styles = StyleSheet.create({ row: { gap: 8, paddingVertical: 4 } });
