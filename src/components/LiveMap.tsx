import { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import {
  Check,
  Copy,
  Crosshair,
  ExternalLink,
  MapPin,
  Maximize2,
  Minus,
  Moon,
  Pause,
  Play,
  Plus,
  Sun,
  X,
} from 'lucide-react';
import { MAP_PLACE_LABELS } from '../data/places';
import { CITY_CENTER } from '../data/routes';
import type {
  BusRoute,
  BusStop,
  BusVehicle,
  LatLngTuple,
  MapTheme,
  UserLocation,
} from '../types/transit';
import {
  findNearestBus,
  findNearestStop,
  formatCoordinates,
  formatStatusLabel,
} from '../utils/transitMath';

interface LiveMapProps {
  routes: BusRoute[];
  buses: BusVehicle[];
  selectedRouteId: string | null;
  selectedBusId: string | null;
  followBus: boolean;
  onStopFollow: () => void;
  onSelectBus: (busId: string) => void;
  onOpenStopTimetable: (routeId: string, stopId: string) => void;
  userLocation: UserLocation | null;
  theme: MapTheme;
  onToggleTheme: () => void;
  isLiveRunning: boolean;
  onToggleLive: () => void;
  simSpeed: 1 | 2 | 4;
  onCycleSimSpeed: () => void;
  focusRequest: { lat: number; lng: number; zoom?: number; seq: number } | null;
}

const TILE_URLS: Record<MapTheme, string[]> = {
  light: [
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
    'https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png',
  ],
  dark: [
    'https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png',
    'https://tile.openstreetmap.org/{z}/{x}/{y}.png',
  ],
};

const TILE_ATTRIBUTION =
  '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions" target="_blank" rel="noopener noreferrer">CARTO</a>';

function createBusIcon(
  bus: BusVehicle,
  route: BusRoute,
  isSelected: boolean
): L.DivIcon {
  const size = isSelected ? 42 : 34;
  const ring = isSelected
    ? `box-shadow: 0 0 0 4px rgba(15, 23, 42, 0.22), 0 8px 18px rgba(15, 23, 42, 0.35);`
    : `box-shadow: 0 3px 10px rgba(15, 23, 42, 0.28);`;
  const delayedBorder =
    bus.status === 'delayed'
      ? 'border: 2.5px solid #f59e0b;'
      : bus.isLiveDriver
      ? 'border: 2.5px solid #10b981;'
      : 'border: 2px solid #ffffff;';
  const outOpacity = bus.status === 'out-of-service' ? 'opacity: 0.45;' : '';

  const html = `
    <div class="bus-marker-pin" style="position:relative;width:${size}px;height:${size}px;display:flex;align-items:center;justify-content:center;${outOpacity}">
      <div style="position:absolute;inset:0;transform:rotate(${Math.round(bus.heading)}deg);display:flex;align-items:flex-start;justify-content:center;pointer-events:none;">
        <svg width="12" height="9" viewBox="0 0 12 9" style="margin-top:-7px;filter:drop-shadow(0 1px 2px rgba(0,0,0,0.28));">
          <path d="M6 0L12 9H0L6 0Z" fill="${route.color}" stroke="#ffffff" stroke-width="1"/>
        </svg>
      </div>
      <div style="width:${size - 4}px;height:${size - 4}px;border-radius:9px;background:${route.color};color:${route.textColor};${delayedBorder}${ring}display:flex;flex-direction:column;align-items:center;justify-content:center;font-family:'Outfit',sans-serif;font-weight:700;font-size:${isSelected ? '13px' : '11px'};letter-spacing:-0.01em;line-height:1;">
        <span>${route.shortName}</span>
        ${
          bus.isLiveDriver
            ? `<span style="font-size:7px;font-weight:600;letter-spacing:0.04em;opacity:0.95;margin-top:1px;">GPS</span>`
            : ''
        }
      </div>
    </div>
  `;

  return L.divIcon({
    className: 'bus-marker-wrapper',
    html,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function createStopIcon(routeColor: string, isHighlighted: boolean): L.DivIcon {
  const size = isHighlighted ? 13 : 10;
  return L.divIcon({
    className: 'stop-marker-wrapper',
    html: `<div style="width:${size}px;height:${size}px;border-radius:9999px;background:#ffffff;border:2.5px solid ${routeColor};box-shadow:0 1px 4px rgba(15,23,42,0.25);"></div>`,
    iconSize: [size, size],
    iconAnchor: [size / 2, size / 2],
  });
}

function createUserIcon(): L.DivIcon {
  return L.divIcon({
    className: 'user-marker-wrapper',
    html: `
      <div style="position:relative;width:24px;height:24px;display:flex;align-items:center;justify-content:center;">
        <div class="gps-pulse-ring" style="position:absolute;width:20px;height:20px;border-radius:9999px;background:rgba(37,99,235,0.35);"></div>
        <div style="position:relative;width:13px;height:13px;border-radius:9999px;background:#2563eb;border:2.5px solid #ffffff;box-shadow:0 2px 6px rgba(15,23,42,0.35);"></div>
      </div>
    `,
    iconSize: [24, 24],
    iconAnchor: [12, 12],
  });
}

function createPinIcon(): L.DivIcon {
  return L.divIcon({
    className: 'stop-marker-wrapper',
    html: `
      <div style="position:relative;width:26px;height:32px;display:flex;align-items:flex-start;justify-content:center;">
        <svg width="26" height="32" viewBox="0 0 26 32" style="filter:drop-shadow(0 3px 6px rgba(15,23,42,0.32));">
          <path d="M13 0C5.82 0 0 5.82 0 13c0 9.1 13 19 13 19s13-9.9 13-19C26 5.82 20.18 0 13 0z" fill="#0f172a" stroke="#ffffff" stroke-width="2"/>
          <circle cx="13" cy="12.5" r="4.5" fill="#ffffff"/>
        </svg>
      </div>
    `,
    iconSize: [26, 32],
    iconAnchor: [13, 32],
  });
}

function buildStopPopupHtml(stop: BusStop, route: BusRoute): string {
  const amenities = stop.amenities?.join(' · ') ?? '';
  return `
    <div style="padding:12px 14px;min-width:210px;font-family:'Public Sans',system-ui,sans-serif;">
      <div style="display:flex;align-items:center;gap:8px;margin-bottom:6px;">
        <span style="display:inline-flex;align-items:center;justify-content:center;padding:2px 6px;border-radius:5px;background:${route.color};color:${route.textColor};font-family:'Outfit',sans-serif;font-weight:700;font-size:11px;">${route.shortName}</span>
        <span style="font-size:11px;font-family:'IBM Plex Mono',monospace;color:#64748b;">Stop ${stop.code}</span>
      </div>
      <div style="font-family:'Outfit',sans-serif;font-size:14px;font-weight:600;margin-bottom:2px;">${stop.name}</div>
      <div style="font-size:11px;color:#64748b;margin-bottom:10px;">${amenities}</div>
      <button
        type="button"
        data-stop-timetable="${route.id}|${stop.id}"
        style="width:100%;padding:6px 10px;border-radius:6px;background:${route.color};color:#ffffff;font-size:12px;font-weight:600;border:none;cursor:pointer;"
      >
        View departures
      </button>
    </div>
  `;
}

export function LiveMap({
  routes,
  buses,
  selectedRouteId,
  selectedBusId,
  followBus,
  onStopFollow,
  onSelectBus,
  onOpenStopTimetable,
  userLocation,
  theme,
  onToggleTheme,
  isLiveRunning,
  onToggleLive,
  simSpeed,
  onCycleSimSpeed,
  focusRequest,
}: LiveMapProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const mapRef = useRef<L.Map | null>(null);
  const tileLayerRef = useRef<L.TileLayer | null>(null);
  const routeLayersRef = useRef<L.LayerGroup | null>(null);
  const stopLayersRef = useRef<L.LayerGroup | null>(null);
  const placeLayersRef = useRef<L.LayerGroup | null>(null);
  const busMarkersRef = useRef<Map<string, L.Marker>>(new Map());
  const userMarkerRef = useRef<L.Marker | null>(null);
  const userCircleRef = useRef<L.Circle | null>(null);
  const pinMarkerRef = useRef<L.Marker | null>(null);
  const pinLinkRef = useRef<L.Polyline | null>(null);

  const [pinnedLocation, setPinnedLocation] = useState<LatLngTuple | null>(null);
  const [pinnedPlaceName, setPinnedPlaceName] = useState<string | null>(null);
  const [mapCenter, setMapCenter] = useState<LatLngTuple>(CITY_CENTER);
  const [mapZoom, setMapZoom] = useState<number>(13);
  const [copiedCoords, setCopiedCoords] = useState(false);

  const onStopFollowRef = useRef(onStopFollow);
  onStopFollowRef.current = onStopFollow;
  const onSelectBusRef = useRef(onSelectBus);
  onSelectBusRef.current = onSelectBus;
  const onOpenStopTimetableRef = useRef(onOpenStopTimetable);
  onOpenStopTimetableRef.current = onOpenStopTimetable;

  const createTileLayerWithFallback = (
    map: L.Map,
    activeTheme: MapTheme,
    providerIndex = 0
  ) => {
    const urls = TILE_URLS[activeTheme];
    const url = urls[Math.min(providerIndex, urls.length - 1)];
    let errorCount = 0;

    const options: L.TileLayerOptions = {
      attribution: TILE_ATTRIBUTION,
      maxZoom: 19,
      ...(url.includes('{s}') ? { subdomains: 'abcd' } : {}),
    };

    const layer = L.tileLayer(url, options);

    layer.on('tileerror', () => {
      errorCount += 1;
      if (errorCount >= 3 && providerIndex + 1 < urls.length) {
        map.removeLayer(layer);
        const nextLayer = createTileLayerWithFallback(
          map,
          activeTheme,
          providerIndex + 1
        );
        tileLayerRef.current = nextLayer;
        nextLayer.addTo(map);
        nextLayer.bringToBack();
      }
    });

    return layer;
  };

  // Initialize Leaflet map once
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: CITY_CENTER,
      zoom: 13,
      zoomControl: false,
      attributionControl: true,
      preferCanvas: true,
    });

    const tile = createTileLayerWithFallback(map, theme, 0).addTo(map);
    tileLayerRef.current = tile;
    placeLayersRef.current = L.layerGroup().addTo(map);
    routeLayersRef.current = L.layerGroup().addTo(map);
    stopLayersRef.current = L.layerGroup().addTo(map);
    mapRef.current = map;

    // Fit all city routes nicely on initial render
    const allCoords = routes.flatMap((r) => r.path);
    if (allCoords.length > 0) {
      map.fitBounds(L.latLngBounds(allCoords), {
        padding: [48, 48],
        maxZoom: 14,
      });
    }
    setMapZoom(map.getZoom());

    map.on('dragstart', () => {
      onStopFollowRef.current();
    });

    map.on('moveend', () => {
      const c = map.getCenter();
      setMapCenter([c.lat, c.lng]);
      setMapZoom(map.getZoom());
    });

    map.on('click', (e: L.LeafletMouseEvent) => {
      const target = e.originalEvent.target as HTMLElement | null;
      if (target?.closest('.bus-marker-pin, .stop-marker-wrapper')) return;
      setPinnedLocation([e.latlng.lat, e.latlng.lng]);
    });

    map.on('popupopen', (e) => {
      const el = e.popup.getElement();
      const btn = el?.querySelector('[data-stop-timetable]');
      if (btn) {
        btn.addEventListener('click', () => {
          const raw = btn.getAttribute('data-stop-timetable');
          if (!raw) return;
          const [routeId, stopId] = raw.split('|');
          onOpenStopTimetableRef.current(routeId, stopId);
          map.closePopup();
        });
      }
    });

    const invalidateTimer = window.setTimeout(() => {
      map.invalidateSize({ animate: false });
    }, 120);

    // ResizeObserver ensures map tiles redraw smoothly when sidebar toggles
    const resizeObserver = new ResizeObserver(() => {
      map.invalidateSize({ animate: false });
    });
    resizeObserver.observe(containerRef.current);

    return () => {
      window.clearTimeout(invalidateTimer);
      resizeObserver.disconnect();
      map.remove();
      mapRef.current = null;
      tileLayerRef.current = null;
      routeLayersRef.current = null;
      stopLayersRef.current = null;
      placeLayersRef.current = null;
      busMarkersRef.current.clear();
      userMarkerRef.current = null;
      userCircleRef.current = null;
      pinMarkerRef.current = null;
      pinLinkRef.current = null;
    };
  }, []);

  // Swap tile layer when light/dark theme changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    if (tileLayerRef.current) {
      map.removeLayer(tileLayerRef.current);
    }
    const nextLayer = createTileLayerWithFallback(map, theme, 0).addTo(map);
    tileLayerRef.current = nextLayer;
    nextLayer.bringToBack();
  }, [theme]);

  // Render native cartographic place names (neighborhoods, landmarks, streets)
  useEffect(() => {
    const placeGroup = placeLayersRef.current;
    if (!placeGroup) return;
    placeGroup.clearLayers();

    MAP_PLACE_LABELS.forEach((place) => {
      const minZoom = place.minZoom ?? 11;
      if (mapZoom < minZoom) return;

      const html =
        place.kind === 'neighborhood'
          ? `<div class="map-label-neighborhood">${place.name}</div>`
          : place.kind === 'landmark'
          ? `<div class="map-label-landmark"><span style="width:5px;height:5px;border-radius:9999px;background:#334155;border:1px solid #fff;display:inline-block;"></span><span>${place.name}</span></div>`
          : `<div class="map-label-street">${place.name}</div>`;

      L.marker(place.coords, {
        interactive: false,
        keyboard: false,
        zIndexOffset: place.kind === 'neighborhood' ? -200 : -100,
        icon: L.divIcon({
          className: 'map-place-label-wrapper',
          html,
          iconSize: [0, 0],
          iconAnchor: [0, 0],
        }),
      }).addTo(placeGroup);
    });
  }, [mapZoom, theme]);

  // Draw route polylines & stop pins with permanent stop names
  useEffect(() => {
    const routeGroup = routeLayersRef.current;
    const stopGroup = stopLayersRef.current;
    if (!routeGroup || !stopGroup) return;

    routeGroup.clearLayers();
    stopGroup.clearLayers();

    const activeBus = selectedBusId
      ? buses.find((b) => b.id === selectedBusId)
      : undefined;
    const activeRouteId = selectedRouteId ?? activeBus?.routeId ?? null;

    routes.forEach((route) => {
      const isFocused = activeRouteId === null || activeRouteId === route.id;
      const isExplicit = activeRouteId === route.id;

      // Subtle contrast casing under polyline
      L.polyline(route.path, {
        color: theme === 'dark' ? '#0f172a' : '#ffffff',
        weight: isExplicit ? 9 : isFocused ? 6 : 4,
        opacity: isFocused ? 0.85 : 0.25,
        lineCap: 'round',
        lineJoin: 'round',
        interactive: false,
      }).addTo(routeGroup);

      L.polyline(route.path, {
        color: route.color,
        weight: isExplicit ? 5 : isFocused ? 3.5 : 2,
        opacity: isFocused ? 0.92 : 0.22,
        lineCap: 'round',
        lineJoin: 'round',
      }).addTo(routeGroup);

      route.stops.forEach((stop, stopIdx) => {
        if (!isFocused && activeRouteId !== null) return;
        const isTerminus = stopIdx === 0 || stopIdx === route.stops.length - 1;
        const showPermanentLabel =
          (isExplicit && mapZoom >= 12) ||
          (isTerminus && mapZoom >= 12) ||
          (isFocused && mapZoom >= 14);

        const marker = L.marker(stop.coords, {
          icon: createStopIcon(route.color, isExplicit),
          zIndexOffset: isExplicit ? 200 : 50,
        });
        marker.bindTooltip(stop.name, {
          permanent: showPermanentLabel,
          direction: 'right',
          offset: [9, 0],
          className: showPermanentLabel ? 'map-stop-label' : undefined,
          opacity: 0.96,
        });
        marker.bindPopup(buildStopPopupHtml(stop, route), {
          closeButton: false,
          offset: [0, -6],
        });
        marker.addTo(stopGroup);
      });
    });
  }, [routes, selectedRouteId, selectedBusId, theme, mapZoom]);

  // Sync live bus markers in-place for smooth movement
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const existing = busMarkersRef.current;
    const seen = new Set<string>();
    const routeById = new Map(routes.map((r) => [r.id, r]));

    buses.forEach((bus) => {
      const route = routeById.get(bus.routeId);
      if (!route) return;

      const visible =
        !selectedRouteId || bus.routeId === selectedRouteId || bus.id === selectedBusId;
      if (!visible) return;

      seen.add(bus.id);
      const isSelected = bus.id === selectedBusId;
      const icon = createBusIcon(bus, route, isSelected);
      const label = `Bus ${bus.fleetNumber} · Route ${route.shortName} · ${formatStatusLabel(
        bus.status,
        bus.delayMinutes
      )}`;

      const existingMarker = existing.get(bus.id);
      if (existingMarker) {
        existingMarker.setLatLng(bus.coords);
        existingMarker.setIcon(icon);
        existingMarker.setZIndexOffset(isSelected ? 1000 : bus.isLiveDriver ? 900 : 500);
        existingMarker.setTooltipContent(label);
      } else {
        const marker = L.marker(bus.coords, {
          icon,
          zIndexOffset: isSelected ? 1000 : bus.isLiveDriver ? 900 : 500,
          keyboard: true,
          alt: label,
        }).addTo(map);
        marker.bindTooltip(label, {
          direction: 'top',
          offset: [0, -18],
        });
        marker.on('click', () => {
          onSelectBusRef.current(bus.id);
        });
        existing.set(bus.id, marker);
      }
    });

    existing.forEach((marker, id) => {
      if (!seen.has(id)) {
        map.removeLayer(marker);
        existing.delete(id);
      }
    });
  }, [buses, routes, selectedRouteId, selectedBusId]);

  // Draw pinned location marker & nearest-bus dashed connector
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!pinnedLocation) {
      if (pinMarkerRef.current) {
        map.removeLayer(pinMarkerRef.current);
        pinMarkerRef.current = null;
      }
      if (pinLinkRef.current) {
        map.removeLayer(pinLinkRef.current);
        pinLinkRef.current = null;
      }
      return;
    }

    if (pinMarkerRef.current) {
      pinMarkerRef.current.setLatLng(pinnedLocation);
    } else {
      pinMarkerRef.current = L.marker(pinnedLocation, {
        icon: createPinIcon(),
        zIndexOffset: 1150,
      }).addTo(map);
    }

    const nearestBus = findNearestBus(pinnedLocation, buses, routes);
    if (nearestBus) {
      const lineCoords: LatLngTuple[] = [pinnedLocation, nearestBus.bus.coords];
      if (pinLinkRef.current) {
        pinLinkRef.current.setLatLngs(lineCoords);
        pinLinkRef.current.setStyle({ color: nearestBus.route.color });
      } else {
        pinLinkRef.current = L.polyline(lineCoords, {
          color: nearestBus.route.color,
          weight: 2,
          dashArray: '5, 7',
          opacity: 0.75,
          interactive: false,
        }).addTo(map);
      }
    }
  }, [pinnedLocation, buses, routes]);

  // Follow selected bus smoothly when enabled
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !followBus || !selectedBusId) return;
    const bus = buses.find((b) => b.id === selectedBusId);
    if (!bus) return;
    map.panTo(bus.coords, { animate: true, duration: 0.6 });
  }, [buses, selectedBusId, followBus]);

  // Render real browser user location marker & accuracy halo
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    if (!userLocation) {
      if (userMarkerRef.current) {
        map.removeLayer(userMarkerRef.current);
        userMarkerRef.current = null;
      }
      if (userCircleRef.current) {
        map.removeLayer(userCircleRef.current);
        userCircleRef.current = null;
      }
      return;
    }

    if (userMarkerRef.current) {
      userMarkerRef.current.setLatLng(userLocation.coords);
    } else {
      userMarkerRef.current = L.marker(userLocation.coords, {
        icon: createUserIcon(),
        zIndexOffset: 1200,
      })
        .bindTooltip('Your live location', { direction: 'top', offset: [0, -12] })
        .addTo(map);
    }

    const radius = Math.min(Math.max(userLocation.accuracyMeters, 15), 2000);
    if (userCircleRef.current) {
      userCircleRef.current.setLatLng(userLocation.coords);
      userCircleRef.current.setRadius(radius);
    } else {
      userCircleRef.current = L.circle(userLocation.coords, {
        radius,
        color: '#2563eb',
        weight: 1,
        fillColor: '#3b82f6',
        fillOpacity: 0.12,
        interactive: false,
      }).addTo(map);
    }
  }, [userLocation]);

  // Respond to explicit focus requests
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !focusRequest) return;
    map.flyTo([focusRequest.lat, focusRequest.lng], focusRequest.zoom ?? 14, {
      duration: 0.75,
    });
  }, [focusRequest]);

  // Reverse-geocode pinned map clicks via OpenStreetMap Nominatim for real street/place names
  useEffect(() => {
    if (!pinnedLocation) {
      setPinnedPlaceName(null);
      return;
    }
    const controller = new AbortController();
    setPinnedPlaceName(null);

    const [lat, lng] = pinnedLocation;
    fetch(
      `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=17`,
      { signal: controller.signal }
    )
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!data) return;
        const addr = data.address ?? {};
        const name =
          data.name ||
          addr.amenity ||
          addr.road ||
          addr.neighbourhood ||
          addr.suburb ||
          (typeof data.display_name === 'string'
            ? data.display_name.split(',')[0]
            : null);
        if (name) setPinnedPlaceName(String(name));
      })
      .catch(() => {
        // Offline or rate-limited — nearest stop fallback stays visible
      });

    return () => controller.abort();
  }, [pinnedLocation]);

  // Active map location readout (priority: pinned point -> selected bus -> user GPS -> map center)
  const selectedBus = useMemo(
    () => (selectedBusId ? buses.find((b) => b.id === selectedBusId) ?? null : null),
    [buses, selectedBusId]
  );

  const locationSummary = useMemo(() => {
    const coords: LatLngTuple = pinnedLocation
      ? pinnedLocation
      : selectedBus
      ? selectedBus.coords
      : userLocation
      ? userLocation.coords
      : mapCenter;

    const nearestStop = findNearestStop(coords, routes);
    const nearestBus = findNearestBus(coords, buses, routes);

    let title = 'San Francisco, CA';
    if (pinnedLocation) {
      title = pinnedPlaceName ?? (nearestStop ? `Near ${nearestStop.stop.name}` : 'Pinned map location');
    } else if (selectedBus) {
      const r = routes.find((rt) => rt.id === selectedBus.routeId);
      title = `Bus ${selectedBus.fleetNumber} · Route ${r?.shortName ?? ''}`;
    } else if (userLocation) {
      title = 'Your live GPS location';
    }

    return { title, coords, nearestStop, nearestBus };
  }, [pinnedLocation, pinnedPlaceName, selectedBus, userLocation, mapCenter, routes, buses]);

  const handleCopyCoords = async () => {
    const text = `${locationSummary.coords[0].toFixed(5)}, ${locationSummary.coords[1].toFixed(5)}`;
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Clipboard may be blocked in restricted iframes
    }
    setCopiedCoords(true);
    window.setTimeout(() => setCopiedCoords(false), 1600);
  };

  const handleFitFleet = () => {
    const map = mapRef.current;
    if (!map) return;
    onStopFollow();

    const targetRoutes = selectedRouteId
      ? routes.filter((r) => r.id === selectedRouteId)
      : routes;
    const coords = targetRoutes.flatMap((r) => r.path);
    if (coords.length === 0) return;

    const bounds = L.latLngBounds(coords);
    map.fitBounds(bounds, { padding: [48, 48], maxZoom: 15 });
  };

  const osmLink = `https://www.openstreetmap.org/?mlat=${locationSummary.coords[0].toFixed(
    5
  )}&mlon=${locationSummary.coords[1].toFixed(5)}#map=16/${locationSummary.coords[0].toFixed(
    5
  )}/${locationSummary.coords[1].toFixed(5)}`;

  return (
    <div className="relative h-full w-full overflow-hidden">
      <div
        ref={containerRef}
        className="h-full w-full"
        aria-label="Live interactive bus tracking map"
      />

      {/* Top-left live map location readout */}
      <div className="pointer-events-none absolute top-16 left-4 z-[400] max-w-[300px] lg:top-4">
        <div className="pointer-events-auto rounded-lg border border-slate-200/90 bg-white/95 px-3 py-2.5 shadow-sm backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
          <div className="flex items-start justify-between gap-2">
            <div className="min-w-0 flex items-center gap-1.5">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-slate-700 dark:text-slate-300" />
              <span className="truncate text-xs font-semibold text-slate-900 dark:text-slate-100">
                {locationSummary.title}
              </span>
            </div>
            {pinnedLocation && (
              <button
                type="button"
                onClick={() => setPinnedLocation(null)}
                className="rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
                aria-label="Clear pinned location"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>

          <div className="mt-1 flex items-center gap-1.5 font-mono text-[11px] font-medium text-slate-700 tabular-nums dark:text-slate-200">
            <span>{formatCoordinates(locationSummary.coords)}</span>
            <button
              type="button"
              onClick={handleCopyCoords}
              className="rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              aria-label="Copy coordinates"
              title="Copy latitude and longitude"
            >
              {copiedCoords ? (
                <Check className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
            </button>
            <a
              href={osmLink}
              target="_blank"
              rel="noopener noreferrer"
              className="rounded p-0.5 text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-800 dark:hover:bg-slate-800 dark:hover:text-slate-100"
              aria-label="Open location in OpenStreetMap"
              title="Open in OpenStreetMap"
            >
              <ExternalLink className="h-3 w-3" />
            </a>
          </div>

          {locationSummary.nearestStop && (
            <p className="mt-1 text-[11px] text-slate-500 tabular-nums dark:text-slate-400">
              Near {locationSummary.nearestStop.stop.name} ·{' '}
              {locationSummary.nearestStop.distanceKm.toFixed(1)} km
            </p>
          )}

          {pinnedLocation && locationSummary.nearestBus && (
            <div className="mt-2 flex items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px] dark:border-slate-800">
              <span className="text-slate-600 tabular-nums dark:text-slate-300">
                Nearest: Bus {locationSummary.nearestBus.bus.fleetNumber} (
                {locationSummary.nearestBus.distanceKm.toFixed(1)} km)
              </span>
              <button
                type="button"
                onClick={() => onSelectBus(locationSummary.nearestBus!.bus.id)}
                className="font-medium text-slate-900 underline underline-offset-2 hover:text-slate-700 whitespace-nowrap dark:text-slate-100"
              >
                Show bus
              </button>
            </div>
          )}

          {!pinnedLocation && (
            <p className="mt-1 text-[10px] text-slate-400 dark:text-slate-500">
              Click anywhere on the map to pin coordinates
            </p>
          )}
        </div>
      </div>

      {/* Top-right compact map controls */}
      <div className="pointer-events-none absolute top-4 right-4 z-[400] flex flex-col items-end gap-2">
        <div className="pointer-events-auto flex items-center gap-1 rounded-lg border border-slate-200/90 bg-white/95 p-1 shadow-sm backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
          <button
            type="button"
            onClick={onToggleLive}
            className="flex h-8 items-center gap-1.5 rounded-md px-2.5 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-100 whitespace-nowrap shrink-0 dark:text-slate-100 dark:hover:bg-slate-800"
            title={isLiveRunning ? 'Pause live feed' : 'Resume live feed'}
          >
            {isLiveRunning ? (
              <>
                <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" aria-hidden="true" />
                <Pause className="h-3.5 w-3.5 text-slate-500 dark:text-slate-400" />
                <span>Live</span>
              </>
            ) : (
              <>
                <Play className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                <span>Paused</span>
              </>
            )}
          </button>
          <span className="h-4 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
          <button
            type="button"
            onClick={onCycleSimSpeed}
            className="h-8 rounded-md px-2 font-mono text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 tabular-nums whitespace-nowrap shrink-0 dark:text-slate-200 dark:hover:bg-slate-800"
            title="Change playback speed"
          >
            {simSpeed}×
          </button>
          <span className="h-4 w-px bg-slate-200 dark:bg-slate-700" aria-hidden="true" />
          <button
            type="button"
            onClick={onToggleTheme}
            className="flex h-8 w-8 items-center justify-center rounded-md text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            aria-label={theme === 'light' ? 'Switch to dark map theme' : 'Switch to light map theme'}
            title={theme === 'light' ? 'Dark mode' : 'Light mode'}
          >
            {theme === 'light' ? (
              <Moon className="h-4 w-4" />
            ) : (
              <Sun className="h-4 w-4" />
            )}
          </button>
        </div>

        <div className="pointer-events-auto flex flex-col overflow-hidden rounded-lg border border-slate-200/90 bg-white/95 shadow-sm backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/95">
          <button
            type="button"
            onClick={() => mapRef.current?.zoomIn()}
            className="flex h-9 w-9 items-center justify-center border-b border-slate-200 text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
            aria-label="Zoom in"
          >
            <Plus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => mapRef.current?.zoomOut()}
            className="flex h-9 w-9 items-center justify-center border-b border-slate-200 text-slate-700 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:text-slate-200 dark:hover:bg-slate-800"
            aria-label="Zoom out"
          >
            <Minus className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={handleFitFleet}
            className="flex h-9 w-9 items-center justify-center text-slate-700 transition-colors hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
            aria-label="Fit route network"
            title="Fit all routes"
          >
            <Maximize2 className="h-3.5 w-3.5" />
          </button>
          {userLocation && (
            <button
              type="button"
              onClick={() => {
                onStopFollow();
                mapRef.current?.flyTo(userLocation.coords, 15, { duration: 0.7 });
              }}
              className="flex h-9 w-9 items-center justify-center border-t border-slate-200 text-blue-600 transition-colors hover:bg-slate-100 dark:border-slate-800 dark:text-blue-400 dark:hover:bg-slate-800"
              aria-label="Center on my location"
              title="Center on my location"
            >
              <Crosshair className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Subtle route legend (bottom-left) */}
      <div className="pointer-events-none absolute bottom-6 left-4 z-[400] hidden sm:block">
        <div className="pointer-events-auto rounded-lg border border-slate-200/90 bg-white/92 px-3 py-2 text-xs text-slate-600 shadow-sm backdrop-blur-sm dark:border-slate-800 dark:bg-slate-900/92 dark:text-slate-300">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
            {routes.map((r) => (
              <span key={r.id} className="inline-flex items-center gap-1.5 whitespace-nowrap">
                <span
                  className="h-2.5 w-2.5 rounded-sm shrink-0"
                  style={{ backgroundColor: r.color }}
                  aria-hidden="true"
                />
                <span className="font-mono font-medium text-slate-800 dark:text-slate-100">
                  {r.shortName}
                </span>
              </span>
            ))}
          </div>
          <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400">
            Simulated city feed · Click any bus, stop, or map point
          </p>
        </div>
      </div>
    </div>
  );
}
