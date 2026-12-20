import React, { createContext, useCallback, useContext, useMemo, useState } from 'react';
import {
  MISSIONS,
  MissionKind,
  PERFECT_DAY_BONUS,
  START_POINTS,
  START_STEPS,
  STREAK_DAYS,
  streakBonus,
} from '../data/mock';

export type RouteName =
  | 'today'
  | 'newMission'
  | 'configure'
  | 'missionSet'
  | 'progress'
  | 'rewards'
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

export type Earned = { base: number; streak: number; perfect: number; total: number };

type AppState = {
  // navigation
  route: RouteName;
  depth: number;
  go: (r: RouteName) => void;
  replace: (r: RouteName) => void;
  back: () => void;
  goHome: () => void;

  // mock data
  points: number;
  streak: number;
  proved: Record<MissionKind, boolean>;
  lastEarned: Partial<Record<MissionKind, Earned>>;
  prove: (id: MissionKind) => void;
  steps: number;
  setSteps: (n: number) => void;
  checkInRadius: number;
  setCheckInRadius: (m: number) => void;
  draftKind: MissionKind;
  setDraftKind: (k: MissionKind) => void;
  redeemed: string[];
  redeem: (id: string, cost: number) => void;
  resetPrototype: () => void;
};

const Ctx = createContext<AppState | null>(null);

const START_PROVED: Record<MissionKind, boolean> = { wake: true, arrive: false, move: false, do: false };

export function AppStateProvider({ children }: { children: React.ReactNode }) {
  const [stack, setStack] = useState<RouteName[]>(['today']);
  const [points, setPoints] = useState(START_POINTS);
  const [proved, setProved] = useState(START_PROVED);
  const [lastEarned, setLastEarned] = useState<Partial<Record<MissionKind, Earned>>>({});
  const [steps, setSteps] = useState(START_STEPS);
  const [checkInRadius, setCheckInRadius] = useState(100);
  const [draftKind, setDraftKind] = useState<MissionKind>('move');
  const [redeemed, setRedeemed] = useState<string[]>([]);

  const go = useCallback((r: RouteName) => setStack((s) => [...s, r]), []);
  const replace = useCallback((r: RouteName) => setStack((s) => [...s.slice(0, -1), r]), []);
  const back = useCallback(() => setStack((s) => (s.length > 1 ? s.slice(0, -1) : s)), []);
  const goHome = useCallback(() => setStack(['today']), []);

  // Proving a mission earns base + streak bonus, plus a perfect-day bonus if it was the last one.
  // Replaying an already-proved mission shows the same result without paying out twice.
  const prove = useCallback(
    (id: MissionKind) => {
      const base = MISSIONS.find((m) => m.id === id)!.base;
      const others = MISSIONS.filter((m) => m.id !== id).every((m) => proved[m.id]);
      const earned: Earned = { base, streak: streakBonus(base), perfect: others ? PERFECT_DAY_BONUS : 0, total: 0 };
      earned.total = earned.base + earned.streak + earned.perfect;
      if (!proved[id]) {
        setPoints((p) => p + earned.total);
        setProved((p) => ({ ...p, [id]: true }));
        setLastEarned((e) => ({ ...e, [id]: earned }));
      } else if (!lastEarned[id]) {
        setLastEarned((e) => ({ ...e, [id]: { ...earned, perfect: 0, total: base + earned.streak } }));
      }
    },
    [proved, lastEarned],
  );

  const redeem = useCallback(
    (id: string, cost: number) => {
      if (points < cost || redeemed.includes(id)) return;
      setPoints((p) => p - cost);
      setRedeemed((r) => [...r, id]);
    },
    [points, redeemed],
  );

  const resetPrototype = useCallback(() => {
    setPoints(START_POINTS);
    setProved(START_PROVED);
    setLastEarned({});
    setSteps(START_STEPS);
    setCheckInRadius(100);
    setRedeemed([]);
    setStack(['today']);
  }, []);

  const value = useMemo<AppState>(
    () => ({
      route: stack[stack.length - 1],
      depth: stack.length,
      go,
      replace,
      back,
      goHome,
      points,
      streak: STREAK_DAYS,
      proved,
      lastEarned,
      prove,
      steps,
      setSteps,
      checkInRadius,
      setCheckInRadius,
      draftKind,
      setDraftKind,
      redeemed,
      redeem,
      resetPrototype,
    }),
    [stack, go, replace, back, goHome, points, proved, lastEarned, prove, steps, checkInRadius, draftKind, redeemed, redeem, resetPrototype],
  );

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useApp() {
  const v = useContext(Ctx);
  if (!v) throw new Error('useApp must be used inside AppStateProvider');
  return v;
}
