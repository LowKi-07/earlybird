import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { MISSIONS, MissionKind, PERFECT_DAY_BONUS, START_POINTS, START_STEPS, STREAK_DAYS, streakBonus } from '../data/mock';
import { load, save } from '../device/storage';
import { Place } from '../device/geo';
import { startOfficeWatch, stopOfficeWatch } from '../device/geofence';
import { cancelAllAlarms, cancelArrive, cancelMove, cancelWake, scheduleAlarms, scheduleArriveDeadline } from '../device/notify';
import { ArriveMission, ArriveRecent, newMissionId, pickToday, PlaceKind, runsOn, WEEKDAYS } from '../data/arrive';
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
  | 'arriveList'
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
  arriveMissions: ArriveMission[]; // every Arrive mission (office, gym…)
  arriveRecent: ArriveRecent[]; // one-time missions whose day has passed
  activeArriveId: string | null; // the mission office/arriveBy/checkInRadius below describe
  // The active Arrive mission, copied here so the map, check-in and reminders work on one at a time.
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

// What the "Add a place" sheet hands to the map screen.
export type ArriveDraft = { id?: string; kind: PlaceKind; name: string; place: Place | null; days: number[] };

type AppState = Saved & {
  arriveDraft: ArriveDraft | null;
  setArriveDraft: (d: ArriveDraft | null) => void;
  selectArrive: (id: string) => void;
  saveArrive: () => ArriveMission | null; // saves the draft with the map screen's pin, time and zone
  toggleArrive: (id: string) => void;
  deleteArrive: (id: string) => void;
  againArrive: (recentId: string) => void;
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

// Demo places, so the web preview shows a filled-in list.
const DEMO_ARRIVE: ArriveMission[] = [
  { id: 'demo-office', kind: 'office', name: 'Work', place: { lat: 12.9698, lng: 77.75, label: 'Whitefield, Bengaluru' }, arriveBy: { h: 9, m: 30 }, radius: 100, days: WEEKDAYS, on: true, day: '' },
  { id: 'demo-gym', kind: 'gym', name: 'Gym', place: { lat: 12.975, lng: 77.735, label: 'ITPL Main Rd, Bengaluru' }, arriveBy: { h: 19, m: 0 }, radius: 100, days: [1, 3, 5], on: true, day: '' },
];
const DEMO_RECENT: ArriveRecent[] = [
  { id: 'demo-airport', kind: 'other', name: 'Airport', place: { lat: 13.1986, lng: 77.7066, label: 'Kempegowda Airport' }, arriveBy: { h: 6, m: 15 }, radius: 200, day: '2026-12-28', result: 'checked' },
];

// Points the office/arriveBy/checkInRadius copy at one mission (or clears it).
function withActive<T extends Saved>(s: T, m: ArriveMission | null): T {
  if (!m) return { ...s, activeArriveId: null, office: null };
  return { ...s, activeArriveId: m.id, office: { ...m.place, label: m.name }, arriveBy: m.arriveBy, checkInRadius: m.radius };
}

// New day: one-time missions from earlier days move to Recent, and today's mission becomes the active one.
function rollArrive(s: Saved): Saved {
  const now = today();
  const gone = s.arriveMissions.filter((m) => m.days.length === 0 && m.day !== now);
  if (!gone.length && s.activeArriveId && s.arriveMissions.some((m) => m.id === s.activeArriveId && runsOn(m))) return s;
  const recent: ArriveRecent[] = gone.map((m) => ({
    id: m.id, kind: m.kind, name: m.name, place: m.place, arriveBy: m.arriveBy, radius: m.radius, day: m.day,
    result: m.done?.day === m.day ? m.done.result : 'missed',
  }));
  const missions = s.arriveMissions.filter((m) => !gone.includes(m));
  return withActive({ ...s, arriveMissions: missions, arriveRecent: [...recent, ...s.arriveRecent].slice(0, 8) }, pickToday(missions));
}

const fresh = (demo: boolean): Saved => ({
  demo,
  arriveMissions: demo ? DEMO_ARRIVE : [],
  arriveRecent: demo ? DEMO_RECENT : [],
  activeArriveId: demo ? 'demo-office' : null,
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
  const [arriveDraft, setArriveDraft] = useState<ArriveDraft | null>(null);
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
        // Saved before Arrive had a list: the one office becomes an every-day mission.
        if (!s.arriveMissions) {
          merged.arriveMissions = s.office
            ? [{ id: newMissionId(), kind: 'office', name: s.office.label, place: s.office, arriveBy: s.arriveBy ?? { h: 9, m: 30 }, radius: s.checkInRadius ?? 100, days: [0, 1, 2, 3, 4, 5, 6], on: true, day: today() }]
            : [];
          merged.arriveRecent = [];
          merged.activeArriveId = merged.arriveMissions[0]?.id ?? null;
        }
        Object.assign(merged, rollArrive(merged));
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
      if (id === 'arrive' && s.activeArriveId) {
        const result = factor >= 1 ? 'checked' : factor > 0 ? 'late' : 'missed';
        s = { ...s, arriveMissions: s.arriveMissions.map((m) => (m.id === s.activeArriveId ? { ...m, done: { day: today(), result } } : m)) };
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

  // ── Arrive missions ──
  const selectArrive = useCallback((id: string) => {
    setSaved((s) => withActive(s, s.arriveMissions.find((m) => m.id === id) ?? null));
  }, []);

  // Saves the draft from "Add a place" with the pin, time and zone chosen on the map (office/arriveBy/checkInRadius).
  const saveArrive = useCallback((): ArriveMission | null => {
    const d = arriveDraft;
    const pin = saved.office;
    if (!pin) return null;
    // A draft from "Add a place" is a new mission unless it names one to edit; without a draft, the active one is being edited.
    const old = d ? (d.id ? saved.arriveMissions.find((m) => m.id === d.id) : undefined) : saved.arriveMissions.find((m) => m.id === saved.activeArriveId);
    const m: ArriveMission = {
      id: old?.id ?? newMissionId(),
      kind: d?.kind ?? old?.kind ?? 'office',
      name: (d?.name || old?.name || pin.label).trim(),
      // The pin's label is the mission name until it is moved, then the spot's own name.
      place: { lat: pin.lat, lng: pin.lng, label: pin.label !== (d?.name || old?.name) ? pin.label : d?.place ? [d.place.label, (d.place as { sub?: string }).sub].filter(Boolean).join(', ') : old?.place.label ?? pin.label },
      arriveBy: saved.arriveBy,
      radius: saved.checkInRadius,
      days: d ? d.days : old?.days ?? WEEKDAYS,
      on: true,
      day: today(),
    };
    setSaved((s) => {
      const exists = s.arriveMissions.some((x) => x.id === m.id);
      const list = exists ? s.arriveMissions.map((x) => (x.id === m.id ? { ...x, ...m, done: x.done } : x)) : [...s.arriveMissions, m];
      return withActive({ ...s, arriveMissions: list }, m);
    });
    setArriveDraft(null);
    return m;
  }, [arriveDraft, saved.office, saved.arriveBy, saved.checkInRadius, saved.arriveMissions, saved.activeArriveId]);

  const toggleArrive = useCallback((id: string) => {
    setSaved((s) => {
      const list = s.arriveMissions.map((m) => (m.id === id ? { ...m, on: !m.on, day: m.days.length ? m.day : today() } : m));
      const active = list.find((m) => m.id === s.activeArriveId);
      return withActive({ ...s, arriveMissions: list }, active && active.on ? active : pickToday(list));
    });
  }, []);

  const deleteArrive = useCallback((id: string) => {
    setSaved((s) => {
      const list = s.arriveMissions.filter((m) => m.id !== id);
      const active = list.find((m) => m.id === s.activeArriveId);
      return withActive({ ...s, arriveMissions: list }, active ?? pickToday(list));
    });
  }, []);

  // "Set again" on a recent one-time mission: the same place and time, for today.
  const againArrive = useCallback((recentId: string) => {
    setSaved((s) => {
      const r = s.arriveRecent.find((x) => x.id === recentId);
      if (!r) return s;
      const m: ArriveMission = { id: newMissionId(), kind: r.kind, name: r.name, place: r.place, arriveBy: r.arriveBy, radius: r.radius, days: [], on: true, day: today() };
      return withActive({ ...s, arriveMissions: [...s.arriveMissions, m], arriveRecent: s.arriveRecent.filter((x) => x.id !== recentId) }, m);
    });
  }, []);

  // Keep the deadline reminder and the background check-in zone on today's active mission.
  const live = CAN_GO_LIVE && !saved.demo;
  const active = saved.arriveMissions.find((m) => m.id === saved.activeArriveId) ?? null;
  const activeToday = !!active && runsOn(active);
  useEffect(() => {
    if (!ready || !live) return;
    if (!active || !activeToday || saved.proved.arrive) {
      cancelArrive().catch(() => {});
      if (!active) stopOfficeWatch().catch(() => {});
      return;
    }
    const due = new Date();
    due.setHours(active.arriveBy.h, active.arriveBy.m, 0, 0);
    if (due.getTime() > Date.now()) scheduleArriveDeadline(active.arriveBy.h, active.arriveBy.m, active.name).catch(() => {});
    else cancelArrive().catch(() => {});
    startOfficeWatch({ ...active.place, label: active.name }, active.radius).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ready, live, active?.id, active?.place.lat, active?.place.lng, active?.arriveBy.h, active?.arriveBy.m, active?.radius, activeToday, saved.proved.arrive]);

  const redeem = useCallback((id: string, cost: number) => {
    setSaved((s) => (s.points < cost || s.redeemed.includes(id) ? s : { ...s, points: s.points - cost, redeemed: [...s.redeemed, id] }));
  }, []);

  const setDemo = useCallback((demo: boolean) => {
    setSaved((s) => {
      const base = { ...s, demo, proved: startProved(demo), lastEarned: {}, proofs: {} };
      // The demo brings its own sample places; leaving it restores an empty list only if the sample was all there was.
      if (demo) return { ...base, arriveMissions: DEMO_ARRIVE, arriveRecent: DEMO_RECENT, activeArriveId: 'demo-office', office: null };
      const mine = s.arriveMissions.filter((m) => !m.id.startsWith('demo-'));
      return withActive({ ...base, arriveMissions: mine, arriveRecent: s.arriveRecent.filter((r) => !r.id.startsWith('demo-')) }, pickToday(mine));
    });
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
      live,
      arriveDraft,
      setArriveDraft,
      selectArrive,
      saveArrive,
      toggleArrive,
      deleteArrive,
      againArrive,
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
    [saved, ready, live, stack, go, replace, back, goHome, prove, steps, draftKind, redeem, update, setDemo, resetPrototype, stopAlarm, resetApp, arriveDraft, selectArrive, saveArrive, toggleArrive, deleteArrive, againArrive],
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
// A length of time in words: "45 min", "1 hr", "1 hr 10 min".
export const fmtMinutes = (mins: number) => {
  const n = Math.max(0, Math.round(mins));
  if (n < 60) return `${n} min`;
  const h = Math.floor(n / 60);
  const m = n % 60;
  return m ? `${h} hr ${m} min` : `${h} hr`;
};

export const fmtTime = (ms: number) => new Date(ms).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
