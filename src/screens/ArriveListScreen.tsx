import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Alert, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { fmtClock, meridiem, useApp } from '../state/AppState';
import { colors, type } from '../theme';
import { Header, Screen } from '../components/Screen';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { Card, Eyebrow } from '../components/UI';
import { ArriveMission, daysText, kindLabel, PLACE_KINDS, PlaceKind, runsOn, WEEKDAYS } from '../data/arrive';
import { PlaceHit, searchPlaces } from '../device/geo';

const DAY_BUTTONS = [
  { d: 1, s: 'M', f: 'Monday' },
  { d: 2, s: 'T', f: 'Tuesday' },
  { d: 3, s: 'W', f: 'Wednesday' },
  { d: 4, s: 'T', f: 'Thursday' },
  { d: 5, s: 'F', f: 'Friday' },
  { d: 6, s: 'S', f: 'Saturday' },
  { d: 0, s: 'S', f: 'Sunday' },
];

// Arrive home: suggestions to add a place, your missions (switch, delete, tap for the map) and recent one-offs.
export function ArriveListScreen() {
  const { back, go, live, arriveMissions, arriveRecent, activeArriveId, proved, selectArrive, toggleArrive, deleteArrive, againArrive, setArriveDraft, update } = useApp();
  const [adding, setAdding] = useState<PlaceKind | null>(null);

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
            <Pressable key={k.kind} onPress={() => setAdding(k.kind)} accessibilityRole="button" accessibilityLabel={`Add ${k.label.toLowerCase()}`} style={({ pressed }) => [st.pill, pressed && { opacity: 0.6 }]}>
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

      <AddPlaceSheet
        kind={adding}
        live={live}
        onCancel={() => setAdding(null)}
        onContinue={(d) => {
          setArriveDraft({ kind: d.kind, name: d.name, place: d.place, days: d.days });
          // The map screen edits the active office/time/zone copy; start it from the chosen place.
          update({ office: d.place ? { ...d.place, label: d.name } : null, arriveBy: { h: d.kind === 'gym' ? 19 : 9, m: d.kind === 'gym' ? 0 : 30 }, checkInRadius: 100 });
          setAdding(null);
          go('arriveSetup');
        }}
      />
    </Screen>
  );
}

const shortDate = (key: string) => {
  const [y, m, d] = key.split('-').map(Number);
  if (!y) return '';
  return `${d} ${['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'][m - 1]}`;
};

type Draft = { kind: PlaceKind; name: string; place: PlaceHit | null; days: number[] };

