import type { MyHome } from '@barbershop/shared';
import { format } from '@barbershop/shared';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const CHANNEL = 'horarios';
const supported = Platform.OS !== 'web';

if (supported)
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });

/** Pede a permissão só depois de o cliente marcar um horário, quando o motivo está claro. */
export async function allowReminders() {
  if (!supported) return false;
  // No Android 13+ o canal precisa existir antes do pedido de permissão.
  if (Platform.OS === 'android')
    await Notifications.setNotificationChannelAsync(CHANNEL, {
      name: 'Lembretes de horário',
      importance: Notifications.AndroidImportance.HIGH,
    });
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  return current.canAskAgain ? (await Notifications.requestPermissionsAsync()).granted : false;
}

export const clearReminders = async () => {
  if (supported) await Notifications.cancelAllScheduledNotificationsAsync();
};

/** Troca os avisos do aparelho pelos horários atuais; cancelar ou remarcar no balcão também corrige aqui. */
export async function syncReminders(reminders: MyHome['reminders']) {
  if (!supported || !(await Notifications.getPermissionsAsync()).granted) return;
  await clearReminders();
  for (const r of reminders) {
    const date = new Date(r.remind_at);
    if (date.getTime() <= Date.now()) continue;
    await Notifications.scheduleNotificationAsync({
      identifier: r.id,
      content: { title: 'Seu horário está chegando', body: `Esperamos você às ${format.time(r.starts_at)}.`, sound: true },
      trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: CHANNEL },
    });
  }
}
