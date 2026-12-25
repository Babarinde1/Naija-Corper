import type { NyscCamp } from '../src/data/nyscCamps.js';

export interface GeocodeResult {
  label: string;
  lat: number;
  lng: number;
  source: 'nominatim' | 'photon';
}

export interface FareEstimateOption {
  id: 'public_bus' | 'private_car' | 'ride_hailing' | 'local_transfer';
  label: string;
  minNgn: number;
  maxNgn: number;
  note: string;
}

export interface RouteResponse {
  distanceKm: number;
  durationMinutes: number;
  polyline: Array<[number, number]>;
  steps: string[];
  provider: 'osrm' | 'estimated_fallback';
  fareEstimates: FareEstimateOption[];
  fareDisclaimer: string;
}

const geocodeCache = new Map<string, { data: GeocodeResult[]; expiresAt: number }>();
const CACHE_TTL_MS = 1000 * 60 * 30;
const OSM_USER_AGENT = 'NaijaCorper/1.0 (https://github.com/naija-corper; educational NYSC guidance app)';

function roundTo500(n: number): number {
  if (n < 2000) return Math.round(n / 100) * 100;
  return Math.round(n / 500) * 500;
}

export function estimateTransportFaresNgn(distanceKm: number): FareEstimateOption[] {
  const d = Math.max(1, distanceKm);

  // Indicative 2025/2026 Nigerian transport cost bands (NGN)
  const isLocal = d <= 45;
  const isMedium = d > 45 && d <= 220;

  // 1. Public commercial bus / interstate park transit
  let busMin: number;
  let busMax: number;
  let busNote: string;
  if (isLocal) {
    busMin = 400 + d * 45;
    busMax = 800 + d * 85;
    busNote = 'Public danfo, BRT, or local commercial bus + final bike/keke drop to camp gate.';
  } else if (isMedium) {
    busMin = 2500 + d * 32;
    busMax = 4500 + d * 55;
    busNote = 'Regional park bus or sienna shuttle to nearest town, plus short feeder drop.';
  } else {
    busMin = 6000 + d * 38;
    busMax = 11000 + d * 68;
    busNote = 'Interstate motor park coach (e.g. standard vs AC executive bus) + local camp transfer.';
  }

  // 2. Private car fuel estimate (~12 km/L realistic highway/mixed average, NGN 950 - 1,250/L band)
  const litres = d / 11.5;
  const fuelMin = litres * 950;
  const fuelMax = litres * 1250 + (d > 150 ? 3500 : 1000); // tolls / contingency buffer

  // 3. Ride-hailing / private drop / airport-to-camp charter
  const charterMin = isLocal ? 1800 + d * 190 : 12000 + d * 155;
  const charterMax = isLocal ? 3200 + d * 310 : 20000 + d * 245;

  // 4. Local park-to-camp / feeder transfer
  const localMin = isLocal ? 300 + d * 35 : 1000;
  const localMax = isLocal ? 700 + d * 70 : 3500;
  const localNote = isLocal
    ? 'Shared tricycle (keke), okada, or short town shuttle estimate.'
    : 'Final leg only: from destination state motor park or airport to the NYSC camp gate.';

  return [
    {
      id: 'public_bus',
      label: isLocal ? 'Public City Bus' : 'Interstate Bus / Park Coach',
      minNgn: roundTo500(busMin),
      maxNgn: roundTo500(busMax),
      note: busNote,
    },
    {
      id: 'private_car',
      label: 'Private Car (Fuel Est.)',
      minNgn: roundTo500(fuelMin),
      maxNgn: roundTo500(fuelMax),
      note: 'Estimated fuel cost (~11.5 km/L) at indicative NGN 950 to 1,250 per litre.',
    },
    {
      id: 'ride_hailing',
      label: isLocal ? 'Ride-Hailing (Bolt/Uber)' : 'Private Car Charter / Drop',
      minNgn: roundTo500(charterMin),
      maxNgn: roundTo500(charterMax),
      note: isLocal
        ? 'Direct door-to-gate ride-hailing range; surge pricing may apply.'
        : 'Approximate private vehicle hire or full sienna drop-off.',
    },
    {
      id: 'local_transfer',
      label: isLocal ? 'Shared Keke / Shuttle' : 'Park-to-Camp Last Mile',
      minNgn: roundTo500(localMin),
      maxNgn: roundTo500(localMax),
      note: localNote,
    },
  ];
}

