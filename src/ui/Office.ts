import { CONFIG } from '../config';
import { ART, ART_KINDS, MAX_UPGRADE, TRUCKS, UPGRADES, type ArtKind, type UpgradeId } from '../data/fleet';
import { dayOf, formatClock, seasonOf } from '../game/Calendar';
import type { Career } from '../game/Career';
import type { SaveData } from '../game/SaveGame';
import { element, formatMoney } from './dom';
import { t } from './Language';

export type OfficeTab = 'garage' | 'paint' | 'bank';

const ART_TITLES: Record<ArtKind, string> = { slogan: 'Slogan board', colour: 'Colour', garland: 'Garland', horn: 'Horn' };

/** Garage, paint shop and bank pages of the transport office. Rules live in Career. */
export class Office {
  constructor(private readonly save: SaveData, private readonly career: Career, private readonly changed: () => void) {}

  public page(tab: OfficeTab): { title: string; intro: string; rows: HTMLElement[] } {
    const balance = t('Balance {money}', { money: formatMoney(this.save.money) });
    if (tab === 'garage') return { title: t('Garage'), intro: balance, rows: this.garage() };
    if (tab === 'paint') return { title: t('Paint shop'), intro: balance, rows: this.paint() };
    const { clock } = this.save;
    return {
      title: t('Bank'),
      intro: `${balance}. ${t('Day {day}, {time}', { day: dayOf(clock) + 1, time: formatClock(clock) })}. ${t(seasonOf(clock).name)}.`,
      rows: this.bank()
    };
  }

  private row(title: string, note: string, label: string, act: (() => boolean | void) | null): HTMLElement {
    const row = element('div', '', 'office-row');
    const button = element('button', label);
    button.type = 'button';
    button.disabled = !act;
    button.addEventListener('click', () => {
      act?.();
      this.changed();
    });
    row.append(element('strong', title), button, element('span', note));
    return row;
  }

  private garage(): HTMLElement[] {
    const { career, save } = this;
    const { level, xp } = career;
    const rows: HTMLElement[] = [
      element('p', t('Driver level {level}. {xp} points to the next level', { level, xp: Math.ceil(career.xpFor(level + 1) - xp) }))
    ];
    for (const id of Object.keys(UPGRADES) as UpgradeId[]) {
      const price = career.upgradePrice(id);
      rows.push(this.row(t(UPGRADES[id].name), `${t(UPGRADES[id].note)} · ${career.active.upgrades[id]}/${MAX_UPGRADE}`,
        price === null ? t('Fitted') : formatMoney(price), price !== null && save.money >= price ? () => career.upgrade(id) : null));
    }
    rows.push(element('h3', t('Trucks'), 'office-group'));
    for (const truck of TRUCKS) {
      const owned = career.owned.find(({ id }) => id === truck.id);
      const facts = `${t(truck.note)} · ${truck.capacity} t`;
      if (!owned) {
        rows.push(this.row(truck.name, facts, formatMoney(truck.price), save.money >= truck.price ? () => career.buyTruck(truck.id) : null));
        continue;
      }
      if (truck.id === save.activeTruck) {
        rows.push(this.row(truck.name, facts, t('Driving'), null));
        continue;
      }
      rows.push(this.row(truck.name, facts, t('Drive'), save.job ? null : () => career.drive(truck.id)));
      const profit = formatMoney(career.dailyProfit(truck.id));
      rows.push(owned.driver
        ? this.row(owned.driver, t('Brings in {money} a day', { money: profit }), t('Let go'), () => career.dismiss(truck.id))
        : this.row(t('Hire a driver'), t('Would bring in {money} a day', { money: profit }), formatMoney(CONFIG.drivers.hireFee),
          save.money >= CONFIG.drivers.hireFee ? () => career.hire(truck.id) : null));
    }
    return rows;
  }

  private paint(): HTMLElement[] {
    return ART_KINDS.flatMap(kind => [
      element('h3', t(ART_TITLES[kind]), 'office-group'),
      ...ART.filter(item => item.kind === kind).map(item => {
        const worn = this.career.worn(kind) === item, owned = this.career.owns(item);
        const label = worn ? t('On the truck') : owned ? t('Use') : formatMoney(item.price);
        const note = kind === 'slogan' ? item.value : '';
        return this.row(t(item.name), note, label, !worn && (owned || this.save.money >= item.price) ? () => this.career.wear(item) : null);
      })
    ]);
  }

  private bank(): HTMLElement[] {
    const { loan } = this.career;
    if (loan) {
      return [
        this.row(t('Loan owed: {money}', { money: formatMoney(loan.balance) }),
          t('{money} is taken each day', { money: formatMoney(Math.min(loan.balance, loan.instalment)) }), t('Pay it off'),
          this.save.money >= loan.balance ? () => this.career.repay() : null),
        ...(loan.missed ? [element('p', t('{count} instalments missed. The loan stays open until it is paid', { count: loan.missed }))] : [])
      ];
    }
    const { amounts, interest, days } = CONFIG.loans;
    return amounts.map(amount => this.row(t('Borrow {money}', { money: formatMoney(amount) }),
      t('{money} a day for {days} days', { money: formatMoney(Math.ceil(amount * (1 + interest) / days)), days }), t('Borrow'),
      () => this.career.borrow(amount)));
  }
}
