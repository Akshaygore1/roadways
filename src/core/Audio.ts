import { CONFIG } from '../config';

/**
* Web Audio API engine sound and horn system for Desi Roads.
 * Features:
 * 1. Authentic heavy dump truck diesel engine sound extracted from user video
 * 2. Playback pitch that follows the simulated engine speed
 * 3. Dynamic throttle roar, intake filter opening, and engine load response
 * 4. Pneumatic air brake pressure release hiss
 * 5. Authentic heavy truck horn playback
 */
export class AudioManager {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private truckSoundGain: GainNode | null = null;
  private echoGain: GainNode | null = null;
  /** Notes in Hz for a musical horn. Empty plays the recorded one. */
  public hornNotes: number[] = [];
  private isHornPlaying: boolean = false;
  private isEngineRunning: boolean = false;

  // Engine transmission state
  private currentPitch: number = 0.85;
  private targetPitch: number = 0.85;
  private wasBrakingHard: boolean = false;
  private lastBrakeReleaseTime: number = 0;

  // Master Engine Nodes
  private engineMasterGain: GainNode | null = null;
  private engineFilter: BiquadFilterNode | null = null;

  // Audio Buffers
  private bufferEngine: AudioBuffer | null = null;
  private bufferHorn: AudioBuffer | null = null;
  private bufferAirBrake: AudioBuffer | null = null;

  // Looped AudioBufferSourceNode
  private srcEngine: AudioBufferSourceNode | null = null;

  private isSamplesLoaded: boolean = false;

  constructor(private isTruckSoundEnabled: boolean = true) {
    // AudioContext initialized on first user interaction
  }

  public get truckSoundEnabled(): boolean {
    return this.isTruckSoundEnabled;
  }

  /** Silences everything until the next initContext call. */
  public suspend(): void {
    this.ctx?.suspend();
  }

  /**
   * Initializes the AudioContext and loads truck audio sample assets.
   */
  public initContext(): void {
    if (!this.ctx) {
      const AudioContextClass =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      this.ctx = new AudioContextClass();

      this.masterGain = this.ctx.createGain();
      this.masterGain.gain.setValueAtTime(CONFIG.audio.masterVolume, this.ctx.currentTime);
      this.masterGain.connect(this.ctx.destination);

      this.truckSoundGain = this.ctx.createGain();
      this.truckSoundGain.gain.setValueAtTime(this.isTruckSoundEnabled ? 1 : 0, this.ctx.currentTime);
      this.truckSoundGain.connect(this.masterGain);

      // Short repeating echo, silent until the truck enters a tunnel.
      const delay = this.ctx.createDelay(0.5);
      const feedback = this.ctx.createGain();
      const tone = this.ctx.createBiquadFilter();
      this.echoGain = this.ctx.createGain();
      delay.delayTime.value = 0.13;
      feedback.gain.value = 0.55;
      tone.type = 'lowpass';
      tone.frequency.value = 1400;
      this.echoGain.gain.value = 0;
      this.truckSoundGain.connect(this.echoGain).connect(delay).connect(tone).connect(this.masterGain);
      tone.connect(feedback).connect(delay);

      this.loadAllSamples();
    }

    if (this.ctx.state === 'suspended') {
      this.ctx.resume();
    }
  }

  /** Tunnel walls throw the engine back. 1 is fully inside. */
  public setShelter(shelter: number): void {
    if (this.ctx) this.echoGain?.gain.setTargetAtTime(shelter * 0.7, this.ctx.currentTime, 0.2);
  }

  /**
   * Loads and decodes a WAV audio sample file into an AudioBuffer.
   */
  private async loadSample(url: string): Promise<AudioBuffer | null> {
    if (!this.ctx) return null;
    try {
      const response = await fetch(url);
      if (!response.ok) return null;
      const arrayBuffer = await response.arrayBuffer();
      return await this.ctx.decodeAudioData(arrayBuffer);
    } catch {
      return null;
    }
  }

  /**
   * Loads all engine sound and effect files from /audio/.
   */
  private async loadAllSamples(): Promise<void> {
    if (!this.ctx || this.isSamplesLoaded) return;

    const [engine, horn, brake] = await Promise.all([
      this.loadSample('/audio/truck_engine.wav'),
      this.loadSample('/audio/truck_horn.wav'),
      this.loadSample('/audio/air_brake.wav')
    ]);

    this.bufferEngine = engine;
    this.bufferHorn = horn;
    this.bufferAirBrake = brake;
    this.isSamplesLoaded = true;

    if (this.isEngineRunning) {
      this.startEngineSource();
    }
  }

