import * as Haptics from 'expo-haptics';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import type { Timeline } from '@/core/api/repository';
import { router } from 'expo-router';

import { useViewer } from '@/core/query/app-queries';
import { Avatar } from '@/ui/avatar';
import { IconButton } from '@/ui/kit';
import { fonts, usePalette } from '@/ui/theme';
import { profileHref, to } from '../../navigation/links';
import { useUnreadNotificationCount } from '../../notifications/use-notifications';

const TABS: { value: Timeline; label: string }[] = [
  { value: 'for-you', label: 'For you' },
  { value: 'following', label: 'Following' },
];

/** Web `.home-feed-heading` + `.home-timeline-tabs`. */
export function FeedHeader({ timeline, onChange }: { timeline: Timeline; onChange: (t: Timeline) => void }) {
  const p = usePalette();
  const viewer = useViewer().data;
  const unread = useUnreadNotificationCount();
  return (
    <View>
      <View style={styles.heading}>
        <Text style={[styles.title, { color: p.text }]} accessibilityRole="header">
          Home
        </Text>
        <View style={styles.actions}>
          <View>
            <IconButton
              icon="bell"
              label={unread > 0 ? `Notifications, ${unread} unread` : 'Notifications'}
              onPress={() => router.push(to('/notifications'))}
            />
            {unread > 0 ? (
              <View pointerEvents="none" style={[styles.badge, { backgroundColor: p.coral, borderColor: p.background }]}>
                <Text style={[styles.badgeText, { color: p.background }]}>{unread > 99 ? '99+' : unread}</Text>
              </View>
            ) : null}
          </View>
          <IconButton icon="edit" label="Write" onPress={() => router.push(to('/compose'))} />
          {viewer ? (
            <Pressable onPress={() => router.push(profileHref(viewer.handle))} accessibilityLabel="Your profile" hitSlop={6}>
              <Avatar author={viewer} size={30} />
            </Pressable>
          ) : null}
        </View>
      </View>
      <View style={[styles.tabs, { borderBottomColor: p.border }]} accessibilityRole="tablist">
        {TABS.map((tab) => {
          const selected = tab.value === timeline;
          return (
            <Pressable
              key={tab.value}
              accessibilityRole="tab"
              accessibilityState={{ selected }}
              onPress={() => {
                if (selected) return;
                void Haptics.selectionAsync();
                onChange(tab.value);
              }}
              style={styles.tab}
            >
              <Text
                style={[
                  styles.tabLabel,
                  selected
                    ? { color: p.text, fontFamily: fonts.uiBold }
                    : { color: p.textTertiary, fontFamily: fonts.uiSemiBold },
                ]}
              >
                {tab.label}
              </Text>
              {selected && <View style={[styles.indicator, { backgroundColor: p.text }]} />}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  heading: { paddingTop: 20, paddingBottom: 8, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingBottom: 2 },
  title: { fontFamily: fonts.brand, fontSize: 32, lineHeight: 36, letterSpacing: -1.44 },
  tabs: { flexDirection: 'row', gap: 24, borderBottomWidth: 1 },
  tab: { minHeight: 42, justifyContent: 'center' },
  tabLabel: { fontSize: 14, lineHeight: 21 },
  indicator: { position: 'absolute', left: 0, right: 0, bottom: -1, height: 2 },
  badge: { position: 'absolute', top: -2, right: -4, minWidth: 18, height: 18, borderRadius: 9, borderWidth: 2, paddingHorizontal: 4, alignItems: 'center', justifyContent: 'center' },
  badgeText: { fontFamily: fonts.uiBold, fontSize: 10, lineHeight: 12 },
});
