import React from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';

// The web preview always runs the demo, which draws its own map; this only keeps the import working there.
export function LiveMap({ style }: { place: unknown; radius: number; you?: unknown; padding?: unknown; onPick?: unknown; route?: unknown; start?: unknown; style?: StyleProp<ViewStyle> }) {
  return <View style={[{ backgroundColor: '#EFEFEF' }, style]} />;
}
