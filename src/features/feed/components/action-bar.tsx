import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import { memo, useEffect, useRef, useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSequence, withTiming } from 'react-native-reanimated';

import { supports } from '@/core/content/interactions';
import type { ContentNode } from '@/core/content/types';
import { useNodeInteraction } from '@/core/query/interactions';
import { Icon, type IconName } from '@/ui/icons';
import { MenuSheet } from '@/ui/menu-sheet';
import { fonts, layout, usePalette } from '@/ui/theme';
import { openNode, to } from '../../navigation/links';
import { formatCount } from '../format';

interface PillProps {
  icon: IconName;
  label?: string;
  color: string;
  filled?: boolean;
  /** Web `mo-like`: scale 1 → 1.3 → 1 over 300ms when toggled on. */
  pop?: boolean;
  onPress?: () => void;
  accessibilityLabel: string;
  accessibilityState?: { selected?: boolean; disabled?: boolean };
}

export function ActionPill({ icon, label, color, filled, pop, onPress, accessibilityLabel, accessibilityState }: PillProps) {
  const p = usePalette();
  const scale = useSharedValue(1);
  const wasFilled = useRef(filled);
  useEffect(() => {
    if (pop && filled && !wasFilled.current) {
      scale.value = withSequence(withTiming(1.3, { duration: 120 }), withTiming(1, { duration: 180 }));
    }
    wasFilled.current = filled;
  }, [filled, pop, scale]);
  const iconStyle = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));

  return (
    <Pressable
      onPress={onPress}
      disabled={!onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={accessibilityState}
      style={({ pressed }) => [styles.pill, pressed && { backgroundColor: p.surfaceSoft }]}
    >
      <Animated.View style={iconStyle}>
        <Icon name={icon} size={17} color={color} filled={filled} />
      </Animated.View>
      {label !== undefined && <Text style={[styles.pillLabel, { color }]}>{label}</Text>}
    </Pressable>
  );
}

/** Web `.post-actions`: reply and like pills on the left, bookmark at the far end. */
export const ActionBar = memo(function ActionBar({ node }: { node: ContentNode }) {
  const p = usePalette();
  const { interact } = useNodeInteraction(node.id);
  const { liked, bookmarked } = node.viewerState;
  const canLike = supports(node, 'like');
  const canBookmark = supports(node, 'bookmark');
  const canRepost = supports(node, 'repost') && node.visibility === 'public';
  const { reposted } = node.viewerState;
  const [repostMenu, setRepostMenu] = useState(false);

  return (
    <View style={styles.bar}>
      <ActionPill
        icon="message-circle"
        label={formatCount(node.metrics.replies)}
        color={p.textTertiary}
        accessibilityLabel={`${node.metrics.replies} replies`}
        onPress={() => openNode(node)}
      />
      {canLike && (
        <ActionPill
          icon="heart"
          label={formatCount(node.metrics.likes)}
          color={liked ? p.coral : p.textTertiary}
          filled={liked}
          pop
          accessibilityLabel={`${node.metrics.likes} likes`}
          accessibilityState={{ selected: liked }}
          onPress={() => {
            if (!liked) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
            interact({ type: 'like', value: !liked });
          }}
        />
      )}
      {canRepost && (
        <>
          <ActionPill
            icon="repeat"
            label={formatCount(node.metrics.reposts)}
            color={reposted ? p.leaf : p.textTertiary}
            accessibilityLabel={`${node.metrics.reposts} reposts`}
            accessibilityState={{ selected: reposted }}
            onPress={() => setRepostMenu(true)}
          />
          <MenuSheet
            visible={repostMenu}
            onClose={() => setRepostMenu(false)}
            items={[
              {
                label: reposted ? 'Undo repost' : 'Repost',
                icon: 'repeat',
                onPress: () => {
                  if (!reposted) void Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light);
                  interact({ type: 'repost', value: !reposted });
                },
              },
              { label: 'Quote', icon: 'edit', onPress: () => router.push(to(`/compose?quote=${encodeURIComponent(node.id)}`)) },
            ]}
          />
        </>
      )}
      {canBookmark && (
        <View style={styles.end}>
          <ActionPill
            icon="bookmark"
            color={bookmarked ? p.accentStrong : p.textTertiary}
            filled={bookmarked}
            accessibilityLabel={bookmarked ? 'Remove bookmark' : 'Bookmark'}
            accessibilityState={{ selected: bookmarked }}
            onPress={() => {
              void Haptics.selectionAsync();
              interact({ type: 'bookmark', value: !bookmarked });
            }}
          />
        </View>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', gap: 6, marginLeft: layout.contentIndent },
  end: { marginLeft: 'auto' },
  pill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 7,
    minHeight: 32,
    paddingLeft: 8,
    paddingRight: 12,
    borderRadius: 18,
  },
  pillLabel: { fontFamily: fonts.uiMedium, fontSize: 13, lineHeight: 19.5 },
});
