import { useMemo } from 'react';
import { MapPin } from 'lucide-react';
import type { BusRoute, BusVehicle } from '../types/transit';
import {
  computeStopArrivals,
  formatClockTime,
  formatOccupancyLabel,
  formatStatusLabel,
} from '../utils/transitMath';

interface TimetableViewProps {
  routes: BusRoute[];
  buses: BusVehicle[];
  selectedRouteId: string;
  selectedStopId: string;
  nowMs: number;
  onChangeRoute: (routeId: string) => void;
  onChangeStop: (stopId: string) => void;
  onJumpToBus: (busId: string) => void;
}

export function TimetableView({
  routes,
  buses,
  selectedRouteId,
  selectedStopId,
  nowMs,
  onChangeRoute,
  onChangeStop,
  onJumpToBus,
}: TimetableViewProps) {
  const activeRoute = useMemo(
    () => routes.find((r) => r.id === selectedRouteId) ?? routes[0],
    [routes, selectedRouteId]
  );

  const activeStop = useMemo(
    () =>
      activeRoute.stops.find((s) => s.id === selectedStopId) ??
      activeRoute.stops[0],
    [activeRoute, selectedStopId]
  );

  const arrivals = useMemo(
    () => computeStopArrivals(activeStop, activeRoute, buses, nowMs),
    [activeStop, activeRoute, buses, nowMs]
  );

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-slate-950">
      <div className="mx-auto max-w-6xl px-4 py-8 sm:px-6 lg:px-8">
        {/* Header */}
        <div className="flex flex-col gap-3 border-b border-slate-200 pb-6 sm:flex-row sm:items-end sm:justify-between dark:border-slate-800">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50">
              Live timetable
            </h1>
            <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
              Real-time adjusted departures for {activeStop.name} · Stop {activeStop.code}
            </p>
          </div>
          <div className="font-mono text-sm font-medium text-slate-700 tabular-nums dark:text-slate-300">
            Local time {formatClockTime(new Date(nowMs))}
          </div>
        </div>

        {/* Route & Stop selectors */}
        <div className="mt-6 grid gap-4 sm:grid-cols-2">
          <div>
            <label
              htmlFor="timetable-route-select"
              className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Bus route
            </label>
            <select
              id="timetable-route-select"
              value={activeRoute.id}
              onChange={(e) => {
                const nextRoute = routes.find((r) => r.id === e.target.value);
                if (nextRoute) {
                  onChangeRoute(nextRoute.id);
                  onChangeStop(nextRoute.stops[0].id);
                }
              }}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-slate-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {routes.map((route) => (
                <option key={route.id} value={route.id}>
                  {route.shortName} — {route.name} ({route.origin} to {route.destination})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label
              htmlFor="timetable-stop-select"
              className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400"
            >
              Stop
            </label>
            <select
              id="timetable-stop-select"
              value={activeStop.id}
              onChange={(e) => onChangeStop(e.target.value)}
              className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 focus:border-slate-400 focus:outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
            >
              {activeRoute.stops.map((stop, idx) => (
                <option key={stop.id} value={stop.id}>
                  {idx + 1}. {stop.name} ({stop.code})
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Stop quick-switch buttons */}
        <div className="mt-4 flex items-center gap-1.5 overflow-x-auto pb-1">
          {activeRoute.stops.map((stop) => {
            const selected = stop.id === activeStop.id;
            return (
              <button
                key={stop.id}
                type="button"
                onClick={() => onChangeStop(stop.id)}
                className={`rounded-md border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  selected
                    ? 'border-transparent text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-100 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                }`}
                style={selected ? { backgroundColor: activeRoute.color } : undefined}
              >
                {stop.name}
              </button>
            );
          })}
        </div>

        {/* Departure board table */}
        <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
          <table className="w-full min-w-[680px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/70 text-xs font-medium text-slate-500 dark:border-slate-800 dark:bg-slate-950/60 dark:text-slate-400">
                <th className="px-4 py-3">Line</th>
                <th className="px-4 py-3">Destination</th>
                <th className="px-4 py-3">Vehicle</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Load</th>
                <th className="px-4 py-3 text-right">Scheduled</th>
                <th className="px-4 py-3 text-right">Live ETA</th>
                <th className="px-4 py-3 text-right">Map</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {arrivals.map((row) => {
                const isLiveVehicle = !row.busId.startsWith('sched-');
                return (
                  <tr
                    key={`${row.busId}-${row.etaMinutes}`}
                    className="h-12 transition-colors hover:bg-slate-50 dark:hover:bg-slate-800/40"
                  >
                    <td className="px-4 py-2.5">
                      <span
                        className="inline-flex h-6 w-10 items-center justify-center rounded font-display text-xs font-bold"
                        style={{
                          backgroundColor: row.routeColor,
                          color: '#FFFFFF',
                        }}
                      >
                        {row.routeShortName}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 font-medium text-slate-900 dark:text-slate-100">
                      {row.directionLabel}
                    </td>
                    <td className="px-4 py-2.5 font-mono text-xs text-slate-600 tabular-nums dark:text-slate-400">
                      {isLiveVehicle ? `Bus ${row.fleetNumber}` : 'Scheduled'}
                      {row.isLiveDriver ? ' · GPS' : ''}
                    </td>
                    <td className="px-4 py-2.5 text-xs">
                      <span
                        className={
                          row.status === 'delayed'
                            ? 'font-medium text-amber-700 dark:text-amber-400'
                            : row.status === 'at-stop'
                            ? 'font-medium text-blue-700 dark:text-blue-400'
                            : 'text-emerald-700 dark:text-emerald-400'
                        }
                      >
                        {isLiveVehicle
                          ? formatStatusLabel(row.status, row.delayMinutes)
                          : 'Scheduled'}
                      </span>
                    </td>
                    <td className="px-4 py-2.5 text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      {isLiveVehicle ? formatOccupancyLabel(row.occupancy) : '—'}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-xs text-slate-500 tabular-nums dark:text-slate-400">
                      {row.scheduledTime}
                    </td>
                    <td className="px-4 py-2.5 text-right font-mono text-sm font-semibold text-slate-900 tabular-nums dark:text-slate-50">
                      {row.etaMinutes === 0 ? 'Due' : `${row.etaMinutes} min`}
                    </td>
                    <td className="px-4 py-2.5 text-right">
                      {isLiveVehicle ? (
                        <button
                          type="button"
                          onClick={() => onJumpToBus(row.busId)}
                          className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                        >
                          <MapPin className="h-3 w-3" />
                          <span>Track</span>
                        </button>
                      ) : (
                        <span className="text-xs text-slate-400">—</span>
                      )}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <p className="mt-4 text-xs text-slate-500 dark:text-slate-400">
          Stop amenities: {activeStop.amenities?.join(' · ') ?? 'Standard curbside stop'}
        </p>
      </div>
    </div>
  );
}
