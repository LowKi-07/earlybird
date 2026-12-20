import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { colors, type } from '../theme';
import { Icon } from './Icon';

type Props = {
  dark?: boolean;
  gap?: number;
  children: React.ReactNode;
  style?: ViewStyle;
};

// Page shell: background, safe areas and 20px gutters. Content scrolls on short phones;
// a <Spacer /> pushes the rest to the bottom on tall ones.
export function Screen({ dark, gap = 16, children, style }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <View style={[styles.root, { backgroundColor: dark ? colors.night : colors.paper }]}>
      <StatusBar style={dark ? 'light' : 'dark'} />
      <ScrollView
        contentContainerStyle={[
          styles.content,
          { gap, paddingTop: Math.max(insets.top, 20), paddingBottom: Math.max(insets.bottom, 24) },
          style,
        ]}
        showsVerticalScrollIndicator={false}
        bounces={false}
      >
        {children}
      </ScrollView>
    </View>
  );
}

export const Spacer = () => <View style={{ flex: 1 }} />;

type HeaderProps = {
  title?: string;
  dot?: string; // small colour dot before the title
  onBack?: () => void;
  icon?: 'back' | 'close';
  dark?: boolean;
};

export function Header({ title, dot, onBack, icon = 'back', dark }: HeaderProps) {
  const fg = dark ? colors.white : colors.ink;
  return (
    <View style={styles.header}>
      {onBack ? <IconButton icon={icon} onPress={onBack} dark={dark} label={icon === 'back' ? 'Back' : 'Close'} /> : <View style={{ width: 40 }} />}
      {title ? (
        <View style={styles.titleRow}>
          {dot ? <View style={[styles.dot, { backgroundColor: dot }]} /> : null}
          <Text style={[type.label, { color: fg }]} numberOfLines={1}>
            {title}
          </Text>
        </View>
      ) : null}
      <View style={{ width: 40 }} />
    </View>
  );
}

export function IconButton({
  icon,
  onPress,
  dark,
  label,
  size = 40,
}: {
  icon: 'back' | 'close';
  onPress: () => void;
  dark?: boolean;
  label: string;
  size?: number;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={8}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [
        styles.iconBtn,
        { width: size, height: size, borderRadius: size / 2, opacity: pressed ? 0.6 : 1 },
        dark ? { backgroundColor: colors.night3 } : { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardLine },
      ]}
    >
      <Icon name={icon} size={18} strokeWidth={2.4} color={dark ? colors.white : colors.ink} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  content: { flexGrow: 1, paddingHorizontal: 20 },
  header: { height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  titleRow: { flex: 1, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, paddingHorizontal: 8 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  iconBtn: { alignItems: 'center', justifyContent: 'center' },
});
