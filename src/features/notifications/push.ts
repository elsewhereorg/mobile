import { useQueryClient } from '@tanstack/react-query';
import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import * as SecureStore from 'expo-secure-store';
import { useEffect, useRef } from 'react';
import { Platform } from 'react-native';

import { ApiError } from '@/core/api/client';
import { useRepository } from '@/core/api/repository-context';
import { appKeys } from '@/core/query/app-queries';
import { to } from '../navigation/links';
import { notificationHref, parsePushData } from './notification-links';
import { useUnreadNotificationCount } from './use-notifications';

// Show pushes that arrive while the app is open, too.
Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
  }),
});

const ANDROID_CHANNEL = 'activity';

/** SecureStore keys allow only letters, digits, `.`, `-` and `_`; one secret per server. */
export function installSecretKey(serverUrl: string): string {
  return `elsewhere.push-install.${serverUrl.replace(/[^A-Za-z0-9._-]/g, '_')}`;
}

async function expoPushToken(): Promise<string | null> {
  if (Platform.OS === 'web' || !Device.isDevice) return null;
  if (Platform.OS === 'android') {
    // Android 13+ only shows the permission prompt once a channel exists, and needs it before a token.
    // eslint-disable-next-line import/namespace -- re-exported through `export *`, which the rule cannot follow
    await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL, { name: 'Activity', importance: Notifications.AndroidImportance.HIGH });
  }
  let { status } = await Notifications.getPermissionsAsync();
  if (status !== 'granted') ({ status } = await Notifications.requestPermissionsAsync());
  if (status !== 'granted') return null;
  const projectId = Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) {
    if (__DEV__) console.warn('Push notifications need an EAS projectId (run `bunx eas-cli init`).');
    return null;
  }
  return (await Notifications.getExpoPushTokenAsync({ projectId })).data;
}

/**
 * Once signed in to a real server on a physical device: ask for permission, get the Expo push token
 * and register it with this install's secret. Sign-out (HttpAppRepository.signOut) stops pushes again.
 */
export function usePushRegistration(serverUrl: string | null, viewerId: string | null) {
  const repository = useRepository();
  useEffect(() => {
    if (!serverUrl || !viewerId || !repository.requiresSignIn) return;
    let cancelled = false;
    void (async () => {
      try {
        const token = await expoPushToken();
        if (!token || cancelled) return;
        const key = installSecretKey(serverUrl);
        const saved = await SecureStore.getItemAsync(key);
        const { installId } = await repository.registerPushDevice({ token, platform: Platform.OS === 'ios' ? 'ios' : 'android', installId: saved });
        if (installId) await SecureStore.setItemAsync(key, installId);
      } catch (error) {
        // 409: the token is bound to an install secret this device no longer has. Pushes stay off; the inbox still works.
        if (__DEV__ && !(error instanceof ApiError && error.status === 409)) console.warn('Push registration failed', error);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [repository, serverUrl, viewerId]);
}

/** Open the right screen when a push is tapped, including the one that launched the app. */
export function useNotificationTaps() {
  const repository = useRepository();
  const client = useQueryClient();
  const handled = useRef<string | null>(null);
  useEffect(() => {
    // Push taps only exist in the native app; the web build has no notification responses.
    if (Platform.OS === 'web') return;
    const open = (response: Notifications.NotificationResponse | null) => {
      if (!response || handled.current === response.notification.request.identifier) return;
      handled.current = response.notification.request.identifier;
      const data = parsePushData(response.notification.request.content.data);
      if (!data) return;
      void repository
        .markNotificationRead(data.id)
        .catch(() => undefined)
        .finally(() => void client.invalidateQueries({ queryKey: appKeys.notifications }));
      router.push(notificationHref(data) ?? to('/notifications'));
    };
    open(Notifications.getLastNotificationResponse());
    const subscription = Notifications.addNotificationResponseReceivedListener(open);
    return () => subscription.remove();
  }, [repository, client]);
}

/** Keep the app icon badge equal to the unread count. */
export function useAppBadge() {
  const unread = useUnreadNotificationCount();
  useEffect(() => {
    if (Platform.OS !== 'web') void Notifications.setBadgeCountAsync(unread).catch(() => undefined);
  }, [unread]);
}
