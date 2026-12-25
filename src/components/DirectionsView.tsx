import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  Bus,
  Car,
  Clock,
  Compass,
  ExternalLink,
  LocateFixed,
  MapPin,
  Navigation,
  Route,
  Search,
  Sparkles,
} from 'lucide-react';
import {
  findCampById,
  GEOPOLITICAL_ZONES,
  type GeopoliticalZone,
  NYSC_CAMPS,
  type NyscCamp,
} from '../data/nyscCamps';
import { api } from '../services/api';

interface DirectionsViewProps {
  initialCampId?: string;
  initialOriginQuery?: string;
}

interface OriginLocation {
  label: string;
  lat: number;
  lng: number;
}

interface FareEstimate {
  id: 'public_bus' | 'private_car' | 'ride_hailing' | 'local_transfer';
  label: string;
  minNgn: number;
  maxNgn: number;
  note: string;
}

interface RouteResult {
  camp: { id: string; state: string; shortName: string; address: string; lat: number; lng: number };
  distanceKm: number;
  durationMinutes: number;
  polyline: Array<[number, number]>;
  steps: string[];
  provider: 'osrm' | 'estimated_fallback';
  fareEstimates: FareEstimate[];
  fareDisclaimer: string;
}

function formatNaira(amount: number): string {
  return `₦${Math.round(amount).toLocaleString('en-NG')}`;
}

function formatDuration(minutes: number): string {
  if (minutes < 60) return `${minutes} min`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hrs} hr ${mins} min` : `${hrs} hr`;
}

function createPinIcon(color: string, size: number, label?: string): L.DivIcon {
  return L.divIcon({
    className: 'naija-corper-map-pin',
    html: `<div style="
      width:${size}px;
      height:${size}px;
      background:${color};
      border:2.5px solid #ffffff;
      border-radius:9999px;
      box-shadow:0 3px 10px rgba(18,59,50,0.32);
      display:flex;
      align-items:center;
      justify-content:center;
      color:#ffffff;
      font-family:'Inter',sans-serif;
      font-size:10px;
      font-weight:700;
    ">${label ?? ''}</div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
    popupAnchor: [0, -size / 2],
  });
}

