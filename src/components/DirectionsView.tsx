import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import {
  AlertTriangle,
  Building2,
  Bus,
  Camera,
  Car,
  CheckCircle2,
  Clock,
  Compass,
  ExternalLink,
  FileText,
  LocateFixed,
  MapPin,
  Navigation,
  RefreshCw,
  Route,
  Search,
  Sparkles,
  Type,
  Upload,
  X,
} from 'lucide-react';
import {
  findCampById,
  GEOPOLITICAL_ZONES,
  type GeopoliticalZone,
  NYSC_CAMPS,
  type NyscCamp,
} from '../data/nyscCamps';
import { api } from '../services/api';
import { ParticleCanvas } from './ParticleCanvas';

type PlannerMode = 'camp' | 'ppa';
type PpaInputMethod = 'type' | 'upload' | 'snap';
type LetterMimeType = 'image/jpeg' | 'image/png' | 'image/webp' | 'application/pdf';
type MapBaseStyle = 'streets' | 'satellite' | 'terrain';

const BASE_MAP_OPTIONS: Array<{ id: MapBaseStyle; label: string }> = [
  { id: 'streets', label: 'Streets' },
  { id: 'satellite', label: 'Satellite' },
  { id: 'terrain', label: 'Terrain' },
];

function createBaseTileLayerGroup(style: MapBaseStyle, useFallback = false): L.LayerGroup {
  if (useFallback) {
    return L.layerGroup([
      L.tileLayer('https://{s}.tile.opentopomap.org/{z}/{x}/{y}.png', {
        maxZoom: 17,
        attribution: 'Map data: &copy; OpenStreetMap contributors, SRTM | Style: OpenTopoMap',
      }),
    ]);
  }

  if (style === 'satellite') {
    return L.layerGroup([
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 18,
          attribution: 'Tiles &copy; Esri, Earthstar Geographics, USDA, USGS',
        }
      ),
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 18,
        }
      ),
    ]);
  }

  if (style === 'terrain') {
    return L.layerGroup([
      L.tileLayer(
        'https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}',
        {
          maxZoom: 18,
          attribution: 'Tiles &copy; Esri, DeLorme, NAVTEQ, USGS, OpenStreetMap contributors',
        }
      ),
    ]);
  }

  return L.layerGroup([
    L.tileLayer(
      'https://server.arcgisonline.com/ArcGIS/rest/services/World_Street_Map/MapServer/tile/{z}/{y}/{x}',
      {
        maxZoom: 18,
        attribution: 'Tiles &copy; Esri, TomTom, Garmin, OpenStreetMap contributors',
      }
    ),
  ]);
}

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

interface PpaRouteResult {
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
  distanceKm: number;
  durationMinutes: number;
  polyline: Array<[number, number]>;
  steps: string[];
  provider: 'osrm' | 'estimated_fallback';
  fareEstimates: FareEstimate[];
  fareDisclaimer: string;
}

interface ExtractedLetterSummary {
  confidence: 'high' | 'medium' | 'low';
  notes: string;
  fileLabel: string;
  matchedCampName: string | null;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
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

const MAX_UPLOAD_BYTES = 6 * 1024 * 1024; // 6 MB guard for PDFs & raw photos

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read the selected file.'));
    reader.readAsDataURL(file);
  });
}

