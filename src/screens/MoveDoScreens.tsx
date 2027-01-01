import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Image, Pressable, StyleSheet, Text, View } from 'react-native';
import { fmtMinutes, fmtTime, useApp } from '../state/AppState';
import { colors, type } from '../theme';
import { fmt, STEP_GOAL } from '../data/mock';
import { Header, Screen, Spacer } from '../components/Screen';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { LaptopSlide } from '../components/Illustrations';
import { AlarmClock, Card, EarnedCard, Eyebrow, MissionTag, Pop, Ring, StatTile, Stats } from '../components/UI';
import { SimPill } from './ArriveScreens';
import { LiveCamera, LiveCameraHandle } from '../components/LiveCamera';
import { dataUri, shrink } from '../device/photo';
import { useTodaySteps } from '../device/steps';
import { askNotifications, scheduleMoveNudge } from '../device/notify';

// Live mode: today's real steps; proves the mission as soon as the goal is reached.
function useLiveMove(onDone: () => void) {
  const { live, setSteps, steps, proved } = useApp();
  const status = useTodaySteps(live, setSteps);
  useEffect(() => {
    if (live && status === 'ok' && steps >= STEP_GOAL && !proved.move) onDone();
  }, [live, status, steps, proved.move, onDone]);
  return status;
}

const STEP_HELP: Record<string, string> = {
  denied: 'Motion & Fitness access is off. Turn it on in Settings → Privacy → Motion & Fitness.',
  unavailable: 'This phone can’t count steps here.',
  loading: 'Reading your steps…',
};

// Count steps up to the goal while "walking", then prove the mission.
function useWalk(onDone: () => void) {
  const { steps, setSteps } = useApp();
  const [walking, setWalking] = useState(false);
  useEffect(() => {
    if (!walking) return;
    if (steps >= STEP_GOAL) {
      setWalking(false);
      onDone();
      return;
    }
    const t = setTimeout(() => setSteps(Math.min(STEP_GOAL, steps + 137)), 40);
    return () => clearTimeout(t);
  }, [walking, steps, setSteps, onDone]);
  return { walking, start: () => setWalking(true), steps };
}

const HOURS = [0.1, 0.55, 0.8, 0.3, 0.15, 0.4, 0.65, 0.2, 0.12, 0.35, 0.04, 0.04];

// ───────────────────────── Move · progress ─────────────────────────

export function StepsActiveScreen() {
  const { back, go, replace, prove, live } = useApp();
  const finish = useCallback(() => {
    prove('move');
    replace('stepsDone');
  }, [prove, replace]);
  const { walking, start, steps } = useWalk(finish);
  const status = useLiveMove(finish);
  const [reminder, setReminder] = useState(false);
  const left = STEP_GOAL - steps;
  const walkMin = Math.round(left / 100);

  return (
    <Screen gap={16}>
      <Header title="Walk 10,000 steps" dot={colors.move} onBack={back} />

      <Card style={{ borderRadius: 28, paddingVertical: 24, paddingHorizontal: 20, alignItems: 'center', gap: 14 }}>
        <Ring size={240} stroke={18} progress={steps / STEP_GOAL} color={colors.move} track={colors.moveSoft}>
          <Text style={{ fontSize: 52, fontWeight: '800', letterSpacing: -2, color: colors.ink, fontVariant: ['tabular-nums'] }}>{fmt(steps)}</Text>
          <Text style={{ fontSize: 14, color: colors.ink2 }}>of 10,000 steps</Text>
        </Ring>
        <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink }}>
          {live && status !== 'ok' ? STEP_HELP[status] : walking ? 'Walking… keep it up' : `${fmt(left)} to go · about a ${fmtMinutes(walkMin)} walk`}
        </Text>
        <Text style={[type.small, { color: colors.ink2, textAlign: 'center' }]}>Deadline 9:00 PM · rings at 8:00 PM if you're short</Text>
      </Card>

      {live ? null : (
      <Card style={{ gap: 12 }}>
        <Eyebrow color={colors.moveText}>Today by hour</Eyebrow>
        <View style={st.bars}>
          {HOURS.map((h, i) => (
            <View key={i} style={{ flex: 1, height: `${Math.round(h * 100)}%`, borderRadius: 4, backgroundColor: h >= 0.3 ? colors.move : colors.moveSoft }} />
          ))}
        </View>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
          {['7 AM', '12 PM', '6 PM'].map((t) => (
            <Text key={t} style={{ fontSize: 11, color: colors.ink2 }}>
              {t}
            </Text>
          ))}
        </View>
      </Card>
      )}

      <Spacer />
      {live ? (
        <>
          <Text style={[type.small, { color: colors.ink2, textAlign: 'center' }]}>Steps update live while Earlybird is open. +40 pts at 10,000.</Text>
          <Button
            label={reminder ? 'Reminder set for 8:00 PM' : 'Remind me at 8:00 PM'}
            icon="alarm"
            disabled={reminder}
            onPress={async () => {
              if (await askNotifications()) {
                await scheduleMoveNudge();
                setReminder(true);
              }
            }}
          />
        </>
      ) : (
        <>
          <View style={{ flexDirection: 'row', justifyContent: 'center' }}>
            <SimPill label="Skip to 8:00 PM" onPress={() => go('stepsNudge')} disabled={walking} dark={false} />
          </View>
          <Button label={walking ? 'Walking…' : 'Start a walk · +40 pts'} icon="walk" onPress={start} disabled={walking} />
        </>
      )}
    </Screen>
  );
}

