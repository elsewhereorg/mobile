import { NativeTabs } from 'expo-router/unstable-native-tabs';

import { useUnreadCount } from '@/features/messages/use-conversations';
import { fonts, usePalette } from '@/ui/theme';

/**
 * Platform tab bar (UITabBarController / Material bottom navigation) in place of
 * the web's `.mobile-nav`, tinted with the same tokens: sidebar background,
 * accent-strong for the active item.
 */
export default function TabsLayout() {
  const p = usePalette();
  const unread = useUnreadCount();
  return (
    <NativeTabs
      backgroundColor={p.sidebar}
      tintColor={p.accentStrong}
      iconColor={{ default: p.textTertiary, selected: p.accentStrong }}
      shadowColor={p.border}
      indicatorColor={p.accentSoft}
      labelStyle={{
        default: { fontFamily: fonts.uiMedium, fontSize: 11, color: p.textTertiary },
        selected: { fontFamily: fonts.uiSemiBold, fontSize: 11, color: p.accentStrong },
      }}
    >
      <NativeTabs.Trigger name="index">
        <NativeTabs.Trigger.Icon sf={{ default: 'house', selected: 'house.fill' }} md="home" />
        <NativeTabs.Trigger.Label>Home</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="reels">
        <NativeTabs.Trigger.Icon sf={{ default: 'photo', selected: 'photo.fill' }} md="image" />
        <NativeTabs.Trigger.Label>Moments</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="communities">
        <NativeTabs.Trigger.Icon sf="globe" md="public" />
        <NativeTabs.Trigger.Label>Worlds</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="messages">
        {unread > 0 ? <NativeTabs.Trigger.Badge>{String(unread)}</NativeTabs.Trigger.Badge> : null}
        <NativeTabs.Trigger.Icon sf={{ default: 'bubble.left', selected: 'bubble.left.fill' }} md="chat_bubble" />
        <NativeTabs.Trigger.Label>Messages</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
      <NativeTabs.Trigger name="explore">
        <NativeTabs.Trigger.Icon sf="safari" md="explore" />
        <NativeTabs.Trigger.Label>Explore</NativeTabs.Trigger.Label>
      </NativeTabs.Trigger>
    </NativeTabs>
  );
}
