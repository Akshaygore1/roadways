import { CONFIG } from '../config';
import { MAIN, stopMeters, type RoadLayout, type Stop } from '../world/RoadLayout';

export interface Place { road: number; meters: number }

export interface Route {
  meters: number;                 // left to drive
  heading: 1 | -1;                // way to face now
  branches: ReadonlySet<number>;  // branches to take
  turns: { meters: number; branch: number; take: boolean }[];   // forks still ahead, nearest first
  mustTurnRound: boolean;
}

const TURN_ROUND_METERS = 400;

/**
 * Shortest open route between two places (Dijkstra over junctions). States are a junction and the way the
 * truck faces, because it can only join a road in the direction it is already travelling.
 */
export function planRoute(
  layout: RoadLayout, from: Place, heading: 1 | -1, to: Place, closed: ReadonlySet<number> = new Set()
): Route | null {
  const { chunkLength } = CONFIG.road;
  interface Piece { road: number; start: number; end: number; closedKey: number }
  // Closing the main road beside a branch is written as the negative of that branch.
  const pieces: Piece[] = [];
  let at = -Infinity;
  for (const { road, from: start, to: end } of layout.branches) {
    const a = start * chunkLength, b = end * chunkLength;
    pieces.push({ road: MAIN, start: at, end: a, closedKey: NaN });
    pieces.push({ road: MAIN, start: a, end: b, closedKey: -road }, { road, start: a, end: b, closedKey: road });
    at = b;
  }
  pieces.push({ road: MAIN, start: at, end: Infinity, closedKey: NaN });

  const pieceOf = ({ road, meters }: Place) => pieces.find(piece => piece.road === road && meters >= piece.start && meters < piece.end);
  const origin = pieceOf(from), target = pieceOf(to);
  if (!origin || !target) return null;

  interface Step { cost: number; piece: Piece; meters: number; heading: 1 | -1; path: { piece: Piece; turned: boolean }[] }
  const queue: Step[] = [{ cost: 0, piece: origin, meters: from.meters, heading, path: [{ piece: origin, turned: false }] }];
  const done = new Set<string>();
  while (queue.length > 0) {
    queue.sort((a, b) => b.cost - a.cost);
    const step = queue.pop()!;
    const key = `${pieces.indexOf(step.piece)}|${step.heading}|${step.meters}`;
    if (done.has(key)) continue;
    done.add(key);
    if (step.piece === target && step.meters === to.meters) {
      const facing = step.path[1]?.turned ? -heading as 1 | -1 : heading;
      const branches = new Set(step.path.map(entry => entry.piece.road).filter(road => road !== MAIN));
      const turns = step.path.slice(1).filter(entry => !entry.turned && !Number.isNaN(entry.piece.closedKey)).map(({ piece }) => ({
        meters: Math.min(Math.abs(piece.start - from.meters), Math.abs(piece.end - from.meters)),
        branch: Math.abs(piece.closedKey), take: piece.road !== MAIN
      }));
      return { meters: step.cost, heading: facing, branches, turns, mustTurnRound: facing !== heading };
    }
    const next = (cost: number, piece: Piece, meters: number, way: 1 | -1, turned = false) =>
      queue.push({ cost: step.cost + cost, piece, meters, heading: way, path: [...step.path, { piece, turned }] });
    if (step.piece === target && step.heading * (to.meters - step.meters) > 0) {
      next(Math.abs(to.meters - step.meters), step.piece, to.meters, step.heading);
    }
    const last = step.path[step.path.length - 1];
    if (!last.turned) next(TURN_ROUND_METERS, step.piece, step.meters, -step.heading as 1 | -1, true);
    const edge = step.heading > 0 ? step.piece.end : step.piece.start;
    if (!Number.isFinite(edge)) continue;
    for (const piece of pieces) {
      if (piece === step.piece || closed.has(piece.closedKey)) continue;
      if ((step.heading > 0 ? piece.start : piece.end) !== edge) continue;
      // Small preference for the wider main road.
      next(Math.abs(edge - step.meters) + (piece.road === MAIN ? 0 : 30), piece, edge, step.heading);
    }
  }
  return null;
}

export const routeTo = (
  layout: RoadLayout, from: Place, heading: 1 | -1, stop: Stop, closed?: ReadonlySet<number>
): Route | null => planRoute(layout, from, heading, { road: stop.road, meters: stopMeters(stop.chunk) }, closed);
