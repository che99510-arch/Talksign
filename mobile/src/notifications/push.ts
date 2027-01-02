import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { AccountApi } from '../api/accounts';
import { notificationTarget, type NotificationTarget } from './target';

let registeredToken: string | null = null;

async function ensurePermission(): Promise<boolean> {
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  if (!current.canAskAgain) return false;
  return (await Notifications.requestPermissionsAsync()).granted;
}

export async function registerPushToken(api: AccountApi): Promise<void> {
  const projectId = Constants.expoConfig?.extra?.eas?.projectId;
  if (!Device.isDevice || !projectId) return;
  if (!(await ensurePermission())) return;

  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: false,
      shouldShowList: false,
      shouldPlaySound: false,
      shouldSetBadge: false,
    }),
  });

  if (Platform.OS === 'android') {
    await Notifications.setNotificationChannelAsync('default', {
      name: 'Messages and calls',
      importance: Notifications.AndroidImportance.HIGH,
    });
  }

  const { data: token } = await Notifications.getExpoPushTokenAsync({ projectId });
  await api.registerPushToken(token, Platform.OS === 'ios' ? 'ios' : 'android');
  registeredToken = token;
}

export async function unregisterPushToken(api: AccountApi): Promise<void> {
  if (!registeredToken) return;
  const token = registeredToken;
  registeredToken = null;
  await api.removePushToken(token).catch(() => undefined);
}

export function subscribeToNotificationTargets(handler: (target: NotificationTarget) => void): () => void {
  if (Platform.OS === 'web') return () => undefined;
  const deliver = (data: unknown) => {
    Notifications.clearLastNotificationResponse();
    const target = notificationTarget(data);
    if (target) handler(target);
  };
  const subscription = Notifications.addNotificationResponseReceivedListener((response) =>
    deliver(response.notification.request.content.data),
  );
  const last = Notifications.getLastNotificationResponse();
  if (last) deliver(last.notification.request.content.data);
  return () => subscription.remove();
}
