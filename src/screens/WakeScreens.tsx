import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, Animated, Easing, Image, LayoutChangeEvent, Pressable, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import QRCode from 'react-native-qrcode-svg';
import { Clock, fmtClock, fmtTime, meridiem, useApp } from '../state/AppState';
import { defaultName, newAlarmId, SCAN_KINDS, ScanKind, ScanTarget, targetPhrase, targetTitle, WakeAlarm } from '../data/wake';
import { TimePickerSheet } from '../components/TimePicker';
import { colors, ND, type } from '../theme';
import { Header, IconButton, Screen, Spacer } from '../components/Screen';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { LivingRoom, TV_BOX, TvThumb } from '../components/Illustrations';
import { AlarmClock, Card, EarnedCard, Eyebrow, MissionTag, Pop, RingingPill, Ring, StatTile, Stats } from '../components/UI';
import { LiveCamera, LiveCameraHandle } from '../components/LiveCamera';
import { dataUri, shrink } from '../device/photo';
import { checkSameTv, describeGeminiError, hasGeminiKey } from '../device/gemini';
import { askNotifications, scheduleAlarms } from '../device/notify';
import { useStepsSince } from '../device/steps';
import { lastOccurrence } from '../device/alarm';

const ROUTE_STEPS = 12;
const qrValue = (code: string) => `earlybird:wake:${code}`;

// The camera scene is drawn in 390×844 space and cropped to fill ("slice"); map design coordinates to the screen.
function useSceneFrame() {
  const [size, setSize] = useState({ w: 390, h: 844 });
  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const k = Math.max(size.w / 390, size.h / 844);
  const ox = (size.w - 390 * k) / 2;
  const oy = (size.h - 844 * k) / 2;
  const box = { left: ox + TV_BOX.x * k, top: oy + TV_BOX.y * k, width: TV_BOX.w * k, height: TV_BOX.h * k };
  return { size, onLayout, box };
}

// In live mode, frame the middle of the camera view.
function centerBox(size: { w: number; h: number }) {
  const width = size.w * 0.72;
  const height = width * 0.62;
  return { left: (size.w - width) / 2, top: size.h * 0.3, width, height };
}

function Brackets({ box, color }: { box: { left: number; top: number; width: number; height: number }; color: string }) {
  const pad = 12;
  const arm = 26;
  const b = { position: 'absolute' as const, width: arm, height: arm, borderColor: color };
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: box.left - pad, top: box.top - pad, width: box.width + pad * 2, height: box.height + pad * 2 }}>
      <View style={[b, { left: 0, top: 0, borderTopWidth: 4, borderLeftWidth: 4, borderTopLeftRadius: 10 }]} />
      <View style={[b, { right: 0, top: 0, borderTopWidth: 4, borderRightWidth: 4, borderTopRightRadius: 10 }]} />
      <View style={[b, { left: 0, bottom: 0, borderBottomWidth: 4, borderLeftWidth: 4, borderBottomLeftRadius: 10 }]} />
      <View style={[b, { right: 0, bottom: 0, borderBottomWidth: 4, borderRightWidth: 4, borderBottomRightRadius: 10 }]} />
    </View>
  );
}

// The saved photo of the user's TV, or the drawn stand-in.
function SpotThumb({ width = 120, height = 80 }: { width?: number; height?: number }) {
  const { tvPhoto, live } = useApp();
  if (live && tvPhoto) return <Image source={{ uri: dataUri(tvPhoto) }} style={{ width, height, borderRadius: 12 }} />;
  return <TvThumb width={width} height={height} />;
}

// ───────────────────────── Set your wake spot ─────────────────────────

export function WakeSetupScreen() {
  const { live } = useApp();
  return live ? <WakeSetupLive /> : <WakeSetupDemo />;
}

