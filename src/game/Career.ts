import { CONFIG } from '../config';
import {
  ART, DRIVER_NAMES, MAX_UPGRADE, TRUCKS, UPGRADES, UPGRADE_PRICE_GROWTH, type ArtItem, type ArtKind, type Truck, type UpgradeId
} from '../data/fleet';
import { dayOf, seasonOf } from './Calendar';
import type { Notice } from './Haulage';
import type { ActiveJob } from './Jobs';
import { newTruck, type OwnedTruck, type SaveData } from './SaveGame';

/** Trucks, loans, hired drivers, tiredness and driver level. */
export class Career {
  constructor(private readonly save: SaveData) {}

  /** Level 2 needs one step of experience, level 3 two more, and so on. */
  public get level(): number {
    return Math.floor((1 + Math.sqrt(1 + 8 * this.save.xp / CONFIG.career.levelStep)) / 2);
  }

  public xpFor(level: number): number {
    return CONFIG.career.levelStep * level * (level - 1) / 2;
  }

  public get xp(): number {
    return this.save.xp;
  }

  public delivered(job: ActiveJob, onTime: boolean): { xp: number; levelUp: number | null } {
    const { xpPerDelivery, xpPerKm, onTimeBonus } = CONFIG.career;
    const before = this.level;
    const xp = Math.round((xpPerDelivery + xpPerKm * job.meters / 1000) * (onTime ? onTimeBonus : 1));
    this.save.xp += xp;
    return { xp, levelUp: this.level > before ? this.level : null };
  }

  // Trucks

  public get owned(): readonly OwnedTruck[] {
    return this.save.trucks;
  }

  public get active(): OwnedTruck {
    return this.save.trucks.find(truck => truck.id === this.save.activeTruck)!;
  }

  /** The truck being driven, with its upgrades. */
  public get truck(): Truck {
    const base = TRUCKS.find(({ id }) => id === this.save.activeTruck)!;
    const { engine, brakes, tank } = this.active.upgrades;
    return {
      ...base,
      power: base.power * (1 + engine * UPGRADES.engine.step),
      brakes: base.brakes * (1 + brakes * UPGRADES.brakes.step),
      tankLitres: base.tankLitres + tank * UPGRADES.tank.step
    };
  }

  private pay(amount: number): boolean {
    if (this.save.money < amount) return false;
    this.save.money -= amount;
    return true;
  }

  public buyTruck(id: string): boolean {
    const truck = TRUCKS.find(candidate => candidate.id === id)!;
    if (this.owned.some(owned => owned.id === id) || !this.pay(truck.price)) return false;
    this.save.trucks.push(newTruck(id));
    return true;
  }

  /** Trucks can only be swapped between loads. The new one starts with whatever fuel fits. */
  public drive(id: string): boolean {
    const truck = this.save.trucks.find(owned => owned.id === id);
    if (!truck || this.save.job) return false;
    truck.driver = null;
    this.save.activeTruck = id;
    this.save.fuel = Math.min(this.save.fuel, this.truck.tankLitres);
    return true;
  }

  public upgradePrice(id: UpgradeId): number | null {
    const level = this.active.upgrades[id];
    return level >= MAX_UPGRADE ? null : Math.round(UPGRADES[id].price * UPGRADE_PRICE_GROWTH ** level / 100) * 100;
  }

  public upgrade(id: UpgradeId): boolean {
    const price = this.upgradePrice(id);
    if (price === null || !this.pay(price)) return false;
    this.active.upgrades[id]++;
    return true;
  }

  // Hired drivers

  public hire(id: string): boolean {
    const truck = this.save.trucks.find(owned => owned.id === id);
    if (!truck || truck.driver || id === this.save.activeTruck || !this.pay(CONFIG.drivers.hireFee)) return false;
    truck.driver = DRIVER_NAMES.find(name => !this.owned.some(owned => owned.driver === name))!;
    return true;
  }

  public dismiss(id: string): void {
    const truck = this.save.trucks.find(owned => owned.id === id);
    if (truck) truck.driver = null;
  }

  /** What a hired driver brings home each day after wages. */
  public dailyProfit(id: string): number {
    const { dailyIncome, dailyWage } = CONFIG.drivers;
    const { capacity } = TRUCKS.find(truck => truck.id === id)!;
    return Math.round(dailyIncome * capacity / TRUCKS[0].capacity - dailyWage);
  }

  // Loans

  public get loan() {
    return this.save.loan;
  }

  public borrow(amount: number): boolean {
    if (this.save.loan || !CONFIG.loans.amounts.includes(amount)) return false;
    const balance = Math.round(amount * (1 + CONFIG.loans.interest));
    this.save.loan = { balance, instalment: Math.ceil(balance / CONFIG.loans.days), missed: 0 };
    this.save.money += amount;
    return true;
  }

  public repay(): boolean {
    const { loan } = this.save;
    if (!loan || !this.pay(loan.balance)) return false;
    this.save.loan = null;
    return true;
  }

  /** A missed instalment adds a fee and stays owed. The loan simply takes longer to clear. */
  private collect(): Notice[] {
    const { loan } = this.save;
    if (!loan) return [];
    const due = Math.min(loan.instalment, loan.balance);
    if (!this.pay(due)) {
      const fee = Math.round(loan.balance * CONFIG.loans.missedFee);
      loan.balance += fee;
      loan.missed++;
      return [{ text: 'Loan instalment missed. {cost} added to the loan', values: {}, cost: fee }];
    }
    loan.balance -= due;
    if (loan.balance <= 0) {
      this.save.loan = null;
      return [{ text: 'Loan cleared with a last payment of {cost}', values: {}, cost: due }];
    }
    return [{ text: 'Loan instalment paid: {cost}', values: {}, cost: due }];
  }

  // Time

  public get fatigue(): number {
    return this.save.fatigue;
  }

  /** Advances the clock. Each new day settles the loan and pays in what hired drivers earned. */
  public pass(minutes: number, tiring = true): Notice[] {
    const day = dayOf(this.save.clock), season = seasonOf(this.save.clock);
    this.save.clock += minutes;
    if (tiring) this.save.fatigue = Math.min(100, this.save.fatigue + minutes / 60 / CONFIG.fatigue.hoursAwake * 100);
    const notices: Notice[] = [];
    for (let i = dayOf(this.save.clock) - day; i > 0; i--) {
      const earned = this.owned.filter(truck => truck.driver).reduce((sum, truck) => sum + this.dailyProfit(truck.id), 0);
      if (earned > 0) {
        this.save.money += earned;
        notices.push({ text: 'Your drivers brought in {cost}', values: {}, cost: earned });
      }
      notices.push(...this.collect());
    }
    const next = seasonOf(this.save.clock);
    if (next !== season) notices.push({ text: next.news, values: {}, cost: 0 });
    return notices;
  }

  public rest(): Notice[] {
    this.save.money -= CONFIG.fatigue.restCost;
    if (this.save.job) this.save.job.restCost += CONFIG.fatigue.restCost;
    this.save.fatigue = 0;
    return this.pass(CONFIG.fatigue.restHours * 60, false);
  }

  // Truck art

  public owns(item: ArtItem): boolean {
    return this.save.art.owned.includes(item.id);
  }

  public worn(kind: ArtKind): ArtItem {
    return ART.find(item => item.id === this.save.art.worn[kind])!;
  }

  /** Buys the item if needed and puts it on the truck. */
  public wear(item: ArtItem): boolean {
    if (!this.owns(item)) {
      if (!this.pay(item.price)) return false;
      this.save.art.owned.push(item.id);
    }
    this.save.art.worn[item.kind] = item.id;
    return true;
  }
}
