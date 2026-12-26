import * as Notifications from 'expo-notifications';
import { AndroidImportance } from 'expo-notifications';
import { Platform } from 'react-native';
import type { DebtRepository } from '../db/repository';
import { formatVnd } from '../domain/format';

const DUE_CHANNEL_ID = 'due-reminders';

let handlerConfigured = false;

function ensureNotificationHandler(): void {
  if (handlerConfigured) return;
  handlerConfigured = true;
  try {
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  } catch {
    // Graceful no-op in unsupported environments (e.g., Expo Go limitations)
  }
}

export async function ensureNotificationPermissions(): Promise<boolean> {
  try {
    ensureNotificationHandler();
    if (Platform.OS === 'android') {
      await Notifications.setNotificationChannelAsync(DUE_CHANNEL_ID, {
        name: 'Nhắc hẹn trả nợ',
        importance: AndroidImportance.DEFAULT,
      });
    }
    const existing = await Notifications.getPermissionsAsync();
    if (existing.granted) return true;
    const requested = await Notifications.requestPermissionsAsync();
    return requested.granted;
  } catch {
    return false;
  }
}

function buildReminderDate(dateKey: string, hour: number): Date | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateKey);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const triggerDate = new Date(year, month - 1, day, hour, 0, 0, 0);
  if (Number.isNaN(triggerDate.getTime()) || triggerDate.getTime() <= Date.now()) {
    return null;
  }
  return triggerDate;
}

let syncInFlight: Promise<void> | null = null;
let syncPending = false;
let pendingRepo: DebtRepository | null = null;

async function runSyncDueDateNotifications(repo: DebtRepository): Promise<void> {
  try {
    ensureNotificationHandler();
    await Notifications.cancelAllScheduledNotificationsAsync();

    const settings = await repo.getSettings();
    if (!settings.notificationsEnabled) return;

    const granted = await ensureNotificationPermissions();
    if (!granted) return;

    const customers = await repo.listCustomers({ filter: 'active_debt' });
    for (const customer of customers) {
      if (!customer.dueDate || customer.balance <= 0) continue;
      const triggerDate = buildReminderDate(customer.dueDate, settings.reminderHour);
      if (!triggerDate) continue;

      await Notifications.scheduleNotificationAsync({
        content: {
          title: `Đến hạn thu nợ: ${customer.name}`,
          body: `Số tiền đang nợ: ${formatVnd(customer.balance)}`,
          data: { customerId: customer.id },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: triggerDate,
          channelId: Platform.OS === 'android' ? DUE_CHANNEL_ID : undefined,
        },
      });
    }
  } catch {
    // Never crash the app if local notifications are unavailable on device/Expo Go
  }
}

export async function syncDueDateNotifications(repo: DebtRepository): Promise<void> {
  pendingRepo = repo;
  if (syncInFlight) {
    syncPending = true;
    return syncInFlight;
  }

  syncInFlight = (async () => {
    do {
      syncPending = false;
      const target = pendingRepo;
      if (target) {
        await runSyncDueDateNotifications(target);
      }
    } while (syncPending);
    syncInFlight = null;
  })();

  return syncInFlight;
}
