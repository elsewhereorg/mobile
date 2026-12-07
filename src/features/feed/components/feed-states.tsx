import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';

import { fonts, usePalette } from '@/ui/theme';

/** Web `.home-page .feed-state`: left-aligned brand heading + reading-text line. */
export function FeedMessage({ title, body, onRetry }: { title: string; body?: string; onRetry?: () => void }) {
  const p = usePalette();
  return (
    <View style={styles.state}>
      <Text style={[styles.title, { color: p.text }]}>{title}</Text>
      {body ? <Text style={[styles.body, { color: p.textSecondary }]}>{body}</Text> : null}
      {onRetry ? (
        <Pressable
          onPress={onRetry}
          accessibilityRole="button"
          style={({ pressed }) => [
            styles.retry,
            { borderColor: p.borderStrong },
            pressed && { backgroundColor: p.surfaceSoft },
          ]}
        >
          <Text style={[styles.retryText, { color: p.text }]}>Retry</Text>
        </Pressable>
      ) : null}
    </View>
  );
}

export function FeedLoading({ label = 'Loading posts…' }: { label?: string }) {
  const p = usePalette();
  return (
    <View style={styles.loading} accessibilityRole="progressbar" accessibilityLabel={label}>
      <ActivityIndicator color={p.textTertiary} />
      <Text style={[styles.loadingText, { color: p.textTertiary }]}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  state: { alignItems: 'flex-start', paddingVertical: 48, gap: 6 },
  title: { fontFamily: fonts.brand, fontSize: 21, lineHeight: 26, letterSpacing: -0.63 },
  body: { fontFamily: fonts.text, fontSize: 16, lineHeight: 24 },
  retry: { marginTop: 12, paddingVertical: 8, paddingHorizontal: 16, borderWidth: 1, borderRadius: 18 },
  retryText: { fontFamily: fonts.ui, fontSize: 14 },
  loading: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 32 },
  loadingText: { fontFamily: fonts.ui, fontSize: 14 },
});
