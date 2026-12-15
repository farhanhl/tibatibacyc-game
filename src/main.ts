import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { ProceduralAudio } from './audio';
import { buildCity } from './city';
import { CyclistMesh } from './cyclist';
import { HudController } from './hud';
import { WeatherController } from './indonesia';
import { InputController } from './input';
import { createInitialRacers, RaceCallbacks, RaceSimulation } from './race';
import { CityTrack } from './track';
import { CityLife } from './traffic';
import { CameraMode, GamePhase, SaveData, TrackSample } from './types';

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

  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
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
    new THREE.Vector2(window.innerWidth, window.innerHeight),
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

  // Track, City, Traffic & Pedestrians, Racers
  const track = new CityTrack(scene);
  const city = buildCity(scene, track);
  const cityLife = new CityLife(scene, track);
  const weather = new WeatherController(scene);
  const sim = new RaceSimulation();
  const audio = new ProceduralAudio();

  let racers = createInitialRacers();
  const cyclistMeshes = racers.map((r) => new CyclistMesh(scene, r));
  let player = racers.find((r) => r.isPlayer)!;

  let phase: GamePhase = 'title';
  let cameraMode: CameraMode = 'chase';
  let countdownTimer = 0;
  let lastBeep = 4;
  let save = loadSave();

  hud.initMinimap(track, racers);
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
      orient?.lock?.('landscape')?.catch(() => {});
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

  const startRace = (): void => {
    if (phase !== 'title') return;
    closeInfoModal();
    tryEnterMobileFullscreen();
    audio.unlock();
    phase = 'countdown';
    countdownTimer = 3.2;
    lastBeep = 4;
    hud.enterCountdown();
  };

  const restartRace = (): void => {
    tryEnterMobileFullscreen();
    racers = createInitialRacers();
    player = racers.find((r) => r.isPlayer)!;
    sim.reset();
    cityLife.reset();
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
      hud.showPauseModal(player, sim.raceTime);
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
      chase: 'Kamera: Peloton',
      low: 'Kamera: Rendah',
      helmet: 'Kamera: Helm',
    };
    hud.showToast(label[cameraMode], 1.5);
  };

  const toggleMute = (): void => {
    audio.unlock();
    hud.setMuted(audio.toggleMute());
  };

  const toggleWeather = (): void => {
    const next = weather.mode === 'cerah' ? 'gerimis' : 'cerah';
    weather.setMode(next, scene, city.skyMat, track.roadMat, hemi, sun);
    hud.setWeather(next);
    hud.showToast(
      next === 'gerimis' ? 'Cuaca: Habis Hujan (Aspal Basah)' : 'Cuaca: Pagi Cerah 06:45 WIB',
      2.0
    );
  };

  const input = new InputController({
    onTogglePause: togglePause,
    onToggleMute: toggleMute,
    onCycleCamera: cycleCamera,
    onToggleWeather: toggleWeather,
    onRestart: () => {
      if (phase === 'racing' || phase === 'paused' || phase === 'finished') {
        restartRace();
      }
    },
    onStartFromKey: () => {
      if (phase === 'title') startRace();
    },
  });

  document.getElementById('start-btn')?.addEventListener('click', startRace);
  document.getElementById('info-start-btn')?.addEventListener('click', startRace);
  document.getElementById('controls-btn')?.addEventListener('click', openInfoModal);
  document.getElementById('info-close-btn')?.addEventListener('click', closeInfoModal);
  document.getElementById('fullscreen-btn')?.addEventListener('click', () => {
    const doc = document as Document & {
      webkitFullscreenElement?: Element;
      webkitExitFullscreen?: () => Promise<void> | void;
    };
    if (doc.fullscreenElement || doc.webkitFullscreenElement) {
      if (document.exitFullscreen) void document.exitFullscreen().catch(() => {});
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
  document.getElementById('btn-sound')?.addEventListener('click', (e) => {
    (e.currentTarget as HTMLElement).blur();
    toggleMute();
  });
  document.getElementById('btn-pause')?.addEventListener('click', (e) => {
    (e.currentTarget as HTMLElement).blur();
    togglePause();
  });
  document.getElementById('btn-resume')?.addEventListener('click', togglePause);
  document.getElementById('btn-restart')?.addEventListener('click', restartRace);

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
      if (kind === 'moto' || kind === 'car') {
        audio.playHorn(kind === 'moto');
      }
      const label = kind === 'moto' ? 'Near Miss Motor!' : kind === 'car' ? 'Near Miss Mobil!' : 'Close Call!';
      hud.showToast(`${label}  +Stamina`, 1.4);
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
      audio.playFinish(rank <= 3);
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
      hud.showFinishModal(racers, player);
    },
  };

  const handleResizeOrRotate = (): void => {
    const w = window.innerWidth;
    const h = window.innerHeight;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h);
    composer.setSize(w, h);
    bloomPass.resolution.set(w, h);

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

  let prevTime = performance.now();
  let elapsed = 0;

  const animate = (now: number): void => {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) * 0.001));
    prevTime = now;

    if (phase === 'paused') {
      audio.updateRace(0, false, false, false, false, dt);
      composer.render();
      return;
    }

    elapsed += dt;
    track.boostMat.uniforms.uTime.value = elapsed;
    city.skyMat.uniforms.uTime.value = elapsed;

    // Update live Indonesian morning traffic & sidewalk pedestrians
    cityLife.update(dt, track, elapsed);
    weather.update(dt, camera.position);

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

    if (phase === 'title') {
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
