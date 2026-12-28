import { CONFIG } from '../config';
import type { Box } from '../vehicle/Collision';
import { stopMeters, type Stop } from './RoadLayout';
import { shoulderEdge, type RoadProfile } from './RoadProfile';

/** Solid parts of the stop on a chunk. Sizes match RoadStopModels and CorridorModels. */
export function stopObstacles(stop: Stop | null, profile: RoadProfile): Box[] {
  if (!stop) return [];
  const middle = stopMeters(stop.chunk);
  const edge = shoulderEdge(profile);
  const box = (along: number, lateral: number, length: number, width: number): Box =>
    ({ meters: middle + along, lateral, heading: 0, length, width });

  switch (stop.type) {
    case 'toll':
    case 'weigh':
    case 'rto':
      return [-1, 1].flatMap(side => [box(0, side * (edge - 1), 2.4, 1.4), box(0, side * (edge + 0.4), 0.5, 0.5)]);
    case 'depot':
      return [box(0, edge + CONFIG.roadside.depot.setback + 2, 13, 7)];
    case 'fuel': {
      const plot = edge + CONFIG.roadside.fuel.setback;
      return [box(0, plot + 4, 6, 3.4), box(-3.4, plot - 2.6, 0.9, 2.4), box(3.4, plot - 2.6, 0.9, 2.4)];
    }
    default:
      return [];
  }
}