function WakeSetupDemo() {
  const { back, replace } = useApp();
  const insets = useSafeAreaInsets();
  const { size, onLayout, box } = useSceneFrame();
  const [walked, setWalked] = useState<number | null>(null); // null = not started

  useEffect(() => {
    if (walked === null || walked >= ROUTE_STEPS) return;
    const t = setTimeout(() => setWalked((w) => (w ?? 0) + 1), 180);
    return () => clearTimeout(t);
  }, [walked]);

  const recorded = walked === ROUTE_STEPS;
  const label = walked === null ? 'Record my route' : recorded ? 'Try tomorrow’s alarm' : `Recording… ${walked} steps`;

  return (
    <View style={{ flex: 1, backgroundColor: '#0D0D0D' }} onLayout={onLayout}>
      <StatusBar style="light" />
      <LivingRoom width={size.w} height={size.h} style={StyleSheet.absoluteFill} />
      <View style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.12)' }]} pointerEvents="none" />
      <View pointerEvents="none" style={{ position: 'absolute', left: box.left - 12, top: box.top - 12, width: box.width + 24, height: box.height + 24, borderRadius: 10, backgroundColor: 'rgba(94,92,230,0.18)' }} />
      <Brackets box={box} color={colors.white} />
      <View style={[st.recognised, { left: box.left - 12, top: box.top - 48 }]}>
        <Icon name="check" size={13} strokeWidth={3} color={colors.white} />
        <Text style={st.recognisedText}>TV recognised</Text>
      </View>

      <View style={[st.camHeader, { top: Math.max(insets.top, 20) }]}>
        <IconButton icon="close" onPress={back} dark label="Close" size={44} />
        <View style={st.glassPill}>
          <Text style={{ color: colors.white, fontSize: 13, fontWeight: '700' }}>Step {recorded ? 2 : 1} of 2</Text>
        </View>
      </View>

      <View style={[st.sheet, { paddingBottom: Math.max(insets.bottom, 24) }]}>
        <View style={{ gap: 6 }}>
          <Text style={[type.eyebrow, { color: colors.wakeText }]}>Your wake spot</Text>
          <Text style={[type.title, { color: colors.ink }]}>Make your TV the finish line</Text>
          <Text style={[type.label, { fontWeight: '400', lineHeight: 22, color: colors.ink2 }]}>
            Every morning the alarm only stops when you're standing here and scan it. No home scan needed.
          </Text>
        </View>
        <View style={{ gap: 10 }}>
          <Checkpoint done label="Photo of your TV saved" />
          <Checkpoint done={recorded} n={2} label={recorded ? 'Route recorded · 12 steps from bed' : 'Walk once from your bed to the TV'} />
        </View>
        <Button label={label} disabled={walked !== null && !recorded} onPress={() => (recorded ? replace('wakeRing') : setWalked(0))} style={{ marginTop: 4 }} />
      </View>
    </View>
  );
}

