import type { ActiveJob, Job } from '../game/Jobs';
import type { TripResult } from '../game/Haulage';
import { CONFIG } from '../config';
import { HANDLING } from '../data/cargo';
import { element, formatMoney, setText } from './dom';
import { t } from './Language';
import type { Office, OfficeTab } from './Office';

const formatTime = (seconds: number): string => {
  const whole = Math.floor(Math.abs(seconds));
  return `${Math.floor(whole / 60)}:${String(whole % 60).padStart(2, '0')}`;
};

const formatDistance = (meters: number): string =>
  meters < 1000 ? `${Math.round(meters / 10) * 10} m` : `${(meters / 1000).toFixed(1)} km`;

export interface JobHudState {
  job: ActiveJob | null;
  destination: string;
  distance: number | null;   // metres left by road
  money: number;
  fuel: number;
  damage: number;
  hint: string;
  action: string;
}

interface Actions {
  openBoard: () => void;
  offers: () => Job[];
  accept: (job: Job) => void;
  cancel: () => void;
  stopAction: () => void;
  nameOf: (job: Job) => string;
}

/** Job panel, transport office and delivery receipt. Rules live in Haulage and Career. */
export class JobScreens {
  public readonly board = document.querySelector<HTMLDialogElement>('#job-board')!;
  public readonly result = document.querySelector<HTMLDialogElement>('#trip-result')!;
  private readonly boardTitle = document.getElementById('board-title')!;
  private readonly boardIntro = document.getElementById('board-intro')!;
  private readonly offerList = document.getElementById('job-offers')!;
  private readonly cancelButton = document.getElementById('btn-cancel-job')!;
  private readonly title = document.getElementById('job-title')!;
  private readonly status = document.getElementById('job-status')!;
  private readonly hint = document.getElementById('job-hint')!;
  private readonly action = document.getElementById('btn-stop-action')!;
  private readonly tabs = [...document.querySelectorAll<HTMLElement>('.office-tabs [data-tab]')];
  private tab: 'loads' | OfficeTab = 'loads';
  private loads: { job: ActiveJob | null; distance: number | null } = { job: null, distance: null };

  constructor(private readonly actions: Actions, private readonly office: Office) {
    document.getElementById('btn-jobs')!.addEventListener('click', event => {
      (event.currentTarget as HTMLElement).blur();
      actions.openBoard();
    });
    this.action.addEventListener('click', () => {
      this.action.blur();
      actions.stopAction();
    });
    this.cancelButton.addEventListener('click', () => {
      actions.cancel();
      this.board.close();
    });
    this.tabs.forEach((button, i) => {
      button.addEventListener('click', () => this.open(button.dataset.tab as OfficeTab));
      button.addEventListener('keydown', event => {
        const step = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0;
        if (!step) return;
        const next = this.tabs[(i + step + this.tabs.length) % this.tabs.length];
        next.focus();
        next.click();
      });
    });
    for (const id of ['btn-board-close', 'btn-result-close']) {
      const button = document.getElementById(id)!;
      button.addEventListener('click', () => button.closest('dialog')!.close());
    }
    document.getElementById('btn-next-load')!.addEventListener('click', () => {
      this.result.close();
      actions.openBoard();
    });
  }

  public showBoard(job: ActiveJob | null, distance: number | null): void {
    this.loads = { job, distance };
    this.open('loads');
  }

  private open(tab: 'loads' | OfficeTab): void {
    this.tab = tab;
    this.refresh();
  }

