/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { List, LocateFixed } from 'lucide-react';
import { BUS_ROUTES, INITIAL_BUS_CONFIG } from './data/routes';
import { BusDetailPanel } from './components/BusDetailPanel';
import { DriverModeView } from './components/DriverModeView';
import { FleetSidebar } from './components/FleetSidebar';
import { LiveMap } from './components/LiveMap';
import { RoutesDirectory } from './components/RoutesDirectory';
import { TimetableView } from './components/TimetableView';
import type {
  AppView,
  BusStatus,
  BusVehicle,
  MapTheme,
  OccupancyLevel,
  UserLocation,
} from './types/transit';
import {
  getNextStopForBus,
  getOccupancyLevel,
  samplePointOnPath,
} from './utils/transitMath';

const SAVED_ROUTES_KEY = 'transitline_saved_routes_v1';
const THEME_STORAGE_KEY = 'transitline_theme_v1';

const ROUTE_BY_ID = new Map(BUS_ROUTES.map((r) => [r.id, r]));

function buildInitialFleet(): BusVehicle[] {
  const now = Date.now();
  return INITIAL_BUS_CONFIG.map((cfg) => {
    const route = ROUTE_BY_ID.get(cfg.routeId)!;
    const sampled = samplePointOnPath(route.path, cfg.progress, cfg.direction);
    const { stop, distanceFraction } = getNextStopForBus(
      route,
      cfg.progress,
      cfg.direction
    );
    const distKm = distanceFraction * route.distanceKm;
    const etaMin =
      cfg.status === 'at-stop'
        ? 0
        : Math.max(1, Math.round((distKm / 18) * 60));

    return {
      id: cfg.id,
      fleetNumber: cfg.fleetNumber,
      routeId: cfg.routeId,
      coords: sampled.coords,
      heading: sampled.heading,
      speedKmh: cfg.status === 'at-stop' ? 0 : 22 + (Number(cfg.fleetNumber) % 14),
      status: cfg.status,
      delayMinutes: cfg.delayMinutes,
      occupancy: getOccupancyLevel(cfg.passengers, cfg.capacity),
      passengers: cfg.passengers,
      capacity: cfg.capacity,
      progress: cfg.progress,
      direction: cfg.direction,
      nextStopId: stop.id,
      etaToNextStopMin: etaMin,
      dwellSecondsRemaining: cfg.status === 'at-stop' ? 6 : 0,
      lastUpdatedAt: now,
      driverName: cfg.driverName,
    };
  });
}

function readInitialSavedRoutes(): string[] {
  try {
    const raw = window.localStorage.getItem(SAVED_ROUTES_KEY);
    if (!raw) return ['r-101'];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((x) => typeof x === 'string') : [];
  } catch {
    return ['r-101'];
  }
}

function readInitialTheme(): MapTheme {
  try {
    const stored = window.localStorage.getItem(THEME_STORAGE_KEY);
    if (stored === 'dark' || stored === 'light') return stored;
  } catch {
    // Ignore storage failures
  }
  return 'light';
}

