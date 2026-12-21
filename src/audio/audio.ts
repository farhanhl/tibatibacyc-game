import { fetchCachedArrayBuffer } from '../assets/assetCache';
import { BellStyleId, WeatherMode } from '../core/types';

export const KUNTILANAK_AUDIO_URL = './assets/sound/kuntilanak.mp3';
export const CAMERA_AUDIO_URL = './assets/sound/camera.mp3';
export const BGM_MENU_AUDIO_URL = './assets/sound/bgm-menu.mp3';
export const BGM_FREEROAM_AUDIO_URL = './assets/sound/bgm-freeroam.mp3';
export const BGM_RACE_AUDIO_URL = './assets/sound/bgm-race.mp3';
export const BGM_DOWNHILL_AUDIO_URL = './assets/sound/bgm-downhill.mp3';
export const BGM_GARAGE_AUDIO_URL = './assets/sound/bgm-garage.mp3';
export const BGM_COURIER_AUDIO_URL = './assets/sound/bgm-courir-rush.mp3';
export const BGM_COASTAL_GRAVEL_AUDIO_URL = './assets/sound/bgm-coastal-gravel.mp3';
export const CLICK_AUDIO_URL = './assets/sound/click.mp3';
export const HOVER_AUDIO_URL = './assets/sound/hover.mp3';
export const TYPING_AUDIO_URL = './assets/sound/typing.mp3';
export const COUNTDOWN_AUDIO_URL = './assets/sound/countdown.mp3';
export const FINISH_AUDIO_URL = './assets/sound/finish.mp3';
export const ALLIGATOR_AUDIO_URL = './assets/sound/alligator.mp3';
export const BICYCLE_BELL_AUDIO_URL = './assets/sound/bicycle-bell.mp3';
export const CAT_AUDIO_URL = './assets/sound/cat.mp3';
export const CHICKEN_AUDIO_URL = './assets/sound/chicken.mp3';
export const PIG_AUDIO_URL = './assets/sound/pig.mp3';
export const DOG_AUDIO_URL = './assets/sound/dog.mp3';
export const BIKE_CRASH_AUDIO_URL = './assets/sound/bike-crash.mp3';
export const BOAT_ENGINE_AUDIO_URL = './assets/sound/boat-engine.mp3';
export const BOAT_HORN_AUDIO_URL = './assets/sound/boat-horn.mp3';
export const CAR_HORN_AUDIO_URL = './assets/sound/car-horn.mp3';
export const COIN_AUDIO_URL = './assets/sound/coin.mp3';
export const CROWD_CHEER_AUDIO_URL = './assets/sound/crowd-cheer.mp3';
export const DRINK_AUDIO_URL = './assets/sound/drink.mp3';
export const EAT_AUDIO_URL = './assets/sound/eat.mp3';
export const MOTORCYCLE_HORN_AUDIO_URL = './assets/sound/motorcycle-horn.mp3';
export const NOT_ENOUGH_COIN_AUDIO_URL = './assets/object/vehicles/not-enough-coin.mp3';
export const OCEAN_WAVES_AUDIO_URL = './assets/sound/ocean-waves.mp3';
export const ORDER_DING_AUDIO_URL = './assets/sound/order-ding.mp3';
export const TELOLET_AUDIO_URL = './assets/sound/telolet.mp3';
export const WATER_SPLASH_AUDIO_URL = './assets/sound/water-splash.mp3';

export type AnimalSoundKind = 'alligator' | 'cat' | 'pig' | 'dog' | 'chicken';

const ANIMAL_URLS: Record<AnimalSoundKind, string> = {
  alligator: ALLIGATOR_AUDIO_URL,
  cat: CAT_AUDIO_URL,
  pig: PIG_AUDIO_URL,
  dog: DOG_AUDIO_URL,
  chicken: CHICKEN_AUDIO_URL,
};

const ANIMAL_BASE_VOLUMES: Record<AnimalSoundKind, number> = {
  alligator: 0.78,
  cat: 0.75,
  pig: 0.78,
  dog: 0.78,
  chicken: 0.72,
};

const ANIMAL_COOLDOWN_MS: Record<AnimalSoundKind, number> = {
  alligator: 7000,
  cat: 4200,
  pig: 3200,
  dog: 3500,
  chicken: 5500,
};

type SfxKey =
  | 'bike_crash'
  | 'boat_horn'
  | 'car_horn'
  | 'coin'
  | 'crowd_cheer'
  | 'drink'
  | 'eat'
  | 'moto_horn'
  | 'not_enough_coin'
  | 'order_ding'
  | 'telolet'
  | 'water_splash';

const SFX_URLS: Record<SfxKey, string> = {
  bike_crash: BIKE_CRASH_AUDIO_URL,
  boat_horn: BOAT_HORN_AUDIO_URL,
  car_horn: CAR_HORN_AUDIO_URL,
  coin: COIN_AUDIO_URL,
  crowd_cheer: CROWD_CHEER_AUDIO_URL,
  drink: DRINK_AUDIO_URL,
  eat: EAT_AUDIO_URL,
  moto_horn: MOTORCYCLE_HORN_AUDIO_URL,
  not_enough_coin: NOT_ENOUGH_COIN_AUDIO_URL,
  order_ding: ORDER_DING_AUDIO_URL,
  telolet: TELOLET_AUDIO_URL,
  water_splash: WATER_SPLASH_AUDIO_URL,
};

const SFX_KEYS = Object.keys(SFX_URLS) as SfxKey[];

export type BgmTrack =
  | 'none'
  | 'menu'
  | 'freeroam'
  | 'race'
  | 'downhill'
  | 'garage'
  | 'courier'
  | 'coastal_gravel';

const BGM_URLS: Record<Exclude<BgmTrack, 'none'>, string> = {
  menu: BGM_MENU_AUDIO_URL,
  freeroam: BGM_FREEROAM_AUDIO_URL,
  race: BGM_RACE_AUDIO_URL,
  downhill: BGM_DOWNHILL_AUDIO_URL,
  garage: BGM_GARAGE_AUDIO_URL,
  courier: BGM_COURIER_AUDIO_URL,
  coastal_gravel: BGM_COASTAL_GRAVEL_AUDIO_URL,
};

const BGM_VOLUMES: Record<Exclude<BgmTrack, 'none'>, number> = {
  menu: 0.36,
  freeroam: 0.34,
  race: 0.36,
  downhill: 0.38,
  garage: 0.34,
  courier: 0.36,
  coastal_gravel: 0.36,
};

export const ALL_CACHED_AUDIO_URLS: readonly string[] = Array.from(
  new Set<string>([
    './assets/oeoeoeoe.ogg',
    KUNTILANAK_AUDIO_URL,
    CAMERA_AUDIO_URL,
    CLICK_AUDIO_URL,
    HOVER_AUDIO_URL,
    TYPING_AUDIO_URL,
    COUNTDOWN_AUDIO_URL,
    FINISH_AUDIO_URL,
    BICYCLE_BELL_AUDIO_URL,
    BOAT_ENGINE_AUDIO_URL,
    OCEAN_WAVES_AUDIO_URL,
    ...Object.values(ANIMAL_URLS),
    ...Object.values(SFX_URLS),
    ...Object.values(BGM_URLS),
  ])
);