  /** Redraws the open page after something was bought or changed. */
  public refresh(): void {
    for (const button of this.tabs) button.setAttribute('aria-selected', String(button.dataset.tab === this.tab));
    const { job, distance } = this.loads;
    this.cancelButton.hidden = !job || this.tab !== 'loads';
    if (this.tab !== 'loads') {
      const { title, intro, rows } = this.office.page(this.tab);
      this.boardTitle.textContent = title;
      this.boardIntro.textContent = intro;
      this.offerList.replaceChildren(...rows);
      return;
    }
    this.cancelButton.textContent = t('Cancel load ({money} fee)', { money: formatMoney(CONFIG.jobs.cancelFee) });
    this.boardTitle.textContent = job ? t('Current load') : t('Choose a load');
    this.boardIntro.textContent = job
      ? t('Park in the yellow bay outside the depot to deliver.')
      : t('The truck is loaded and ready as soon as you accept.');
    this.offerList.replaceChildren(...(job ? [this.describe(job, distance ?? job.meters)] : this.actions.offers().map(offer => {
      const card = element('button', '', 'job-offer');
      card.type = 'button';
      card.append(...this.describe(offer, offer.meters).childNodes);
      card.addEventListener('click', () => {
        this.actions.accept(offer);
        this.board.close();
      });
      return card;
    })));
  }

  private describe(job: Job, meters: number): HTMLElement {
    const summary = element('div', '', 'job-summary');
    const kind = [job.express ? t('express') : '', job.trailer ? t('with trailer') : ''].filter(Boolean).join(', ');
    summary.append(
      element('strong', `${t(job.cargo)}, ${job.tonnes} t${kind ? ` (${kind})` : ''}`),
      element('span', formatMoney(job.pay), 'job-pay'),
      element('span', t('To {place}', { place: this.actions.nameOf(job) })),
      element('span', t('{distance} in {time}', { distance: formatDistance(meters), time: formatTime(job.deadlineSeconds) }))
    );
    const notes = [HANDLING[job.handling].note && t(HANDLING[job.handling].note),
      job.overload ? t('{tonnes} t over the limit: tolls double and checks fine you', { tonnes: Math.round(job.overload) }) : ''];
    for (const note of notes) if (note) summary.append(element('span', note, 'job-note'));
    return summary;
  }

  public showResult(trip: TripResult, balance: number): void {
    const { job, latePenalty, damagePenalty, profit, xp, levelUp } = trip;
    const rows: [string, number][] = [
      ['Freight', job.pay],
      ['Late delivery', -latePenalty],
      ['Damaged goods', -damagePenalty],
      ['Yard parking', -job.parkingCost],
      ['Diesel bought', -job.fuelCost],
      ['Tolls', -job.tollCost],
      ['Fines', -job.fineCost],
      ['Roadside rescue', -job.rescueCost],
      ['Repairs', -job.repairCost],
      ['Rest', -job.restCost],
      ['Trip profit', profit],
      ['Balance', balance]
    ];
    const list = document.getElementById('result-rows')!;
    list.replaceChildren(...rows
      .filter(([label, amount]) => amount !== 0 || label === 'Trip profit' || label === 'Balance')
      .map(([label, amount]) => {
        const row = element('div', '', 'control-row');
        row.append(element('dt', t(label)), element('dd', formatMoney(amount)));
        return row;
      }));
    document.getElementById('result-summary')!.textContent = [
      t('{cargo} delivered to {place} in {time}.', {
        cargo: t(job.cargo), place: this.actions.nameOf(job), time: formatTime(job.elapsedSeconds)
      }),
      t('{xp} experience earned.', { xp }),
      levelUp ? t('You reached driver level {level}!', { level: levelUp }) : ''
    ].filter(Boolean).join(' ');
  }

  public update({ job, destination, distance, money, fuel, damage, hint, action }: JobHudState): void {
    const condition = damage >= 1 ? ` · ${t('{percent}% damage', { percent: Math.round(damage) })}` : '';
    if (job) {
      const remaining = job.deadlineSeconds - job.elapsedSeconds;
      setText(this.title, destination);
      setText(this.status, [
        distance === null ? '' : formatDistance(distance),
        t(remaining < 0 ? '{time} late' : '{time} left', { time: formatTime(remaining) }),
        `${Math.ceil(fuel)} L`,
        formatMoney(money)
      ].filter(Boolean).join(' · ') + condition);
    } else {
      setText(this.title, t('Find a load'));
      setText(this.status, `${formatMoney(money)} · ${Math.ceil(fuel)} L${condition}`);
    }
    setText(this.hint, hint);
    this.hint.toggleAttribute('hidden', !hint);
    setText(this.action, action);
    this.action.toggleAttribute('hidden', !action);
  }
}