  /**
   * Starts the seamless looped engine source node.
   */
  private startEngineSource(): void {
    if (!this.ctx || !this.engineFilter || !this.bufferEngine || this.srcEngine) return;
    const now = this.ctx.currentTime;

    this.srcEngine = this.ctx.createBufferSource();
    this.srcEngine.buffer = this.bufferEngine;
    this.srcEngine.loop = true;
    this.srcEngine.playbackRate.setValueAtTime(this.currentPitch, now);

    this.srcEngine.connect(this.engineFilter);
    this.srcEngine.start(now);
  }

  /**
   * Starts the continuous truck engine sound.
   */
  public startEngine(): void {
    this.initContext();
    if (!this.ctx || !this.truckSoundGain || this.isEngineRunning) return;

    const now = this.ctx.currentTime;

    // Master Engine Gain Node
    this.engineMasterGain = this.ctx.createGain();
    this.engineMasterGain.gain.setValueAtTime(0.001, now);
    this.engineMasterGain.gain.exponentialRampToValueAtTime(CONFIG.audio.engineVolume, now + 0.25);
    this.engineMasterGain.connect(this.truckSoundGain);

    // Dynamic Tone / Intake Lowpass Filter
    this.engineFilter = this.ctx.createBiquadFilter();
    this.engineFilter.type = 'lowpass';
    this.engineFilter.frequency.setValueAtTime(1200, now);
    this.engineFilter.Q.setValueAtTime(1.5, now);
    this.engineFilter.connect(this.engineMasterGain);

    this.isEngineRunning = true;

    if (this.isSamplesLoaded) {
      this.startEngineSource();
    }
  }

  /**
   * Resets engine sound state back to idle.
   */
  public resetEngine(): void {
    this.currentPitch = 0.85;
    this.targetPitch = 0.85;
    this.wasBrakingHard = false;
  }

  /**
   * Toggles the engine and air-brake sound bus without affecting the horn.
   */
  public toggleTruckSound(): boolean {
    this.isTruckSoundEnabled = !this.isTruckSoundEnabled;
    this.initContext();

    if (this.ctx && this.truckSoundGain) {
      const targetGain = this.isTruckSoundEnabled ? 1 : 0;
      this.truckSoundGain.gain.setTargetAtTime(targetGain, this.ctx.currentTime, 0.025);
    }

    return this.isTruckSoundEnabled;
  }

  /**
   * Plays the authentic truck horn sound effect.
   */
  public playIndianAirHorn(): void {
    this.initContext();
    if (!this.ctx || !this.masterGain || this.isHornPlaying) return;

    this.isHornPlaying = true;
    const now = this.ctx.currentTime;

    if (this.hornNotes.length > 0) {
      this.playMusicalHorn(now);
    } else if (this.bufferHorn) {
      const source = this.ctx.createBufferSource();
      source.buffer = this.bufferHorn;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(0.85, now);
      source.connect(gain);
      gain.connect(this.masterGain);
      source.start(now);

      const duration = this.bufferHorn.duration;
      setTimeout(() => {
        this.isHornPlaying = false;
      }, duration * 1000 + 50);
    } else {
      // Procedural fallback if sample not yet loaded
      this.playSynthHorn(now);
    }
  }

  private playMusicalHorn(now: number): void {
    const step = 0.17;
    const gain = this.ctx!.createGain();
    gain.gain.value = 0.16;
    gain.connect(this.masterGain!);
    this.hornNotes.forEach((note, i) => {
      for (const detune of [-6, 6]) {
        const oscillator = this.ctx!.createOscillator();
        oscillator.type = 'sawtooth';
        oscillator.frequency.value = note;
        oscillator.detune.value = detune;
        oscillator.connect(gain);
        oscillator.start(now + i * step);
        oscillator.stop(now + (i + 0.9) * step + (i === this.hornNotes.length - 1 ? 0.3 : 0));
      }
    });
    setTimeout(() => {
      this.isHornPlaying = false;
      gain.disconnect();
    }, (this.hornNotes.length * step + 0.4) * 1000);
  }

  /**
   * Fallback dual-tone horn synthesizer if audio file is still loading.
   */
  private playSynthHorn(now: number): void {
    if (!this.ctx || !this.masterGain) return;
    const osc1 = this.ctx.createOscillator();
    const osc2 = this.ctx.createOscillator();
    osc1.frequency.setValueAtTime(353, now);
    osc2.frequency.setValueAtTime(531, now);

    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.4, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 1.2);