export class ProceduralAudio {
  private ctx: AudioContext | null = null;
  private masterGain: GainNode | null = null;
  private windFilter: BiquadFilterNode | null = null;
  private windGain: GainNode | null = null;
  private draftGain: GainNode | null = null;
  private rainGain: GainNode | null = null;
  private lrtGain: GainNode | null = null;
  private waterGain: GainNode | null = null;
  private gravelGain: GainNode | null = null;
  private anomalyBuffer: AudioBuffer | null = null;
  private anomalyFallback: HTMLAudioElement | null = null;
  private kuntilanakBuffer: AudioBuffer | null = null;
  private kuntilanakFallback: HTMLAudioElement | null = null;
  private cameraBuffer: AudioBuffer | null = null;
  private cameraFallback: HTMLAudioElement | null = null;
  private clickBuffer: AudioBuffer | null = null;
  private clickFallback: HTMLAudioElement | null = null;
  private hoverBuffer: AudioBuffer | null = null;
  private hoverFallback: HTMLAudioElement | null = null;
  private typingBuffer: AudioBuffer | null = null;
  private typingFallback: HTMLAudioElement | null = null;
  private typingSource: AudioBufferSourceNode | null = null;
  private typingActive = false;
  private countdownBuffer: AudioBuffer | null = null;
  private countdownFallback: HTMLAudioElement | null = null;
  private countdownSource: AudioBufferSourceNode | null = null;
  private finishBuffer: AudioBuffer | null = null;
  private finishFallback: HTMLAudioElement | null = null;
  private finishSource: AudioBufferSourceNode | null = null;
  private bellBuffer: AudioBuffer | null = null;
  private bellFallback: HTMLAudioElement | null = null;
  private bellSource: AudioBufferSourceNode | null = null;
  private lastNpcBellMs = 0;
  private animalBuffers: Partial<Record<AnimalSoundKind, AudioBuffer>> = {};
  private animalFallbacks: Partial<Record<AnimalSoundKind, HTMLAudioElement>> = {};
  private animalLastPlayedMs: Record<AnimalSoundKind, number> = {
    alligator: 0,
    cat: 0,
    pig: 0,
    dog: 0,
    chicken: 0,
  };
  private sfxBuffers: Partial<Record<SfxKey, AudioBuffer>> = {};
  private sfxFallbacks: Partial<Record<SfxKey, HTMLAudioElement>> = {};
  private sfxLastPlayedMs: Partial<Record<SfxKey, number>> = {};
  private sfxStopTimers = new Map<SfxKey, number>();
  private exclusiveSources = new Map<string, AudioBufferSourceNode>();
  private boatEngineEl: HTMLAudioElement | null = null;
  private boatEngineActive = false;
  private boatEngineVol = 0.2;
  private oceanWavesEl: HTMLAudioElement | null = null;
  private oceanWavesActive = false;
  private ambiencePaused = false;
  private bgmElements: Partial<Record<Exclude<BgmTrack, 'none'>, HTMLAudioElement>> = {};
  private activeBgmTrack: BgmTrack = 'none';
  private muted = false;
  private bellStyle: BellStyleId = 'classic';
  private initialized = false;
  private ratchetTimer = 0;
  private birdTimer = 2.5;
  private kampungTimer = 2.0;
  private forestBirdTimer = 1.8;
  private skidSoundTimer = 0;
  private noiseBuffer: AudioBuffer | null = null;

  isMuted(): boolean {
    return this.muted;
  }

  toggleMute(): boolean {
    this.muted = !this.muted;
    if (this.masterGain && this.ctx) {
      this.masterGain.gain.setTargetAtTime(this.muted ? 0 : 0.72, this.ctx.currentTime, 0.06);
    }
    if (this.anomalyFallback) {
      this.anomalyFallback.muted = this.muted;
    }
    if (this.kuntilanakFallback) {
      this.kuntilanakFallback.muted = this.muted;
    }
    if (this.cameraFallback) {
      this.cameraFallback.muted = this.muted;
    }
    if (this.clickFallback) {
      this.clickFallback.muted = this.muted;
    }
    if (this.hoverFallback) {
      this.hoverFallback.muted = this.muted;
    }
    if (this.typingFallback) {
      this.typingFallback.muted = this.muted;
    }
    if (this.countdownFallback) {
      this.countdownFallback.muted = this.muted;
    }
    if (this.finishFallback) {
      this.finishFallback.muted = this.muted;
    }
    if (this.bellFallback) {
      this.bellFallback.muted = this.muted;
    }
    for (const el of Object.values(this.animalFallbacks)) {
      if (el) el.muted = this.muted;
    }
    for (const el of Object.values(this.sfxFallbacks)) {
      if (el) el.muted = this.muted;
    }
    for (const el of Object.values(this.bgmElements)) {
      if (el) el.muted = this.muted;
    }
    if (this.boatEngineEl) this.boatEngineEl.muted = this.muted;
    if (this.oceanWavesEl) this.oceanWavesEl.muted = this.muted;
    if (this.muted) {
      this.stopCountdown();
      this.stopTypingSound();
      this.stopFinish();
      this.stopExclusiveSources();
      if (this.bellSource) {
        try {
          this.bellSource.stop();
        } catch {
          // ignore if already stopped
        }
        this.bellSource = null;
      }
      if (this.bellFallback && !this.bellFallback.paused) {
        this.bellFallback.pause();
        this.bellFallback.currentTime = 0;
      }
      for (const el of Object.values(this.animalFallbacks)) {
        if (el && !el.paused) {
          el.pause();
          el.currentTime = 0;
        }
      }
      for (const el of Object.values(this.sfxFallbacks)) {
        if (el && !el.paused) {
          el.pause();
          el.currentTime = 0;
        }
      }
    }
    this.syncBgmPlayback();
    this.syncLoopingAmbience();
    return this.muted;
  }

  private ensureBgmElement(track: Exclude<BgmTrack, 'none'>): HTMLAudioElement {
    let el = this.bgmElements[track];
    if (!el) {
      el = new Audio(BGM_URLS[track]);
      el.loop = true;
      el.preload = 'none';
      el.volume = BGM_VOLUMES[track];
      el.muted = this.muted;
      this.bgmElements[track] = el;
    }
    return el;
  }

  private stopExclusiveSources(onlyKey?: string): void {
    if (onlyKey) {
      const src = this.exclusiveSources.get(onlyKey);
      if (src) {
        try {
          src.stop();
        } catch {
          // ignore
        }
        this.exclusiveSources.delete(onlyKey);
      }
      return;
    }
    for (const src of this.exclusiveSources.values()) {
      try {
        src.stop();
      } catch {
        // ignore
      }
    }
    this.exclusiveSources.clear();
  }

  private syncLoopingAmbience(): void {
    const canPlay = !this.muted && !document.hidden && !this.ambiencePaused;
    if (this.boatEngineEl) {
      if (this.boatEngineActive && canPlay) {
        this.boatEngineEl.muted = false;
        this.boatEngineEl.volume = this.boatEngineVol;
        if (this.boatEngineEl.paused) {
          void this.boatEngineEl.play().catch(() => {});
        }
      } else if (!this.boatEngineEl.paused) {
        this.boatEngineEl.pause();
      }
    }
    if (this.oceanWavesEl) {
      if (this.oceanWavesActive && canPlay) {
        this.oceanWavesEl.muted = false;
        if (this.oceanWavesEl.paused) {
          void this.oceanWavesEl.play().catch(() => {});
        }
      } else if (!this.oceanWavesEl.paused) {
        this.oceanWavesEl.pause();
      }
    }
  }