// Wake-up setup: the list of alarms (each with an on/off switch, deletable) and what you scan to stop them.
function WakeSetupLive() {
  const { back, replace, alarms, target, update, setDraftKind, go } = useApp();
  const [kind, setKind] = useState<ScanKind>(target?.kind ?? 'tv');
  const [name, setName] = useState(target?.name ?? 'TV');
  const [photo, setPhoto] = useState<string | null>(target?.photo ?? null);
  const [shooting, setShooting] = useState(false);
  const [adding, setAdding] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const ask = SCAN_KINDS.find((k) => k.kind === kind)!.askName;
  const draft: ScanTarget = { kind, name: name.trim() || defaultName(kind), photo };

  // Alarm changes take effect at once.
  const saveAlarms = async (list: WakeAlarm[]) => {
    update({ alarms: list });
    if (list.some((a) => a.on) && !(await askNotifications())) setError('Allow notifications in Settings so the alarm can ring.');
    await scheduleAlarms(list, targetPhrase(target ?? draft)).catch(() => {});
  };
  const addAlarm = (c: Clock) => {
    setAdding(false);
    const same = alarms.find((a) => a.h === c.h && a.m === c.m);
    if (same) return saveAlarms(alarms.map((a) => (a.id === same.id ? { ...a, on: true, armedAt: Date.now() } : a)));
    const list = [...alarms, { id: newAlarmId(), h: c.h, m: c.m, on: true, armedAt: Date.now() }].sort((a, b) => a.h * 60 + a.m - (b.h * 60 + b.m));
    saveAlarms(list);
  };
  const toggle = (id: string, on: boolean) => saveAlarms(alarms.map((a) => (a.id === id ? { ...a, on, armedAt: on ? Date.now() : a.armedAt } : a)));
  const remove = (a: WakeAlarm) =>
    Alert.alert(`Delete the ${fmtClock(a)} ${meridiem(a)} alarm?`, 'It won’t ring again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => saveAlarms(alarms.filter((x) => x.id !== a.id)) },
    ]);

  const pick = (k: ScanKind) => {
    if (k === kind) return;
    setKind(k);
    setName(defaultName(k));
    setPhoto(k === target?.kind ? target.photo : null); // a new kind of thing needs a new photo
    setError('');
  };

  const done = async () => {
    setError('');
    if ((kind === 'pet' || kind === 'other') && !name.trim()) return setError(kind === 'pet' ? 'Give your pet’s name.' : 'Give it a name, like “coffee machine”.');
    if (!photo) return setError(`Take a photo of ${targetPhrase(draft)} first.`);
    setBusy(true);
    update({ target: draft });
    await scheduleAlarms(alarms, targetPhrase(draft)).catch(() => {});
    setBusy(false);
    if (alarms.some((a) => a.on)) {
      setDraftKind('wake');
      replace('missionSet');
    } else back();
  };

  if (shooting) return <TargetCamera phrase={targetPhrase(draft)} onCancel={() => setShooting(false)} onPhoto={(p) => (setPhoto(p), setShooting(false))} />;

  return (
    <Screen gap={18}>
      <Header title="Wake-up" dot={colors.wake} onBack={back} />

      <View style={{ gap: 10 }}>
        <Eyebrow>Alarms</Eyebrow>
        <Card style={{ paddingVertical: 4 }}>
          {alarms.length ? (
            alarms.map((a, i) => (
              <View key={a.id} style={[st.alarmRow, i < alarms.length - 1 && st.alarmDivider]}>
                <View style={{ flex: 1 }}>
                  <Text style={[st.alarmTime, !a.on && { color: colors.ink3 }]}>
                    {fmtClock(a)} <Text style={{ fontSize: 18 }}>{meridiem(a)}</Text>
                  </Text>
                  <Text style={{ fontSize: 13, color: colors.ink2 }}>{a.on ? 'Every day' : 'Off'}</Text>
                </View>
                <Pressable onPress={() => remove(a)} hitSlop={10} accessibilityRole="button" accessibilityLabel={`Delete ${fmtClock(a)} ${meridiem(a)} alarm`} style={st.trash}>
                  <Icon name="trash" size={20} color={colors.ink2} />
                </Pressable>
                <Switch
                  value={a.on}
                  onValueChange={(on) => toggle(a.id, on)}
                  trackColor={{ true: colors.wake, false: colors.soft }}
                  accessibilityLabel={`${fmtClock(a)} ${meridiem(a)} alarm`}
                />
              </View>
            ))
          ) : (
            <Text style={{ fontSize: 15, color: colors.ink2, paddingVertical: 14 }}>No alarms yet.</Text>
          )}
        </Card>
        <Button label="Add alarm" icon="plus" variant="ghost" onPress={() => setAdding(true)} />
        <TimePickerSheet visible={adding} title="New alarm" value={{ h: 7, m: 0 }} onCancel={() => setAdding(false)} onDone={addAlarm} />
      </View>

      <View style={{ gap: 10 }}>
        <Eyebrow>To stop it, scan</Eyebrow>
        <View style={st.pills}>
          {SCAN_KINDS.map((k) => (
            <Pressable
              key={k.kind}
              onPress={() => pick(k.kind)}
              accessibilityRole="radio"
              accessibilityState={{ selected: kind === k.kind }}
              style={[st.pill, kind === k.kind && st.pillOn]}
            >
              <Text style={[st.pillText, kind === k.kind && { color: colors.white }]}>{k.label}</Text>
            </Pressable>
          ))}
        </View>
        {ask ? (
          <TextInput
            value={name}
            onChangeText={setName}
            placeholder={ask}
            placeholderTextColor={colors.ink3}
            autoCapitalize={kind === 'pet' ? 'words' : 'sentences'}
            returnKeyType="done"
            style={st.nameInput}
            accessibilityLabel={ask}
          />
        ) : null}
        <Card style={{ padding: 12, gap: 12 }}>
          {photo ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <Image source={{ uri: dataUri(photo) }} style={st.thumb} />
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={[type.label, { color: colors.ink }]}>{targetTitle(draft)}</Text>
                <Text style={{ fontSize: 13, color: colors.ink2 }}>Photo saved</Text>
              </View>
              <Pressable onPress={() => setShooting(true)} hitSlop={8} accessibilityRole="button">
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.ink }}>Retake</Text>
              </Pressable>
            </View>
          ) : (
            <Button label={`Take a photo of ${targetPhrase(draft)}`} icon="scan" variant="ghost" onPress={() => setShooting(true)} />
          )}
          <Text style={{ fontSize: 13, lineHeight: 19, color: colors.ink2 }}>
            {kind === 'pet'
              ? 'Each morning, find your pet and photograph them. Gemini checks it’s the same animal.'
              : 'Stand where you’ll be in the morning. The alarm stops when you photograph it again and Gemini confirms it’s the same one.'}
          </Text>
        </Card>
        <Pressable onPress={() => go('wakeQr')} accessibilityRole="button">
          <Text style={{ fontSize: 14, color: colors.ink2 }}>
            No internet in the morning? <Text style={{ fontWeight: '700', color: colors.ink, textDecorationLine: 'underline' }}>Print a backup QR code</Text>
          </Text>
        </Pressable>
      </View>

      <Spacer />
      {error ? <Text style={{ fontSize: 14, color: colors.ink, fontWeight: '600' }}>{error}</Text> : null}
      <Button label={busy ? 'One moment…' : 'Done'} disabled={busy} onPress={done} />
    </Screen>
  );
}

