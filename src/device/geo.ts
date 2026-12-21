import * as Location from 'expo-location';

export type Place = { lat: number; lng: number; label: string };

// Straight-line distance in metres between two points (haversine).
export function distanceM(a: { lat: number; lng: number }, b: { lat: number; lng: number }) {
  const R = 6371000;
  const rad = (d: number) => (d * Math.PI) / 180;
  const dLat = rad(b.lat - a.lat);
  const dLng = rad(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}

export async function askLocation(): Promise<boolean> {
  const { status } = await Location.requestForegroundPermissionsAsync();
  return status === 'granted';
}

export async function currentPlace(label = 'Office'): Promise<Place> {
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High });
  return { lat: pos.coords.latitude, lng: pos.coords.longitude, label };
}

// Turn a typed address into a place (uses the phone's own geocoder; free on iOS).
export async function findAddress(address: string): Promise<Place | null> {
  const hits = await Location.geocodeAsync(address);
  if (!hits.length) return null;
  return { lat: hits[0].latitude, lng: hits[0].longitude, label: address };
}

export type Fix = { lat: number; lng: number; accuracy: number; speed: number | null; at: number };

// Location updates while the app is open. Returns a stop function.
export async function watchFixes(onFix: (f: Fix) => void, onError: (msg: string) => void): Promise<() => void> {
  const sub = await Location.watchPositionAsync(
    { accuracy: Location.Accuracy.High, timeInterval: 3000, distanceInterval: 5 },
    (p) =>
      onFix({
        lat: p.coords.latitude,
        lng: p.coords.longitude,
        accuracy: p.coords.accuracy ?? 999,
        speed: p.coords.speed,
        at: p.timestamp,
      }),
    (reason) => onError(reason),
  );
  return () => sub.remove();
}

export const fmtDistance = (m: number) => (m >= 1000 ? `${(m / 1000).toFixed(1)} km` : `${Math.round(m)} m`);