  updateBoatAmbience(active: boolean, speed = 0): void {
    this.boatEngineActive = active;
    this.boatEngineVol = 0.18 + Math.min(1, Math.abs(speed) / 20) * 0.22;
    if (active && !this.boatEngineEl) {
      const el = new Audio(BOAT_ENGINE_AUDIO_URL);
      el.loop = true;
      el.preload = 'none';
      el.volume = this.boatEngineVol;
      el.muted = this.muted;
      this.boatEngineEl = el;
    }
    this.syncLoopingAmbience();
  }

  setOceanAmbience(active: boolean): void {
    if (active === this.oceanWavesActive && (!active || this.oceanWavesEl)) {
      if (active) this.syncLoopingAmbience();
      return;
    }
    this.oceanWavesActive = active;
    if (active && !this.oceanWavesEl) {
      const el = new Audio(OCEAN_WAVES_AUDIO_URL);
      el.loop = true;
      el.preload = 'none';
      el.volume = 0.22;
      el.muted = this.muted;
      this.oceanWavesEl = el;
    }
    this.syncLoopingAmbience();
  }

  stopTelolet(): void {
    this.stopExclusiveSources('telolet');
    const fb = this.sfxFallbacks.telolet;
    if (fb && !fb.paused) {
      fb.pause();
      fb.currentTime = 0;
    }
  }

  setLoopingAmbiencePaused(paused: boolean): void {
    this.ambiencePaused = paused;
    if (paused) this.stopTypingSound();
    this.syncLoopingAmbience();
  }

  stopLoopingAmbience(): void {
    this.boatEngineActive = false;
    this.oceanWavesActive = false;
    this.ambiencePaused = false;
    this.stopTypingSound();
    this.stopExclusiveSources();
    for (const [key, timer] of this.sfxStopTimers.entries()) {
      window.clearTimeout(timer);
      this.sfxStopTimers.delete(key);
    }
    for (const el of Object.values(this.sfxFallbacks)) {
      if (el && !el.paused) {
        el.pause();
        el.currentTime = 0;
      }
    }
    this.syncLoopingAmbience();
  }

  private ensureSfxFallbacks(): void {
    if (!this.cameraFallback) {
      const cam = new Audio(CAMERA_AUDIO_URL);
      cam.preload = 'auto';
      cam.muted = this.muted;
      this.cameraFallback = cam;
    }
    if (!this.clickFallback) {
      const clk = new Audio(CLICK_AUDIO_URL);
      clk.preload = 'auto';
      clk.muted = this.muted;
      this.clickFallback = clk;
    }
    if (!this.hoverFallback) {
      const hov = new Audio(HOVER_AUDIO_URL);
      hov.preload = 'auto';
      hov.muted = this.muted;
      this.hoverFallback = hov;
    }
    if (!this.typingFallback) {
      const typ = new Audio(TYPING_AUDIO_URL);
      typ.preload = 'auto';
      typ.loop = true;
      typ.volume = 0.34;
      typ.muted = this.muted;
      this.typingFallback = typ;
    }
    if (!this.countdownFallback) {
      const cd = new Audio(COUNTDOWN_AUDIO_URL);
      cd.preload = 'auto';
      cd.muted = this.muted;
      this.countdownFallback = cd;
    }
    if (!this.finishFallback) {
      const fin = new Audio(FINISH_AUDIO_URL);
      fin.preload = 'auto';
      fin.muted = this.muted;
      this.finishFallback = fin;
    }
    if (!this.bellFallback) {
      const bell = new Audio(BICYCLE_BELL_AUDIO_URL);
      bell.preload = 'auto';
      bell.muted = this.muted;
      this.bellFallback = bell;
    }
    for (const kind of ['alligator', 'cat', 'pig', 'dog', 'chicken'] as const) {
      if (!this.animalFallbacks[kind]) {
        const el = new Audio(ANIMAL_URLS[kind]);
        el.preload = 'auto';
        el.muted = this.muted;
        this.animalFallbacks[kind] = el;
      }
    }
    for (const key of SFX_KEYS) {
      if (!this.sfxFallbacks[key]) {
        const el = new Audio(SFX_URLS[key]);
        el.preload = 'none';
        el.muted = this.muted;
        this.sfxFallbacks[key] = el;
      }
    }
  }

  private syncBgmPlayback(): void {
    for (const [track, el] of Object.entries(this.bgmElements)) {
      if (el && track !== this.activeBgmTrack && !el.paused) {
        el.pause();
      }
    }
    if (this.activeBgmTrack !== 'none' && !this.muted && !document.hidden) {
      const el = this.ensureBgmElement(this.activeBgmTrack);
      el.muted = false;
      if (el.paused) {
        void el.play().catch(() => {});
      }
    } else if (this.activeBgmTrack !== 'none') {
      const el = this.bgmElements[this.activeBgmTrack];
      if (el && !el.paused) {
        el.pause();
      }
    }
  }

  setBgmTrack(track: BgmTrack, restart = false): void {
    this.activeBgmTrack = track;
    if (restart && track !== 'none') {
      const el = this.bgmElements[track];
      if (el) el.currentTime = 0;
    }
    this.syncBgmPlayback();
  }

  setMenuBgmActive(active: boolean): void {
    this.setBgmTrack(active ? 'menu' : 'none');
  }

  syncVisibility(hidden: boolean): void {
    if (hidden) {
      for (const el of Object.values(this.bgmElements)) {
        if (el && !el.paused) el.pause();
      }
      if (this.countdownFallback && !this.countdownFallback.paused) {
        this.countdownFallback.pause();
      }
      if (this.finishFallback && !this.finishFallback.paused) {
        this.finishFallback.pause();
      }
      if (this.bellFallback && !this.bellFallback.paused) {
        this.bellFallback.pause();
      }
      for (const el of Object.values(this.animalFallbacks)) {
        if (el && !el.paused) el.pause();
      }
      for (const el of Object.values(this.sfxFallbacks)) {
        if (el && !el.paused) el.pause();
      }
      this.stopExclusiveSources();
      this.stopTypingSound();
      this.syncLoopingAmbience();
    } else {
      this.syncBgmPlayback();
      this.syncLoopingAmbience();
    }
  }

