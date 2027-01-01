import React, { useEffect, useRef, useState } from 'react';
import { Alert, Animated, Easing, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { addMinutes, CAN_GO_LIVE, fmtClock, fmtTime, meridiem, useApp } from '../state/AppState';
import { daysText, runsOn } from '../data/arrive';
import { useTodaySteps } from '../device/steps';
import { geminiKeyEnding, hasGeminiKey, setGeminiKey, testGemini } from '../device/gemini';
import { colors, ND, type } from '../theme';
import { fmt, KIND_INFO, MISSIONS, MissionKind, REWARDS, STEP_GOAL } from '../data/mock';
import { Header, IconButton, Screen, Spacer } from '../components/Screen';
import { Button } from '../components/Button';
import { Icon, IconName } from '../components/Icon';
import { Card, Eyebrow, Pop, ProgressBar } from '../components/UI';

export const KIND_ICON: Record<MissionKind, IconName> = { wake: 'alarm', arrive: 'pin', move: 'steps', do: 'task' };

// ───────────────────────── Today ─────────────────────────

export function TodayScreen() {
  const { go, points, proved, lastEarned, steps, setSteps, streak, live, wakeTime, arriveBy, office, tvPhoto, proofs, prove, targetPhrase, wakeArmedAt, arriveMissions, activeArriveId } = useApp();
  const arriveToday = arriveMissions.find((m) => m.id === activeArriveId);
  const arriveRuns = !!arriveToday && runsOn(arriveToday);
  // Real step count since midnight while the app is open (Expo Go: foreground only).
  const stepStatus = useTodaySteps(live, setSteps);
  useEffect(() => {
    if (live && stepStatus === 'ok' && steps >= STEP_GOAL && !proved.move) prove('move');
  }, [live, stepStatus, steps, proved.move, prove]);
  const done = MISSIONS.filter((m) => proved[m.id]).length;
  const nowId = MISSIONS.find((m) => !proved[m.id])?.id;
  const date = new Date().toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

  const open = (id: MissionKind) => {
    const routes = {
      wake: live ? (proved.wake ? 'wakeFound' : 'wakeSetup') : 'wakeRing',
      arrive: proved.arrive ? 'arriveDone' : live && !arriveRuns ? 'arriveList' : 'arriveActive',
      move: proved.move ? 'stepsDone' : 'stepsActive',
      do: proved.do ? 'taskDone' : 'taskDue',
    } as const;
    go(routes[id]);
  };

  const at = (id: MissionKind) => (proofs[id] ? fmtTime(proofs[id]!.at) : '');
  const wakeAt = `${fmtClock(wakeTime)} ${meridiem(wakeTime)}`;
  const arriveAt = `${fmtClock(arriveBy)} ${meridiem(arriveBy)}`;
  const title: Record<MissionKind, string> = live
    ? {
        wake: `Up at ${wakeAt}`,
        arrive: office ? `${office.label} by ${arriveAt}` : 'Arrive somewhere on time',
        move: `Walk ${fmt(STEP_GOAL)} steps`,
        do: MISSIONS.find((m) => m.id === 'do')!.title,
      }
    : (Object.fromEntries(MISSIONS.map((m) => [m.id, m.title])) as Record<MissionKind, string>);
  const detail: Record<MissionKind, string> = live
    ? {
        wake: proved.wake ? `Found ${targetPhrase} · ${at('wake')}` : !tvPhoto ? 'Tap to set up' : wakeArmedAt ? `Scan ${targetPhrase} to stop it` : 'No alarm on · tap to add one',
        arrive: proved.arrive
          ? `Checked in · ${at('arrive')}`
          : arriveToday && !arriveRuns
            ? `Not today · ${daysText(arriveToday.days)}`
            : office
              ? 'Checks you in when you get there'
              : 'Tap to add your office, gym or college',
        move: proved.move ? `${fmt(STEP_GOAL)} steps · ${at('move')}` : `${fmt(steps)} so far · by 9:00 PM`,
        do: proved.do ? `Proved · ${at('do')}` : 'By 6:00 PM · proof: photo',
      }
    : {
        wake: proved.wake ? 'Reached your TV · 7:02 AM' : 'Walk to your TV to stop it',
        arrive: proved.arrive ? 'Checked in · 9:12 AM' : '9.5 km away · ETA 9:11',
        move: proved.move ? '10,000 steps · 8:41 PM' : `${fmt(steps)} so far · by 9:00 PM`,
        do: proved.do ? 'Proved with a photo · 6:12 PM' : 'By 6:00 PM · proof: photo',
      };
  const progress: Partial<Record<MissionKind, number>> = live ? { move: steps / STEP_GOAL } : { arrive: 0.72, move: steps / STEP_GOAL };

  return (
    <Screen gap={18}>
      <View style={s.topBar}>
        <Text style={s.logo}>earlybird</Text>
        <View style={s.topRight}>
          <Pressable onPress={() => go('rewards')} style={s.pointsPill} accessibilityRole="button" accessibilityLabel={`${points} points, open rewards`}>
            <Icon name="coin" size={16} strokeWidth={2.2} />
            <Text style={s.pointsText}>{fmt(points)} pts</Text>
          </Pressable>
          <Pressable onPress={() => go('progress')} style={s.avatar} accessibilityRole="button" accessibilityLabel="Your progress">
            <Text style={s.avatarText}>K</Text>
          </Pressable>
        </View>
      </View>

      <View style={{ gap: 6 }}>
        <Eyebrow>{date}</Eyebrow>
        <Text style={[type.hero, { color: colors.ink }]}>{done === 4 ? 'Perfect day.' : '4 missions today.'}</Text>
        <Text style={s.sub}>{done === 4 ? `All 4 proved · ${streak}-day streak` : `${done} proved · ${4 - done} to go · ${streak}-day streak`}</Text>
      </View>

      <View style={{ gap: 10 }}>
        {MISSIONS.map((m) => {
          const isDone = proved[m.id];
          const isNow = m.id === nowId;
          const p = progress[m.id];
          const right = isDone ? `+${lastEarned[m.id]?.total ?? m.base}` : m.id === 'move' ? `${Math.min(100, Math.floor((steps / STEP_GOAL) * 100))}%` : `+${m.base}`;
          const fg = isNow ? colors.white : colors.ink;
          return (
            <Pressable
              key={m.id}
              onPress={() => open(m.id)}
              accessibilityRole="button"
              style={({ pressed }) => [s.mission, isNow ? s.missionNow : s.missionLight, { transform: [{ scale: pressed ? 0.98 : 1 }] }]}
            >
              <View style={s.missionRow}>
                <View style={[s.missionIcon, { backgroundColor: isNow ? '#262626' : colors.soft }]}>
                  <Icon name={KIND_ICON[m.id]} color={isNow ? colors.white : isDone ? colors.ink2 : colors.ink} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Text style={[s.missionTitle, { color: isDone ? colors.ink2 : fg }, isDone && { textDecorationLine: 'line-through' }]}>{title[m.id]}</Text>
                  <Text style={[type.small, { color: isNow ? colors.nightText3 : colors.ink2 }]}>{detail[m.id]}</Text>
                </View>
                {isNow ? (
                  <View style={s.nowBadge}>
                    <Text style={s.nowText}>Now</Text>
                  </View>
                ) : isDone ? (
                  <View style={s.doneBadge}>
                    <Icon name="check" size={12} strokeWidth={3.2} color={colors.ink} />
                    <Text style={[s.right, { color: colors.ink2 }]}>{right}</Text>
                  </View>
                ) : (
                  <Text style={[s.right, { color: colors.ink }]}>{right}</Text>
                )}
              </View>
              {!isDone && p !== undefined ? <ProgressBar progress={p} track={isNow ? '#333333' : colors.soft} fill={isNow ? colors.white : colors.ink} /> : null}
            </Pressable>
          );
        })}
      </View>

      <Spacer />
      <Button label="New mission" icon="plus" onPress={() => go('newMission')} />
    </Screen>
  );
}

// ───────────────────────── New mission ─────────────────────────

export function NewMissionScreen() {
  const { back, go, setDraftKind } = useApp();
  const pick = (k: MissionKind) => {
    if (k === 'wake') go('wakeSetup');
    else if (k === 'arrive') go('arriveList');
    else {
      setDraftKind(k);
      go('configure');
    }
  };
  return (
    <Screen gap={22}>
      <View style={{ height: 44, justifyContent: 'center' }}>
        <IconButton icon="close" onPress={back} label="Close" />
      </View>
      <View style={{ gap: 8 }}>
        <Text style={[type.hero, { color: colors.ink }]}>What will you prove?</Text>
        <Text style={[type.label, { fontWeight: '400', lineHeight: 22, color: colors.ink2 }]}>
          Every mission keeps nudging you until it's done. No snooze, no swipe-away.
        </Text>
      </View>
      <View style={s.grid}>
        {(Object.keys(KIND_INFO) as MissionKind[]).map((k, i) => {
          const dark = i === 0;
          const info = KIND_INFO[k];
          return (
            <Pressable
              key={k}
              onPress={() => pick(k)}
              accessibilityRole="button"
              style={({ pressed }) => [s.kindCard, dark ? { backgroundColor: colors.ink } : s.missionLight, { transform: [{ scale: pressed ? 0.97 : 1 }] }]}
            >
              <Icon name={KIND_ICON[k]} size={28} color={dark ? colors.white : colors.ink} />
              <View style={{ gap: 6 }}>
                <Text style={[s.kindName, { color: dark ? colors.white : colors.ink }]}>{info.name}</Text>
                <Text style={[type.small, { color: dark ? '#B3B3B3' : colors.ink2 }]}>{info.blurb}</Text>
                <Text style={[s.kindPts, { color: dark ? colors.white : colors.ink }]}>+{info.base} pts</Text>
              </View>
            </Pressable>
          );
        })}
      </View>
      <Spacer />
      <Card style={{ borderRadius: 20, padding: 16, gap: 10 }}>
        <Eyebrow>How every mission works</Eyebrow>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {['1. It reminds you', '2. It escalates', '3. You prove it, earn points'].map((t) => (
            <Text key={t} style={[type.small, { flex: 1, fontWeight: '600', color: colors.ink }]}>
              {t}
            </Text>
          ))}
        </View>
      </Card>
    </Screen>
  );
}

// ───────────────────────── Set the rules (Move / Do) ─────────────────────────

const PROOFS = ['Photo', 'Checklist', 'Focus timer'] as const;

export function ConfigureScreen() {
  const { back, replace, draftKind } = useApp();
  const [goal, setGoal] = useState(STEP_GOAL);
  const [proof, setProof] = useState<(typeof PROOFS)[number]>('Photo');
  const isMove = draftKind === 'move';
  const base = KIND_INFO[draftKind].base;

  return (
    <Screen gap={14}>
      <Header title={isMove ? 'Move mission' : 'Do mission'} onBack={back} />

      {isMove ? (
        <Card style={{ gap: 10 }}>
          <Eyebrow>Goal</Eyebrow>
          <View style={s.stepper}>
            <StepBtn label="−" a11y="Fewer steps" onPress={() => setGoal((g) => Math.max(2000, g - 1000))} />
            <View style={{ alignItems: 'center' }}>
              <Text style={s.goal}>{fmt(goal)}</Text>
              <Text style={[type.small, { color: colors.ink2 }]}>steps</Text>
            </View>
            <StepBtn label="+" a11y="More steps" onPress={() => setGoal((g) => Math.min(30000, g + 1000))} />
          </View>
        </Card>
      ) : (
        <Card style={{ gap: 12 }}>
          <Eyebrow>Task</Eyebrow>
          <Text style={[s.kindName, { color: colors.ink }]}>Finish pitch deck</Text>
          <View style={s.segment}>
            {PROOFS.map((p) => (
              <Pressable key={p} onPress={() => setProof(p)} style={[s.segBtn, proof === p && { backgroundColor: colors.ink }]} accessibilityRole="button">
                <Text style={[s.segText, proof === p && { color: colors.white, fontWeight: '700' }]}>{p}</Text>
              </Pressable>
            ))}
          </View>
        </Card>
      )}

      <Card style={{ paddingVertical: 6 }}>
        <Row label="Repeat" value={isMove ? 'Every day' : 'Once'} />
        <Row label="Deadline" value={isMove ? '9:00 PM' : '6:00 PM'} />
        <Row label="Proof" value={isMove ? 'Steps counted by phone' : proof} last />
      </Card>

      <Card style={{ gap: 14 }}>
        <Eyebrow>If you're behind</Eyebrow>
        <View style={{ gap: 12 }}>
          <Escalation kind="ring" label="Gentle reminder" time={isMove ? '6:00 PM' : '4:00 PM'} />
          <Escalation kind="grey" label="Firm nudge" time={isMove ? '7:30 PM' : '5:30 PM'} />
          <Escalation kind="black" label="Rings until done" time={isMove ? '8:00 PM' : '6:00 PM'} strong />
        </View>
      </Card>

      <View style={s.banner}>
        <Icon name="coin" size={22} color={colors.bannerIcon} />
        <Text style={[type.small, { flex: 1, fontSize: 14, lineHeight: 20, color: colors.ink }]}>
          Earn <Text style={{ fontWeight: '800' }}>+{base} pts</Text> each {isMove ? 'day you prove it' : 'time you prove it'}. Streaks add a bonus.
        </Text>
      </View>

      <Spacer />
      <Button label="Set mission" onPress={() => replace('missionSet')} />
    </Screen>
  );
}

function StepBtn({ label, a11y, onPress }: { label: string; a11y: string; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y} style={({ pressed }) => [s.stepBtn, pressed && { backgroundColor: colors.soft }]}>
      <Text style={s.stepBtnText}>{label}</Text>
    </Pressable>
  );
}

