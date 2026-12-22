import { useState } from 'react';
import {
  Check,
  Clock,
  ExternalLink,
  Navigation,
  Share2,
  X,
} from 'lucide-react';
import type { BusRoute, BusVehicle } from '../types/transit';
import {
  formatCoordinates,
  formatOccupancyLabel,
  formatSecondsAgo,
  formatStatusLabel,
  getUpcomingStopsForBus,
  headingToCompass,
} from '../utils/transitMath';

interface BusDetailPanelProps {
  bus: BusVehicle;
  route: BusRoute;
  nowMs: number;
  followBus: boolean;
  onToggleFollow: () => void;
  onClose: () => void;
  onOpenTimetable: (routeId: string, stopId: string) => void;
}

export function BusDetailPanel({
  bus,
  route,
  nowMs,
  followBus,
  onToggleFollow,
  onClose,
  onOpenTimetable,
}: BusDetailPanelProps) {
  const [copied, setCopied] = useState(false);

  const upcomingStops = getUpcomingStopsForBus(route, bus, 4);
  const occupancyPct = Math.min(
    100,
    Math.round((bus.passengers / Math.max(1, bus.capacity)) * 100)
  );
  const directionLabel =
    bus.direction === 1 ? `To ${route.destination}` : `To ${route.origin}`;
  const osmUrl = `https://www.openstreetmap.org/?mlat=${bus.coords[0].toFixed(
    5
  )}&mlon=${bus.coords[1].toFixed(5)}#map=16/${bus.coords[0].toFixed(
    5
  )}/${bus.coords[1].toFixed(5)}`;

  const handleShare = async () => {
    const url = `${window.location.origin}${window.location.pathname}?bus=${bus.fleetNumber}`;
    try {
      await navigator.clipboard.writeText(url);
    } catch {
      // Clipboard API may be unavailable in restricted contexts
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <section
      aria-label={`Live details for bus ${bus.fleetNumber}`}
      className="w-full max-w-[360px] rounded-xl border border-slate-200 bg-white/96 shadow-lg backdrop-blur-md dark:border-slate-800 dark:bg-slate-900/96"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-3 border-b border-slate-100 px-4 py-3.5 dark:border-slate-800">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className="flex h-10 w-12 shrink-0 items-center justify-center rounded-lg font-display text-base font-bold"
            style={{ backgroundColor: route.color, color: route.textColor }}
          >
            {route.shortName}
          </div>
          <div className="min-w-0">
            <h2 className="truncate text-base font-semibold text-slate-900 dark:text-slate-50">
              {route.name}
            </h2>
            <p className="mt-0.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
              Bus {bus.fleetNumber} · {directionLabel}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700 dark:hover:bg-slate-800 dark:hover:text-slate-200"
          aria-label="Close bus details"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Key metrics */}
      <div className="grid grid-cols-3 divide-x divide-slate-100 border-b border-slate-100 py-2.5 text-center dark:divide-slate-800 dark:border-slate-800">
        <div className="px-2">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Speed</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            {Math.round(bus.speedKmh)} km/h
          </div>
        </div>
        <div className="px-2">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Heading</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            {headingToCompass(bus.heading)} {Math.round(bus.heading)}°
          </div>
        </div>
        <div className="px-2">
          <div className="text-[11px] text-slate-500 dark:text-slate-400">Updated</div>
          <div className="mt-0.5 font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-100">
            {formatSecondsAgo(bus.lastUpdatedAt, nowMs)}
          </div>
        </div>
      </div>

      {/* Status + live map coordinates + occupancy */}
      <div className="border-b border-slate-100 px-4 py-3 dark:border-slate-800">
        <div className="flex items-center justify-between gap-2 text-xs">
          <span
            className={`font-medium ${
              bus.status === 'delayed'
                ? 'text-amber-700 dark:text-amber-400'
                : bus.status === 'at-stop'
                ? 'text-blue-700 dark:text-blue-400'
                : 'text-emerald-700 dark:text-emerald-400'
            }`}
          >
            {formatStatusLabel(bus.status, bus.delayMinutes)}
            {bus.isLiveDriver ? ' · Live GPS broadcast' : ''}
          </span>
          <a
            href={osmUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-mono text-[11px] text-slate-600 hover:text-slate-950 hover:underline tabular-nums dark:text-slate-300 dark:hover:text-white"
            title="Open live coordinates on OpenStreetMap"
          >
            <span>{formatCoordinates(bus.coords)}</span>
            <ExternalLink className="h-3 w-3 shrink-0" />
          </a>
        </div>

        <div className="mt-2.5 flex items-center justify-between text-xs">
          <span className="text-slate-600 dark:text-slate-300">
            Passenger load · {formatOccupancyLabel(bus.occupancy)}
          </span>
          <span className="font-mono text-slate-700 tabular-nums dark:text-slate-300">
            {bus.passengers}/{bus.capacity}
          </span>
        </div>
        <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-slate-100 dark:bg-slate-800">
          <div
            className="h-full rounded-full transition-all duration-300"
            style={{
              width: `${occupancyPct}%`,
              backgroundColor:
                bus.occupancy === 'full'
                  ? '#dc2626'
                  : bus.occupancy === 'moderate'
                  ? '#d97706'
                  : '#0d7a5f',
            }}
          />
        </div>
      </div>

      {/* Upcoming stops */}
      <div className="px-4 py-3">
        <div className="mb-2 flex items-center justify-between">
          <h3 className="text-xs font-semibold text-slate-700 dark:text-slate-300">
            Upcoming stops
          </h3>
          {upcomingStops[0] && (
            <button
              type="button"
              onClick={() => onOpenTimetable(route.id, upcomingStops[0].stop.id)}
              className="inline-flex items-center gap-1 text-xs font-medium text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-100"
            >
              <Clock className="h-3 w-3" />
              <span>Timetable</span>
            </button>
          )}
        </div>

        <ul className="space-y-2">
          {upcomingStops.map(({ stop, etaMinutes, distanceKm }, index) => (
            <li key={stop.id} className="flex items-center justify-between gap-2 text-xs">
              <button
                type="button"
                onClick={() => onOpenTimetable(route.id, stop.id)}
                className="flex min-w-0 items-center gap-2 text-left text-slate-700 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white"
              >
                <span
                  className="h-2 w-2 shrink-0 rounded-full"
                  style={{
                    backgroundColor: index === 0 ? route.color : 'transparent',
                    border: `2px solid ${route.color}`,
                  }}
                  aria-hidden="true"
                />
                <span className="truncate font-medium">{stop.name}</span>
                <span className="shrink-0 font-mono text-[11px] text-slate-400 tabular-nums">
                  {distanceKm} km
                </span>
              </button>
              <span className="shrink-0 font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                {etaMinutes === 0 ? 'Now' : `${etaMinutes} min`}
              </span>
            </li>
          ))}
        </ul>
      </div>

      {/* Actions */}
      <div className="flex items-center gap-2 border-t border-slate-100 px-4 py-3 dark:border-slate-800">
        <button
          type="button"
          onClick={onToggleFollow}
          className={`flex flex-1 items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
            followBus
              ? 'bg-slate-900 text-white dark:bg-slate-100 dark:text-slate-900'
              : 'border border-slate-200 bg-white text-slate-800 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700'
          }`}
        >
          <Navigation className="h-3.5 w-3.5" />
          <span>{followBus ? 'Following bus' : 'Follow bus'}</span>
        </button>
        <button
          type="button"
          onClick={handleShare}
          className="flex items-center justify-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
        >
          {copied ? (
            <>
              <Check className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
              <span>Copied</span>
            </>
          ) : (
            <>
              <Share2 className="h-3.5 w-3.5" />
              <span>Share</span>
            </>
          )}
        </button>
      </div>
    </section>
  );
}