export async function geocodeNigerianAddress(query: string): Promise<GeocodeResult[]> {
  const clean = query.trim().slice(0, 180);
  if (clean.length < 2) return [];

  const cacheKey = clean.toLowerCase();
  const cached = geocodeCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) {
    return cached.data;
  }

  let results: GeocodeResult[] = [];

  // Primary free API: OpenStreetMap Nominatim (biased to Nigeria)
  try {
    const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&limit=5&countrycodes=ng&q=${encodeURIComponent(clean)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6500);
    const res = await fetch(url, {
      headers: { 'User-Agent': OSM_USER_AGENT, Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const items = (await res.json()) as Array<{ display_name?: string; lat?: string; lon?: string }>;
      results = items
        .map((item) => ({
          label: String(item.display_name || '').trim(),
          lat: Number(item.lat),
          lng: Number(item.lon),
          source: 'nominatim' as const,
        }))
        .filter((x) => x.label && Number.isFinite(x.lat) && Number.isFinite(x.lng));
    }
  } catch {
    // Fall through to Photon
  }

  // Secondary free API: Photon (Komoot OpenStreetMap geocoder)
  if (results.length === 0) {
    try {
      const url = `https://photon.komoot.io/api/?q=${encodeURIComponent(`${clean} Nigeria`)}&limit=5`;
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 6500);
      const res = await fetch(url, {
        headers: { 'User-Agent': OSM_USER_AGENT, Accept: 'application/json' },
        signal: controller.signal,
      });
      clearTimeout(timer);

      if (res.ok) {
        const json = (await res.json()) as {
          features?: Array<{
            geometry?: { coordinates?: [number, number] };
            properties?: { name?: string; city?: string; state?: string; country?: string };
          }>;
        };
        results = (json.features ?? [])
          .map((f) => {
            const p = f.properties ?? {};
            const label = [p.name, p.city, p.state, p.country].filter(Boolean).join(', ');
            const [lng, lat] = f.geometry?.coordinates ?? [NaN, NaN];
            return { label, lat: Number(lat), lng: Number(lng), source: 'photon' as const };
          })
          .filter((x) => x.label && Number.isFinite(x.lat) && Number.isFinite(x.lng));
      }
    } catch {
      // Return empty gracefully
    }
  }

  if (results.length > 0) {
    if (geocodeCache.size > 400) {
      const oldestKey = geocodeCache.keys().next().value;
      if (oldestKey) geocodeCache.delete(oldestKey);
    }
    geocodeCache.set(cacheKey, { data: results, expiresAt: Date.now() + CACHE_TTL_MS });
  }

  return results;
}