// ───────────────────────── Move · evening nudge ─────────────────────────

export function StepsNudgeScreen() {
  const { replace, prove, live } = useApp();
  const finish = useCallback(() => {
    prove('move');
    replace('stepsDone');
  }, [prove, replace]);
  const { walking, start, steps } = useWalk(finish);
  useLiveMove(finish);
  const left = STEP_GOAL - steps;

  return (
    <Screen dark gap={16}>
      <MissionTag label="Move mission · 8:00 PM" />
      <View style={{ flex: 1, minHeight: 300, alignItems: 'center', justifyContent: 'center' }}>
        <Ring size={260} stroke={16} progress={steps / STEP_GOAL} color={colors.white} track="#262626">
          <Text style={{ fontSize: 56, fontWeight: '800', letterSpacing: -2.5, color: colors.white, fontVariant: ['tabular-nums'] }}>{fmt(left)}</Text>
          <Text style={{ fontSize: 14, color: colors.nightText3 }}>steps to go</Text>
        </Ring>
      </View>
      <View style={{ gap: 10 }}>
        <Text style={[type.hero, { color: colors.white }]}>{walking ? 'Quiet while you walk.' : 'One hour left.'}</Text>
        <Text style={[type.lead, { color: colors.nightText2 }]}>
          A {Math.round(left / 100)}-minute walk finishes it. This keeps ringing until you hit 10,000. It goes quiet while you're walking.
        </Text>
      </View>
      <Button
        label={live ? 'See my steps' : walking ? 'Walking…' : 'Start walking'}
        icon="walk"
        variant="inverse"
        onPress={live ? () => replace('stepsActive') : start}
        disabled={walking}
      />
      <Text style={{ textAlign: 'center', fontSize: 14, color: colors.nightText4 }}>Snooze isn't available on missions</Text>
    </Screen>
  );
}

// ───────────────────────── Move · goal reached ─────────────────────────

