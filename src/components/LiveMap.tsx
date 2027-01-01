import React, { useEffect, useRef } from 'react';
import { StyleProp, ViewStyle } from 'react-native';
import MapView, { Circle, Marker } from 'react-native-maps';
import { colors } from '../theme';

type Point = { lat: number; lng: number };
type Props = {
  place: Point | null; // the office (or other Arrive spot); null = not saved yet
  radius: number; // check-in zone in metres
  you?: Point | null; // latest GPS fix, to fit both on screen
  padding?: { top: number; bottom: number }; // room taken by cards over the map
  style?: StyleProp<ViewStyle>;
};

const ll = (p: Point) => ({ latitude: p.lat, longitude: p.lng });

// A real map (Apple Maps on iPhone, no key needed): the place, its check-in circle and your blue dot.
// Only in the real app and Expo Go; the web preview uses LiveMap.web.tsx.
export function LiveMap({ place, radius, you, padding = { top: 0, bottom: 0 }, style }: Props) {
  const map = useRef<MapView>(null);
  const fitted = useRef(false);
  const edge = { top: padding.top + 40, bottom: padding.bottom + 40, left: 50, right: 50 };

  // Frame the place and you once, when the first fix arrives (after that the user can pan and zoom).
  useEffect(() => {
    if (!place || !you || fitted.current) return;
    fitted.current = true;
    map.current?.fitToCoordinates([ll(place), ll(you)], { edgePadding: edge, animated: true });
  }, [place, you]);

  const delta = Math.max(0.004, (radius / 111000) * 5);
  return (
    <MapView
      ref={map}
      style={style}
      initialRegion={place ? { ...ll(place), latitudeDelta: delta, longitudeDelta: delta } : undefined}
      region={place ? undefined : you ? { ...ll(you), latitudeDelta: 0.01, longitudeDelta: 0.01 } : undefined}
      showsUserLocation
      showsCompass={false}
      showsPointsOfInterests={false}
      mapPadding={{ top: padding.top, bottom: padding.bottom, left: 0, right: 0 }}
    >
      {place ? (
        <>
          <Circle center={ll(place)} radius={radius} strokeColor={colors.arrive} strokeWidth={2} fillColor="rgba(10,132,255,0.12)" />
          <Marker coordinate={ll(place)} pinColor={colors.arrive} />
        </>
      ) : null}
    </MapView>
  );
}
