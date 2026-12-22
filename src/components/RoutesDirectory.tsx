import { useMemo, useState } from 'react';
import { Clock, MapPin, Search, Star } from 'lucide-react';
import type { BusRoute, BusVehicle } from '../types/transit';

interface RoutesDirectoryProps {
  routes: BusRoute[];
  buses: BusVehicle[];
  savedRouteIds: string[];
  onToggleSaveRoute: (routeId: string) => void;
  onTrackRoute: (routeId: string) => void;
  onViewTimetable: (routeId: string, stopId: string) => void;
}

export function RoutesDirectory({
  routes,
  buses,
  savedRouteIds,
  onToggleSaveRoute,
  onTrackRoute,
  onViewTimetable,
}: RoutesDirectoryProps) {
  const [query, setQuery] = useState('');
  const [showSavedOnly, setShowSavedOnly] = useState(false);

  const busStatsByRoute = useMemo(() => {
    const map = new Map<string, { active: number; delayed: number }>();
    routes.forEach((r) => map.set(r.id, { active: 0, delayed: 0 }));
    buses.forEach((b) => {
      const entry = map.get(b.routeId);
      if (!entry) return;
      if (b.status !== 'out-of-service') entry.active += 1;
      if (b.status === 'delayed') entry.delayed += 1;
    });
    return map;
  }, [routes, buses]);

  const filteredRoutes = useMemo(() => {
    const q = query.trim().toLowerCase();
    return routes.filter((route) => {
      if (showSavedOnly && !savedRouteIds.includes(route.id)) return false;
      if (!q) return true;
      return (
        route.shortName.toLowerCase().includes(q) ||
        route.name.toLowerCase().includes(q) ||
        route.origin.toLowerCase().includes(q) ||
        route.destination.toLowerCase().includes(q) ||
        route.stops.some((s) => s.name.toLowerCase().includes(q))
      );
    });
  }, [routes, query, showSavedOnly, savedRouteIds]);

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-slate-950">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Page heading & filter toolbar */}
        <div className="flex flex-col gap-4 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50">
              Bus routes
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              {routes.length} city lines · {buses.length} active buses currently tracked
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search
                className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter routes or stops"
                className="w-60 rounded-lg border border-slate-200 bg-white py-2 pr-3 pl-9 text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:placeholder:text-slate-500"
              />
            </div>
            <button
              type="button"
              onClick={() => setShowSavedOnly((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                showSavedOnly
                  ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                  : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800'
              }`}
            >
              <Star
                className="h-3.5 w-3.5"
                fill={showSavedOnly ? 'currentColor' : 'none'}
              />
              <span>Saved only</span>
            </button>
          </div>
        </div>

        {/* Route cards */}
        {filteredRoutes.length === 0 ? (
          <div className="py-16 text-center">
            <p className="text-sm font-medium text-slate-900 dark:text-slate-100">
              No routes match your filter
            </p>
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setShowSavedOnly(false);
              }}
              className="mt-4 rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-800 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              Reset filters
            </button>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {filteredRoutes.map((route) => {
              const stats = busStatsByRoute.get(route.id) ?? { active: 0, delayed: 0 };
              const isSaved = savedRouteIds.includes(route.id);

              return (
                <article
                  key={route.id}
                  className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 dark:border-slate-800 dark:bg-slate-900"
                >
                  <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                    <div className="flex items-start gap-4">
                      <div
                        className="flex h-12 w-14 shrink-0 items-center justify-center rounded-lg font-display text-lg font-bold tracking-tight"
                        style={{ backgroundColor: route.color, color: route.textColor }}
                      >
                        {route.shortName}
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h2 className="text-lg font-semibold text-slate-900 dark:text-slate-50">
                            {route.name}
                          </h2>
                          <button
                            type="button"
                            onClick={() => onToggleSaveRoute(route.id)}
                            className={`rounded p-1 transition-colors ${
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
                              className="h-4 w-4"
                              fill={isSaved ? 'currentColor' : 'none'}
                            />
                          </button>
                        </div>
                        <p className="mt-0.5 text-sm text-slate-600 dark:text-slate-400">
                          {route.origin} to {route.destination}
                        </p>
                        <div className="mt-2 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                          <span>Every {route.headwayMin} min</span>
                          <span aria-hidden="true">·</span>
                          <span>{route.operatingHours}</span>
                          <span aria-hidden="true">·</span>
                          <span>{route.distanceKm.toFixed(1)} km</span>
                          <span aria-hidden="true">·</span>
                          <span>~{route.avgDurationMin} min end to end</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-slate-700 dark:text-slate-200">
                            {stats.active} active
                            {stats.delayed > 0 ? ` (${stats.delayed} delayed)` : ''}
                          </span>
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => onViewTimetable(route.id, route.stops[0].id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-800 transition-colors hover:bg-slate-50 whitespace-nowrap shrink-0 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                      >
                        <Clock className="h-3.5 w-3.5" />
                        <span>Timetable</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => onTrackRoute(route.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-medium text-white transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
                        style={{ backgroundColor: route.color }}
                      >
                        <MapPin className="h-3.5 w-3.5" />
                        <span>Track on map</span>
                      </button>
                    </div>
                  </div>

                  {/* Ordered stops list */}
                  <div className="mt-5 border-t border-slate-100 pt-4 dark:border-slate-800">
                    <div className="flex flex-wrap items-center gap-x-2 gap-y-2 text-xs">
                      {route.stops.map((stop, idx) => (
                        <div key={stop.id} className="inline-flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => onViewTimetable(route.id, stop.id)}
                            className="inline-flex items-center gap-1.5 text-slate-700 underline-offset-2 hover:text-slate-950 hover:underline dark:text-slate-300 dark:hover:text-white"
                          >
                            <span
                              className="h-2 w-2 rounded-full shrink-0"
                              style={{
                                backgroundColor:
                                  idx === 0 || idx === route.stops.length - 1
                                    ? route.color
                                    : 'transparent',
                                border: `2px solid ${route.color}`,
                              }}
                              aria-hidden="true"
                            />
                            <span>{stop.name}</span>
                          </button>
                          {idx < route.stops.length - 1 && (
                            <span className="text-slate-300 dark:text-slate-700" aria-hidden="true">
                              →
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
