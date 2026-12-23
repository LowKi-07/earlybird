import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

// Earlybird's own AlarmKit bridge (modules/earlybird-alarm/ios). It only exists in the real iPhone app
// built with Xcode; in Expo Go and on the web it is missing and every call is a harmless no-op.
type Native = {
  isAvailable(): boolean;
  requestAuthorization(): Promise<string>;
  schedule(id: string, epochSeconds: number, title: string, buttonLabel: string): Promise<boolean>;
  cancel(id: string): boolean;
  stop(id: string): boolean;
  takeOpenedBy(): string | null;
};

const native = Platform.OS === 'ios' ? requireOptionalNativeModule<Native>('EarlybirdAlarm') : null;

export const alarmKitAvailable = (): boolean => {
  try {
    return !!native?.isAvailable();
  } catch {
    return false;
  }
};

export async function requestAlarmKit(): Promise<string> {
  if (!alarmKitAvailable()) return 'unavailable';
  return native!.requestAuthorization().catch(() => 'denied');
}

export async function scheduleAlarm(id: string, at: Date, title: string, buttonLabel: string): Promise<boolean> {
  if (!alarmKitAvailable()) return false;
  return native!.schedule(id, at.getTime() / 1000, title, buttonLabel).catch(() => false);
}

export function cancelAlarm(id: string): void {
  if (!alarmKitAvailable()) return;
  try {
    native!.stop(id);
  } catch {}
  try {
    native!.cancel(id);
  } catch {}
}

export function takeOpenedBy(): string | null {
  if (!alarmKitAvailable()) return null;
  try {
    return native!.takeOpenedBy();
  } catch {
    return null;
  }
}