function Row({ label, value, last }: { label: string; value: string; last?: boolean }) {
  return (
    <View style={[s.row, !last && { borderBottomWidth: 1, borderBottomColor: colors.divider }]}>
      <Text style={[type.label, { color: colors.ink }]}>{label}</Text>
      <Text style={[type.label, { fontWeight: '400', color: colors.ink2 }]}>{value}</Text>
    </View>
  );
}

function Escalation({ kind, label, time, strong }: { kind: 'ring' | 'grey' | 'black'; label: string; time: string; strong?: boolean }) {
  const dot =
    kind === 'ring' ? { borderWidth: 2, borderColor: colors.ink } : { backgroundColor: kind === 'grey' ? colors.ink2 : colors.ink };
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      <View style={[{ width: 10, height: 10, borderRadius: 5 }, dot]} />
      <Text style={{ flex: 1, fontSize: 15, color: colors.ink, fontWeight: strong ? '700' : '400' }}>{label}</Text>
      <Text style={{ fontSize: 14, color: strong ? colors.ink : colors.ink2, fontWeight: strong ? '700' : '400', fontVariant: ['tabular-nums'] }}>{time}</Text>
    </View>
  );
}

// ───────────────────────── Mission set ─────────────────────────

export function MissionSetScreen() {
  const { goHome, draftKind, wakeTime, arriveBy, office, checkInRadius, alarms, targetPhrase, live, arriveMissions, activeArriveId } = useApp();
  const activeArrive = arriveMissions.find((m) => m.id === activeArriveId);
  const arriveDays = activeArrive ? daysText(activeArrive.days) : 'Weekdays';
  const onCount = alarms.filter((a) => a.on).length;
  const t = (c: { h: number; m: number }) => `${fmtClock(c)} ${meridiem(c)}`;
  const SUMMARY: Record<MissionKind, { title: string; sub: string; steps: [string, string][] }> = {
    wake: {
      title: `Up at ${t(wakeTime)}`,
      sub: live && onCount > 1 ? `${onCount} alarms, every day · scan ${targetPhrase} to stop them` : `Every day · scan ${targetPhrase} to stop it`,
      steps: [[t(wakeTime), 'rings'], [t(addMinutes(wakeTime, 3)), 'again'], [t(addMinutes(wakeTime, 6)), 'keeps going']],
    },
    arrive: {
      title: `${office?.label ?? 'Office'} by ${t(arriveBy)}`,
      sub: `${arriveDays} · check-in zone ${checkInRadius} m`,
      steps: [[t(arriveBy), 'deadline'], [t(addMinutes(arriveBy, 15)), 'half points'], ['After', 'missed']],
    },
    move: {
      title: 'Walk 10,000 steps',
      sub: 'Every day · by 9:00 PM',
      steps: [['6:00 PM', 'reminder'], ['7:30 PM', 'nudge'], ['8:00 PM', 'rings']],
    },
    do: {
      title: 'Finish pitch deck',
      sub: 'Today · by 6:00 PM',
      steps: [['4:00 PM', 'reminder'], ['5:30 PM', 'nudge'], ['6:00 PM', 'rings']],
    },
  };
  const sum = SUMMARY[draftKind];
  const ring = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.delay(500),
        Animated.timing(ring, { toValue: 1, duration: 1400, easing: Easing.out(Easing.quad), useNativeDriver: ND }),
        Animated.timing(ring, { toValue: 0, duration: 0, useNativeDriver: ND }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [ring]);

  return (
    <Screen gap={20}>
      <View style={{ height: 44 }} />
      <View style={{ alignItems: 'center', gap: 18, paddingTop: 40 }}>
        <View style={{ width: 88, height: 88 }}>
          <Animated.View
            style={[
              s.tick,
              StyleSheet.absoluteFill,
              { opacity: ring.interpolate({ inputRange: [0, 1], outputRange: [0.55, 0] }), transform: [{ scale: ring.interpolate({ inputRange: [0, 1], outputRange: [1, 1.7] }) }] },
            ]}
          />
          <Pop>
            <View style={s.tick}>
              <Icon name="check" size={40} strokeWidth={2.8} color={colors.ink} />
            </View>
          </Pop>
        </View>
        <Text style={[type.hero, { color: colors.ink, textAlign: 'center' }]}>Mission set.</Text>
        <Text style={[type.label, { fontWeight: '400', lineHeight: 22, color: colors.ink2, textAlign: 'center', maxWidth: 290 }]}>
          It starts today. You can't dismiss it, only prove it.
        </Text>
      </View>

      <Card style={{ gap: 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={[s.missionIcon, { width: 44, height: 44, borderRadius: 14, backgroundColor: colors.ink }]}>
            <Icon name={KIND_ICON[draftKind]} size={22} color={colors.white} />
          </View>
          <View style={{ gap: 2 }}>
            <Text style={[type.heading, { color: colors.ink }]}>{sum.title}</Text>
            <Text style={[type.small, { color: colors.ink2 }]}>{sum.sub}</Text>
          </View>
        </View>
        <View style={{ height: 1, backgroundColor: colors.divider }} />
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {sum.steps.map(([time, l]) => (
            <View key={l} style={{ flex: 1, gap: 2 }}>
              <Text style={{ fontSize: 15, fontWeight: '700', color: colors.ink }}>{time}</Text>
              <Text style={{ fontSize: 12, color: colors.ink2 }}>{l}</Text>
            </View>
          ))}
        </View>
        <View style={s.rewardRow}>
          <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>Reward when proved</Text>
          <Text style={{ fontSize: 14, fontWeight: '800', color: colors.ink }}>+{KIND_INFO[draftKind].base} pts</Text>
        </View>
      </Card>

      <Spacer />
      <Button label="Back to Today" onPress={goHome} />
    </Screen>
  );
}

// ───────────────────────── Progress ─────────────────────────

type Cell = 'p' | 'l' | 'n';
const WEEK: [string, Cell[]][] = [
  ['Wake', ['p', 'p', 'p', 'p', 'p', 'p', 'p']],
  ['Arrive', ['p', 'p', 'l', 'p', 'p', 'n', 'n']],
  ['Move', ['p', 'l', 'p', 'p', 'l', 'p', 'p']],
  ['Do', ['p', 'n', 'p', 'n', 'p', 'n', 'p']],
];

export function ProgressScreen() {
  const { back, go, points, streak, resetPrototype, resetApp, demo, setDemo, live, office, arriveMissions, wakeTime, tvPhoto, wakeArmedAt, stopAlarm, alarms, targetName } = useApp();
  return (
    <Screen gap={16}>
      <Header title="Progress" onBack={back} />

      <View style={s.darkCard}>
        <Eyebrow color={colors.nightText3}>Current streak</Eyebrow>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={s.bigNum}>{streak}</Text>
          <Text style={{ fontSize: 18, fontWeight: '700', color: colors.nightText3 }}>days</Text>
        </View>
        <Text style={{ fontSize: 14, color: colors.nightText3 }}>Every mission proved since 30 Oct. Longest: 19 days.</Text>
      </View>

      <Card style={{ gap: 12 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline' }}>
          <Eyebrow>This week</Eyebrow>
          <Text style={[type.small, { color: colors.ink2 }]}>22 of 25 proved</Text>
        </View>
        <View style={{ gap: 6 }}>
          <View style={s.weekRow}>
            <View style={{ width: 56 }} />
            {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
              <Text key={i} style={s.weekDay}>
                {d}
              </Text>
            ))}
          </View>
          {WEEK.map(([name, cells]) => (
            <View key={name} style={s.weekRow}>
              <Text style={{ width: 56, fontSize: 12, fontWeight: '600', color: colors.ink }}>{name}</Text>
              {cells.map((c, i) => (
                <View key={i} style={[s.cell, CELL[c]]} />
              ))}
            </View>
          ))}
        </View>
        <View style={{ flexDirection: 'row', gap: 14, flexWrap: 'wrap' }}>
          {([['p', 'Proved'], ['l', 'Late'], ['n', 'Not scheduled']] as [Cell, string][]).map(([c, l]) => (
            <View key={c} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={[{ width: 12, height: 12, borderRadius: 3 }, CELL[c]]} />
              <Text style={{ fontSize: 12, color: colors.ink2 }}>{l}</Text>
            </View>
          ))}
        </View>
      </Card>

      <View style={{ flexDirection: 'row', gap: 12 }}>
        <Card style={s.statCard}>
          <Text style={s.statNum}>148</Text>
          <Text style={[type.small, { color: colors.ink2 }]}>missions proved</Text>
        </Card>
        <Pressable onPress={() => go('rewards')} style={{ flex: 1 }} accessibilityRole="button">
          <Card style={s.statCard}>
            <Text style={s.statNum}>{fmt(points)}</Text>
            <Text style={[type.small, { color: colors.ink2 }]}>points to spend →</Text>
          </Card>
        </Pressable>
      </View>

      {CAN_GO_LIVE ? (
        <Card style={{ paddingVertical: 6 }}>
          <Pressable onPress={() => setDemo(!demo)} accessibilityRole="switch" accessibilityState={{ checked: demo }}>
            <Row label="Demo mode" value={demo ? 'On · fake data' : 'Off · real sensors'} />
          </Pressable>
          {live ? (
            <>
              <Pressable onPress={() => go('wakeSetup')} accessibilityRole="button">
                <Row label="Wake-up" value={tvPhoto ? `${alarms.filter((a) => a.on).length} on · ${targetName} →` : 'Set up →'} />
              </Pressable>
              {wakeArmedAt ? (
                <Pressable
                  onPress={() =>
                    Alert.alert('Stop the alarm for today?', 'It stops ringing now, without points, and rings again tomorrow.', [
                      { text: 'Cancel', style: 'cancel' },
                      { text: 'Stop alarm', style: 'destructive', onPress: stopAlarm },
                    ])
                  }
                  accessibilityRole="button"
                >
                  <Row label="Stop alarm" value="For today →" />
                </Pressable>
              ) : null}
              <Pressable onPress={() => go('arriveList')} accessibilityRole="button">
                <Row label="Arrive places" value={arriveMissions.length ? `${arriveMissions.length} saved →` : 'Set up →'} />
              </Pressable>
              <Pressable onPress={() => go('wakeQr')} accessibilityRole="button">
                <Row label="Backup QR code" value="Show →" />
              </Pressable>
              <GeminiKeyRow />
              <GeminiTest />
            </>
          ) : null}
        </Card>
      ) : null}

      <Spacer />
      <Button label={live ? 'Reset today' : 'Reset demo'} variant="ghost" onPress={resetPrototype} />
      {live ? (
        <Button
          label="Reset app"
          variant="ghost"
          onPress={() =>
            Alert.alert('Reset Earlybird?', 'This turns off every alarm and reminder and clears your alarms, scan photo, office and points.', [
              { text: 'Cancel', style: 'cancel' },
              { text: 'Reset', style: 'destructive', onPress: resetApp },
            ])
          }
        />
      ) : null}
    </Screen>
  );
}

// Paste the Gemini key on the phone. It is saved on the phone only and never shown in full.
function GeminiKeyRow() {
  const [, bump] = useState(0);
  const [editing, setEditing] = useState(false);
  const [text, setText] = useState('');
  const has = hasGeminiKey();
  const saveKey = async () => {
    await setGeminiKey(text);
    setText('');
    setEditing(false);
    bump((n) => n + 1);
  };
  return (
    <View style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: colors.divider }}>
      <Pressable onPress={() => setEditing((e) => !e)} accessibilityRole="button" style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={[type.label, { color: colors.ink }]}>Gemini key</Text>
        <Text style={[type.label, { fontWeight: '400', color: colors.ink2 }]}>{has ? `…${geminiKeyEnding()} · Change` : 'Add →'}</Text>
      </Pressable>
      {editing ? (
        <View style={{ flexDirection: 'row', gap: 8, marginTop: 10 }}>
          <TextInput
            value={text}
            onChangeText={setText}
            placeholder="Paste key from AI Studio"
            placeholderTextColor={colors.ink3}
            autoCapitalize="none"
            autoCorrect={false}
            secureTextEntry
            style={{ flex: 1, fontSize: 16, borderWidth: 1, borderColor: colors.cardLine, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 10, color: colors.ink }}
          />
          <Pressable onPress={saveKey} disabled={!text.trim()} accessibilityRole="button" style={{ justifyContent: 'center', paddingHorizontal: 14, borderRadius: 12, backgroundColor: colors.ink, opacity: text.trim() ? 1 : 0.4 }}>
            <Text style={{ color: colors.white, fontWeight: '700' }}>Save</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

// Runs a tiny Gemini request and shows exactly what happened, so a failing TV check can be diagnosed.
function GeminiTest() {
  const [state, setState] = useState<{ busy: boolean; ok?: boolean; message?: string }>({ busy: false });
  const run = async () => {
    if (state.busy) return;
    setState({ busy: true });
    const r = await testGemini().catch((e) => ({ ok: false, message: String(e) }));
    setState({ busy: false, ...r });
  };
  return (
    <Pressable onPress={run} accessibilityRole="button" style={{ paddingVertical: 12 }}>
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        <Text style={[type.label, { color: colors.ink }]}>Test Gemini</Text>
        <Text style={[type.label, { fontWeight: '400', color: colors.wake }]}>{state.busy ? 'Testing…' : 'Run →'}</Text>
      </View>
      {state.message ? (
        <Text style={[type.small, { marginTop: 6, color: state.ok ? colors.successDeep : '#C62828' }]}>{state.message}</Text>
      ) : null}
    </Pressable>
  );
}

const CELL: Record<Cell, object> = {
  p: { backgroundColor: colors.ink },
  l: { borderWidth: 2, borderStyle: 'dashed', borderColor: colors.ink3 },
  n: { backgroundColor: colors.soft },
};

// ───────────────────────── Rewards ─────────────────────────

export function RewardsScreen() {
  const { back, points, streak, redeemed, redeem, lastEarned } = useApp();
  const today = Object.values(lastEarned).reduce((a, e) => a + (e?.total ?? 0), 0);
  return (
    <Screen gap={14}>
      <Header title="Rewards" onBack={back} />

      <View style={[s.darkCard, { gap: 6 }]}>
        <Eyebrow color={colors.nightText3}>Your balance</Eyebrow>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <Text style={[s.bigNum, { fontSize: 56, lineHeight: 60, letterSpacing: -2.5 }]}>{fmt(points)}</Text>
          <Text style={{ fontSize: 18, fontWeight: '700', color: colors.nightText3 }}>pts</Text>
        </View>
        <Text style={{ fontSize: 14, color: colors.nightText3 }}>
          {today > 0 ? `+${today} today · ` : ''}
          {streak}-day streak bonus ×1.2
        </Text>
      </View>

      <Card style={{ borderRadius: 22, paddingVertical: 16, gap: 10 }}>
        <Eyebrow>Earn by proving</Eyebrow>
        <View style={{ flexDirection: 'row', gap: 8 }}>
          {(Object.keys(KIND_INFO) as MissionKind[]).map((k) => (
            <View key={k} style={s.earnTile}>
              <Text style={{ fontSize: 16, fontWeight: '800', color: colors.ink }}>+{KIND_INFO[k].base}</Text>
              <Text style={{ fontSize: 12, color: colors.ink2 }}>{KIND_INFO[k].name}</Text>
            </View>
          ))}
        </View>
        <Text style={{ fontSize: 12, color: colors.ink2 }}>Late proofs earn half. Every 7-day streak adds 10% more.</Text>
      </Card>

      <View style={{ gap: 8 }}>
        <Eyebrow style={{ paddingHorizontal: 4, paddingTop: 4 }}>Redeem</Eyebrow>
        {REWARDS.map((r) => {
          const owned = redeemed.includes(r.id);
          const can = points >= r.cost && !owned;
          return (
            <View key={r.id} style={s.rewardItem}>
              <View style={s.rewardIcon}>
                <Icon name={r.icon} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 15, fontWeight: '700', color: colors.ink }}>{r.title}</Text>
                <Text style={{ fontSize: 12, color: colors.ink2 }}>{r.detail}</Text>
              </View>
              <Pressable
                onPress={() => redeem(r.id, r.cost)}
                disabled={!can}
                accessibilityRole="button"
                accessibilityLabel={owned ? `${r.title} redeemed` : `Redeem ${r.title} for ${r.cost} points`}
                style={({ pressed }) => [s.costBtn, can ? { backgroundColor: colors.ink } : s.costOff, owned && { backgroundColor: colors.successDeep, borderWidth: 0 }, pressed && { opacity: 0.7 }]}
              >
                {owned ? <Icon name="check" size={14} strokeWidth={3} color={colors.white} /> : null}
                <Text style={{ fontSize: 13, fontWeight: '700', color: can || owned ? colors.white : colors.ink2 }}>{owned ? 'Redeemed' : fmt(r.cost)}</Text>
              </Pressable>
            </View>
          );
        })}
      </View>
    </Screen>
  );
}

const s = StyleSheet.create({
  topBar: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  logo: { fontSize: 18, fontWeight: '800', letterSpacing: -0.5, color: colors.ink },
  topRight: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  pointsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    height: 36,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardLine,
  },
  pointsText: { fontSize: 14, fontWeight: '700', color: colors.ink },
  avatar: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: colors.white, fontSize: 14, fontWeight: '700' },
  sub: { fontSize: 15, color: colors.ink2 },
  mission: { borderRadius: 22, padding: 16, gap: 12 },
  missionLight: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardLine },
  missionNow: { backgroundColor: colors.ink },
  missionRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  missionIcon: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  missionTitle: { fontSize: 16, fontWeight: '700' },
  nowBadge: { backgroundColor: colors.white, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 9 },
  nowText: { fontSize: 11, fontWeight: '800', letterSpacing: 1.2, textTransform: 'uppercase', color: colors.ink },
  doneBadge: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  right: { fontSize: 13, fontWeight: '700' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 12 },
  kindCard: { flexBasis: '47%', flexGrow: 1, borderRadius: 24, paddingVertical: 18, paddingHorizontal: 16, gap: 28, minHeight: 196 },
  kindName: { fontSize: 20, fontWeight: '800', letterSpacing: -0.3 },
  kindPts: { fontSize: 12, fontWeight: '700' },
  stepper: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  stepBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, borderWidth: 1, borderColor: '#E0E0E0', alignItems: 'center', justifyContent: 'center' },
  stepBtnText: { fontSize: 22, fontWeight: '600', color: colors.ink },
  goal: { fontSize: 48, fontWeight: '800', letterSpacing: -2, color: colors.ink, fontVariant: ['tabular-nums'] },
  segment: { flexDirection: 'row', gap: 4, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.cardLine, borderRadius: 14, padding: 4 },
  segBtn: { flex: 1, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segText: { fontSize: 14, fontWeight: '600', color: colors.ink2 },
  row: { minHeight: 52, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.banner,
    borderWidth: 1,
    borderColor: colors.bannerLine,
    borderRadius: 20,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  tick: { width: 88, height: 88, borderRadius: 44, backgroundColor: colors.success, alignItems: 'center', justifyContent: 'center' },
  rewardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.cardLine,
    borderRadius: 14,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  darkCard: { backgroundColor: colors.ink, borderRadius: 26, padding: 20, gap: 14 },
  bigNum: { fontSize: 64, fontWeight: '800', letterSpacing: -3, lineHeight: 66, color: colors.white, fontVariant: ['tabular-nums'] },
  weekRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  weekDay: { flex: 1, fontSize: 11, fontWeight: '600', color: colors.ink2, textAlign: 'center' },
  cell: { flex: 1, height: 24, borderRadius: 6 },
  statCard: { flex: 1, borderRadius: 20, padding: 16, gap: 4 },
  statNum: { fontSize: 28, fontWeight: '800', letterSpacing: -1, color: colors.ink },
  earnTile: { flex: 1, gap: 2, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.cardLine, borderRadius: 12, padding: 10 },
  rewardItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardLine,
    borderRadius: 20,
    paddingVertical: 12,
    paddingHorizontal: 14,
  },
  rewardIcon: { width: 40, height: 40, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.cardLine, alignItems: 'center', justifyContent: 'center' },
  costBtn: { flexDirection: 'row', alignItems: 'center', gap: 4, height: 36, paddingHorizontal: 14, borderRadius: 18 },
  costOff: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardLine },
});
