import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';

// Local notifications stand in for alarms in Expo Go. Each carries the screen to open when tapped.
export type NotifyRoute = 'wakeRing' | 'arriveLate' | 'stepsNudge';

const native = Platform.OS !== 'web';

export function setupNotifications() {
  if (!native) return;
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

export async function askNotifications(): Promise<boolean> {
  if (!native) return false;
  const current = await Notifications.getPermissionsAsync();
  if (current.granted) return true;
  const asked = await Notifications.requestPermissionsAsync();
  return asked.granted;
}

async function cancelPrefix(prefix: string) {
  const all = await Notifications.getAllScheduledNotificationsAsync();
  await Promise.all(all.filter((n) => n.identifier.startsWith(prefix)).map((n) => Notifications.cancelScheduledNotificationAsync(n.identifier)));
}

// Next time the clock shows hh:mm (today if still ahead, else tomorrow).
export function nextAt(hour: number, minute: number, from = new Date()) {
  const d = new Date(from);
  d.setHours(hour, minute, 0, 0);
  if (d.getTime() <= from.getTime()) d.setDate(d.getDate() + 1);
  return d;
}

async function at(id: string, date: Date, title: string, body: string, route: NotifyRoute) {
  await Notifications.scheduleNotificationAsync({
    identifier: id,
    content: { title, body, sound: true, data: { route } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date },
  });
}

// Wake: one notification at the wake time, then a nag every minute for 5 minutes, like an alarm that keeps ringing.
export async function scheduleWake(hour: number, minute: number) {
  if (!native) return;
  await cancelPrefix('wake');
  const first = nextAt(hour, minute);
  for (let i = 0; i <= 5; i++) {
    const d = new Date(first.getTime() + i * 60000);
    await at(`wake-${i}`, d, i === 0 ? 'Good morning' : 'Alarm still ringing', 'Walk to your TV and scan it to stop the alarm.', 'wakeRing');
  }
}

export async function cancelWake() {
  if (native) await cancelPrefix('wake');
}

export async function scheduleArriveDeadline(hour: number, minute: number, place: string) {
  if (!native) return;
  await cancelPrefix('arrive');
  await at('arrive-0', nextAt(hour, minute), `You're not at ${place} yet`, 'Open Earlybird to check in.', 'arriveLate');
}

export async function cancelArrive() {
  if (native) await cancelPrefix('arrive');
}

export async function scheduleMoveNudge() {
  if (!native) return;
  await cancelPrefix('move');
  await at('move-0', nextAt(20, 0), 'One hour left', 'Check your steps. A short walk finishes your Move mission.', 'stepsNudge');
}

export async function cancelMove() {
  if (native) await cancelPrefix('move');
}

export function onNotificationTap(go: (route: NotifyRoute) => void) {
  if (!native) return () => {};
  const last = Notifications.getLastNotificationResponse();
  const route = last?.notification.request.content.data?.route as NotifyRoute | undefined;
  if (route) setTimeout(() => go(route), 0);
  const sub = Notifications.addNotificationResponseReceivedListener((r) => {
    const rt = r.notification.request.content.data?.route as NotifyRoute | undefined;
    if (rt) go(rt);
  });
  return () => sub.remove();
}
