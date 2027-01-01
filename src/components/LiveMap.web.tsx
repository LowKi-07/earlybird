import React, { useState } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import { StreetMap } from './Illustrations';

// The web preview can't show a real map, so it draws the demo street map in the same space.
export function LiveMap({ style, place }: { place: unknown; radius: number; you?: unknown; padding?: unknown; onPick?: unknown; route?: unknown; start?: unknown; style?: StyleProp<ViewStyle> }) {
  const [size, setSize] = useState({ w: 0, h: 0 });
  return (
    <View style={[{ backgroundColor: '#EFEFEF', overflow: 'hidden' }, style]} onLayout={(e) => setSize({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}>
      {size.w ? <StreetMap width={size.w} height={size.h} zoneRadius={place ? 30 : 0} /> : null}
    </View>
  );
}
