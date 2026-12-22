import { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  MapPin,
  Radio,
  Square,
} from 'lucide-react';
import type {
  BusRoute,
  BusStatus,
  BusVehicle,
  OccupancyLevel,
  UserLocation,
} from '../types/transit';
import { formatOccupancyLabel, formatStatusLabel } from '../utils/transitMath';

interface DriverModeViewProps {
  routes: BusRoute[];
  buses: BusVehicle[];
  activeDriverBusId: string | null;
  isBroadcastingGps: boolean;
  gpsError: string | null;
  userLocation: UserLocation | null;
  onStartGpsBroadcast: (busId: string) => void;
  onStopGpsBroadcast: () => void;
  onUpdateBusManual: (
    busId: string,
    patch: {
      status?: BusStatus;
      delayMinutes?: number;
      occupancy?: OccupancyLevel;
      progressDelta?: number;
    }
  ) => void;
  onAddDriverBus: (routeId: string, fleetNumber: string) => string;
  onViewBusOnMap: (busId: string) => void;
}

export function DriverModeView({
  routes,
  buses,
  activeDriverBusId,
  isBroadcastingGps,
  gpsError,
  userLocation,
  onStartGpsBroadcast,
  onStopGpsBroadcast,
  onUpdateBusManual,
  onAddDriverBus,
  onViewBusOnMap,
}: DriverModeViewProps) {
  const [selectedBusId, setSelectedBusId] = useState<string>(
    activeDriverBusId ?? buses[0]?.id ?? ''
  );
  const [newRouteId, setNewRouteId] = useState<string>(routes[0]?.id ?? '');
  const [newFleetNumber, setNewFleetNumber] = useState('');
  const [formNotice, setFormNotice] = useState<string | null>(null);

  const selectedBus =
    buses.find((b) => b.id === (activeDriverBusId ?? selectedBusId)) ?? buses[0];
  const selectedRoute = routes.find((r) => r.id === selectedBus?.routeId);

  const handleCreateBus = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFleetNumber.trim();
    if (!trimmed) {
      setFormNotice('Enter a bus number such as 7042.');
      return;
    }
    const createdId = onAddDriverBus(newRouteId, trimmed);
    setSelectedBusId(createdId);
    setNewFleetNumber('');
    setFormNotice(`Bus ${trimmed} added to the live map.`);
  };

  return (
    <div className="h-full overflow-y-auto bg-slate-50 dark:bg-slate-950">
      <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6 lg:px-8">
        <div className="border-b border-slate-200 pb-6 dark:border-slate-800">
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl dark:text-slate-50">
            Driver mode
          </h1>
          <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
            Broadcast your real device GPS position to a bus on the live map, or update vehicle status and passenger load.
          </p>
        </div>

        <div className="mt-6 grid gap-6 lg:grid-cols-5">
          {/* Primary GPS broadcast panel */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-3 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Live GPS broadcast
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Your coordinates stay inside this browser session and immediately move the selected bus marker on the live map.
            </p>

            <div className="mt-4">
              <label
                htmlFor="driver-bus-select"
                className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400"
              >
                Assigned vehicle
              </label>
              <select
                id="driver-bus-select"
                value={selectedBus?.id ?? ''}
                disabled={isBroadcastingGps}
                onChange={(e) => setSelectedBusId(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm font-medium text-slate-900 disabled:opacity-60 focus:border-slate-400 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
              >
                {buses.map((bus) => {
                  const r = routes.find((rt) => rt.id === bus.routeId);
                  return (
                    <option key={bus.id} value={bus.id}>
                      Route {r?.shortName ?? ''} — Bus {bus.fleetNumber} ({r?.name ?? ''})
                    </option>
                  );
                })}
              </select>
            </div>

            {selectedBus && selectedRoute && (
              <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4 dark:border-slate-800 dark:bg-slate-950">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <span
                      className="flex h-8 w-10 items-center justify-center rounded font-display text-sm font-bold"
                      style={{
                        backgroundColor: selectedRoute.color,
                        color: selectedRoute.textColor,
                      }}
                    >
                      {selectedRoute.shortName}
                    </span>
                    <div>
                      <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                        Bus {selectedBus.fleetNumber}
                      </div>
                      <div className="text-xs text-slate-500 dark:text-slate-400">
                        {formatStatusLabel(selectedBus.status, selectedBus.delayMinutes)} ·{' '}
                        {formatOccupancyLabel(selectedBus.occupancy)}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onViewBusOnMap(selectedBus.id)}
                    className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-800 hover:bg-slate-100 whitespace-nowrap dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100 dark:hover:bg-slate-800"
                  >
                    <MapPin className="h-3.5 w-3.5" />
                    <span>Open map</span>
                  </button>
                </div>

                <dl className="mt-4 grid grid-cols-3 gap-3 border-t border-slate-200 pt-3 text-xs dark:border-slate-800">
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Latitude</dt>
                    <dd className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                      {selectedBus.coords[0].toFixed(5)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Longitude</dt>
                    <dd className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                      {selectedBus.coords[1].toFixed(5)}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-500 dark:text-slate-400">Speed</dt>
                    <dd className="mt-0.5 font-mono font-medium text-slate-900 tabular-nums dark:text-slate-100">
                      {Math.round(selectedBus.speedKmh)} km/h
                    </dd>
                  </div>
                </dl>
                {isBroadcastingGps && userLocation && (
                  <p className="mt-2 font-mono text-[11px] text-emerald-700 tabular-nums dark:text-emerald-400">
                    GPS lock active · Accuracy ±{Math.round(userLocation.accuracyMeters)} m
                  </p>
                )}
              </div>
            )}

            {gpsError && (
              <p className="mt-3 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-xs text-amber-900 dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-200">
                {gpsError}
              </p>
            )}

            <div className="mt-5 flex flex-wrap items-center gap-3">
              {isBroadcastingGps ? (
                <button
                  type="button"
                  onClick={onStopGpsBroadcast}
                  className="inline-flex items-center gap-2 rounded-lg bg-red-600 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-red-700 whitespace-nowrap"
                >
                  <Square className="h-4 w-4" />
                  <span>Stop GPS broadcast</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => selectedBus && onStartGpsBroadcast(selectedBus.id)}
                  className="inline-flex items-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 whitespace-nowrap dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
                >
                  <Radio className="h-4 w-4" />
                  <span>Share live GPS</span>
                </button>
              )}
            </div>

            {/* Quick status & load updates */}
            {selectedBus && (
              <div className="mt-6 space-y-4 border-t border-slate-100 pt-5 dark:border-slate-800">
                <div>
                  <span className="mb-2 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Service status
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { status: 'on-time', label: 'On time', delay: 0 },
                        { status: 'delayed', label: 'Delayed +5m', delay: 5 },
                        { status: 'at-stop', label: 'At stop', delay: 0 },
                        { status: 'out-of-service', label: 'Out of service', delay: 0 },
                      ] as const
                    ).map((opt) => {
                      const active = selectedBus.status === opt.status;
                      return (
                        <button
                          key={opt.status}
                          type="button"
                          onClick={() =>
                            onUpdateBusManual(selectedBus.id, {
                              status: opt.status,
                              delayMinutes: opt.delay,
                            })
                          }
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <span className="mb-2 block text-xs font-medium text-slate-600 dark:text-slate-400">
                    Passenger load
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {(
                      [
                        { level: 'low', label: 'Seats open' },
                        { level: 'moderate', label: 'Standing room' },
                        { level: 'full', label: 'Full' },
                      ] as const
                    ).map((opt) => {
                      const active = selectedBus.occupancy === opt.level;
                      return (
                        <button
                          key={opt.level}
                          type="button"
                          onClick={() =>
                            onUpdateBusManual(selectedBus.id, { occupancy: opt.level })
                          }
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                            active
                              ? 'border-slate-900 bg-slate-900 text-white dark:border-slate-100 dark:bg-slate-100 dark:text-slate-900'
                              : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300 dark:hover:bg-slate-800'
                          }`}
                        >
                          {opt.label}
                        </button>
                      );
                    })}
                  </div>
                </div>

                {!isBroadcastingGps && (
                  <div>
                    <span className="mb-2 block text-xs font-medium text-slate-600 dark:text-slate-400">
                      Test position along route
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateBusManual(selectedBus.id, { progressDelta: -0.06 })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <ArrowLeft className="h-3.5 w-3.5" />
                        <span>Move back</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onUpdateBusManual(selectedBus.id, { progressDelta: 0.06 })
                        }
                        className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200 dark:hover:bg-slate-800"
                      >
                        <span>Move forward</span>
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}
          </section>

          {/* Add new vehicle */}
          <section className="rounded-xl border border-slate-200 bg-white p-6 lg:col-span-2 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="text-base font-semibold text-slate-900 dark:text-slate-50">
              Add live bus
            </h2>
            <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
              Register a new vehicle on any route and start tracking it right away.
            </p>

            <form onSubmit={handleCreateBus} className="mt-4 space-y-4">
              <div>
                <label
                  htmlFor="new-bus-route"
                  className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Route
                </label>
                <select
                  id="new-bus-route"
                  value={newRouteId}
                  onChange={(e) => setNewRouteId(e.target.value)}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 text-sm text-slate-900 focus:border-slate-400 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                >
                  {routes.map((route) => (
                    <option key={route.id} value={route.id}>
                      {route.shortName} — {route.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="new-bus-number"
                  className="mb-1.5 block text-xs font-medium text-slate-600 dark:text-slate-400"
                >
                  Bus number
                </label>
                <input
                  id="new-bus-number"
                  type="text"
                  value={newFleetNumber}
                  onChange={(e) => {
                    setNewFleetNumber(e.target.value);
                    setFormNotice(null);
                  }}
                  placeholder="e.g. 7042"
                  maxLength={10}
                  className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2.5 font-mono text-sm text-slate-900 placeholder:text-slate-400 focus:border-slate-400 focus:outline-none dark:border-slate-700 dark:bg-slate-950 dark:text-slate-100"
                />
              </div>

              <button
                type="submit"
                className="w-full rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-medium text-white transition-colors hover:bg-slate-800 dark:bg-slate-100 dark:text-slate-900 dark:hover:bg-white"
              >
                Add to live map
              </button>

              {formNotice && (
                <p className="text-xs font-medium text-slate-700 dark:text-slate-300">
                  {formNotice}
                </p>
              )}
            </form>
          </section>
        </div>
      </div>
    </div>
  );
}
