import { CONFIG } from '../config';
import { CARGO, HANDLING, type Handling } from '../data/cargo';
import { findStop, stopId, type RoadLayout } from '../world/RoadLayout';
import type { Season } from './Calendar';
import { routeTo, type Place } from './Route';

export interface Job {
  cargo: string;            // display name
  handling: Handling;
  tonnes: number;
  destination: string;      // stop id
  meters: number;           // driving distance when offered
  deadlineSeconds: number;
  pay: number;              // rupees
  express: boolean;
  trailer: boolean;
  overload: number;         // tonnes above what the truck may carry
}

export interface ActiveJob extends Job {
  elapsedSeconds: number;
  fuelCost: number;
  tollCost: number;
  rescueCost: number;
  repairCost: number;
  restCost: number;
  fineCost: number;
  parkingCost: number;
  damage: number;           // percent of truck damage taken with this load aboard
  passed: string[];         // tolls and checkpoints already dealt with
}

export interface OfferContext {
  layout: RoadLayout;
  place: Place;
  heading: 1 | -1;
  level: number;
  capacity: number;         // tonnes the truck may carry
  season: Season;
  random: () => number;
}

const EXPRESS_OFFER = 1;

/** Three ordinary loads and, once unlocked, one that needs a trailer. The second is an express delivery. */
export function createOffers({ layout, place, heading, level, capacity, season, random }: OfferContext): Job[] {
  const { depotHops, minMeters, express, standard, loadingFee, freightPerTonneKm, distanceScale } = CONFIG.jobs;
  const { trailerLevel, trailerPay, trailerTonnes, overloadChance, overloadShare } = CONFIG.career;
  const cargo = CARGO.filter(item => HANDLING[item.handling].level <= level);
  const places = layout.depots(place.meters)
    .map(stop => ({ stop, route: routeTo(layout, place, heading, stop) }))
    .filter(({ route }) => route && route.meters > minMeters)
    .sort((a, b) => a.route!.meters - b.route!.meters);
  const slots = level >= trailerLevel ? [...depotHops, depotHops[1]] : depotHops;

  return slots.flatMap((hops, index) => {
    const [item] = cargo.splice(Math.floor(random() * cargo.length), 1);
    const extraHop = random() < 0.5 ? 0 : 1;
    const target = places[Math.min(places.length - 1, layout.limits ? index % places.length : hops + extraHop)];
    const weight = random(), over = random() < overloadChance;
    if (!item || !target?.route) return [];
    const trailer = index === depotHops.length;
    const limit = capacity + (trailer ? trailerTonnes : 0);
    const ordinary = item.minTonnes + weight * (item.maxTonnes - item.minTonnes) + (trailer ? trailerTonnes : 0);
    const isOver = over && item.handling === 'normal' && index === depotHops.length - 1;
    const tonnes = Math.round(isOver ? limit * (1 + overloadShare) : Math.min(limit, ordinary));
    const isExpress = index === EXPRESS_OFFER;
    const terms = isExpress ? express : standard;
    const distance = target.route.meters;
    const rate = item.payRate * (season.pay[item.id] ?? 1) * (trailer ? trailerPay : 1);
    const slow = HANDLING[item.handling].maxKmh < 60 ? 1.35 : 1;
    return [{
      cargo: item.name,
      handling: item.handling,
      tonnes,
      destination: stopId(target.stop),
      meters: distance,
      deadlineSeconds: Math.round((terms.graceSeconds + distance / (terms.averageKmh / 3.6)) * slow),
      pay: Math.round((loadingFee + tonnes * freightPerTonneKm * rate * distanceScale * distance / 1000) * terms.payRate / 50) * 50,
      express: isExpress,
      trailer,
      overload: Math.max(0, tonnes - limit)
    }];
  });
}

export const destinationName = (layout: RoadLayout, job: Job): string => findStop(layout, job.destination)?.name ?? '';