export function StepsDoneScreen() {
  const { goHome, lastEarned, live, proofs, steps } = useApp();
  const at = live && proofs.move ? fmtTime(proofs.move.at) : '8:41 PM';
  const earned = lastEarned.move ?? { base: 40, streak: 8, perfect: 0, total: 48 };
  return (
    <Screen gap={18}>
      <View style={{ flex: 1, minHeight: 330, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
        <Pop>
          <Ring size={220} stroke={16} progress={1} color={colors.success} track={colors.success} fill={colors.successSoft}>
            <Text style={{ fontSize: 46, fontWeight: '800', letterSpacing: -2, color: colors.ink, fontVariant: ['tabular-nums'] }}>10,000</Text>
            <Text style={{ fontSize: 14, color: colors.ink2 }}>steps</Text>
          </Ring>
        </Pop>
        <Text style={[type.display, { color: colors.ink, textAlign: 'center' }]}>Goal reached.</Text>
        <Text style={{ fontSize: 16, color: colors.ink2, textAlign: 'center' }}>{live ? `Reached at ${at}` : '8:41 PM · 19 minutes before the deadline'}</Text>
      </View>
      <EarnedCard earned={earned} what="moving" bg={colors.success} fg={colors.ink} />
      <Stats>
        {live ? <StatTile value={fmt(steps)} label="steps today" /> : <StatTile value="7.4 km" label="walked today" />}
        <StatTile value="5 days" label="step streak" />
      </Stats>
      <Button label="Back to Today" onPress={goHome} />
    </Screen>
  );
}

// ───────────────────────── Do · deadline ─────────────────────────

export function TaskDueScreen() {
  const { replace, goHome } = useApp();
  return (
    <Screen dark gap={16}>
      <MissionTag label="Do mission" />
      <AlarmClock time="6:00" meridiem="PM" />
      <View style={{ gap: 10 }}>
        <Text style={[type.hero, { color: colors.white }]}>Finish pitch deck.</Text>
        <Text style={[type.lead, { color: colors.nightText2 }]}>Time's up. Show it's done to stop this. Proof: a photo of the final slide.</Text>
        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.white }}>+50 pts when proved</Text>
      </View>
      <Button label="Prove it" icon="scan" variant="inverse" onPress={() => replace('taskProof')} />
      <Button label="Need 30 more minutes (1 left today)" variant="ghostDark" onPress={goHome} />
    </Screen>
  );
}

// ───────────────────────── Do · prove it ─────────────────────────

const TABS = ['Photo', 'Checklist', 'Focus timer'] as const;
const CHECKS = ['Title and agenda', 'Market and numbers', 'Ask and next steps', 'Sent to the team'];

