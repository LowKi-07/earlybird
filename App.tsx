import React, { useEffect, useRef, useState } from 'react';
import { Animated, AppState as RNAppState, Easing, Platform, StyleSheet, useWindowDimensions, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AppStateProvider, fmtMinutes, RouteName, useApp } from './src/state/AppState';
import { WEB_FRAME } from './src/components/useScreenWidth';
import { colors, ND } from './src/theme';
import { ConfigureScreen, MissionSetScreen, NewMissionScreen, ProgressScreen, RewardsScreen, TodayScreen } from './src/screens/HomeScreens';
import { WakeFoundScreen, WakeHuntScreen, WakeQrScreen, WakeRingScreen, WakeScanScreen, WakeSetupScreen } from './src/screens/WakeScreens';
import { todaysArrival } from './src/device/geofence';
import { initGeminiKey } from './src/device/gemini';
import { ensureWake, firedKitAlarmAt, onNotificationTap, scheduleAlarms, setupNotifications, quietRingingAlarm } from './src/device/notify';
import { alarmDue, lastOccurrence, useAlarmRinging } from './src/device/alarm';
import { takeOpenedBy } from './modules/earlybird-alarm/src';
import { ArriveActiveScreen, ArriveDoneScreen, ArriveLateScreen, ArriveSetupScreen } from './src/screens/ArriveScreens';
import { ArriveListScreen } from './src/screens/ArriveListScreen';
import { runsOn } from './src/data/arrive';
import {
  StepsActiveScreen,
  StepsDoneScreen,
  StepsNudgeScreen,
  TaskDoneScreen,
  TaskDueScreen,
  TaskProofScreen,
} from './src/screens/MoveDoScreens';

const SCREENS: Record<RouteName, React.ComponentType> = {
  today: TodayScreen,
  newMission: NewMissionScreen,
  configure: ConfigureScreen,
  missionSet: MissionSetScreen,
  progress: ProgressScreen,
  rewards: RewardsScreen,
  wakeQr: WakeQrScreen,
  wakeSetup: WakeSetupScreen,
  wakeRing: WakeRingScreen,
  wakeHunt: WakeHuntScreen,
  wakeScan: WakeScanScreen,
  wakeFound: WakeFoundScreen,
  arriveList: ArriveListScreen,
  arriveSetup: ArriveSetupScreen,
  arriveActive: ArriveActiveScreen,
  arriveLate: ArriveLateScreen,
  arriveDone: ArriveDoneScreen,
  stepsActive: StepsActiveScreen,
  stepsNudge: StepsNudgeScreen,
  stepsDone: StepsDoneScreen,
  taskDue: TaskDueScreen,
  taskProof: TaskProofScreen,
  taskDone: TaskDoneScreen,
};

// Screens with a dark background — the container matches so dark→dark transitions don't flash.
const DARK: RouteName[] = ['wakeSetup', 'wakeRing', 'wakeHunt', 'wakeScan', 'arriveLate', 'stepsNudge', 'taskDue', 'taskProof'];

setupNotifications();

// Screens that belong to a ringing alarm; from anywhere else the alarm takes over the app.
const WAKE_ROUTES: RouteName[] = ['wakeSetup', 'wakeRing', 'wakeHunt', 'wakeScan', 'wakeQr', 'wakeFound'];

// The wake alarm: once its time comes, it opens the ringing screen from any page and rings with sound,
// vibration and haptics until the TV is scanned. Also keeps tomorrow's alarm scheduled.
function useWakeAlarm() {
  const { ready, live, alarms, targetPhrase, proved, proofs, route, go, wakeStoppedAt } = useApp();
  // When the wake mission was last finished (proved or stopped). An alarm that rang after this still needs proving,
  // even if the mission was already done earlier today (a second alarm, or a test alarm).
  const lastDone = Math.max(proved.wake ? proofs.wake?.at ?? 0 : 0, wakeStoppedAt ?? 0);
  const [due, setDue] = useState(false);
  const ringing = useRef(false);

  useEffect(() => {
    ringing.current = false;
    if (!ready || !live) {
      setDue(false);
      return;
    }
    let alive = true;
    const check = async () => {
      const byClock = alarms.some((a) => a.on && alarmDue(a, a.armedAt) && lastOccurrence(a) > lastDone);
      const kitAt = await firedKitAlarmAt().catch(() => null);
      const byKit = kitAt !== null && kitAt > lastDone;
      // Opened from the alarm's own buttons (system alarm, iPhone app only).
      const byButton = !!takeOpenedBy();
      if (kitAt !== null && kitAt <= lastDone) {
        // A system alarm for a mission that is already done: silence it and its follow-ups for today.
        await quietRingingAlarm().catch(() => {});
        await scheduleAlarms(alarms, targetPhrase).catch(() => {});
      }
      if (byClock || byKit || byButton) ringing.current = true;
      if (alive) setDue(ringing.current);
    };
    check();
    const timer = setInterval(check, 2000);
    const sub = RNAppState.addEventListener('change', (s) => s === 'active' && check());
    return () => {
      alive = false;
      clearInterval(timer);
      sub.remove();
    };
  }, [ready, live, alarms, targetPhrase, lastDone]);

  useEffect(() => {
    if (!ready || !live) return;
    const sync = () => ensureWake(alarms, targetPhrase).catch(() => {});
    sync();
    const sub = RNAppState.addEventListener('change', (s) => s === 'active' && sync());
    return () => sub.remove();
  }, [ready, live, alarms, targetPhrase, lastDone]);

  useEffect(() => {
    if (due && !WAKE_ROUTES.includes(route)) go('wakeRing');
  }, [due, route, go]);

  // While Earlybird rings in the foreground, silence the system (AlarmKit) alarm that is ringing too,
  // so there is one sound; the follow-up alarms stay set until the mission is done.
  useEffect(() => {
    if (!due) return;
    quietRingingAlarm().catch(() => {});
    const t = setInterval(() => quietRingingAlarm().catch(() => {}), 5000);
    return () => clearInterval(t);
  }, [due]);

  useAlarmRinging(due);
}

