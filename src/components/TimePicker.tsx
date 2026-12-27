import React, { useEffect, useState } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import DateTimePicker from '@react-native-community/datetimepicker';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Clock, fmtClock, meridiem } from '../state/AppState';
import { colors, type } from '../theme';

const toDate = ({ h, m }: Clock) => {
  const d = new Date();
  d.setHours(h, m, 0, 0);
  return d;
};
const fromDate = (d: Date): Clock => ({ h: d.getHours(), m: d.getMinutes() });
const pad = (n: number) => String(n).padStart(2, '0');

// A tappable time that opens the system time wheel, like setting an alarm in the iOS Clock app.
export function TimeField({ label, value, onChange, size = 17 }: { label: string; value: Clock; onChange: (c: Clock) => void; size?: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable
        onPress={() => setOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={`${label}: ${fmtClock(value)} ${meridiem(value)}. Change time`}
        style={({ pressed }) => [st.field, pressed && { backgroundColor: colors.soft }]}
      >
        <Text style={[st.fieldText, { fontSize: size }]}>
          {fmtClock(value)} <Text style={{ fontSize: size - 3, fontWeight: '700' }}>{meridiem(value)}</Text>
        </Text>
      </Pressable>
      <TimePickerSheet
        visible={open}
        title={label}
        value={value}
        onCancel={() => setOpen(false)}
        onDone={(c) => {
          setOpen(false);
          onChange(c);
        }}
      />
    </>
  );
}

export function TimePickerSheet({ visible, title, value, onCancel, onDone }: { visible: boolean; title: string; value: Clock; onCancel: () => void; onDone: (c: Clock) => void }) {
  const insets = useSafeAreaInsets();
  const [temp, setTemp] = useState(value);
  useEffect(() => {
    if (visible) setTemp(value);
  }, [visible, value]);

  // Android shows its own clock dialog.
  if (Platform.OS === 'android') {
    if (!visible) return null;
    return <DateTimePicker mode="time" value={toDate(value)} onValueChange={(_, d) => onDone(fromDate(d))} onDismiss={onCancel} />;
  }

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onCancel}>
      <Pressable style={st.backdrop} onPress={onCancel} accessibilityLabel="Close" />
      <View style={[st.sheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={st.head}>
          <Pressable onPress={onCancel} hitSlop={10} accessibilityRole="button">
            <Text style={st.cancel}>Cancel</Text>
          </Pressable>
          <Text style={[type.label, { color: colors.ink }]}>{title}</Text>
          <Pressable onPress={() => onDone(temp)} hitSlop={10} accessibilityRole="button">
            <Text style={st.done}>Done</Text>
          </Pressable>
        </View>
        {Platform.OS === 'web' ? (
          <View style={{ alignItems: 'center', paddingVertical: 24 }}>
            {React.createElement('input', {
              type: 'time',
              value: `${pad(temp.h)}:${pad(temp.m)}`,
              onChange: (e: { target: { value: string } }) => {
                const [h, m] = e.target.value.split(':').map(Number);
                if (!Number.isNaN(h) && !Number.isNaN(m)) setTemp({ h, m });
              },
              style: { fontSize: 28, padding: 8, border: `1px solid ${colors.cardLine}`, borderRadius: 12, fontFamily: 'inherit' },
            })}
          </View>
        ) : (
          <DateTimePicker
            mode="time"
            display="spinner"
            value={toDate(temp)}
            onValueChange={(_, d) => setTemp(fromDate(d))}
            themeVariant="light"
            textColor={colors.ink}
            style={{ height: 216, alignSelf: 'stretch' }}
          />
        )}
      </View>
    </Modal>
  );
}

const st = StyleSheet.create({
  field: { paddingHorizontal: 14, paddingVertical: 8, borderRadius: 12, backgroundColor: colors.white, borderWidth: 1, borderColor: colors.cardLine },
  fieldText: { fontWeight: '800', color: colors.ink, fontVariant: ['tabular-nums'] },
  backdrop: { flex: 1, backgroundColor: 'rgba(0,0,0,0.35)' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 20, borderTopRightRadius: 20, paddingHorizontal: 16 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: colors.divider },
  cancel: { fontSize: 16, color: colors.ink2 },
  done: { fontSize: 16, fontWeight: '700', color: colors.ink },
});