export function TaskProofScreen() {
  const { replace, prove, live } = useApp();
  const cam = useRef<LiveCameraHandle>(null);
  const [busy, setBusy] = useState(false);
  const [tab, setTab] = useState<(typeof TABS)[number]>('Photo');
  const [ticks, setTicks] = useState<boolean[]>([true, true, false, false]);
  const [secs, setSecs] = useState(25 * 60);
  const [timing, setTiming] = useState(false);
  const [detected, setDetected] = useState(false);

  useEffect(() => {
    if (tab !== 'Photo') return;
    if (live) return setDetected(true);
    setDetected(false);
    const t = setTimeout(() => setDetected(true), 1100);
    return () => clearTimeout(t);
  }, [tab]);
  useEffect(() => {
    if (!timing || secs <= 0) return;
    // Demo speed: a 25-minute focus session passes in about 5 seconds. Live mode runs in real time.
    const t = setTimeout(() => setSecs((s) => Math.max(0, s - (live ? 1 : 30))), live ? 1000 : 100);
    return () => clearTimeout(t);
  }, [timing, secs, live]);

  const done = (photo?: string, note?: string) => {
    prove('do', { proof: { photo, note } });
    replace('taskDone');
  };

  const shoot = async () => {
    if (!live) return done(undefined, 'photo');
    setBusy(true);
    try {
      const uri = await cam.current?.takePhoto();
      if (uri) done(await shrink(uri, 600), 'photo');
    } finally {
      setBusy(false);
    }
  };
  const allTicked = ticks.every(Boolean);

  return (
    <Screen dark gap={16}>
      <Header title="Prove: Finish pitch deck" onBack={() => replace('taskDue')} dark />

      <View style={st.tabs}>
        {TABS.map((t) => (
          <Pressable key={t} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} style={[st.tab, tab === t && { backgroundColor: colors.white }]}>
            <Text style={{ fontSize: 14, fontWeight: tab === t ? '700' : '600', color: tab === t ? colors.ink : colors.nightText2 }}>{t}</Text>
          </Pressable>
        ))}
      </View>

      {tab === 'Photo' ? (
        <>
          <View style={st.viewfinder}>
            {live ? <LiveCamera ref={cam} style={StyleSheet.absoluteFill} /> : <LaptopSlide style={StyleSheet.absoluteFill} />}
            {(['tl', 'tr', 'bl', 'br'] as const).map((c) => (
              <View key={c} style={[st.corner, CORNER[c]]} />
            ))}
            <View style={st.detected}>
              <Icon name={detected ? 'check' : 'scan'} size={14} strokeWidth={3} color={detected ? colors.success : colors.white} />
              <Text style={{ fontSize: 13, fontWeight: '700', color: colors.white }}>{live ? 'Frame the finished work' : detected ? 'Slide detected' : 'Looking for the slide…'}</Text>
            </View>
          </View>
          <Text style={{ fontSize: 14, lineHeight: 20, color: colors.nightText2, textAlign: 'center' }}>
            Frame the finished work. Photos are checked on your phone and never posted.
          </Text>
          <View style={{ alignItems: 'center' }}>
            <Pressable onPress={shoot} disabled={!detected || busy} accessibilityRole="button" accessibilityLabel="Take proof photo" style={({ pressed }) => [st.shutter, { opacity: detected && !busy ? 1 : 0.4 }, pressed && { transform: [{ scale: 0.94 }] }]}>
              <View style={st.shutterInner} />
            </Pressable>
          </View>
        </>
      ) : tab === 'Checklist' ? (
        <>
          <View style={[st.panel, { gap: 4 }]}>
            {CHECKS.map((c, i) => (
              <Pressable key={c} onPress={() => setTicks((t) => t.map((v, j) => (j === i ? !v : v)))} accessibilityRole="checkbox" accessibilityState={{ checked: ticks[i] }} style={st.checkRow}>
                <View style={[st.box, ticks[i] && { backgroundColor: colors.white, borderColor: colors.white }]}>
                  {ticks[i] ? <Icon name="check" size={14} strokeWidth={3} color={colors.ink} /> : null}
                </View>
                <Text style={{ fontSize: 16, color: ticks[i] ? colors.nightText3 : colors.white, textDecorationLine: ticks[i] ? 'line-through' : 'none' }}>{c}</Text>
              </Pressable>
            ))}
          </View>
          <Spacer />
          <Button label={allTicked ? 'Submit checklist' : `${ticks.filter(Boolean).length} of ${CHECKS.length} done`} variant="inverse" disabled={!allTicked} onPress={() => done(undefined, 'checklist')} />
        </>
      ) : (
        <>
          <View style={[st.panel, { alignItems: 'center', justifyContent: 'center', paddingVertical: 40, gap: 8 }]}>
            <Ring size={220} stroke={12} progress={1 - secs / (25 * 60)} color={colors.white} track="#2A2A2A">
              <Text style={{ fontSize: 52, fontWeight: '800', letterSpacing: -2, color: colors.white, fontVariant: ['tabular-nums'] }}>
                {Math.floor(secs / 60)}:{String(secs % 60).padStart(2, '0')}
              </Text>
              <Text style={{ fontSize: 14, color: colors.nightText3 }}>focus left</Text>
            </Ring>
            <Text style={{ fontSize: 14, color: colors.nightText2, textAlign: 'center', marginTop: 8 }}>Stay in the app. Leaving pauses the timer.</Text>
          </View>
          <Spacer />
          <Button
            label={secs === 0 ? 'Submit focus session' : timing ? 'Focusing…' : 'Start 25-min focus'}
            variant="inverse"
            disabled={timing && secs > 0}
            onPress={() => (secs === 0 ? done(undefined, 'focus timer') : setTiming(true))}
          />
        </>
      )}
    </Screen>
  );
}

const CORNER = {
  tl: { top: 18, left: 18, borderTopWidth: 2, borderLeftWidth: 2, borderTopLeftRadius: 8 },
  tr: { top: 18, right: 18, borderTopWidth: 2, borderRightWidth: 2, borderTopRightRadius: 8 },
  bl: { bottom: 18, left: 18, borderBottomWidth: 2, borderLeftWidth: 2, borderBottomLeftRadius: 8 },
  br: { bottom: 18, right: 18, borderBottomWidth: 2, borderRightWidth: 2, borderBottomRightRadius: 8 },
};

// ───────────────────────── Do · proved ─────────────────────────

