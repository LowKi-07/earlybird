import { Platform } from 'react-native';
import * as Notifications from 'expo-notifications';
import { uuid } from 'expo';
import { alarmKitAvailable, cancelAlarm, requestAlarmKit, scheduleAlarm } from '../../modules/earlybird-alarm/src';
import { load, save } from './storage';

// Local notifications stand in for alarms in Expo Go. Each carries the screen to open when tapped.
export type NotifyRoute = 'wakeRing' | 'arriveLate' | 'stepsNudge' | 'arriveDone';

const native = Platform.OS !== 'web';

export function setupNotifications() {
  if (!native) return;
  Notifications.setNotificationHandler({
    // While Earlybird is open it rings the wake alarm itself, so the wake notifications stay quiet.
    handleNotification: async (n) => {
      const wake = n.request.content.data?.route === 'wakeRing';
      return { shouldShowBanner: !wake, shouldShowList: true, shouldPlaySound: !wake, shouldSetBadge: false };
    },
  });
  if (Platform.OS === 'android') {
    Notifications.setNotificationChannelAsync(ALARM_CHANNEL, {
      name: 'Alarms',
      importance: Notifications.AndroidImportance.MAX,
      vibrationPattern: [0, 600, 400, 600],
      sound: 'default',
      bypassDnd: true,
    }).catch(() => {});
  }
}

const ALARM_CHANNEL = 'alarm';
// iOS keeps at most 64 pending notifications; the wake alarm uses 30 of them.
const WAKE_REPEATS = 30;
const WAKE_EVERY_S = 20;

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
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date, channelId: ALARM_CHANNEL },
  });
}

// Wake alarm, two ways:
// - In the real iPhone app (built with Xcode, iOS 26+): AlarmKit system alarms, which ring full screen over
//   other apps and on the lock screen like the Clock app. One at the wake time, then a follow-up every
//   3 minutes for half an hour, so pressing Stop and going back to sleep doesn't work: only the mission
//   (scan the TV) or the emergency stop cancels the rest.
// - In Expo Go: a notification at the wake time, then one every 20 seconds for 10 minutes. Expo Go can't
//   ring over other apps. Opening Earlybird rings for real either way.
// `skipToday` starts from tomorrow.
const ALARMKIT_KEY = 'earlybird.alarmkit';
const ALARMKIT_FOLLOWUPS = 10;
const ALARMKIT_EVERY_MIN = 3;
type KitAlarm = { id: string; at: number };

async function cancelKit() {
  const list = (await load<KitAlarm[]>(ALARMKIT_KEY)) ?? [];
  list.forEach((a) => cancelAlarm(a.id));
  await save(ALARMKIT_KEY, []);
}

// Silence the system alarm that is ringing now (Earlybird rings itself while it is open); later
// follow-ups stay scheduled until the mission is done.
export async function quietRingingAlarm() {
  const list = (await load<KitAlarm[]>(ALARMKIT_KEY)) ?? [];
  const now = Date.now();
  list.filter((a) => a.at <= now).forEach((a) => cancelAlarm(a.id));
  await save(ALARMKIT_KEY, list.filter((a) => a.at > now));
}

// When the latest system alarm went off, if one did in the last hour (and Earlybird hasn't silenced it yet).
export async function firedKitAlarmAt(): Promise<number | null> {
  if (!native) return null;
  const list = (await load<KitAlarm[]>(ALARMKIT_KEY)) ?? [];
  const now = Date.now();
  const fired = list.filter((a) => a.at <= now && now - a.at < 60 * 60000).map((a) => a.at);
  return fired.length ? Math.max(...fired) : null;
}

export const usesAlarmKit = alarmKitAvailable;

export async function scheduleWake(hour: number, minute: number, skipToday = false) {
  if (!native) return;
  await cancelPrefix('wake');
  await cancelKit();
  const from = new Date();
  if (skipToday) from.setHours(23, 59, 59, 0);
  const first = nextAt(hour, minute, from);
  if (alarmKitAvailable() && (await requestAlarmKit()) === 'authorized') {
    const list: KitAlarm[] = [];
    for (let i = 0; i < ALARMKIT_FOLLOWUPS; i++) {
      const at = new Date(first.getTime() + i * ALARMKIT_EVERY_MIN * 60000);
      const id = uuid.v4();
      if (await scheduleAlarm(id, at, i === 0 ? 'Wake up: find your TV' : 'Still ringing: scan your TV', 'Open Earlybird')) list.push({ id, at: at.getTime() });
    }
    await save(ALARMKIT_KEY, list);
    if (list.length) return;
  }
  for (let i = 0; i < WAKE_REPEATS; i++) {
    const d = new Date(first.getTime() + i * WAKE_EVERY_S * 1000);
    await at(`wake-${i}`, d, i === 0 ? 'Wake up' : 'Alarm still ringing', 'Open Earlybird and scan your TV to stop the alarm.', 'wakeRing');
  }
}

// The alarm repeats daily: if nothing is pending (it rang, or it was proved), set up the next one.
export async function ensureWake(hour: number, minute: number, provedToday: boolean) {
  if (!native) return;
  const kit = (await load<KitAlarm[]>(ALARMKIT_KEY)) ?? [];
  if (kit.some((a) => a.at > Date.now())) return;
  const all = await Notifications.getAllScheduledNotificationsAsync();
  if (all.some((n) => n.identifier.startsWith('wake'))) return;
  await scheduleWake(hour, minute, provedToday);
}

// Kill switch: cancel every Earlybird alarm and reminder.
export async function cancelAllAlarms() {
  if (!native) return;
  await cancelKit();
  await Notifications.cancelAllScheduledNotificationsAsync();
}

export async function cancelWake() {
  if (!native) return;
  await cancelPrefix('wake');
  await cancelKit();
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
