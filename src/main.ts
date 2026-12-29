import * as THREE from 'three';
import './world/Haze';
import { InputManager } from './core/Input';
import { TiltSteering } from './core/TiltSteering';
import { AudioManager } from './core/Audio';
import { PostProcessing } from './core/PostProcessing';
import { RoadsideBusiness } from './world/RoadsideBusiness';
import { vegetationReady } from './world/Vegetation';
import { RoadManager } from './world/RoadManager';
import { Corridor } from './world/Corridor';
import { EndlessRoad } from './world/EndlessRoad';
import { Environment, LIGHTING_THEMES, type LightingTheme } from './world/Environment';
import { ROADWAY_LAYER } from './world/Surface';
import { Weather } from './world/Weather';
import { CarModel } from './vehicle/CarModel';
import { CarController } from './vehicle/CarController';
import { CAMERA_MODES, FollowCamera } from './camera/FollowCamera';
import { PhoneWheel } from './ui/PhoneWheel';
import { HUD } from './ui/HUD';
import { MusicPlayer } from './ui/MusicPlayer';
import { Career } from './game/Career';
import { closures, dayOf, seasonOf, type Season } from './game/Calendar';
import { Haulage, type Notice } from './game/Haulage';
import { destinationName, type Job } from './game/Jobs';
import { routeTo, type Route } from './game/Route';
import { HANDLING } from './data/cargo';
import { formatMoney } from './ui/dom';
import { JobScreens } from './ui/JobScreens';
import { setLanguage, t } from './ui/Language';
import { SettingsForm, StartMenu } from './ui/Menus';
import { Office } from './ui/Office';
import { RouteMap } from './ui/RouteMap';
import { DeliveryMarker } from './world/DeliveryMarker';
import { Festoons } from './world/Festoons';
import { LevelCrossing } from './world/LevelCrossing';
import { RoadWorks } from './world/RoadWorks';
import { TrafficSim, type RoadUser } from './traffic/TrafficSim';
import { loadVehicleModels, type VehicleModels } from './traffic/TrafficModels';
import { TrafficRenderer } from './traffic/TrafficRenderer';
import { CollisionSystem } from './vehicle/CollisionSystem';
import { ReverseCamera } from './vehicle/ReverseCamera';
import { Trailer } from './vehicle/Trailer';
import { TruckArt } from './vehicle/TruckArt';
import { laneCenter } from './world/RoadProfile';
import { branchAt, MAIN, nextStop, roadAt, stopMeters, type Stop } from './world/RoadLayout';
import type { RoadSource } from './world/RoadSource';
import { createSeed, isSeed, loadSave, MODES, writeSave, type Mode, type Settings } from './game/SaveGame';
import { CONFIG, type MusicMoodId } from './config';

const SKIP_MENU_KEY = 'desi-roads-skip-menu';
/** Links that set up a particular drive go straight to it. */
const DRIVE_PARAMS = ['autopilot', 'cam', 'theme', 'radio', 'seed', 'mode'];

/** Reads and clears the flag left by a reload. Blocked storage shows the menu. */
function takeSkipMenu(): boolean {
  try {
    const skip = sessionStorage.getItem(SKIP_MENU_KEY) !== null;
    sessionStorage.removeItem(SKIP_MENU_KEY);
    return skip;
  } catch {
    return false;
  }
}

const COARSE_POINTER = window.matchMedia('(pointer: coarse)').matches;

class Game {
  private readonly coarsePointer = COARSE_POINTER;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  
  private input: InputManager;
  private readonly tilt = new TiltSteering(steering => { this.input.outside = { steering, throttle: 0 }; }, () => this.tiltFailed());
  private audio: AudioManager;
  private roadManager: RoadManager;
  private environment: Environment;
  private weather: Weather;
  private post: PostProcessing | null = null;
  private car: CarController;
  private followCamera: FollowCamera;
  private hud: HUD;
  private musicPlayer: MusicPlayer;
  
  private readonly save = loadSave();
  private storedSettings!: Settings;
  private readonly pauseMenu = document.querySelector<HTMLDialogElement>('#pause-menu')!;
  private readonly wheel: PhoneWheel;
  private paused = false;
  private leaving = false;
  private parkedTime = 0;
  private sinceRoute = Infinity;
  private shelter = 0;
  private tirednessTold = 0;
  private route: Route | null = null;
  private closed: Set<number> = new Set();
  private closedDay = -1;
  private season: Season | null = null;
  private readonly source: RoadSource;
  private readonly career = new Career(this.save);
  private readonly haulage: Haulage;
  private readonly startMenu: StartMenu;
  private readonly routeMap: RouteMap | null;
  private readonly crossing: LevelCrossing | null;
  private readonly roadWorks: RoadWorks;
  private readonly festoons: Festoons;
  private readonly art: TruckArt;
  private readonly reverseCamera = new ReverseCamera(document.getElementById('reverse-view')!);
  private readonly tiredEyes = document.getElementById('tired-eyes')!;
  private readonly jobScreens: JobScreens;
  private readonly deliveryMarker: DeliveryMarker;
  private readonly traffic: TrafficSim;
  private readonly trafficRenderer: TrafficRenderer;
  private readonly collisions: CollisionSystem;
  private lastTime: number = performance.now();

