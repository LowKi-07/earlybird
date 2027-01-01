// Arrive missions: the places you go to on a schedule (office, gym, college…), each with its own
// arrive-by time, check-in zone and days.

import type { Place } from '../device/geo';

export type PlaceKind = 'gym' | 'office' | 'college' | 'school' | 'other';
export type Clock = { h: number; m: number };

export type ArriveMission = {
  id: string;
  kind: PlaceKind;
  name: string; // "Tekion", "Cult Whitefield"
  place: Place; // the pin; place.label is the address or spot name
  arriveBy: Clock;
  radius: number; // check-in zone in metres
  days: number[]; // 0 = Sunday … 6 = Saturday; empty = once
  on: boolean;
  day: string; // the day it was made; a one-time mission is for this day only
  done?: { day: string; result: 'checked' | 'late' | 'missed' }; // the last check-in
};

// A one-time mission whose day has passed, kept so it can be set again.
export type ArriveRecent = Omit<ArriveMission, 'on' | 'days' | 'done'> & { result: 'checked' | 'late' | 'missed' };

// The suggestion pills on the Arrive screen.
export const PLACE_KINDS: { kind: PlaceKind; label: string; placeholder: string }[] = [
  { kind: 'gym', label: 'Gym', placeholder: 'Gym name, for example Cult Whitefield' },
  { kind: 'office', label: 'Office', placeholder: 'Office name, for example Tekion' },
  { kind: 'college', label: 'College', placeholder: 'College name' },
  { kind: 'school', label: 'School', placeholder: 'School name' },
  { kind: 'other', label: 'Other', placeholder: 'What is this place?' },
];

export const kindLabel = (k: PlaceKind) => (k === 'other' ? 'Place' : PLACE_KINDS.find((p) => p.kind === k)!.label);

export const WEEKDAYS = [1, 2, 3, 4, 5];
const SHORT = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

// "Weekdays", "Every day", "Mon, Wed, Fri", "Once".
export function daysText(days: number[]): string {
  if (days.length === 0) return 'Once';
  if (days.length === 7) return 'Every day';
  const k = [...days].sort().join(',');
  if (k === '1,2,3,4,5') return 'Weekdays';
  if (k === '0,6') return 'Weekends';
  return [1, 2, 3, 4, 5, 6, 0].filter((d) => days.includes(d)).map((d) => SHORT[d]).join(', ');
}

const dayKey = (d: Date) => `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`;

// Does this mission run on the given date?
export function runsOn(m: ArriveMission, date = new Date()): boolean {
  if (!m.on) return false;
  if (m.days.length === 0) return m.day === dayKey(date);
  return m.days.includes(date.getDay());
}

// The next day it runs after today, as words: "tomorrow", "Monday".
export function nextRunText(m: ArriveMission, from = new Date()): string | null {
  if (!m.on || m.days.length === 0) return null;
  for (let i = 1; i <= 7; i++) {
    const d = new Date(from);
    d.setDate(d.getDate() + i);
    if (m.days.includes(d.getDay())) return i === 1 ? 'tomorrow' : ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][d.getDay()];
  }
  return null;
}

// Today's mission to show on the Today screen: the earliest one that runs today, else the first that is on.
export function pickToday(list: ArriveMission[], date = new Date()): ArriveMission | null {
  const today = list.filter((m) => runsOn(m, date)).sort((a, b) => a.arriveBy.h * 60 + a.arriveBy.m - (b.arriveBy.h * 60 + b.arriveBy.m));
  return today[0] ?? list.find((m) => m.on) ?? null;
}

export const newMissionId = () => Math.random().toString(36).slice(2, 10);
