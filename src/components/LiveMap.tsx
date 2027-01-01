import React, { useEffect, useRef } from 'react';
import { StyleProp, View, ViewStyle } from 'react-native';
import MapView, { Circle, Marker, Polyline } from 'react-native-maps';
import { colors } from '../theme';

type Point = { lat: number; lng: number };
type Props = {
  place: Point | null; // the office (or other Arrive spot); null = not saved yet
  radius: number; // check-in zone in metres
  you?: Point | null; // latest GPS fix, to fit both on screen
  padding?: { top: number; bottom: number }; // room taken by cards over the map
  style?: StyleProp<ViewStyle>;
  onPick?: (p: Point) => void; // tap the map or drag the pin to move the place
  route?: Point[] | null; // the way there, drawn as a line (road route, or straight if routing failed)
  start?: Point | null; // where the trip started
};

const ll = (p: Point) => ({ latitude: p.lat, longitude: p.lng });

// A real map (Apple Maps on iPhone, no key needed): the place, its check-in circle and your blue dot.
// Only in the real app and Expo Go; the web preview uses LiveMap.web.tsx.
export function LiveMap({ place, radius, you, padding = { top: 0, bottom: 0 }, style, onPick, route, start }: Props) {
  const map = useRef<MapView>(null);
  const fitted = useRef(false);
  const edge = { top: padding.top + 40, bottom: padding.bottom + 40, left: 50, right: 50 };

  // Frame the place and you once, when the first fix arrives (after that the user can pan and zoom).
  useEffect(() => {
    if (!you || fitted.current) return;
    fitted.current = true;
    if (place) map.current?.fitToCoordinates([ll(place), ll(you), ...(start ? [ll(start)] : [])], { edgePadding: edge, animated: true });
    else map.current?.animateToRegion({ ...ll(you), latitudeDelta: 0.01, longitudeDelta: 0.01 }, 500);
  }, [place, you]);

  const delta = Math.max(0.004, (radius / 111000) * 5);

  // When the place changes (search, tap, current location), glide the map to it.
  const shown = useRef(place ? `${place.lat},${place.lng}` : '');
  useEffect(() => {
    if (!place) return;
    const key = `${place.lat},${place.lng}`;
    if (key === shown.current) return;
    shown.current = key;
    map.current?.animateToRegion({ ...ll(place), latitudeDelta: delta, longitudeDelta: delta }, 500);
  }, [place, delta]);

  const pick = (e: { nativeEvent: { coordinate: { latitude: number; longitude: number } } }) =>
    onPick?.({ lat: e.nativeEvent.coordinate.latitude, lng: e.nativeEvent.coordinate.longitude });

  return (
    <MapView
      ref={map}
      style={style}
      initialRegion={place ? { ...ll(place), latitudeDelta: delta, longitudeDelta: delta } : undefined}
      showsUserLocation
      showsCompass={false}
      showsPointsOfInterests={false}
      mapPadding={{ top: padding.top, bottom: padding.bottom, left: 0, right: 0 }}
      onPress={onPick ? pick : undefined}
    >
      {route && route.length > 1 ? (
        <>
          <Polyline coordinates={route.map(ll)} strokeColor={colors.white} strokeWidth={9} lineCap="round" lineJoin="round" />
          <Polyline coordinates={route.map(ll)} strokeColor={colors.arrive} strokeWidth={5} lineCap="round" lineJoin="round" />
        </>
      ) : null}
      {start ? (
        <Marker coordinate={ll(start)} anchor={{ x: 0.5, y: 0.5 }} tracksViewChanges={false} accessibilityLabel="Where you started">
          <View style={{ width: 16, height: 16, borderRadius: 8, backgroundColor: colors.white, borderWidth: 3, borderColor: colors.ink }} />
        </Marker>
      ) : null}
      {place ? (
        <>
          <Circle center={ll(place)} radius={radius} strokeColor={colors.arrive} strokeWidth={2} fillColor="rgba(10,132,255,0.12)" />
          <Marker coordinate={ll(place)} pinColor={colors.arrive} draggable={!!onPick} onDragEnd={onPick ? pick : undefined} />
        </>
      ) : null}
    </MapView>
  );
}
