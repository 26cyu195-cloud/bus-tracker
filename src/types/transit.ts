export type LatLngTuple = [number, number];

export type BusStatus = 'on-time' | 'delayed' | 'at-stop' | 'out-of-service';

export type OccupancyLevel = 'low' | 'moderate' | 'full';

export type AppView = 'map' | 'routes' | 'timetable' | 'driver';

export type MapTheme = 'light' | 'dark';

export interface BusStop {
  id: string;
  name: string;
  code: string;
  coords: LatLngTuple;
  /** Fraction [0, 1] along route polyline */
  routeProgress: number;
  amenities?: string[];
}

export interface BusRoute {
  id: string;
  shortName: string;
  name: string;
  origin: string;
  destination: string;
  color: string;
  textColor: string;
  headwayMin: number;
  operatingHours: string;
  distanceKm: number;
  avgDurationMin: number;
  path: LatLngTuple[];
  stops: BusStop[];
}

export interface BusVehicle {
  id: string;
  fleetNumber: string;
  routeId: string;
  coords: LatLngTuple;
  heading: number;
  speedKmh: number;
  status: BusStatus;
  delayMinutes: number;
  occupancy: OccupancyLevel;
  passengers: number;
  capacity: number;
  /** Normalized progress along route path [0, 1] */
  progress: number;
  /** 1 = outbound (start -> end), -1 = inbound (end -> start) */
  direction: 1 | -1;
  nextStopId: string;
  etaToNextStopMin: number;
  dwellSecondsRemaining: number;
  lastUpdatedAt: number;
  driverName?: string;
  isLiveDriver?: boolean;
  gpsAccuracyMeters?: number;
}

export interface UserLocation {
  coords: LatLngTuple;
  accuracyMeters: number;
  heading: number | null;
  speedKmh: number | null;
  updatedAt: number;
}

export interface StopArrival {
  busId: string;
  fleetNumber: string;
  routeId: string;
  routeShortName: string;
  routeName: string;
  routeColor: string;
  directionLabel: string;
  etaMinutes: number;
  scheduledTime: string;
  liveTime: string;
  status: BusStatus;
  delayMinutes: number;
  occupancy: OccupancyLevel;
  passengers: number;
  capacity: number;
  isLiveDriver?: boolean;
}