// Office check-in done in the background (geofence, real iPhone app only): count it when Earlybird opens.
function useBackgroundArrival() {
  const { ready, live, proved, prove, arriveBy, office, arriveMissions, activeArriveId } = useApp();
  const mission = arriveMissions.find((m) => m.id === activeArriveId);
  const today = !!mission && runsOn(mission);
  useEffect(() => {
    if (!ready || !live || !office || !today || proved.arrive) return;
    const check = async () => {
      const a = await todaysArrival();
      if (!a) return;
      const deadline = new Date(a.at);
      deadline.setHours(arriveBy.h, arriveBy.m, 0, 0);
      const lateMin = (a.at - deadline.getTime()) / 60000;
      const factor = lateMin <= 0 ? 1 : lateMin <= 15 ? 0.5 : 0;
      prove('arrive', { factor, proof: { note: lateMin <= 0 ? `${fmtMinutes(-lateMin)} early` : `${fmtMinutes(lateMin)} late` } });
    };
    check().catch(() => {});
    const sub = RNAppState.addEventListener('change', (s) => s === 'active' && check().catch(() => {}));
    return () => sub.remove();
  }, [ready, live, office, today, proved.arrive, prove, arriveBy]);
}

// Minimal navigator: render the top route and fade/slide it in whenever it changes.
function Navigator() {
  const { route, depth, ready, go } = useApp();

  // Tapping an alarm notification opens its mission screen.
  useEffect(() => (ready ? onNotificationTap(go) : undefined), [ready, go]);
  useWakeAlarm();
  useBackgroundArrival();
  const anim = useRef(new Animated.Value(1)).current;
  const prevDepth = useRef(depth);
  const dir = useRef(1);

  useEffect(() => {
    dir.current = depth >= prevDepth.current ? 1 : -1;
    prevDepth.current = depth;
    anim.setValue(0);
    Animated.timing(anim, { toValue: 1, duration: 320, easing: Easing.out(Easing.cubic), useNativeDriver: ND }).start();
  }, [route, depth, anim]);

  const Current = SCREENS[route];
  if (!ready) return <View style={[styles.fill, { backgroundColor: colors.paper }]} />;
  return (
    <View style={[styles.fill, { backgroundColor: DARK.includes(route) ? colors.night : colors.paper }]}>
      <Animated.View
        key={`${route}-${depth}`}
        style={[
          styles.fill,
          {
            opacity: anim,
            transform: [{ translateX: anim.interpolate({ inputRange: [0, 1], outputRange: [dir.current * 24, 0] }) }],
          },
        ]}
      >
        <Current />
      </Animated.View>
    </View>
  );
}

// On a desktop browser, show the app inside a phone-sized frame so it reads like a mobile app.
function DeviceFrame({ children }: { children: React.ReactNode }) {
  const { width, height } = useWindowDimensions();
  if (Platform.OS !== 'web' || width <= 500) return <>{children}</>;
  const h = Math.min(WEB_FRAME.height, height - 40);
  return (
    <View style={styles.webBg}>
      <View style={[styles.phone, { width: WEB_FRAME.width, height: h }]}>{children}</View>
    </View>
  );
}

initGeminiKey().catch(() => {});

export default function App() {
  return (
    <SafeAreaProvider>
      <AppStateProvider>
        <DeviceFrame>
          <Navigator />
        </DeviceFrame>
      </AppStateProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1 },
  webBg: { flex: 1, backgroundColor: '#D6D6D6', alignItems: 'center', justifyContent: 'center' },
  phone: {
    borderRadius: 48,
    overflow: 'hidden',
    borderWidth: 10,
    borderColor: colors.night,
    backgroundColor: colors.paper,
    shadowColor: '#000',
    shadowOpacity: 0.25,
    shadowRadius: 40,
    shadowOffset: { width: 0, height: 20 },
  },
});