export default function App() {
  const [view, setView] = useState<AppView>('map');
  const [theme, setTheme] = useState<MapTheme>(readInitialTheme);
  const [buses, setBuses] = useState<BusVehicle[]>(buildInitialFleet);
  const [selectedRouteId, setSelectedRouteId] = useState<string | null>(null);
  const [selectedBusId, setSelectedBusId] = useState<string | null>(() => {
    const params = new URLSearchParams(window.location.search);
    const busParam = params.get('bus');
    if (busParam) {
      const match = INITIAL_BUS_CONFIG.find((b) => b.fleetNumber === busParam);
      if (match) return match.id;
    }
    return 'bus-101-1';
  });
  const [followBus, setFollowBus] = useState(false);
  const [isLiveRunning, setIsLiveRunning] = useState(true);
  const [simSpeed, setSimSpeed] = useState<1 | 2 | 4>(1);
  const [savedRouteIds, setSavedRouteIds] = useState<string[]>(readInitialSavedRoutes);
  const [timetableRouteId, setTimetableRouteId] = useState<string>(BUS_ROUTES[0].id);
  const [timetableStopId, setTimetableStopId] = useState<string>(
    BUS_ROUTES[0].stops[0].id
  );
  const [nowMs, setNowMs] = useState<number>(() => Date.now());
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  // User location & Driver Mode live GPS state
  const [userLocation, setUserLocation] = useState<UserLocation | null>(null);
  const [locating, setLocating] = useState(false);
  const [locationNotice, setLocationNotice] = useState<string | null>(null);
  const [activeDriverBusId, setActiveDriverBusId] = useState<string | null>(null);
  const [isBroadcastingGps, setIsBroadcastingGps] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);
  const watchIdRef = useRef<number | null>(null);

  const [focusRequest, setFocusRequest] = useState<{
    lat: number;
    lng: number;
    zoom?: number;
    seq: number;
  } | null>(null);
  const focusSeqRef = useRef(0);

  const triggerFocus = useCallback((lat: number, lng: number, zoom = 14) => {
    focusSeqRef.current += 1;
    setFocusRequest({ lat, lng, zoom, seq: focusSeqRef.current });
  }, []);

  // Sync Tailwind dark class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', theme === 'dark');
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage errors
    }
  }, [theme]);

  // Persist saved routes
  useEffect(() => {
    try {
      window.localStorage.setItem(SAVED_ROUTES_KEY, JSON.stringify(savedRouteIds));
    } catch {
      // Ignore storage errors
    }
  }, [savedRouteIds]);

  // Live clock & bus movement engine (1 Hz)
  useEffect(() => {
    const timer = window.setInterval(() => {
      const tickNow = Date.now();
      setNowMs(tickNow);

      if (!isLiveRunning) return;

      setBuses((prev) =>
        prev.map((bus) => {
          // Do not overwrite buses currently driven by real device GPS or out of service
          if (bus.isLiveDriver || bus.status === 'out-of-service') {
            return bus;
          }

          const route = ROUTE_BY_ID.get(bus.routeId);
          if (!route) return bus;

          // Handle brief stop dwell
          if (bus.dwellSecondsRemaining > 0) {
            const nextDwell = Math.max(0, bus.dwellSecondsRemaining - 1);
            const isDeparting = nextDwell === 0;
            const deltaPax = isDeparting
              ? Math.floor(Math.random() * 7) - 3
              : 0;
            const nextPassengers = Math.max(
              4,
              Math.min(bus.capacity, bus.passengers + deltaPax)
            );
            return {
              ...bus,
              dwellSecondsRemaining: nextDwell,
              status: isDeparting
                ? bus.delayMinutes > 0
                  ? 'delayed'
                  : 'on-time'
                : 'at-stop',
              speedKmh: isDeparting ? 18 : 0,
              passengers: nextPassengers,
              occupancy: getOccupancyLevel(nextPassengers, bus.capacity),
              lastUpdatedAt: tickNow,
            };
          }

          // Advance bus smoothly along route polyline
          const baseSpeedKmh = bus.status === 'delayed' ? 20 : 28;
          const stepKm = (baseSpeedKmh / 3600) * simSpeed * 3.5;
          const deltaProgress = stepKm / Math.max(1, route.distanceKm);

          let nextProgress = bus.progress + deltaProgress * bus.direction;
          let nextDirection: 1 | -1 = bus.direction;

          if (nextProgress >= 1) {
            nextProgress = 1;
            nextDirection = -1;
          } else if (nextProgress <= 0) {
            nextProgress = 0;
            nextDirection = 1;
          }

          const prevNextStop = getNextStopForBus(route, bus.progress, bus.direction);
          const crossedStop =
            bus.direction === 1
              ? bus.progress < prevNextStop.stop.routeProgress &&
                nextProgress >= prevNextStop.stop.routeProgress
              : bus.progress > prevNextStop.stop.routeProgress &&
                nextProgress <= prevNextStop.stop.routeProgress;

          const sampled = samplePointOnPath(route.path, nextProgress, nextDirection);
          const updatedNext = getNextStopForBus(route, nextProgress, nextDirection);
          const distToNextKm = updatedNext.distanceFraction * route.distanceKm;
          const etaMin = crossedStop
            ? 0
            : Math.max(1, Math.round((distToNextKm / 18) * 60));

          const jitter = Math.sin(tickNow / 4000 + Number(bus.fleetNumber)) * 3;
          const currentSpeed = crossedStop
            ? 0
            : Math.max(12, Math.min(44, baseSpeedKmh + jitter));

          return {
            ...bus,
            progress: nextProgress,
            direction: nextDirection,
            coords: sampled.coords,
            heading: sampled.heading,
            speedKmh: currentSpeed,
            status: crossedStop
              ? 'at-stop'
              : bus.delayMinutes > 0
              ? 'delayed'
              : 'on-time',
            nextStopId: updatedNext.stop.id,
            etaToNextStopMin: etaMin,
            dwellSecondsRemaining: crossedStop ? 4 : 0,
            lastUpdatedAt: tickNow,
          };
        })
      );
    }, 1000);

    return () => window.clearInterval(timer);
  }, [isLiveRunning, simSpeed]);

  // Clean up geolocation watch on unmount
  useEffect(() => {
    return () => {
      if (watchIdRef.current !== null && navigator.geolocation) {
        navigator.geolocation.clearWatch(watchIdRef.current);
      }
    };
  }, []);

  // Auto-dismiss transient location notices
  useEffect(() => {
    if (!locationNotice) return;
    const t = window.setTimeout(() => setLocationNotice(null), 4500);
    return () => window.clearTimeout(t);
  }, [locationNotice]);

  const handleLocateMe = () => {
    if (!navigator.geolocation) {
      setLocationNotice('Geolocation is not supported in this browser.');
      return;
    }
    setLocating(true);
    setLocationNotice(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const coords: [number, number] = [
          pos.coords.latitude,
          pos.coords.longitude,
        ];
        setUserLocation({
          coords,
          accuracyMeters: pos.coords.accuracy,
          heading: pos.coords.heading,
          speedKmh:
            typeof pos.coords.speed === 'number' && !Number.isNaN(pos.coords.speed)
              ? pos.coords.speed * 3.6
              : null,
          updatedAt: Date.now(),
        });
        setFollowBus(false);
        setView('map');
        triggerFocus(coords[0], coords[1], 15);
        setLocating(false);
      },
      (err) => {
        setLocating(false);
        if (err.code === err.PERMISSION_DENIED) {
          setLocationNotice('Location access was denied. Enable it in browser settings.');
        } else {
          setLocationNotice('Unable to retrieve your current location right now.');
        }
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 15000 }
    );
  };

  const handleStartGpsBroadcast = (busId: string) => {
    if (!navigator.geolocation) {
      setGpsError('Geolocation is not available in this browser.');
      return;
    }
    setGpsError(null);
    if (watchIdRef.current !== null) {
      navigator.geolocation.clearWatch(watchIdRef.current);
    }

    setActiveDriverBusId(busId);
    setIsBroadcastingGps(true);

    watchIdRef.current = navigator.geolocation.watchPosition(
      (pos) => {
        const coords: [number, number] = [
          pos.coords.latitude,
          pos.coords.longitude,
        ];
        const speedKmh =
          typeof pos.coords.speed === 'number' && !Number.isNaN(pos.coords.speed)
            ? Math.max(0, pos.coords.speed * 3.6)
            : 0;
        const now = Date.now();

        setUserLocation({
          coords,
          accuracyMeters: pos.coords.accuracy,
          heading: pos.coords.heading,
          speedKmh,
          updatedAt: now,
        });

        setBuses((prev) =>
          prev.map((bus) =>
            bus.id === busId
              ? {
                  ...bus,
                  coords,
                  heading:
                    typeof pos.coords.heading === 'number' &&
                    !Number.isNaN(pos.coords.heading)
                      ? pos.coords.heading
                      : bus.heading,
                  speedKmh,
                  isLiveDriver: true,
                  gpsAccuracyMeters: pos.coords.accuracy,
                  lastUpdatedAt: now,
                }
              : bus
          )
        );
      },
      (err) => {
        setIsBroadcastingGps(false);
        setActiveDriverBusId(null);
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? 'Location permission denied. Allow location access to broadcast live GPS.'
            : 'Could not read GPS signal. Try moving near a window or use manual route controls.'
        );
      },
      { enableHighAccuracy: true, maximumAge: 3000, timeout: 12000 }
    );
  };

  const handleStopGpsBroadcast = () => {
    if (watchIdRef.current !== null && navigator.geolocation) {
      navigator.geolocation.clearWatch(watchIdRef.current);
      watchIdRef.current = null;
    }
    const stoppedId = activeDriverBusId;
    setIsBroadcastingGps(false);
    setActiveDriverBusId(null);
    if (stoppedId) {
      setBuses((prev) =>
        prev.map((bus) =>
          bus.id === stoppedId
            ? { ...bus, isLiveDriver: false, gpsAccuracyMeters: undefined }
            : bus
        )
      );
    }
  };

  const handleUpdateBusManual = (
    busId: string,
    patch: {
      status?: BusStatus;
      delayMinutes?: number;
      occupancy?: OccupancyLevel;
      progressDelta?: number;
    }
  ) => {
    setBuses((prev) =>
      prev.map((bus) => {
        if (bus.id !== busId) return bus;
        const route = ROUTE_BY_ID.get(bus.routeId);
        let nextProgress = bus.progress;
        let nextCoords = bus.coords;
        let nextHeading = bus.heading;
        let nextStopId = bus.nextStopId;
        let nextEta = bus.etaToNextStopMin;

        if (patch.progressDelta && route) {
          nextProgress = Math.max(0, Math.min(1, bus.progress + patch.progressDelta));
          const sampled = samplePointOnPath(route.path, nextProgress, bus.direction);
          nextCoords = sampled.coords;
          nextHeading = sampled.heading;
          const nextStop = getNextStopForBus(route, nextProgress, bus.direction);
          nextStopId = nextStop.stop.id;
          nextEta = Math.max(
            1,
            Math.round(((nextStop.distanceFraction * route.distanceKm) / 18) * 60)
          );
        }

        let passengers = bus.passengers;
        if (patch.occupancy === 'low') passengers = Math.round(bus.capacity * 0.25);
        if (patch.occupancy === 'moderate') passengers = Math.round(bus.capacity * 0.65);
        if (patch.occupancy === 'full') passengers = bus.capacity;

        return {
          ...bus,
          progress: nextProgress,
          coords: nextCoords,
          heading: nextHeading,
          nextStopId,
          etaToNextStopMin: nextEta,
          status: patch.status ?? bus.status,
          delayMinutes: patch.delayMinutes ?? bus.delayMinutes,
          occupancy: patch.occupancy ?? bus.occupancy,
          passengers,
          speedKmh:
            patch.status === 'at-stop' || patch.status === 'out-of-service'
              ? 0
              : bus.speedKmh || 24,
          lastUpdatedAt: Date.now(),
        };
      })
    );
  };

  const handleAddDriverBus = (routeId: string, fleetNumber: string): string => {
    const route = ROUTE_BY_ID.get(routeId) ?? BUS_ROUTES[0];
    const id = `bus-custom-${Date.now()}`;
    const startProgress = 0.08;
    const sampled = samplePointOnPath(route.path, startProgress, 1);
    const nextStop = getNextStopForBus(route, startProgress, 1);
    const newBus: BusVehicle = {
      id,
      fleetNumber,
      routeId: route.id,
      coords: sampled.coords,
      heading: sampled.heading,
      speedKmh: 22,
      status: 'on-time',
      delayMinutes: 0,
      occupancy: 'low',
      passengers: 6,
      capacity: 44,
      progress: startProgress,
      direction: 1,
      nextStopId: nextStop.stop.id,
      etaToNextStopMin: Math.max(
        1,
        Math.round(((nextStop.distanceFraction * route.distanceKm) / 18) * 60)
      ),
      dwellSecondsRemaining: 0,
      lastUpdatedAt: Date.now(),
    };
    setBuses((prev) => [newBus, ...prev]);
    setSelectedBusId(id);
    return id;
  };

  const handleSelectBus = useCallback(
    (busId: string) => {
      setSelectedBusId(busId);
      setMobileSidebarOpen(false);
      const bus = buses.find((b) => b.id === busId);
      if (bus) {
        triggerFocus(bus.coords[0], bus.coords[1], 14);
      }
    },
    [buses, triggerFocus]
  );

  const handleSelectRoute = useCallback(
    (routeId: string | null) => {
      setSelectedRouteId(routeId);
      setFollowBus(false);
      if (routeId) {
        const route = ROUTE_BY_ID.get(routeId);
        if (route) {
          const mid = route.path[Math.floor(route.path.length / 2)];
          triggerFocus(mid[0], mid[1], 13);
        }
      }
    },
    [triggerFocus]
  );

  const handleToggleSaveRoute = useCallback((routeId: string) => {
    setSavedRouteIds((prev) =>
      prev.includes(routeId)
        ? prev.filter((id) => id !== routeId)
        : [...prev, routeId]
    );
  }, []);

  const handleOpenTimetable = useCallback((routeId: string, stopId: string) => {
    setTimetableRouteId(routeId);
    setTimetableStopId(stopId);
    setView('timetable');
  }, []);

  const handleTrackRouteFromDirectory = useCallback(
    (routeId: string) => {
      setSelectedRouteId(routeId);
      setSelectedBusId(null);
      setFollowBus(false);
      setView('map');
      const route = ROUTE_BY_ID.get(routeId);
      if (route) {
        const mid = route.path[Math.floor(route.path.length / 2)];
        triggerFocus(mid[0], mid[1], 13);
      }
    },
    [triggerFocus]
  );

  const handleJumpToBusOnMap = useCallback(
    (busId: string) => {
      const bus = buses.find((b) => b.id === busId);
      setSelectedRouteId(null);
      setSelectedBusId(busId);
      setFollowBus(true);
      setView('map');
      if (bus) {
        triggerFocus(bus.coords[0], bus.coords[1], 15);
      }
    },
    [buses, triggerFocus]
  );

  const selectedBus = useMemo(
    () => (selectedBusId ? buses.find((b) => b.id === selectedBusId) ?? null : null),
    [buses, selectedBusId]
  );

  const selectedBusRoute = useMemo(
    () => (selectedBus ? ROUTE_BY_ID.get(selectedBus.routeId) ?? null : null),
    [selectedBus]
  );

  return (
    <div className="flex h-dvh flex-col bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      {/* Top Bar Contract: exactly 3 zones separated by gap-8 */}
      <header className="z-30 flex h-[60px] shrink-0 items-center justify-between gap-8 border-b border-slate-200 bg-white px-4 sm:px-6 dark:border-slate-800 dark:bg-slate-900">
        {/* Zone 1: Single text wordmark */}
        <button
          type="button"
          onClick={() => setView('map')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 dark:text-slate-50"
        >
          TransitLine
        </button>

        {/* Zone 2: 4 concise single-line text nav links */}
        <nav
          aria-label="Primary navigation"
          className="flex items-center gap-5 overflow-x-auto text-sm font-medium sm:gap-7"
        >
          {(
            [
              { id: 'map', label: 'Live map' },
              { id: 'routes', label: 'Routes' },
              { id: 'timetable', label: 'Timetable' },
              { id: 'driver', label: 'Driver mode' },
            ] as const
          ).map((item) => {
            const active = view === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setView(item.id)}
                className={`relative py-1 transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'text-slate-900 dark:text-slate-50'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100'
                }`}
              >
                {item.label}
                {active && (
                  <span
                    className="absolute right-0 -bottom-[17px] left-0 h-0.5 bg-slate-900 dark:bg-slate-100"
                    aria-hidden="true"
                  />
                )}
              </button>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={handleLocateMe}
            disabled={locating}
            className="inline-flex items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 py-2 text-xs font-medium text-white transition-colors hover:bg-slate-800 disabled:opacity-60 whitespace-nowrap shrink-0 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
          >
            <LocateFixed className="h-3.5 w-3.5" />
            <span>{locating ? 'Locating...' : 'Locate me'}</span>
          </button>
        </div>
      </header>

      {/* Main content area */}
      <main className="relative min-h-0 flex-1 overflow-hidden">
        {locationNotice && (
          <div
            role="status"
            className="pointer-events-auto absolute top-4 left-1/2 z-[500] -translate-x-1/2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900 shadow-md dark:border-amber-900 dark:bg-amber-950 dark:text-amber-100"
          >
            {locationNotice}
          </div>
        )}

        {view === 'map' && (
          <div className="relative flex h-full w-full">
            {/* Desktop docked sidebar */}
            <div className="hidden h-full lg:block">
              <FleetSidebar
                routes={BUS_ROUTES}
                buses={buses}
                selectedRouteId={selectedRouteId}
                selectedBusId={selectedBusId}
                savedRouteIds={savedRouteIds}
                onSelectRoute={handleSelectRoute}
                onSelectBus={handleSelectBus}
                onToggleSaveRoute={handleToggleSaveRoute}
                isLiveRunning={isLiveRunning}
              />
            </div>

            {/* Mobile slide-over drawer */}
            {mobileSidebarOpen && (
              <div className="fixed inset-0 z-[600] flex lg:hidden">
                <div
                  className="fixed inset-0 bg-slate-950/40 backdrop-blur-[1px]"
                  onClick={() => setMobileSidebarOpen(false)}
                  aria-hidden="true"
                />
                <div className="relative z-10 h-full w-[min(90vw,360px)] shadow-xl">
                  <FleetSidebar
                    routes={BUS_ROUTES}
                    buses={buses}
                    selectedRouteId={selectedRouteId}
                    selectedBusId={selectedBusId}
                    savedRouteIds={savedRouteIds}
                    onSelectRoute={handleSelectRoute}
                    onSelectBus={handleSelectBus}
                    onToggleSaveRoute={handleToggleSaveRoute}
                    isLiveRunning={isLiveRunning}
                    onCloseMobile={() => setMobileSidebarOpen(false)}
                  />
                </div>
              </div>
            )}

            {/* Map viewport */}
            <div className="relative h-full min-w-0 flex-1">
              <LiveMap
                routes={BUS_ROUTES}
                buses={buses}
                selectedRouteId={selectedRouteId}
                selectedBusId={selectedBusId}
                followBus={followBus}
                onStopFollow={() => setFollowBus(false)}
                onSelectBus={handleSelectBus}
                onOpenStopTimetable={handleOpenTimetable}
                userLocation={userLocation}
                theme={theme}
                onToggleTheme={() =>
                  setTheme((prev) => (prev === 'light' ? 'dark' : 'light'))
                }
                isLiveRunning={isLiveRunning}
                onToggleLive={() => setIsLiveRunning((prev) => !prev)}
                simSpeed={simSpeed}
                onCycleSimSpeed={() =>
                  setSimSpeed((prev) => (prev === 1 ? 2 : prev === 2 ? 4 : 1))
                }
                focusRequest={focusRequest}
              />

              {/* Mobile fleet drawer toggle */}
              <button
                type="button"
                onClick={() => setMobileSidebarOpen(true)}
                className="absolute top-4 left-4 z-[400] inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white/95 px-3.5 py-2 text-xs font-medium text-slate-900 shadow-sm backdrop-blur-sm lg:hidden dark:border-slate-800 dark:bg-slate-900/95 dark:text-slate-100"
              >
                <List className="h-4 w-4" />
                <span>Buses ({buses.length})</span>
              </button>

              {/* Floating selected bus detail panel */}
              {selectedBus && selectedBusRoute && (
                <div className="pointer-events-none absolute right-4 bottom-6 left-4 z-[400] flex justify-end sm:left-auto">
                  <div className="pointer-events-auto w-full sm:w-[360px]">
                    <BusDetailPanel
                      bus={selectedBus}
                      route={selectedBusRoute}
                      nowMs={nowMs}
                      followBus={followBus}
                      onToggleFollow={() => setFollowBus((prev) => !prev)}
                      onClose={() => {
                        setSelectedBusId(null);
                        setFollowBus(false);
                      }}
                      onOpenTimetable={handleOpenTimetable}
                    />
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {view === 'routes' && (
          <RoutesDirectory
            routes={BUS_ROUTES}
            buses={buses}
            savedRouteIds={savedRouteIds}
            onToggleSaveRoute={handleToggleSaveRoute}
            onTrackRoute={handleTrackRouteFromDirectory}
            onViewTimetable={handleOpenTimetable}
          />
        )}

        {view === 'timetable' && (
          <TimetableView
            routes={BUS_ROUTES}
            buses={buses}
            selectedRouteId={timetableRouteId}
            selectedStopId={timetableStopId}
            nowMs={nowMs}
            onChangeRoute={setTimetableRouteId}
            onChangeStop={setTimetableStopId}
            onJumpToBus={handleJumpToBusOnMap}
          />
        )}

        {view === 'driver' && (
          <DriverModeView
            routes={BUS_ROUTES}
            buses={buses}
            activeDriverBusId={activeDriverBusId}
            isBroadcastingGps={isBroadcastingGps}
            gpsError={gpsError}
            userLocation={userLocation}
            onStartGpsBroadcast={handleStartGpsBroadcast}
            onStopGpsBroadcast={handleStopGpsBroadcast}
            onUpdateBusManual={handleUpdateBusManual}
            onAddDriverBus={handleAddDriverBus}
            onViewBusOnMap={handleJumpToBusOnMap}
          />
        )}
      </main>
    </div>
  );
}
