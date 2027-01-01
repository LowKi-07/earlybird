import React from 'react';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

// Stroke icons drawn from the Earlybird Design (24×24 grid).
export type IconName =
  | 'alarm'
  | 'pin'
  | 'steps'
  | 'task'
  | 'coin'
  | 'plus'
  | 'close'
  | 'back'
  | 'forward'
  | 'scan'
  | 'check'
  | 'shield'
  | 'spot'
  | 'ticket'
  | 'heart'
  | 'sun'
  | 'directions'
  | 'walk'
  | 'flame'
  | 'trash'
  | 'search'
  | 'locate';

type Props = { name: IconName; size?: number; color?: string; strokeWidth?: number };

export function Icon({ name, size = 20, color = '#0A0A0A', strokeWidth = 2 }: Props) {
  const p = { stroke: color, strokeWidth, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, fill: 'none' };
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24">
      {SHAPES[name](p)}
    </Svg>
  );
}

type P = Record<string, unknown>;

const SHAPES: Record<IconName, (p: P) => React.ReactNode> = {
  alarm: (p) => (
    <>
      <Circle cx={12} cy={13} r={8} {...p} />
      <Path d="M12 9v4l2 2M5 3 2 6M22 6l-3-3" {...p} />
    </>
  ),
  pin: (p) => (
    <>
      <Path d="M12 22s7-6.2 7-12a7 7 0 1 0-14 0c0 5.8 7 12 7 12z" {...p} />
      <Circle cx={12} cy={10} r={2.5} {...p} />
    </>
  ),
  steps: (p) => (
    <>
      <Path d="M4 16v-2.4C4 11.5 3 10.5 3 8c0-2.7 1.5-6 4.5-6C9.4 2 10 3.8 10 5.5c0 3.1-2 5.7-2 8.7V16a2 2 0 1 1-4 0z" {...p} />
      <Path d="M20 20v-2.4c0-2.1 1-3.1 1-5.6 0-2.7-1.5-6-4.5-6-1.9 0-2.5 1.8-2.5 3.5 0 3.1 2 5.7 2 8.7V20a2 2 0 1 0 4 0z" {...p} />
    </>
  ),
  task: (p) => (
    <>
      <Rect x={3} y={3} width={18} height={18} rx={4} {...p} />
      <Path d="m8 12 3 3 5-6" {...p} />
    </>
  ),
  coin: (p) => (
    <>
      <Circle cx={12} cy={12} r={9} {...p} />
      <Path d="M12 7v10M9 9.5h4.5a2 2 0 0 1 0 4H9" {...p} />
    </>
  ),
  plus: (p) => <Path d="M12 5v14M5 12h14" {...p} />,
  close: (p) => <Path d="M6 6l12 12M18 6 6 18" {...p} />,
  trash: (p) => <Path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" {...p} />,
  back: (p) => <Path d="m15 18-6-6 6-6" {...p} />,
  forward: (p) => <Path d="m9 18 6-6-6-6" {...p} />,
  scan: (p) => <Path d="M3 7V5a2 2 0 0 1 2-2h2M17 3h2a2 2 0 0 1 2 2v2M21 17v2a2 2 0 0 1-2 2h-2M7 21H5a2 2 0 0 1-2-2v-2" {...p} />,
  check: (p) => <Path d="M20 6 9 17l-5-5" {...p} />,
  shield: (p) => <Path d="M12 2 4 6v6c0 5 3.5 8.5 8 10 4.5-1.5 8-5 8-10V6z" {...p} />,
  spot: (p) => (
    <>
      <Rect x={5} y={7} width={14} height={12} rx={4} {...p} />
      <Path d="M12 7V4" {...p} />
      <Circle cx={9.5} cy={12.5} r={1} {...p} />
      <Circle cx={14.5} cy={12.5} r={1} {...p} />
    </>
  ),
  ticket: (p) => (
    <>
      <Path d="M3 9h18v4a2 2 0 0 0 0 4v2H3v-2a2 2 0 0 0 0-4z" {...p} />
      <Path d="M13 9v10" {...p} />
    </>
  ),
  heart: (p) => <Path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.5-7 10-7 10z" {...p} />,
  sun: (p) => (
    <>
      <Path d="M12 3v2M12 19v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M3 12h2M19 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4" {...p} />
      <Circle cx={12} cy={12} r={4} {...p} />
    </>
  ),
  search: (p) => (
    <>
      <Circle cx={11} cy={11} r={7} {...p} />
      <Path d="m20 20-4-4" {...p} />
    </>
  ),
  locate: (p) => (
    <>
      <Circle cx={12} cy={12} r={4} {...p} />
      <Path d="M12 2v3M12 19v3M2 12h3M19 12h3" {...p} />
    </>
  ),
  directions: (p) => <Path d="M3 11 21 3l-8 18-2-8z" {...p} />,
  walk: (p) => (
    <>
      <Circle cx={13} cy={4} r={2} {...p} />
      <Path d="m9 20 3-6 3 2v5M7 12l3-4 4 1 2 3h3M12 14l-1-5" {...p} />
    </>
  ),
  flame: (p) => <Path d="M12 22c4 0 7-2.7 7-7 0-4-3-6-4-10-2 2-3 4-3 6-1-1-2-2-2-4-2 2-5 5-5 8 0 4.3 3 7 7 7z" {...p} />,
};
