import { CONFIG } from '../config';
import type { Route } from '../game/Route';
import { MAIN, stopMeters, type Stop } from '../world/RoadLayout';
import type { RoadSource } from '../world/RoadSource';
import { setText } from './dom';
import { t } from './Language';

interface MapState {
  meters: number;
  road: number;
  route: Route | null;
  destination: Stop | null;
  closed: ReadonlySet<number>;
}

const COLORS: Record<Stop['type'], string> = {
  depot: '#ffd45e', fuel: '#6fd08c', toll: '#7db7ff', weigh: '#d9a6ff', rto: '#d9a6ff', crossing: '#ff9a7a'
};

/** Small GPS view and full map of a hand-drawn road. */
export class RouteMap {
  public readonly dialog = document.querySelector<HTMLDialogElement>('#route-dialog')!;
  private readonly full = document.querySelector<HTMLCanvasElement>('#route-map')!;
  private readonly small = document.querySelector<HTMLCanvasElement>('#gps-map')!;
  private readonly turn = document.getElementById('gps-turn')!;
  private readonly summary = document.getElementById('route-summary')!;
  private readonly lines = new Map<number, { x: number; y: number }[]>();
  private readonly first: number;
  private wait = 0;

  constructor(private readonly source: RoadSource, open: () => void) {
    const [first, last] = source.limits!;
    this.first = first;
    const trace = (road: number, from: number, to: number) => {
      const points: { x: number; y: number }[] = [];
      // Map north is up, so the route runs from the coast at top left to Pune at lower right.
      for (let chunk = from; chunk <= to; chunk++) {
        const { x, z } = source.getChunkControlPoints(chunk, road)[2];
        points.push({ x: z, y: -x });
      }
      this.lines.set(road, points);
    };
    trace(MAIN, first, last);
    for (const { road, from, to } of source.branches) trace(road, from, to);
    const button = document.getElementById('btn-map')!;
    button.hidden = false;
    button.addEventListener('click', () => {
      button.blur();
      open();
    });
    document.getElementById('btn-map-close')!.addEventListener('click', () => this.dialog.close());
  }

  private at(road: number, meters: number): { x: number; y: number } {
    const line = this.lines.get(road)!;
    const start = road === MAIN ? this.first : this.source.branches.find(branch => branch.road === road)!.from;
    const position = Math.max(0, Math.min(line.length - 1.001, meters / CONFIG.road.chunkLength - start));
    const a = line[Math.floor(position)], b = line[Math.floor(position) + 1], u = position % 1;
    return { x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u };
  }

