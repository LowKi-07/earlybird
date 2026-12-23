import { Platform } from 'react-native';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import * as Location from 'expo-location';
import * as Notifications from 'expo-notifications';
import * as TaskManager from 'expo-task-manager';
import type { Place } from './geo';
import { load, save } from './storage';

// Office check-in while Earlybird is closed (geofencing). iOS watches the office zone itself and wakes the
// app for a moment when you walk in; the app saves the time, and the check-in is counted the next time
// Earlybird opens. Needs the real iPhone app (built with Xcode) and location access set to "Always";
// Expo Go can't run background location, so there it does nothing and the in-app check-in is used.

const TASK = 'earlybird-office-geofence';
const ARRIVED_KEY = 'earlybird.arrivedAt';
export type Arrival = { day: string; at: number };

const localDay = (t = Date.now()) => {
  const d = new Date(t);
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};

const canRun = Platform.OS === 'ios' && Constants.executionEnvironment !== ExecutionEnvironment.StoreClient;

// Must be defined at startup (imported from App.tsx), so iOS can run it with the app closed.
if (canRun) {
  TaskManager.defineTask<{ eventType: Location.GeofencingEventType }>(TASK, async ({ data, error }) => {
    if (error || !data) return;
    if (data.eventType !== Location.GeofencingEventType.Enter) return;
    const prev = await load<Arrival>(ARRIVED_KEY);
    if (prev?.day === localDay()) return; // first arrival of the day counts
    await save(ARRIVED_KEY, { day: localDay(), at: Date.now() });
    await Notifications.scheduleNotificationAsync({
      content: { title: 'Checked in', body: 'You reached your Arrive spot. Open Earlybird to collect your points.', sound: true, data: { route: 'arriveDone' } },
      trigger: null,
    }).catch(() => {});
  });
}

export const backgroundCheckInSupported = () => canRun;

// Start (or restart) watching the office zone. Asks for "Always" location access. Returns false if it
// can't run here or access was not given.
export async function startOfficeWatch(office: Place, radiusM: number): Promise<boolean> {
  if (!canRun) return false;
  try {
    const fg = await Location.requestForegroundPermissionsAsync();
    if (fg.status !== 'granted') return false;
    const bg = await Location.requestBackgroundPermissionsAsync();
    if (bg.status !== 'granted') return false;
    if (await Location.hasStartedGeofencingAsync(TASK)) await Location.stopGeofencingAsync(TASK);
    // iOS needs a zone of at least about 100 m to be reliable.
    await Location.startGeofencingAsync(TASK, [
      { identifier: 'office', latitude: office.lat, longitude: office.lng, radius: Math.max(radiusM, 100), notifyOnEnter: true, notifyOnExit: false },
    ]);
    return true;
  } catch {
    return false;
  }
}

export async function stopOfficeWatch() {
  if (!canRun) return;
  try {
    if (await Location.hasStartedGeofencingAsync(TASK)) await Location.stopGeofencingAsync(TASK);
  } catch {}
}

// Today's background arrival, if any (read and then left in place; proving the mission is idempotent).
export async function todaysArrival(): Promise<Arrival | null> {
  const a = await load<Arrival>(ARRIVED_KEY);
  return a && a.day === localDay() ? a : null;
}
