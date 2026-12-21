import { useEffect, useState } from 'react';
import { Pedometer } from 'expo-sensors';

export type StepsStatus = 'loading' | 'ok' | 'denied' | 'unavailable';

// Today's real step count from the phone's motion sensor, updating live while the app is open.
export function useTodaySteps(enabled: boolean, onSteps: (n: number) => void) {
  const [status, setStatus] = useState<StepsStatus>('loading');
  useEffect(() => {
    if (!enabled) return;
    let sub: { remove: () => void } | null = null;
    let cancelled = false;
    (async () => {
      try {
        if (!(await Pedometer.isAvailableAsync())) return setStatus('unavailable');
        const perm = await Pedometer.requestPermissionsAsync();
        if (!perm.granted) return setStatus('denied');
        const start = new Date();
        start.setHours(0, 0, 0, 0);
        const { steps: base } = await Pedometer.getStepCountAsync(start, new Date());
        if (cancelled) return;
        onSteps(base);
        setStatus('ok');
        // watchStepCount reports steps since the subscription started.
        sub = Pedometer.watchStepCount(({ steps }) => onSteps(base + steps));
      } catch {
        if (!cancelled) setStatus('unavailable');
      }
    })();
    return () => {
      cancelled = true;
      sub?.remove();
    };
  }, [enabled, onSteps]);
  return status;
}

// Steps walked since this screen opened (used on the walk-to-the-TV screen).
export function useStepsSince(enabled: boolean) {
  const [walked, setWalked] = useState(0);
  useEffect(() => {
    if (!enabled) return;
    let sub: { remove: () => void } | null = null;
    Pedometer.requestPermissionsAsync()
      .then((p) => {
        if (p.granted) sub = Pedometer.watchStepCount(({ steps }) => setWalked(steps));
      })
      .catch(() => {});
    return () => sub?.remove();
  }, [enabled]);
  return walked;
}