  private draw(canvas: HTMLCanvasElement, state: MapState, metersAcross: number | null): void {
    const ctx = canvas.getContext('2d')!;
    const { width, height } = canvas;
    const truck = this.at(state.road, state.meters);
    const all = [...this.lines.values()].flat();
    const range = (values: number[]) => [Math.min(...values), Math.max(...values)];
    const [left, right] = range(all.map(point => point.x)), [top, bottom] = range(all.map(point => point.y));
    // The full map stretches the narrow direction so that the bends and branches can be read.
    const margin = 70;
    const scaleX = metersAcross ? width / metersAcross : (width - margin * 2) / (right - left);
    const scaleY = metersAcross ? scaleX : (height - margin * 2.6) / (bottom - top);
    const center = metersAcross ? truck : { x: (left + right) / 2, y: (top + bottom) / 2 };
    const place = ({ x, y }: { x: number; y: number }): [number, number] =>
      [width / 2 + (x - center.x) * scaleX, height / 2 + (y - center.y) * scaleY];
    ctx.fillStyle = '#1c211d';
    ctx.fillRect(0, 0, width, height);
    ctx.lineCap = ctx.lineJoin = 'round';
    const stroke = (points: { x: number; y: number }[], color: string, line: number, dash: number[] = []) => {
      ctx.strokeStyle = color;
      ctx.lineWidth = line;
      ctx.setLineDash(dash);
      ctx.beginPath();
      for (const point of points) ctx.lineTo(...place(point));
      ctx.stroke();
      ctx.setLineDash([]);
    };
    const thick = metersAcross ? 11 : 9;
    for (const [road, points] of this.lines) stroke(points, road === MAIN ? '#7c857d' : '#59615a', thick);
    for (const { road, from, to } of this.source.branches) {
      if (state.closed.has(road)) stroke(this.lines.get(road)!, '#d8442e', thick, [6, 18]);
      if (state.closed.has(-road)) stroke(this.lines.get(MAIN)!.slice(from - this.first, to - this.first + 1), '#d8442e', thick, [6, 18]);
    }
    if (state.destination && state.route) {
      const end = stopMeters(state.destination.chunk);
      const low = Math.min(state.meters, end), high = Math.max(state.meters, end);
      const points = [];
      for (let meters = low; meters <= high; meters += 55) {
        const branch = this.source.branches.find(({ from, to }) =>
          meters >= from * CONFIG.road.chunkLength && meters < to * CONFIG.road.chunkLength);
        points.push(this.at(branch && state.route.branches.has(branch.road) ? branch.road : MAIN, meters));
      }
      stroke(points, '#4fc3ff', thick * 0.55);
    }

    const [first, last] = this.source.limits!;
    let labels = 0;
    ctx.textAlign = 'center';
    for (let chunk = first; chunk <= last; chunk++) {
      for (const road of this.lines.keys()) {
        const stop = this.source.stopOn(chunk, road);
        if (!stop) continue;
        const [x, y] = place(this.at(road, stopMeters(chunk)));
        const goal = stop === state.destination;
        ctx.fillStyle = COLORS[stop.type];
        ctx.beginPath();
        ctx.arc(x, y, goal ? 13 : stop.type === 'depot' ? 10 : 7, 0, Math.PI * 2);
        ctx.fill();
        if (metersAcross) continue;
        ctx.font = `${stop.type === 'depot' ? 'bold 21' : '16'}px Outfit, sans-serif`;
        ctx.fillStyle = stop.type === 'depot' ? '#ffffff' : '#aeb6ae';
        const above = stop.type === 'depot' || road !== MAIN;
        ctx.fillText(t(stop.name), Math.max(90, Math.min(width - 90, x)), y + (above ? -22 : 30 + (labels++ % 2) * 20));
      }
    }
    const [x, y] = place(truck);
    ctx.fillStyle = '#ffffff';
    ctx.strokeStyle = '#d8442e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.arc(x, y, 11, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }

  public update(state: MapState, delta: number): void {
    this.wait -= delta;
    if (this.wait > 0) return;
    this.wait = 0.4;
    this.draw(this.small, state, 2600);
    setText(this.turn, this.instruction(state) || t('Route map'));
  }

  private instruction({ route }: MapState): string {
    if (!route) return '';
    if (route.mustTurnRound) return t('Turn around when you can stop (F)');
    const next = route.turns[0];
    if (!next || next.meters > 900) return '';
    const name = this.source.branches.find(({ road }) => road === next.branch)!.name;
    const left = route.heading > 0;
    const distance = Math.round(next.meters / 50) * 50;
    return next.take
      ? t(left ? 'In {distance} m keep left for {road}' : 'In {distance} m keep right for {road}', { distance, road: t(name) })
      : t('In {distance} m stay on {road}', { distance, road: this.source.routeName });
  }

  public show(state: MapState): void {
    this.draw(this.full, state, null);
    const shut = [...state.closed].map(key => key > 0
      ? t(this.source.branches.find(({ road }) => road === key)!.name)
      : t('{road} beside {branch}', { road: this.source.routeName, branch: t(this.source.branches.find(({ road }) => road === -key)!.name) }));
    this.summary.textContent = [
      state.route && state.destination
        ? t('{distance} km to {place}.', { distance: (state.route.meters / 1000).toFixed(1), place: t(state.destination.name) })
        : t('Take a load to see a route.'),
      shut.length ? t('Closed for road works today: {roads}.', { roads: shut.join(', ') }) : ''
    ].filter(Boolean).join(' ');
  }
}