// Full-screen camera for the setup photo of the target.
function TargetCamera({ phrase, onCancel, onPhoto }: { phrase: string; onCancel: () => void; onPhoto: (b64: string) => void }) {
  const insets = useSafeAreaInsets();
  const cam = useRef<LiveCameraHandle>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const snap = async () => {
    setBusy(true);
    setError('');
    try {
      const uri = await cam.current?.takePhoto();
      if (!uri) throw new Error('No photo');
      onPhoto(await shrink(uri));
    } catch {
      setError('Could not take the photo. Try again.');
      setBusy(false);
    }
  };
  return (
    <View style={{ flex: 1, backgroundColor: '#0D0D0D' }}>
      <StatusBar style="light" />
      <LiveCamera ref={cam} style={StyleSheet.absoluteFill} />
      <View style={[st.camHeader, { top: Math.max(insets.top, 20) }]}>
        <IconButton icon="close" onPress={onCancel} dark label="Cancel" size={44} />
      </View>
      <View style={[st.scanBottom, { bottom: Math.max(insets.bottom, 28) }]}>
        <View style={st.glassPill}>
          <Text style={{ color: colors.white, fontSize: 14, fontWeight: '700' }}>{error || `Fit ${phrase} in view`}</Text>
        </View>
        <Shutter onPress={snap} disabled={busy} label={`Photograph ${phrase}`} />
      </View>
    </View>
  );
}

function Checkpoint({ done, n, label }: { done?: boolean; n?: number; label: string }) {
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
      {done ? (
        <Pop>
          <View style={[st.check, { backgroundColor: colors.wake }]}>
            <Icon name="check" size={14} strokeWidth={3} color={colors.white} />
          </View>
        </Pop>
      ) : (
        <View style={[st.check, { borderWidth: 2, borderColor: colors.ink }]}>
          <Text style={{ fontSize: 13, fontWeight: '800', color: colors.ink }}>{n}</Text>
        </View>
      )}
      <Text style={[type.label, { color: colors.ink }]}>{label}</Text>
    </View>
  );
}

// ───────────────────────── Backup QR code ─────────────────────────

export function WakeQrScreen() {
  const { back, wakeCode } = useApp();
  return (
    <Screen gap={20}>
      <Header title="Backup QR code" onBack={back} />
      <View style={{ alignItems: 'center', paddingTop: 12 }}>
        <View style={st.qrCard}>
          <QRCode value={qrValue(wakeCode)} size={220} color={colors.ink} backgroundColor={colors.white} />
        </View>
      </View>
      <View style={{ gap: 8 }}>
        <Text style={[type.title, { color: colors.ink }]}>Stick this on your TV</Text>
        <Text style={[type.body, { color: colors.ink2 }]}>
          If the photo check can't run (no internet, or no Gemini key), scanning this code stops the alarm instead.
        </Text>
        <Text style={[type.body, { color: colors.ink2 }]}>Take a screenshot, AirDrop it to your Mac and print it. Keep it by the TV, not by your bed.</Text>
      </View>
    </Screen>
  );
}

// ───────────────────────── Ringing ─────────────────────────

