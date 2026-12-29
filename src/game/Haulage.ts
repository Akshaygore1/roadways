import { CONFIG } from '../config';
import { randomSequence } from '../core/Random';
import { HANDLING } from '../data/cargo';
import { findStop, roadAt, stopId, stopMeters, type RoadLayout, type Stop } from '../world/RoadLayout';
import { seasonOf } from './Calendar';
import type { Career } from './Career';
import { createOffers, type ActiveJob, type Job } from './Jobs';
import type { Place } from './Route';
import type { SaveData } from './SaveGame';

export interface TripResult {
  job: ActiveJob;
  latePenalty: number;
  damagePenalty: number;
  profit: number;
  xp: number;
  levelUp: number | null;
}

/** Something that happened on the road and has to be explained to the driver. */
export interface Notice {
  text: string;
  values: Record<string, string | number>;
  cost: number;
}

/** Job, fuel and money rules. Fuel, tolls and fines only apply while carrying a load. */
export class Haulage {
  private lastMeters: number;
  private speeding = 0;
  private fined = false;
  private slowed = 0;

  constructor(private readonly save: SaveData, private readonly layout: RoadLayout, private readonly career: Career) {
    this.lastMeters = save.positions[save.mode].meters;
  }

  public get job(): ActiveJob | null {
    return this.save.job;
  }

  public get destination(): Stop | null {
    return this.job && findStop(this.layout, this.job.destination);
  }

  public get money(): number {
    return this.save.money;
  }

  public get fuel(): number {
    return this.save.fuel;
  }

  public get outOfFuel(): boolean {
    return !!this.job && this.fuel <= 0;
  }

  /** The same loads stay on the board until one is finished or cancelled. */
  public offers(place: Place, heading: 1 | -1): Job[] {
    return createOffers({
      layout: this.layout, place, heading, level: this.career.level, capacity: this.career.truck.capacity,
      season: seasonOf(this.save.clock), random: randomSequence(this.save.seed + this.save.jobsTaken * 7919)
    });
  }

  public accept(job: Job, meters: number): void {
    this.lastMeters = meters;
    this.speeding = 0;
    this.slowed = 0;
    this.fined = false;
    this.save.jobsTaken++;
    this.save.job = {
      ...job, elapsedSeconds: 0, fuelCost: 0, tollCost: 0, rescueCost: 0, repairCost: 0, restCost: 0, fineCost: 0, parkingCost: 0,
      damage: 0, passed: []
    };
  }

  public cancel(): void {
    this.save.money -= CONFIG.jobs.cancelFee;
    this.save.job = null;
  }

  /** The truck was moved without driving. */
  public relocate(meters: number): void {
    this.lastMeters = meters;
  }

  private charge(amount: number, kind: 'tollCost' | 'fineCost'): void {
    this.save.money -= amount;
    if (this.job) this.job[kind] += amount;
  }

  /** Advances the trip and reports tolls, checks and fines as they happen. */
  public update(meters: number, road: number, speedKmh: number, limitKmh: number, seconds: number): Notice[] {
    const from = Math.min(this.lastMeters, meters);
    const to = Math.max(this.lastMeters, meters);
    this.lastMeters = meters;
    const { job } = this;
    if (!job) return [];

    job.elapsedSeconds += seconds;
    const { emptyKmPerLitre, kmPerLitreLostPerTonne } = CONFIG.fuel;
    const mileage = emptyKmPerLitre - job.tonnes * kmPerLitreLostPerTonne;
    const litres = speedKmh / 3600 * seconds * CONFIG.jobs.distanceScale / mileage;
    this.save.fuel = Math.max(0, this.save.fuel - litres);

    const notices = this.checkSpeed(job, speedKmh, limitKmh, seconds);
    const { chunkLength } = CONFIG.road;
    for (let chunk = Math.floor(from / chunkLength); chunk <= Math.floor(to / chunkLength); chunk++) {
      const at = stopMeters(chunk);
      if (at < from || at >= to) continue;
      const stop = this.layout.stopOn(chunk, roadAt(this.layout, at, road));
      if (!stop || job.passed.includes(stopId(stop))) continue;
      const notice = stop.type === 'toll' ? this.payToll(job)
        : stop.type === 'weigh' || stop.type === 'rto' ? this.inspect(stop, job, speedKmh) : null;
      if (!notice) continue;
      job.passed.push(stopId(stop));
      notices.push(notice);
    }
    return notices;
  }

  /** One fine for each spell of speeding. A new spell starts only after a steady return to the limit. */
  private checkSpeed(job: ActiveJob, speedKmh: number, limitKmh: number, seconds: number): Notice[] {
    const { speeding, toleranceKmh, speedingSeconds, settleSeconds } = CONFIG.fines;
    const limit = Math.min(limitKmh, HANDLING[job.handling].maxKmh);
    if (speedKmh > limit + toleranceKmh) {
      this.slowed = 0;
      this.speeding += seconds;
    } else {
      this.speeding = 0;
      this.slowed += seconds;
      if (this.slowed > settleSeconds) this.fined = false;
    }
    if (this.fined || this.speeding < speedingSeconds) return [];
    this.fined = true;
    this.charge(speeding, 'fineCost');
    return [{ text: 'Speeding: {speed} km/h in a {limit} zone. Fine {cost}', values: { speed: Math.round(speedKmh), limit }, cost: speeding }];
  }

