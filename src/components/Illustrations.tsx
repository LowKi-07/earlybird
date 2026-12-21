import React from 'react';
import { Platform, StyleSheet, Text, View, ViewStyle } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop, Text as SvgText } from 'react-native-svg';
import { colors } from '../theme';

// SVG <Text> defaults to a serif on web; native already uses the system font.
const SVG_FONT = Platform.OS === 'web' ? '-apple-system, BlinkMacSystemFont, "Helvetica Neue", Arial, sans-serif' : undefined;

// Drawn stand-ins for the camera and map. The real app would show the live camera and a map SDK;
// the user's own photos stay in the design canvas and never go into this public repo.

// A living room with a wall-mounted TV over a console. The TV sits at a known box so overlays can frame it.
// `tv` is the screen rectangle in the scene's own 390×844 coordinates.
export const TV_BOX = { x: 40, y: 214, w: 170, h: 112 };

export function LivingRoom({ width, height, style }: { width: number; height: number; style?: ViewStyle }) {
  return (
    <Svg width={width} height={height} viewBox="0 0 390 844" preserveAspectRatio="xMidYMid slice" style={style}>
      <Defs>
        <LinearGradient id="wall" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#3A3631" />
          <Stop offset="1" stopColor="#24211E" />
        </LinearGradient>
        <LinearGradient id="floor" x1="0" y1="0" x2="0" y2="1">
          <Stop offset="0" stopColor="#5B4632" />
          <Stop offset="1" stopColor="#2E2318" />
        </LinearGradient>
        <LinearGradient id="window" x1="0" y1="0" x2="1" y2="1">
          <Stop offset="0" stopColor="#B9C3CC" />
          <Stop offset="1" stopColor="#7D8792" />
        </LinearGradient>
      </Defs>
      <Rect x={0} y={0} width={390} height={560} fill="url(#wall)" />
      <Rect x={0} y={560} width={390} height={284} fill="url(#floor)" />
      {/* window with morning light */}
      <Rect x={268} y={140} width={104} height={250} rx={4} fill="url(#window)" opacity={0.85} />
      <Path d="M320 140v250M268 265h104" stroke="#2A2724" strokeWidth={5} />
      <Path d="M262 130h116v14H262z" fill="#1C1A18" />
      {/* TV */}
      <Rect x={TV_BOX.x - 6} y={TV_BOX.y - 6} width={TV_BOX.w + 12} height={TV_BOX.h + 12} rx={4} fill="#0B0B0B" />
      <Rect x={TV_BOX.x} y={TV_BOX.y} width={TV_BOX.w} height={TV_BOX.h} fill="#141418" />
      <Path d={`M${TV_BOX.x} ${TV_BOX.y}l60 0-60 70z`} fill="#FFFFFF" opacity={0.04} />
      {/* console */}
      <Rect x={22} y={420} width={210} height={70} rx={4} fill="#6B4F35" />
      <Rect x={22} y={420} width={210} height={8} fill="#7C5E41" />
      <Path d="M92 432v50M162 432v50" stroke="#4E3926" strokeWidth={2} />
      <Rect x={34} y={490} width={6} height={22} fill="#2A1F15" />
      <Rect x={214} y={490} width={6} height={22} fill="#2A1F15" />
      {/* plant + speaker */}
      <Rect x={188} y={384} width={26} height={36} rx={4} fill="#1E1E1E" />
      <Path d="M44 418c-6-20 4-36 12-44 2 14 0 28-4 44zM56 418c0-18 10-30 22-34-4 14-8 26-14 34z" fill="#3F5A3A" />
      <Rect x={42} y={404} width={26} height={16} rx={3} fill="#C9C2B8" />
      {/* rug + sofa edge */}
      <Path d="M30 700h330l30 144H0z" fill="#8D8478" opacity={0.35} />
      <Rect x={250} y={600} width={160} height={120} rx={20} fill="#47505A" />
      <Rect x={250} y={590} width={160} height={40} rx={18} fill="#56606B" />
    </Svg>
  );
}

// Thumbnail of the wake spot: the TV, cropped.
export function TvThumb({ width = 120, height = 80 }: { width?: number; height?: number }) {
  return (
    <View style={{ width, height, borderRadius: 12, overflow: 'hidden', backgroundColor: '#24211E' }}>
      <Svg width={width} height={height} viewBox={`${TV_BOX.x - 30} ${TV_BOX.y - 30} ${TV_BOX.w + 60} ${(TV_BOX.w + 60) * (height / width)}`}>
        <G>
          <Rect x={0} y={0} width={390} height={560} fill="#33302B" />
          <Rect x={TV_BOX.x - 6} y={TV_BOX.y - 6} width={TV_BOX.w + 12} height={TV_BOX.h + 12} rx={4} fill="#0B0B0B" />
          <Rect x={TV_BOX.x} y={TV_BOX.y} width={TV_BOX.w} height={TV_BOX.h} fill="#1C1B2E" />
          <Rect x={22} y={TV_BOX.y + TV_BOX.h + 60} width={210} height={70} rx={4} fill="#6B4F35" />
        </G>
      </Svg>
    </View>
  );
}

// Stylised street map with a route from you (bottom left) to Work (top right).
export type Region = { x: number; y: number; w: number; h: number };
export const MAP_FULL: Region = { x: 0, y: 0, w: 390, h: 844 };
export const MAP = { w: 390, h: 844, you: { x: 96, y: 690 }, work: { x: 300, y: 250 } };
const ROUTE_D = 'M96 690 L96 560 L200 520 L200 380 L300 340 L300 250';

