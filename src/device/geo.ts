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

export type PlaceHit = Place & { sub: string };

// Search places by name or address while typing. Uses Photon (free OpenStreetMap search, no key),
// nudged towards `near`; falls back to the phone's own geocoder if Photon can't be reached.
export async function searchPlaces(q: string, near?: { lat: number; lng: number } | null): Promise<PlaceHit[]> {
  const query = q.trim();
  if (query.length < 3) return [];
  try {
    const bias = near ? `&lat=${near.lat}&lon=${near.lng}` : '';
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 8000);
    const res = await fetch(`https://photon.komoot.io/api/?q=${encodeURIComponent(query)}&limit=6${bias}`, { signal: ctl.signal });
    clearTimeout(t);
    if (!res.ok) throw new Error(String(res.status));
    const data = await res.json();
    const hits: PlaceHit[] = (data.features ?? []).map((f: any) => {
      const pr = f.properties ?? {};
      const street = [pr.street, pr.housenumber].filter(Boolean).join(' ');
      const label = pr.name || street || pr.city || query;
      const sub = [pr.name ? street : '', pr.district || pr.locality, pr.city, pr.state, pr.country]
        .filter((x: string | undefined, i: number, a: (string | undefined)[]) => x && x !== label && a.indexOf(x) === i)
        .join(', ');
      return { lat: f.geometry.coordinates[1], lng: f.geometry.coordinates[0], label, sub };
    });
    if (hits.length) return hits;
  } catch {
    // fall through to the phone's geocoder
  }
  const found = await Location.geocodeAsync(query).catch(() => []);
  return found.slice(0, 3).map((h) => ({ lat: h.latitude, lng: h.longitude, label: query, sub: 'Address match' }));
}

// A short name for a spot tapped on the map (the phone's own reverse geocoder; free on iOS).
export async function nameOfSpot(lat: number, lng: number): Promise<string> {
  try {
    const [a] = await Location.reverseGeocodeAsync({ latitude: lat, longitude: lng });
    if (a) return a.name || [a.street, a.streetNumber].filter(Boolean).join(' ') || a.district || a.city || 'Pinned spot';
  } catch {
    // ignore
  }
  return 'Pinned spot';
}

// The road route between two points, as a line to draw on the map. Uses OSRM's public server
// (free OpenStreetMap routing, no key). Returns a straight line if it can't be reached.
export async function fetchRoute(from: { lat: number; lng: number }, to: { lat: number; lng: number }): Promise<{ points: { lat: number; lng: number }[]; road: boolean; km?: number; min?: number }> {
  const straight = { points: [from, to], road: false };
  try {
    const ctl = new AbortController();
    const t = setTimeout(() => ctl.abort(), 10000);
    const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${from.lng},${from.lat};${to.lng},${to.lat}?overview=full&geometries=geojson`, { signal: ctl.signal });
    clearTimeout(t);
    if (!res.ok) return straight;
    const data = await res.json();
    const r = data.routes?.[0];
    const coords: [number, number][] = r?.geometry?.coordinates ?? [];
    if (coords.length < 2) return straight;
    return { points: coords.map(([lng, lat]) => ({ lat, lng })), road: true, km: r.distance / 1000, min: r.duration / 60 };
  } catch {
    return straight;
  }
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