  unlock(): void {
    this.ensureSfxFallbacks();
    if (this.initialized) {
      if (this.ctx && this.ctx.state === 'suspended') {
        void this.ctx.resume();
      }
      if (this.activeBgmTrack !== 'none' && !this.muted && !document.hidden) {
        this.syncBgmPlayback();
      }
      return;
    }

    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;

    const ctx = new AudioCtx();
    this.ctx = ctx;
    if (ctx.state === 'suspended') {
      void ctx.resume();
    }

    const master = ctx.createGain();
    master.gain.value = this.muted ? 0 : 0.72;
    master.connect(ctx.destination);
    this.masterGain = master;

    // Wind & tire roll noise
    const bufferSize = ctx.sampleRate * 2;
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    this.noiseBuffer = buffer;
    const data = buffer.getChannelData(0);
    let b0 = 0;
    let b1 = 0;
    for (let i = 0; i < bufferSize; i++) {
      const w = Math.random() * 2 - 1;
      b0 = 0.99 * b0 + w * 0.04;
      b1 = 0.92 * b1 + w * 0.08;
      data[i] = (b0 + b1) * 0.35;
    }

    const src = ctx.createBufferSource();
    src.buffer = buffer;
    src.loop = true;

    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 320;
    filter.Q.value = 0.7;

    const wGain = ctx.createGain();
    wGain.gain.value = 0.0001;

    src.connect(filter);
    filter.connect(wGain);
    wGain.connect(master);
    src.start();

    this.windFilter = filter;
    this.windGain = wGain;

    // Subtle drafting hum
    const osc = ctx.createOscillator();
    osc.type = 'sine';
    osc.frequency.value = 146.83;
    const dGain = ctx.createGain();
    dGain.gain.value = 0.0001;
    osc.connect(dGain);
    dGain.connect(master);
    osc.start();
    this.draftGain = dGain;

    // Subtle rain / drizzle ambience
    const rFilter = ctx.createBiquadFilter();
    rFilter.type = 'bandpass';
    rFilter.frequency.value = 1350;
    rFilter.Q.value = 0.65;
    const rGain = ctx.createGain();
    rGain.gain.value = 0.0001;
    src.connect(rFilter);
    rFilter.connect(rGain);
    rGain.connect(master);
    this.rainGain = rGain;

    // Subtle LRT train pass rumble & Kalimalang water murmur
    const lrtFilter = ctx.createBiquadFilter();
    lrtFilter.type = 'lowpass';
    lrtFilter.frequency.value = 115;
    const lrtG = ctx.createGain();
    lrtG.gain.value = 0.0001;
    src.connect(lrtFilter);
    lrtFilter.connect(lrtG);
    lrtG.connect(master);
    this.lrtGain = lrtG;

    const wtrFilter = ctx.createBiquadFilter();
    wtrFilter.type = 'bandpass';
    wtrFilter.frequency.value = 680;
    wtrFilter.Q.value = 0.8;
    const wtrG = ctx.createGain();
    wtrG.gain.value = 0.0001;
    src.connect(wtrFilter);
    wtrFilter.connect(wtrG);
    wtrG.connect(master);
    this.waterGain = wtrG;

    const grvFilter = ctx.createBiquadFilter();
    grvFilter.type = 'bandpass';
    grvFilter.frequency.value = 480;
    grvFilter.Q.value = 0.7;
    const grvG = ctx.createGain();
    grvG.gain.value = 0.0001;
    src.connect(grvFilter);
    grvFilter.connect(grvG);
    grvG.connect(master);
    this.gravelGain = grvG;

    // Preload oeoeoeoe.ogg for Pesepeda Anomali
    this.anomalyFallback = new Audio('./assets/oeoeoeoe.ogg');
    this.anomalyFallback.preload = 'auto';
    void this.decodeCachedAudio(ctx, './assets/oeoeoeoe.ogg').then((decoded) => {
      if (decoded) this.anomalyBuffer = decoded;
    });

    // Load Kuntilanak jumpscare audio (public/assets/sound/kuntilanak.mp3)
    this.kuntilanakFallback = new Audio(KUNTILANAK_AUDIO_URL);
    this.kuntilanakFallback.preload = 'auto';
    this.kuntilanakFallback.muted = this.muted;
    void this.decodeCachedAudio(ctx, KUNTILANAK_AUDIO_URL).then((decoded) => {
      if (decoded) this.kuntilanakBuffer = decoded;
    });

    // Preload camera.mp3 & click.mp3
    void this.decodeCachedAudio(ctx, CAMERA_AUDIO_URL).then((decoded) => {
      if (decoded) this.cameraBuffer = decoded;
    });

    void this.decodeCachedAudio(ctx, CLICK_AUDIO_URL).then((decoded) => {
      if (decoded) this.clickBuffer = decoded;
    });

    void this.decodeCachedAudio(ctx, HOVER_AUDIO_URL).then((decoded) => {
      if (decoded) this.hoverBuffer = decoded;
    });

    void this.decodeCachedAudio(ctx, TYPING_AUDIO_URL).then((decoded) => {
      if (decoded) this.typingBuffer = decoded;
    });

    void this.decodeCachedAudio(ctx, COUNTDOWN_AUDIO_URL).then((decoded) => {
      if (decoded) this.countdownBuffer = decoded;
    });

    void this.decodeCachedAudio(ctx, FINISH_AUDIO_URL).then((decoded) => {
      if (decoded) this.finishBuffer = decoded;
    });

    void this.decodeCachedAudio(ctx, BICYCLE_BELL_AUDIO_URL).then((decoded) => {
      if (decoded) this.bellBuffer = decoded;
    });

    for (const kind of ['alligator', 'cat', 'pig', 'dog', 'chicken'] as const) {
      void this.decodeCachedAudio(ctx, ANIMAL_URLS[kind]).then((decoded) => {
        if (decoded) this.animalBuffers[kind] = decoded;
      });
    }

    for (const key of SFX_KEYS) {
      void this.decodeCachedAudio(ctx, SFX_URLS[key]).then((decoded) => {
        if (decoded) this.sfxBuffers[key] = decoded;
      });
    }

    this.initialized = true;
    if (this.activeBgmTrack !== 'none' && !this.muted && !document.hidden) {
      this.syncBgmPlayback();
    }
  }

  private async decodeCachedAudio(ctx: AudioContext, url: string): Promise<AudioBuffer | null> {
    try {
      const buf = await fetchCachedArrayBuffer(url);
      return await ctx.decodeAudioData(buf.slice(0));
    } catch {
      return null;
    }
  }

  updateRace(
    speed: number,
    drafting: boolean,
    sprinting: boolean,
    coasting: boolean,
    active: boolean,
    dt: number,
    weather: WeatherMode = 'cerah'
  ): void {
    if (!this.ctx || !this.windFilter || !this.windGain || !this.draftGain) return;
    const now = this.ctx.currentTime;
    const norm = Math.min(1, Math.max(0, speed / 26));
    const freq = 240 + norm * 920 + (sprinting ? 220 : 0);
    const gain = active ? 0.015 + norm * 0.14 + (sprinting ? 0.04 : 0) : 0.0001;

    this.windFilter.frequency.setTargetAtTime(freq, now, 0.08);
    this.windGain.gain.setTargetAtTime(gain, now, 0.08);
    this.draftGain.gain.setTargetAtTime(active && drafting ? 0.055 : 0.0001, now, 0.09);
    if (this.rainGain) {
      this.rainGain.gain.setTargetAtTime(
        active && weather === 'gerimis' ? 0.028 : 0.0001,
        now,
        0.25
      );
    }
    if (!active) {
      if (this.lrtGain) this.lrtGain.gain.setTargetAtTime(0.0001, now, 0.25);
      if (this.waterGain) this.waterGain.gain.setTargetAtTime(0.0001, now, 0.25);
      if (this.gravelGain) this.gravelGain.gain.setTargetAtTime(0.0001, now, 0.25);
    }

    if (this.skidSoundTimer > 0) this.skidSoundTimer = Math.max(0, this.skidSoundTimer - dt);

    // Subtle morning bird chirps
    if (active && !this.muted && weather === 'cerah') {
      this.birdTimer -= dt;
      if (this.birdTimer <= 0) {
        this.birdTimer = 3.8 + Math.random() * 3.5;
        this.playBirdChirp();
      }
    }

    // Subtle freehub ratchet click when coasting
    if (active && !this.muted && coasting && speed > 6) {
      this.ratchetTimer += dt * (8 + speed * 1.1);
      if (this.ratchetTimer >= 1) {
        this.ratchetTimer = 0;
        this.tone(1850, 'triangle', 0.014, 0.025);
      }
    }
  }

  setBellStyle(style: BellStyleId): void {
    this.bellStyle = style;
  }

