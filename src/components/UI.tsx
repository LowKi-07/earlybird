import React, { useEffect, useRef } from 'react';
import { Animated, Easing, StyleSheet, Text, TextStyle, View, ViewStyle } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { colors, ND, type } from '../theme';
import { Earned } from '../state/AppState';

export function Card({ children, style }: { children: React.ReactNode; style?: ViewStyle | ViewStyle[] }) {
  return <View style={[styles.card, style]}>{children}</View>;
}

export function Eyebrow({ children, color = colors.ink2, style }: { children: React.ReactNode; color?: string; style?: TextStyle }) {
  return <Text style={[type.eyebrow, { color }, style]}>{children}</Text>;
}

// Outlined pill at the top of alarm screens: "● WAKE-UP MISSION".
export function MissionTag({ label, color = colors.white, text = colors.white }: { label: string; color?: string; text?: string }) {
  return (
    <View style={styles.tagWrap}>
      <View style={[styles.tag, { borderColor: color }]}>
        <View style={[styles.tagDot, { backgroundColor: color }]} />
        <Text style={[type.eyebrow, { color: text }]}>{label}</Text>
      </View>
    </View>
  );
}

// Filled pill: "● Alarm still ringing · 7:01 AM".
export function RingingPill({ time, glass }: { time: string; glass?: boolean }) {
  return (
    <View style={styles.tagWrap}>
      <View style={[styles.ringing, glass && { backgroundColor: 'rgba(0,0,0,0.6)', borderColor: '#595959' }]}>
        <Blink>
          <View style={[styles.tagDot, { width: 8, height: 8, backgroundColor: colors.alert }]} />
        </Blink>
        <Text style={styles.ringingText}>Alarm still ringing · {time}</Text>
      </View>
    </View>
  );
}

function Blink({ children }: { children: React.ReactNode }) {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 0.25, duration: 500, useNativeDriver: ND }),
        Animated.timing(v, { toValue: 1, duration: 500, useNativeDriver: ND }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={{ opacity: v }}>{children}</Animated.View>;
}

// Big clock with concentric rings, gently pulsing: the centre of every ringing screen.
export function AlarmClock({
  time,
  meridiem,
  outer = '#262626',
  inner = '#404040',
  icon,
}: {
  time: string;
  meridiem: string;
  outer?: string;
  inner?: string;
  icon?: React.ReactNode;
}) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(v, { toValue: 1, duration: 1100, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
        Animated.timing(v, { toValue: 0, duration: 1100, easing: Easing.inOut(Easing.sin), useNativeDriver: ND }),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [v]);
  const scale = (k: number) => ({ transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1, k] }) }] });
  return (
    <View style={styles.clockArea}>
      <Animated.View style={[styles.circle, { width: 310, height: 310, borderRadius: 155, borderColor: outer }, scale(1.04)]} />
      <Animated.View style={[styles.circle, { width: 225, height: 225, borderRadius: 113, borderColor: inner }, scale(1.06)]} />
      {icon}
      <View style={styles.clockRow}>
        <Text style={[type.mega, { color: colors.white }]}>{time}</Text>
        <Text style={styles.meridiem}>{meridiem}</Text>
      </View>
    </View>
  );
}

// Progress ring with a centred label.
export function Ring({
  size,
  stroke,
  progress,
  color,
  track,
  fill = 'none',
  children,
}: {
  size: number;
  stroke: number;
  progress: number;
  color: string;
  track: string;
  fill?: string;
  children?: React.ReactNode;
}) {
  const r = (size - stroke) / 2 - 2;
  const c = 2 * Math.PI * r;
  const p = Math.max(0, Math.min(1, progress));
  return (
    <View style={{ width: size, height: size }}>
      <Svg width={size} height={size} style={StyleSheet.absoluteFill}>
        <Circle cx={size / 2} cy={size / 2} r={r} fill={fill} stroke={track} strokeWidth={stroke} />
        {p > 0 ? (
          <Circle
            cx={size / 2}
            cy={size / 2}
            r={r}
            fill="none"
            stroke={color}
            strokeWidth={stroke}
            strokeLinecap="round"
            strokeDasharray={`${c * p} ${c}`}
            transform={`rotate(-90 ${size / 2} ${size / 2})`}
          />
        ) : null}
      </Svg>
      <View style={[StyleSheet.absoluteFill, styles.center]}>{children}</View>
    </View>
  );
}

