import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { AnomalyCyclist, AnomalyPeloton, LongAnomalyBike, TallAnomalyBike } from './anomaly';
import { ProceduralAudio } from './audio';
import { buildCity } from './city';
import { CyclistMesh, WalkingRiderMesh } from './cyclist';
import { StreetEvents } from './events';
import {
  FreeRoamCallbacks,
  FreeRoamSimulation,
  FreeRoamWorld,
  getForestRiverX,
  isInForest,
} from './freeroam';
import { HudController } from './hud';
import { WeatherController } from './indonesia';
import { InputController } from './input';
import { createInitialRacers, RaceCallbacks, RaceSimulation } from './race';
import { CityTrack } from './track';
import { CityLife } from './traffic';
import { BikeType, CameraMode, GameMode, GamePhase, SaveData, TimeOfDay, TrackSample } from './types';
import { setVehicleNightMode } from './vehicles';

const SAVE_KEY = 'tibatiba_cyc_save_v1';

function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(SAVE_KEY);
    if (raw) return JSON.parse(raw) as SaveData;
  } catch {
    // ignore storage errors
  }
  return { bestTime: null, bestRank: null, racesWon: 0 };
}

function writeSave(data: SaveData): void {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
  } catch {
    // ignore storage errors
  }
}

function main(): void {
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const hud = new HudController();

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
  } catch {
    hud.showLoadingError('Unable to start. Enable WebGL 2 and reload.');
    return;
  }

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#cfe3f0', 0.00072);

  const camera = new THREE.PerspectiveCamera(
    65,
    window.innerWidth / window.innerHeight,
    0.3,
    2600
  );

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.floor(window.innerWidth * 0.5), Math.floor(window.innerHeight * 0.5)),
    0.20,
    0.45,
    0.88
  );
  composer.addPass(bloomPass);
  composer.addPass(new OutputPass());

  // Crisp Indonesian Morning Sunlight (~06:45 WIB)
  const hemi = new THREE.HemisphereLight('#bfe6ff', '#6c7a6e', 1.25);
  scene.add(hemi);

  const sunDir = new THREE.Vector3(-0.58, 0.28, -0.76).normalize();
  const sun = new THREE.DirectionalLight('#fff2cc', 2.2);
  sun.position.copy(sunDir).multiplyScalar(400);
  scene.add(sun);

  // Track, City, Traffic & Pedestrians, Racers (inside raceWorldGroup so Free Roam can swap worlds)
  const raceWorldGroup = new THREE.Group();
  scene.add(raceWorldGroup);

  const track = new CityTrack(raceWorldGroup);
  const city = buildCity(raceWorldGroup, track);
  scene.add(city.skyDome); // Keep sky dome visible in both Race and Free Roam
  const cityLife = new CityLife(raceWorldGroup, track);
  const weather = new WeatherController(scene);
  const sim = new RaceSimulation();
  const audio = new ProceduralAudio();
  const anomaly = new AnomalyCyclist(raceWorldGroup);
  const anomalyPeloton = new AnomalyPeloton(raceWorldGroup);
  const longAnomaly = new LongAnomalyBike(raceWorldGroup);
  const tallAnomaly = new TallAnomalyBike(raceWorldGroup);
  const streetEvents = new StreetEvents(raceWorldGroup, track, (x, z, r) =>
    track.isClearOfShortcuts(x, z, r)
  );

  let selectedBike: BikeType = 'roadbike';
  let gameMode: GameMode = 'race';
  let racers = createInitialRacers(selectedBike);
  const cyclistMeshes = racers.map((r) => new CyclistMesh(raceWorldGroup, r));
  let player = racers.find((r) => r.isPlayer)!;
  let finishModalTimer: number | null = null;

  let freeRoamWorld: FreeRoamWorld | null = null;
  let freeRoamSim: FreeRoamSimulation | null = null;
  let freeRoamPlayerMesh: CyclistMesh | null = null;
  let freeRoamWalkerMesh: WalkingRiderMesh | null = null;

  let phase: GamePhase = 'title';
  let cameraMode: CameraMode = 'chase';
  let timeOfDay: TimeOfDay = 'pagi';
  let countdownTimer = 0;
  let lastBeep = 4;
  let save = loadSave();

  hud.initMinimap(track, racers);
  hud.setMode('race');
  hud.hideLoading();

  const infoModal = document.getElementById('info-modal');
  const openInfoModal = (): void => {
    if (infoModal) infoModal.hidden = false;
  };
  const closeInfoModal = (): void => {
    if (infoModal) infoModal.hidden = true;
  };

  const isMobileTouch = (): boolean =>
    window.matchMedia('(hover: none) and (pointer: coarse)').matches;

  const tryLockLandscape = (): void => {
    if (!isMobileTouch()) return;
    try {
      const orient = screen.orientation as unknown as { lock?: (mode: string) => Promise<void> };
      orient?.lock?.('landscape')?.catch(() => { });
    } catch {
      // iOS Safari / browsers without Orientation Lock fall back to #rotate-lock CSS overlay
    }
  };

  const requestFullscreenSafe = (): boolean => {
    const doc = document as Document & { webkitFullscreenElement?: Element };
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      tryLockLandscape();
      return true;
    }
    const el = document.documentElement as HTMLElement & {
      webkitRequestFullscreen?: () => Promise<void> | void;
    };
    try {
      if (el.requestFullscreen) {
        el.requestFullscreen({ navigationUI: 'hide' })
          .then(tryLockLandscape)
          .catch(tryLockLandscape);
        return true;
      }
      if (el.webkitRequestFullscreen) {
        Promise.resolve(el.webkitRequestFullscreen())
          .then(tryLockLandscape)
          .catch(tryLockLandscape);
        return true;
      }
    } catch {
      // Unsupported (e.g., iPhone Safari tab)
    }
    tryLockLandscape();
    return false;
  };

  const tryEnterMobileFullscreen = (): void => {
    if (!isMobileTouch()) return;
    requestFullscreenSafe();
  };

  window.addEventListener(
    'touchend',
    () => {
      tryEnterMobileFullscreen();
    },
    { passive: true }
  );

  const ensureFreeRoamWorld = (): void => {
    if (freeRoamWorld) return;
    freeRoamWorld = new FreeRoamWorld();
    freeRoamWorld.setWeather(weather.mode);
    freeRoamWorld.setTimeOfDay(timeOfDay);
    freeRoamSim = new FreeRoamSimulation(selectedBike);
    freeRoamPlayerMesh = new CyclistMesh(freeRoamWorld.group, freeRoamSim.player);
    freeRoamPlayerMesh.setHeadlightActive(timeOfDay === 'malam');
    freeRoamWalkerMesh = new WalkingRiderMesh(freeRoamWorld.group, freeRoamSim.player);
    freeRoamWalkerMesh.root.visible = false;
    scene.add(freeRoamWorld.group);
    hud.initFreeRoamMinimap(freeRoamWorld);
  };

  const applyGameMode = (mode: GameMode): void => {
    gameMode = mode;
    hud.setMode(mode);
    document
      .querySelectorAll('#mode-picker .mode-opt')
      .forEach((el) => el.classList.toggle('active', (el as HTMLElement).dataset.mode === mode));

    if (mode === 'freeroam') {
      ensureFreeRoamWorld();
      raceWorldGroup.visible = false;
      if (freeRoamWorld) freeRoamWorld.group.visible = true;
      if (freeRoamSim && freeRoamPlayerMesh) {
        freeRoamSim.player.bikeType = selectedBike;
        freeRoamSim.stats.bikeType = selectedBike;
        freeRoamPlayerMesh.setBikeType(selectedBike);
      }
    } else {
      raceWorldGroup.visible = true;
      if (freeRoamWorld) freeRoamWorld.group.visible = false;
    }
  };

  const openGarage = (): void => {
    if (phase !== 'title' && phase !== 'paused' && phase !== 'finished') return;
    closeInfoModal();
    hud.hideModal();
    tryEnterMobileFullscreen();
    audio.unlock();
    phase = 'garage';
    player.bikeType = selectedBike;
    cyclistMeshes.forEach((m, i) => {
      m.root.visible = racers[i].isPlayer;
      if (racers[i].isPlayer) m.setBikeType(selectedBike);
    });
    if (freeRoamSim && freeRoamPlayerMesh) {
      freeRoamSim.player.bikeType = selectedBike;
      freeRoamPlayerMesh.setBikeType(selectedBike);
      freeRoamPlayerMesh.setRiderVisible(true);
    }
    if (freeRoamWalkerMesh) {
      freeRoamWalkerMesh.root.visible = false;
    }
    hud.setDismounted(false);
    hud.enterGarage();
    hud.updateGarageStats(selectedBike);
  };

  const backToTitle = (): void => {
    if (phase !== 'garage') return;
    phase = 'title';
    cyclistMeshes.forEach((m) => {
      m.root.visible = true;
    });
    hud.leaveGarageToTitle();
  };

  const launchPlay = (): void => {
    if (phase !== 'garage' && phase !== 'title') return;
    closeInfoModal();
    tryEnterMobileFullscreen();
    audio.unlock();
    if (gameMode === 'freeroam') {
      ensureFreeRoamWorld();
      if (freeRoamSim && freeRoamWorld && freeRoamPlayerMesh) {
        freeRoamSim.reset(selectedBike, freeRoamWorld);
        freeRoamPlayerMesh.setBikeType(selectedBike);
        freeRoamPlayerMesh.setRiderVisible(true);
        if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
        hud.setDismounted(false);
        hud.initFreeRoamMinimap(freeRoamWorld);
      }
      phase = 'racing';
      hud.enterCountdown();
      hud.setCountdownText(null);
      hud.showToast('Jalan-Jalan — Tekan [F] untuk Turun Sepeda!', 2.6);
      return;
    }

    player.bikeType = selectedBike;
    sim.stats.bikeType = selectedBike;
    cyclistMeshes.forEach((m, i) => {
      m.root.visible = true;
      m.setBikeType(racers[i].bikeType);
    });
    phase = 'countdown';
    countdownTimer = 3.2;
    lastBeep = 4;
    hud.enterCountdown();
  };

  const restartRace = (): void => {
    tryEnterMobileFullscreen();
    if (finishModalTimer !== null) {
      clearTimeout(finishModalTimer);
      finishModalTimer = null;
    }
    if (gameMode === 'freeroam') {
      ensureFreeRoamWorld();
      if (freeRoamSim && freeRoamWorld && freeRoamPlayerMesh) {
        freeRoamSim.reset(selectedBike, freeRoamWorld);
        freeRoamPlayerMesh.setBikeType(selectedBike);
        freeRoamPlayerMesh.setRiderVisible(true);
        if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
        hud.setDismounted(false);
        hud.initFreeRoamMinimap(freeRoamWorld);
      }
      phase = 'racing';
      hud.enterCountdown();
      hud.setCountdownText(null);
      hud.showToast('Jalan-Jalan Dimulai Ulang!', 2.0);
      return;
    }

    racers = createInitialRacers(selectedBike);
    player = racers.find((r) => r.isPlayer)!;
    cyclistMeshes.forEach((m, i) => m.setBikeType(racers[i].bikeType));
    sim.reset(selectedBike);
    cityLife.reset();
    anomaly.reset();
    anomalyPeloton.reset();
    longAnomaly.reset();
    tallAnomaly.reset();
    streetEvents.reset();
    hud.initMinimap(track, racers);
    phase = 'countdown';
    countdownTimer = 3.2;
    lastBeep = 4;
    hud.enterCountdown();
  };

  const togglePause = (): void => {
    if (infoModal && !infoModal.hidden) {
      closeInfoModal();
      return;
    }
    if (phase === 'racing') {
      phase = 'paused';
      if (gameMode === 'freeroam' && freeRoamSim) {
        hud.showFreeRoamPauseModal(freeRoamSim);
      } else {
        hud.showPauseModal(player, sim.raceTime);
      }
    } else if (phase === 'paused') {
      phase = 'racing';
      hud.hideModal();
    }
  };

  const cycleCamera = (): void => {
    if (phase !== 'racing' && phase !== 'countdown') return;
    const order: CameraMode[] = ['chase', 'low', 'helmet'];
    cameraMode = order[(order.indexOf(cameraMode) + 1) % order.length];
    const label: Record<CameraMode, string> = {
      chase: 'Kamera: Jarak Jauh',
      low: 'Kamera: Jarak Dekat',
      helmet: 'Kamera: Sudut Pandang',
    };
    hud.showToast(label[cameraMode], 1.5);
  };

  const toggleMute = (): void => {
    audio.unlock();
    hud.setMuted(audio.toggleMute());
  };

  const applyAtmosphereNow = (): void => {
    weather.applyAtmosphere(
      weather.mode,
      timeOfDay,
      scene,
      city.skyMat,
      track.roadMat,
      hemi,
      sun,
      bloomPass
    );
    const isNight = timeOfDay === 'malam';
    setVehicleNightMode(isNight);
    freeRoamWorld?.setTimeOfDay(timeOfDay);
    cyclistMeshes.forEach((m) => m.setHeadlightActive(isNight));
    freeRoamPlayerMesh?.setHeadlightActive(isNight);
  };

  const toggleWeather = (): void => {
    const next = weather.mode === 'cerah' ? 'gerimis' : 'cerah';
    weather.mode = next;
    applyAtmosphereNow();
    streetEvents.setWeather(next);
    freeRoamWorld?.setWeather(next);
    hud.setWeather(next);
    hud.showToast(
      next === 'gerimis' ? 'Cuaca: Habis Hujan (Aspal Basah)' : 'Cuaca: Cerah',
      2.0
    );
  };

  const cycleTimeOfDay = (): void => {
    const order: TimeOfDay[] = ['pagi', 'sore', 'malam'];
    timeOfDay = order[(order.indexOf(timeOfDay) + 1) % order.length];
    applyAtmosphereNow();
    hud.setTimeOfDay(timeOfDay);
    const label: Record<TimeOfDay, string> = {
      pagi: 'Waktu: Pagi 06:45 WIB',
      sore: 'Waktu: Sore Senja Bekasi',
      malam: 'Waktu: Night Ride Bekasi! 🌙',
    };
    hud.showToast(label[timeOfDay], 2.0);
  };

  const input = new InputController({
    onTogglePause: togglePause,
    onToggleMute: toggleMute,
    onCycleCamera: cycleCamera,
    onToggleWeather: toggleWeather,
    onCycleTimeOfDay: cycleTimeOfDay,
    onToggleSecretTurbo: () => {
      if (phase === 'racing') {
        if (gameMode === 'freeroam' && freeRoamSim) {
          freeRoamSim.secretTurbo = !freeRoamSim.secretTurbo;
        } else {
          sim.secretTurbo = !sim.secretTurbo;
        }
      }
    },
    onRestart: () => {
      if (phase === 'racing' || phase === 'paused' || phase === 'finished') {
        restartRace();
      }
    },
    onStartFromKey: () => {
      if (phase === 'title') openGarage();
      else if (phase === 'garage') launchPlay();
    },
    onToggleDismount: () => {
      if (gameMode === 'freeroam' && phase === 'racing' && freeRoamSim && freeRoamWorld) {
        freeRoamSim.toggleDismount(freeRoamWorld, freeRoamCallbacks);
      }
    },
    onInteract: () => {
      if (gameMode === 'freeroam' && phase === 'racing' && freeRoamSim && freeRoamWorld) {
        freeRoamSim.tryInteract(freeRoamWorld, freeRoamCallbacks);
      }
    },
  });

  document.querySelectorAll<HTMLButtonElement>('#mode-picker .mode-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.mode as GameMode | undefined;
      if (m) applyGameMode(m);
    });
  });

  document.querySelectorAll<HTMLButtonElement>('#bike-picker .bike-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      const b = btn.dataset.bike as BikeType | undefined;
      if (!b) return;
      selectedBike = b;
      player.bikeType = b;
      sim.stats.bikeType = b;
      cyclistMeshes[player.id]?.setBikeType(b);
      if (freeRoamSim && freeRoamPlayerMesh) {
        freeRoamSim.player.bikeType = b;
        freeRoamSim.stats.bikeType = b;
        freeRoamPlayerMesh.setBikeType(b);
      }
      hud.updateGarageStats(b);
      document
        .querySelectorAll('#bike-picker .bike-opt')
        .forEach((el) => el.classList.toggle('active', el === btn));
    });
  });

  document.getElementById('start-race-btn')?.addEventListener('click', () => {
    applyGameMode('race');
    openGarage();
  });
  document.getElementById('start-freeroam-btn')?.addEventListener('click', () => {
    applyGameMode('freeroam');
    openGarage();
  });
  document.getElementById('info-start-btn')?.addEventListener('click', openGarage);
  document.getElementById('garage-go-btn')?.addEventListener('click', launchPlay);
  document.getElementById('garage-back-btn')?.addEventListener('click', backToTitle);
  document.getElementById('controls-btn')?.addEventListener('click', openInfoModal);
  document.getElementById('info-close-btn')?.addEventListener('click', closeInfoModal);
  document.getElementById('fullscreen-btn')?.addEventListener('click', () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      if (document.exitFullscreen) void document.exitFullscreen().catch(() => { });
      else if (doc.webkitExitFullscreen) void doc.webkitExitFullscreen();
      return;
    }
    const ok = requestFullscreenSafe();
    if (!ok) {
      window.alert(
        'Browser ini (seperti Safari iPhone) tidak mendukung Layar Penuh otomatis di tab. Tekan Share (↑) → Add to Home Screen untuk bermain layar penuh.'
      );
    }
  });
  document.getElementById('btn-cam')?.addEventListener('click', (e) => {
    (e.currentTarget as HTMLElement).blur();
    cycleCamera();
  });
  document.getElementById('btn-weather')?.addEventListener('click', (e) => {
    (e.currentTarget as HTMLElement).blur();
    toggleWeather();
  });
  document.getElementById('btn-time')?.addEventListener('click', (e) => {
    (e.currentTarget as HTMLElement).blur();
    cycleTimeOfDay();
  });
  document.getElementById('btn-sound')?.addEventListener('click', (e) => {
    (e.currentTarget as HTMLElement).blur();
    toggleMute();
  });
  document.getElementById('btn-pause')?.addEventListener('click', (e) => {
    (e.currentTarget as HTMLElement).blur();
    togglePause();
  });
  document.getElementById('btn-resume')?.addEventListener('click', togglePause);
  document.getElementById('btn-finish-roam')?.addEventListener('click', () => {
    if (gameMode === 'freeroam' && freeRoamSim) {
      phase = 'finished';
      hud.showFreeRoamFinishModal(freeRoamSim);
    }
  });
  document.getElementById('btn-restart')?.addEventListener('click', restartRace);
  document.getElementById('btn-mode')?.addEventListener('click', () => {
    openGarage();
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && phase === 'racing') {
      togglePause();
    }
  });

  const callbacks: RaceCallbacks = {
    onBoostPad: () => {
      audio.playBoost();
      hud.showToast('Boost Strip', 1.2);
    },
    onCloseCall: (kind) => {
      audio.playCloseCall();
      if (kind === 'moto' || kind === 'car' || kind === 'emak') {
        audio.playHorn(kind !== 'car');
      }
      const label =
        kind === 'emak'
          ? 'Emak-Emak Sein Kanan Belok Kiri!'
          : kind === 'moto'
            ? 'Near Miss Motor!'
            : kind === 'car'
              ? 'Near Miss Mobil!'
              : 'Close Call!';
      hud.showToast(`${label}  +Stamina`, 1.5);
    },
    onHop: () => {
      audio.playHop();
    },
    onLand: () => {
      audio.playLand();
    },
    onHopClear: () => {
      audio.playCloseCall();
      hud.showToast('Bunnyhop Clear!  +Stamina', 1.4);
    },
    onWheelieBonus: () => {
      audio.playCloseCall();
      hud.showToast('🔥 Wheelie Keren!  +Stamina', 1.5);
    },
    onSkid: () => {
      audio.playSkid();
      track.sampleRacerPose(player, sampleTmp);
      const skidPos = sampleTmp.pos
        .clone()
        .addScaledVector(sampleTmp.right, track.getRacerLat(player))
        .addScaledVector(sampleTmp.tangent, -0.7);
      streetEvents.spawnSkidPuff(skidPos);
    },
    onBell: (reactedCount) => {
      audio.playBicycleBell();
      hud.showToast(
        reactedCount > 0 ? 'Kring-Kring! Jalan Terbuka' : 'Kring-Kring!',
        1.1
      );
    },
    onSidewalkHop: () => {
      hud.showToast('Naik Trotoar!', 1.2);
    },
    onShortcutEnter: (name) => {
      hud.showToast(`Jalan Tikus — ${name}!`, 1.7);
    },
    onShortcutExit: () => {
      audio.playBoost();
      hud.showToast('Potong Jalur!  +Boost', 1.5);
    },
    onSpeedBumpHit: () => {
      audio.playSpeedBump();
      hud.showToast('Polisi Tidur!', 1.1);
    },
    onSpeedBumpClear: () => {
      audio.playCloseCall();
      hud.showToast('Lompati Polisi Tidur!  +Boost', 1.4);
    },
    onHazardHit: () => {
      audio.playHazardBump();
      hud.showToast('Clipped Cone!', 1.3);
    },
    onTrafficBump: (kind) => {
      audio.playHorn(kind === 'moto');
      audio.playHazardBump();
      hud.showToast(kind === 'moto' ? 'Senggol Motor!' : 'Senggol Mobil!', 1.4);
    },
    onOvertake: (newRank) => {
      audio.playOvertake();
      hud.showToast(`Naik ke P${newRank}`, 1.3);
    },
    onLap: (lap) => {
      audio.playLapBell();
      hud.showToast(lap === 2 ? 'Putaran Terakhir!' : `Lap ${lap}`, 2.2);
    },
    onDistrictChange: (district) => {
      hud.showToast(district.title, 2.0);
    },
    onFinish: (rank, finishTime) => {
      if (phase === 'finished') return;
      phase = 'finished';
      if (rank <= 3) {
        audio.playCheer();
        track.sampleRacerPose(player, sampleTmp);
        const partyPos = sampleTmp.pos
          .clone()
          .addScaledVector(sampleTmp.right, track.getRacerLat(player));
        streetEvents.spawnConfetti(partyPos);
        hud.showToast(`🏆 PODIUM JUARA ${rank}!`, 2.2);
      } else {
        audio.playFinish(false);
      }
      const isBetterRank = save.bestRank === null || rank < save.bestRank;
      const isBetterTime =
        save.bestTime === null || (rank <= (save.bestRank ?? 99) && finishTime < save.bestTime);
      if (isBetterRank || isBetterTime) {
        save = {
          bestRank: save.bestRank === null ? rank : Math.min(save.bestRank, rank),
          bestTime: save.bestTime === null ? finishTime : Math.min(save.bestTime, finishTime),
          racesWon: save.racesWon + (rank === 1 ? 1 : 0),
        };
        writeSave(save);
      }
      const statsCopy = { ...sim.stats };
      const delayMs = rank <= 3 ? 1400 : 350;
      finishModalTimer = window.setTimeout(() => {
        finishModalTimer = null;
        if (phase === 'finished') {
          hud.showFinishModal(racers, player, statsCopy);
        }
      }, delayMs);
    },
  };

  const handleResizeOrRotate = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloomPass.resolution.set(Math.floor(w * 0.5), Math.floor(h * 0.5));

    if (isMobileTouch() && h > w && phase === 'racing') {
      togglePause();
    }
  };
  window.addEventListener('resize', handleResizeOrRotate);
  window.addEventListener('orientationchange', handleResizeOrRotate);

  const sampleTmp: TrackSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };
  const camPos = new THREE.Vector3(0, 6, 250);
  const camTarget = new THREE.Vector3(0, 2, 220);
  const desiredCamPos = new THREE.Vector3();
  const desiredTarget = new THREE.Vector3();

  const freeRoamCallbacks: FreeRoamCallbacks = {
    onSpotFound: (spot, foundCount, total) => {
      audio.playOvertake();
      hud.showToast(`📍 ${spot.name} (${foundCount}/${total}) +Boost!`, 2.2);
    },
    onAllSpotsFound: () => {
      audio.playCheer();
      hud.showToast('🏆 Semua 7 Spot Bekasi Ditemukan!', 2.8);
    },
    onCoffeeBoost: (shopName) => {
      audio.playBoost();
      hud.showToast(`☕ Kopi Boost di ${shopName}! +Stamina`, 2.0);
    },
    onRampLaunch: () => {
      audio.playHop();
      hud.showToast('🚀 Ramp Launch Alun-Alun!', 1.5);
    },
    onHop: () => {
      audio.playHop();
    },
    onLand: () => {
      audio.playLand();
    },
    onWheelieBonus: () => {
      audio.playCloseCall();
      hud.showToast('🔥 Wheelie Keren!  +Stamina', 1.5);
    },
    onSkid: (pos) => {
      audio.playSkid();
      streetEvents.spawnSkidPuff(pos);
    },
    onBell: (reacted) => {
      audio.playBicycleBell();
      hud.showToast(reacted > 0 ? 'Kring-Kring! Jalan Terbuka' : 'Kring-Kring!', 1.1);
    },
    onTrafficBump: (kind) => {
      audio.playHorn(kind === 'moto');
      audio.playHazardBump();
      hud.showToast(kind === 'moto' ? 'Senggol Motor!' : 'Senggol Mobil!', 1.4);
    },
    onZoneChange: (zoneName) => {
      hud.showToast(zoneName, 1.8);
    },
    onDismount: () => {
      hud.setDismounted(true);
      hud.showToast('Turun dari Sepeda — Jalan Kaki ([F] Naik lagi)', 2.0);
    },
    onMount: () => {
      hud.setDismounted(false);
      hud.showToast('Naik Sepeda!', 1.2);
    },
    onTooFarFromBike: (distMeters) => {
      hud.showToast(`Terlalu jauh dari sepeda (${distMeters}m)`, 1.5);
    },
    onNearMiss: (kind, combo) => {
      audio.playCloseCall();
      audio.playHorn(kind !== 'car');
      const label =
        kind === 'emak'
          ? 'Emak-Emak Sein Kanan Belok Kiri!'
          : kind === 'moto'
            ? 'Near Miss Motor!'
            : 'Near Miss Mobil!';
      hud.showToast(`${label} ${combo >= 2 ? `(${combo}×)` : '+Stamina'}`, 1.5);
    },
    onCombo: (label, count) => {
      hud.showToast(`⚡ COMBO ${count}× — ${label}!`, 1.4);
    },
    onSegmentStart: (seg) => {
      audio.playSegmentStart();
      hud.showToast(`🏁 SEGMEN DIMULAI: ${seg.name} (Gold ${seg.goldSec}s)`, 2.2);
    },
    onSegmentFinish: (seg, timeSec, medal, isPb) => {
      audio.playMedal(medal === 'GOLD');
      const medalTag = medal ? ` · 🏅 ${medal}` : '';
      const pbTag = isPb ? ' · NEW PB!' : '';
      hud.showToast(`⏱️ ${seg.name}: ${timeSec.toFixed(2)}s${medalTag}${pbTag}`, 2.8);
    },
    onMissionStart: (mission) => {
      audio.playSegmentStart();
      hud.showToast(`🎯 MISI: ${mission.desc} (${mission.timeLimitSec}s)`, 2.5);
    },
    onMissionComplete: (mission) => {
      audio.playMedal(true);
      hud.showToast(`✅ MISI SELESAI: ${mission.title}! +Full Stamina`, 2.6);
    },
    onMissionFail: (mission) => {
      audio.playHazardBump();
      hud.showToast(`⏱️ Waktu Habis: ${mission.title}`, 2.0);
    },
    onPhotoSnap: (source, label) => {
      audio.playCameraShutter();
      hud.triggerCameraFlash();
      hud.showToast(
        source === 'pose' ? `📸 Foto Gowes di ${label}!` : '📸 Pose Keren CFD! +Stamina',
        1.8
      );
    },
    onCatHit: () => {
      audio.playCatMeow();
      hud.showToast('🐈 Kucing Oren Nyebrang di Gang!', 1.5);
    },
    onCatClear: () => {
      audio.playCloseCall();
      hud.showToast('🐈 Lompati Kucing Oren! +Boost', 1.5);
    },
    onSpeedBumpHit: () => {
      audio.playSpeedBump();
      hud.showToast('Polisi Tidur Gang Harapan!', 1.1);
    },
    onSpeedBumpClear: () => {
      audio.playCloseCall();
      hud.showToast('Lompati Polisi Tidur! +Boost', 1.4);
    },
    onBikeSwap: (newBike) => {
      audio.playInteract();
      selectedBike = newBike;
      freeRoamPlayerMesh?.setBikeType(newBike);
      const label =
        newBike === 'roadbike'
          ? 'Roadbike'
          : newBike === 'fixie'
            ? 'Fixie'
            : newBike === 'gravel'
              ? 'Gravel'
              : 'Seli';
      hud.showToast(`🚲 Ganti Sepeda: ${label}!`, 1.8);
    },
    onShopOrder: (shopName, item) => {
      audio.playInteract();
      hud.showToast(`☕ Pesan ${item} di ${shopName}! +Full Stamina & Buff`, 2.4);
    },
    onLogHit: () => {
      audio.playSpeedBump();
      hud.showToast('🪵 Tersandung Batang Kayu!', 1.2);
    },
    onLogClear: () => {
      audio.playCloseCall();
      hud.showToast('🪵 Lompati Batang Kayu! +Boost', 1.4);
    },
    onWildlifeHit: (animalName) => {
      audio.playHazardBump();
      hud.showToast(`🦌 Kaget! Hampir Nabrak ${animalName}!`, 1.5);
    },
    onWildlifeClear: (animalName) => {
      audio.playCloseCall();
      hud.showToast(`🦎 Lompati ${animalName}! +Boost`, 1.5);
    },
    onWaterSplash: (isMud) => {
      audio.playSplash();
      hud.showToast(isMud ? '💦 Cipratan Lumpur Trail!' : '💦 Terjang Sungai Hutan Kota!', 1.3);
    },
  };

  let prevTime = performance.now();
  let elapsed = 0;
  const roamPosTmp = new THREE.Vector3();
  const bikePosTmp = new THREE.Vector3();
  const roamFwdTmp = new THREE.Vector3();
  const roamRightTmp = new THREE.Vector3();
  const worldUpVec = new THREE.Vector3(0, 1, 0);

  const animate = (now: number): void => {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) * 0.001));
    prevTime = now;

    if (phase === 'paused') {
      audio.updateRace(0, false, false, false, false, dt);
      audio.updateFreeRoamAmbience(false, false, false, false, 0, dt, false);
      composer.render();
      return;
    }

    elapsed += dt;
    city.skyMat.uniforms.uTime.value = elapsed;
    weather.update(dt, camera.position);

    if (gameMode === 'freeroam' && freeRoamWorld && freeRoamSim && freeRoamPlayerMesh) {
      freeRoamWorld.update(dt, elapsed);

      if (phase === 'racing') {
        const roamInput = input.sample();
        freeRoamSim.step(roamInput, freeRoamWorld, freeRoamCallbacks, dt);
        audio.updateRace(
          Math.abs(freeRoamSim.player.speed),
          freeRoamSim.player.drafting,
          freeRoamSim.player.sprinting,
          freeRoamSim.player.coasting,
          !freeRoamSim.onFoot,
          dt,
          weather.mode
        );
        const nearLrt = freeRoamWorld.isNearLrtTrain(freeRoamSim.x, freeRoamSim.z);
        const inForest = isInForest(freeRoamSim.x, freeRoamSim.z);
        const nearForestRiver =
          inForest && Math.abs(freeRoamSim.x - getForestRiverX(freeRoamSim.z)) < 26;
        const nearWater = (freeRoamSim.z > 270 && freeRoamSim.z < 355) || nearForestRiver;
        const inKampung =
          freeRoamSim.x > 12 && freeRoamSim.x < 268 && freeRoamSim.z > -154 && freeRoamSim.z < -126;
        const onGravelSpeed =
          !freeRoamSim.onFoot &&
          (freeRoamSim.currentSurface === 'gravel' || freeRoamSim.currentSurface === 'mud')
            ? Math.abs(freeRoamSim.player.speed)
            : 0;
        audio.updateFreeRoamAmbience(
          nearLrt,
          nearWater,
          inKampung,
          inForest,
          onGravelSpeed,
          dt,
          true
        );
        hud.updateFreeRoam(freeRoamSim, freeRoamWorld, dt);
      } else if (phase === 'garage') {
        freeRoamSim.player.wheelAngle += 2.2 * dt;
        freeRoamSim.player.pedalPhase += 1.6 * dt;
      }

      roamPosTmp.set(freeRoamSim.x, freeRoamSim.y, freeRoamSim.z);
      if (freeRoamSim.onFoot && freeRoamWalkerMesh) {
        freeRoamPlayerMesh.setRiderVisible(false);
        bikePosTmp.set(freeRoamSim.bikeX, freeRoamSim.bikeY, freeRoamSim.bikeZ);
        freeRoamPlayerMesh.updateWorld(freeRoamSim.player, bikePosTmp, freeRoamSim.bikeYaw, 0);
        freeRoamWalkerMesh.root.visible = true;
        freeRoamWalkerMesh.update(
          roamPosTmp,
          freeRoamSim.yaw,
          freeRoamSim.walkPhase,
          freeRoamSim.player.speed,
          freeRoamSim.player.hopY,
          freeRoamSim.poseTimer > 0
        );
      } else {
        freeRoamPlayerMesh.setRiderVisible(true);
        if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
        freeRoamPlayerMesh.updateWorld(
          freeRoamSim.player,
          roamPosTmp,
          freeRoamSim.yaw,
          freeRoamSim.pitchSlope
        );
      }

      city.skyDome.position.copy(roamPosTmp);
      roamFwdTmp.set(Math.sin(freeRoamSim.yaw), 0, Math.cos(freeRoamSim.yaw));
      roamRightTmp.crossVectors(roamFwdTmp, worldUpVec).normalize();

      if (phase === 'garage') {
        const sway = Math.sin(elapsed * 0.55) * 0.45;
        desiredCamPos
          .copy(roamPosTmp)
          .addScaledVector(roamRightTmp, 2.85)
          .addScaledVector(roamFwdTmp, 1.35 + sway)
          .addScaledVector(worldUpVec, 1.05);
        desiredTarget
          .copy(roamPosTmp)
          .addScaledVector(roamFwdTmp, 0.35)
          .addScaledVector(worldUpVec, 0.78);
        camPos.lerp(desiredCamPos, 1 - Math.exp(-7 * dt));
        camTarget.lerp(desiredTarget, 1 - Math.exp(-8 * dt));
        camera.position.copy(camPos);
        camera.lookAt(camTarget);
      } else if (cameraMode === 'helmet') {
        desiredCamPos
          .copy(roamPosTmp)
          .addScaledVector(roamFwdTmp, freeRoamSim.onFoot ? 0.25 : 0.55)
          .addScaledVector(worldUpVec, freeRoamSim.onFoot ? 1.68 : 1.62);
        desiredTarget
          .copy(roamPosTmp)
          .addScaledVector(roamFwdTmp, 28)
          .addScaledVector(worldUpVec, (freeRoamSim.onFoot ? 1.55 : 1.3) + freeRoamSim.pitchSlope * 20);
        camera.position.copy(desiredCamPos);
        camera.lookAt(desiredTarget);
        camera.rotateZ(-freeRoamSim.player.lean * 0.3);
      } else {
        const backDist = freeRoamSim.onFoot
          ? cameraMode === 'low'
            ? 2.6
            : 4.8
          : cameraMode === 'low'
            ? 4.4
            : 6.4;
        const heightUp = freeRoamSim.onFoot
          ? cameraMode === 'low'
            ? 1.45
            : 2.35
          : cameraMode === 'low'
            ? 1.55
            : 2.95;
        desiredCamPos
          .copy(roamPosTmp)
          .addScaledVector(roamFwdTmp, -backDist)
          .addScaledVector(worldUpVec, heightUp);
        desiredTarget
          .copy(roamPosTmp)
          .addScaledVector(roamFwdTmp, freeRoamSim.onFoot ? 8 : 14)
          .addScaledVector(worldUpVec, (freeRoamSim.onFoot ? 1.25 : 1.15) + freeRoamSim.pitchSlope * 6);

        camPos.lerp(desiredCamPos, 1 - Math.exp(-10 * dt));
        camTarget.lerp(desiredTarget, 1 - Math.exp(-12 * dt));
        camera.position.copy(camPos);
        camera.lookAt(camTarget);
        camera.rotateZ(-freeRoamSim.player.lean * 0.16);
      }

      const targetFov =
        64 +
        Math.max(0, (Math.abs(freeRoamSim.player.speed) - 12) / 14) * 10 +
        (freeRoamSim.player.boostTimer > 0 ? 5 : 0);
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6 * dt));
        camera.updateProjectionMatrix();
      }

      composer.render();
      return;
    }

    track.boostMat.uniforms.uTime.value = elapsed;

    // Update live Indonesian morning traffic, animated Bekasi city, sidewalk pedestrians & street events
    city.update(dt, elapsed);
    cityLife.update(dt, track, elapsed);
    streetEvents.update(
      dt,
      player,
      track,
      {
        onPhotoSnap: () => {
          audio.playCameraShutter();
          hud.triggerCameraFlash();
          sim.stats.photosTaken++;
          hud.showToast('📸 Pose Keren!  +Stamina', 1.5);
        },
        onCatHit: () => {
          audio.playCatMeow();
          hud.showToast('🐈 Kucing Oren Nyebrang!', 1.5);
        },
        onCatClear: () => {
          audio.playCloseCall();
          hud.showToast('🐈 Lompati Kucing Oren!  +Boost', 1.5);
        },
        onPotholeHit: (isWet) => {
          if (isWet) audio.playSplash();
          else audio.playSpeedBump();
          hud.showToast(isWet ? '💦 Genangan Air!' : '🕳️ Lubang Jalan!', 1.2);
        },
        onPotholeClear: () => {
          audio.playCloseCall();
          hud.showToast('✨ Lompati Lubang!  +Boost', 1.4);
        },
      },
      phase === 'racing'
    );

    if (phase === 'countdown') {
      countdownTimer -= dt;
      const sec = Math.ceil(countdownTimer);
      if (sec < lastBeep && sec >= 1 && sec <= 3) {
        lastBeep = sec;
        hud.setCountdownText(String(sec));
        audio.playCountdown(false);
      }
      if (countdownTimer <= 0) {
        phase = 'racing';
        hud.setCountdownText('GOWES!');
        audio.playCountdown(true);
        setTimeout(() => hud.setCountdownText(null), 650);
      }
    } else if (phase === 'racing' || phase === 'finished') {
      const raceInput = input.sample();
      sim.step(racers, raceInput, track, cityLife, callbacks, dt);
      if (phase === 'racing') {
        anomaly.update(
          dt,
          player,
          track,
          cityLife,
          () => {
            // audio.playAnomalyAudio();
            hud.showToast('⚡ PESEPEDA ANOMALI!', 2.4);
          },
          () => {
            anomalyPeloton.scheduleSpawn(20.0);
          }
        );
        anomalyPeloton.update(dt, player, track, cityLife, () => {
          hud.showToast('🔥 PLETON ANOMALI!', 2.5);
        });
        longAnomaly.update(dt, player, track, cityLife, () => {
          audio.playBicycleBell();
          hud.showToast('ANOMALI SEPEDA PANJANG LEWAT!', 2.4);
        });
        tallAnomaly.update(dt, player, track, cityLife, () => {
          audio.playBicycleBell();
          hud.showToast('ANOMALI SEPEDA TINGGI LEWAT!', 2.4);
        });
      }
      audio.updateRace(
        player.speed,
        player.drafting,
        player.sprinting,
        player.coasting,
        phase === 'racing',
        dt,
        weather.mode
      );
      const district = track.getDistrict(Math.max(0, player.totalS));
      hud.update(racers, player, track, district, sim.raceTime, dt);
    }

    if (phase === 'garage') {
      player.wheelAngle += 2.2 * dt;
      player.pedalPhase += 1.6 * dt;
    }

    // Update all 8 cyclist meshes
    for (let i = 0; i < racers.length; i++) {
      track.sampleRacerPose(racers[i], sampleTmp);
      cyclistMeshes[i].update(racers[i], sampleTmp);
    }

    // Update Camera relative to player
    track.sampleRacerPose(player, sampleTmp);
    const riderPos = sampleTmp.pos
      .clone()
      .addScaledVector(sampleTmp.right, track.getRacerLat(player))
      .addScaledVector(sampleTmp.up, player.surfaceY);
    city.skyDome.position.copy(riderPos);

    if (phase === 'garage') {
      const sway = Math.sin(elapsed * 0.55) * 0.45;
      desiredCamPos
        .copy(riderPos)
        .addScaledVector(sampleTmp.right, 2.85)
        .addScaledVector(sampleTmp.tangent, 1.35 + sway)
        .addScaledVector(sampleTmp.up, 1.05);
      desiredTarget
        .copy(riderPos)
        .addScaledVector(sampleTmp.tangent, 0.35)
        .addScaledVector(sampleTmp.up, 0.78);
      camPos.lerp(desiredCamPos, 1 - Math.exp(-7 * dt));
      camTarget.lerp(desiredTarget, 1 - Math.exp(-8 * dt));
      camera.position.copy(camPos);
      camera.lookAt(camTarget);
    } else if (phase === 'title') {
      const angle = elapsed * 0.25;
      desiredCamPos
        .copy(riderPos)
        .addScaledVector(sampleTmp.tangent, Math.cos(angle) * 10 - 3)
        .addScaledVector(sampleTmp.right, Math.sin(angle) * 10)
        .addScaledVector(sampleTmp.up, 4.2);
      desiredTarget.copy(riderPos).addScaledVector(sampleTmp.tangent, 12).addScaledVector(sampleTmp.up, 1.2);
      camPos.lerp(desiredCamPos, 1 - Math.exp(-4 * dt));
      camTarget.lerp(desiredTarget, 1 - Math.exp(-4 * dt));
      camera.position.copy(camPos);
      camera.lookAt(camTarget);
    } else if (cameraMode === 'helmet') {
      desiredCamPos
        .copy(riderPos)
        .addScaledVector(sampleTmp.tangent, 0.55)
        .addScaledVector(sampleTmp.up, 1.62);
      desiredTarget
        .copy(riderPos)
        .addScaledVector(sampleTmp.tangent, 28)
        .addScaledVector(sampleTmp.up, 1.3);
      camera.position.copy(desiredCamPos);
      camera.lookAt(desiredTarget);
      camera.rotateZ(-player.lean * 0.3);
    } else {
      const backDist = cameraMode === 'low' ? 4.4 : 6.4;
      const heightUp = cameraMode === 'low' ? 1.55 : 2.95;
      desiredCamPos
        .copy(riderPos)
        .addScaledVector(sampleTmp.tangent, -backDist)
        .addScaledVector(sampleTmp.up, heightUp);
      desiredTarget
        .copy(riderPos)
        .addScaledVector(sampleTmp.tangent, 14)
        .addScaledVector(sampleTmp.up, 1.15);

      camPos.lerp(desiredCamPos, 1 - Math.exp(-10 * dt));
      camTarget.lerp(desiredTarget, 1 - Math.exp(-12 * dt));
      camera.position.copy(camPos);
      camera.lookAt(camTarget);
      camera.rotateZ(-player.lean * 0.16);
    }

    const targetFov =
      64 + Math.max(0, (player.speed - 12) / 14) * 10 + (player.boostTimer > 0 ? 5 : 0);
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6 * dt));
      camera.updateProjectionMatrix();
    }

    composer.render();
  };

  requestAnimationFrame(animate);
}

main();
