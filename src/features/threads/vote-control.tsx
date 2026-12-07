import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { ContentNode, Vote } from '@/core/content/types';
import { useNodeInteraction } from '@/core/query/interactions';
import { Icon } from '@/ui/icons';
import { fonts, usePalette } from '@/ui/theme';
import { formatCount } from '../feed/format';

/** Web `.vote-control`: up, score, down in a small bordered column. Tapping the active arrow clears the vote. */
export function VoteControl({ node }: { node: ContentNode }) {
  const p = usePalette();
  const { interact } = useNodeInteraction(node.id);
  const vote = node.viewerState.vote;
  const cast = (value: Exclude<Vote, 0>) => {
    void Haptics.selectionAsync();
    interact({ type: 'vote', value: vote === value ? 0 : value });
  };
  const voted = vote !== 0;
  return (
    <View style={[styles.box, { borderColor: voted ? p.accent : p.border, backgroundColor: voted ? p.accentSoft : p.surface }]}>
      <Pressable onPress={() => cast(1)} hitSlop={6} accessibilityRole="button" accessibilityLabel="Upvote" accessibilityState={{ selected: vote === 1 }}>
        <Icon name="chevron-up" size={18} color={vote === 1 ? p.accentStrong : p.textTertiary} strokeWidth={2.2} />
      </Pressable>
      <Text style={[styles.score, { color: p.text }]}>{formatCount(node.metrics.score)}</Text>
      <Pressable onPress={() => cast(-1)} hitSlop={6} accessibilityRole="button" accessibilityLabel="Downvote" accessibilityState={{ selected: vote === -1 }}>
        <Icon name="chevron-down" size={18} color={vote === -1 ? p.accentStrong : p.textTertiary} strokeWidth={2.2} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  box: { alignItems: 'center', gap: 2, minWidth: 40, paddingVertical: 6, paddingHorizontal: 4, borderWidth: 1, borderRadius: 5 },
  score: { fontFamily: fonts.uiBold, fontSize: 13 },
});