export function StatTile({ value, label }: { value: string; label: string }) {
  return (
    <View style={styles.stat}>
      <Text style={styles.statValue}>{value}</Text>
      <Text style={[type.small, { color: colors.ink2, fontSize: 12 }]}>{label}</Text>
    </View>
  );
}

export function Stats({ children }: { children: React.ReactNode }) {
  return <View style={{ flexDirection: 'row', gap: 10 }}>{children}</View>;
}

// "Earned +36 pts" card on the done screens.
export function EarnedCard({
  earned,
  what,
  title = 'Earned',
  bg = colors.ink,
  fg = colors.white,
  sub = colors.nightText3,
}: {
  earned: Earned;
  what: string;
  title?: string;
  bg?: string;
  fg?: string;
  sub?: string;
}) {
  const parts = [`${earned.base} for ${what}`, `+${earned.streak} streak bonus`];
  if (earned.perfect) parts.push(`+${earned.perfect} perfect day`);
  return (
    <View style={[styles.earned, { backgroundColor: bg }]}>
      <Text style={[type.eyebrow, { color: bg === colors.ink ? sub : fg }]}>{title}</Text>
      <Text style={[styles.earnedValue, { color: fg }]}>+{earned.total} pts</Text>
      <Text style={[type.small, { color: bg === colors.ink ? sub : fg, fontWeight: '500' }]}>{parts.join(' · ')}</Text>
    </View>
  );
}

// Pops in once on mount (used for success ticks).
export function Pop({ children, delay = 0 }: { children: React.ReactNode; delay?: number }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    Animated.spring(v, { toValue: 1, delay, friction: 5, tension: 120, useNativeDriver: ND }).start();
  }, [v, delay]);
  return (
    <Animated.View style={{ opacity: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1] }) }] }}>
      {children}
    </Animated.View>
  );
}

export function ProgressBar({ progress, track, fill, height = 6 }: { progress: number; track: string; fill: string; height?: number }) {
  return (
    <View style={{ height, borderRadius: height / 2, backgroundColor: track, overflow: 'hidden' }}>
      <View style={{ width: `${Math.round(Math.max(0, Math.min(1, progress)) * 100)}%`, height: '100%', backgroundColor: fill, borderRadius: height / 2 }} />
    </View>
  );
}

const styles = StyleSheet.create({
  card: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardLine, borderRadius: 24, padding: 18 },
  center: { alignItems: 'center', justifyContent: 'center' },
  tagWrap: { alignItems: 'center', paddingTop: 12 },
  tag: { flexDirection: 'row', alignItems: 'center', gap: 8, borderWidth: 1, borderRadius: 999, paddingVertical: 7, paddingHorizontal: 14 },
  tagDot: { width: 7, height: 7, borderRadius: 4 },
  ringing: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: colors.night2,
    borderWidth: 1,
    borderColor: colors.nightLine,
    borderRadius: 999,
    paddingVertical: 8,
    paddingHorizontal: 14,
  },
  ringingText: { color: colors.white, fontSize: 13, fontWeight: '700' },
  clockArea: { flex: 1, minHeight: 320, alignItems: 'center', justifyContent: 'center' },
  circle: { position: 'absolute', borderWidth: 1 },
  clockRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 6 },
  meridiem: { color: colors.nightText3, fontSize: 20, fontWeight: '700', marginTop: 20 },
  stat: { flex: 1, gap: 2, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardLine, borderRadius: 18, padding: 14 },
  statValue: { fontSize: 22, fontWeight: '800', color: colors.ink },
  earned: { borderRadius: 24, padding: 20, gap: 4 },
  earnedValue: { fontSize: 40, fontWeight: '800', letterSpacing: -1.5, lineHeight: 44 },
});
