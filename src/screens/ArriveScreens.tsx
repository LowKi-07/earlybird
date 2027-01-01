import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Easing, Keyboard, LayoutChangeEvent, Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { addMinutes, Clock, fmtClock, fmtMinutes, fmtTime, meridiem, useApp } from '../state/AppState';
import { TimeField } from '../components/TimePicker';
import { colors, type } from '../theme';
import { fmt } from '../data/mock';
import { IconButton, Screen, Spacer } from '../components/Screen';
import { Button } from '../components/Button';
import { Icon } from '../components/Icon';
import { MAP, MAP_FULL, Region, StreetMap } from '../components/Illustrations';
import { LiveMap } from '../components/LiveMap';
import { AlarmClock, EarnedCard, MissionTag, Pop, StatTile, Stats } from '../components/UI';
import { startOfficeWatch } from '../device/geofence';
import { askLocation, currentPlace, distanceM, fetchRoute, findAddress, Fix, fmtDistance, nameOfSpot, PlaceHit, searchPlaces, watchFixes } from '../device/geo';
import { daysText, kindLabel, nextRunText, PLACE_KINDS, runsOn, WEEKDAYS } from '../data/arrive';
import { ArriveDraft } from '../state/AppState';
import * as Location from 'expo-location';
import { askNotifications, scheduleArriveDeadline } from '../device/notify';

const RADII = [50, 100, 200, 500];
const zonePx = (m: number) => ({ 50: 20, 100: 30, 200: 44, 500: 70 })[m] ?? 30;
const ROUTE_KM = 9.5;
const GOOD_ACCURACY_M = 50; // ignore fixes vaguer than this for check-in
const LATE_GRACE_MIN = 15; // half points up to this many minutes late
// Setup shows the top of the map, around the office, above the sheet.
const SETUP_REGION: Region = { x: 0, y: 150, w: 390, h: 400 };

// The map is cropped to fill ("slice"); map its coordinates to the screen so labels sit on it.
function useMapFrame(region: Region = MAP_FULL) {
  const [size, setSize] = useState({ w: 390, h: 844 });
  const onLayout = (e: LayoutChangeEvent) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height });
  const k = Math.max(size.w / region.w, size.h / region.h);
  const at = (x: number, y: number) => ({
    left: (size.w - region.w * k) / 2 + (x - region.x) * k,
    top: (size.h - region.h * k) / 2 + (y - region.y) * k,
  });
  return { size, onLayout, at, k };
}

const deadlineToday = (c: Clock) => {
  const d = new Date();
  d.setHours(c.h, c.m, 0, 0);
  return d;
};

// ───────────────────────── Setup ─────────────────────────

export function ArriveSetupScreen() {
  const { live, arriveDraft } = useApp();
  // Adding a place (and everything on the phone) uses the one-screen map + details; the plain demo keeps its mock.
  return live || arriveDraft ? <ArriveAdd /> : <ArriveSetupDemo />;
}

const DAY_BUTTONS = [
  { d: 1, s: 'M', f: 'Monday' },
  { d: 2, s: 'T', f: 'Tuesday' },
  { d: 3, s: 'W', f: 'Wednesday' },
  { d: 4, s: 'T', f: 'Thursday' },
  { d: 5, s: 'F', f: 'Friday' },
  { d: 6, s: 'S', f: 'Saturday' },
  { d: 0, s: 'S', f: 'Sunday' },
];