  updateFreeRoamAmbience(
    nearLrt: boolean,
    nearWater: boolean,
    inKampung: boolean,
    inForest: boolean,
    onGravelSpeed: number,
    dt: number,
    active: boolean,
    nearShops = false,
    coasting = false,
    speed = 0
  ): void {
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.lrtGain) {
      const lrtTarget = active && nearLrt ? 0.055 : active && nearShops ? 0.016 : 0.0001;
      this.lrtGain.gain.setTargetAtTime(lrtTarget, now, 0.25);
    }
    if (this.waterGain) {
      this.waterGain.gain.setTargetAtTime(active && nearWater ? 0.032 : 0.0001, now, 0.25);
    }
    if (this.gravelGain) {
      const targetGrv =
        active && onGravelSpeed > 1.2
          ? 0.015 + Math.min(1, onGravelSpeed / 18) * 0.06
          : 0.0001;
      this.gravelGain.gain.setTargetAtTime(targetGrv, now, 0.12);
    }
    if (active && !this.muted && coasting && speed > 7.5) {
      this.ratchetTimer += dt * (speed * 1.45);
      if (this.ratchetTimer >= 1) {
        this.ratchetTimer = 0;
        this.tone(1850, 'triangle', 0.012, 0.02);
      }
    }
    if (active && !this.muted && inKampung) {
      this.kampungTimer -= dt;
      if (this.kampungTimer <= 0) {
        this.kampungTimer = 5.5 + Math.random() * 4.5;
        this.playKampungChirp();
      }
    }
    if (active && !this.muted && inForest) {
      this.forestBirdTimer -= dt;
      if (this.forestBirdTimer <= 0) {
        this.forestBirdTimer = 2.0 + Math.random() * 2.4;
        this.playForestBird();
      }
    }
  }

  private playForestBird(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const base = 2400 + Math.random() * 900;
    for (let k = 0; k < 3; k++) {
      const start = now + k * 0.11;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(base + k * 220, start);
      osc.frequency.exponentialRampToValueAtTime(base + 820, start + 0.07);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.026, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.095);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.11);
    }
  }

  private playKampungChirp(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const notes = [880, 1175, 1320, 990];
    notes.forEach((f, idx) => {
      if (!this.ctx || !this.masterGain) return;
      const start = now + idx * 0.095;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(f, start);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.028, start + 0.015);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.09);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.1);
    });
  }

  playSegmentStart(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.tone(587.33, 'triangle', 0.12, 0.14);
    setTimeout(() => this.tone(880, 'triangle', 0.12, 0.18), 80);
  }

  playMedal(gold: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const notes = gold ? [587.33, 739.99, 880, 1174.66] : [440, 554.37, 659.25];
    notes.forEach((n, idx) => {
      setTimeout(() => this.tone(n, 'sine', 0.14, 0.45), idx * 85);
    });
  }

  playInteract(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.tone(523.25, 'sine', 0.11, 0.14);
    setTimeout(() => this.tone(783.99, 'sine', 0.11, 0.18), 65);
  }

  private playBirdChirp(): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    for (let k = 0; k < 2; k++) {
      const start = now + k * 0.14;
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(2850 + k * 250, start);
      osc.frequency.exponentialRampToValueAtTime(3850, start + 0.08);
      g.gain.setValueAtTime(0.0001, start);
      g.gain.exponentialRampToValueAtTime(0.022, start + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, start + 0.1);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(start);
      osc.stop(start + 0.11);
    }
  }

  playBicycleBell(volumeScale = 1.0, styleOverride?: BellStyleId): void {
    if (this.muted) return;
    const style = styleOverride ?? this.bellStyle;
    const scale = Math.max(0.15, Math.min(1.2, volumeScale));
    if (style === 'double_ding') {
      const ringPing = (delayMs: number) => {
        setTimeout(() => {
          this.tone(1320, 'sine', 0.11 * scale, 0.16);
          this.tone(1760, 'sine', 0.07 * scale, 0.14);
        }, delayMs);
      };
      ringPing(0);
      ringPing(120);
      return;
    }
    if (style === 'mini_telolet') {
      if (
        this.playClip('telolet', {
          volume: 0.76 * scale,
          maxDurSec: 2.6,
          cooldownMs: 450,
          exclusiveKey: 'telolet',
        })
      ) {
        return;
      }
      const notes = [523.25, 659.25, 783.99, 659.25];
      notes.forEach((n, idx) => {
        setTimeout(() => {
          this.tone(n, 'sawtooth', 0.075 * scale, 0.1);
        }, idx * 95);
      });
      return;
    }
    if (this.ctx && this.masterGain && this.bellBuffer) {
      if (this.bellSource) {
        try {
          this.bellSource.stop();
        } catch {
          // ignore if already stopped
        }
        this.bellSource = null;
      }
      const src = this.ctx.createBufferSource();
      src.buffer = this.bellBuffer;
      const g = this.ctx.createGain();
      g.gain.value = 0.78 * scale;
      src.connect(g);
      g.connect(this.masterGain);
      src.onended = () => {
        if (this.bellSource === src) {
          this.bellSource = null;
        }
      };
      this.bellSource = src;
      src.start();
      return;
    }
    this.ensureSfxFallbacks();
    if (this.bellFallback) {
      this.bellFallback.currentTime = 0;
      this.bellFallback.volume = Math.min(1, 0.72 * scale);
      void this.bellFallback.play().catch(() => {});
      return;
    }
    if (!this.ctx || !this.masterGain) return;
    const ringOnce = (delaySec: number): void => {
      if (!this.ctx || !this.masterGain) return;
      const t = this.ctx.currentTime + delaySec;
      const partials = [
        { freq: 2680, vol: 0.13 * scale, dur: 0.28 },
        { freq: 5360, vol: 0.06 * scale, dur: 0.2 },
        { freq: 7120, vol: 0.035 * scale, dur: 0.14 },
      ];
      for (const p of partials) {
        const osc = this.ctx.createOscillator();
        const g = this.ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(p.freq, t);
        g.gain.setValueAtTime(0.0001, t);
        g.gain.exponentialRampToValueAtTime(p.vol, t + 0.008);
        g.gain.exponentialRampToValueAtTime(0.0001, t + p.dur);
        osc.connect(g);
        g.connect(this.masterGain);
        osc.start(t);
        osc.stop(t + p.dur + 0.02);
      }
    };
    ringOnce(0);
    ringOnce(0.115);
  }

  playNearbyCyclistBell(distRatio = 1.0): void {
    if (this.muted) return;
    const now = performance.now();
    if (now - this.lastNpcBellMs < 3800) return;
    this.lastNpcBellMs = now;
    const scale = 0.42 + 0.36 * Math.max(0, Math.min(1, distRatio));
    if (this.ctx && this.masterGain && this.bellBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.bellBuffer;
      const g = this.ctx.createGain();
      g.gain.value = 0.72 * scale;
      src.connect(g);
      g.connect(this.masterGain);
      src.start();
      return;
    }
    this.ensureSfxFallbacks();
    if (this.bellFallback && this.bellFallback.paused) {
      this.bellFallback.currentTime = 0;
      this.bellFallback.volume = Math.min(1, 0.65 * scale);
      void this.bellFallback.play().catch(() => {});
    }
  }

  private playClip(
    key: SfxKey,
    opts: { volume?: number; maxDurSec?: number; cooldownMs?: number; exclusiveKey?: string } = {}
  ): boolean {
    if (this.muted) return false;
    const nowMs = performance.now();
    const cooldown = opts.cooldownMs ?? 0;
    const last = this.sfxLastPlayedMs[key] ?? 0;
    if (cooldown > 0 && nowMs - last < cooldown) return true;
    this.sfxLastPlayedMs[key] = nowMs;

    const vol = Math.max(0.05, Math.min(1.2, opts.volume ?? 0.8));
    const buf = this.sfxBuffers[key];
    if (this.ctx && this.masterGain && buf) {
      if (opts.exclusiveKey) {
        this.stopExclusiveSources(opts.exclusiveKey);
      }
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain();
      const now = this.ctx.currentTime;
      g.gain.setValueAtTime(vol, now);
      src.connect(g);
      g.connect(this.masterGain);
      if (opts.exclusiveKey) {
        const exKey = opts.exclusiveKey;
        this.exclusiveSources.set(exKey, src);
        src.onended = () => {
          if (this.exclusiveSources.get(exKey) === src) {
            this.exclusiveSources.delete(exKey);
          }
        };
      }
      src.start(now);
      if (opts.maxDurSec && buf.duration > opts.maxDurSec) {
        const fadeStart = now + Math.max(0.05, opts.maxDurSec - 0.28);
        g.gain.setValueAtTime(vol, fadeStart);
        g.gain.exponentialRampToValueAtTime(0.0001, now + opts.maxDurSec);
        src.stop(now + opts.maxDurSec + 0.02);
      }
      return true;
    }

    this.ensureSfxFallbacks();
    const fb = this.sfxFallbacks[key];
    if (fb) {
      const prevTimer = this.sfxStopTimers.get(key);
      if (prevTimer !== undefined) {
        window.clearTimeout(prevTimer);
        this.sfxStopTimers.delete(key);
      }
      fb.currentTime = 0;
      fb.volume = Math.min(1, vol);
      void fb.play().catch(() => {});
      if (opts.maxDurSec) {
        const tid = window.setTimeout(() => {
          this.sfxStopTimers.delete(key);
          if (!fb.paused) {
            fb.pause();
            fb.currentTime = 0;
          }
        }, Math.round(opts.maxDurSec * 1000));
        this.sfxStopTimers.set(key, tid);
      }
      return true;
    }
    return false;
  }

  playAnimalSound(kind: AnimalSoundKind, volumeScale = 1.0, force = false): void {
    if (this.muted) return;
    const now = performance.now();
    const cooldown = force ? 1200 : ANIMAL_COOLDOWN_MS[kind];
    if (now - this.animalLastPlayedMs[kind] < cooldown) return;
    this.animalLastPlayedMs[kind] = now;

    const scale = Math.max(0.25, Math.min(1.15, volumeScale));
    const baseVol = ANIMAL_BASE_VOLUMES[kind];
    const buf = this.animalBuffers[kind];
    if (this.ctx && this.masterGain && buf) {
      const src = this.ctx.createBufferSource();
      src.buffer = buf;
      const g = this.ctx.createGain();
      const tNow = this.ctx.currentTime;
      const gainVal = baseVol * scale;
      g.gain.setValueAtTime(gainVal, tNow);
      src.connect(g);
      g.connect(this.masterGain);
      src.start(tNow);
      if (kind === 'chicken' && buf.duration > 3.2) {
        g.gain.setValueAtTime(gainVal, tNow + 2.95);
        g.gain.exponentialRampToValueAtTime(0.0001, tNow + 3.2);
        src.stop(tNow + 3.22);
      }
      return;
    }
    this.ensureSfxFallbacks();
    const fallback = this.animalFallbacks[kind];
    if (fallback) {
      fallback.currentTime = 0;
      fallback.volume = Math.min(1, baseVol * scale);
      void fallback.play().catch(() => {});
    }
  }

  playSpeedBump(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.tone(95, 'sine', 0.11, 0.09);
    setTimeout(() => this.tone(75, 'sine', 0.1, 0.09), 65);
  }

  playMenuClick(): void {
    this.unlock();
    if (this.muted) return;
    if (this.ctx && this.masterGain && this.clickBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.clickBuffer;
      const g = this.ctx.createGain();
      g.gain.value = 0.78;
      src.connect(g);
      g.connect(this.masterGain);
      src.start();
      return;
    }
    this.ensureSfxFallbacks();
    if (this.clickFallback) {
      this.clickFallback.currentTime = 0;
      this.clickFallback.volume = 0.65;
      void this.clickFallback.play().catch(() => {});
    }
  }

  playMenuHover(): void {
    if (this.muted) return;
    if (this.ctx && this.ctx.state === 'running' && this.masterGain && this.hoverBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.hoverBuffer;
      const g = this.ctx.createGain();
      g.gain.value = 0.55;
      src.connect(g);
      g.connect(this.masterGain);
      src.start();
      return;
    }
    this.ensureSfxFallbacks();
    if (this.hoverFallback) {
      this.hoverFallback.currentTime = 0;
      this.hoverFallback.volume = 0.5;
      void this.hoverFallback.play().catch(() => {});
    }
  }

  startTypingSound(): void {
    if (this.muted || document.hidden || this.typingActive) return;
    this.typingActive = true;
    if (this.ctx && this.ctx.state === 'running' && this.masterGain && this.typingBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.typingBuffer;
      src.loop = true;
      const g = this.ctx.createGain();
      g.gain.value = 0.32;
      src.connect(g);
      g.connect(this.masterGain);
      src.start();
      this.typingSource = src;
      return;
    }
    this.ensureSfxFallbacks();
    if (this.typingFallback) {
      this.typingFallback.loop = true;
      this.typingFallback.volume = 0.32;
      this.typingFallback.muted = this.muted;
      this.typingFallback.currentTime = 0;
      void this.typingFallback.play().catch(() => {
        this.typingActive = false;
      });
    }
  }

  stopTypingSound(): void {
    this.typingActive = false;
    if (this.typingSource) {
      try {
        this.typingSource.stop();
        this.typingSource.disconnect();
      } catch {
        // ignore if already stopped
      }
      this.typingSource = null;
    }
    if (this.typingFallback) {
      if (!this.typingFallback.paused) {
        this.typingFallback.pause();
      }
      this.typingFallback.currentTime = 0;
    }
  }

  playCameraShutter(): void {
    if (this.muted) return;
    if (this.ctx && this.masterGain && this.cameraBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.cameraBuffer;
      const g = this.ctx.createGain();
      g.gain.value = 0.95;
      src.connect(g);
      g.connect(this.masterGain);
      src.start();
      return;
    }
    if (this.cameraFallback) {
      this.cameraFallback.currentTime = 0;
      this.cameraFallback.volume = 0.85;
      void this.cameraFallback.play().catch(() => {});
      return;
    }
    if (!this.ctx || !this.masterGain) return;
    this.playNoiseBurst(1800, 0.12, 0.04);
    setTimeout(() => this.playNoiseBurst(2600, 0.1, 0.045), 45);
  }

  playSplash(): void {
    if (this.muted) return;
    if (this.playClip('water_splash', { volume: 0.78, cooldownMs: 260 })) return;
    if (!this.ctx || !this.masterGain) return;
    this.playNoiseBurst(1100, 0.14, 0.22);
  }

  playCatMeow(): void {
    if (this.muted) return;
    if ((this.ctx && this.masterGain && this.animalBuffers.cat) || this.animalFallbacks.cat) {
      this.playAnimalSound('cat', 1.0, true);
      return;
    }
    this.ensureSfxFallbacks();
    if (this.animalFallbacks.cat) {
      this.playAnimalSound('cat', 1.0, true);
      return;
    }
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(780, now);
    osc.frequency.exponentialRampToValueAtTime(1060, now + 0.08);
    osc.frequency.exponentialRampToValueAtTime(600, now + 0.22);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.11, now + 0.03);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.24);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  playSkid(): void {
    if (!this.ctx || !this.masterGain || this.muted || this.skidSoundTimer > 0) return;
    this.skidSoundTimer = 0.22;
    this.playNoiseBurst(1900, 0.09, 0.16);
  }

  playCleanLanding(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.tone(180, 'triangle', 0.09, 0.14);
    setTimeout(() => this.tone(540, 'sine', 0.08, 0.12), 55);
  }

  playHardLanding(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.tone(72, 'sawtooth', 0.12, 0.15);
    this.playNoiseBurst(420, 0.14, 0.18);
  }

  playRockClatter(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.playNoiseBurst(1250, 0.09, 0.1);
  }

  updateDownhillAmbience(
    speed: number,
    airborne: boolean,
    surface: string,
    windKmh: number,
    nearPlane: boolean,
    dt: number,
    active: boolean,
    weather: WeatherMode = 'cerah',
    coasting = false
  ): void {
    this.updateRace(speed * (airborne ? 1.25 : 1.0), false, airborne, coasting, active, dt, weather);
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    if (this.gravelGain) {
      const rough = surface === 'rock_garden' || surface === 'loose_dirt' || surface === 'mud';
      const targetGrv = active && !airborne && rough && speed > 2 ? 0.02 + Math.min(1, speed / 22) * 0.065 : 0.0001;
      this.gravelGain.gain.setTargetAtTime(targetGrv, now, 0.1);
    }
    if (this.lrtGain) {
      const planeVol = active && (nearPlane || windKmh > 10) ? 0.032 : 0.0001;
      this.lrtGain.gain.setTargetAtTime(planeVol, now, 0.25);
    }
  }

  playCheer(volumeScale = 1.0): void {
    if (this.muted) return;
    if (
      this.playClip('crowd_cheer', {
        volume: 0.78 * volumeScale,
        maxDurSec: 3.8,
        cooldownMs: 2500,
        exclusiveKey: 'crowd_cheer',
      })
    ) {
      return;
    }
    if (!this.ctx || !this.masterGain) return;
    this.playNoiseBurst(900, 0.13, 1.5);
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((n, idx) => {
      setTimeout(() => this.tone(n, 'sine', 0.15, 0.95), idx * 100);
    });
  }

  private playNoiseBurst(freq: number, volume: number, duration: number): void {
    if (!this.ctx || !this.masterGain || !this.noiseBuffer) return;
    const now = this.ctx.currentTime;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = freq;
    filter.Q.value = 0.9;
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(volume, now + 0.015);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    src.connect(filter);
    filter.connect(g);
    g.connect(this.masterGain);
    src.start(now);
    src.stop(now + duration + 0.03);
  }

  playAnomalyAudio(): void {
    if (this.muted) return;
    if (this.ctx && this.masterGain && this.anomalyBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.anomalyBuffer;
      const g = this.ctx.createGain();
      g.gain.value = 2.4;
      src.connect(g);
      g.connect(this.masterGain);
      src.start();
      return;
    }
    if (this.anomalyFallback) {
      this.anomalyFallback.currentTime = 0;
      this.anomalyFallback.volume = 1.0;
      void this.anomalyFallback.play().catch(() => {});
    }
  }

  playHorn(isMoto: boolean): void {
    if (this.muted) return;
    if (
      this.playClip(isMoto ? 'moto_horn' : 'car_horn', {
        volume: isMoto ? 0.78 : 0.76,
        cooldownMs: isMoto ? 320 : 450,
      })
    ) {
      return;
    }
    if (!this.ctx || !this.masterGain) return;
    if (isMoto) {
      // Crisp Indonesian "Tin-tin!"
      this.tone(660, 'triangle', 0.085, 0.065);
      setTimeout(() => this.tone(700, 'triangle', 0.09, 0.075), 90);
    } else {
      this.tone(370, 'sawtooth', 0.065, 0.14);
      this.tone(465, 'sawtooth', 0.055, 0.14);
    }
  }

  stopCountdown(): void {
    if (this.countdownSource) {
      try {
        this.countdownSource.stop();
      } catch {
        // ignore if already stopped
      }
      this.countdownSource = null;
    }
    if (this.countdownFallback) {
      this.countdownFallback.pause();
      this.countdownFallback.currentTime = 0;
    }
  }

  playCountdownTrack(): void {
    this.stopCountdown();
    if (this.muted) return;
    if (this.ctx && this.masterGain && this.countdownBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.countdownBuffer;
      const g = this.ctx.createGain();
      g.gain.value = 0.88;
      src.connect(g);
      g.connect(this.masterGain);
      src.onended = () => {
        if (this.countdownSource === src) {
          this.countdownSource = null;
        }
      };
      this.countdownSource = src;
      src.start();
      return;
    }
    this.ensureSfxFallbacks();
    if (this.countdownFallback) {
      this.countdownFallback.currentTime = 0;
      this.countdownFallback.volume = 0.82;
      void this.countdownFallback.play().catch(() => {});
    }
  }

  playCountdown(go: boolean): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.tone(go ? 880 : 440, 'triangle', 0.14, go ? 0.38 : 0.18);
  }

  playBoost(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.tone(392, 'triangle', 0.12, 0.35);
    setTimeout(() => this.tone(587.33, 'sine', 0.12, 0.45), 55);
  }

  playCloseCall(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.tone(783.99, 'sine', 0.1, 0.32);
    setTimeout(() => this.tone(1046.5, 'sine', 0.1, 0.42), 55);
  }

  playHazardBump(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.tone(110, 'sawtooth', 0.14, 0.22);
  }

  playHop(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(210, now);
    osc.frequency.exponentialRampToValueAtTime(360, now + 0.12);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(0.09, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + 0.16);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playLand(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.tone(95, 'sine', 0.08, 0.09);
  }

  playOvertake(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.tone(659.25, 'sine', 0.09, 0.25);
  }

  playLapBell(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.tone(1046.5, 'sine', 0.16, 0.85);
    setTimeout(() => this.tone(1046.5, 'sine', 0.14, 0.9), 150);
  }

  stopFinish(): void {
    if (this.finishSource) {
      try {
        this.finishSource.stop();
      } catch {
        // ignore if already stopped
      }
      this.finishSource = null;
    }
    if (this.finishFallback) {
      this.finishFallback.pause();
      this.finishFallback.currentTime = 0;
    }
  }

  playFinish(podium: boolean): void {
    this.stopFinish();
    if (this.muted) return;
    if (this.ctx && this.masterGain && this.finishBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.finishBuffer;
      const g = this.ctx.createGain();
      g.gain.value = 0.9;
      src.connect(g);
      g.connect(this.masterGain);
      src.onended = () => {
        if (this.finishSource === src) {
          this.finishSource = null;
        }
      };
      this.finishSource = src;
      src.start();
      return;
    }
    this.ensureSfxFallbacks();
    if (this.finishFallback) {
      this.finishFallback.currentTime = 0;
      this.finishFallback.volume = 0.84;
      void this.finishFallback.play().catch(() => {});
      return;
    }
    if (!this.ctx || !this.masterGain) return;
    const notes = podium ? [523.25, 659.25, 783.99, 1046.5] : [392, 493.88, 587.33];
    notes.forEach((n, idx) => {
      setTimeout(() => this.tone(n, 'sine', 0.15, 0.95), idx * 100);
    });
  }

  playEasterEggSound(kind: 'bigfoot' | 'pocong' | 'kuntilanak'): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    const now = this.ctx.currentTime;
    if (kind === 'bigfoot') {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(95, now);
      osc.frequency.exponentialRampToValueAtTime(48, now + 0.55);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.18, now + 0.04);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.6);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.65);
      this.playNoiseBurst(260, 0.08, 0.35);
    } else if (kind === 'pocong') {
      this.tone(587.33, 'triangle', 0.11, 0.28);
      setTimeout(() => this.tone(554.37, 'triangle', 0.1, 0.32), 110);
      setTimeout(() => this.tone(440, 'triangle', 0.09, 0.45), 230);
    } else {
      const osc = this.ctx.createOscillator();
      const g = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(880, now);
      osc.frequency.linearRampToValueAtTime(640, now + 0.18);
      osc.frequency.linearRampToValueAtTime(760, now + 0.34);
      osc.frequency.exponentialRampToValueAtTime(490, now + 0.68);
      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.12, now + 0.05);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);
      osc.connect(g);
      g.connect(this.masterGain);
      osc.start(now);
      osc.stop(now + 0.76);
    }
  }

  playKuntilanakJumpscare(): void {
    if (this.muted) return;
    if (this.ctx && this.masterGain && this.kuntilanakBuffer) {
      const src = this.ctx.createBufferSource();
      src.buffer = this.kuntilanakBuffer;
      const g = this.ctx.createGain();
      g.gain.value = 0.95;
      src.connect(g);
      g.connect(this.masterGain);
      src.start();
      return;
    }
    if (this.kuntilanakFallback) {
      this.kuntilanakFallback.currentTime = 0;
      this.kuntilanakFallback.volume = 0.9;
      void this.kuntilanakFallback.play().catch(() => {});
      return;
    }
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const screech = this.ctx.createOscillator();
    const screechGain = this.ctx.createGain();
    screech.type = 'sawtooth';
    screech.frequency.setValueAtTime(1120, now);
    screech.frequency.linearRampToValueAtTime(620, now + 0.18);
    screech.frequency.linearRampToValueAtTime(940, now + 0.38);
    screech.frequency.exponentialRampToValueAtTime(380, now + 1.05);
    screechGain.gain.setValueAtTime(0.0001, now);
    screechGain.gain.exponentialRampToValueAtTime(0.24, now + 0.04);
    screechGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.1);
    screech.connect(screechGain);
    screechGain.connect(this.masterGain);
    screech.start(now);
    screech.stop(now + 1.15);

    const sub = this.ctx.createOscillator();
    const subGain = this.ctx.createGain();
    sub.type = 'triangle';
    sub.frequency.setValueAtTime(90, now);
    sub.frequency.exponentialRampToValueAtTime(36, now + 0.45);
    subGain.gain.setValueAtTime(0.0001, now);
    subGain.gain.exponentialRampToValueAtTime(0.32, now + 0.02);
    subGain.gain.exponentialRampToValueAtTime(0.0001, now + 0.55);
    sub.connect(subGain);
    subGain.connect(this.masterGain);
    sub.start(now);
    sub.stop(now + 0.6);

    this.playNoiseBurst(780, 0.14, 0.35);
  }

  playTelolet(): void {
    if (this.muted) return;
    if (
      this.playClip('telolet', {
        volume: 0.82,
        maxDurSec: 4.5,
        cooldownMs: 1200,
        exclusiveKey: 'telolet',
      })
    ) {
      return;
    }
    if (!this.ctx || !this.masterGain) return;
    const notes = [523.25, 659.25, 783.99, 659.25, 880, 783.99];
    notes.forEach((freq, idx) => {
      setTimeout(() => {
        this.tone(freq, 'sawtooth', 0.08, 0.14);
        this.tone(freq * 1.5, 'triangle', 0.04, 0.12);
      }, idx * 95);
    });
  }

  playBikeCrash(): void {
    if (this.muted) return;
    if (this.playClip('bike_crash', { volume: 0.85, cooldownMs: 450 })) return;
    this.playHardLanding();
  }

  playBoatHorn(): void {
    if (this.muted) return;
    if (
      this.playClip('boat_horn', {
        volume: 0.82,
        maxDurSec: 3.4,
        cooldownMs: 1800,
        exclusiveKey: 'boat_horn',
      })
    ) {
      return;
    }
    if (!this.ctx || !this.masterGain) return;
    this.tone(165, 'sawtooth', 0.12, 0.45);
    this.tone(220, 'sawtooth', 0.09, 0.45);
  }

  playOrderDing(): void {
    if (this.muted) return;
    if (this.playClip('order_ding', { volume: 0.82, cooldownMs: 300 })) return;
    this.playSegmentStart();
  }

  playDrink(): void {
    if (this.muted) return;
    if (this.playClip('drink', { volume: 0.82, cooldownMs: 400 })) return;
    if (!this.ctx || !this.masterGain) return;
    this.tone(620, 'sine', 0.08, 0.09);
    setTimeout(() => this.tone(880, 'sine', 0.09, 0.12), 80);
  }

  playEat(): void {
    if (this.muted) return;
    if (this.playClip('eat', { volume: 0.85, cooldownMs: 400 })) return;
    if (!this.ctx || !this.masterGain) return;
    this.playNoiseBurst(1200, 0.08, 0.12);
  }

  playTrainCrossingBell(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.tone(740, 'square', 0.05, 0.09);
    setTimeout(() => this.tone(740, 'square', 0.05, 0.09), 140);
  }

  playGerobakChime(): void {
    if (!this.ctx || !this.masterGain || this.muted) return;
    this.tone(1320, 'triangle', 0.06, 0.08);
    setTimeout(() => this.tone(1320, 'triangle', 0.05, 0.08), 110);
  }

  playSlingshotWhoosh(): void {
    if (this.muted) return;
    this.playNoiseBurst(1100, 0.16, 0.28);
    this.tone(520, 'sine', 0.09, 0.12);
    setTimeout(() => this.tone(780, 'sine', 0.08, 0.15), 75);
  }

  playWhipSwoosh(): void {
    if (this.muted) return;
    this.playNoiseBurst(740, 0.11, 0.16);
    this.tone(360, 'triangle', 0.06, 0.12);
  }

  playCoinEarned(): void {
    if (this.muted) return;
    if (this.playClip('coin', { volume: 0.78, cooldownMs: 140 })) return;
    this.tone(987.77, 'sine', 0.08, 0.09);
    setTimeout(() => this.tone(1318.51, 'sine', 0.09, 0.14), 70);
  }

  playNotEnoughCoin(): void {
    if (this.muted) return;
    if (this.playClip('not_enough_coin', { volume: 0.82, cooldownMs: 250 })) return;
    this.playHazardBump();
  }

  playCarHornShort(): void {
    if (this.muted) return;
    if (this.playClip('car_horn', { volume: 0.62, maxDurSec: 0.75, cooldownMs: 550 })) return;
    this.tone(415, 'sawtooth', 0.06, 0.12);
    this.tone(523, 'sawtooth', 0.05, 0.12);
  }

  playWaterStationSip(): void {
    this.playDrink();
  }

  private tone(freq: number, type: OscillatorType, volume: number, duration: number): void {
    if (!this.ctx || !this.masterGain) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const g = this.ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    g.gain.setValueAtTime(0.0001, now);
    g.gain.exponentialRampToValueAtTime(volume, now + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(g);
    g.connect(this.masterGain);
    osc.start(now);
    osc.stop(now + duration + 0.04);
  }
}
