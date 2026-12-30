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

export interface PpaRouteInput {
  camp: NyscCamp;
  ppaName?: string;
  ppaAddress?: string;
  lga?: string;
  lgaSecretariatHint?: string;
}

export interface PpaRouteResponse extends RouteResponse {
  camp: { id: string; state: string; shortName: string; address: string; lat: number; lng: number };
  destination: {
    resolutionType: 'ppa' | 'lga_secretariat' | 'state_fallback';
    title: string;
    address: string;
    lat: number;
    lng: number;
    queryUsed: string;
    fallbackReason: string | null;
  };
}

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'near', 'along', 'road', 'street', 'avenue', 'close',
  'area', 'zone', 'plot', 'block', 'unit', 'no', 'nigeria', 'state', 'local', 'government',
  'lga', 'nysc', 'ministry', 'school', 'limited', 'ltd', 'plc', 'office', 'secretariat',
]);

function significantTokens(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length >= 3 && !STOP_WORDS.has(w));
}

function normalizeStateName(state: string): string {
  return state
    .replace(/\s*\(Abuja\)\s*/i, ' Abuja')
    .replace(/\bState\b/i, '')
    .trim();
}

function candidateMatchesState(label: string, camp: NyscCamp): boolean {
  const lower = label.toLowerCase();
  const stateCore = normalizeStateName(camp.state).toLowerCase();
  if (camp.id === 'fct') {
    return lower.includes('abuja') || lower.includes('federal capital') || lower.includes('fct');
  }
  return lower.includes(stateCore);
}

function isSpecificPpaMatch(label: string, input: PpaRouteInput): boolean {
  if (!candidateMatchesState(label, input.camp)) return false;
  const lower = label.toLowerCase();
  const nameTokens = significantTokens(input.ppaName || '');
  const addrTokens = significantTokens(input.ppaAddress || '');
  const lgaCore = significantTokens(input.lga || '');

  // Reject bare state-level or generic Nigeria matches
  const nonStateSpecific = [...nameTokens, ...addrTokens].filter(
    (t) => !lgaCore.includes(t) && t !== normalizeStateName(input.camp.state).toLowerCase()
  );

  if (nonStateSpecific.length === 0) {
    return false;
  }

  let hits = 0;
  for (const tok of nonStateSpecific) {
    if (lower.includes(tok)) hits += 1;
  }

  // Require at least one concrete street/landmark/organization token hit (or 2+ for long inputs)
  const requiredHits = nonStateSpecific.length >= 4 ? 2 : 1;
  return hits >= requiredHits;
}