// Add (or edit) an Arrive place on one screen: the map on the top half, and a sheet with search,
// name, arrive-by time, repeat days and check-in zone.
function ArriveAdd() {
  const { back, replace, live, checkInRadius, update, office, arriveBy, setDraftKind, arriveDraft, setArriveDraft, saveArrive, arriveMissions, activeArriveId } = useApp();
  const insets = useSafeAreaInsets();
  const editing = !arriveDraft ? arriveMissions.find((m) => m.id === activeArriveId) : undefined;
  const kind = arriveDraft?.kind ?? editing?.kind ?? 'office';
  const name = arriveDraft?.name ?? editing?.name ?? '';
  const days = arriveDraft?.days ?? editing?.days ?? WEEKDAYS;
  const setDraft = (patch: Partial<ArriveDraft>) => setArriveDraft({ kind, name, place: arriveDraft?.place ?? null, days, id: editing?.id ?? arriveDraft?.id, ...patch });
  const word = kindLabel(kind).toLowerCase();

  const [query, setQuery] = useState('');
  const [hits, setHits] = useState<PlaceHit[]>([]);
  const [searching, setSearching] = useState(false);
  const [you, setYou] = useState<{ lat: number; lng: number } | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [screenH, setScreenH] = useState(844);
  const mapH = Math.round(screenH * 0.5); // the map takes the top half
  const topPad = Math.max(insets.top, 12);

  // Show where you are, and nudge the search towards it.
  useEffect(() => {
    if (!live) return;
    (async () => {
      if (!(await askLocation())) return;
      const last = await Location.getLastKnownPositionAsync().catch(() => null);
      if (last) setYou({ lat: last.coords.latitude, lng: last.coords.longitude });
    })();
  }, [live]);

  // Search as you type, after a short pause.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 3) {
      setHits([]);
      setSearching(false);
      return;
    }
    if (!live) {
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
      const found = await searchPlaces(q, you ?? office).catch(() => []);
      if (gone) return;
      setHits(found);
      setSearching(false);
      setMsg(found.length ? '' : 'No places found. Add the area or city, or tap the map.');
    }, 450);
    return () => {
      gone = true;
      clearTimeout(t);
    };
  }, [query, live]);

  const choose = (h: PlaceHit) => {
    update({ office: { lat: h.lat, lng: h.lng, label: [h.label, h.sub].filter(Boolean).join(', ') } });
    if (!name.trim()) setDraft({ name: h.label });
    setQuery('');
    setHits([]);
    setMsg('');
    Keyboard.dismiss();
  };

  const pickOnMap = async (p: { lat: number; lng: number }) => {
    Keyboard.dismiss();
    setHits([]);
    setMsg('');
    update({ office: { ...p, label: 'Pinned spot' } });
    const label = await nameOfSpot(p.lat, p.lng);
    update({ office: { ...p, label } });
  };

  const useHere = async () => {
    setBusy(true);
    setMsg('');
    try {
      if (!(await askLocation())) return setMsg('Allow location for Earlybird in Settings.');
      const place = await currentPlace(kindLabel(kind));
      setYou(place);
      update({ office: { ...place, label: await nameOfSpot(place.lat, place.lng) } });
    } catch {
      setMsg("Couldn't get your location. Try again outside or near a window.");
    } finally {
      setBusy(false);
    }
  };

  const add = async () => {
    if (!office) return setMsg(`Search the ${word}, or tap it on the map.`);
    if (!name.trim()) return setMsg(`Give the ${word} a name.`);
    setBusy(true);
    if (live) {
      await askNotifications();
      // Asks for "Always" location so the real iPhone app can check you in with Earlybird closed.
      await startOfficeWatch(office, checkInRadius);
    }
    setBusy(false);
    if (!arriveDraft) setDraft({});
    saveArrive(); // saving also schedules the deadline reminder (see AppState)
    setDraftKind('arrive');
    replace('arriveList');
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#EFEFEF' }} onLayout={(e) => setScreenH(e.nativeEvent.layout.height)}>
      <StatusBar style="dark" />
      <View style={{ height: mapH + 28 }}>
        <LiveMap place={office} radius={checkInRadius} you={you} onPick={pickOnMap} padding={{ top: topPad + 40, bottom: 40 }} style={StyleSheet.absoluteFill} />
        <Pressable onPress={back} accessibilityRole="button" accessibilityLabel="Back" hitSlop={6} style={({ pressed }) => [st.floatBtn, { position: 'absolute', left: 12, top: topPad }, pressed && { opacity: 0.7 }]}>
          <Icon name="back" size={18} strokeWidth={2.4} color={colors.ink} />
        </Pressable>
        {live ? (
          <Pressable onPress={useHere} disabled={busy} accessibilityRole="button" accessibilityLabel="Use my current location" style={({ pressed }) => [st.floatBtn, { position: 'absolute', right: 16, bottom: 44 }, pressed && { opacity: 0.7 }]}>
            {busy ? <ActivityIndicator size="small" color={colors.ink} /> : <Icon name="locate" size={20} color={colors.ink} />}
          </Pressable>
        ) : null}
      </View>

      <View style={[st.addSheet, { paddingBottom: Math.max(insets.bottom, 16) }]}>
        <View style={st.grabber} />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ gap: 12, paddingBottom: 8 }} showsVerticalScrollIndicator={false}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.arrive }} />
            <Text style={{ fontSize: 20, fontWeight: '800', letterSpacing: -0.4, color: colors.ink }}>{editing ? `Edit ${editing.name}` : `New ${word}`}</Text>
          </View>

          <View style={{ zIndex: 2 }}>
            <View style={st.sheetSearch}>
              <Icon name="search" size={18} color={colors.ink2} />
              <TextInput
                value={query}
                onChangeText={setQuery}
                placeholder={`Search ${word} name or address`}
                placeholderTextColor={colors.ink3}
                returnKeyType="search"
                autoCorrect={false}
                style={{ flex: 1, fontSize: 16, color: colors.ink, height: 48 }}
                accessibilityLabel={`Search the ${word} by name or address`}
              />
              {searching ? <ActivityIndicator size="small" color={colors.ink2} /> : null}
              {query ? (
                <Pressable onPress={() => setQuery('')} accessibilityRole="button" accessibilityLabel="Clear search" hitSlop={8}>
                  <Icon name="close" size={16} color={colors.ink2} />
                </Pressable>
              ) : null}
            </View>
            {hits.length ? (
              <View style={st.results}>
                {hits.slice(0, 5).map((h, i) => (
                  <Pressable key={`${h.lat},${h.lng},${i}`} onPress={() => choose(h)} accessibilityRole="button" style={({ pressed }) => [st.resultRow, i > 0 && { borderTopWidth: 1, borderTopColor: colors.divider }, pressed && { backgroundColor: colors.card }]}>
                    <Icon name="pin" size={18} color={colors.arrive} />
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontSize: 15, fontWeight: '600', color: colors.ink }} numberOfLines={1}>{h.label}</Text>
                      {h.sub ? <Text style={{ fontSize: 13, color: colors.ink2 }} numberOfLines={1}>{h.sub}</Text> : null}
                    </View>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>

          <Text style={{ fontSize: 13, color: msg ? colors.ink : colors.ink2, fontWeight: msg ? '600' : '400' }} numberOfLines={2}>
            {msg || (office ? `Pin: ${office.label}. Tap the map or drag the pin to adjust.` : 'Search above, or tap the map to drop the pin.')}
          </Text>

          <View style={{ flexDirection: 'row', alignItems: 'flex-end', gap: 10 }}>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={[type.eyebrow, { color: colors.ink2, fontSize: 11 }]}>Name</Text>
              <TextInput
                value={name}
                onChangeText={(t) => (setDraft({ name: t }), setMsg(''))}
                placeholder={PLACE_KINDS.find((k) => k.kind === kind)?.placeholder}
                placeholderTextColor={colors.ink3}
                autoCapitalize="words"
                style={st.nameField}
                accessibilityLabel="Name"
              />
            </View>
            <View style={{ gap: 4 }}>
              <Text style={[type.eyebrow, { color: colors.ink2, fontSize: 11 }]}>Arrive by</Text>
              <TimeField label="Arrive by" value={arriveBy} onChange={(c) => update({ arriveBy: c })} size={15} />
            </View>
          </View>

          <View style={{ gap: 6 }}>
            <Text style={[type.eyebrow, { color: colors.ink2, fontSize: 11 }]}>Repeat · {days.length ? daysText(days) : 'Once, today only'}</Text>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
              {DAY_BUTTONS.map((x) => {
                const on = days.includes(x.d);
                return (
                  <Pressable
                    key={x.d}
                    onPress={() => setDraft({ days: on ? days.filter((d) => d !== x.d) : [...days, x.d] })}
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
          </View>

          <View style={[st.segment, { padding: 3 }]}>
            {RADII.map((m) => (
              <Pressable key={m} onPress={() => update({ checkInRadius: m })} accessibilityRole="button" accessibilityState={{ selected: m === checkInRadius }} accessibilityLabel={`Check in within ${m} metres`} style={[st.segBtn, { height: 36 }, m === checkInRadius && { backgroundColor: colors.ink }]}>
                <Text style={[st.segText, { fontSize: 13 }, m === checkInRadius && { color: colors.white, fontWeight: '700' }]}>{m}m</Text>
              </Pressable>
            ))}
          </View>

          <Button label={editing ? 'Save mission' : 'Add mission · +30 pts'} onPress={add} disabled={busy} style={{ height: 54 }} />
        </ScrollView>
      </View>
    </View>
  );
}

function ArriveSetupDemo() {
  const { back, replace, checkInRadius, update, live, office, arriveBy, setDraftKind, saveArrive } = useApp();
  const insets = useSafeAreaInsets();
  const { size, onLayout, at, k } = useMapFrame(SETUP_REGION);
  const zone = at(MAP.work.x, MAP.work.y);
  const [address, setAddress] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');

  const useHere = async () => {
    setBusy(true);
    setMsg('');
    try {
      if (!(await askLocation())) return setMsg('Allow location for Earlybird in Settings.');
      const place = await currentPlace('Office');
      update({ office: place });
      setMsg(`Saved where you are now (${place.lat.toFixed(5)}, ${place.lng.toFixed(5)}).`);
    } catch {
      setMsg("Couldn't get your location. Try again outside or near a window.");
    } finally {
      setBusy(false);
    }
  };

  const find = async () => {
    if (!address.trim()) return;
    setBusy(true);
    setMsg('');
    try {
      if (!(await askLocation())) return setMsg('Allow location for Earlybird in Settings.');
      const place = await findAddress(address.trim());
      if (!place) return setMsg('No match. Try adding the city.');
      update({ office: place });
      setMsg(`Found it (${place.lat.toFixed(5)}, ${place.lng.toFixed(5)}).`);
    } catch {
      setMsg("Couldn't look that up. Check your internet.");
    } finally {
      setBusy(false);
    }
  };

  const setMission = async () => {
    if (live) {
      if (!office) return setMsg('Save your office first.');
      setBusy(true);
      await askNotifications();
      // In the real iPhone app this also checks you in with Earlybird closed (asks for "Always" location).
      await startOfficeWatch(office, checkInRadius);
      setBusy(false);
    }
    if (office) saveArrive();
    setDraftKind('arrive');
    replace(live ? 'missionSet' : 'arriveActive');
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#EFEFEF' }}>
      <StatusBar style="dark" />
      <View style={{ height: live ? '38%' : '44%' }} onLayout={onLayout}>
        {live ? (
          <LiveMap place={office} radius={checkInRadius} padding={{ top: Math.max(insets.top, 20) + 44, bottom: 0 }} style={StyleSheet.absoluteFill} />
        ) : (
          <>
            <StreetMap width={size.w} height={size.h} zoneRadius={zonePx(checkInRadius)} progress={0} region={SETUP_REGION} style={StyleSheet.absoluteFill} />
            <View style={[st.mapLabel, { left: zone.left - 70, top: zone.top + zonePx(checkInRadius) * k + 8 }]}>
              <Text style={st.mapLabelText}>Check-in zone · {checkInRadius}m</Text>
            </View>
          </>
        )}
        <View style={{ position: 'absolute', left: 20, top: Math.max(insets.top, 20) }}>
          <IconButton icon="back" onPress={back} label="Back" size={44} />
        </View>
      </View>

      <View style={[st.sheet, { paddingBottom: Math.max(insets.bottom, 24) }]}>
        <Screen gap={14} style={{ paddingTop: 22, paddingBottom: 0 }}>
          <View style={{ gap: 4 }}>
            <Text style={[type.eyebrow, { color: colors.ink2 }]}>Arrive mission</Text>
            <Text style={[type.title, { color: colors.ink }]}>Reach the office</Text>
            <Text style={{ fontSize: 14, color: colors.ink2 }}>
              {live ? (office ? `Saved place · ${office.label}` : 'No office saved yet') : 'Saved place · Work'}
            </Text>
          </View>

          {live ? (
            <View style={st.rows}>
              <View style={{ paddingVertical: 12, gap: 10 }}>
                <Button label={busy ? 'One moment…' : 'Use my current location'} icon="pin" onPress={useHere} disabled={busy} style={{ height: 48 }} />
                <View style={{ flexDirection: 'row', gap: 8 }}>
                  <TextInput
                    value={address}
                    onChangeText={setAddress}
                    placeholder="Or type the office address"
                    placeholderTextColor={colors.ink3}
                    returnKeyType="search"
                    onSubmitEditing={find}
                    style={st.input}
                  />
                  <Pressable onPress={find} disabled={busy} accessibilityRole="button" style={({ pressed }) => [st.findBtn, pressed && { opacity: 0.7 }]}>
                    <Text style={{ fontSize: 14, fontWeight: '700', color: colors.white }}>Find</Text>
                  </Pressable>
                </View>
                {msg ? <Text style={{ fontSize: 13, color: colors.ink2 }}>{msg}</Text> : null}
              </View>
            </View>
          ) : null}

          <View style={st.rows}>
            {live ? (
              <View style={[st.row, { borderBottomWidth: 1, borderBottomColor: '#E0E0E0' }]}>
                <Text style={[type.label, { color: colors.ink }]}>Arrive by</Text>
                <TimeField label="Arrive by" value={arriveBy} onChange={(c) => update({ arriveBy: c })} />
              </View>
            ) : (
              <Row label="Arrive by" value="9:30 AM" strong />
            )}
            <Row label="Repeat" value={live ? 'Every day' : 'Mon – Fri'} />
            <Row label={live ? 'Reminder' : 'Leave-by nudge'} value={live ? 'At the deadline' : 'From live traffic'} last />
          </View>

          <View style={{ gap: 8 }}>
            <Text style={{ fontSize: 14, fontWeight: '600', color: colors.ink }}>Check in within</Text>
            <View style={st.segment}>
              {RADII.map((m) => {
                const on = m === checkInRadius;
                return (
                  <Pressable key={m} onPress={() => update({ checkInRadius: m })} accessibilityRole="button" style={[st.segBtn, on && { backgroundColor: colors.ink }]}>
                    <Text style={[st.segText, on && { color: colors.white, fontWeight: '700' }]}>{m}m</Text>
                  </Pressable>
                );
              })}
            </View>
          </View>

          <Spacer />
          <Button label="Set mission · +30 pts" onPress={setMission} disabled={busy || (live && !office)} />
        </Screen>
      </View>
    </View>
  );
}

function Row({ label, value, strong, last }: { label: string; value: string; strong?: boolean; last?: boolean }) {
  return (
    <View style={[st.row, !last && { borderBottomWidth: 1, borderBottomColor: '#E0E0E0' }]}>
      <Text style={[type.label, { color: colors.ink }]}>{label}</Text>
      <Text style={{ fontSize: 15, fontWeight: strong ? '700' : '400', color: strong ? colors.ink : colors.ink2 }}>{value}</Text>
    </View>
  );
}

// ───────────────────────── On the way ─────────────────────────

export function ArriveActiveScreen() {
  const { live } = useApp();
  return live ? <ArriveActiveLive /> : <ArriveActiveDemo />;
}

function ArriveActiveDemo() {
  const { back, go, replace, prove, checkInRadius } = useApp();
  const insets = useSafeAreaInsets();
  const { size, onLayout, at, k } = useMapFrame();
  const [p, setP] = useState(0.1);
  const [arriving, setArriving] = useState(false);
  const anim = useRef(new Animated.Value(0.1)).current;

  useEffect(() => {
    const id = anim.addListener(({ value }) => setP(value));
    // Drift slowly along the route while the screen is open.
    Animated.timing(anim, { toValue: 0.45, duration: 20000, easing: Easing.linear, useNativeDriver: false }).start();
    return () => anim.removeListener(id);
  }, [anim]);

  const arrive = () => {
    setArriving(true);
    anim.stopAnimation();
    Animated.timing(anim, { toValue: 1, duration: 2200, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start(() => {
      prove('arrive');
      replace('arriveDone');
    });
  };

  const km = Math.max(0, ROUTE_KM * (1 - p));
  const zone = at(MAP.work.x, MAP.work.y);

  return (
    <View style={{ flex: 1, backgroundColor: '#EFEFEF' }} onLayout={onLayout}>
      <StatusBar style="dark" />
      <StreetMap width={size.w} height={size.h} zoneRadius={zonePx(checkInRadius)} progress={p} style={StyleSheet.absoluteFill} />
      <View style={[st.mapLabel, { left: zone.left - 70, top: zone.top + zonePx(checkInRadius) * k + 8 }]}>
        <Text style={st.mapLabelText}>Check-in zone · {checkInRadius}m</Text>
      </View>
      <TripCard
        top={Math.max(insets.top, 10)}
        onBack={back}
        status={arriving ? 'Arriving' : 'On the way'}
        title="Reach Work by 9:30"
        stats={[
          { value: `${km.toFixed(1)} km`, label: 'to go' },
          { value: fmtMinutes(km * 2), label: 'ETA 9:11' },
          { value: 'On track', label: '19 min early', good: true },
        ]}
        note={`Checks you in automatically within ${checkInRadius}m. Nothing to tap.`}
      >
        <View style={st.simRow}>
          <SimPill label="Simulate arrival" onPress={arrive} disabled={arriving} dark={false} />
          <SimPill label="Skip to 9:30" onPress={() => go('arriveLate')} disabled={arriving} dark={false} />
        </View>
      </TripCard>
    </View>
  );
}

function ArriveActiveLive() {
  const { back, replace, prove, checkInRadius, office, arriveBy, arriveMissions, activeArriveId } = useApp();
  const mission = arriveMissions.find((m) => m.id === activeArriveId) ?? null;
  // A mission only checks you in (and earns points) on its own days.
  const today = !mission || runsOn(mission);
  const insets = useSafeAreaInsets();
  const [fix, setFix] = useState<Fix | null>(null);
  const [route, setRoute] = useState<{ points: { lat: number; lng: number }[]; road: boolean; min?: number } | null>(null);
  const [start, setStart] = useState<{ lat: number; lng: number } | null>(null);
  const routedFor = useRef('');
  const [error, setError] = useState('');
  const [denied, setDenied] = useState(false);
  const [now, setNow] = useState(Date.now());
  const startDist = useRef<number | null>(null);
  const insideCount = useRef(0);
  const done = useRef(false);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 20000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (!office) return;
    let stop: (() => void) | null = null;
    let cancelled = false;
    (async () => {
      if (!(await askLocation())) return setDenied(true);
      stop = await watchFixes(
        (f) => {
          if (cancelled || done.current) return;
          setFix(f);
          const d = distanceM(f, office);
          // The first good fix is where the trip starts; draw the road route from there.
          const key = `${office.lat},${office.lng}`;
          if (routedFor.current !== key && f.accuracy <= 100 && d > checkInRadius) {
            routedFor.current = key;
            setStart({ lat: f.lat, lng: f.lng });
            fetchRoute(f, office).then((r) => !cancelled && setRoute(r));
          }
          if (startDist.current === null) startDist.current = Math.max(d, 1);
          // Inside the zone with a good fix, twice in a row, so one GPS jump can't check you in.
          insideCount.current = today && d <= checkInRadius && f.accuracy <= GOOD_ACCURACY_M ? insideCount.current + 1 : 0;
          if (insideCount.current >= 2) {
            done.current = true;
            const lateMin = (Date.now() - deadlineToday(arriveBy).getTime()) / 60000;
            const factor = lateMin <= 0 ? 1 : lateMin <= LATE_GRACE_MIN ? 0.5 : 0;
            prove('arrive', { factor, proof: { note: lateMin <= 0 ? `${fmtMinutes(-lateMin)} early` : `${fmtMinutes(lateMin)} late` } });
            replace('arriveDone');
          }
        },
        (msg) => setError(msg),
      );
    })();
    return () => {
      cancelled = true;
      stop?.();
    };
  }, [office, checkInRadius, arriveBy, prove, replace, today]);

  if (!office) {
    return (
      <Screen gap={16}>
        <TopCardInline onBack={back} />
        <Text style={[type.title, { color: colors.ink }]}>Save your office first</Text>
        <Text style={[type.body, { color: colors.ink2 }]}>Earlybird needs to know where your office is to check you in.</Text>
        <Spacer />
        <Button label="Set up Arrive" onPress={() => replace('arriveSetup')} />
      </Screen>
    );
  }

  const dist = fix ? distanceM(fix, office) : null;
  const minsLeft = (deadlineToday(arriveBy).getTime() - now) / 60000;
  const speedEta = fix && dist !== null && fix.speed && fix.speed > 1 ? Math.round(dist / fix.speed / 60) : null;
  // Before you're moving, use the road route's drive time, scaled to how much of the trip is left.
  const routeEta = route?.min && startDist.current && dist !== null ? Math.round((route.min * dist) / startDist.current) : null;
  const eta = speedEta ?? routeEta;
  const missed = today && minsLeft < -LATE_GRACE_MIN;
  const next = mission ? nextRunText(mission) : null;
  const inside = dist !== null && dist <= checkInRadius;
  const status = denied ? 'Location off' : !today ? 'Not today' : missed ? 'Missed today' : !fix ? 'Finding you' : inside ? 'Inside the zone' : 'On the way';

  return (
    <View style={{ flex: 1, backgroundColor: '#EFEFEF' }}>
      <StatusBar style="dark" />
      <LiveMap
        place={office}
        radius={checkInRadius}
        you={fix}
        padding={{ top: Math.max(insets.top, 10) + 230, bottom: Math.max(insets.bottom, 16) + 40 }}
        style={StyleSheet.absoluteFill}
        route={route?.points}
        start={start}
      />
      <TripCard
        top={Math.max(insets.top, 10)}
        onBack={back}
        status={status}
        title={`Reach ${office.label} by ${fmtClock(arriveBy)}`}
        onDirections={denied ? undefined : () => openDirections(office)}
        stats={[
          {
            value: dist === null ? '–' : dist >= 1000 ? `${(dist / 1000).toFixed(1)} km` : `${Math.round(dist)} m`,
            label: inside ? 'inside the zone' : 'to go',
          },
          { value: eta !== null ? fmtMinutes(eta) : '–', label: eta !== null ? (speedEta !== null ? 'at this speed' : 'by road') : fix ? `GPS ±${Math.round(fix.accuracy)} m` : 'finding you' },
          !today
            ? { value: 'Not today', label: next ? `Next: ${next}` : daysText(mission!.days) }
            : missed
              ? { value: 'Missed', label: next ? `Next: ${next}` : 'today', bad: true }
              : minsLeft >= 0
                ? { value: fmtMinutes(minsLeft), label: `until ${fmtClock(arriveBy)}`, good: eta === null || eta <= minsLeft }
                : { value: fmtMinutes(-minsLeft), label: 'late · half points', bad: true },
        ]}
        note={
          denied
            ? 'Location is off for Earlybird. Turn it on in Settings to check in.'
            : !today
              ? `This mission runs ${daysText(mission!.days).toLowerCase()}. It checks you in on those days.`
              : missed
                ? `More than ${LATE_GRACE_MIN} minutes past ${fmtClock(arriveBy)}, so today is missed.${next ? ` Next one ${next}.` : ''}`
                : inside
              ? 'Confirming your position…'
              : error
                ? `GPS problem: ${error}`
                : `Checks you in automatically within ${checkInRadius}m. Keep Earlybird open.`
        }
      >
        {denied ? <Button label="Open Settings" onPress={() => Linking.openSettings()} style={{ height: 44 }} /> : null}
      </TripCard>
    </View>
  );
}

// Opens Google Maps (the app if installed, otherwise the website) with directions to the place.
function openDirections(p: { lat: number; lng: number }) {
  Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lng}`).catch(() => {});
}

function TopCardInline({ onBack }: { onBack: () => void }) {
  return (
    <View style={{ height: 44, justifyContent: 'center' }}>
      <IconButton icon="back" onPress={onBack} label="Back" />
    </View>
  );
}

type TripStat = { value: string; label: string; good?: boolean; bad?: boolean };

// The one card on the on-the-way map: what, where to, and the three numbers that matter.
function TripCard(props: {
  top: number;
  onBack: () => void;
  status: string;
  title: string;
  onDirections?: () => void;
  stats: TripStat[];
  note: string;
  children?: React.ReactNode;
}) {
  return (
    <View style={[st.topCard, { top: props.top }]}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <IconButton icon="back" onPress={props.onBack} label="Back to Today" size={44} />
        <View style={{ flex: 1, gap: 2 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: colors.arrive }} />
            <Text style={[type.eyebrow, { color: colors.ink2 }]}>{props.status} · +30 pts</Text>
          </View>
          <Text style={{ fontSize: 19, fontWeight: '800', letterSpacing: -0.4, color: colors.ink }} numberOfLines={1}>
            {props.title}
          </Text>
        </View>
        {props.onDirections ? (
          <Pressable
            onPress={props.onDirections}
            accessibilityRole="button"
            accessibilityLabel="Directions in Google Maps"
            hitSlop={6}
            style={({ pressed }) => [st.dirBtn, { opacity: pressed ? 0.7 : 1 }]}
          >
            <Icon name="directions" size={20} color={colors.white} />
          </Pressable>
        ) : null}
      </View>
      <View style={st.statGrid}>
        {props.stats.map((x, i) => (
          <View key={i} style={[st.stat, i > 0 && st.statLine]}>
            <Text
              style={{
                fontSize: 18,
                fontWeight: '800',
                letterSpacing: -0.4,
                fontVariant: ['tabular-nums'],
                color: x.good ? colors.successDeep : x.bad ? '#D70015' : colors.ink,
              }}
              numberOfLines={1}
            >
              {x.value}
            </Text>
            <Text style={{ fontSize: 12, color: colors.ink2 }} numberOfLines={1}>
              {x.label}
            </Text>
          </View>
        ))}
      </View>
      <Text style={{ fontSize: 13, lineHeight: 18, color: colors.ink2 }}>{props.note}</Text>
      {props.children}
    </View>
  );
}

// Prototype-only controls, styled so they read as "demo" rather than part of the product.
export function SimPill({ label, onPress, disabled, dark = true }: { label: string; onPress: () => void; disabled?: boolean; dark?: boolean }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      style={({ pressed }) => [st.sim, !dark && { borderColor: '#CFCFCF' }, { opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }]}
    >
      <Text style={{ fontSize: 12, fontWeight: '700', color: dark ? colors.nightText2 : colors.ink2 }}>▶ {label}</Text>
    </Pressable>
  );
}

// ───────────────────────── Deadline nudge ─────────────────────────

export function ArriveLateScreen() {
  const { replace, goHome, live, arriveBy, office } = useApp();
  const t = live ? arriveBy : { h: 9, m: 30 };
  const grace = addMinutes(t, LATE_GRACE_MIN);
  const place = live && office ? office.label : 'the office';
  return (
    <Screen dark gap={16}>
      <MissionTag label="Arrive mission" />
      <AlarmClock time={fmtClock(t)} meridiem={meridiem(t)} />
      <View style={{ gap: 10 }}>
        <Text style={[type.hero, { color: colors.white }]}>You're not at {place} yet.</Text>
        <Text style={[type.lead, { color: colors.nightText2 }]}>
          {live ? 'Open the map to check in when you get there.' : '1.1 km to go.'} This keeps ringing until you check in.
        </Text>
        <Text style={{ fontSize: 13, fontWeight: '700', color: colors.white }}>
          Arrive by {fmtClock(grace)} for half points (+15)
        </Text>
      </View>
      <Button label={live ? 'Open the map' : 'Open directions'} icon="directions" variant="inverse" onPress={() => replace('arriveActive')} />
      <Button label="Working from home today" variant="ghostDark" onPress={goHome} />
    </Screen>
  );
}

// ───────────────────────── Checked in ─────────────────────────

export function ArriveDoneScreen() {
  const { goHome, lastEarned, points, live, proofs, office } = useApp();
  const earned = lastEarned.arrive ?? { base: 30, streak: 6, perfect: 0, total: 36 };
  const proof = proofs.arrive;
  const missed = live && earned.factor === 0;
  const line = live && proof ? `${office?.label ?? 'Office'} · ${fmtTime(proof.at)} · ${proof.note ?? ''}` : 'Office · 9:12 AM · 18 min early';
  return (
    <Screen gap={18}>
      <View style={{ flex: 1, minHeight: 300, alignItems: 'center', justifyContent: 'center', gap: 16 }}>
        <Pop>
          <View style={st.bigCheck}>
            <Icon name="pin" size={44} color={colors.white} />
          </View>
        </Pop>
        <Text style={[type.display, { color: colors.ink, textAlign: 'center' }]}>Checked in.</Text>
        <Text style={{ fontSize: 16, color: colors.ink2, textAlign: 'center' }}>{line}</Text>
      </View>
      {missed ? (
        <View style={{ backgroundColor: colors.ink, borderRadius: 24, padding: 20, gap: 4 }}>
          <Text style={[type.eyebrow, { color: colors.nightText3 }]}>Too late for points</Text>
          <Text style={{ fontSize: 15, color: colors.white, lineHeight: 22 }}>More than {LATE_GRACE_MIN} minutes after the deadline. Tomorrow's a new mission.</Text>
        </View>
      ) : (
        <EarnedCard earned={earned} what={earned.factor === 0.5 ? 'arriving (late, half)' : 'arriving'} />
      )}
      <Stats>
        {live && proof ? <StatTile value={fmtTime(proof.at)} label="checked in" /> : <StatTile value="5 of 5" label="on time this week" />}
        <StatTile value={fmt(points)} label="points balance" />
      </Stats>
      <Button label="Back to Today" onPress={goHome} />
    </Screen>
  );
}

const st = StyleSheet.create({
  mapLabel: { position: 'absolute', width: 140, alignItems: 'center' },
  mapLabelText: { backgroundColor: colors.ink, color: colors.white, borderRadius: 999, overflow: 'hidden', paddingVertical: 5, paddingHorizontal: 10, fontSize: 12, fontWeight: '700' },
  sheet: { flex: 1, marginTop: -32, backgroundColor: colors.white, borderTopLeftRadius: 32, borderTopRightRadius: 32, overflow: 'hidden' },
  rows: { backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardLine, borderRadius: 18, paddingVertical: 4, paddingHorizontal: 16 },
  row: { minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  input: {
    flex: 1,
    height: 44,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: '#E0E0E0',
    backgroundColor: colors.white,
    paddingHorizontal: 12,
    fontSize: 15,
    color: colors.ink,
  },
  floatBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  searchBar: { flex: 1, height: 48, borderRadius: 24, backgroundColor: colors.white, flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 14, shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  results: { backgroundColor: colors.white, borderRadius: 18, overflow: 'hidden', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 14, shadowOffset: { width: 0, height: 4 } },
  resultRow: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, paddingHorizontal: 14 },
  addSheet: { flex: 1, marginTop: -28, backgroundColor: colors.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 8, paddingHorizontal: 18, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: -4 } },
  grabber: { alignSelf: 'center', width: 36, height: 5, borderRadius: 3, backgroundColor: '#DCDCDC', marginBottom: 8 },
  sheetSearch: { flexDirection: 'row', alignItems: 'center', gap: 8, height: 48, borderRadius: 14, backgroundColor: '#F2F2F2', paddingHorizontal: 12 },
  nameField: { height: 44, borderRadius: 12, borderWidth: 1, borderColor: '#E0E0E0', paddingHorizontal: 12, fontSize: 16, color: colors.ink },
  day: { width: 42, height: 42, borderRadius: 21, borderWidth: 1, borderColor: '#E0E0E0', alignItems: 'center', justifyContent: 'center' },
  dayOn: { backgroundColor: colors.ink, borderColor: colors.ink },
  liveSheet: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: colors.white, borderTopLeftRadius: 28, borderTopRightRadius: 28, paddingTop: 18, paddingHorizontal: 18, gap: 12, shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 16, shadowOffset: { width: 0, height: -4 } },
  locateBtn: { position: 'absolute', right: 16, top: -60, width: 44, height: 44, borderRadius: 22, backgroundColor: colors.white, alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 10, shadowOffset: { width: 0, height: 3 } },
  placeDot: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.arrive, alignItems: 'center', justifyContent: 'center' },
  findBtn: { height: 44, paddingHorizontal: 16, borderRadius: 12, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  segment: { flexDirection: 'row', gap: 4, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardLine, borderRadius: 14, padding: 4 },
  segBtn: { flex: 1, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  segText: { fontSize: 14, fontWeight: '600', color: colors.ink2 },
  topCard: {
    position: 'absolute',
    left: 12,
    right: 12,
    backgroundColor: colors.white,
    borderRadius: 24,
    padding: 14,
    gap: 12,
    shadowColor: '#000',
    shadowOpacity: 0.12,
    shadowRadius: 16,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },

  dirBtn: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
  statGrid: { flexDirection: 'row', backgroundColor: colors.card, borderWidth: 1, borderColor: colors.cardLine, borderRadius: 16, paddingVertical: 10 },
  stat: { flex: 1, paddingHorizontal: 12, gap: 2 },
  statLine: { borderLeftWidth: 1, borderLeftColor: colors.cardLine },
  simRow: { flexDirection: 'row', gap: 8, flexWrap: 'wrap' },
  sim: { borderWidth: 1, borderStyle: 'dashed', borderColor: '#555555', borderRadius: 999, paddingVertical: 7, paddingHorizontal: 12 },
  bigCheck: { width: 96, height: 96, borderRadius: 48, backgroundColor: colors.ink, alignItems: 'center', justifyContent: 'center' },
});
