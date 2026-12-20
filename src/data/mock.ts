export type MissionKind = 'wake' | 'arrive' | 'move' | 'do';

export type Mission = {
  id: MissionKind;
  title: string;
  base: number; // points when proved
};

// Today's four missions (one of each kind), in the order shown on Today.
export const MISSIONS: Mission[] = [
  { id: 'wake', title: 'Wake up at 7:00', base: 20 },
  { id: 'arrive', title: 'Reach the office by 9:30', base: 30 },
  { id: 'move', title: 'Walk 10,000 steps', base: 40 },
  { id: 'do', title: 'Finish pitch deck', base: 50 },
];

export const KIND_INFO: Record<MissionKind, { name: string; blurb: string; base: number }> = {
  wake: { name: 'Wake up', blurb: 'Walk to your TV and scan it to stop the alarm', base: 20 },
  arrive: { name: 'Arrive', blurb: 'Reach a place on time: office, gym, your stop', base: 30 },
  move: { name: 'Move', blurb: 'Hit a step goal before the day ends', base: 40 },
  do: { name: 'Do', blurb: 'Any task, proved with a photo, checklist or focus timer', base: 50 },
};

export const STREAK_DAYS = 12;
export const START_POINTS = 1240;
export const STEP_GOAL = 10000;
export const START_STEPS = 6240;
export const PERFECT_DAY_BONUS = 25;

// Streak bonus: 20% on top of the base points.
export const streakBonus = (base: number) => Math.round(base * 0.2);

export type Reward = { id: string; title: string; detail: string; cost: number; icon: 'shield' | 'spot' | 'ticket' | 'heart' };

export const REWARDS: Reward[] = [
  { id: 'shield', title: 'Streak shield', detail: 'Protects one missed day', cost: 300, icon: 'shield' },
  { id: 'spot', title: 'Extra wake spot', detail: 'Rotate between TV and a 2nd spot', cost: 500, icon: 'spot' },
  { id: 'voucher', title: 'Partner voucher', detail: 'Partner and reward to be decided', cost: 1000, icon: 'ticket' },
  { id: 'donate', title: 'Donate to charity', detail: 'Turn points into a donation', cost: 1500, icon: 'heart' },
];

export const fmt = (n: number) => n.toLocaleString('en-US');