export function WakeRingScreen() {
  const { replace, wakeTime, live, alarms, targetPhrase } = useApp();
  // Show the alarm that is ringing: the one that went off most recently.
  const ringing = live ? [...alarms].filter((a) => a.on).sort((a, b) => lastOccurrence(b) - lastOccurrence(a))[0] : undefined;
  const shown = ringing ? { h: ringing.h, m: ringing.m } : wakeTime;
  return (
    <Screen dark gap={16}>
      <MissionTag label="Wake-up mission" color={colors.wakeLine} text={colors.wakeSoft} />
      <AlarmClock time={fmtClock(shown)} meridiem={meridiem(shown)} outer="#2A2966" inner="#4A48B0" icon={<Icon name="alarm" size={30} color={colors.wakeLine} />} />
      <View style={{ gap: 10 }}>
        <Text style={[type.display, { color: colors.white }]}>Good morning.</Text>
        <Text style={{ fontSize: 18, lineHeight: 26, color: colors.nightText2 }}>
          {live ? `Find ${targetPhrase} and scan it.` : 'Walk to your TV and scan it.'} That's the only way to stop the alarm.
        </Text>
      </View>
      <TargetCard eyebrow="Go here" detail={live ? 'Your wake spot' : 'About 12 steps from bed'} />
      <Button label="I'm up, let's go" variant="inverse" onPress={() => replace('wakeHunt')} />
      <Text style={{ textAlign: 'center', fontSize: 14, color: colors.nightText4 }}>Snooze isn't available on missions</Text>
      <EmergencyStop />
    </Screen>
  );
}

function TargetCard({ eyebrow, detail }: { eyebrow: string; detail: string }) {
  const { live, targetName } = useApp();
  return (
    <View style={st.target}>
      <SpotThumb />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[type.eyebrow, { letterSpacing: 1.4, color: colors.wakeSoft }]}>{eyebrow}</Text>
        <Text style={[type.heading, { color: colors.white }]}>{live ? targetName : 'Living room TV'}</Text>
        <Text style={[type.small, { color: colors.nightText3 }]}>{detail}</Text>
      </View>
    </View>
  );
}

// ───────────────────────── Walk to the TV ─────────────────────────

