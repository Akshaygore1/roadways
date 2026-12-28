import { CONFIG } from '../config';
import { DEPOTS } from '../data/cargo';
import type { Stop } from './RoadLayout';

const TYPES = ['depot', 'fuel', 'toll'] as const;
const modulo = (value: number, size: number): number => ((value % size) + size) % size;

const onPhase = (type: 'dhaba' | 'chai' | typeof TYPES[number], chunk: number): boolean => {
  const { chunkInterval, chunkPhase } = CONFIG.roadside[type];
  return modulo(chunk, chunkInterval) === chunkPhase;
};

/** Stops repeat at fixed intervals along the endless road. */
export function endlessStop(chunk: number): Stop | null {
  const type = TYPES.find(candidate => onPhase(candidate, chunk));
  if (!type) return null;
  const names = {
    depot: DEPOTS[modulo(Math.floor(chunk / CONFIG.roadside.depot.chunkInterval), DEPOTS.length)],
    fuel: 'Desi Diesel',
    toll: 'Toll plaza'
  };
  return { type, name: names[type], road: 0, chunk };
}

export const endlessBusiness = (chunk: number): 'dhaba' | 'chai' | 'depot' | 'fuel' | null =>
  (['dhaba', 'chai', 'depot', 'fuel'] as const).find(type => onPhase(type, chunk)) ?? null;
