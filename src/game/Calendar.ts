import { CONFIG } from '../config';
import { randomSequence } from '../core/Random';
import type { RoadLayout } from '../world/RoadLayout';

export type SeasonId = 'harvest' | 'fog' | 'summer' | 'monsoon' | 'diwali';

export interface Season {
  id: SeasonId;
  name: string;
  news: string;
  fog: number;                       // multiplies the haze
  pay: Record<string, number>;       // cargo ids in demand
}

export const SEASONS: readonly Season[] = [
  { id: 'harvest', name: 'Harvest', news: 'Grain and onion loads pay more', fog: 1, pay: { wheat: 1.35, onions: 1.35 } },
  { id: 'diwali', name: 'Diwali', news: 'Lights are up. Lamps and textiles pay more', fog: 1, pay: { lamps: 1.5, textiles: 1.4, milk: 1.3 } },
  { id: 'fog', name: 'Winter fog', news: 'Visibility is low. Tea pays more', fog: 2.7, pay: { tea: 1.4 } },
  { id: 'summer', name: 'Mango season', news: 'Chilled loads pay more', fog: 0.8, pay: { mangoes: 1.4, milk: 1.25 } },
  { id: 'monsoon', name: 'Monsoon', news: 'Expect rain. Cement and steel pay more', fog: 1.2, pay: { cement: 1.3, steel: 1.3 } }
];

export const dayOf = (clockMinutes: number): number => Math.floor(clockMinutes / 1440);

export const seasonOf = (clockMinutes: number): Season =>
  SEASONS[Math.floor(dayOf(clockMinutes) / CONFIG.calendar.seasonDays) % SEASONS.length];

export const formatClock = (clockMinutes: number): string => {
  const minutes = Math.floor(clockMinutes) % 1440;
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`;
};

/**
 * Road works shut one side of a fork on some days. A branch is closed by its number and the main road beside
 * it by the negative. The stretch holding the destination always stays open.
 */
export function closures(layout: RoadLayout, seed: number, clockMinutes: number, busy: ReadonlySet<number>): Set<number> {
  const closed = new Set<number>();
  for (const { road } of layout.branches) {
    const random = randomSequence(seed + dayOf(clockMinutes) * 977 + road * 31);
    random();
    if (random() > CONFIG.calendar.closureChance) continue;
    const side = random() < 0.5 ? road : -road;
    if (!busy.has(side)) closed.add(side);
  }
  return closed;
}