export function WakeHuntScreen() {
  const { replace, live, targetPhrase } = useApp();
  const [left, setLeft] = useState(ROUTE_STEPS);
  const walked = useStepsSince(live);
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (live || left <= 0) return;
    const t = setTimeout(() => setLeft((l) => l - 1), left === ROUTE_STEPS ? 900 : 520);
    return () => clearTimeout(t);
  }, [left, live]);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  if (live) {
    return (
      <Screen dark gap={18}>
        <RingingPill time={fmtTime(now)} />
        <View style={{ flex: 1, minHeight: 320, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
          <Ring size={260} stroke={16} progress={walked / ROUTE_STEPS} color={colors.wake} track={colors.wakeTrack}>
            <Text style={[type.mega, { color: colors.white, lineHeight: 92 }]}>{walked}</Text>
            <Text style={{ fontSize: 15, color: colors.nightText3 }}>{walked === 1 ? 'step walked' : 'steps walked'}</Text>
          </Ring>
          <Text style={{ fontSize: 16, lineHeight: 23, color: colors.nightText2, textAlign: 'center', maxWidth: 290 }}>
            Out of bed. Find {targetPhrase} and scan it when you can see it.
          </Text>
        </View>
        <TargetCard eyebrow="Your target" detail="Scan it when you can see it" />
        <Button label={`Scan ${targetPhrase}`} icon="scan" variant="inverse" onPress={() => replace('wakeScan')} />
      </Screen>
    );
  }

  const hint = left === 0 ? "You're there. Point your camera at the TV." : left > 6 ? 'Out of the bedroom, the TV is on your left.' : 'Keep going. Almost there.';
  return (
    <Screen dark gap={18}>
      <RingingPill time={left > 6 ? '7:01 AM' : '7:02 AM'} />
      <View style={{ flex: 1, minHeight: 320, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
        <Ring size={260} stroke={16} progress={(ROUTE_STEPS - left) / ROUTE_STEPS} color={colors.wake} track={colors.wakeTrack}>
          <Text style={[type.mega, { color: colors.white, lineHeight: 92 }]}>{left}</Text>
          <Text style={{ fontSize: 15, color: colors.nightText3 }}>{left === 1 ? 'step to your TV' : 'steps to your TV'}</Text>
        </Ring>
        <Text style={{ fontSize: 16, lineHeight: 23, color: colors.nightText2, textAlign: 'center', maxWidth: 290 }}>{hint}</Text>
      </View>
      <TargetCard eyebrow="Your target" detail="Scan it when you can see it" />
      <Button label="Scan the TV" icon="scan" variant="inverse" onPress={() => replace('wakeScan')} />
    </Screen>
  );
}

// ───────────────────────── Scan: TV recognised ─────────────────────────

export function WakeScanScreen() {
  const { live } = useApp();
  return live ? <WakeScanLive /> : <WakeScanDemo />;
}

function WakeScanDemo() {
  const { replace, prove } = useApp();
  const insets = useSafeAreaInsets();
  const { size, onLayout, box } = useSceneFrame();
  const [found, setFound] = useState(false);
  const glow = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    const t = setTimeout(() => setFound(true), 1300);
    return () => clearTimeout(t);
  }, []);
  useEffect(() => {
    if (!found) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(glow, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
        Animated.timing(glow, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [found, glow]);

  const collect = () => {
    if (!found) return;
    prove('wake');
    replace('wakeFound');
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#0D0D0D' }} onLayout={onLayout}>
      <StatusBar style="light" />
      <LivingRoom width={size.w} height={size.h} style={StyleSheet.absoluteFill} />
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(0,0,0,0.18)' }]} />
      <Brackets box={box} color={found ? colors.wake : colors.white} />

      {found ? (
        <Animated.View
          style={{
            position: 'absolute',
            left: box.left,
            top: box.top,
            width: box.width,
            height: box.height,
            transform: [{ scale: glow.interpolate({ inputRange: [0, 1], outputRange: [1, 1.03] }) }],
          }}
        >
          <Pop>
            <Pressable onPress={collect} accessibilityRole="button" accessibilityLabel="Collect the good-morning coupon, plus 20 points" style={[st.coupon, { width: box.width, height: box.height }]}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Icon name="sun" size={12} strokeWidth={2.4} color={colors.wakeSoft} />
                <Text style={st.couponEyebrow}>Morning coupon</Text>
              </View>
              <Text style={st.couponPts}>+20 pts</Text>
              <View style={st.couponTap}>
                <Text style={{ fontSize: 10, fontWeight: '700', color: colors.white }}>Tap to collect</Text>
              </View>
            </Pressable>
          </Pop>
        </Animated.View>
      ) : null}

      <View style={{ position: 'absolute', left: 0, right: 0, top: Math.max(insets.top, 20) }}>
        <RingingPill time="7:02 AM" glass />
      </View>

      <View style={[st.scanBottom, { bottom: Math.max(insets.bottom, 28) }]}>
        <ScanStatus
          tone={found ? 'ok' : 'idle'}
          title={found ? 'TV recognised. You made it.' : 'Looking for your TV…'}
          detail={found ? 'Collect the coupon to stop the alarm' : 'Hold your phone up so the TV is in view'}
        />
        <Shutter onPress={collect} disabled={!found} label="Collect coupon and stop alarm" />
      </View>
    </View>
  );
}

type Check = { tone: 'idle' | 'busy' | 'ok' | 'no'; title: string; detail: string };

function WakeScanLive() {
  const { replace, prove, tvPhoto, wakeCode, target, targetPhrase } = useApp();
  const insets = useSafeAreaInsets();
  const cam = useRef<LiveCameraHandle>(null);
  const done = useRef(false);
  const [size, setSize] = useState({ w: 390, h: 844 });
  const [now, setNow] = useState(Date.now());
  const [check, setCheck] = useState<Check>({
    tone: 'idle',
    title: `Point your camera at ${targetPhrase}`,
    detail: hasGeminiKey() ? 'Then tap the shutter. Or scan your backup QR code.' : 'No Gemini key set, so scan your backup QR code.',
  });

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 15000);
    return () => clearInterval(t);
  }, []);

  const finish = (photo?: string) => {
    if (done.current) return;
    done.current = true;
    prove('wake', { proof: { photo } });
    replace('wakeFound');
  };

  const onQr = (data: string) => {
    if (data === qrValue(wakeCode)) finish();
  };

  const snap = async () => {
    if (check.tone === 'busy') return;
    if (!tvPhoto) return setCheck({ tone: 'no', title: 'No wake spot yet', detail: 'Set it up first: New mission → Wake up.' });
    setCheck({ tone: 'busy', title: 'Checking with Gemini…', detail: 'Comparing with your setup photo' });
    try {
      const uri = await cam.current?.takePhoto();
      if (!uri) throw new Error('No photo');
      const b64 = await shrink(uri);
      const res = await checkSameTv(tvPhoto, b64, target ?? undefined);
      if (res.same) return finish(b64);
      setCheck({ tone: 'no', title: `That doesn't look like ${targetPhrase}`, detail: res.reason || 'Stand where you took the setup photo and try again.' });
    } catch (e) {
      setCheck({ tone: 'no', ...describeGeminiError(e) });
    }
  };

  const box = centerBox(size);
  return (
    <View style={{ flex: 1, backgroundColor: '#0D0D0D' }} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      <StatusBar style="light" />
      <LiveCamera ref={cam} style={StyleSheet.absoluteFill} onQr={onQr} />
      <Brackets box={box} color={check.tone === 'ok' ? colors.wake : colors.white} />
      <View style={{ position: 'absolute', left: 0, right: 0, top: Math.max(insets.top, 20) }}>
        <RingingPill time={fmtTime(now)} glass />
      </View>
      <View style={[st.scanBottom, { bottom: Math.max(insets.bottom, 28) }]}>
        <ScanStatus {...check} />
        <Shutter onPress={snap} disabled={check.tone === 'busy'} label={`Photograph ${targetPhrase} to stop the alarm`} />
        <EmergencyStop />
      </View>
    </View>
  );
}

// Kill switch for when the TV check can't work (no internet, Gemini down, camera broken). Press and hold
// for 2 seconds so it can't be tapped half-asleep. Stops today's alarm without points; tomorrow's stays set.
const HOLD_MS = 2000;
export function EmergencyStop() {
  const { stopAlarm, live, goHome } = useApp();
  const fill = useRef(new Animated.Value(0)).current;
  const [holding, setHolding] = useState(false);
  const start = () => {
    setHolding(true);
    Animated.timing(fill, { toValue: 1, duration: HOLD_MS, easing: Easing.linear, useNativeDriver: false }).start(({ finished }) => {
      if (finished) {
        fill.setValue(0);
        setHolding(false);
        if (live) stopAlarm();
        else goHome();
      }
    });
  };
  const cancel = () => {
    fill.stopAnimation();
    Animated.timing(fill, { toValue: 0, duration: 200, useNativeDriver: false }).start();
    setHolding(false);
  };
  return (
    <Pressable onPressIn={start} onPressOut={cancel} accessibilityRole="button" accessibilityLabel="Emergency stop. Press and hold for 2 seconds to stop the alarm without points"
      style={st.kill}>
      <Animated.View style={[st.killFill, { width: fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }]} />
      <Icon name="close" size={14} strokeWidth={2.6} color={colors.nightText2} />
      <Text style={{ fontSize: 13, fontWeight: '600', color: colors.nightText2 }}>
        {holding ? 'Keep holding…' : 'Emergency stop · hold 2 s (no points)'}
      </Text>
    </Pressable>
  );
}

function ScanStatus({ tone, title, detail }: Check) {
  const bg = tone === 'ok' ? colors.wake : tone === 'no' ? colors.alert : '#333333';
  return (
    <View style={st.scanStatus}>
      <View style={[st.check, { width: 36, height: 36, borderRadius: 18, backgroundColor: bg }]}>
        {tone === 'busy' ? (
          <ActivityIndicator color={colors.white} />
        ) : (
          <Icon name={tone === 'ok' ? 'check' : tone === 'no' ? 'close' : 'scan'} size={18} strokeWidth={tone === 'idle' ? 2.2 : 3} color={colors.white} />
        )}
      </View>
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={{ fontSize: 16, fontWeight: '700', color: colors.white }}>{title}</Text>
        <Text style={{ fontSize: 13, color: colors.nightText2 }}>{detail}</Text>
      </View>
    </View>
  );
}

function Shutter({ onPress, disabled, label }: { onPress: () => void; disabled?: boolean; label: string }) {
  return (
    <Pressable onPress={onPress} disabled={disabled} accessibilityRole="button" accessibilityLabel={label} style={({ pressed }) => [st.shutter, { opacity: disabled ? 0.4 : 1 }, pressed && { transform: [{ scale: 0.94 }] }]}>
      <View style={st.shutterInner} />
    </Pressable>
  );
}

// ───────────────────────── Proved ─────────────────────────

export function WakeFoundScreen() {
  const { goHome, lastEarned, streak, live, proofs, tvPhoto, targetPhrase } = useApp();
  const earned = lastEarned.wake ?? { base: 20, streak: 4, perfect: 0, total: 24 };
  const proof = proofs.wake;
  const photo = live ? proof?.photo ?? tvPhoto : null;
  const at = live && proof ? fmtTime(proof.at) : '7:02 AM';
  return (
    <Screen gap={16}>
      <View style={{ flex: 1, minHeight: 330, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
        <View style={{ width: 220, height: 150 }}>
          <View style={st.photo}>
            {photo ? <Image source={{ uri: dataUri(photo) }} style={{ width: 212, height: 142 }} /> : <TvThumb width={212} height={142} />}
          </View>
          <View style={st.photoBadge}>
            <Pop delay={250}>
              <View style={[st.check, { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.success }]}>
                <Icon name="check" size={24} strokeWidth={3} color={colors.ink} />
              </View>
            </Pop>
          </View>
        </View>
        <Text style={[type.display, { color: colors.ink, textAlign: 'center' }]}>Alarm off.</Text>
        <Text style={{ fontSize: 16, color: colors.ink2, textAlign: 'center' }}>{live ? `You found ${targetPhrase} at ${at}` : `You reached your TV at ${at}`}</Text>
      </View>
      <EarnedCard earned={earned} what="waking up" title="Morning coupon collected" bg={colors.successDeep} fg={colors.white} />
      <Stats>
        {live ? <StatTile value={at} label="alarm off" /> : <StatTile value="2 min" label="bed to TV" />}
        {live ? null : <StatTile value="12" label="steps" />}
        <StatTile value={`${streak + 1}`} label="day streak" />
      </Stats>
      <Button label="Back to Today" onPress={goHome} />
    </Screen>
  );
}

const st = StyleSheet.create({
  alarmRow: { flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 },
  alarmDivider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  alarmTime: { fontSize: 32, fontWeight: '800', letterSpacing: -1, color: colors.ink, fontVariant: ['tabular-nums'] },
  trash: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { paddingHorizontal: 16, paddingVertical: 10, borderRadius: 999, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardLine },
  pillOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  pillText: { fontSize: 15, fontWeight: '700', color: colors.ink },
  nameInput: { fontSize: 16, color: colors.ink, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.cardLine, backgroundColor: colors.white },
  thumb: { width: 64, height: 64, borderRadius: 12, backgroundColor: colors.soft },
  kill: { alignSelf: 'center', flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingVertical: 9, borderRadius: 999, borderWidth: 1, borderColor: 'rgba(255,255,255,0.22)', overflow: 'hidden' },
  killFill: { position: 'absolute', left: 0, top: 0, bottom: 0, backgroundColor: 'rgba(255,69,58,0.45)' },
  recognised: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.wake, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 11 },
  recognisedText: { color: colors.white, fontSize: 12, fontWeight: '700' },
  camHeader: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  glassPill: { backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 999, paddingVertical: 9, paddingHorizontal: 14 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.white, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingTop: 24, paddingHorizontal: 20, gap: 14 },
  check: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  timeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.cardLine,
    borderRadius: 18,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  qrCard: { padding: 20, borderRadius: 24, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.cardLine },
  target: { flexDirection: 'row', alignItems: 'center', gap: 14, backgroundColor: colors.night2, borderRadius: 20, paddingVertical: 10, paddingLeft: 10, paddingRight: 14 },
  coupon: {
    borderRadius: 2,
    backgroundColor: '#14133A',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
    shadowColor: colors.wake,
    shadowOpacity: 0.8,
    shadowRadius: 20,
    shadowOffset: { width: 0, height: 0 },
  },
  couponEyebrow: { fontSize: 9, fontWeight: '800', letterSpacing: 1.4, textTransform: 'uppercase', color: colors.wakeSoft },
  couponPts: { fontSize: 30, fontWeight: '800', letterSpacing: -1, lineHeight: 34, color: colors.white, textShadowColor: 'rgba(142,140,240,0.8)', textShadowRadius: 14 },
  couponTap: { marginTop: 3, borderWidth: 1, borderColor: colors.wakeLine, borderRadius: 999, paddingVertical: 3, paddingHorizontal: 10 },
  scanBottom: { position: 'absolute', left: 16, right: 16, alignItems: 'center', gap: 16 },
  scanStatus: {
    alignSelf: 'stretch',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: 'rgba(0,0,0,0.82)',
    borderWidth: 1,
    borderColor: colors.nightLine,
    borderRadius: 22,
    paddingVertical: 14,
    paddingHorizontal: 16,
  },
  shutter: { width: 78, height: 78, borderRadius: 39, borderWidth: 4, borderColor: colors.white, alignItems: 'center', justifyContent: 'center' },
  shutterInner: { width: 60, height: 60, borderRadius: 30, backgroundColor: colors.white },
  photo: {
    width: 220,
    height: 150,
    borderRadius: 20,
    borderWidth: 4,
    borderColor: colors.white,
    overflow: 'hidden',
    backgroundColor: colors.white,
    shadowColor: '#000',
    shadowOpacity: 0.15,
    shadowRadius: 30,
    shadowOffset: { width: 0, height: 10 },
  },
  photoBadge: { position: 'absolute', right: -12, bottom: -12, padding: 4, borderRadius: 26, backgroundColor: colors.white },
});

