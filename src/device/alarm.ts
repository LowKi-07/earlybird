import { useEffect } from 'react';
import { Platform, Vibration } from 'react-native';
import * as Haptics from 'expo-haptics';
import { AudioPlayer, createAudioPlayer, setAudioModeAsync } from 'expo-audio';
import type { Clock } from '../state/AppState';

const native = Platform.OS !== 'web';
export const ALARM_WINDOW_MIN = 60; // keeps ringing in the app for up to an hour after the alarm time

let player: AudioPlayer | null = null;

// While `active`, ring like an alarm: a looping beep at full volume (even with the silent switch on),
// continuous vibration and a strong haptic every second. Expo Go can only do this while Earlybird is open;
// in other apps the repeating notifications take over (see scheduleAlarms).
export function useAlarmRinging(active: boolean) {
  useEffect(() => {
    if (!native || !active) return;
    setAudioModeAsync({ playsInSilentMode: true, interruptionMode: 'doNotMix', shouldPlayInBackground: false }).catch(() => {});
    if (!player) player = createAudioPlayer(require('../../assets/alarm.wav'));
    player.loop = true;
    player.volume = 1;
    player.seekTo(0).catch(() => {});
    player.play();
    Vibration.vibrate([0, 600, 400], true);
    const buzz = setInterval(() => {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
    }, 1000);
    return () => {
      clearInterval(buzz);
      Vibration.cancel();
      player?.pause();
    };
  }, [active]);
}

// The latest time the alarm clock showed `wake` (today, or yesterday if it's still earlier today).
export function lastOccurrence(wake: Clock, now = new Date()) {
  const d = new Date(now);
  d.setHours(wake.h, wake.m, 0, 0);
  if (d.getTime() > now.getTime()) d.setDate(d.getDate() - 1);
  return d.getTime();
}

// Is the alarm ringing right now? Only for an alarm time reached after it was set, and only for an hour.
export function alarmDue(wake: Clock, armedAt: number | null, now = new Date()) {
  if (!armedAt) return false;
  const at = lastOccurrence(wake, now);
  return at >= armedAt && now.getTime() - at < ALARM_WINDOW_MIN * 60000;
}
