import type { Mode, SaveData, Settings } from '../game/SaveGame';
import type { Assist } from '../vehicle/Driveline';
import { TiltSteering } from '../core/TiltSteering';
import { t } from './Language';

const ASSIST_NOTES: Record<Assist, string> = {
  easy: 'Strong engine. Brakes never overheat.',
  normal: 'Weight matters. Long descents heat the brakes, so use a low gear or the engine brake.',
  realistic: 'Real power for the weight. Air and brakes need care.'
};

/** Start panel. Driving simply begins if the player ignores it. */
export class StartMenu {
  private readonly panel = document.getElementById('start-menu')!;

  constructor(private readonly save: SaveData, choose: (mode: Mode) => void) {
    for (const button of this.panel.querySelectorAll<HTMLButtonElement>('[data-mode]')) {
      button.addEventListener('click', () => {
        button.blur();
        choose(button.dataset.mode as Mode);
      });
    }
  }

  public get open(): boolean {
    return !this.panel.hidden;
  }

  public show(visible: boolean): void {
    this.panel.hidden = !visible;
    document.getElementById('start-note')!.textContent = this.save.job
      ? t('You are carrying a load. Changing road drops it.')
      : t('Or press any driving key to carry on.');
  }
}

/** Choices in the pause menu that change how the truck drives and reads. */
export class SettingsForm {
  private readonly note = document.getElementById('assist-note')!;

  constructor(private readonly settings: Settings, private readonly changed: () => void) {
    this.bind('set-assist', 'assist');
    this.bind('set-gearbox', 'gearbox');
    this.bind('set-steering', 'steering');
    this.bind('set-language', 'language');
    document.getElementById('steering-row')!.hidden = !TiltSteering.supported;
    this.describe();
  }

  private bind<K extends 'assist' | 'gearbox' | 'steering' | 'language'>(id: string, key: K): void {
    const select = document.querySelector<HTMLSelectElement>(`#${id}`)!;
    select.value = this.settings[key];
    select.addEventListener('change', () => {
      this.settings[key] = select.value as Settings[K];
      this.changed();
      this.describe();
    });
  }

  private describe(): void {
    this.note.textContent = t(ASSIST_NOTES[this.settings.assist]);
  }
}
