import React from 'react';
import { Pressable, StyleSheet, Text, View, ViewStyle } from 'react-native';
import { colors } from '../theme';
import { Icon, IconName } from './Icon';

type Variant = 'primary' | 'inverse' | 'ghost' | 'ghostDark';

type Props = {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  icon?: IconName;
  disabled?: boolean;
  style?: ViewStyle;
};

const palette: Record<Variant, { bg: string; fg: string }> = {
  primary: { bg: colors.ink, fg: colors.white },
  inverse: { bg: colors.white, fg: colors.ink }, // for dark screens
  ghost: { bg: 'transparent', fg: colors.ink2 },
  ghostDark: { bg: 'transparent', fg: colors.nightText2 },
};

// 60px pill: the main action at the bottom of a screen. Ghost variants are 44px text buttons.
export function Button({ label, onPress, variant = 'primary', icon, disabled, style }: Props) {
  const p = palette[variant];
  const ghost = variant === 'ghost' || variant === 'ghostDark';
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [
        styles.base,
        {
          height: ghost ? 44 : 60,
          backgroundColor: p.bg,
          opacity: disabled ? 0.4 : pressed && ghost ? 0.6 : 1,
          transform: [{ scale: pressed && !ghost ? 0.98 : 1 }],
        },
        style,
      ]}
    >
      <View style={styles.row}>
        {icon ? <Icon name={icon} size={20} strokeWidth={2.2} color={p.fg} /> : null}
        <Text style={[styles.label, { color: p.fg, fontSize: ghost ? 15 : 17, fontWeight: ghost ? '600' : '700' }]}>
          {label}
        </Text>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: { borderRadius: 30, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  label: {},
});