async function prepareLetterPayload(
  file: File
): Promise<{ dataBase64: string; mimeType: LetterMimeType; previewUrl: string | null }> {
  const type = (file.type || '').toLowerCase();

  if (type === 'application/pdf') {
    if (file.size > MAX_UPLOAD_BYTES) {
      throw new Error('PDF is too large. Please upload a PDF under 6 MB.');
    }
    const dataUrl = await readFileAsDataUrl(file);
    const commaIdx = dataUrl.indexOf(',');
    if (commaIdx === -1) throw new Error('Could not process the PDF file.');
    return {
      dataBase64: dataUrl.slice(commaIdx + 1),
      mimeType: 'application/pdf',
      previewUrl: null,
    };
  }

  const isSupportedImage =
    type === 'image/jpeg' || type === 'image/jpg' || type === 'image/png' || type === 'image/webp';
  if (!isSupportedImage) {
    throw new Error('Please choose a JPG, PNG, WEBP photo, or a PDF posting letter.');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Image is too large. Please choose a photo under 15 MB.');
  }

  // Compress/resize on an offscreen canvas so mobile photos upload quickly and reliably
  const dataUrl = await readFileAsDataUrl(file);
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => {
      const maxDim = 1600;
      let width = img.naturalWidth || img.width;
      let height = img.naturalHeight || img.height;
      if (width > maxDim || height > maxDim) {
        const scale = maxDim / Math.max(width, height);
        width = Math.max(1, Math.round(width * scale));
        height = Math.max(1, Math.round(height * scale));
      }
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) {
        reject(new Error('Could not prepare the image for reading.'));
        return;
      }
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);
      const jpegUrl = canvas.toDataURL('image/jpeg', 0.84);
      const commaIdx = jpegUrl.indexOf(',');
      resolve({
        dataBase64: jpegUrl.slice(commaIdx + 1),
        mimeType: 'image/jpeg',
        previewUrl: jpegUrl,
      });
    };
    img.onerror = () => reject(new Error('Could not open that image file. Try another photo.'));
    img.src = dataUrl;
  });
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
  const [mode, setMode] = useState<PlannerMode>('camp');

  // Shared camp selection (destination in 'camp' mode, starting camp in 'ppa' mode)
  const [selectedCampId, setSelectedCampId] = useState<string>(() => {
    return findCampById(initialCampId)?.id ?? 'lagos';
  });

  // Camp-finder mode state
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

  // Camp-to-PPA mode state
  const [ppaInputMethod, setPpaInputMethod] = useState<PpaInputMethod>('type');
  const [ppaName, setPpaName] = useState('');
  const [ppaAddress, setPpaAddress] = useState('');
  const [ppaLga, setPpaLga] = useState('');
  const [lgaSecretariatHint, setLgaSecretariatHint] = useState('');
  const [parsingLetter, setParsingLetter] = useState(false);
  const [letterPreviewUrl, setLetterPreviewUrl] = useState<string | null>(null);
  const [extractedSummary, setExtractedSummary] = useState<ExtractedLetterSummary | null>(null);
  const [ppaRouting, setPpaRouting] = useState(false);
  const [ppaRouteData, setPpaRouteData] = useState<PpaRouteResult | null>(null);
  const [ppaErrorMsg, setPpaErrorMsg] = useState<string | null>(null);
  const [showPpaSteps, setShowPpaSteps] = useState(true);

  // Live camera state for 'Snap' tab
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraFacing, setCameraFacing] = useState<'environment' | 'user'>('environment');
  const [cameraError, setCameraError] = useState<string | null>(null);

  // Camp directory filters
  const [zoneFilter, setZoneFilter] = useState<'All' | GeopoliticalZone>('All');
  const [campSearch, setCampSearch] = useState('');
  const [mapStyle, setMapStyle] = useState<MapBaseStyle>('streets');
  const [tileFallbackActive, setTileFallbackActive] = useState(false);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const baseLayerRef = useRef<L.LayerGroup | null>(null);
  const allCampsLayerRef = useRef<L.LayerGroup | null>(null);
  const routeLayerRef = useRef<L.LayerGroup | null>(null);
  const skipNextAutocompleteRef = useRef(false);
  const mapSectionRef = useRef<HTMLDivElement | null>(null);
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const cameraFallbackInputRef = useRef<HTMLInputElement | null>(null);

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

  // Initialize Leaflet map once with reliable street map tiles and ResizeObserver sizing
  useEffect(() => {
    const container = mapContainerRef.current;
    if (!container || mapRef.current) return;

    const map = L.map(container, {
      center: [9.082, 8.6753], // Geographic center of Nigeria
      zoom: 6,
      zoomControl: true,
    });

    baseLayerRef.current = L.layerGroup().addTo(map);
    allCampsLayerRef.current = L.layerGroup().addTo(map);
    routeLayerRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    const refreshSize = () => {
      map.invalidateSize({ animate: false });
    };
    const resizeTimer = window.setTimeout(refreshSize, 250);
    const settleTimer = window.setTimeout(refreshSize, 750);
    const observer =
      typeof ResizeObserver !== 'undefined' ? new ResizeObserver(refreshSize) : null;
    observer?.observe(container);

    return () => {
      window.clearTimeout(resizeTimer);
      window.clearTimeout(settleTimer);
      observer?.disconnect();
      map.remove();
      mapRef.current = null;
      baseLayerRef.current = null;
      allCampsLayerRef.current = null;
      routeLayerRef.current = null;
    };
  }, []);

  // Swap base map style cleanly and auto-fallback if a tile server ever fails
  useEffect(() => {
    const map = mapRef.current;
    const baseGroup = baseLayerRef.current;
    if (!map || !baseGroup) return;

    baseGroup.clearLayers();
    const nextGroup = createBaseTileLayerGroup(mapStyle, tileFallbackActive);
    let errorCount = 0;

    nextGroup.eachLayer((layer) => {
      if (layer instanceof L.TileLayer) {
        layer.on('tileerror', () => {
          errorCount += 1;
          if (!tileFallbackActive && errorCount >= 4) {
            setTileFallbackActive(true);
          }
        });
      }
      layer.addTo(baseGroup);
    });
  }, [mapStyle, tileFallbackActive]);

  // Stop live camera tracks cleanly
  const stopCamera = useCallback(() => {
    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
  }, []);

  const startCamera = useCallback(
    async (facing: 'environment' | 'user' = 'environment') => {
      stopCamera();
      setCameraError(null);
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        setCameraError(
          'Live camera preview is not available in this browser. Use the button below to snap or pick a photo.'
        );
        return;
      }
      try {
        const stream = await navigator.mediaDevices.getUserMedia({
          video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 960 } },
          audio: false,
        });
        mediaStreamRef.current = stream;
        setCameraFacing(facing);
        setCameraActive(true);
      } catch {
        setCameraError(
          'Camera access was blocked or unavailable. Allow camera permission or use the button below to take/choose a photo.'
        );
      }
    },
    [stopCamera]
  );

  // Attach active MediaStream once the <video> element renders
  useEffect(() => {
    if (cameraActive && videoRef.current && mediaStreamRef.current) {
      videoRef.current.srcObject = mediaStreamRef.current;
      void videoRef.current.play().catch(() => {});
    }
  }, [cameraActive]);

  // Always stop camera when leaving Snap tab, leaving PPA mode, or unmounting
  useEffect(() => {
    if (mode !== 'ppa' || ppaInputMethod !== 'snap') {
      stopCamera();
    }
  }, [mode, ppaInputMethod, stopCamera]);

  useEffect(() => {
    return () => stopCamera();
  }, [stopCamera]);

  // Plot all 37 verified camp pins cleanly in 'camp' mode
  useEffect(() => {
    const layer = allCampsLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;

    layer.clearLayers();
    if (mode === 'ppa') {
      // In PPA mode keep the map clean so the camp-to-PPA/LGA route stands out
      if (!ppaRouteData) {
        const campPin = L.marker([selectedCamp.lat, selectedCamp.lng], {
          icon: createPinIcon('#E6B84A', 26, 'A'),
          zIndexOffset: 600,
        });
        campPin.bindPopup(
          `<div style="font-family:Inter,sans-serif;max-width:230px;">
            <div style="font-weight:700;color:#123B32;font-size:13px;">Starting Camp: ${escapeHtml(selectedCamp.state)}</div>
            <div style="color:#16845B;font-size:11.5px;margin-top:2px;">${escapeHtml(selectedCamp.shortName)}</div>
            <div style="color:#202B28;font-size:12px;margin-top:5px;line-height:1.4;">${escapeHtml(selectedCamp.address)}</div>
          </div>`
        );
        campPin.addTo(layer);
        map.setView([selectedCamp.lat, selectedCamp.lng], 11, { animate: true });
      }
      return;
    }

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
          <div style="font-weight:700;color:#123B32;font-size:13px;">${escapeHtml(camp.state)}</div>
          <div style="color:#16845B;font-size:11.5px;margin-top:2px;">${escapeHtml(camp.shortName)} · ${escapeHtml(camp.campType)}</div>
          <div style="color:#202B28;font-size:12px;margin-top:5px;line-height:1.4;">${escapeHtml(camp.address)}</div>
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
  }, [mode, selectedCampId, selectedCamp, routeData, origin, ppaRouteData]);

  // Draw route line and origin/destination pins whenever active route data updates
  useEffect(() => {
    const layer = routeLayerRef.current;
    const map = mapRef.current;
    if (!layer || !map) return;

    layer.clearLayers();

    if (mode === 'ppa') {
      if (!ppaRouteData) return;

      // Pin A: Posted NYSC Camp
      L.marker([ppaRouteData.camp.lat, ppaRouteData.camp.lng], {
        icon: createPinIcon('#E6B84A', 24, 'A'),
        zIndexOffset: 700,
      })
        .bindPopup(
          `<div style="font-family:Inter,sans-serif;max-width:230px;">
            <div style="font-weight:700;color:#123B32;font-size:12.5px;">Start: ${escapeHtml(ppaRouteData.camp.state)} Camp</div>
            <div style="color:#202B28;font-size:11.5px;margin-top:3px;">${escapeHtml(ppaRouteData.camp.address)}</div>
          </div>`
        )
        .addTo(layer);

      // Pin B: Exact PPA (emerald) or LGA Secretariat fallback (amber)
      const isExactPpa = ppaRouteData.destination.resolutionType === 'ppa';
      const destColor = isExactPpa ? '#16845B' : '#946200';
      const destHeading = isExactPpa
        ? 'Destination: Posted PPA'
        : ppaRouteData.destination.resolutionType === 'lga_secretariat'
          ? 'Fallback: Local Government Secretariat'
          : 'Approximate Area';

      L.marker([ppaRouteData.destination.lat, ppaRouteData.destination.lng], {
        icon: createPinIcon(destColor, 26, 'B'),
        zIndexOffset: 720,
      })
        .bindPopup(
          `<div style="font-family:Inter,sans-serif;max-width:240px;">
            <div style="font-weight:700;color:${destColor};font-size:12px;">${escapeHtml(destHeading)}</div>
            <div style="font-weight:600;color:#123B32;font-size:12.5px;margin-top:2px;">${escapeHtml(ppaRouteData.destination.title)}</div>
            <div style="color:#202B28;font-size:11.5px;margin-top:3px;line-height:1.4;">${escapeHtml(ppaRouteData.destination.address)}</div>
          </div>`
        )
        .addTo(layer);

      if (ppaRouteData.polyline.length >= 2) {
        L.polyline(ppaRouteData.polyline, {
          color: '#123B32',
          weight: 7,
          opacity: 0.3,
          lineCap: 'round',
          lineJoin: 'round',
        }).addTo(layer);

        const line = L.polyline(ppaRouteData.polyline, {
          color: isExactPpa ? '#16845B' : '#946200',
          weight: 4.5,
          opacity: 0.96,
          lineCap: 'round',
          lineJoin: 'round',
          dashArray: ppaRouteData.provider === 'estimated_fallback' ? '10 8' : undefined,
        }).addTo(layer);

        map.fitBounds(line.getBounds(), { padding: [52, 52], maxZoom: 15 });
      } else {
        const bounds = L.latLngBounds([
          [ppaRouteData.camp.lat, ppaRouteData.camp.lng],
          [ppaRouteData.destination.lat, ppaRouteData.destination.lng],
        ]);
        map.fitBounds(bounds, { padding: [60, 60], maxZoom: 15 });
      }
      return;
    }

    if (origin) {
      L.marker([origin.lat, origin.lng], {
        icon: createPinIcon('#E6B84A', 22, 'A'),
        zIndexOffset: 700,
      })
        .bindPopup(
          `<div style="font-family:Inter,sans-serif;max-width:220px;">
            <div style="font-weight:700;color:#123B32;font-size:12.5px;">Your Starting Location</div>
            <div style="color:#202B28;font-size:11.5px;margin-top:3px;">${escapeHtml(origin.label)}</div>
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
  }, [mode, origin, routeData, selectedCamp, ppaRouteData]);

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

  // Automatically calculate route whenever both origin and camp are ready in 'camp' mode
  useEffect(() => {
    if (mode === 'camp' && origin && selectedCampId) {
      void computeRoute(origin, selectedCampId);
    }
  }, [mode, origin, selectedCampId, computeRoute]);

  // Parse uploaded or snapped posting letter transiently via server
  const processPostingLetterPayload = async (
    payload: { dataBase64: string; mimeType: LetterMimeType; previewUrl: string | null },
    fileLabel: string
  ) => {
    setPpaErrorMsg(null);
    setExtractedSummary(null);
    setLetterPreviewUrl(payload.previewUrl);
    setParsingLetter(true);
    try {
      const { extracted } = await api.parsePostingLetter({
        dataBase64: payload.dataBase64,
        mimeType: payload.mimeType,
      });

      const matchedCamp = extracted.campId ? findCampById(extracted.campId) : undefined;
      if (matchedCamp) {
        setSelectedCampId(matchedCamp.id);
      }
      setPpaName(extracted.ppaName || '');
      setPpaAddress(extracted.ppaAddress || '');
      setPpaLga(extracted.lga || '');
      setLgaSecretariatHint(extracted.lgaSecretariatHint || '');
      setExtractedSummary({
        confidence: extracted.confidence,
        notes: extracted.notes,
        fileLabel,
        matchedCampName: matchedCamp ? matchedCamp.state : null,
      });
      setPpaRouteData(null);

      // Automatically plot route right away if we got enough details + a camp
      const effectiveCampId = matchedCamp?.id ?? selectedCampId;
      if (
        (extracted.ppaName.trim().length >= 2 ||
          extracted.ppaAddress.trim().length >= 2 ||
          extracted.lga.trim().length >= 2) &&
        effectiveCampId
      ) {
        setPpaRouting(true);
        try {
          const routed = await api.calculatePpaRoute({
            campId: effectiveCampId,
            ppaName: extracted.ppaName || undefined,
            ppaAddress: extracted.ppaAddress || undefined,
            lga: extracted.lga || undefined,
            lgaSecretariatHint: extracted.lgaSecretariatHint || undefined,
          });
          setPpaRouteData(routed);
        } catch (routeErr) {
          setPpaErrorMsg(
            routeErr instanceof Error
              ? routeErr.message
              : 'Details read, but we could not calculate the route right now.'
          );
        } finally {
          setPpaRouting(false);
        }
      }
    } catch (err) {
      setPpaErrorMsg(
        err instanceof Error
          ? err.message
          : 'Could not read the posting letter. Try a clearer photo or type the details below.'
      );
    } finally {
      setParsingLetter(false);
    }
  };

  const handleLetterFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setPpaErrorMsg(null);
    try {
      const payload = await prepareLetterPayload(file);
      await processPostingLetterPayload(payload, file.name);
    } catch (err) {
      setPpaErrorMsg(err instanceof Error ? err.message : 'Unable to open that file.');
    }
  };

  const handleCaptureCameraFrame = async () => {
    const video = videoRef.current;
    if (!video || !video.videoWidth || !video.videoHeight) {
      setCameraError('Camera is still loading. Wait a moment and tap Capture again.');
      return;
    }
    const maxDim = 1600;
    let width = video.videoWidth;
    let height = video.videoHeight;
    if (width > maxDim || height > maxDim) {
      const scale = maxDim / Math.max(width, height);
      width = Math.max(1, Math.round(width * scale));
      height = Math.max(1, Math.round(height * scale));
    }
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      setCameraError('Could not capture frame from camera.');
      return;
    }
    ctx.drawImage(video, 0, 0, width, height);
    const jpegUrl = canvas.toDataURL('image/jpeg', 0.86);
    const commaIdx = jpegUrl.indexOf(',');
    stopCamera();

    await processPostingLetterPayload(
      {
        dataBase64: jpegUrl.slice(commaIdx + 1),
        mimeType: 'image/jpeg',
        previewUrl: jpegUrl,
      },
      'Camera snapshot'
    );
  };

  const handleSubmitPpaForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setPpaErrorMsg(null);

    if (ppaName.trim().length < 2 && ppaAddress.trim().length < 2 && ppaLga.trim().length < 2) {
      setPpaErrorMsg(
        'Enter at least your PPA name, street address, or Local Government Area (LGA), or upload/snap your posting letter.'
      );
      return;
    }

    setPpaRouting(true);
    try {
      const routed = await api.calculatePpaRoute({
        campId: selectedCampId,
        ppaName: ppaName.trim() || undefined,
        ppaAddress: ppaAddress.trim() || undefined,
        lga: ppaLga.trim() || undefined,
        lgaSecretariatHint: lgaSecretariatHint.trim() || undefined,
      });
      setPpaRouteData(routed);
    } catch (err) {
      setPpaErrorMsg(
        err instanceof Error ? err.message : 'Unable to calculate the route from camp right now.'
      );
    } finally {
      setPpaRouting(false);
    }
  };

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
    setPpaRouteData(null);
    mapSectionRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const osmDirectionsUrl =
    mode === 'ppa'
      ? ppaRouteData
        ? `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${ppaRouteData.camp.lat}%2C${ppaRouteData.camp.lng}%3B${ppaRouteData.destination.lat}%2C${ppaRouteData.destination.lng}`
        : `https://www.openstreetmap.org/?mlat=${selectedCamp.lat}&mlon=${selectedCamp.lng}#map=14/${selectedCamp.lat}/${selectedCamp.lng}`
      : origin
        ? `https://www.openstreetmap.org/directions?engine=fossgis_osrm_car&route=${origin.lat}%2C${origin.lng}%3B${selectedCamp.lat}%2C${selectedCamp.lng}`
        : `https://www.openstreetmap.org/?mlat=${selectedCamp.lat}&mlon=${selectedCamp.lng}#map=14/${selectedCamp.lat}/${selectedCamp.lng}`;

  const activeRouteResult = mode === 'ppa' ? ppaRouteData : routeData;
  const activeSteps = mode === 'ppa' ? (ppaRouteData?.steps ?? []) : (routeData?.steps ?? []);
  const stepsVisible = mode === 'ppa' ? showPpaSteps : showSteps;
  const toggleSteps = () =>
    mode === 'ppa' ? setShowPpaSteps((s) => !s) : setShowSteps((s) => !s);

  return (
    <div className="bg-[#F7F8F5]">
      {/* Luminous Mint Aurora Header Band */}
      <section ref={mapSectionRef} className="naija-aurora-mint relative overflow-hidden border-b border-[#E0EBE4]">
        <ParticleCanvas variant="light" density={34} />
        <div className="relative mx-auto max-w-[1320px] px-5 py-10 sm:px-8 md:py-13 lg:px-10">
          <div className="flex flex-col justify-between gap-7 lg:flex-row lg:items-center">
            <div className="animate-rise-in max-w-2xl">
              <div className="mb-2.5 flex flex-wrap items-center gap-2 text-[13px] text-[#53665D]">
                <span className="font-semibold text-[#123B32]">
                  {mode === 'camp' ? 'Camp Route Planner' : 'Post-Camp Posting Guide'}
                </span>
                <span aria-hidden="true" className="text-[#B7C7BE]">·</span>
                <span>All 36 states &amp; FCT</span>
                <span aria-hidden="true" className="text-[#B7C7BE]">·</span>
                <span>Live road fares in Naira</span>
              </div>
              <h1 className="font-display text-[clamp(2rem,3.8vw,3.15rem)] font-bold leading-[1.08] tracking-[-0.03em] text-[#123B32]">
                {mode === 'camp'
                  ? 'NYSC Camp Directions & Fare Guide'
                  : 'Camp to PPA or LGA Secretariat'}
              </h1>
              <p className="mt-3 max-w-[58ch] text-[15px] leading-[1.65] text-[#4E645A]">
                {mode === 'camp'
                  ? 'Enter your starting address or use live GPS to trace the route to any of Nigeria’s 37 orientation camps with indicative transport costs.'
                  : 'Type your posting letter, upload a photo/PDF, or snap a picture. We route you to your exact PPA when known on the map, or straight to your Local Government Secretariat if not.'}
              </p>

              {/* Mode Switcher */}
              <div
                role="tablist"
                aria-label="Choose directions mode"
                className="mt-6 inline-flex w-full flex-col gap-1.5 rounded-2xl border border-[#D4E3DA] bg-white/85 p-1.5 backdrop-blur-sm sm:w-auto sm:flex-row"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'camp'}
                  onClick={() => setMode('camp')}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[13.5px] font-medium transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'camp'
                      ? 'bg-[#123B32] text-white shadow-sm'
                      : 'text-[#4E645A] hover:bg-[#EAF3EE] hover:text-[#123B32]'
                  }`}
                >
                  <Compass className="h-4 w-4" />
                  To Orientation Camp
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={mode === 'ppa'}
                  onClick={() => setMode('ppa')}
                  className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-[13.5px] font-medium transition-all duration-200 whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === 'ppa'
                      ? 'bg-[#123B32] text-white shadow-sm'
                      : 'text-[#4E645A] hover:bg-[#EAF3EE] hover:text-[#123B32]'
                  }`}
                >
                  <Building2 className="h-4 w-4" />
                  Camp to PPA (Posting Letter)
                </button>
              </div>
            </div>

            {/* Subtle Floating Coverage Card matching reference dial */}
            <div className="animate-float-slow hidden shrink-0 rounded-3xl border border-white/80 bg-white/92 p-5 shadow-[0_24px_50px_-28px_rgba(18,59,50,0.28)] backdrop-blur-md lg:flex lg:flex-col lg:items-center lg:w-[210px]">
              <svg viewBox="0 0 140 82" className="h-[74px] w-[124px]" aria-hidden="true">
                <path d="M16 70 A54 54 0 0 1 124 70" fill="none" stroke="#E7EFEA" strokeWidth="11" strokeLinecap="round" />
                <path d="M16 70 A54 54 0 0 1 112 31" fill="none" stroke="#16845B" strokeWidth="11" strokeLinecap="round" />
                <path d="M112 31 A54 54 0 0 1 124 70" fill="none" stroke="#E6B84A" strokeWidth="11" strokeLinecap="round" />
              </svg>
              <p className="-mt-6 font-display text-[28px] font-bold leading-none text-[#123B32] tabular-nums">37</p>
              <p className="mt-1.5 text-[12px] font-medium text-[#5C6F66]">Verified Camps Mapped</p>
              <p className="mt-0.5 text-[11px] text-[#718078]">36 States + FCT Abuja</p>
            </div>
          </div>
        </div>
      </section>

      <div className="mx-auto max-w-[1320px] px-5 py-8 sm:px-8 lg:px-10 lg:py-10">
        {/* Main Two-Column Map Workspace */}
        <div className="grid grid-cols-1 gap-7 lg:grid-cols-12">
          {/* Left Route Controls */}
          <section className="animate-rise-delay-1 flex flex-col gap-5 lg:col-span-4">
            {mode === 'camp' ? (
              <form
                onSubmit={handleSubmitForm}
                className="naija-panel-elevated space-y-5 rounded-3xl border border-[#DCE7E0] bg-white p-6"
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
                      className="inline-flex items-center gap-1 text-[12px] font-semibold text-[#16845B] hover:text-[#123B32] cursor-pointer disabled:opacity-50"
                    >
                      <LocateFixed className="h-3.5 w-3.5" />
                      {locating ? 'Locating…' : 'Use My Location'}
                    </button>
                  </div>
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#718078]" />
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
                      className="w-full rounded-xl border border-[#DCE7E0] bg-[#F5F9F6] py-2.5 pl-10 pr-3 text-[14px] text-[#202B28] placeholder:text-[#718078] focus:border-[#16845B] focus:bg-white focus:outline-none"
                    />
                  </div>

                  {showSuggestions && suggestions.length > 0 && (
                    <ul className="absolute z-[900] mt-1.5 max-h-56 w-full overflow-y-auto rounded-2xl border border-[#DCE7E0] bg-white shadow-xl">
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
                            className="flex w-full items-start gap-2 px-3.5 py-2.5 text-left text-[12.5px] leading-snug text-[#202B28] hover:bg-[#EAF3EE] cursor-pointer"
                          >
                            <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#16845B]" />
                            <span>{s.label}</span>
                          </button>
                        </li>
                      ))}
                    </ul>
                  )}
                  {searching && (
                    <p className="mt-1.5 text-[11.5px] text-[#718078]">Searching Nigerian addresses…</p>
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
                    className="w-full rounded-xl border border-[#DCE7E0] bg-[#F5F9F6] px-3.5 py-2.5 text-[14px] text-[#202B28] focus:border-[#16845B] focus:bg-white focus:outline-none cursor-pointer"
                  >
                    {GEOPOLITICAL_ZONES.map((zone) => (
                      <optgroup key={zone} label={zone}>
                        {NYSC_CAMPS.filter((c) => c.zone === zone).map((camp) => (
                          <option key={camp.id} value={camp.id}>
                            {camp.state} ({camp.shortName})
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                <button
                  type="submit"
                  disabled={routing || searching}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#123B32] px-4 py-3 text-[14px] font-medium text-white transition-all duration-200 hover:bg-[#16845B] active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                >
                  <Navigation className="h-4 w-4" />
                  {routing ? 'Drawing Route…' : 'Show Route & Fare Estimate'}
                </button>

                {errorMsg && (
                  <div className="rounded-xl border border-[#E4BEBE] bg-[#FDF3F3] px-3.5 py-2.5 text-[12.5px] text-[#B93838]">
                    {errorMsg}
                  </div>
                )}
              </form>
            ) : (
              <form
                onSubmit={handleSubmitPpaForm}
                className="naija-panel-elevated space-y-4 rounded-3xl border border-[#DCE7E0] bg-white p-6"
              >
                {/* Starting Camp Select */}
                <div>
                  <label htmlFor="ppa-camp-select" className="mb-1.5 block text-[13px] font-semibold text-[#123B32]">
                    From (Your NYSC Orientation Camp)
                  </label>
                  <select
                    id="ppa-camp-select"
                    value={selectedCampId}
                    onChange={(e) => {
                      setSelectedCampId(e.target.value);
                      setPpaRouteData(null);
                    }}
                    className="w-full rounded-xl border border-[#DCE7E0] bg-[#F5F9F6] px-3.5 py-2.5 text-[14px] text-[#202B28] focus:border-[#16845B] focus:bg-white focus:outline-none cursor-pointer"
                  >
                    {GEOPOLITICAL_ZONES.map((zone) => (
                      <optgroup key={zone} label={zone}>
                        {NYSC_CAMPS.filter((c) => c.zone === zone).map((camp) => (
                          <option key={camp.id} value={camp.id}>
                            {camp.state} ({camp.shortName})
                          </option>
                        ))}
                      </optgroup>
                    ))}
                  </select>
                </div>

                {/* 3 Input Method Tabs: Type, Upload, Snap */}
                <div>
                  <p className="mb-1.5 text-[13px] font-semibold text-[#123B32]">
                    Add Posting Letter Details
                  </p>
                  <div className="grid grid-cols-3 gap-1.5 rounded-xl border border-[#DCE7E0] bg-[#F2F7F4] p-1">
                    <button
                      type="button"
                      onClick={() => setPpaInputMethod('type')}
                      className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[12.5px] font-medium transition-all duration-200 cursor-pointer ${
                        ppaInputMethod === 'type'
                          ? 'bg-white text-[#123B32] shadow-sm'
                          : 'text-[#62756C] hover:text-[#123B32]'
                      }`}
                    >
                      <Type className="h-3.5 w-3.5" />
                      Type
                    </button>
                    <button
                      type="button"
                      onClick={() => setPpaInputMethod('upload')}
                      className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[12.5px] font-medium transition-all duration-200 cursor-pointer ${
                        ppaInputMethod === 'upload'
                          ? 'bg-white text-[#123B32] shadow-sm'
                          : 'text-[#62756C] hover:text-[#123B32]'
                      }`}
                    >
                      <Upload className="h-3.5 w-3.5" />
                      Upload
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPpaInputMethod('snap');
                        void startCamera(cameraFacing);
                      }}
                      className={`flex items-center justify-center gap-1.5 rounded-lg px-2 py-2 text-[12.5px] font-medium transition-all duration-200 cursor-pointer ${
                        ppaInputMethod === 'snap'
                          ? 'bg-white text-[#123B32] shadow-sm'
                          : 'text-[#62756C] hover:text-[#123B32]'
                      }`}
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Snap
                    </button>
                  </div>
                </div>

                {/* Upload Panel */}
                {ppaInputMethod === 'upload' && (
                  <div className="space-y-2.5">
                    <input
                      ref={uploadInputRef}
                      type="file"
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      onChange={(e) => void handleLetterFileSelected(e)}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={parsingLetter}
                      onClick={() => uploadInputRef.current?.click()}
                      className="naija-surface-soft flex w-full flex-col items-center justify-center rounded-2xl border-2 border-dashed border-[#BED2C7] px-4 py-6 text-center disabled:opacity-60 cursor-pointer"
                    >
                      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-white text-[#16845B] shadow-xs">
                        <FileText className="h-5 w-5" />
                      </div>
                      <span className="mt-2.5 text-[13px] font-semibold text-[#123B32]">
                        {parsingLetter ? 'Reading posting letter…' : 'Tap to upload posting letter'}
                      </span>
                      <span className="mt-0.5 text-[11.5px] text-[#62756C]">
                        JPG, PNG, WEBP, or PDF (max 6 MB). Never saved.
                      </span>
                    </button>
                  </div>
                )}

                {/* Snap Camera Panel */}
                {ppaInputMethod === 'snap' && (
                  <div className="space-y-2.5">
                    <input
                      ref={cameraFallbackInputRef}
                      type="file"
                      accept="image/*"
                      capture="environment"
                      onChange={(e) => void handleLetterFileSelected(e)}
                      className="hidden"
                    />

                    {cameraActive ? (
                      <div className="overflow-hidden rounded-2xl border border-[#DCE7E0] bg-[#123B32]">
                        <div className="relative aspect-[4/3] w-full bg-black">
                          <video
                            ref={videoRef}
                            autoPlay
                            playsInline
                            muted
                            className="h-full w-full object-cover"
                          />
                        </div>
                        <div className="flex flex-wrap items-center justify-between gap-2 p-3">
                          <button
                            type="button"
                            onClick={() => void handleCaptureCameraFrame()}
                            disabled={parsingLetter}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#16845B] px-3 py-2 text-[13px] font-medium text-white hover:bg-[#1b9e6d] disabled:opacity-50 cursor-pointer"
                          >
                            <Camera className="h-4 w-4" />
                            Capture Photo
                          </button>
                          <button
                            type="button"
                            aria-label="Switch camera"
                            onClick={() =>
                              void startCamera(cameraFacing === 'environment' ? 'user' : 'environment')
                            }
                            className="inline-flex items-center justify-center rounded-xl border border-white/25 px-2.5 py-2 text-white hover:bg-white/10 cursor-pointer"
                          >
                            <RefreshCw className="h-4 w-4" />
                          </button>
                          <button
                            type="button"
                            aria-label="Close camera"
                            onClick={stopCamera}
                            className="inline-flex items-center justify-center rounded-xl border border-white/25 px-2.5 py-2 text-white hover:bg-white/10 cursor-pointer"
                          >
                            <X className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="space-y-2.5 rounded-2xl border border-[#DCE7E0] bg-[#F5F9F6] p-4 text-center">
                        {cameraError && (
                          <p className="text-[12px] leading-relaxed text-[#946200]">{cameraError}</p>
                        )}
                        <div className="flex flex-col gap-2 sm:flex-row">
                          <button
                            type="button"
                            onClick={() => void startCamera(cameraFacing)}
                            disabled={parsingLetter}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#123B32] px-3 py-2.5 text-[12.5px] font-medium text-white hover:bg-[#16845B] disabled:opacity-50 cursor-pointer"
                          >
                            <Camera className="h-3.5 w-3.5" />
                            Open Camera
                          </button>
                          <button
                            type="button"
                            onClick={() => cameraFallbackInputRef.current?.click()}
                            disabled={parsingLetter}
                            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-[#C6D5CC] bg-white px-3 py-2.5 text-[12.5px] font-medium text-[#123B32] hover:border-[#16845B] disabled:opacity-50 cursor-pointer"
                          >
                            <Upload className="h-3.5 w-3.5 text-[#16845B]" />
                            Take / Pick Photo
                          </button>
                        </div>
                      </div>
                    )}
                    <p className="text-[11.5px] text-[#718078]">
                      Snapped images are read transiently to extract only location details and are never saved.
                    </p>
                  </div>
                )}

                {/* Letter Parsing Indicator */}
                {parsingLetter && (
                  <div className="flex items-center gap-2.5 rounded-2xl border border-[#C7D4CC] bg-[#EAF3EE] px-4 py-3 text-[12.5px] text-[#123B32]">
                    <Sparkles className="h-4 w-4 shrink-0 text-[#16845B]" />
                    Reading posting letter for PPA address and LGA…
                  </div>
                )}

                {/* Extraction Preview & Summary */}
                {extractedSummary && !parsingLetter && (
                  <div className="naija-card-featured rounded-2xl border border-[#C6E2D3] p-3.5 space-y-2">
                    <div className="flex items-start gap-2.5">
                      {letterPreviewUrl && (
                        <img
                          src={letterPreviewUrl}
                          alt="Posting letter preview"
                          className="h-12 w-12 shrink-0 rounded-lg border border-[#C7D4CC] object-cover"
                        />
                      )}
                      <div className="min-w-0 flex-1">
                        <p className="flex items-center gap-1.5 text-[12px] font-semibold text-[#123B32]">
                          <CheckCircle2 className="h-3.5 w-3.5 shrink-0 text-[#16845B]" />
                          Details read from {extractedSummary.fileLabel}
                        </p>
                        <p className="mt-0.5 text-[11.5px] text-[#202B28]">
                          Confidence: <strong className="capitalize">{extractedSummary.confidence}</strong>
                          {extractedSummary.matchedCampName
                            ? ` · Camp set to ${extractedSummary.matchedCampName}`
                            : ''}
                        </p>
                        {extractedSummary.notes && (
                          <p className="mt-0.5 text-[11.5px] text-[#62756C]">{extractedSummary.notes}</p>
                        )}
                      </div>
                    </div>
                    <p className="text-[11px] text-[#62756C]">
                      Review the pre-filled fields below and edit if needed. Your file was not saved.
                    </p>
                  </div>
                )}

                {/* Editable Posting Letter Fields */}
                <div className="space-y-3 border-t border-[#E4ECE7] pt-3.5">
                  <div>
                    <label htmlFor="ppa-name-input" className="mb-1 block text-[12.5px] font-semibold text-[#123B32]">
                      PPA Name (Organisation / School)
                    </label>
                    <input
                      id="ppa-name-input"
                      type="text"
                      value={ppaName}
                      onChange={(e) => setPpaName(e.target.value)}
                      placeholder="e.g. Ikeja High School or Ministry of Finance"
                      className="w-full rounded-xl border border-[#DCE7E0] bg-[#F5F9F6] px-3.5 py-2.5 text-[13.5px] text-[#202B28] placeholder:text-[#718078] focus:border-[#16845B] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="ppa-address-input" className="mb-1 block text-[12.5px] font-semibold text-[#123B32]">
                      PPA Street Address
                    </label>
                    <input
                      id="ppa-address-input"
                      type="text"
                      value={ppaAddress}
                      onChange={(e) => setPpaAddress(e.target.value)}
                      placeholder="e.g. 14 Obafemi Awolowo Way, Ikeja"
                      className="w-full rounded-xl border border-[#DCE7E0] bg-[#F5F9F6] px-3.5 py-2.5 text-[13.5px] text-[#202B28] placeholder:text-[#718078] focus:border-[#16845B] focus:bg-white focus:outline-none"
                    />
                  </div>
                  <div>
                    <label htmlFor="ppa-lga-input" className="mb-1 block text-[12.5px] font-semibold text-[#123B32]">
                      Local Government Area (LGA)
                    </label>
                    <input
                      id="ppa-lga-input"
                      type="text"
                      value={ppaLga}
                      onChange={(e) => setPpaLga(e.target.value)}
                      placeholder="e.g. Ikeja, Surulere, or Gwagwalada"
                      className="w-full rounded-xl border border-[#DCE7E0] bg-[#F5F9F6] px-3.5 py-2.5 text-[13.5px] text-[#202B28] placeholder:text-[#718078] focus:border-[#16845B] focus:bg-white focus:outline-none"
                    />
                    <p className="mt-1 text-[11px] text-[#718078]">
                      If the PPA street address is not on the map, we automatically route you to this LGA Secretariat.
                    </p>
                  </div>
                  <div>
                    <label htmlFor="ppa-sec-hint-input" className="mb-1 block text-[12.5px] font-medium text-[#62756C]">
                      LGA Secretariat Hint (optional)
                    </label>
                    <input
                      id="ppa-sec-hint-input"
                      type="text"
                      value={lgaSecretariatHint}
                      onChange={(e) => setLgaSecretariatHint(e.target.value)}
                      placeholder="e.g. Alausa Secretariat or Area Council Office"
                      className="w-full rounded-xl border border-[#DCE7E0] bg-[#F5F9F6] px-3.5 py-2.5 text-[13px] text-[#202B28] placeholder:text-[#718078] focus:border-[#16845B] focus:bg-white focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  disabled={ppaRouting || parsingLetter}
                  className="flex w-full items-center justify-center gap-2 rounded-xl bg-[#123B32] px-4 py-3 text-[14px] font-medium text-white transition-all duration-200 hover:bg-[#16845B] active:scale-[0.99] disabled:opacity-50 cursor-pointer"
                >
                  <Navigation className="h-4 w-4" />
                  {ppaRouting ? 'Finding Route from Camp…' : 'Find Route from Camp'}
                </button>

                {ppaErrorMsg && (
                  <div className="rounded-xl border border-[#E4BEBE] bg-[#FDF3F3] px-3.5 py-2.5 text-[12.5px] text-[#B93838]">
                    {ppaErrorMsg}
                  </div>
                )}
              </form>
            )}

            {/* Selected Camp Official Address Card */}
            <div className="naija-card-motion naija-card-featured rounded-3xl border border-[#C6E2D3] p-6">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[12px] font-semibold text-[#16845B]">
                    {mode === 'ppa' ? 'Starting Point · ' : ''}
                    {selectedCamp.zone} · {selectedCamp.campType} Camp
                  </p>
                  <h2 className="mt-1 font-display text-[21px] font-bold text-[#123B32]">
                    {selectedCamp.state}
                  </h2>
                </div>
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-[#946200] shadow-xs">
                  <Compass className="h-5 w-5" />
                </div>
              </div>
              <p className="mt-3 text-[13.5px] leading-relaxed text-[#2F4136]">
                {selectedCamp.address}
              </p>
              <p className="mt-2 text-[12px] text-[#62756C]">
                LGA: {selectedCamp.lga}
              </p>
              {selectedCamp.note && (
                <div className="mt-3 rounded-xl border border-[#E8D09A] bg-[#FCF7EC] px-3.5 py-2.5 text-[12px] leading-relaxed text-[#946200]">
                  {selectedCamp.note}
                </div>
              )}
              <a
                href={osmDirectionsUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="mt-4 inline-flex items-center gap-1.5 text-[13px] font-semibold text-[#123B32] hover:text-[#16845B] hover:underline"
              >
                Open full map externally
                <ExternalLink className="h-3.5 w-3.5" />
              </a>
            </div>
          </section>

          {/* Right Live Map + Naira Fare Estimates */}
          <section className="animate-rise-delay-2 flex flex-col gap-5 lg:col-span-8">
            <div className="naija-panel-elevated overflow-hidden rounded-3xl border border-[#DCE7E0] bg-white">
              <div className="relative">
                <div
                  ref={mapContainerRef}
                  className="h-[400px] w-full md:h-[460px] z-0"
                  aria-label={
                    mode === 'ppa'
                      ? 'Interactive map showing route from NYSC camp to PPA or Local Government Secretariat'
                      : 'Interactive map showing NYSC camps and driving route'
                  }
                />
                <div
                  role="group"
                  aria-label="Map layer style"
                  className="absolute right-3 top-3 z-[400] flex items-center gap-0.5 rounded-2xl border border-[#DCE7E0]/90 bg-white/95 p-1 shadow-[0_10px_28px_-14px_rgba(18,59,50,0.4)] backdrop-blur-xs"
                >
                  {BASE_MAP_OPTIONS.map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setTileFallbackActive(false);
                        setMapStyle(opt.id);
                      }}
                      className={`rounded-xl px-3 py-1.5 text-[12px] font-medium transition-colors cursor-pointer ${
                        mapStyle === opt.id
                          ? 'bg-[#123B32] text-white'
                          : 'text-[#52655C] hover:text-[#123B32]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-3 border-t border-[#E4ECE7] bg-[#F5F9F6] px-5 py-3 text-[12px] text-[#62756C]">
                {mode === 'ppa' ? (
                  <>
                    <div className="flex flex-wrap items-center gap-4">
                      <span className="inline-flex items-center gap-1.5">
                        <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#E6B84A]" />
                        Orientation Camp (A)
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#16845B]" />
                        Exact PPA (B)
                      </span>
                      <span className="inline-flex items-center gap-1.5">
                        <span className="inline-block h-2.5 w-2.5 rounded-full bg-[#946200]" />
                        LGA Secretariat fallback (B)
                      </span>
                    </div>
                    <span>Tap pins for full address details</span>
                  </>
                ) : (
                  <>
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
                  </>
                )}
              </div>
            </div>

            {/* PPA Destination Resolution Banner */}
            {mode === 'ppa' && ppaRouteData && (
              ppaRouteData.destination.resolutionType === 'ppa' ? (
                <div className="naija-card-featured animate-fade-soft flex items-start gap-3.5 rounded-2xl border border-[#C6E2D3] p-5">
                  <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-[#16845B]" />
                  <div>
                    <p className="font-display text-[14.5px] font-bold text-[#123B32]">
                      Exact PPA Found on Map
                    </p>
                    <p className="mt-0.5 text-[13.5px] font-semibold text-[#16845B]">
                      {ppaRouteData.destination.title}
                    </p>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#2F4136]">
                      {ppaRouteData.destination.address}
                    </p>
                  </div>
                </div>
              ) : (
                <div className="animate-fade-soft flex items-start gap-3.5 rounded-2xl border border-[#E8D09A] bg-[#FCF7EC] p-5">
                  <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-[#946200]" />
                  <div>
                    <p className="font-display text-[14.5px] font-bold text-[#946200]">
                      {ppaRouteData.destination.resolutionType === 'lga_secretariat'
                        ? 'PPA address not found on map. Routing to your Local Government Secretariat instead'
                        : 'Exact PPA and LGA Secretariat not pinpointed. Showing nearest state hub'}
                    </p>
                    <p className="mt-1 text-[13.5px] font-semibold text-[#123B32]">
                      {ppaRouteData.destination.title}
                    </p>
                    <p className="mt-0.5 text-[12.5px] leading-relaxed text-[#2F4136]">
                      {ppaRouteData.destination.address}
                    </p>
                    {ppaRouteData.destination.fallbackReason && (
                      <p className="mt-1.5 text-[12px] leading-relaxed text-[#946200]">
                        {ppaRouteData.destination.fallbackReason}
                      </p>
                    )}
                  </div>
                </div>
              )
            )}

            {/* Route Summary & Indicative Naira Fares */}
            {activeRouteResult ? (
              <div className="space-y-5">
                {/* Distance / Duration Strip */}
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
                  <div className="naija-card-motion flex items-start gap-3.5 rounded-2xl border border-[#DCE7E0] bg-white p-5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0F7F3] text-[#16845B]">
                      <Route className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-[12px] text-[#62756C]">Road Distance</p>
                      <p className="font-display text-[24px] font-bold tabular-nums text-[#123B32]">
                        {activeRouteResult.distanceKm.toLocaleString('en-NG')} km
                      </p>
                    </div>
                  </div>
                  <div className="naija-card-motion flex items-start gap-3.5 rounded-2xl border border-[#DCE7E0] bg-white p-5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#F0F7F3] text-[#16845B]">
                      <Clock className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-[12px] text-[#62756C]">Estimated Drive Time</p>
                      <p className="font-display text-[24px] font-bold tabular-nums text-[#123B32]">
                        {formatDuration(activeRouteResult.durationMinutes)}
                      </p>
                    </div>
                  </div>
                  <div className="naija-card-motion flex items-start gap-3.5 rounded-2xl border border-[#DCE7E0] bg-white p-5">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FBF6E8] text-[#946200]">
                      <Sparkles className="h-5 w-5" />
                    </div>
                    <div>
                      <p className="text-[12px] text-[#62756C]">Route Source</p>
                      <p className="font-display text-[15px] font-bold text-[#123B32]">
                        {activeRouteResult.provider === 'osrm' ? 'Live Driving Route' : 'Estimated Road Route'}
                      </p>
                      <p className="text-[11.5px] text-[#718078]">Distance &amp; travel time</p>
                    </div>
                  </div>
                </div>

                {/* Indicative Naira Transport Estimates */}
                <div className="rounded-3xl border border-[#DCE7E0] bg-white p-6">
                  <h3 className="font-display text-[21px] font-bold tracking-[-0.015em] text-[#123B32]">
                    Estimated Transport Cost (Nigerian Naira)
                  </h3>
                  <p className="mt-1 text-[13px] text-[#62756C]">
                    {activeRouteResult.fareDisclaimer}
                  </p>
                  <div className="mt-5 grid grid-cols-1 gap-4 sm:grid-cols-2">
                    {activeRouteResult.fareEstimates.map((opt) => (
                      <div
                        key={opt.id}
                        className="naija-surface-soft rounded-2xl border border-[#E6EEE9] p-5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="inline-flex items-center gap-2 text-[13.5px] font-semibold text-[#123B32]">
                            {opt.id === 'public_bus' ? (
                              <Bus className="h-4 w-4 text-[#16845B]" />
                            ) : (
                              <Car className="h-4 w-4 text-[#16845B]" />
                            )}
                            {opt.label}
                          </span>
                        </div>
                        <p className="mt-2.5 font-display text-[22px] font-bold tabular-nums text-[#16845B]">
                          {formatNaira(opt.minNgn)} - {formatNaira(opt.maxNgn)}
                        </p>
                        <p className="mt-1.5 text-[12.5px] leading-relaxed text-[#62756C]">{opt.note}</p>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Turn-by-Turn Steps */}
                {activeSteps.length > 0 && (
                  <div className="rounded-3xl border border-[#DCE7E0] bg-white p-6">
                    <div className="flex items-center justify-between gap-3">
                      <h3 className="font-display text-[19px] font-bold text-[#123B32]">
                        Step-by-Step Driving Directions
                      </h3>
                      <button
                        type="button"
                        onClick={toggleSteps}
                        className="text-[12.5px] font-semibold text-[#16845B] hover:underline cursor-pointer"
                      >
                        {stepsVisible ? 'Hide steps' : 'Show steps'}
                      </button>
                    </div>
                    {stepsVisible && (
                      <ol className="mt-5 divide-y divide-[#EBF1EE]">
                        {activeSteps.map((step, i) => (
                          <li key={i} className="flex items-start gap-3.5 py-3 text-[13.5px] text-[#2F4136]">
                            <span className="font-mono text-[12px] font-semibold text-[#16845B] tabular-nums pt-0.5 shrink-0">
                              {String(i + 1).padStart(2, '0')}.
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
              <div className="naija-surface-soft rounded-3xl border border-dashed border-[#BED2C7] px-6 py-10 text-center">
                <div className="animate-float-slow mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#16845B] shadow-xs">
                  <Navigation className="h-5 w-5" />
                </div>
                <p className="mt-4 font-display text-[19px] font-bold text-[#123B32]">
                  {mode === 'ppa'
                    ? 'Add your posting letter to route from camp'
                    : 'Enter your starting address to draw your route'}
                </p>
                <p className="mx-auto mt-1.5 max-w-md text-[13.5px] leading-relaxed text-[#62756C]">
                  {mode === 'ppa'
                    ? 'Choose Type, Upload, or Snap on the left. We route you directly to your PPA when found on the map, or automatically to your Local Government Secretariat if not.'
                    : 'Type any city or street address in Nigeria (or click Use My Location) to see the driving route line on the map, total distance, drive time, and estimated transport fares in Naira.'}
                </p>
              </div>
            )}
          </section>
        </div>

        {/* Complete Verified 37-Camp Directory */}
        <section className="mt-16 border-t border-[#E0EBE4] pt-12">
          <div className="flex flex-col justify-between gap-5 md:flex-row md:items-end">
            <div>
              <p className="text-[12.5px] font-semibold text-[#16845B]">National Directory</p>
              <h2 className="mt-1 font-display text-[clamp(1.65rem,2.6vw,2.2rem)] font-bold tracking-[-0.025em] text-[#123B32]">
                All 37 NYSC Orientation Camp Addresses
              </h2>
              <p className="mt-1.5 max-w-2xl text-[14px] text-[#62756C]">
                Filter by geopolitical zone or search by state, town, or LGA. Always cross-check your Call-Up Letter before travelling.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2.5">
              <div className="relative">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[#718078]" />
                <input
                  type="text"
                  value={campSearch}
                  onChange={(e) => setCampSearch(e.target.value)}
                  placeholder="Search state or camp…"
                  className="rounded-xl border border-[#DCE7E0] bg-white py-2.5 pl-9 pr-3.5 text-[13px] text-[#202B28] placeholder:text-[#718078] focus:border-[#16845B] focus:outline-none"
                />
              </div>
              <select
                aria-label="Filter by geopolitical zone"
                value={zoneFilter}
                onChange={(e) => setZoneFilter(e.target.value as 'All' | GeopoliticalZone)}
                className="rounded-xl border border-[#DCE7E0] bg-white px-3.5 py-2.5 text-[13px] font-medium text-[#123B32] focus:border-[#16845B] focus:outline-none cursor-pointer"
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

          <div className="mt-7 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {filteredCamps.map((camp) => {
              const isSelected = camp.id === selectedCampId;
              return (
                <div
                  key={camp.id}
                  className={`naija-card-motion flex flex-col justify-between rounded-2xl border p-5 ${
                    isSelected
                      ? 'naija-card-featured border-[#16845B]'
                      : 'border-[#E2ECE6] bg-white'
                  }`}
                >
                  <div>
                    <p className="text-[12px] text-[#62756C]">
                      <span className="font-semibold text-[#16845B]">{camp.zone}</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span>{camp.lga} LGA</span>
                      <span className="mx-1.5" aria-hidden="true">·</span>
                      <span className={camp.campType === 'Permanent' ? 'text-[#123B32]' : 'text-[#946200]'}>
                        {camp.campType}
                      </span>
                    </p>
                    <h3 className="mt-1.5 font-display text-[18px] font-bold text-[#123B32]">
                      {camp.state}
                    </h3>
                    <p className="mt-2 text-[13px] leading-relaxed text-[#4E645A]">{camp.address}</p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handlePickCampFromDirectory(camp.id)}
                    className={`mt-5 inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2.5 text-[12.5px] font-semibold transition-all duration-200 cursor-pointer ${
                      isSelected
                        ? 'bg-[#123B32] text-white'
                        : 'border border-[#DCE7E0] bg-[#F5F9F6] text-[#123B32] hover:border-[#16845B] hover:bg-[#EAF3EE]'
                    }`}
                  >
                    <Navigation className="h-3.5 w-3.5" />
                    {isSelected ? 'Selected on Map' : 'Get Directions'}
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