// "New office": name, address search and repeat days, then on to the map.
function AddPlaceSheet({ kind, live, onCancel, onContinue }: { kind: PlaceKind | null; live: boolean; onCancel: () => void; onContinue: (d: Draft) => void }) {
  const insets = useSafeAreaInsets();
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [place, setPlace] = useState<PlaceHit | null>(null);
  const [hits, setHits] = useState<PlaceHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [days, setDays] = useState<number[]>(WEEKDAYS);
  const [error, setError] = useState('');
  const meta = PLACE_KINDS.find((k) => k.kind === kind);

  useEffect(() => {
    if (!kind) return;
    setName('');
    setQuery('');
    setPlace(null);
    setHits([]);
    setError('');
    setDays(kind === 'gym' ? [1, 3, 5] : WEEKDAYS);
  }, [kind]);

  useEffect(() => {
    const q = query.trim();
    if (place || q.length < 3) {
      setHits([]);
      setSearching(false);
      return;
    }
    if (!live) {
      // Demo: made-up results, so the web preview can click through.
      const cap = q.charAt(0).toUpperCase() + q.slice(1);
      setHits([
        { lat: 12.9716, lng: 77.7499, label: cap, sub: 'Whitefield, Bengaluru' },
        { lat: 12.958, lng: 77.7146, label: `${cap} (Marathahalli)`, sub: 'Outer Ring Rd, Bengaluru' },
      ]);
      return;
    }
    setSearching(true);
    let gone = false;
    const t = setTimeout(async () => {
      const found = await searchPlaces(q, null).catch(() => []);
      if (gone) return;
      setHits(found);
      setSearching(false);
      setError(found.length ? '' : 'No places found. Add the area or city, or pick the spot on the map next.');
    }, 450);
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, [query, place, live]);

  const next = () => {
    if (!name.trim()) return setError('Give the place a name.');
    onContinue({ kind: kind!, name: name.trim(), place, days });
  };

  return (
    <Modal visible={!!kind} transparent animationType="slide" onRequestClose={onCancel}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1, justifyContent: 'flex-end', backgroundColor: 'rgba(0,0,0,0.4)' }}>
        <Pressable style={{ flex: 1 }} onPress={onCancel} accessibilityRole="button" accessibilityLabel="Cancel" />
        <View style={[st.sheet, { paddingBottom: Math.max(insets.bottom, 20) + 8 }]}>
          <View style={st.sheetHead}>
            <Pressable onPress={onCancel} hitSlop={8} accessibilityRole="button" style={{ height: 44, justifyContent: 'center' }}>
              <Text style={{ fontSize: 16, color: colors.ink2 }}>Cancel</Text>
            </Pressable>
            <Text style={{ fontSize: 16, fontWeight: '700', color: colors.ink }}>New {meta ? meta.label.toLowerCase() : 'place'}</Text>
            <View style={{ width: 56 }} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 14 }} style={{ maxHeight: 520 }}>
            <View style={{ gap: 6 }}>
              <Text style={st.fieldLabel}>Name</Text>
              <TextInput
                value={name}
                onChangeText={(t) => (setName(t), setError(''))}
                placeholder={meta?.placeholder}
                placeholderTextColor={colors.ink3}
                autoCapitalize="words"
                returnKeyType="next"
                style={st.input}
                accessibilityLabel="Name"
              />
            </View>
            <View style={{ gap: 6 }}>
              <Text style={st.fieldLabel}>Address</Text>
              <View style={[st.input, { flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 0 }]}>
                <Icon name="search" size={18} color={colors.ink2} />
                <TextInput
                  value={place ? `${place.label}${place.sub ? `, ${place.sub}` : ''}` : query}
                  onChangeText={(t) => (setPlace(null), setQuery(t), setError(''))}
                  placeholder="Search the address"
                  placeholderTextColor={colors.ink3}
                  autoCorrect={false}
                  returnKeyType="search"
                  style={{ flex: 1, fontSize: 16, color: colors.ink, height: 48 }}
                  accessibilityLabel="Address"
                />
                {searching ? <ActivityIndicator size="small" color={colors.ink2} /> : null}
              </View>
              {hits.length ? (
                <View style={st.hits}>
                  {hits.slice(0, 5).map((h, i) => (
                    <Pressable
                      key={`${h.lat},${h.lng},${i}`}
                      onPress={() => (setPlace(h), setHits([]))}
                      accessibilityRole="button"
                      style={({ pressed }) => [st.hit, i < Math.min(hits.length, 5) - 1 && st.divider, pressed && { backgroundColor: colors.card }]}
                    >
                      <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }} numberOfLines={1}>{h.label}</Text>
                      {h.sub ? <Text style={{ fontSize: 13, color: colors.ink2 }} numberOfLines={1}>{h.sub}</Text> : null}
                    </Pressable>
                  ))}
                </View>
              ) : null}
            </View>
            <View style={{ gap: 8 }}>
              <Text style={st.fieldLabel}>Repeat</Text>
              <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
                {DAY_BUTTONS.map((x) => {
                  const on = days.includes(x.d);
                  return (
                    <Pressable
                      key={x.d}
                      onPress={() => setDays(on ? days.filter((d) => d !== x.d) : [...days, x.d])}
                      accessibilityRole="button"
                      accessibilityLabel={x.f}
                      accessibilityState={{ selected: on }}
                      style={[st.day, on && st.dayOn]}
                    >
                      <Text style={{ fontSize: 14, fontWeight: '700', color: on ? colors.white : colors.ink }}>{x.s}</Text>
                    </Pressable>
                  );
                })}
              </View>
              <Text style={{ fontSize: 13, color: colors.ink2 }}>{days.length ? daysText(days) : 'Once, today only'}</Text>
            </View>
            {error ? <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>{error}</Text> : null}
            <Button label="Continue on the map" onPress={next} />
            <Text style={[type.small, { color: colors.ink2, textAlign: 'center' }]}>
              {place ? 'Next you set the arrival time and check the pin.' : 'No address? You can pick the spot on the map next.'}
            </Text>
          </ScrollView>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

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
