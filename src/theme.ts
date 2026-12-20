import { Platform, TextStyle } from 'react-native';

// Native driver isn't available on web; fall back to JS animations there.
export const ND = Platform.OS !== 'web';

export const colors = {
  // Everyday screens: white with subtle grey cards
  paper: '#FFFFFF',
  card: '#F7F7F7',
  cardLine: '#EBEBEB',
  divider: '#EDEDED',
  soft: '#E8E8E8',
  ink: '#0A0A0A',
  ink2: '#5C5C5C',
  ink3: '#9A9A9A',

  // Alarm / camera screens: dark
  night: '#000000',
  night2: '#161616',
  night3: '#1F1F1F',
  nightLine: '#333333',
  nightText2: '#B3B3B3',
  nightText3: '#A3A3A3',
  nightText4: '#8A8A8A',

  white: '#FFFFFF',

  // Category colours: for data and accents only, never for whole surfaces
  wake: '#5E5CE6',
  wakeSoft: '#B8B7F7',
  wakeLine: '#8E8CF0',
  wakeTrack: '#24234F',
  wakeText: '#4B49C8', // on white
  arrive: '#0A84FF',
  move: '#FF5A1F',
  moveSoft: '#FFE3D6',
  moveText: '#B8410E', // on white
  do: '#30B0C7',

  // Success
  success: '#30D158',
  successSoft: '#E6F9EC',
  successDeep: '#1A7F37', // where text is white
  alert: '#FF453A', // "alarm still ringing" dot

  // Info banner
  banner: '#FFF8DB',
  bannerLine: '#F2E3A6',
  bannerIcon: '#8A6400',
};

export const type: Record<string, TextStyle> = {
  mega: { fontSize: 88, fontWeight: '800', letterSpacing: -4, fontVariant: ['tabular-nums'] },
  hero: { fontSize: 40, fontWeight: '800', letterSpacing: -1.4, lineHeight: 44 },
  display: { fontSize: 44, fontWeight: '800', letterSpacing: -1.6, lineHeight: 48 },
  title: { fontSize: 30, fontWeight: '800', letterSpacing: -0.8, lineHeight: 34 },
  heading: { fontSize: 17, fontWeight: '700' },
  body: { fontSize: 16, lineHeight: 23 },
  lead: { fontSize: 17, lineHeight: 25 },
  label: { fontSize: 15, fontWeight: '600' },
  small: { fontSize: 13, lineHeight: 18 },
  eyebrow: { fontSize: 12, fontWeight: '700', letterSpacing: 1.6, textTransform: 'uppercase' },
};