export function StreetMap({
  width,
  height,
  zoneRadius = 30,
  progress = 0,
  region = MAP_FULL,
  style,
}: {
  width: number;
  height: number;
  zoneRadius?: number;
  progress?: number; // 0..1 along the route, moves the "you" dot
  region?: Region; // part of the 390×844 map to frame
  style?: ViewStyle;
}) {
  const pts = [
    [96, 690],
    [96, 560],
    [200, 520],
    [200, 380],
    [300, 340],
    [300, 250],
  ];
  const me = pointAlong(pts, progress);
  return (
    <Svg width={width} height={height} viewBox={`${region.x} ${region.y} ${region.w} ${region.h}`} preserveAspectRatio="xMidYMid slice" style={style}>
      <Rect x={0} y={0} width={390} height={844} fill="#EFEFEF" />
      {/* parks and water */}
      <Path d="M0 100h140v130H0z" fill="#DCEBD6" />
      <Path d="M250 600h140v180H250z" fill="#DCEBD6" />
      <Path d="M0 300c60 20 80 80 40 140S0 520 0 520z" fill="#CFE3F3" />
      {/* blocks of streets */}
      <G stroke="#FFFFFF" strokeWidth={14} strokeLinecap="round">
        <Path d="M0 560h390M0 380h390M0 250h390M0 720h390M96 0v844M200 0v844M300 0v844" />
      </G>
      <G stroke="#FFFFFF" strokeWidth={6}>
        <Path d="M0 470h390M0 640h390M0 160h390M40 0v844M150 0v844M250 0v844M350 0v844" />
      </G>
      <Path d="M-20 620 L420 300" stroke="#FFE7A3" strokeWidth={18} />
      {/* route */}
      <Path d={ROUTE_D} stroke="#0A84FF" strokeOpacity={0.25} strokeWidth={14} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      <Path d={ROUTE_D} stroke={colors.arrive} strokeWidth={7} fill="none" strokeLinejoin="round" strokeLinecap="round" />
      {/* check-in zone and destination */}
      <Circle cx={MAP.work.x} cy={MAP.work.y} r={zoneRadius} fill={colors.arrive} fillOpacity={0.12} stroke={colors.arrive} strokeWidth={2} strokeDasharray="5 4" />
      <Circle cx={MAP.work.x} cy={MAP.work.y} r={11} fill={colors.ink} />
      <Circle cx={MAP.work.x} cy={MAP.work.y} r={4} fill={colors.white} />
      <SvgText fontFamily={SVG_FONT} x={MAP.work.x + 18} y={MAP.work.y - 12} fontSize={15} fontWeight="700" fill={colors.ink}>
        Work
      </SvgText>
      {/* you */}
      <Circle cx={me.x} cy={me.y} r={18} fill={colors.arrive} fillOpacity={0.2} />
      <Circle cx={me.x} cy={me.y} r={9} fill={colors.arrive} stroke={colors.white} strokeWidth={3} />
    </Svg>
  );
}

function pointAlong(pts: number[][], t: number) {
  const segs = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1]));
  let d = Math.max(0, Math.min(1, t)) * segs.reduce((a, b) => a + b, 0);
  for (let i = 0; i < segs.length; i++) {
    if (d <= segs[i]) {
      const k = segs[i] ? d / segs[i] : 0;
      return { x: pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, y: pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k };
    }
    d -= segs[i];
  }
  const last = pts[pts.length - 1];
  return { x: last[0], y: last[1] };
}

// Laptop showing the finished title slide, as seen through the proof camera.
export function LaptopSlide({ style }: { style?: ViewStyle }) {
  return (
    <View style={[styles.laptopWrap, style]}>
      <Svg width="100%" height="100%" viewBox="0 0 300 400" preserveAspectRatio="xMidYMid slice">
        <Rect x={0} y={0} width={300} height={400} fill="#2B2723" />
        <Rect x={0} y={280} width={300} height={120} fill="#6E5A47" />
        <Rect x={30} y={90} width={240} height={160} rx={10} fill="#111111" />
        <Rect x={40} y={100} width={220} height={140} rx={3} fill="#F5F5F0" />
        <Rect x={58} y={128} width={40} height={6} rx={3} fill={colors.do} />
        <SvgText fontFamily={SVG_FONT} x={58} y={168} fontSize={22} fontWeight="800" fill="#111">
          The Pitch
        </SvgText>
        <SvgText fontFamily={SVG_FONT} x={58} y={192} fontSize={11} fill="#666">
          Final deck · v12
        </SvgText>
        <Rect x={58} y={210} width={90} height={5} rx={2.5} fill="#D0D0CA" />
        <Path d="M10 250h280l20 34H-10z" fill="#BDBDBD" />
        <Rect x={120} y={258} width={60} height={8} rx={4} fill="#A3A3A3" />
      </Svg>
    </View>
  );
}

export function MapLabel({ text, style }: { text: string; style?: ViewStyle }) {
  return (
    <View style={[styles.mapLabel, style]}>
      <Text style={styles.mapLabelText}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  laptopWrap: { overflow: 'hidden', backgroundColor: '#1A1A1A' },
  mapLabel: { position: 'absolute', backgroundColor: colors.ink, borderRadius: 999, paddingVertical: 5, paddingHorizontal: 10 },
  mapLabelText: { color: colors.white, fontSize: 12, fontWeight: '700' },
});