export async function resolvePpaDestinationAndRoute(
  input: PpaRouteInput,
  deps?: {
    geocode?: (q: string) => Promise<GeocodeResult[]>;
    route?: (
      origin: { lat: number; lng: number },
      destination: Pick<NyscCamp, 'lat' | 'lng' | 'state' | 'shortName'>
    ) => Promise<RouteResponse>;
  }
): Promise<PpaRouteResponse> {
  const geocodeFn = deps?.geocode ?? geocodeNigerianAddress;
  const routeFn = deps?.route ?? calculateDrivingRoute;
  const { camp } = input;
  const stateClean = camp.id === 'fct' ? 'Abuja FCT' : camp.state;
  const ppaName = (input.ppaName || '').trim();
  const ppaAddress = (input.ppaAddress || '').trim();
  const lga = (input.lga || '').trim();
  const lgaHint = (input.lgaSecretariatHint || '').trim();

  let destination: PpaRouteResponse['destination'] | null = null;

  // Step 1: Attempt exact PPA lookup on the map (most specific -> broader)
  const ppaQueries = Array.from(
    new Set(
      [
        ppaName && ppaAddress && lga ? `${ppaName}, ${ppaAddress}, ${lga}, ${stateClean}` : '',
        ppaName && ppaAddress ? `${ppaName}, ${ppaAddress}, ${stateClean}` : '',
        ppaAddress && lga ? `${ppaAddress}, ${lga}, ${stateClean}` : '',
        ppaName && lga ? `${ppaName}, ${lga}, ${stateClean}` : '',
        ppaAddress ? `${ppaAddress}, ${stateClean}` : '',
        ppaName ? `${ppaName}, ${stateClean}` : '',
      ].filter((q) => q.length >= 5)
    )
  );

  for (const q of ppaQueries) {
    const hits = await geocodeFn(q);
    const matched = hits.find((h) => isSpecificPpaMatch(h.label, input));
    if (matched) {
      destination = {
        resolutionType: 'ppa',
        title: ppaName || ppaAddress || 'Posted PPA Location',
        address: matched.label,
        lat: matched.lat,
        lng: matched.lng,
        queryUsed: q,
        fallbackReason: null,
      };
      break;
    }
  }

  // Step 2: If PPA address is unknown on map, route to the Local Government Secretariat!
  if (!destination) {
    const lgaToUse = lga || camp.lga;
    const isFct = camp.id === 'fct';
    const secQueries = Array.from(
      new Set(
        [
          lgaHint ? `${lgaHint}, ${stateClean}` : '',
          lga ? `${lga} Local Government Secretariat, ${stateClean}` : '',
          lga && isFct ? `${lga} Area Council Secretariat, Abuja` : '',
          lga ? `${lga} LGA Secretariat, ${stateClean}` : '',
          lga ? `${lga} Local Government Council, ${stateClean}` : '',
          lga ? `${lga}, ${stateClean}` : '',
          `${lgaToUse} Local Government Secretariat, ${stateClean}`,
        ].filter((q) => q.length >= 5)
      )
    );

    const hasPpaText = Boolean(ppaName || ppaAddress);
    const fallbackReason = hasPpaText
      ? `The exact PPA address (${[ppaName, ppaAddress].filter(Boolean).join(', ')}) was not found on the map. Showing the route to your Local Government Secretariat instead so your Local Government Inspector (LGI) can direct you to the exact PPA.`
      : 'No street address was entered for the PPA. Showing the route to your Local Government Secretariat where you can confirm directions with your Local Government Inspector (LGI).';

    for (const q of secQueries) {
      const hits = await geocodeFn(q);
      const matched = hits.find((h) => candidateMatchesState(h.label, camp)) ?? hits[0];
      if (matched) {
        destination = {
          resolutionType: 'lga_secretariat',
          title: lga ? `${lga} Local Government Secretariat` : `${camp.state} LGA Secretariat`,
          address: matched.label,
          lat: matched.lat,
          lng: matched.lng,
          queryUsed: q,
          fallbackReason,
        };
        break;
      }
    }
  }

  // Step 3: Last-resort fallback to state capital area so the corper still gets guidance
  if (!destination) {
    const stateHits = await geocodeFn(stateClean);
    const matched = stateHits[0];
    if (matched) {
      destination = {
        resolutionType: 'state_fallback',
        title: `${camp.state} Secretariat Area`,
        address: matched.label,
        lat: matched.lat,
        lng: matched.lng,
        queryUsed: stateClean,
        fallbackReason:
          'Neither the exact PPA nor the Local Government Secretariat could be pinpointed on the map. Showing the route to the main state hub. Please confirm directions with your LGI or add your LGA name.',
      };
    } else {
      destination = {
        resolutionType: 'state_fallback',
        title: `${camp.state} Orientation Camp Area`,
        address: camp.address,
        lat: camp.lat,
        lng: camp.lng,
        queryUsed: camp.address,
        fallbackReason:
          'Map lookup is temporarily busy. Please try again in a moment or add your town and Local Government Area.',
      };
    }
  }

  const route = await routeFn(
    { lat: camp.lat, lng: camp.lng },
    { lat: destination.lat, lng: destination.lng, state: camp.state, shortName: destination.title }
  );

  // Rewrite generic "camp gate" arrive wording for PPA / LGA Secretariat journeys
  const rewrittenSteps = route.steps.map((step) =>
    step.replace(/NYSC Orientation Camp area/i, destination.title)
  );

  return {
    camp: {
      id: camp.id,
      state: camp.state,
      shortName: camp.shortName,
      address: camp.address,
      lat: camp.lat,
      lng: camp.lng,
    },
    destination,
    ...route,
    steps: rewrittenSteps,
  };
}
