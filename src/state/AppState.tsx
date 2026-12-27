import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { MISSIONS, MissionKind, PERFECT_DAY_BONUS, START_POINTS, START_STEPS, STREAK_DAYS, streakBonus } from '../data/mock';
import { load, save } from '../device/storage';
import { Place } from '../device/geo';
import { stopOfficeWatch } from '../device/geofence';
import { cancelAllAlarms, cancelArrive, cancelMove, cancelWake, scheduleAlarms } from '../device/notify';
import { ScanTarget, targetPhrase, targetTitle, WakeAlarm } from '../data/wake';

export type RouteName =
  | 'today'
  | 'newMission'
  | 'configure'
  | 'missionSet'
  | 'progress'
  | 'rewards'
  | 'wakeQr'
  | 'wakeSetup'
  | 'wakeRing'
  | 'wakeHunt'
  | 'wakeScan'
  | 'wakeFound'
  | 'arriveSetup'
  | 'arriveActive'
  | 'arriveLate'
  | 'arriveDone'
  | 'stepsActive'
  | 'stepsNudge'
  | 'stepsDone'
  | 'taskDue'
  | 'taskProof'
  | 'taskDone';

export type Earned = { base: number; streak: number; perfect: number; total: number; factor?: number };
export type Proof = { at: number; photo?: string; note?: string };
export type Clock = { h: number; m: number };

// Web (the phone preview link) can't use the phone's sensors, so it always runs the demo.
export const CAN_GO_LIVE = Platform.OS !== 'web';

type Saved = {
  demo: boolean;
  office: Place | null;
  arriveBy: Clock;
  checkInRadius: number;
  wakeTime: Clock; // older single-alarm setup; kept so saved data still loads (see alarms)
  wakeArmedAt: number | null; // older single-alarm setup
  alarms: WakeAlarm[]; // the wake-up alarms, each with its own on/off switch
  target: ScanTarget | null; // what you scan at home to stop them (TV, door, pet…)
  wakeStoppedDay: string | null; // the day the alarm was stopped with the emergency stop (no points)
  wakeStoppedAt: number | null; // when it was last stopped that way; an alarm that rang after this still needs proving
  tvPhoto: string | null; // small base64 JPEG of the wake spot
  wakeCode: string; // printed QR backup
  day: string; // today's progress below resets when the date changes
  points: number;
  proved: Record<MissionKind, boolean>;
  lastEarned: Partial<Record<MissionKind, Earned>>;
  proofs: Partial<Record<MissionKind, Proof>>;
  redeemed: string[];
};

type AppState = Saved & {
  // Derived from alarms/target so the screens can stay simple:
  // wakeTime = the next alarm to ring, wakeArmedAt = set when any alarm is on, tvPhoto = the target's photo.
  targetName: string; // "TV", "Bruno"
  targetPhrase: string; // "your TV", "Bruno"
  ready: boolean;
  live: boolean; // real sensors in use
  route: RouteName;
  depth: number;
  go: (r: RouteName) => void;
  replace: (r: RouteName) => void;
  back: () => void;
  goHome: () => void;

  streak: number;
  prove: (id: MissionKind, opts?: { factor?: number; proof?: Omit<Proof, 'at'> }) => void;
  steps: number;
  setSteps: (n: number) => void;
  draftKind: MissionKind;
  setDraftKind: (k: MissionKind) => void;
  redeem: (id: string, cost: number) => void;
  update: (patch: Partial<Saved>) => void;
  setDemo: (demo: boolean) => void;
  resetPrototype: () => void;
  stopAlarm: () => void;
  resetApp: () => void;
};

const Ctx = createContext<AppState | null>(null);
const KEY = 'earlybird.v1';

// Local calendar date (not UTC), so the day rolls over at local midnight.
const today = () => {
  const d = new Date();
  return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;
};
const NONE: Record<MissionKind, boolean> = { wake: false, arrive: false, move: false, do: false };
// The demo opens with the wake-up already proved, as in the design.
const startProved = (demo: boolean) => (demo ? { ...NONE, wake: true } : { ...NONE });
const randomCode = () => Math.random().toString(36).slice(2, 10);

