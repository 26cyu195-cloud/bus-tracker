import type { LatLngTuple } from '../types/transit';

export interface MapPlaceLabel {
  id: string;
  name: string;
  coords: LatLngTuple;
  kind: 'neighborhood' | 'landmark' | 'street';
  minZoom?: number;
}

export const MAP_PLACE_LABELS: MapPlaceLabel[] = [
  // Major neighborhoods & districts
  { id: 'nb-fidi', name: 'Financial District', coords: [37.7946, -122.3999], kind: 'neighborhood' },
  { id: 'nb-northbeach', name: 'North Beach', coords: [37.8005, -122.4091], kind: 'neighborhood' },
  { id: 'nb-chinatown', name: 'Chinatown', coords: [37.7941, -122.4078], kind: 'neighborhood' },
  { id: 'nb-union', name: 'Union Square', coords: [37.7879, -122.4074], kind: 'neighborhood' },
  { id: 'nb-tenderloin', name: 'Tenderloin', coords: [37.7847, -122.4145], kind: 'neighborhood' },
  { id: 'nb-civic', name: 'Civic Center', coords: [37.7793, -122.4192], kind: 'neighborhood' },
  { id: 'nb-soma', name: 'SoMa', coords: [37.7785, -122.4056], kind: 'neighborhood' },
  { id: 'nb-missionbay', name: 'Mission Bay', coords: [37.7707, -122.3910], kind: 'neighborhood' },
  { id: 'nb-dogpatch', name: 'Dogpatch', coords: [37.7595, -122.3880], kind: 'neighborhood' },
  { id: 'nb-potrero', name: 'Potrero Hill', coords: [37.7605, -122.4009], kind: 'neighborhood' },
  { id: 'nb-mission', name: 'Mission District', coords: [37.7599, -122.4148], kind: 'neighborhood' },
  { id: 'nb-castro', name: 'The Castro', coords: [37.7609, -122.4350], kind: 'neighborhood' },
  { id: 'nb-hayes', name: 'Hayes Valley', coords: [37.7764, -122.4242], kind: 'neighborhood' },
  { id: 'nb-western', name: 'Western Addition', coords: [37.7819, -122.4342], kind: 'neighborhood' },
  { id: 'nb-pac', name: 'Pacific Heights', coords: [37.7925, -122.4382], kind: 'neighborhood' },
  { id: 'nb-richmond', name: 'Inner Richmond', coords: [37.7785, -122.4635], kind: 'neighborhood' },
  { id: 'nb-bernal', name: 'Bernal Heights', coords: [37.7396, -122.4150], kind: 'neighborhood' },
  { id: 'nb-glen', name: 'Glen Park', coords: [37.7340, -122.4330], kind: 'neighborhood' },
  { id: 'nb-wharf', name: "Fisherman's Wharf", coords: [37.8080, -122.4177], kind: 'neighborhood' },

  // Major landmarks & transit hubs
  { id: 'lm-ferry', name: 'Ferry Building', coords: [37.7955, -122.3937], kind: 'landmark', minZoom: 12 },
  { id: 'lm-pier39', name: 'Pier 39', coords: [37.8087, -122.4098], kind: 'landmark', minZoom: 13 },
  { id: 'lm-salesforce', name: 'Salesforce Plaza', coords: [37.7897, -122.3962], kind: 'landmark', minZoom: 13 },
  { id: 'lm-cityhall', name: 'City Hall', coords: [37.7793, -122.4192], kind: 'landmark', minZoom: 14 },
  { id: 'lm-oracle', name: 'Oracle Park', coords: [37.7786, -122.3893], kind: 'landmark', minZoom: 13 },
  { id: 'lm-chase', name: 'Chase Center', coords: [37.7680, -122.3877], kind: 'landmark', minZoom: 13 },
  { id: 'lm-caltrain', name: 'Caltrain Depot', coords: [37.7764, -122.3943], kind: 'landmark', minZoom: 13 },
  { id: 'lm-aquatic', name: 'Aquatic Park', coords: [37.8065, -122.4230], kind: 'landmark', minZoom: 13 },
  { id: 'lm-presidio', name: 'Park Presidio', coords: [37.7800, -122.4720], kind: 'landmark', minZoom: 13 },
  { id: 'lm-dolores', name: 'Dolores Park', coords: [37.7596, -122.4269], kind: 'landmark', minZoom: 13 },

  // Major streets / avenues
  { id: 'st-market', name: 'Market St', coords: [37.7745, -122.4202], kind: 'street', minZoom: 14 },
  { id: 'st-geary', name: 'Geary Blvd', coords: [37.7834, -122.4375], kind: 'street', minZoom: 14 },
  { id: 'st-mission', name: 'Mission St', coords: [37.7580, -122.4191], kind: 'street', minZoom: 14 },
  { id: 'st-embarcadero', name: 'The Embarcadero', coords: [37.8018, -122.3988], kind: 'street', minZoom: 14 },
  { id: 'st-vanness', name: 'Van Ness Ave', coords: [37.7815, -122.4210], kind: 'street', minZoom: 14 },
];