export function TaskDoneScreen() {
  const { goHome, go, lastEarned, points, proved, live, proofs } = useApp();
  const proof = proofs.do;
  const photo = live ? proof?.photo : undefined;
  const at = live && proof ? fmtTime(proof.at) : '6:12 PM';
  const earned = lastEarned.do ?? { base: 50, streak: 10, perfect: 0, total: 60 };
  const all = Object.values(proved).every(Boolean);
  return (
    <Screen gap={16}>
      <View style={{ flex: 1, minHeight: 300, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
        <View style={st.polaroid}>
          {photo ? (
            <Image source={{ uri: dataUri(photo) }} style={{ width: '100%', height: '100%', borderRadius: 14 }} />
          ) : (
            <LaptopSlide style={{ width: '100%', height: '100%', borderRadius: 14 }} />
          )}
          <View style={st.polaroidBadge}>
            <Pop delay={250}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' }}>
                <Icon name="check" size={20} strokeWidth={3} color={colors.white} />
              </View>
            </Pop>
          </View>
        </View>
        <Text style={[type.display, { color: colors.ink, textAlign: 'center' }]}>Proved.</Text>
        <Text style={{ fontSize: 16, color: colors.ink2, textAlign: 'center' }}>Finish pitch deck · {at}</Text>
      </View>

      <View style={st.earnedDark}>
        <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
          <View style={{ gap: 4 }}>
            <Eyebrow color={colors.nightText3}>Earned</Eyebrow>
            <Text style={{ fontSize: 40, fontWeight: '800', letterSpacing: -1.5, lineHeight: 44, color: colors.white }}>+{earned.total} pts</Text>
          </View>
          <Text style={{ fontSize: 13, color: colors.nightText3, textAlign: 'right' }}>
            {earned.base} task · +{earned.streak} streak
            {earned.perfect ? `\n+${earned.perfect} perfect day` : ''}
          </Text>
        </View>
        <View style={{ height: 1, backgroundColor: '#262626' }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.white }}>
            {all ? 'All 4 missions proved today' : `${Object.values(proved).filter(Boolean).length} of 4 missions proved today`}
          </Text>
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {Object.entries(proved).map(([k, v]) => (
              <View key={k} style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: v ? colors.white : '#333333' }} />
            ))}
          </View>
        </View>
      </View>

      <Pressable onPress={() => go('rewards')} accessibilityRole="button" style={st.balance}>
        <View style={{ gap: 2, flex: 1 }}>
          <Text style={{ fontSize: 22, fontWeight: '800', color: colors.ink }}>{fmt(points)} pts</Text>
          <Text style={[type.small, { color: colors.ink2 }]}>Enough for a streak shield and an extra wake spot</Text>
        </View>
        <Icon name="forward" size={18} strokeWidth={2.4} />
      </Pressable>

      <Button label="Back to Today" onPress={goHome} />
    </Screen>
  );
}

const st = StyleSheet.create({
  bars: { flexDirection: 'row', alignItems: 'flex-end', gap: 6, height: 90 },
  tabs: { flexDirection: 'row', gap: 4, backgroundColor: '#1A1A1A', borderRadius: 16, padding: 4 },
  tab: { flex: 1, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  viewfinder: { flex: 1, minHeight: 340, borderRadius: 28, overflow: 'hidden', backgroundColor: '#1A1A1A' },
  corner: { position: 'absolute', width: 26, height: 26, borderColor: colors.white },
  detected: {
    position: 'absolute',
    bottom: 22,
    alignSelf: 'center',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(0,0,0,0.7)',
    borderRadius: 999,
    paddingVertical: 7,
    paddingHorizontal: 12,
  },
  shutter: { width: 78, height: 78, borderRadius: 39, borderWidth: 4, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.white },
  panel: { backgroundColor: '#141414', borderRadius: 28, padding: 18 },
  checkRow: { flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52 },
  box: { width: 26, height: 26, borderRadius: 8, borderWidth: 2, borderColor: '#555555', alignItems: 'center', justifyContent: 'center' },
  polaroid: {
    width: 132,
    height: 184,
    borderRadius: 18,
    borderWidth: 4,
    borderColor: colors.white,
    backgroundColor: '#D6D6D6',
    transform: [{ rotate: '-4deg' }],
    shadowColor: '#000',
    shadowOpacity: 0.18,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 10 },
  },
  polaroidBadge: { position: 'absolute', right: -12, bottom: -12, transform: [{ rotate: '4deg' }] },
  earnedDark: { backgroundColor: colors.ink, borderRadius: 24, padding: 20, gap: 14 },
  balance: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardLine,
    borderRadius: 20,
    paddingVertical: 16,
    paddingHorizontal: 18,
  },
});