    osc1.connect(gain);
    osc2.connect(gain);
    gain.connect(this.masterGain);

    osc1.start(now);
    osc2.start(now);
    osc1.stop(now + 1.2);
    osc2.stop(now + 1.2);

    setTimeout(() => {
      this.isHornPlaying = false;
    }, 1250);
  }

  /** Dull thud with a rattle on top. Strength runs from 0 to 1. */
  public playImpact(strength: number): void {
    if (!this.ctx || !this.truckSoundGain) return;
    const now = this.ctx.currentTime;
    const length = Math.floor(this.ctx.sampleRate * 0.45);
    const buffer = this.ctx.createBuffer(1, length, this.ctx.sampleRate);
    const samples = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) samples[i] = (Math.random() * 2 - 1) * Math.exp(-i / length * 7);
    const source = this.ctx.createBufferSource();
    source.buffer = buffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 300 + strength * 1500;
    const gain = this.ctx.createGain();
    gain.gain.value = 0.3 + strength * 0.7;
    source.connect(filter).connect(gain).connect(this.truckSoundGain);
    source.start(now);
  }

  /**
   * Plays the authentic pneumatic air brake release hiss.
   */
  public playAirBrakeHiss(intensity: number = 1.0): void {
    if (!this.ctx || !this.truckSoundGain) return;

    const now = this.ctx.currentTime;
    if (now - this.lastBrakeReleaseTime < 0.8) return;
    this.lastBrakeReleaseTime = now;

    if (this.bufferAirBrake) {
      const source = this.ctx.createBufferSource();
      source.buffer = this.bufferAirBrake;
      const gain = this.ctx.createGain();
      gain.gain.setValueAtTime(CONFIG.audio.airBrakeVolume * Math.min(1.0, intensity), now);
      source.connect(gain);
      gain.connect(this.truckSoundGain);
      source.start(now);
    }
  }

  /**
   * Updates dynamic engine sound playback rate, throttle growl, and gear modulation.
   */
  public update(speedKmh: number, rpm: number, throttle: number, isBraking: boolean, dt: number): void {
    if (!this.ctx || !this.isEngineRunning) return;

    const absSpeed = Math.abs(speedKmh);
    const now = this.ctx.currentTime;

    // 1. The recording was made near idle. Pitch follows the revs from there.
    const { idleRpm, maxRpm } = CONFIG.driveline;
    const load = throttle > 0.05 ? throttle * 0.1 : 0;
    this.targetPitch = 0.85 + (rpm - idleRpm) / (maxRpm - idleRpm) * 0.75 + load;

    // Smooth Pitch / RPM Inertia
    const pitchInterpSpeed = throttle > 0.05 ? 7.5 : 4.5;
    this.currentPitch += (this.targetPitch - this.currentPitch) * Math.min(1, dt * pitchInterpSpeed);

    if (this.srcEngine) {
      this.srcEngine.playbackRate.setTargetAtTime(this.currentPitch, now, 0.04);
    }

    // 2. Dynamic Throttle Roar, Intake Filter & Gain Modulation
    if (this.engineFilter && this.engineMasterGain) {
      // Filter cutoff opens widely under throttle for crisp, throaty diesel bark
      const baseCutoff = 1000 + (this.currentPitch - 0.85) * 800;
      const throttleCutoffBonus = throttle > 0.05 ? throttle * 1800 : 0;
      const targetCutoff = Math.max(800, Math.min(4500, baseCutoff + throttleCutoffBonus));
      this.engineFilter.frequency.setTargetAtTime(targetCutoff, now, 0.05);

      // Engine volume increases on throttle load
      const throttleGainBonus = throttle > 0.05 ? throttle * 0.35 : 0;
      const targetGain = (CONFIG.audio.engineVolume * 0.65) + (throttleGainBonus * CONFIG.audio.engineVolume);
      this.engineMasterGain.gain.setTargetAtTime(targetGain, now, 0.05);
    }

    // 3. Air Brake Release Hiss Triggering
    if (isBraking && absSpeed > 10) {
      this.wasBrakingHard = true;
    } else if (this.wasBrakingHard) {
      if (!isBraking || absSpeed < 2.0) {
        this.playAirBrakeHiss(1.0);
        this.wasBrakingHard = false;
      }
    }
  }
}