  /** Overloaded trucks pay double, or four times beyond 40 percent. */
  private payToll(job: ActiveJob): Notice {
    const over = job.overload / Math.max(1, job.tonnes - job.overload);
    const rate = over > 0.4 ? 4 : over > 0.1 ? 2 : 1;
    const cost = CONFIG.jobs.toll * rate;
    this.charge(cost, 'tollCost');
    return { text: rate > 1 ? 'FASTag toll paid: {cost} (overloaded, {rate}x)' : 'FASTag toll paid: {cost}', values: { rate }, cost };
  }

  /** Weighbridges look at the load. RTO officers also look at the truck and the driver. */
  private inspect(stop: Stop, job: ActiveJob, speedKmh: number): Notice {
    const { skippedCheck, overloadPerTonne, unfitTruck, tiredDriver, unfitDamage } = CONFIG.fines;
    const fine = (text: string, cost: number, values: Record<string, string | number> = {}): Notice => {
      this.charge(cost, 'fineCost');
      return { text, values, cost };
    };
    if (speedKmh > CONFIG.checkpoints.speedKmh + 8) return fine('You drove past the check without slowing. Fine {cost}', skippedCheck);
    if (job.overload > 0) {
      return fine('Overloaded by {tonnes} t. Fine {cost}', Math.round(job.overload * overloadPerTonne), { tonnes: Math.round(job.overload) });
    }
    if (stop.type === 'rto' && this.damage > unfitDamage) return fine('Truck not roadworthy. Fine {cost}', unfitTruck);
    if (stop.type === 'rto' && this.save.fatigue > CONFIG.fatigue.urgentAt) return fine('Driver too tired. Fine {cost}', tiredDriver);
    return { text: stop.type === 'weigh' ? 'Weight checked: {tonnes} t. All clear' : 'Papers checked. All clear', values: { tonnes: job.tonnes }, cost: 0 };
  }

  /** Cost of the fuel a pump would sell now, limited by the tank and the balance. */
  public get refuelCost(): number {
    const fullTank = (this.career.truck.tankLitres - this.fuel) * CONFIG.fuel.pricePerLitre;
    return Math.round(Math.max(0, Math.min(fullTank, this.money)));
  }

  public refuel(): void {
    const cost = this.refuelCost;
    this.save.fuel = Math.min(this.career.truck.tankLitres, this.fuel + cost / CONFIG.fuel.pricePerLitre);
    this.save.money -= cost;
    if (this.job) this.job.fuelCost += cost;
  }

  /** Always available, even on credit, so an empty tank never ends the game. */
  public rescue(): void {
    if (!this.job) return;
    this.save.fuel += CONFIG.fuel.rescueLitres;
    this.save.money -= CONFIG.fuel.rescueCost;
    this.job.rescueCost += CONFIG.fuel.rescueCost;
  }

  public get damage(): number {
    return this.save.damage;
  }

  /** Turns a hit into damage and returns the percentage added. */
  public crash(severityKmh: number): number {
    const { harmlessKmh, damagePerKmh } = CONFIG.collision;
    const added = Math.min(100 - this.damage, Math.max(0, severityKmh - harmlessKmh) * damagePerKmh);
    this.save.damage += added;
    if (this.job) this.job.damage += added;
    return added;
  }

  /** Cost of the repairs the balance can cover now. */
  public get repairCost(): number {
    return Math.round(Math.max(0, Math.min(this.damage * CONFIG.collision.repairCostPerPercent, this.money)));
  }

  public repair(): void {
    const cost = this.repairCost;
    this.save.damage = Math.max(0, this.damage - cost / CONFIG.collision.repairCostPerPercent);
    if (this.save.damage < 0.5) this.save.damage = 0;
    this.save.money -= cost;
    if (this.job) this.job.repairCost += cost;
  }

  public isAtDestination(stop: Stop | null): boolean {
    return !!stop && stop.type === 'depot' && this.job?.destination === stopId(stop);
  }

  /** `parked` is false when the yard had to put the truck in the bay. */
  public deliver(parked = true): TripResult {
    const job = this.job!;
    const { damageRate, lateRate } = HANDLING[job.handling];
    const minutesLate = Math.max(0, job.elapsedSeconds - job.deadlineSeconds) / 60;
    const { latePenaltyPerMinute, maxLatePenalty } = CONFIG.jobs;
    const latePenalty = Math.round(job.pay * Math.min(maxLatePenalty, minutesLate * latePenaltyPerMinute * lateRate));
    const damagePenalty = Math.round(job.pay * Math.min(CONFIG.collision.maxCargoPenalty, job.damage * damageRate / 100));
    if (!parked) job.parkingCost = Math.round(job.pay * CONFIG.parking.skipCut);
    const earned = job.pay - latePenalty - damagePenalty - job.parkingCost;
    this.save.money += earned;
    this.save.job = null;
    const { xp, levelUp } = this.career.delivered(job, latePenalty === 0);
    return {
      job, latePenalty, damagePenalty, xp, levelUp,
      profit: earned - job.fuelCost - job.tollCost - job.rescueCost - job.repairCost - job.restCost - job.fineCost
    };
  }
}
