import type {
  BusRoute,
  BusStatus,
  BusStop,
  BusVehicle,
  LatLngTuple,
  OccupancyLevel,
  StopArrival,
} from '../types/transit';

const EARTH_RADIUS_KM = 6371;

export function toRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function haversineKm(a: LatLngTuple, b: LatLngTuple): number {
  const dLat = toRad(b[0] - a[0]);
  const dLng = toRad(b[1] - a[1]);
  const lat1 = toRad(a[0]);
  const lat2 = toRad(b[0]);
  const h =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return 2 * EARTH_RADIUS_KM * Math.asin(Math.min(1, Math.sqrt(h)));
}

export function computeBearing(from: LatLngTuple, to: LatLngTuple): number {
  const lat1 = toRad(from[0]);
  const lat2 = toRad(to[0]);
  const dLng = toRad(to[1] - from[1]);
  const y = Math.sin(dLng) * Math.cos(lat2);
  const x =
    Math.cos(lat1) * Math.sin(lat2) -
    Math.sin(lat1) * Math.cos(lat2) * Math.cos(dLng);
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function headingToCompass(deg: number): string {
  const dirs = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
  const idx = Math.round(((deg % 360) + 360) % 360 / 45) % 8;
  return dirs[idx];
}

export function getPolylineLengthKm(path: LatLngTuple[]): number {
  let total = 0;
  for (let i = 1; i < path.length; i += 1) {
    total += haversineKm(path[i - 1], path[i]);
  }
  return total;
}

export function samplePointOnPath(
  path: LatLngTuple[],
  progress: number,
  direction: 1 | -1
): { coords: LatLngTuple; heading: number } {
  const clamped = Math.max(0, Math.min(1, progress));
  const total = getPolylineLengthKm(path);
  if (total === 0 || path.length < 2) {
    return { coords: path[0], heading: 0 };
  }

  const targetDist = clamped * total;
  let accum = 0;

  for (let i = 1; i < path.length; i += 1) {
    const segStart = path[i - 1];
    const segEnd = path[i];
    const segLen = haversineKm(segStart, segEnd);
    if (accum + segLen >= targetDist || i === path.length - 1) {
      const localT = segLen > 0 ? Math.max(0, Math.min(1, (targetDist - accum) / segLen)) : 0;
      const lat = segStart[0] + (segEnd[0] - segStart[0]) * localT;
      const lng = segStart[1] + (segEnd[1] - segStart[1]) * localT;
      const heading =
        direction === 1
          ? computeBearing(segStart, segEnd)
          : computeBearing(segEnd, segStart);
      return { coords: [lat, lng], heading };
    }
    accum += segLen;
  }

  return { coords: path[path.length - 1], heading: 0 };
}

export function getOccupancyLevel(passengers: number, capacity: number): OccupancyLevel {
  const ratio = capacity > 0 ? passengers / capacity : 0;
  if (ratio >= 0.85) return 'full';
  if (ratio >= 0.52) return 'moderate';
  return 'low';
}

export function formatOccupancyLabel(level: OccupancyLevel): string {
  switch (level) {
    case 'low':
      return 'Seats open';
    case 'moderate':
      return 'Standing room';
    case 'full':
      return 'Full';
  }
}

export function formatStatusLabel(status: BusStatus, delayMinutes: number): string {
  switch (status) {
    case 'at-stop':
      return 'At stop';
    case 'delayed':
      return delayMinutes > 0 ? `Delayed +${delayMinutes}m` : 'Delayed';
    case 'out-of-service':
      return 'Out of service';
    case 'on-time':
    default:
      return 'On time';
  }
}

export function getNextStopForBus(
  route: BusRoute,
  progress: number,
  direction: 1 | -1
): { stop: BusStop; distanceFraction: number } {
  const ordered = direction === 1 ? route.stops : [...route.stops].reverse();
  for (const stop of ordered) {
    if (direction === 1 && stop.routeProgress >= progress - 0.004) {
      return {
        stop,
        distanceFraction: Math.max(0, stop.routeProgress - progress),
      };
    }
    if (direction === -1 && stop.routeProgress <= progress + 0.004) {
      return {
        stop,
        distanceFraction: Math.max(0, progress - stop.routeProgress),
      };
    }
  }
  const fallback = ordered[ordered.length - 1];
  return {
    stop: fallback,
    distanceFraction: Math.abs(fallback.routeProgress - progress),
  };
}

export function getUpcomingStopsForBus(
  route: BusRoute,
  bus: BusVehicle,
  limit = 4
): Array<{ stop: BusStop; etaMinutes: number; distanceKm: number }> {
  const ordered = bus.direction === 1 ? route.stops : [...route.stops].reverse();
  const ahead = ordered.filter((s) =>
    bus.direction === 1
      ? s.routeProgress >= bus.progress - 0.005
      : s.routeProgress <= bus.progress + 0.005
  );

  const targets = ahead.length > 0 ? ahead.slice(0, limit) : ordered.slice(-limit);
  return targets.map((stop) => {
    const frac = Math.abs(stop.routeProgress - bus.progress);
    const distKm = frac * route.distanceKm;
    const baseEta = (distKm / 18) * 60; // 18 km/h effective urban average incl. stops
    const etaMinutes = Math.max(
      stop.id === bus.nextStopId && bus.status === 'at-stop' ? 0 : 1,
      Math.round(baseEta + (bus.status === 'delayed' ? bus.delayMinutes * 0.35 : 0))
    );
    return { stop, etaMinutes, distanceKm: Number(distKm.toFixed(1)) };
  });
}

export function formatClockTime(date: Date): string {
  return date.toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
}

export function computeStopArrivals(
  stop: BusStop,
  route: BusRoute,
  buses: BusVehicle[],
  nowMs: number
): StopArrival[] {
  const routeBuses = buses.filter(
    (b) => b.routeId === route.id && b.status !== 'out-of-service'
  );

  const arrivals: StopArrival[] = routeBuses.map((bus) => {
    let fracAway: number;
    if (bus.direction === 1) {
      if (stop.routeProgress >= bus.progress - 0.01) {
        fracAway = Math.max(0, stop.routeProgress - bus.progress);
      } else {
        // Bus will turn around at end and come back
        fracAway = (1 - bus.progress) + (1 - stop.routeProgress);
      }
    } else {
      if (stop.routeProgress <= bus.progress + 0.01) {
        fracAway = Math.max(0, bus.progress - stop.routeProgress);
      } else {
        fracAway = bus.progress + stop.routeProgress;
      }
    }

    const distKm = fracAway * route.distanceKm;
    const travelMin = (distKm / 18) * 60;
    const liveEta = Math.max(0, Math.round(travelMin));
    const scheduledEta = Math.max(0, liveEta - (bus.status === 'delayed' ? bus.delayMinutes : 0));

    const scheduledDate = new Date(nowMs + scheduledEta * 60_000);
    const liveDate = new Date(nowMs + liveEta * 60_000);

    return {
      busId: bus.id,
      fleetNumber: bus.fleetNumber,
      routeId: route.id,
      routeShortName: route.shortName,
      routeName: route.name,
      routeColor: route.color,
      directionLabel:
        bus.direction === 1 ? `To ${route.destination}` : `To ${route.origin}`,
      etaMinutes: liveEta,
      scheduledTime: formatClockTime(scheduledDate),
      liveTime: formatClockTime(liveDate),
      status: liveEta === 0 ? 'at-stop' : bus.status,
      delayMinutes: bus.delayMinutes,
      occupancy: bus.occupancy,
      passengers: bus.passengers,
      capacity: bus.capacity,
      isLiveDriver: bus.isLiveDriver,
    };
  });

  // Add upcoming scheduled headway trips so the departure board always looks full & practical
  const sortedLive = arrivals.sort((a, b) => a.etaMinutes - b.etaMinutes);
  const lastEta = sortedLive.length > 0 ? sortedLive[sortedLive.length - 1].etaMinutes : 2;
  for (let i = 1; i <= 3; i += 1) {
    const futureEta = lastEta + route.headwayMin * i;
    const scheduledDate = new Date(nowMs + futureEta * 60_000);
    sortedLive.push({
      busId: `sched-${route.id}-${i}`,
      fleetNumber: 'Scheduled',
      routeId: route.id,
      routeShortName: route.shortName,
      routeName: route.name,
      routeColor: route.color,
      directionLabel: i % 2 === 1 ? `To ${route.destination}` : `To ${route.origin}`,
      etaMinutes: futureEta,
      scheduledTime: formatClockTime(scheduledDate),
      liveTime: formatClockTime(scheduledDate),
      status: 'on-time',
      delayMinutes: 0,
      occupancy: 'low',
      passengers: 0,
      capacity: 48,
    });
  }

  return sortedLive;
}

export function formatSecondsAgo(timestamp: number, nowMs: number): string {
  const sec = Math.max(0, Math.floor((nowMs - timestamp) / 1000));
  if (sec < 3) return 'Just now';
  if (sec < 60) return `${sec}s ago`;
  const min = Math.floor(sec / 60);
  return `${min}m ago`;
}

export function formatCoordinates(coords: LatLngTuple): string {
  const [lat, lng] = coords;
  const latDir = lat >= 0 ? 'N' : 'S';
  const lngDir = lng >= 0 ? 'E' : 'W';
  return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lng).toFixed(4)}° ${lngDir}`;
}

export function findNearestStop(
  coords: LatLngTuple,
  routes: BusRoute[]
): { stop: BusStop; route: BusRoute; distanceKm: number } | null {
  let best: { stop: BusStop; route: BusRoute; distanceKm: number } | null = null;
  for (const route of routes) {
    for (const stop of route.stops) {
      const distanceKm = haversineKm(coords, stop.coords);
      if (!best || distanceKm < best.distanceKm) {
        best = { stop, route, distanceKm };
      }
    }
  }
  return best;
}

export function findNearestBus(
  coords: LatLngTuple,
  buses: BusVehicle[],
  routes: BusRoute[]
): { bus: BusVehicle; route: BusRoute; distanceKm: number } | null {
  const routeMap = new Map(routes.map((r) => [r.id, r]));
  let best: { bus: BusVehicle; route: BusRoute; distanceKm: number } | null = null;
  for (const bus of buses) {
    if (bus.status === 'out-of-service') continue;
    const route = routeMap.get(bus.routeId);
    if (!route) continue;
    const distanceKm = haversineKm(coords, bus.coords);
    if (!best || distanceKm < best.distanceKm) {
      best = { bus, route, distanceKm };
    }
  }
  return best;
}

