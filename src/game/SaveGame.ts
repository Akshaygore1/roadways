import { CONFIG, MUSIC_PLAYLISTS, type MusicMoodId } from '../config';
import { STEERING_MODES, type SteeringMode } from '../core/TiltSteering';
import { CAMERA_MODES, type CameraMode } from '../camera/FollowCamera';
import { HANDLING } from '../data/cargo';
import { ART, ART_KINDS, TRUCKS, UPGRADES, type ArtKind, type UpgradeId } from '../data/fleet';
import { isLanguage, type Language } from '../ui/Language';
import { ASSISTS, GEARBOXES, type Assist, type Gearbox } from '../vehicle/Driveline';
import { LIGHTING_THEMES, type LightingTheme } from '../world/Environment';
import type { ActiveJob } from './Jobs';

const STORAGE_KEY = 'desi-roads-save';
const VERSION = 4;

export const MODES = ['endless', 'corridor'] as const;
export type Mode = typeof MODES[number];

export interface Settings {
  theme: LightingTheme;
  camera: CameraMode;
  radio: MusicMoodId;
  truckSound: boolean;
  assist: Assist;
  gearbox: Gearbox;
  steering: SteeringMode;
  language: Language;
}

export interface Position {
  road: number;
  meters: number;
  heading: 1 | -1;
}

export interface Loan {
  balance: number;
  instalment: number;
  missed: number;
}

export interface OwnedTruck {
  id: string;
  upgrades: Record<UpgradeId, number>;
  driver: string | null;     // hired driver taking it out while it is not yours
}

export interface SaveData {
  version: typeof VERSION;
  mode: Mode;
  seed: number;
  money: number;
  fuel: number;              // litres
  damage: number;            // percent
  positions: Record<Mode, Position>;
  jobsTaken: number;
  job: ActiveJob | null;
  xp: number;
  clock: number;             // game minutes since the first morning began
  fatigue: number;           // percent
  loan: Loan | null;
  trucks: OwnedTruck[];
  activeTruck: string;
  art: { owned: string[]; worn: Record<ArtKind, string> };
  settings: Settings;
}

export const createSeed = (): number => Math.floor(Math.random() * 2 ** 32);

export const isSeed = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) < 2 ** 32;

export const newTruck = (id: string): OwnedTruck => ({ id, upgrades: { engine: 0, brakes: 0, tank: 0 }, driver: null });
const freeArt = ART.filter(item => item.price === 0);

export const newSave = (): SaveData => ({
  version: VERSION,
  mode: 'endless',
  seed: createSeed(),
  money: CONFIG.economy.startingMoney,
  fuel: CONFIG.fuel.tankLitres,
  damage: 0,
  positions: {
    endless: { road: 0, meters: 0, heading: 1 },
    corridor: { road: 0, meters: 2.3 * CONFIG.road.chunkLength, heading: 1 }
  },
  jobsTaken: 0,
  job: null,
  xp: 0,
  clock: CONFIG.calendar.startMinutes,
  fatigue: 0,
  loan: null,
  trucks: [newTruck(TRUCKS[0].id)],
  activeTruck: TRUCKS[0].id,
  art: {
    owned: freeArt.map(item => item.id),
    worn: Object.fromEntries(freeArt.map(item => [item.kind, item.id])) as Record<ArtKind, string>
  },
  settings: {
    theme: 'golden', camera: 'chase', radio: 'highway', truckSound: true,
    assist: 'easy', gearbox: 'auto', steering: 'buttons', language: 'en'
  }
});

const numbers = (...values: unknown[]): boolean => values.every(Number.isFinite);

function isJob(value: unknown): value is ActiveJob {
  const job = value as Partial<ActiveJob> | undefined;
  return !!job
    && typeof job.cargo === 'string'
    && !!job.handling && job.handling in HANDLING
    && /^\d+:-?\d+$/.test(job.destination ?? '')
    && typeof job.express === 'boolean'
    && typeof job.trailer === 'boolean'
    && Array.isArray(job.passed)
    && numbers(job.tonnes, job.meters, job.deadlineSeconds, job.pay, job.overload, job.elapsedSeconds, job.fuelCost,
      job.tollCost, job.rescueCost, job.repairCost, job.fineCost, job.parkingCost, job.damage);
}

/** Earlier versions had one road, one truck and no career. Money, road and settings carry over. */
function migrate(value: unknown): unknown {
  const old = value as (Partial<SaveData> & {
    roadMeters?: number;
    job?: (ActiveJob & { destinationChunk?: number; tollsPaid?: number[] }) | null;
  }) | null;
  // Steering was added without a new version.
  if (old?.version === VERSION && old.settings) return { ...old, settings: { ...old.settings, steering: old.settings.steering ?? 'buttons' } };
  if (!old || ![1, 2, 3].includes(old.version as number)) return value;
  const fresh = newSave();
  const { roadMeters = 0, job, settings, ...rest } = old;
  return {
    ...fresh,
    ...rest,
    version: VERSION,
    positions: { ...fresh.positions, endless: { road: 0, meters: roadMeters, heading: 1 } },
    settings: { ...fresh.settings, ...settings },
    job: job ? {
      ...{ handling: 'normal', trailer: false, overload: 0, repairCost: 0, damage: 0, fineCost: 0, parkingCost: 0 },
      ...job,
      destination: `0:${job.destinationChunk}`, passed: (job.tollsPaid ?? []).map(chunk => `0:${chunk}`)
    } : null
  };
}

const isPosition = (value: Partial<Position> | undefined): boolean =>
  !!value && numbers(value.road, value.meters) && Math.abs(value.heading ?? 0) === 1;

function isSave(value: unknown): value is SaveData {
  const save = value as Partial<SaveData> | null;
  const settings = save?.settings;
  return save?.version === VERSION
    && MODES.includes(save.mode as Mode)
    && isSeed(save.seed)
    && numbers(save.money, save.fuel, save.damage, save.jobsTaken, save.xp, save.clock, save.fatigue)
    && MODES.every(mode => isPosition(save.positions?.[mode]))
    && (save.job === null || isJob(save.job))
    && (save.loan === null || numbers(save.loan?.balance, save.loan?.instalment, save.loan?.missed))
    && Array.isArray(save.trucks)
    && save.trucks.every(truck => TRUCKS.some(({ id }) => id === truck.id)
      && Object.keys(UPGRADES).every(id => Number.isInteger(truck.upgrades?.[id as UpgradeId])))
    && save.trucks.some(truck => truck.id === save.activeTruck)
    && Array.isArray(save.art?.owned)
    && ART_KINDS.every(kind => ART.some(item => item.kind === kind && item.id === save.art!.worn?.[kind]))
    && !!settings
    && LIGHTING_THEMES.includes(settings.theme)
    && CAMERA_MODES.includes(settings.camera)
    && MUSIC_PLAYLISTS.some(playlist => playlist.id === settings.radio)
    && typeof settings.truckSound === 'boolean'
    && ASSISTS.includes(settings.assist)
    && GEARBOXES.includes(settings.gearbox)
    && STEERING_MODES.includes(settings.steering)
    && isLanguage(settings.language);
}

/** Returns a fresh save when storage is empty, blocked or unreadable. */
export function loadSave(): SaveData {
  try {
    const save = migrate(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? 'null'));
    if (isSave(save)) return save;
  } catch {
    // Blocked storage and invalid JSON both start a new game.
  }
  return newSave();
}

export function writeSave(save: SaveData): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(save));
  } catch {
    // The game stays playable without storage.
  }
}