  constructor(model: CarModel, trafficModels: VehicleModels) {
    // 1. WebGL Renderer
    this.renderer = new THREE.WebGLRenderer({
      // Desktop antialiases in the multisampled post-processing target.
      antialias: this.coarsePointer,
      powerPreference: 'high-performance'
    });
    this.resizeRenderer(window.innerWidth, window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.1;

    const container = document.getElementById('canvas-container')!;
    container.appendChild(this.renderer.domElement);
    const recovery = document.querySelector<HTMLDialogElement>('#game-recovery')!;
    this.renderer.domElement.addEventListener('webglcontextlost', () => recovery.showModal());
    this.renderer.domElement.addEventListener('webglcontextrestored', () => recovery.close());

    // 2. Scene & Camera
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(
      65,
      window.innerWidth / window.innerHeight,
      0.1,
      3100
    );

    this.camera.layers.enable(ROADWAY_LAYER);
    this.scene.add(this.camera);
    if (!this.coarsePointer) this.post = new PostProcessing(this.renderer);

    // 3. Core Systems
    this.input = new InputManager();
    this.audio = new AudioManager(this.save.settings.truckSound);
    const params = new URLSearchParams(window.location.search);
    setLanguage(this.save.settings.language);
    const modeParam = MODES.find(name => name === params.get('mode'));
    if (modeParam && !this.save.job) this.save.mode = modeParam;
    const theme = LIGHTING_THEMES.find(name => name === params.get('theme')) ?? this.save.settings.theme;
    // A seed in the URL previews a road without replacing the saved one.
    const seedParam = Number(params.get('seed') ?? NaN);
    const seed = isSeed(seedParam) ? seedParam : this.save.seed;
    this.environment = new Environment(
      this.scene,
      theme,
      this.coarsePointer ? CONFIG.rendering.touchShadowSize : CONFIG.rendering.shadowSize,
      seed
    );
    const corridor = this.save.mode === 'corridor';
    this.source = corridor ? new Corridor() : new EndlessRoad(seed);
    this.haulage = new Haulage(this.save, this.source, this.career);
    const { meters, road, heading } = this.save.positions[this.save.mode];
    const start = { meters, road: roadAt(this.source, meters, road), heading };
    this.roadManager = new RoadManager(this.scene, this.source, start.meters, start.road, start.heading);
    this.weather = new Weather(this.scene, this.coarsePointer);
    this.car = new CarController(this.scene, this.roadManager, this.input, model, start);
    this.art = new TruckArt(model);
    this.roadWorks = new RoadWorks(this.scene, this.roadManager);
    this.festoons = new Festoons(this.scene, this.roadManager);
    const rails = this.findStop('crossing');
    this.crossing = rails && new LevelCrossing(this.scene, this.roadManager, rails);
    this.routeMap = corridor ? new RouteMap(this.source, () => this.openMap()) : null;
    for (const sign of document.querySelectorAll('#hud-nh, .brand-route')) sign.textContent = this.source.routeName;
    this.deliveryMarker = new DeliveryMarker(this.scene, this.roadManager);
    const trafficCount = this.coarsePointer ? CONFIG.traffic.touchCount : CONFIG.traffic.count;
    this.traffic = new TrafficSim(trafficCount, this.source);
    this.trafficRenderer = new TrafficRenderer(this.scene, this.roadManager, trafficCount, trafficModels);
    this.collisions = new CollisionSystem(this.car, this.roadManager, this.traffic);
    this.followCamera = new FollowCamera(this.camera, this.car, this.renderer.domElement);
    this.musicPlayer = new MusicPlayer();
    (window as any).game = this;

    // 4. UI / HUD
    this.hud = new HUD(
      this.followCamera,
      () => this.toggleTheme(),
      () => {
        this.car.reset();
        this.audio.resetEngine();
        this.hud.updateAutopilotText(false);
      },
      () => {
        this.audio.startEngine();
        const enabled = this.car.toggleAutopilot();
        this.hud.updateAutopilotText(enabled);
      },
      () => this.car.toggleHeadlights(),
      () => {
        this.honk();
      },
      () => this.audio.toggleTruckSound(),
      () => ({
        theme: this.environment.currentTheme,
        radio: this.musicPlayer.getSelectedMood(),
        autopilot: this.car.autopilotEnabled,
        camera: CAMERA_MODES.indexOf(this.followCamera.mode),
        mode: this.save.mode
      })
    );

    this.jobScreens = new JobScreens({
      openBoard: () => this.openBoard(),
      offers: () => this.haulage.offers({ road: this.car.road, meters: this.car.roadInfo.meters }, this.car.heading),
      accept: job => this.acceptJob(job),
      cancel: () => {
        this.haulage.cancel();
        this.jobChanged();
      },
      stopAction: () => this.useStop(),
      nameOf: job => t(destinationName(this.source, job))
    }, new Office(this.save, this.career, () => {
      this.fitTruck();
      this.jobScreens.refresh();
      this.store();
    }));
    this.startMenu = new StartMenu(this.save, mode => this.chooseMode(mode));
    const linked = DRIVE_PARAMS.some(name => params.has(name));
    const skipMenu = takeSkipMenu();
    this.startMenu.show(!linked && !skipMenu);
    new SettingsForm(this.save.settings, () => {
      setLanguage(this.save.settings.language);
      this.hud.updateCameraText(this.followCamera.mode);
      this.hud.updateThemeText(this.environment.currentTheme);
      this.hud.updateAutopilotText(this.car.autopilotEnabled);
      this.hud.updateHeadlightState(this.car.headlightsEnabled);
      this.hud.updateTruckSoundState(this.audio.truckSoundEnabled);
      this.applySteering();
      this.fitTruck();
      this.store();
    });
    this.wheel = new PhoneWheel(this.input, () => {
      if (!this.wheel.dialog.open) this.openDialog(this.wheel.dialog);
    }, active => {
      this.applySteering();
      if (!active) return;
      this.pauseMenu.close();
      this.startMenu.show(false);
      if (this.car.autopilotEnabled) this.input.onAutopilotToggle?.();
      this.hud.showToast(t('Phone connected'));
    }, () => {
      if (this.pauseMenu.open) this.pauseMenu.close();
      else if (!this.paused) this.openDialog(this.pauseMenu);
    }, () => ({
      speed: Math.round(Math.abs(this.car.speedKmh)), gear: this.car.driveline.gear,
      paused: this.paused, language: this.save.settings.language, impact: this.wheel.impact,
      paint: this.career.worn('colour').value || '#' + this.career.truck.paint.toString(16).padStart(6, '0'),
      garland: this.career.worn('garland').value
    }));
    this.applySteering();
    document.getElementById('btn-center')!.addEventListener('click', () => this.tilt.recenter());

    // 5. Input key callbacks
    this.input.onJobBoard = () => this.openBoard();
    this.input.onStopAction = () => this.useStop();
    this.input.onMap = () => this.openMap();
    this.input.onEngineBrake = () => {
      this.car.engineBrake = !this.car.engineBrake;
      this.hud.showToast(t(this.car.engineBrake ? 'Engine brake on' : 'Engine brake off'));
    };
    this.input.onShift = step => this.car.driveline.shift(step);
    this.input.onHorn = () => {
      this.honk();
    };

    this.input.onTruckSoundToggle = () => {
      this.hud.updateTruckSoundState(this.audio.toggleTruckSound());
    };

    this.input.onCabControl = code => {
      if (code === 'Home') this.followCamera.centerHead();
      else this.followCamera.cockpit.control(code, Math.abs(this.car.speedKmh) < 0.5);
    };

    this.input.onCameraToggle = () => {
      const mode = this.followCamera.toggleMode();
      this.hud.updateCameraText(mode);
    };

    this.input.onReset = () => {
      this.car.reset();
      this.audio.resetEngine();
      this.hud.updateAutopilotText(false);
    };

    this.input.onThemeToggle = () => this.toggleTheme();

    this.input.onHeadlightsToggle = () => {
      const enabled = this.car.toggleHeadlights();
      this.hud.updateHeadlightState(enabled);
    };

    this.input.onAutopilotToggle = () => {
      this.audio.startEngine();
      const enabled = this.car.toggleAutopilot();
      this.hud.updateAutopilotText(enabled);
    };

    this.input.onGuideToggle = () => {
      this.hud.toggleGuide();
    };

    this.input.onShareTrip = () => {
      this.hud.shareTrip(() => ({
        theme: this.environment.currentTheme,
        radio: this.musicPlayer.getSelectedMood(),
        autopilot: this.car.autopilotEnabled,
        camera: CAMERA_MODES.indexOf(this.followCamera.mode),
        mode: this.save.mode
      }));
    };

    // Apply URL search parameters (deep linking)
    this.applyTheme(this.environment.currentTheme);
    this.musicPlayer.selectMood(this.save.settings.radio);
    this.followCamera.setMode(this.save.settings.camera);
    this.hud.updateCameraText(this.save.settings.camera);
    this.hud.updateTruckSoundState(this.save.settings.truckSound);
    this.applyUrlParams(params);
    this.fitTruck();
    this.jobChanged();
    this.setupSaving();
    this.setupPause();

    // 6. User interaction audio starter (Web Audio autoplay policy)
    const startAudioOnInteraction = () => {
      if (this.paused) return;
      this.audio.startEngine();
      window.removeEventListener('keydown', startAudioOnInteraction);
      window.removeEventListener('pointerdown', startAudioOnInteraction);
      window.removeEventListener('touchstart', startAudioOnInteraction);
    };
    window.addEventListener('keydown', startAudioOnInteraction, { passive: true });
    window.addEventListener('pointerdown', startAudioOnInteraction, { passive: true });
    window.addEventListener('touchstart', startAudioOnInteraction, { passive: true });

    // 7. Window Resize
    window.addEventListener('resize', this.onResize.bind(this));

    // 8. Start Loop
    this.animate();
  }

  private get settings(): Settings {
    return {
      ...this.save.settings,
      theme: this.environment.currentTheme,
      camera: this.followCamera.mode,
      radio: this.musicPlayer.getSelectedMood(),
      truckSound: this.audio.truckSoundEnabled
    };
  }

  private applySteering(): void {
    const tilting = !this.wheel.active && this.save.settings.steering === 'tilt' && TiltSteering.supported;
    for (const id of ['btn-left', 'btn-right']) document.getElementById(id)!.hidden = tilting;
    document.getElementById('btn-center')!.hidden = !tilting;
    if (tilting) {
      this.tilt.start();
      return;
    }
    this.tilt.stop();
    if (!this.wheel.active) this.input.outside = null;
  }

  private tiltFailed(): void {
    this.save.settings.steering = 'buttons';
    document.querySelector<HTMLSelectElement>('#set-steering')!.value = 'buttons';
    this.applySteering();
    this.store();
    this.hud.showToast(t('Tilt steering needs motion access. Using buttons.'));
  }

  private setupSaving(): void {
    this.storedSettings = this.settings;
    this.store();
    window.addEventListener('pagehide', () => this.store());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.store();
    });
  }

  private store(): void {
    if (this.leaving) return;
    // Settings from a shared link are only kept if the player changes them.
    const current = this.settings;
    const changed = Object.entries(current).filter(([key, value]) => this.storedSettings[key as keyof Settings] !== value);
    Object.assign(this.save.settings, Object.fromEntries(changed));
    this.storedSettings = current;
    this.save.positions[this.save.mode] = { road: this.car.road, meters: this.car.roadInfo.meters, heading: this.car.heading };
    writeSave(this.save);
  }

  private setupPause(): void {
    // Capture runs before the guide closes itself, so one Escape does one thing.
    window.addEventListener('keydown', event => {
      if (event.key !== 'Escape' || event.repeat || this.paused || this.hud.isGuideOpen()) return;
      event.preventDefault();
      this.openDialog(this.pauseMenu);
    }, { capture: true });
    document.getElementById('btn-pause')!.addEventListener('click', () => {
      this.hud.toggleGuide(false);
      this.openDialog(this.pauseMenu);
    });
    document.getElementById('btn-resume')!.addEventListener('click', () => this.pauseMenu.close());
    document.getElementById('btn-main-menu')!.addEventListener('click', () => {
      this.pauseMenu.close();
      this.startMenu.show(true);
    });
    const newRoad = document.getElementById('btn-new-road')!, turn = document.getElementById('btn-turn-round')!;
    newRoad.hidden = this.save.mode === 'corridor';
    turn.hidden = !newRoad.hidden;
    turn.addEventListener('click', () => {
      this.turnRound();
      this.pauseMenu.close();
    });
    newRoad.addEventListener('click', () => {
      if (this.confirmDrop()) this.reload(() => {
        this.save.seed = createSeed();
        this.save.positions.endless = { road: MAIN, meters: 0, heading: 1 };
        if (this.save.job) this.haulage.cancel();
      });
    });
    // Also covers the dialog's own Escape handling.
    for (const dialog of [this.wheel.dialog, this.pauseMenu, this.jobScreens.board, this.jobScreens.result, ...(this.routeMap ? [this.routeMap.dialog] : [])]) {
      dialog.addEventListener('close', () => {
        // One dialog can hand over to another without driving in between.
        if (document.querySelector('dialog[open]')) return;
        this.paused = false;
        this.input.setEnabled(true);
        this.tilt.recenter();
        this.audio.startEngine();
      });
    }
  }

  /** Driving, fuel and deadlines all stop while a dialog is open. */
  private openDialog(dialog: HTMLDialogElement): void {
    this.paused = true;
    this.input.setEnabled(false);
    this.audio.suspend();
    dialog.showModal();
  }

  /** Starts again with a changed save, skipping the menu and any one-off link settings. */
  private reload(change: () => void): void {
    this.store();
    this.leaving = true;
    change();
    const stored = writeSave(this.save);
    try {
      sessionStorage.setItem(SKIP_MENU_KEY, '1');
    } catch {
      // The menu simply shows again.
    }
    const url = new URL(window.location.href);
    for (const name of ['seed', 'mode']) url.searchParams.delete(name);
    // Without storage the link has to carry the chosen road.
    if (!stored) url.searchParams.set('mode', this.save.mode);
    window.location.replace(url);
  }

  private chooseMode(mode: Mode): void {
    if (mode === this.save.mode) this.startMenu.show(false);
    else if (this.confirmDrop()) this.reload(() => {
      this.save.mode = mode;
      if (this.save.job) this.haulage.cancel();
    });
  }

  private confirmDrop(): boolean {
    return !this.save.job || window.confirm(t('Changing road cancels your load for a {money} fee. Continue?', { money: formatMoney(CONFIG.jobs.cancelFee) }));
  }

  private findStop(type: Stop['type']): Stop | null {
    const { limits, branches } = this.source;
    if (!limits) return null;
    for (const road of [MAIN, ...branches.map(branch => branch.road)]) {
      for (let chunk = limits[0]; chunk <= limits[1]; chunk++) {
        const stop = this.source.stopOn(chunk, road);
        if (stop?.type === type) return stop;
      }
    }
    return null;
  }

  private openBoard(): void {
    this.startMenu.show(false);
    this.updateRoute();
    this.jobScreens.showBoard(this.haulage.job, this.route?.meters ?? null);
    this.openDialog(this.jobScreens.board);
  }

  private openMap(): void {
    if (!this.routeMap) return;
    this.updateRoute();
    this.routeMap.show(this.mapState);
    this.openDialog(this.routeMap.dialog);
  }

  private get mapState() {
    const { route, closed, haulage, car } = this;
    return { meters: car.roadInfo.meters, road: car.road, route, closed, destination: haulage.destination };
  }

  private acceptJob(job: Job): void {
    this.haulage.accept(job, this.car.roadInfo.meters);
    this.jobChanged();
    // The yard turns the truck to face its route.
    if (this.route?.mustTurnRound && this.source.bothWays) this.turnRound();
  }

  /** Everything on the truck that depends on the load. */
  private jobChanged(): void {
    const { job } = this.haulage;
    if (job?.trailer && !this.car.trailer) {
      this.car.trailer = new Trailer(this.scene, this.roadManager, !this.coarsePointer);
      this.car.trailer.reset(this.car);
    } else if (!job?.trailer && this.car.trailer) {
      this.car.trailer.dispose();
      this.car.trailer = null;
    }
    this.car.grossTonnes = CONFIG.collision.truckTonnes + (job?.tonnes ?? 0) + (job?.trailer ? CONFIG.trailer.tonnes : 0);
    this.closedDay = -1;
    this.updateRoute();
    if (!this.leaving && this.storedSettings) this.store();
  }

  /** Applies the driven truck, its upgrades, its paint and the driving settings. */
  private fitTruck(): void {
    const { truck } = this.career;
    const { assist, gearbox } = this.save.settings;
    Object.assign(this.car.driveline, { assist, gearbox, enginePower: truck.power, brakePower: truck.brakes });
    document.getElementById('touch-gears')!.hidden = gearbox !== 'manual';
    this.art.apply(kind => this.career.worn(kind), truck.paint);
    this.audio.hornNotes = this.career.worn('horn').value.split(' ').filter(Boolean).map(Number);
  }

  private turnRound(): void {
    this.car.turnRound();
    this.hud.updateAutopilotText(false);
    this.haulage.relocate(this.car.roadInfo.meters);
    this.updateRoute();
  }

  /** Works out today's closures, the way to the destination and which branch lies on it. */
  private updateRoute(): void {
    this.sinceRoute = 0;
    const { source, car, haulage } = this;
    const { meters } = car.roadInfo;
    const here = branchAt(source, Math.floor(meters / CONFIG.road.chunkLength));
    const { destination } = haulage;
    const day = dayOf(this.save.clock);
    // Never put a barrier up around the truck.
    if (day !== this.closedDay && !here) {
      this.closedDay = day;
      const busy = new Set<number>();
      const beside = destination && branchAt(source, destination.chunk);
      if (beside) busy.add(destination.road === MAIN ? -beside.road : beside.road);
      this.closed = closures(source, this.save.seed, this.save.clock, busy);
      this.roadWorks.setClosed(this.closed);
    }
    // Until the roads part, the truck can still take either side of a fork it has just reached.
    const { chunkLength } = CONFIG.road;
    const fork = here && (car.heading > 0 ? here.from : here.to) * chunkLength;
    const undecided = fork !== undefined && car.road === MAIN && Math.abs(meters - fork) < chunkLength;
    this.route = destination && routeTo(source, { road: car.road, meters: undecided ? fork - car.heading : meters },
      car.heading, destination, this.closed);
    const planned = this.route?.branches ?? new Set(source.branches.filter(({ road }) => this.closed.has(-road)).map(({ road }) => road));
    this.roadManager.planned = planned;
  }

  /** The road autopilot should steer along just ahead. */
  private get roadAhead(): number {
    const { car, source } = this;
    const at = (car.roadInfo.meters + car.heading * 15) / CONFIG.road.chunkLength;
    const branch = branchAt(source, Math.floor(at));
    if (!branch) return MAIN;
    if (car.road === branch.road) return branch.road;
    const entered = car.heading > 0 ? at - branch.from : branch.to - at;
    return entered < 1 && this.roadManager.planned.has(branch.road) ? branch.road : MAIN;
  }

  /** The stop whose painted bay the truck is standing in, if any. */
  private get bay(): Stop | null {
    const { meters, distanceToCenter, chunkIndex, profile, road } = this.car.roadInfo;
    const { length, outer } = CONFIG.roadside.bay;
    const stop = this.source.stopOn(chunkIndex, road);
    if (stop?.type !== 'depot' && stop?.type !== 'fuel') return null;
    const side = this.source.bothWays ? Math.sign(distanceToCenter) : 1;
    const pastEdge = side * distanceToCenter - profile.width / 2;
    return Math.abs(meters - stopMeters(chunkIndex)) < length / 2 && pastEdge > 0.4 && pastEdge < outer + 0.5 ? stop : null;
  }

  private get besideDhaba(): boolean {
    const { meters, chunkIndex, road } = this.car.roadInfo;
    const { sampleFraction } = CONFIG.roadside.dhaba;
    return this.source.businessOn(chunkIndex, road) === 'dhaba'
      && Math.abs(meters - (chunkIndex + sampleFraction) * CONFIG.road.chunkLength) < 22;
  }

  /** What the F key does here, if anything. */
  private get stopOffer(): { label: string; run: () => void } | null {
    const { haulage, career, bay, car, save } = this;
    if (Math.abs(car.speedKmh) >= 1) return null;
    const money = (amount: number) => ({ money: formatMoney(amount) });
    if (bay?.type === 'fuel' && haulage.fuel < career.truck.tankLitres - 1 && haulage.refuelCost > 0) {
      return { label: t('Refuel {money}', money(haulage.refuelCost)), run: () => haulage.refuel() };
    }
    if (bay && haulage.damage >= 1 && haulage.repairCost > 0) {
      return { label: t('Repair {money}', money(haulage.repairCost)), run: () => haulage.repair() };
    }
    const { destination, job } = haulage;
    if (job && destination && !bay && car.road === destination.road
      && Math.abs(car.roadInfo.meters - stopMeters(destination.chunk)) < CONFIG.parking.yardMeters) {
      return {
        label: t('Let the yard park it ({money})', money(Math.round(job.pay * CONFIG.parking.skipCut))),
        run: () => this.finishJob(false)
      };
    }
    if ((bay || this.besideDhaba) && save.fatigue >= 25) {
      return { label: t('Rest 8 hours {money}', money(CONFIG.fatigue.restCost)), run: () => this.announce(career.rest()) };
    }
    if (haulage.outOfFuel) return { label: t('Call rescue {money}', money(CONFIG.fuel.rescueCost)), run: () => haulage.rescue() };
    if (this.route?.mustTurnRound && this.source.bothWays) return { label: t('Turn around'), run: () => this.turnRound() };
    return null;
  }

  private useStop(): void {
    const offer = this.stopOffer;
    if (!offer) return;
    offer.run();
    this.store();
  }

  private finishJob(parked: boolean): void {
    const result = this.haulage.deliver(parked);
    this.jobChanged();
    this.jobScreens.showResult(result, this.haulage.money);
    this.openDialog(this.jobScreens.result);
  }

  private announce(notices: Notice[]): void {
    if (notices.length === 0) return;
    this.hud.showToast(notices.map(({ text, values, cost }) => t(text, { ...values, cost: formatMoney(cost) })).join(' · '));
    this.store();
  }

  private updateHaulage(delta: number): void {
    const { haulage, car, career, save } = this;
    const { meters, profile, chunkIndex } = car.roadInfo;
    const speed = Math.abs(car.speedKmh);
    this.announce(haulage.update(meters, car.road, speed, profile.speedLimitKmh, delta));
    const { job } = haulage;
    if (speed > 1) this.announce(career.pass(delta * CONFIG.calendar.minutesPerSecond, !!job));
    car.outOfFuel = haulage.outOfFuel;

    const season = seasonOf(save.clock);
    if (season !== this.season) {
      if (this.season && season.id === 'monsoon') this.applySeasonRain();
      this.season = season;
      this.environment.setHaze(season.fog);
      this.festoons.setEnabled(season.id === 'diwali');
    }
    this.festoons.update(meters, car.road);

    this.sinceRoute += delta;
    if (this.sinceRoute > 0.5) this.updateRoute();
    car.routeRoad = this.roadAhead;
    const check = nextStop(this.source, 'weigh', meters - car.heading * 20, car.heading, car.road, 2)
      ?? nextStop(this.source, 'rto', meters - car.heading * 20, car.heading, car.road, 2);
    const nearCheck = !!job && !!check && Math.abs(stopMeters(check.chunk) - meters) < CONFIG.checkpoints.zoneMeters;
    car.cautionKmh = Math.min(nearCheck ? CONFIG.checkpoints.speedKmh - 2 : Infinity, job ? HANDLING[job.handling].maxKmh : Infinity);
    this.updateTiredness();

    const inTunnel = this.source.setting(chunkIndex, car.road) === 'tunnel';
    this.shelter = THREE.MathUtils.damp(this.shelter, inTunnel ? 1 : 0, 2.2, delta);
    this.environment.setShelter(this.shelter);
    this.audio.setShelter(this.shelter);

    const stopped = speed < 1;
    this.parkedTime = stopped ? this.parkedTime + delta : 0;
    const { bay } = this;
    const { destination } = haulage;
    let hint = '';
    if (job && haulage.isAtDestination(bay)) {
      if (stopped && (car.handbrakeEngaged || this.parkedTime > CONFIG.jobs.parkedSeconds)) this.finishJob(true);
      else hint = t('Stop here to unload');
    } else if (destination && car.road === destination.road && Math.abs(stopMeters(destination.chunk) - meters) < 300) {
      hint = t('Park in the yellow bay on the left');
    } else if (haulage.outOfFuel) {
      hint = t('Out of diesel');
    } else if (nearCheck) {
      hint = t('{name}: slow to {speed} km/h', { name: t(check.name), speed: CONFIG.checkpoints.speedKmh });
    } else if (this.crossing?.closed && nextStop(this.source, 'crossing', meters, car.heading, car.road, 1)) {
      hint = t('Train coming. Wait at the gate');
    } else if (save.fatigue > CONFIG.fatigue.warnAt && job) {
      hint = t('You are getting tired. Rest at a dhaba or a yellow bay');
    } else if (job && haulage.fuel < CONFIG.fuel.warningLitres) {
      const pump = nextStop(this.source, 'fuel', meters, car.heading, car.road);
      hint = pump ? t('Low diesel. Pump in {distance} km', { distance: (Math.abs(stopMeters(pump.chunk) - meters) / 1000).toFixed(1) }) : t('Low diesel');
    } else if (car.limping) {
      hint = t('Badly damaged. Repair at a pump or depot bay');
    }

    this.jobScreens.update({
      job: haulage.job, destination: destination ? t(destination.name) : '', distance: this.route?.meters ?? null,
      money: haulage.money, fuel: haulage.fuel, damage: haulage.damage, hint, action: this.stopOffer?.label ?? ''
    });
    this.routeMap?.update(this.mapState, delta);
    this.deliveryMarker.update(haulage.destination, car.heading, delta);
  }

  /** Rain arrives with the season. The player can still change the sky. */
  private applySeasonRain(): void {
    if (this.environment.currentTheme !== 'golden' && this.environment.currentTheme !== 'daylight') return;
    this.environment.applyTheme('monsoon');
    this.applyTheme('monsoon');
  }

  private updateTiredness(): void {
    const { warnAt, urgentAt, exhaustedKmh } = CONFIG.fatigue;
    const { fatigue } = this.save;
    const stage = fatigue >= urgentAt ? 2 : fatigue >= warnAt ? 1 : 0;
    if (stage > this.tirednessTold) {
      this.hud.showToast(t(stage === 2 ? 'You can barely keep your eyes open. Stop and rest' : 'You are getting tired. Rest at a dhaba or a yellow bay'));
    }
    this.tirednessTold = stage;
    this.car.topKmh = fatigue >= 100 ? exhaustedKmh : Infinity;
    const opacity = (THREE.MathUtils.smoothstep(fatigue, warnAt, 100) * 0.8).toFixed(2);
    if (this.tiredEyes.style.opacity !== opacity) this.tiredEyes.style.opacity = opacity;
  }

  private honk(): void {
    this.audio.playIndianAirHorn();
    this.traffic.horn(this.roadUser, this.facing);
  }

  private get facing(): 1 | -1 {
    return this.car.forward.dot(this.car.roadInfo.tangent) >= 0 ? 1 : -1;
  }

  /** The truck as other drivers see it, wider when it stands across the road. */
  private get roadUser(): RoadUser {
    const { roadInfo, forward, velocity, model } = this.car;
    const along = Math.abs(forward.dot(roadInfo.tangent));
    const across = Math.abs(forward.dot(roadInfo.binormal));
    const { truckWidth } = CONFIG.collision;
    return {
      road: roadInfo.road,
      meters: roadInfo.meters,
      lateral: roadInfo.distanceToCenter,
      velocity: velocity.dot(roadInfo.tangent),
      length: model.length * along + truckWidth * across,
      width: truckWidth * along + model.length * across
    };
  }

  private updateTraffic(delta: number): void {
    const { haulage, traffic, car } = this;
    if (this.source.bothWays && Math.abs(car.speedKmh) > 5) {
      // Rolling backwards does not change where the driver is headed.
      if (car.heading !== this.facing) {
        car.heading = this.facing;
        this.updateRoute();
      }
    }
    const barriers = [...(this.crossing?.gates ?? []), ...this.roadWorks.barriers];
    const others: RoadUser[] = [...barriers];
    if (car.trailer) others.push(car.trailer.roadUser(this.roadUser.velocity));
    this.crossing?.update(delta, [this.roadUser, ...others.slice(barriers.length), ...traffic.vehicles]);
    this.roadWorks.update();
    traffic.update(this.roadUser, this.facing, delta, others, this.closed);
    const severity = this.collisions.update(car.grossTonnes,
      barriers.filter(barrier => barrier.road === car.road && Math.abs(barrier.meters - car.roadInfo.meters) < 40));
    if (severity > CONFIG.collision.harmlessKmh) {
      const damage = haulage.crash(severity);
      this.wheel.impact = Math.min(1, severity / 50);
      this.audio.playImpact(this.wheel.impact);
      if (damage >= 1) this.hud.showToast(t('Truck damaged: {percent}%', { percent: Math.round(haulage.damage) }));
      this.store();
    }
    car.limping = haulage.damage >= CONFIG.collision.limpDamage;
    // Autopilot looks along the lane it will drive in, whatever the truck is doing now.
    const user = this.roadUser;
    const users = [...barriers, ...traffic.vehicles];
    car.obstacle = traffic.obstacleAhead(user, car.heading, laneCenter(car.roadInfo.profile, car.heading), users);
    const give = traffic.giveWayGap(user, car.heading, users)
      ?? traffic.crossingGap(user, car.heading, this.roadManager.planned, traffic.vehicles);
    traffic.askToGo(user, car.heading, give !== null && give < 25 && Math.abs(car.speedKmh) < 3, delta);
    if (give !== null && (!car.obstacle || give < car.obstacle.gap)) {
      car.obstacle = { gap: give + CONFIG.autopilot.stoppingGap, speed: 0, user };
    }
    this.trafficRenderer.update(traffic.vehicles, user.meters);
  }

  private toggleTheme(): void {
    this.applyTheme(this.environment.toggleTheme());
  }

  private applyTheme(theme: LightingTheme): void {
    this.weather.setRaining(theme === 'monsoon');
    this.car.model.setWet(theme === 'monsoon');
    const darkness = theme === 'night' ? 1 : theme === 'monsoon' ? 0.45 : 0;
    this.car.model.setDarkness(darkness);
    this.trafficRenderer.setDarkness(darkness);
    this.roadManager.setWetSurfaces(theme === 'monsoon');
    this.hud.updateThemeText(theme);
  }

  private applyUrlParams(params: URLSearchParams): void {
    // Radio Mood
    const radioParam = params.get('radio') as MusicMoodId | null;
    if (radioParam && ['highway', '80s-bollywood', 'punjabi', '90s-bollywood'].includes(radioParam)) {
      this.musicPlayer.selectMood(radioParam);
    }

    // Autopilot
    const autopilotParam = params.get('autopilot');
    if (autopilotParam === '1' || autopilotParam === 'true') {
      const enabled = this.car.toggleAutopilot();
      this.hud.updateAutopilotText(enabled);
    }

    // Camera
    const camParam = params.get('cam');
    const mode = CAMERA_MODES.find((name, index) => camParam === name || camParam === String(index));
    if (mode) {
      this.followCamera.setMode(mode);
      this.hud.updateCameraText(mode);
    }
  }

  private onResize(): void {
    const width = window.innerWidth;
    const height = window.innerHeight;
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.resizeRenderer(width, height);
  }

  private resizeRenderer(width: number, height: number): void {
    const { maxPixels, maxPixelRatio, touchPixelRatio } = CONFIG.rendering;
    const cap = this.coarsePointer ? touchPixelRatio : maxPixelRatio;
    const ratio = Math.min(window.devicePixelRatio, cap, Math.sqrt(maxPixels / (width * height)));
    this.renderer.setDrawingBufferSize(width, height, ratio);
    this.post?.resize();
  }

  private animate = (): void => {
    const now = performance.now();
    const delta = Math.min((now - this.lastTime) / 1000.0, 0.1);
    this.lastTime = now;

    this.wheel.update(now, this.car.speedKmh);
    if (!this.paused) this.updateSystems(delta);

    if (this.followCamera.mode === 'cockpit') {
      this.followCamera.cockpit.mirrors.render(this.renderer, this.scene, this.camera, this.car.model.group);
    }

    // Render Frame
    if (this.post) {
      if (this.environment.currentTheme === 'monsoon') {
        this.roadManager.renderReflection(this.renderer, this.camera, this.car.position);
      }
      this.post.render(this.scene, this.camera, delta);
    } else {
      this.renderer.render(this.scene, this.camera);
    }
    this.reverseCamera.render(this.renderer, this.scene, this.car, delta);
    requestAnimationFrame(this.animate);
  };

  private updateSystems(delta: number): void {
    this.input.update(delta);
    if (this.startMenu.open && (Math.abs(this.input.throttle) > 0.1 || this.car.autopilotEnabled)) this.startMenu.show(false);
    this.car.update(delta);
    this.updateTraffic(delta);
    this.audio.update(this.car.speedKmh, this.car.driveline.rpm, this.car.effectiveThrottle, this.car.isBraking, delta);
    this.roadManager.update(this.car.position, this.car.road, this.car.heading);
    this.environment.update(this.car.position);
    this.followCamera.update(delta, this.environment.currentTheme, this.musicPlayer.getSelectedMood());
    this.weather.update(this.car, delta);
    this.hud.update(this.car);
    this.updateHaulage(delta);
  }
}

// Initialize on load
window.addEventListener('DOMContentLoaded', async () => {
  const recovery = document.querySelector<HTMLDialogElement>('#game-recovery')!;
  recovery.querySelector('button')!.addEventListener('click', () => window.location.reload());
  try {
    const [model, trafficModels] = await Promise.all([
      CarModel.load(), loadVehicleModels(!COARSE_POINTER), RoadsideBusiness.ready, vegetationReady
    ]);
    new Game(model, trafficModels);
  } catch (error) {
    recovery.showModal();
    throw error;
  }
});
