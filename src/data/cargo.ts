export type Handling = 'normal' | 'fragile' | 'cold' | 'hazardous' | 'oversize';

export interface Cargo {
  id: string;
  name: string;
  minTonnes: number;
  maxTonnes: number;
  payRate: number;   // multiplies the base freight rate
  handling: Handling;
}

/** What each kind of load asks of the driver, and the level that unlocks it. */
export const HANDLING: Record<Handling, { level: number; note: string; damageRate: number; lateRate: number; maxKmh: number }> = {
  normal: { level: 1, note: '', damageRate: 1, lateRate: 1, maxKmh: Infinity },
  fragile: { level: 2, note: 'Fragile: knocks cost three times as much', damageRate: 3, lateRate: 1, maxKmh: Infinity },
  cold: { level: 3, note: 'Refrigerated: lateness costs three times as much', damageRate: 1, lateRate: 3, maxKmh: Infinity },
  hazardous: { level: 4, note: 'Hazardous: keep under 60 km/h', damageRate: 3, lateRate: 1, maxKmh: 60 },
  oversize: { level: 5, note: 'Oversize: keep under 50 km/h', damageRate: 2, lateRate: 1, maxKmh: 50 }
};

export const CARGO: readonly Cargo[] = [
  { id: 'wheat', name: 'Wheat sacks', minTonnes: 18, maxTonnes: 28, payRate: 1, handling: 'normal' },
  { id: 'onions', name: 'Nashik onions', minTonnes: 14, maxTonnes: 24, payRate: 1.1, handling: 'normal' },
  { id: 'cement', name: 'Cement bags', minTonnes: 22, maxTonnes: 30, payRate: 0.95, handling: 'normal' },
  { id: 'steel', name: 'Steel coils', minTonnes: 24, maxTonnes: 30, payRate: 1.05, handling: 'normal' },
  { id: 'textiles', name: 'Cotton textiles', minTonnes: 8, maxTonnes: 16, payRate: 1.6, handling: 'normal' },
  { id: 'tea', name: 'Tea chests', minTonnes: 9, maxTonnes: 15, payRate: 1.7, handling: 'normal' },
  { id: 'tiles', name: 'Ceramic tiles', minTonnes: 18, maxTonnes: 27, payRate: 1.4, handling: 'fragile' },
  { id: 'lamps', name: 'Glass lamps', minTonnes: 6, maxTonnes: 11, payRate: 2.6, handling: 'fragile' },
  { id: 'mangoes', name: 'Alphonso mangoes', minTonnes: 8, maxTonnes: 14, payRate: 2.4, handling: 'cold' },
  { id: 'milk', name: 'Chilled milk', minTonnes: 14, maxTonnes: 20, payRate: 1.8, handling: 'cold' },
  { id: 'lpg', name: 'Gas cylinders', minTonnes: 12, maxTonnes: 18, payRate: 2.3, handling: 'hazardous' },
  { id: 'acid', name: 'Industrial acid', minTonnes: 16, maxTonnes: 24, payRate: 2, handling: 'hazardous' },
  { id: 'turbine', name: 'Turbine casing', minTonnes: 24, maxTonnes: 30, payRate: 2.3, handling: 'oversize' }
];

export const DEPOTS: readonly string[] = [
  'Shree Ganesh Traders',
  'Annapurna Grain Depot',
  'Deccan Freight Yard',
  'Sahyadri Warehouse',
  'Laxmi Market Yard',
  'Navjeevan Godown',
  'Konkan Cargo Hub'
];
