import React, { useEffect, useRef, useState } from 'react';
import { Animated, Easing, LayoutChangeEvent, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { useApp } from '../state/AppState';
import { colors, ND, type } from '../theme';
import { Screen, IconButton } from '../components/Screen';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { LivingRoom, TV_BOX, TvThumb } from '../components/Illustrations';
import { AlarmClock, EarnedCard, MissionTag, Pop, RingingPill, Ring, StatTile, Stats } from '../components/UI';

const ROUTE_STEPS = 12;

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

// ───────────────────────── Set your wake spot ─────────────────────────

export function WakeSetupScreen() {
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
        <Button
          label={label}
          disabled={walked !== null && !recorded}
          onPress={() => (recorded ? replace('wakeRing') : setWalked(0))}
          style={{ marginTop: 4 }}
        />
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

// ───────────────────────── Ringing ─────────────────────────

export function WakeRingScreen() {
  const { replace } = useApp();
  return (
    <Screen dark gap={16}>
      <MissionTag label="Wake-up mission" color={colors.wakeLine} text={colors.wakeSoft} />
      <AlarmClock time="7:00" meridiem="AM" outer="#2A2966" inner="#4A48B0" icon={<Icon name="alarm" size={30} color={colors.wakeLine} />} />
      <View style={{ gap: 10 }}>
        <Text style={[type.display, { color: colors.white }]}>Good morning.</Text>
        <Text style={{ fontSize: 18, lineHeight: 26, color: colors.nightText2 }}>Walk to your TV and scan it. That's the only way to stop the alarm.</Text>
      </View>
      <TargetCard eyebrow="Go here" detail="About 12 steps from bed" />
      <Button label="I'm up, let's go" variant="inverse" onPress={() => replace('wakeHunt')} />
      <Text style={{ textAlign: 'center', fontSize: 14, color: colors.nightText4 }}>Snooze isn't available on missions</Text>
    </Screen>
  );
}

function TargetCard({ eyebrow, detail }: { eyebrow: string; detail: string }) {
  return (
    <View style={st.target}>
      <TvThumb />
      <View style={{ flex: 1, gap: 3 }}>
        <Text style={[type.eyebrow, { letterSpacing: 1.4, color: colors.wakeSoft }]}>{eyebrow}</Text>
        <Text style={[type.heading, { color: colors.white }]}>Living room TV</Text>
        <Text style={[type.small, { color: colors.nightText3 }]}>{detail}</Text>
      </View>
    </View>
  );
}

// ───────────────────────── Walk to the TV ─────────────────────────

export function WakeHuntScreen() {
  const { replace } = useApp();
  const [left, setLeft] = useState(ROUTE_STEPS);
  useEffect(() => {
    if (left <= 0) return;
    const t = setTimeout(() => setLeft((l) => l - 1), left === ROUTE_STEPS ? 900 : 520);
    return () => clearTimeout(t);
  }, [left]);

  const hint = left === 0 ? "You're there. Point your camera at the TV." : left > 6 ? 'Out of the bedroom, the TV is on your left.' : 'Keep going. Almost there.';
  const time = left > 6 ? '7:01 AM' : '7:02 AM';

  return (
    <Screen dark gap={18}>
      <RingingPill time={time} />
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
        <View style={st.scanStatus}>
          <View style={[st.check, { width: 36, height: 36, borderRadius: 18, backgroundColor: found ? colors.wake : '#333333' }]}>
            <Icon name={found ? 'check' : 'scan'} size={18} strokeWidth={found ? 3 : 2.2} color={colors.white} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.white }}>{found ? 'TV recognised. You made it.' : 'Looking for your TV…'}</Text>
            <Text style={{ fontSize: 13, color: colors.nightText2 }}>{found ? 'Collect the coupon to stop the alarm' : 'Hold your phone up so the TV is in view'}</Text>
          </View>
        </View>
        <Pressable onPress={collect} disabled={!found} accessibilityRole="button" accessibilityLabel="Collect coupon and stop alarm" style={({ pressed }) => [st.shutter, { opacity: found ? 1 : 0.4 }, pressed && { transform: [{ scale: 0.94 }] }]}>
          <View style={st.shutterInner} />
        </Pressable>
      </View>
    </View>
  );
}

// ───────────────────────── Proved ─────────────────────────

export function WakeFoundScreen() {
  const { goHome, lastEarned, streak } = useApp();
  const earned = lastEarned.wake ?? { base: 20, streak: 4, perfect: 0, total: 24 };
  return (
    <Screen gap={16}>
      <View style={{ flex: 1, minHeight: 330, alignItems: 'center', justifyContent: 'center', gap: 18 }}>
        <View style={{ width: 220, height: 150 }}>
          <View style={st.photo}>
            <TvThumb width={212} height={142} />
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
        <Text style={{ fontSize: 16, color: colors.ink2, textAlign: 'center' }}>You reached your TV at 7:02 AM</Text>
      </View>
      <EarnedCard earned={earned} what="waking up" title="Morning coupon collected" bg={colors.successDeep} fg={colors.white} />
      <Stats>
        <StatTile value="2 min" label="bed to TV" />
        <StatTile value="12" label="steps" />
        <StatTile value={`${streak + 1}`} label="day streak" />
      </Stats>
      <Button label="Back to Today" onPress={goHome} />
    </Screen>
  );
}

const st = StyleSheet.create({
  recognised: { position: 'absolute', flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: colors.wake, borderRadius: 999, paddingVertical: 6, paddingHorizontal: 11 },
  recognisedText: { color: colors.white, fontSize: 12, fontWeight: '700' },
  camHeader: { position: 'absolute', left: 20, right: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  glassPill: { backgroundColor: 'rgba(0,0,0,0.55)', borderRadius: 999, paddingVertical: 9, paddingHorizontal: 14 },
  sheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.white, borderTopLeftRadius: 32, borderTopRightRadius: 32, paddingTop: 24, paddingHorizontal: 20, gap: 14 },
  check: { width: 28, height: 28, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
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
