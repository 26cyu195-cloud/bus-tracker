import { useMemo, useState } from 'react';
import { Search, Star, X } from 'lucide-react';
import type { BusRoute, BusVehicle } from '../types/transit';
import {
  formatOccupancyLabel,
  formatStatusLabel,
} from '../utils/transitMath';

type StatusFilter = 'all' | 'on-time' | 'delayed' | 'saved';

interface FleetSidebarProps {
  routes: BusRoute[];
  buses: BusVehicle[];
  selectedRouteId: string | null;
  selectedBusId: string | null;
  savedRouteIds: string[];
  onSelectRoute: (routeId: string | null) => void;
  onSelectBus: (busId: string) => void;
  onToggleSaveRoute: (routeId: string) => void;
  isLiveRunning: boolean;
  onCloseMobile?: () => void;
}

export function FleetSidebar({
  routes,
  buses,
  selectedRouteId,
  selectedBusId,
  savedRouteIds,
  onSelectRoute,
  onSelectBus,
  onToggleSaveRoute,
  isLiveRunning,
  onCloseMobile,
}: FleetSidebarProps) {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

  const routeMap = useMemo(() => new Map(routes.map((r) => [r.id, r])), [routes]);
  const stopMap = useMemo(() => {
    const m = new Map<string, string>();
    routes.forEach((r) => r.stops.forEach((s) => m.set(s.id, s.name)));
    return m;
  }, [routes]);

  const filteredBuses = useMemo(() => {
    const q = query.trim().toLowerCase();
    return buses
      .filter((bus) => {
        if (selectedRouteId && bus.routeId !== selectedRouteId) return false;
        if (statusFilter === 'on-time' && bus.status === 'delayed') return false;
        if (statusFilter === 'delayed' && bus.status !== 'delayed') return false;
        if (statusFilter === 'saved' && !savedRouteIds.includes(bus.routeId)) {
          return false;
        }
        if (!q) return true;
        const route = routeMap.get(bus.routeId);
        const nextStop = stopMap.get(bus.nextStopId) ?? '';
        const routeMatch =
          route?.shortName.toLowerCase().includes(q) ||
          route?.name.toLowerCase().includes(q) ||
          route?.origin.toLowerCase().includes(q) ||
          route?.destination.toLowerCase().includes(q);
        const stopMatch = nextStop.toLowerCase().includes(q);
        const busMatch = bus.fleetNumber.toLowerCase().includes(q);
        return Boolean(routeMatch || stopMatch || busMatch);
      })
      .sort((a, b) => {
        if (a.isLiveDriver && !b.isLiveDriver) return -1;
        if (!a.isLiveDriver && b.isLiveDriver) return 1;
        return a.etaToNextStopMin - b.etaToNextStopMin;
      });
  }, [buses, selectedRouteId, statusFilter, savedRouteIds, query, routeMap, stopMap]);

  const delayedCount = useMemo(
    () => buses.filter((b) => b.status === 'delayed').length,
    [buses]
  );

  const resetFilters = () => {
    setQuery('');
    setStatusFilter('all');
    onSelectRoute(null);
  };

  return (
    <aside className="flex h-full w-full flex-col border-r border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900 lg:w-[376px] lg:shrink-0">
      {/* Header & search */}
      <div className="border-b border-slate-200 px-4 pt-4 pb-3 dark:border-slate-800">
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h1 className="text-lg font-semibold tracking-tight text-slate-900 dark:text-slate-50">
              Active fleet
            </h1>
            <p className="text-xs text-slate-500 tabular-nums dark:text-slate-400">
              {buses.length} buses tracked · {delayedCount} delayed
            </p>
          </div>
          {onCloseMobile && (
            <button
              type="button"
              onClick={onCloseMobile}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 lg:hidden dark:text-slate-400 dark:hover:bg-slate-800"
              aria-label="Close fleet panel"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>

        {/* Search input */}
        <div className="relative">
          <Search
            className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search bus, route, or stop"
            className="w-full rounded-lg border border-slate-200 bg-slate-50 py-2 pr-9 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:bg-white focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-500 dark:focus:border-slate-500 dark:focus:bg-slate-900"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200"
              aria-label="Clear search"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Status segmented tabs */}
        <div className="mt-3 grid grid-cols-4 gap-1 rounded-lg bg-slate-100 p-1 dark:bg-slate-950">
          {(
            [
              { id: 'all', label: 'All' },
              { id: 'on-time', label: 'On time' },
              { id: 'delayed', label: 'Delayed' },
              { id: 'saved', label: 'Saved' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`rounded-md px-2 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                statusFilter === tab.id
                  ? 'bg-white text-slate-900 shadow-xs dark:bg-slate-800 dark:text-slate-50'
                  : 'text-slate-600 hover:text-slate-900 dark:text-slate-400 dark:hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {/* Route selector row */}
        <div className="mt-3 flex items-center gap-1.5 overflow-x-auto pb-0.5">
          <button
            type="button"
            onClick={() => onSelectRoute(null)}
            className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              selectedRouteId === null
                ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300 hover:text-slate-900 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:border-slate-600'
            }`}
          >
            All routes
          </button>
          {routes.map((route) => {
            const active = selectedRouteId === route.id;
            return (
              <button
                key={route.id}
                type="button"
                onClick={() => onSelectRoute(active ? null : route.id)}
                className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1 font-mono text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'border-transparent text-white shadow-xs'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:border-slate-600'
                }`}
                style={active ? { backgroundColor: route.color } : undefined}
              >
                {!active && (
                  <span
                    className="h-2 w-2 rounded-xs shrink-0"
                    style={{ backgroundColor: route.color }}
                    aria-hidden="true"
                  />
                )}
                <span>{route.shortName}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Bus list */}
      <div className="flex-1 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
        {filteredBuses.length === 0 ? (
          <div className="px-6 py-12 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No matching buses
            </p>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              {statusFilter === 'saved'
                ? 'Star a route on any bus to keep it saved here.'
                : 'Try clearing your search term or switching filters.'}
            </p>
            <button
              type="button"
              onClick={resetFilters}
              className="mt-4 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-100 dark:hover:bg-slate-700"
            >
              Reset filters
            </button>
          </div>
        ) : (
          filteredBuses.map((bus) => {
            const route = routeMap.get(bus.routeId);
            if (!route) return null;
            const isSelected = bus.id === selectedBusId;
            const isSaved = savedRouteIds.includes(bus.routeId);
            const nextStopName = stopMap.get(bus.nextStopId) ?? 'Terminus';
            const statusText = formatStatusLabel(bus.status, bus.delayMinutes);
            const occupancyText = formatOccupancyLabel(bus.occupancy);

            return (
              <div
                key={bus.id}
                role="button"
                tabIndex={0}
                onClick={() => onSelectBus(bus.id)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSelectBus(bus.id);
                  }
                }}
                className={`group flex cursor-pointer items-start gap-3 px-4 py-3.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-slate-400 ${
                  isSelected
                    ? 'bg-slate-100 dark:bg-slate-800/80'
                    : 'hover:bg-slate-50 dark:hover:bg-slate-800/40'
                }`}
              >
                {/* Route number square */}
                <div
                  className="mt-0.5 flex h-9 w-11 shrink-0 items-center justify-center rounded-md font-display text-sm font-bold tracking-tight"
                  style={{
                    backgroundColor: route.color,
                    color: route.textColor,
                  }}
                >
                  {route.shortName}
                </div>

                {/* Main info */}
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0 truncate text-sm font-semibold text-slate-900 dark:text-slate-100">
                      {route.name}
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onToggleSaveRoute(route.id);
                      }}
                      className={`shrink-0 rounded p-1 transition-colors ${
                        isSaved
                          ? 'text-amber-500 hover:text-amber-600'
                          : 'text-slate-300 hover:text-slate-500 dark:text-slate-600 dark:hover:text-slate-300'
                      }`}
                      aria-label={
                        isSaved
                          ? `Remove route ${route.shortName} from saved`
                          : `Save route ${route.shortName}`
                      }
                    >
                      <Star
                        className="h-3.5 w-3.5"
                        fill={isSaved ? 'currentColor' : 'none'}
                      />
                    </button>
                  </div>

                  {/* Unboxed inline metadata line */}
                  <div className="mt-0.5 flex flex-wrap items-center gap-x-1.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                    <span className="font-mono text-slate-700 dark:text-slate-300">
                      Bus {bus.fleetNumber}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span
                      className={
                        bus.status === 'delayed'
                          ? 'font-medium text-amber-700 dark:text-amber-400'
                          : bus.status === 'at-stop'
                          ? 'font-medium text-blue-700 dark:text-blue-400'
                          : 'text-emerald-700 dark:text-emerald-400'
                      }
                    >
                      {statusText}
                    </span>
                    {bus.isLiveDriver && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-medium text-emerald-700 dark:text-emerald-400">
                          Your GPS
                        </span>
                      </>
                    )}
                  </div>

                  <div className="mt-1.5 flex items-baseline justify-between gap-2 text-xs">
                    <span className="truncate text-slate-600 dark:text-slate-300">
                      Next: {nextStopName}
                    </span>
                    <span className="shrink-0 font-mono font-semibold text-slate-900 tabular-nums dark:text-slate-100">
                      {bus.status === 'at-stop' || bus.etaToNextStopMin === 0
                        ? 'Arriving'
                        : `${bus.etaToNextStopMin} min`}
                    </span>
                  </div>

                  <div className="mt-0.5 text-[11px] text-slate-400 tabular-nums dark:text-slate-500">
                    {Math.round(bus.speedKmh)} km/h · {occupancyText} ({bus.passengers}/{bus.capacity})
                  </div>
                </div>
              </div>
            );
          })
        )}
      </div>

      {/* Subtle footer line */}
      <div className="border-t border-slate-200 px-4 py-2.5 text-[11px] text-slate-500 dark:border-slate-800 dark:text-slate-400">
        {isLiveRunning
          ? 'Updates every second · Coordinates simulated unless broadcast from Driver Mode'
          : 'Live updates paused · Press Live on the map to resume'}
      </div>
    </aside>
  );
}