export async function reverseGeocodeNigerianCoords(lat: number, lng: number): Promise<string> {
  try {
    const url = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${encodeURIComponent(lat)}&lon=${encodeURIComponent(lng)}`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 6000);
    const res = await fetch(url, {
      headers: { 'User-Agent': OSM_USER_AGENT, Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (res.ok) {
      const data = (await res.json()) as { display_name?: string };
      if (data.display_name) return data.display_name;
    }
  } catch {
    // Fallback below
  }
  return `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function formatStepInstruction(step: {
  maneuver?: { type?: string; modifier?: string };
  name?: string;
  distance?: number;
}): string {
  const distM = Math.round(step.distance ?? 0);
  const distText = distM >= 1000 ? `${(distM / 1000).toFixed(1)} km` : `${distM} m`;
  const type = step.maneuver?.type || 'continue';
  const mod = step.maneuver?.modifier ? step.maneuver.modifier.replace(/_/g, ' ') : '';
  const road = step.name && step.name.trim() ? ` onto ${step.name.trim()}` : '';

  if (type === 'depart') return `Head ${mod || 'out'}${road} (${distText})`;
  if (type === 'arrive') return `Arrive at the NYSC Orientation Camp area`;
  if (type === 'roundabout' || type === 'rotary') return `Take the roundabout${road} (${distText})`;
  if (type === 'turn') return `Turn ${mod || 'ahead'}${road} (${distText})`;
  if (type === 'merge') return `Merge ${mod || 'ahead'}${road} (${distText})`;
  return `Continue ${mod || 'straight'}${road} (${distText})`;
}

export async function calculateDrivingRoute(
  origin: { lat: number; lng: number },
  destination: Pick<NyscCamp, 'lat' | 'lng' | 'state' | 'shortName'>
): Promise<RouteResponse> {
  const fareDisclaimer =
    'Indicative Nigerian Naira estimates only. Actual fares change with fuel prices, travel season, bus operator, traffic, and departure park.';

  try {
    const url = `https://router.project-osrm.org/route/v1/driving/${origin.lng},${origin.lat};${destination.lng},${destination.lat}?overview=full&geometries=geojson&steps=true`;
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8500);
    const res = await fetch(url, {
      headers: { 'User-Agent': OSM_USER_AGENT, Accept: 'application/json' },
      signal: controller.signal,
    });
    clearTimeout(timer);

    if (res.ok) {
      const json = (await res.json()) as {
        code?: string;
        routes?: Array<{
          distance?: number;
          duration?: number;
          geometry?: { coordinates?: Array<[number, number]> };
          legs?: Array<{
            steps?: Array<{
              maneuver?: { type?: string; modifier?: string };
              name?: string;
              distance?: number;
            }>;
          }>;
        }>;
      };
      const route = json.routes?.[0];
      const coords = route?.geometry?.coordinates ?? [];
      if (json.code === 'Ok' && route && coords.length >= 2) {
        const distanceKm = Number(((route.distance ?? 0) / 1000).toFixed(1));
        const durationMinutes = Math.max(1, Math.round((route.duration ?? 0) / 60));
        // Convert GeoJSON [lng, lat] -> Leaflet [lat, lng]
        const polyline: Array<[number, number]> = coords.map(([lng, lat]) => [lat, lng]);
        const rawSteps = route.legs?.[0]?.steps ?? [];
        const steps = rawSteps
          .filter((s, idx) => (s.distance ?? 0) > 40 || idx === 0 || idx === rawSteps.length - 1)
          .slice(0, 18)
          .map(formatStepInstruction);

        return {
          distanceKm,
          durationMinutes,
          polyline,
          steps,
          provider: 'osrm',
          fareEstimates: estimateTransportFaresNgn(distanceKm),
          fareDisclaimer,
        };
      }
    }
  } catch {
    // Graceful estimated fallback below when public OSRM server is unavailable
  }

  // Fallback road estimate (straight-line × 1.28 Nigerian road winding factor)
  const straightKm = haversineKm(origin.lat, origin.lng, destination.lat, destination.lng);
  const estRoadKm = Number(Math.max(1, straightKm * 1.28).toFixed(1));
  const estMinutes = Math.max(5, Math.round((estRoadKm / 55) * 60));

  return {
    distanceKm: estRoadKm,
    durationMinutes: estMinutes,
    polyline: [
      [origin.lat, origin.lng],
      [destination.lat, destination.lng],
    ],
    steps: [
      `Direct driving route service was temporarily busy, showing an estimated line and road distance (~${estRoadKm} km).`,
      `Head toward ${destination.state} (${destination.shortName}) using major federal/state highways.`,
      `Confirm final directions from the destination park to the camp gate and verify the exact address on your Call-Up Letter.`,
    ],
    provider: 'estimated_fallback',
    fareEstimates: estimateTransportFaresNgn(estRoadKm),
    fareDisclaimer,
  };
}
