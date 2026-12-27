// Wake-up alarms and the thing you scan at home to stop them.

export type WakeAlarm = { id: string; h: number; m: number; on: boolean; armedAt: number }; // armedAt: when it was set or turned on
export type ScanKind = 'tv' | 'door' | 'fridge' | 'pet' | 'other';
export type ScanTarget = { kind: ScanKind; name: string; photo: string | null };

// The suggestion pills on the wake-up screen. Pets and "Other" are named by the user.
export const SCAN_KINDS: { kind: ScanKind; label: string; askName?: string }[] = [
  { kind: 'tv', label: 'TV' },
  { kind: 'door', label: 'Door' },
  { kind: 'fridge', label: 'Fridge' },
  { kind: 'pet', label: 'Pet', askName: "Your pet's name" },
  { kind: 'other', label: 'Other', askName: 'What is it? For example, coffee machine' },
];

export const defaultName = (kind: ScanKind) => (kind === 'pet' || kind === 'other' ? '' : SCAN_KINDS.find((k) => k.kind === kind)!.label);

// How the target reads in a sentence: "find your TV", "find Bruno".
export function targetPhrase(t: ScanTarget | null): string {
  if (!t) return 'your TV';
  const name = t.name.trim() || SCAN_KINDS.find((k) => k.kind === t.kind)!.label.toLowerCase();
  if (t.kind === 'pet' && t.name.trim()) return name;
  return `your ${t.kind === 'tv' ? 'TV' : name.charAt(0).toLowerCase() + name.slice(1)}`;
}

// Short title for cards: "TV", "Front door", "Bruno".
export const targetTitle = (t: ScanTarget | null) => (t ? t.name.trim() || SCAN_KINDS.find((k) => k.kind === t.kind)!.label : 'Living room TV');

export const newAlarmId = () => Math.random().toString(36).slice(2, 10);
