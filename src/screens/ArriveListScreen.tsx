import React from 'react';
import { Alert, Pressable, StyleSheet, Switch, Text, View } from 'react-native';
import { fmtClock, meridiem, useApp } from '../state/AppState';
import { colors } from '../theme';
import { Header, Screen } from '../components/Screen';
import { Icon } from '../components/Icon';
import { Card, Eyebrow } from '../components/UI';
import { ArriveMission, daysText, kindLabel, PLACE_KINDS, PlaceKind, runsOn, WEEKDAYS } from '../data/arrive';


// Arrive home: suggestions to add a place, your missions (switch, delete, tap for the map) and recent one-offs.
export function ArriveListScreen() {
  const { back, go, arriveMissions, arriveRecent, activeArriveId, proved, selectArrive, toggleArrive, deleteArrive, againArrive, setArriveDraft, update } = useApp();
  // A place pill opens the one-screen map + details to add it.
  const add = (kind: PlaceKind) => {
    setArriveDraft({ kind, name: '', place: null, days: kind === 'gym' ? [1, 3, 5] : WEEKDAYS });
    update({ office: null, arriveBy: kind === 'gym' ? { h: 19, m: 0 } : { h: 9, m: 30 }, checkInRadius: 100 });
    go('arriveSetup');
  };

  const open = (m: ArriveMission) => {
    selectArrive(m.id);
    go(proved.arrive && m.id === activeArriveId ? 'arriveDone' : 'arriveActive');
  };

  const remove = (m: ArriveMission) =>
    Alert.alert(`Delete the ${m.name} mission?`, 'It stops reminding you and won’t check you in.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Delete', style: 'destructive', onPress: () => deleteArrive(m.id) },
    ]);

  const sorted = [...arriveMissions].sort((a, b) => Number(b.on) - Number(a.on) || a.arriveBy.h * 60 + a.arriveBy.m - (b.arriveBy.h * 60 + b.arriveBy.m));

  return (
    <Screen gap={22}>
      <Header title="Arrive" dot={colors.arrive} onBack={back} />

      <View style={{ gap: 10 }}>
        <Eyebrow>Add a place</Eyebrow>
        <View style={st.pills}>
          {PLACE_KINDS.map((k) => (
            <Pressable key={k.kind} onPress={() => add(k.kind)} accessibilityRole="button" accessibilityLabel={`Add ${k.label.toLowerCase()}`} style={({ pressed }) => [st.pill, pressed && { opacity: 0.6 }]}>
              <Icon name="plus" size={16} strokeWidth={2.4} color={colors.ink} />
              <Text style={st.pillText}>{k.label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={{ gap: 10 }}>
        <Eyebrow>Your missions</Eyebrow>
        <Card style={{ paddingVertical: 4, paddingLeft: 14, paddingRight: 8 }}>
          {sorted.length ? (
            sorted.map((m, i) => {
              const today = m.id === activeArriveId && runsOn(m) ? (proved.arrive ? 'Checked in today' : 'Today') : null;
              return (
                <View key={m.id} style={[st.row, i < sorted.length - 1 && st.divider]}>
                  <Pressable onPress={() => open(m)} accessibilityRole="button" accessibilityLabel={`Open ${m.name} on the map`} style={({ pressed }) => [st.rowMain, pressed && { opacity: 0.6 }]}>
                    <View style={[st.badge, { backgroundColor: m.on ? colors.arrive : colors.soft }]}>
                      <Text style={{ fontSize: 15, fontWeight: '800', color: m.on ? colors.white : colors.ink3 }}>{kindLabel(m.kind).charAt(0)}</Text>
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Text style={[st.rowTitle, !m.on && { color: colors.ink3 }]} numberOfLines={1}>
                        {m.name.toLowerCase() === kindLabel(m.kind).toLowerCase() ? m.name : `${m.name} · ${kindLabel(m.kind)}`}
                      </Text>
                      <Text style={{ fontSize: 13, color: colors.ink2 }}>
                        By {fmtClock(m.arriveBy)} {meridiem(m.arriveBy)} · {m.on ? daysText(m.days) : 'Paused'}
                      </Text>
                      {today && m.on ? (
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                          <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: proved.arrive ? colors.successDeep : colors.arrive }} />
                          <Text style={{ fontSize: 12, fontWeight: '700', color: proved.arrive ? colors.successDeep : colors.arrive }}>{today}</Text>
                        </View>
                      ) : null}
                    </View>
                  </Pressable>
                  <Pressable onPress={() => remove(m)} hitSlop={6} accessibilityRole="button" accessibilityLabel={`Delete ${m.name} mission`} style={st.trash}>
                    <Icon name="trash" size={20} color={colors.ink2} />
                  </Pressable>
                  <Switch value={m.on} onValueChange={() => toggleArrive(m.id)} trackColor={{ true: colors.arrive, false: colors.soft }} accessibilityLabel={`${m.name} mission`} />
                </View>
              );
            })
          ) : (
            <Text style={{ fontSize: 15, color: colors.ink2, paddingVertical: 14 }}>No missions yet. Add a place above.</Text>
          )}
        </Card>
        {sorted.length ? <Text style={{ fontSize: 13, color: colors.ink2 }}>Tap a mission to see the map. Switch it off to pause it.</Text> : null}
      </View>

      {arriveRecent.length ? (
        <View style={{ gap: 6 }}>
          <Eyebrow>Recent</Eyebrow>
          {arriveRecent.map((r) => (
            <View key={r.id} style={[st.recent, st.divider]}>
              <View style={{ flex: 1, gap: 2 }}>
                <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }} numberOfLines={1}>
                  {r.name} · by {fmtClock(r.arriveBy)} {meridiem(r.arriveBy)}
                </Text>
                <Text style={{ fontSize: 13, color: r.result === 'missed' ? colors.ink2 : colors.successDeep }}>
                  Once · {shortDate(r.day)} · {r.result === 'checked' ? 'Checked in' : r.result === 'late' ? 'Checked in late' : 'Missed'}
                </Text>
              </View>
              <Pressable onPress={() => againArrive(r.id)} accessibilityRole="button" accessibilityLabel={`Set ${r.name} again for today`} style={({ pressed }) => [st.againBtn, pressed && { opacity: 0.6 }]}>
                <Text style={{ fontSize: 14, fontWeight: '700', color: colors.ink }}>Set again</Text>
              </Pressable>
            </View>
          ))}
        </View>
      ) : null}

    </Screen>
  );
}

const shortDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  if (!y) return '';
  return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]}`;
};

const st = StyleSheet.create({
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  pill: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 40, paddingLeft: 12, paddingRight: 14, borderRadius: 20, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardLine },
  pillText: { fontSize: 15, fontWeight: '600', color: colors.ink },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 76 },
  rowMain: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 10 },
  rowTitle: { fontSize: 16, fontWeight: '700', color: colors.ink },
  badge: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  divider: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  trash: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  recent: { flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 60 },
  againBtn: { height: 36, paddingHorizontal: 14, borderRadius: 18, borderWidth: 1, borderColor: '#E0E0E0', alignItems: 'center', justifyContent: 'center' },
  sheet: { backgroundColor: colors.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 8, paddingHorizontal: 20, gap: 8 },
  sheetHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  fieldLabel: { fontSize: 13, fontWeight: '600', color: colors.ink2 },
  input: { fontSize: 16, color: colors.ink, paddingHorizontal: 14, paddingVertical: 12, borderRadius: 14, borderWidth: 1, borderColor: '#E0E0E0', backgroundColor: colors.white },
  hits: { borderWidth: 1, borderColor: colors.cardLine, borderRadius: 14, overflow: 'hidden' },
  hit: { paddingHorizontal: 14, paddingVertical: 10, gap: 2 },
  day: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: '#E0E0E0', alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: colors.ink, borderColor: colors.ink },
});