export function DirectionsView({ initialCampId, initialOriginQuery }: DirectionsViewProps) {
  const [selectedCampId, setSelectedCampId] = useState<string>(() => {
    return findCampById(initialCampId)?.id ?? 'lagos';
  });
  const [originInput, setOriginInput] = useState<string>(initialOriginQuery ?? '');
  const [origin, setOrigin] = useState<OriginLocation | null>(null);
  const [suggestions, setSuggestions] = useState<OriginLocation[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [locating, setLocating] = useState(false);
  const [searching, setSearching] = useState(false);
  const [routing, setRouting] = useState(false);
  const [routeData, setRouteData] = useState<RouteResult | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [showSteps, setShowSteps] = useState(true);

  // Camp directory filters
  const [zoneFilter, setZoneFilter] = useState<'All' | GeopoliticalZone>('All');
  const [campSearch, setCampSearch] = useState('');

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const allCampsLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const skipNextAutocompleteRef = useRef(false);
  const mapSectionRef = useRef<HTMLDivElement | null>(null);

  const selectedCamp: NyscCamp = useMemo(
    () => findCampById(selectedCampId) ?? NYSC_CAMPS[0],
    [selectedCampId]
  );

  // Sync when redirected from Chat / Live Voice with a specific camp or origin
  useEffect(() => {
    if (initialCampId && findCampById(initialCampId)) {
      setSelectedCampId(initialCampId);
    }
  }, [initialCampId]);

  useEffect(() => {
    if (initialOriginQuery && initialOriginQuery.trim().length >= 2) {
      setOriginInput(initialOriginQuery.trim());
      api
        .geocodeAddress(initialOriginQuery.trim())
        .then((res) => {
          if (res.results[0]) {
            skipNextAutocompleteRef.current = true;
            const first = res.results[0];
            setOrigin({ label: first.label, lat: first.lat, lng: first.lng });
            setOriginInput(first.label);
          }
        })
        .catch(() => {});
    }
  }, [initialOriginQuery]);

  // Debounced free Nominatim/Photon address autocomplete
  useEffect(() => {
    if (skipNextAutocompleteRef.current) {
      skipNextAutocompleteRef.current = false;
      return;
    }
    const q = originInput.trim();
    if (q.length < 3) {
      setSuggestions([]);
      return;
    }
    const timer = window.setTimeout(async () => {
      setSearching(true);
      try {
        const res = await api.geocodeAddress(q);
        setSuggestions(res.results.map((r) => ({ label: r.label, lat: r.lat, lng: r.lng })));
        setShowSuggestions(true);
      } catch {
        setSuggestions([]);
      } finally {
        setSearching(false);
      }
    }, 400);
    return () => window.clearTimeout(timer);
  }, [originInput]);

  // Initialize free OpenStreetMap Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [9.082, 8.6753], // Geographic center of Nigeria
      zoom: 6,
      zoomControl: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 18,
      attribution: '&copy; OpenStreetMap contributors',
    }).addTo(map);

    allCampsLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    return () => {
      map.remove();
      mapRef.current = null;
      allCampsLayerRef.current = null;
      routeLayerRef.current = null;
    };
  }, []);

  // Plot all 37 verified camp pins cleanly on the map
  useEffect(() => {
    const layer = allCampsLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;

    layer.clearLayers();
    for (const camp of NYSC_CAMPS) {
      const isSelected = camp.id === selectedCampId;
      const marker = L.marker([camp.lat, camp.lng], {
        icon: isSelected
          ? createPinIcon('#123B32', 26, '★')
          : createPinIcon('#16845B', 11),
        zIndexOffset: isSelected ? 600 : 100,
      });
      marker.bindPopup(
        `<div style="font-family:Inter,sans-serif;max-width:230px;">
          <div style="font-weight:700;color:#123B32;font-size:13px;">${camp.state}</div>
          <div style="color:#16845B;font-size:11.5px;margin-top:2px;">${camp.shortName} · ${camp.campType}</div>
          <div style="color:#202B28;font-size:12px;margin-top:5px;line-height:1.4;">${camp.address}</div>
        </div>`
      );
      marker.on('click', () => {
        setSelectedCampId(camp.id);
      });
      marker.addTo(layer);
    }

    // If no active route yet, gently focus the selected camp
    if (!routeData && !origin) {
      map.setView([selectedCamp.lat, selectedCamp.lng], 10, { animate: true });
    }
  }, [selectedCampId, selectedCamp.lat, selectedCamp.lng, routeData, origin]);

  // Draw route line and origin/destination pins whenever routeData or origin updates
  useEffect(() => {
    const layer = routeLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;

    layer.clearLayers();

    if (origin) {
      L.marker([origin.lat, origin.lng], {
        icon: createPinIcon('#E6B84A', 22, 'A'),
        zIndexOffset: 700,
      })
        .bindPopup(
          `<div style="font-family:Inter,sans-serif;max-width:220px;">
            <div style="font-weight:700;color:#123B32;font-size:12.5px;">Your Starting Location</div>
            <div style="color:#202B28;font-size:11.5px;margin-top:3px;">${origin.label}</div>
          </div>`
        )
        .addTo(layer);
    }

    if (routeData && routeData.polyline.length >= 2) {
      // Dark forest outer casing + crisp emerald inner route line
      L.polyline(routeData.polyline, {
        color: '#123B32',
        weight: 7,
        opacity: 0.32,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(layer);

      const line = L.polyline(routeData.polyline, {
        color: '#16845B',
        weight: 4.5,
        opacity: 0.96,
        lineCap: 'round',
        lineJoin: 'round',
        dashArray: routeData.provider === 'estimated_fallback' ? '10 8' : undefined,
      }).addTo(layer);

      map.fitBounds(line.getBounds(), { padding: [46, 46] });
    } else if (origin) {
      const bounds = L.latLngBounds([
        [origin.lat, origin.lng],
        [selectedCamp.lat, selectedCamp.lng],
      ]);
      map.fitBounds(bounds, { padding: [60, 60] });
    }
  }, [origin, routeData, selectedCamp]);

  const computeRoute = useCallback(
    async (originLoc: OriginLocation, campId: string) => {
      setErrorMsg(null);
      setRouting(true);
      try {
        const res = await api.calculateCampRoute({
          originLat: originLoc.lat,
          originLng: originLoc.lng,
          campId,
        });
        setRouteData(res);
      } catch (err) {
        setErrorMsg(err instanceof Error ? err.message : 'Unable to compute driving route right now.');
      } finally {
        setRouting(false);
      }
    },
    []
  );

  // Automatically calculate route whenever both origin and camp are ready
  useEffect(() => {
    if (origin && selectedCampId) {
      void computeRoute(origin, selectedCampId);
    }
  }, [origin, selectedCampId, computeRoute]);

  const handleUseMyLocation = () => {
    setErrorMsg(null);
    if (!navigator.geolocation) {
      setErrorMsg('Browser location is not supported on this device. Please type your address above.');
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = pos.coords.latitude;
        const lng = pos.coords.longitude;
        let label = `${lat.toFixed(4)}, ${lng.toFixed(4)}`;
        try {
          const rev = await api.reverseGeocode(lat, lng);
          if (rev.label) label = rev.label;
        } catch {
          // Keep coordinate label
        }
        skipNextAutocompleteRef.current = true;
        setOrigin({ label, lat, lng });
        setOriginInput(label);
        setShowSuggestions(false);
        setLocating(false);
      },
      () => {
        setLocating(false);
        setErrorMsg('Location access was denied. Type your city or street address in Nigeria instead.');
      },
      { enableHighAccuracy: true, timeout: 10000 }
    );
  };

  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const q = originInput.trim();
    if (origin && origin.label === q) {
      await computeRoute(origin, selectedCampId);
      return;
    }
    if (q.length < 2) {
      setErrorMsg('Enter your starting address or city in Nigeria, or tap Use My Location.');
      return;
    }
    setSearching(true);
    try {
      const res = await api.geocodeAddress(q);
      if (res.results.length === 0) {
        setErrorMsg('Address not found in Nigeria. Try adding your city or state (for example: Ikeja, Lagos).');
        return;
      }
      const best = res.results[0];
      skipNextAutocompleteRef.current = true;
      const loc = { label: best.label, lat: best.lat, lng: best.lng };
      setOrigin(loc);
      setOriginInput(best.label);
      setShowSuggestions(false);
    } catch {
      setErrorMsg('Geocoding service is temporarily busy. Please try again in a moment.');
    } finally {
      setSearching(false);
    }
  };

  const filteredCamps = useMemo(() => {
    const q = campSearch.trim().toLowerCase();
    return NYSC_CAMPS.filter((camp) => {
      if (zoneFilter !== 'All' && camp.zone !== zoneFilter) return false;
      if (!q) return true;
      return (
        camp.state.toLowerCase().includes(q) ||
        camp.shortName.toLowerCase().includes(q) ||
        camp.address.toLowerCase().includes(q) ||
        camp.lga.toLowerCase().includes(q)
      );
    });
  }, [zoneFilter, campSearch]);

  const handlePickCampFromDirectory = (campId: string) => {
    setSelectedCampId(campId);
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const osmDirectionsUrl = origin
    ? `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${origin.lat}%2C${origin.lng}%3B${selectedCamp.lat}%2C${selectedCamp.lng}`
    : `https://www.openstreetmap.org/?mlat=${selectedCamp.lat}&mlon=${selectedCamp.lng}#map=14/${selectedCamp.lat}/${selectedCamp.lng}`;

  return (
    <div className="mx-auto max-w-[1320px] px-5 py-8 md:px-10">
      {/* Page Header */}
      <div ref={mapSectionRef} className="border-b border-[#E2E8E3] pb-6">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <p className="text-[12.5px] font-medium uppercase tracking-[0.06em] text-[#16845B]">
              Free OpenStreetMap &amp; OSRM Routing
            </p>
            <h1 className="mt-1 font-display text-[32px] font-semibold tracking-[-0.02em] text-[#123B32]">
              NYSC Camp Directions &amp; Fare Guide
            </h1>
            <p className="mt-1.5 max-w-2xl text-[14.5px] leading-relaxed text-[#718078]">
              Verified addresses for all 37 NYSC orientation camps across Nigeria. Enter your starting
              location to draw the live route line on the map and view indicative transport costs in Naira.
            </p>
          </div>
          <div className="text-left md:text-right">
            <p className="font-mono text-[22px] font-semibold tabular-nums text-[#123B32]">37</p>
            <p className="text-[12px] text-[#718078]">States &amp; FCT camps</p>
          </div>
        </div>
      </div>

      {/* Main Two-Column Map Workspace */}
      <div className="mt-7 grid grid-cols-1 gap-7 lg:grid-cols-12">
        {/* Left Route Controls */}
        <section className="flex flex-col gap-5 lg:col-span-4">
          <form
            onSubmit={handleSubmitForm}
            className="rounded-xl border border-[#E2E8E3] bg-white p-5 space-y-5"
          >
            {/* Origin Input */}
            <div className="relative">
              <div className="mb-1.5 flex items-center justify-between gap-2">
                <label htmlFor="origin-input" className="text-[13px] font-semibold text-[#123B32]">
                  From (Your Current Address)
                </label>
                <button
                  type="button"
                  onClick={handleUseMyLocation}
                  disabled={locating}
                  className="inline-flex items-center gap-1 text-[12px] font-medium text-[#16845B] hover:text-[#123B32] cursor-pointer disabled:opacity-50"
                >
                  <LocateFixed className="h-3.5 w-3.5" />
                  {locating ? 'Locating…' : 'Use My Location'}
                </button>
              </div>
              <div className="relative">
                <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#718078]" />
                <input
                  id="origin-input"
                  type="text"
                  value={originInput}
                  onFocus={() => suggestions.length > 0 && setShowSuggestions(true)}
                  onChange={(e) => {
                    setOriginInput(e.target.value);
                    if (origin && e.target.value !== origin.label) {
                      setOrigin(null);
                    }
                  }}
                  placeholder="e.g. Ikeja, Lagos or Wuse II, Abuja"
                  className="w-full rounded-lg border border-[#E2E8E3] bg-[#F7F8F5] py-2.5 pl-9 pr-3 text-[14px] text-[#202B28] placeholder:text-[#718078] focus:border-[#16845B] focus:bg-white focus:outline-none"
                />
              </div>

              {showSuggestions && suggestions.length > 0 && (
                <ul className="absolute z-[900] mt-1 max-h-56 w-full overflow-y-auto rounded-lg border border-[#E2E8E3] bg-white shadow-lg">
                  {suggestions.map((s, idx) => (
                    <li key={`${s.lat}-${s.lng}-${idx}`}>
                      <button
                        type="button"
                        onClick={() => {
                          skipNextAutocompleteRef.current = true;
                          setOrigin(s);
                          setOriginInput(s.label);
                          setShowSuggestions(false);
                        }}
                        className="flex w-full items-start gap-2 px-3 py-2.5 text-left text-[12.5px] leading-snug text-[#202B28] hover:bg-[#EAF3EE] cursor-pointer"
                      >
                        <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16845B]" />
                        <span>{s.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              )}
              {searching && (
                <p className="mt-1 text-[11.5px] text-[#718078]">Searching Nigerian addresses…</p>
              )}
            </div>

            {/* Destination Camp Select */}
            <div>
              <label htmlFor="camp-select" className="mb-1.5 block text-[13px] font-semibold text-[#123B32]">
                To (Posted NYSC Camp)
              </label>
              <select
                id="camp-select"
                value={selectedCampId}
                onChange={(e) => setSelectedCampId(e.target.value)}
                className="w-full rounded-lg border border-[#E2E8E3] bg-[#F7F8F5] px-3 py-2.5 text-[14px] text-[#202B28] focus:border-[#16845B] focus:bg-white focus:outline-none cursor-pointer"
              >
                {GEOPOLITICAL_ZONES.map((zone) => (
                  <optgroup key={zone} label={zone}>
                    {NYSC_CAMPS.filter((c) => c.zone === zone).map((camp) => (
                      <option key={camp.id} value={camp.id}>
                        {camp.state} — {camp.shortName}
                      </option>
                    ))}
                  </optgroup>
                ))}
              </select>
            </div>

            <button
              type="submit"
              disabled={routing || searching}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#16845B] px-4 py-3 text-[14px] font-medium text-white transition-colors hover:bg-[#123B32] disabled:opacity-50 cursor-pointer"
            >
              <Navigation className="h-4 w-4" />
              {routing ? 'Drawing Route…' : 'Show Route & Fare Estimate'}
            </button>

            {errorMsg && (
              <div className="rounded-lg border border-[#E4BEBE] bg-[#FDF3F3] px-3.5 py-2.5 text-[12.5px] text-[#B93838]">
                {errorMsg}
              </div>
            )}
          </form>

          {/* Selected Camp Official Address Card */}
          <div className="rounded-xl border border-[#E2E8E3] bg-white p-5">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-[12px] font-medium text-[#16845B]">
                  {selectedCamp.zone} · {selectedCamp.campType} Camp
                </p>
                <h2 className="mt-0.5 font-display text-[19px] font-semibold text-[#123B32]">
                  {selectedCamp.state}
                </h2>
              </div>
              <Compass className="h-5 w-5 shrink-0 text-[#E6B84A]" />
            </div>
            <p className="mt-3 text-[13.5px] leading-relaxed text-[#202B28]">
              {selectedCamp.address}
            </p>
            <p className="mt-2 text-[12px] text-[#718078]">
              LGA: {selectedCamp.lga}
            </p>
            {selectedCamp.note && (
              <div className="mt-3 rounded-lg border border-[#E8D09A] bg-[#FCF7EC] px-3 py-2 text-[12px] leading-relaxed text-[#946200]">
                {selectedCamp.note}
              </div>
            )}
            <a
              href={osmDirectionsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-medium text-[#16845B] hover:underline"
            >
              Open full map in OpenStreetMap
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </section>

        {/* Right Live Map + Naira Fare Estimates */}
        <section className="flex flex-col gap-5 lg:col-span-8">
          <div className="overflow-hidden rounded-xl border border-[#E2E8E3] bg-white">
            <div
              ref={mapContainerRef}
              className="h-[400px] w-full md:h-[440px] z-0"
              aria-label="Interactive OpenStreetMap showing NYSC camps and driving route"
            />
            <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E2E8E3] bg-[#F7F8F5] px-4 py-2.5 text-[12px] text-[#718078]">
              <div className="flex flex-wrap items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#E6B84A]" />
                  Start location (A)
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#123B32]" />
                  Selected camp
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#16845B]" />
                  All 37 NYSC camps
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="inline-block h-0.5 w-4 rounded-full bg-[#16845B]" />
                  Driving route line
                </span>
              </div>
              <span>Click any green pin to switch camp</span>
            </div>
          </div>

          {/* Route Summary & Indicative Naira Fares */}
          {routeData ? (
            <div className="space-y-5">
              {/* Distance / Duration Strip */}
              <div className="grid grid-cols-1 gap-4 rounded-xl border border-[#E2E8E3] bg-white p-5 sm:grid-cols-3">
                <div className="flex items-start gap-3">
                  <Route className="mt-0.5 h-5 w-5 text-[#16845B]" />
                  <div>
                    <p className="text-[12px] text-[#718078]">Road Distance</p>
                    <p className="font-mono text-[22px] font-semibold tabular-nums text-[#123B32]">
                      {routeData.distanceKm.toLocaleString('en-NG')} km
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Clock className="mt-0.5 h-5 w-5 text-[#16845B]" />
                  <div>
                    <p className="text-[12px] text-[#718078]">Estimated Drive Time</p>
                    <p className="font-mono text-[22px] font-semibold tabular-nums text-[#123B32]">
                      {formatDuration(routeData.durationMinutes)}
                    </p>
                  </div>
                </div>
                <div className="flex items-start gap-3">
                  <Sparkles className="mt-0.5 h-5 w-5 text-[#E6B84A]" />
                  <div>
                    <p className="text-[12px] text-[#718078]">Route Source</p>
                    <p className="text-[14px] font-semibold text-[#123B32]">
                      {routeData.provider === 'osrm' ? 'Live OSRM Driving Route' : 'Estimated Road Fallback'}
                    </p>
                    <p className="text-[11.5px] text-[#718078]">Free OpenStreetMap data</p>
                  </div>
                </div>
              </div>

              {/* Indicative Naira Transport Estimates */}
              <div className="rounded-xl border border-[#E2E8E3] bg-white p-5">
                <h3 className="font-display text-[19px] font-semibold text-[#123B32]">
                  Estimated Transport Cost (Nigerian Naira)
                </h3>
                <p className="mt-1 text-[13px] text-[#718078]">
                  {routeData.fareDisclaimer}
                </p>
                <div className="mt-4 grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                  {routeData.fareEstimates.map((opt) => (
                    <div
                      key={opt.id}
                      className="rounded-lg border border-[#E2E8E3] bg-[#F7F8F5] p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#123B32]">
                          {opt.id === 'public_bus' ? (
                            <Bus className="h-4 w-4 text-[#16845B]" />
                          ) : (
                            <Car className="h-4 w-4 text-[#16845B]" />
                          )}
                          {opt.label}
                        </span>
                      </div>
                      <p className="mt-2 font-mono text-[20px] font-semibold tabular-nums text-[#16845B]">
                        {formatNaira(opt.minNgn)} – {formatNaira(opt.maxNgn)}
                      </p>
                      <p className="mt-1.5 text-[12px] leading-relaxed text-[#718078]">{opt.note}</p>
                    </div>
                  ))}
                </div>
              </div>

              {/* Turn-by-Turn Steps */}
              {routeData.steps.length > 0 && (
                <div className="rounded-xl border border-[#E2E8E3] bg-white p-5">
                  <div className="flex items-center justify-between gap-3">
                    <h3 className="font-display text-[17px] font-semibold text-[#123B32]">
                      Step-by-Step Driving Directions
                    </h3>
                    <button
                      type="button"
                      onClick={() => setShowSteps((s) => !s)}
                      className="text-[12.5px] font-medium text-[#16845B] hover:underline cursor-pointer"
                    >
                      {showSteps ? 'Hide steps' : 'Show steps'}
                    </button>
                  </div>
                  {showSteps && (
                    <ol className="mt-4 space-y-2.5">
                      {routeData.steps.map((step, i) => (
                        <li key={i} className="flex items-start gap-3 text-[13.5px] text-[#202B28]">
                          <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-[#EAF3EE] font-mono text-[11px] font-semibold text-[#123B32] tabular-nums">
                            {i + 1}
                          </span>
                          <span>{step}</span>
                        </li>
                      ))}
                    </ol>
                  )}
                </div>
              )}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-[#C7D4CC] bg-[#EAF3EE]/45 px-6 py-8 text-center">
              <Navigation className="mx-auto h-6 w-6 text-[#16845B]" />
              <p className="mt-2.5 font-display text-[17px] font-semibold text-[#123B32]">
                Enter your starting address to draw your route
              </p>
              <p className="mx-auto mt-1 max-w-md text-[13.5px] text-[#718078]">
                Type any city or street address in Nigeria (or click <strong>Use My Location</strong>) to see
                the driving route line on the map, total distance, drive time, and estimated transport fares in Naira.
              </p>
            </div>
          )}
        </section>
      </div>

      {/* Complete Verified 37-Camp Directory */}
      <section className="mt-12 border-t border-[#E2E8E3] pt-9">
        <div className="flex flex-col justify-between gap-4 md:flex-row md:items-end">
          <div>
            <h2 className="font-display text-[24px] font-semibold tracking-[-0.015em] text-[#123B32]">
              All 37 NYSC Orientation Camp Addresses in Nigeria
            </h2>
            <p className="mt-1 text-[13.5px] text-[#718078]">
              Filter by geopolitical zone or search by state, town, or LGA. Always cross-check your Call-Up Letter before travelling.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2.5">
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#718078]" />
              <input
                type="text"
                value={campSearch}
                onChange={(e) => setCampSearch(e.target.value)}
                placeholder="Search state or camp…"
                className="rounded-lg border border-[#E2E8E3] bg-white py-2 pl-8 pr-3 text-[13px] text-[#202B28] placeholder:text-[#718078] focus:border-[#16845B] focus:outline-none"
              />
            </div>
            <select
              aria-label="Filter by geopolitical zone"
              value={zoneFilter}
              onChange={(e) => setZoneFilter(e.target.value as 'All' | GeopoliticalZone)}
              className="rounded-lg border border-[#E2E8E3] bg-white px-3 py-2 text-[13px] text-[#202B28] focus:border-[#16845B] focus:outline-none cursor-pointer"
            >
              <option value="All">All Zones (37)</option>
              {GEOPOLITICAL_ZONES.map((z) => (
                <option key={z} value={z}>
                  {z}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {filteredCamps.map((camp) => {
            const isSelected = camp.id === selectedCampId;
            return (
              <div
                key={camp.id}
                className={`flex flex-col justify-between rounded-xl border bg-white p-4.5 transition-colors ${
                  isSelected ? 'border-[#16845B] ring-1 ring-[#16845B]/20' : 'border-[#E2E8E3]'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-display text-[16px] font-semibold text-[#123B32]">
                      {camp.state}
                    </h3>
                    <span
                      className={`shrink-0 rounded-md px-2 py-0.5 text-[11px] font-medium ${
                        camp.campType === 'Permanent'
                          ? 'bg-[#EAF3EE] text-[#123B32]'
                          : 'bg-[#FCF7EC] text-[#946200]'
                      }`}
                    >
                      {camp.campType}
                    </span>
                  </div>
                  <p className="mt-0.5 text-[12px] font-medium text-[#16845B]">
                    {camp.zone} · {camp.lga} LGA
                  </p>
                  <p className="mt-2.5 text-[13px] leading-relaxed text-[#202B28]">{camp.address}</p>
                </div>

                <button
                  type="button"
                  onClick={() => handlePickCampFromDirectory(camp.id)}
                  className="mt-4 inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#E2E8E3] bg-[#F7F8F5] px-3 py-2 text-[12.5px] font-medium text-[#123B32] transition-colors hover:border-[#16845B] hover:bg-[#EAF3EE] cursor-pointer"
                >
                  <Navigation className="h-3.5 w-3.5 text-[#16845B]" />
                  {isSelected ? 'Selected on Map' : 'Get Directions'}
                </button>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
