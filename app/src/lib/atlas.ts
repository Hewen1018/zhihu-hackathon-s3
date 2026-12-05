export type MapPlace = {
  id: string;
  name: string;
  location: string;
  address: string;
  type: string;
  meanKm?: number;
};
export type Atlas = {
  stops: (MapPlace | null)[];
  terrain: MapPlace[];
  hotels: MapPlace[];
  booked: MapPlace | null;
  center?: string;
  hotelAnchorCount: number;
};
export type JourneyLeg = {
  mode: string;
  minutes: number;
  walk: number;
  cost: number;
  leave: string;
  arrival: string;
  buffer: number;
  from: string;
  to: string;
  paths: string[];
};