const fresh = (demo: boolean): Saved => ({
  demo,
  office: null,
  arriveBy: { h: 9, m: 30 },
  checkInRadius: 100,
  wakeTime: { h: 7, m: 0 },
  wakeArmedAt: null,
  alarms: [],
  target: null,
  wakeStoppedDay: null,
  wakeStoppedAt: null,
  tvPhoto: null,
  wakeCode: randomCode(),
  day: today(),
  points: START_POINTS,
  proved: startProved(demo),
  lastEarned: {},
  proofs: {},
  redeemed: [],
});

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [stack, setStack] = useState<RouteName[]>(['today']);
  const [saved, setSaved] = useState<Saved>(() => fresh(!CAN_GO_LIVE));
  const [ready, setReady] = useState(!CAN_GO_LIVE);
  const [steps, setSteps] = useState(START_STEPS);
  const [draftKind, setDraftKind] = useState<MissionKind>('move');
  const hydrated = useRef(!CAN_GO_LIVE);

  // Load what the phone remembers; start a new day's missions if the date changed.
  useEffect(() => {
    if (!CAN_GO_LIVE) return;
    load<Saved>(KEY).then((s) => {
      if (s) {
        const merged = { ...fresh(s.demo), ...s };
        // Saved before alarms became a list: turn the single alarm and TV photo into the new shape.
        if (!s.alarms) merged.alarms = s.wakeArmedAt ? [{ id: 'first', h: s.wakeTime.h, m: s.wakeTime.m, on: true, armedAt: s.wakeArmedAt }] : [];
        if (!s.target && s.tvPhoto) merged.target = { kind: 'tv', name: 'TV', photo: s.tvPhoto };
        if (merged.day !== today()) {
          Object.assign(merged, { day: today(), proved: startProved(merged.demo), lastEarned: {}, proofs: {} });
        }
        setSaved(merged);
        if (!merged.demo) setSteps(0);
      } else {
        setSteps(0);
      }
      hydrated.current = true;
      setReady(true);
    });
  }, []);

  useEffect(() => {
    if (CAN_GO_LIVE && hydrated.current) save(KEY, saved);
  }, [saved]);

  const update = useCallback((patch: Partial<Saved>) => setSaved((s) => ({ ...s, ...patch })), []);

  const go = useCallback((r: RouteName) => setStack((s) => [...s, r]), []);
  const replace = useCallback((r: RouteName) => setStack((s) => [...s.slice(0, -1), r]), []);
  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);
  const goHome = useCallback(() => setStack(['today']), []);

  // Proving a mission earns base + streak bonus (scaled by `factor`, e.g. 0.5 when late), plus a
  // perfect-day bonus if it was the last one. Replaying a proved mission doesn't pay out twice.
  const prove = useCallback((id: MissionKind, opts: { factor?: number; proof?: Omit<Proof, 'at'> } = {}) => {
    setSaved((s) => {
      const factor = opts.factor ?? 1;
      const base = Math.round(MISSIONS.find((m) => m.id === id)!.base * factor);
      const others = MISSIONS.filter((m) => m.id !== id).every((m) => s.proved[m.id]);
      const streak = streakBonus(base);
      if (s.proved[id]) {
        // Already proved today (e.g. a second test alarm): no new points, but record when, so that alarm counts as done.
        const proofs = { ...s.proofs, [id]: { ...s.proofs[id], at: Date.now(), ...opts.proof } };
        if (s.lastEarned[id]) return { ...s, proofs };
        return { ...s, proofs, lastEarned: { ...s.lastEarned, [id]: { base, streak, perfect: 0, total: base + streak } } };
      }
      const perfect = others && factor > 0 ? PERFECT_DAY_BONUS : 0;
      const earned: Earned = { base, streak, perfect, total: base + streak + perfect, factor };
      return {
        ...s,
        points: s.points + earned.total,
        proved: { ...s.proved, [id]: true },
        lastEarned: { ...s.lastEarned, [id]: earned },
        proofs: { ...s.proofs, [id]: { at: Date.now(), ...opts.proof } },
      };
    });
    if (id === 'wake') cancelWake();
    if (id === 'arrive') cancelArrive();
    if (id === 'move') cancelMove();
  }, []);

  const redeem = useCallback((id: string, cost: number) => {
    setSaved((s) => (s.points < cost || s.redeemed.includes(id) ? s : { ...s, points: s.points - cost, redeemed: [...s.redeemed, id] }));
  }, []);

  const setDemo = useCallback((demo: boolean) => {
    setSaved((s) => ({ ...s, demo, proved: startProved(demo), lastEarned: {}, proofs: {} }));
    setSteps(demo ? START_STEPS : 0);
    setStack(['today']);
  }, []);

  // Clears today's progress and points; keeps the office, TV photo and alarm times.
  const resetPrototype = useCallback(() => {
    setSaved((s) => ({ ...s, points: START_POINTS, proved: startProved(s.demo), lastEarned: {}, proofs: {}, redeemed: [] }));
    setSteps(saved.demo ? START_STEPS : 0);
    setStack(['today']);
  }, [saved.demo]);

  // Emergency stop: silences today's alarm without points and keeps tomorrow's alarm set.
  const stopAlarm = useCallback(() => {
    setSaved((s) => {
      cancelWake()
        .then(() => scheduleAlarms(s.alarms, targetPhrase(s.target)))
        .catch(() => {});
      return { ...s, wakeStoppedDay: today(), wakeStoppedAt: Date.now() };
    });
    setStack(['today']);
  }, []);

  // Full reset: cancels every alarm and reminder and forgets the setup (TV photo, office, alarm time) and points.
  const resetApp = useCallback(() => {
    cancelAllAlarms().catch(() => {});
    stopOfficeWatch().catch(() => {});
    setSaved((s) => fresh(s.demo));
    setSteps(saved.demo ? START_STEPS : 0);
    setStack(['today']);
  }, [saved.demo]);

  const value = useMemo<AppState>(
    () => ({
      ...saved,
      ...derivedWake(saved),
      ready,
      live: CAN_GO_LIVE && !saved.demo,
      route: stack[stack.length - 1],
      depth: stack.length,
      go,
      replace,
      back,
      goHome,
      streak: STREAK_DAYS,
      prove,
      steps,
      setSteps,
      draftKind,
      setDraftKind,
      redeem,
      update,
      setDemo,
      resetPrototype,
      stopAlarm,
      resetApp,
    }),
    [saved, ready, stack, go, replace, back, goHome, prove, steps, draftKind, redeem, update, setDemo, resetPrototype, stopAlarm, resetApp],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

// The next alarm to ring (or the first one), whether any is on, and the target's photo and name.
function derivedWake(s: Saved) {
  const on = s.alarms.filter((a) => a.on);
  const now = new Date();
  const mins = now.getHours() * 60 + now.getMinutes();
  const until = (a: WakeAlarm) => (a.h * 60 + a.m - mins + 1440) % 1440 || 1440;
  const next = [...on].sort((a, b) => until(a) - until(b))[0] ?? s.alarms[0];
  return {
    wakeTime: next ? { h: next.h, m: next.m } : s.wakeTime,
    wakeArmedAt: on.length ? Math.max(...on.map((a) => a.armedAt)) : null,
    tvPhoto: s.target?.photo ?? null,
    targetName: targetTitle(s.target),
    targetPhrase: targetPhrase(s.target),
  };
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppStateProvider');
  return v;
}

export const fmtClock = ({ h, m }: Clock) => `${((h + 11) % 12) + 1}:${String(m).padStart(2, '0')}`;
export const meridiem = ({ h }: Clock) => (h < 12 ? 'AM' : 'PM');
export const addMinutes = ({ h, m }: Clock, d: number): Clock => {
  const t = (((h * 60 + m + d) % 1440) + 1440) % 1440;
  return { h: Math.floor(t / 60), m: t % 60 };
};
export const fmtTime = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
