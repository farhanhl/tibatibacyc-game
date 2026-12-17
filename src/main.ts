import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

import { AnomalyCyclist, AnomalyPeloton, LongAnomalyBike, TallAnomalyBike } from './anomaly';
import { ProceduralAudio } from './audio';
import { loadBikeTemplates } from './bikeModels';
import { buildCity } from './city';
import { CyclistMesh, WalkingRiderMesh } from './cyclist';
import { StreetEvents } from './events';
import {
  BOAT_LABELS,
  BoatKind,
  FreeRoamCallbacks,
  FreeRoamSimulation,
  FreeRoamWorld,
  getForestRiverX,
  isInForest,
} from './freeroam';
import { HudController } from './hud';
import { WeatherController } from './indonesia';
import { InputController } from './input';
import {
  FreeRoamMultiplayer,
  LocalPlayerPacket,
  PublicRoomInfo,
  RemotePlayerState,
} from './multiplayer';
import { ALL_CYCLIST_IDS, ALL_POLY_ASSET_PATHS, CYCLIST_CATALOG, preloadPolyAssets } from './polyMollyAssets';
import { createInitialRacers, RaceCallbacks, RaceSimulation } from './race';
import { CityTrack } from './track';
import { CityLife } from './traffic';
import {
  BikeType,
  CameraMode,
  CyclistId,
  GameMode,
  GamePhase,
  QualityPreset,
  RacerState,
  SaveData,
  TimeOfDay,
  TrackSample,
} from './types';
import { setVehicleNightMode } from './vehicles';

const SAVE_KEY = 'tibatiba_cyc_save_v1';
const CYCLIST_SAVE_KEY = 'tibatiba_cyclist_v1';
const QUALITY_SAVE_KEY = 'tibatiba_quality_v1';

function loadQualityPreset(isMobile: boolean): QualityPreset {
  try {
    const raw = localStorage.getItem(QUALITY_SAVE_KEY);
    if (raw === 'ringan' || raw === 'standar' || raw === 'tinggi') return raw;
  } catch {
    // ignore storage errors
  }
  return isMobile ? 'ringan' : 'standar';
}

function saveQualityPreset(preset: QualityPreset): void {
  try {
    localStorage.setItem(QUALITY_SAVE_KEY, preset);
  } catch {
    // ignore storage errors
  }
}

function loadSelectedCyclist(): CyclistId {
  try {
    const raw = localStorage.getItem(CYCLIST_SAVE_KEY);
    if (raw && (ALL_CYCLIST_IDS as readonly string[]).includes(raw)) {
      return raw as CyclistId;
    }
  } catch {
    // ignore storage errors
  }
  return 'cyclist-1';
}

function saveSelectedCyclist(id: CyclistId): void {
  try {
    localStorage.setItem(CYCLIST_SAVE_KEY, id);
  } catch {
    // ignore storage errors
  }
}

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

const MP_NAME_KEY = 'tibatiba_mp_name_v1';

function loadPlayerName(): string {
  try {
    const val = localStorage.getItem(MP_NAME_KEY);
    if (val && val.trim()) return val.trim().slice(0, 14);
  } catch {
    // ignore
  }
  return 'Goweser';
}

function savePlayerName(name: string): void {
  try {
    localStorage.setItem(MP_NAME_KEY, name);
  } catch {
    // ignore
  }
}

function shortestAngleDiff(from: number, to: number): number {
  return Math.atan2(Math.sin(to - from), Math.cos(to - from));
}

function createNameTagSprite(name: string, accentColor: string): THREE.Sprite {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, 256, 64);

  ctx.fillStyle = 'rgba(10, 14, 22, 0.78)';
  ctx.beginPath();
  ctx.roundRect(14, 12, 228, 40, 20);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255, 255, 255, 0.28)';
  ctx.lineWidth = 2;
  ctx.stroke();

  ctx.fillStyle = accentColor;
  ctx.beginPath();
  ctx.arc(38, 32, 7, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = '#ffffff';
  ctx.font = '700 22px system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(name.slice(0, 14), 54, 33, 174);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false });
  const sprite = new THREE.Sprite(mat);
  sprite.scale.set(2.05, 0.5, 1);
  return sprite;
}

interface RemoteRiderVisual {
  id: string;
  name: string;
  jerseyColor: string;
  racerState: RacerState;
  cyclist: CyclistMesh;
  walker: WalkingRiderMesh;
  nameTag: THREE.Sprite;
  x: number;
  y: number;
  z: number;
  yaw: number;
  pitchSlope: number;
  speed: number;
  lean: number;
  steerAngle: number;
  hopY: number;
  wheelieAngle: number;
  skidAngle: number;
  onFoot: boolean;
  bikeX: number;
  bikeY: number;
  bikeZ: number;
  bikeYaw: number;
  walkPhase: number;
  target: RemotePlayerState;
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
    1550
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
  const streetEvents = new StreetEvents(
    raceWorldGroup,
    track,
    (x, z, r) => track.isClearOfShortcuts(x, z, r),
    scene
  );

  let selectedBike: BikeType = 'roadbike';
  let selectedCyclist: CyclistId = loadSelectedCyclist();
  let gameMode: GameMode = 'race';
  let racers = createInitialRacers(selectedBike, selectedCyclist);
  const cyclistMeshes = racers.map((r) => new CyclistMesh(raceWorldGroup, r));
  let player = racers.find((r) => r.isPlayer)!;
  const raceGarageWalkerMesh = new WalkingRiderMesh(raceWorldGroup, player);
  raceGarageWalkerMesh.root.visible = false;
  const garageWalkerPosTmp = new THREE.Vector3();
  const garageBikePosTmp = new THREE.Vector3();
  let finishModalTimer: number | null = null;

  let freeRoamWorld: FreeRoamWorld | null = null;
  let freeRoamSim: FreeRoamSimulation | null = null;
  let freeRoamPlayerMesh: CyclistMesh | null = null;
  let freeRoamWalkerMesh: WalkingRiderMesh | null = null;

  let roamNetMode: 'offline' | 'online' = 'offline';
  let mpRole: 'host' | 'join' = 'host';
  let mpPublic = true;
  let mpBusy = false;
  let mpAttemptToken = 0;
  let scanCounter = 0;

  const remoteRiders = new Map<string, RemoteRiderVisual>();
  const remotePosTmp = new THREE.Vector3();
  const remoteBikePosTmp = new THREE.Vector3();

  const mpPlayerNameInput = document.getElementById('mp-player-name') as HTMLInputElement | null;
  const mpRoomNameInput = document.getElementById('mp-room-name') as HTMLInputElement | null;
  const mpJoinCodeInput = document.getElementById('mp-join-code') as HTMLInputElement | null;
  const mpOnlineBox = document.getElementById('mp-online-box');
  const mpHostPanel = document.getElementById('mp-host-panel');
  const mpJoinPanel = document.getElementById('mp-join-panel');
  const mpHostHint = document.getElementById('mp-host-hint');
  const mpRoomListEl = document.getElementById('mp-room-list');
  const mpStatusEl = document.getElementById('mp-status');
  const mpRefreshBtn = document.getElementById('mp-refresh-rooms') as HTMLButtonElement | null;

  if (mpPlayerNameInput) {
    mpPlayerNameInput.value = loadPlayerName();
    mpPlayerNameInput.addEventListener('change', () => {
      savePlayerName(mpPlayerNameInput.value.trim() || 'Goweser');
    });
  }

  const setMpStatus = (msg: string | null, isError = false): void => {
    if (!mpStatusEl) return;
    if (!msg) {
      mpStatusEl.hidden = true;
      mpStatusEl.textContent = '';
      mpStatusEl.classList.remove('error');
      return;
    }
    mpStatusEl.hidden = false;
    mpStatusEl.textContent = msg;
    mpStatusEl.classList.toggle('error', isError);
  };

  const buildLocalPacket = (): LocalPlayerPacket => {
    const s = freeRoamSim;
    if (!s) {
      return {
        x: 0,
        y: 0,
        z: 0,
        yaw: 0,
        pitchSlope: 0,
        speed: 0,
        lean: 0,
        steerAngle: 0,
        hopY: 0,
        wheelieAngle: 0,
        skidAngle: 0,
        bikeType: selectedBike,
        cyclistId: selectedCyclist,
        onFoot: false,
        bikeX: 0,
        bikeY: 0,
        bikeZ: 0,
        bikeYaw: 0,
        walkPhase: 0,
        sprinting: false,
        coasting: false,
        celebrating: false,
      };
    }
    return {
      x: s.x,
      y: s.y,
      z: s.z,
      yaw: s.yaw,
      pitchSlope: s.pitchSlope,
      speed: s.player.speed,
      lean: s.player.lean,
      steerAngle: s.player.steerAngle,
      hopY: s.player.hopY,
      wheelieAngle: s.player.wheelieAngle,
      skidAngle: s.player.skidAngle,
      bikeType: s.player.bikeType,
      cyclistId: selectedCyclist,
      onFoot: s.onFoot,
      bikeX: s.bikeX,
      bikeY: s.bikeY,
      bikeZ: s.bikeZ,
      bikeYaw: s.bikeYaw,
      walkPhase: s.walkPhase,
      sprinting: s.player.sprinting,
      coasting: s.player.coasting,
      celebrating: s.poseTimer > 0,
    };
  };

  const clearRemoteRiders = (): void => {
    for (const v of remoteRiders.values()) {
      v.cyclist.dispose();
      v.walker.dispose();
      v.nameTag.removeFromParent();
      const mat = v.nameTag.material as THREE.SpriteMaterial;
      mat.map?.dispose();
      mat.dispose();
    }
    remoteRiders.clear();
    hud.updateFreeRoamPeers([]);
  };

  const syncRemoteRiders = (list: RemotePlayerState[]): void => {
    if (!freeRoamWorld) return;
    const activeIds = new Set(list.map((p) => p.id));

    for (const [id, v] of remoteRiders) {
      if (!activeIds.has(id)) {
        v.cyclist.dispose();
        v.walker.dispose();
        v.nameTag.removeFromParent();
        const mat = v.nameTag.material as THREE.SpriteMaterial;
        mat.map?.dispose();
        mat.dispose();
        remoteRiders.delete(id);
      }
    }

    for (const p of list) {
      const existing = remoteRiders.get(p.id);
      if (existing) {
        existing.target = p;
        if (existing.racerState.bikeType !== p.bikeType) {
          existing.racerState.bikeType = p.bikeType;
          existing.cyclist.setBikeType(p.bikeType);
        }
        if (p.cyclistId && existing.racerState.cyclistId !== p.cyclistId) {
          existing.racerState.cyclistId = p.cyclistId;
          existing.cyclist.setCyclistId(p.cyclistId);
          existing.walker.setCyclistId(p.cyclistId);
        }
        continue;
      }

      const racerState: RacerState = {
        id: 99,
        name: p.name,
        isPlayer: false,
        bikeType: p.bikeType,
        cyclistId: p.cyclistId ?? 'cyclist-1',
        jerseyColor: p.jerseyColor,
        accentColor: p.accentColor,
        totalS: 0,
        lat: 0,
        latVel: 0,
        steerAngle: p.steerAngle,
        speed: p.speed,
        stamina: 1,
        lean: p.lean,
        sprinting: p.sprinting,
        coasting: p.coasting,
        drafting: false,
        draftTargetId: -1,
        boostTimer: 0,
        wobbleTimer: 0,
        pedalPhase: 0,
        wheelAngle: 0,
        hopY: p.hopY,
        hopVel: 0,
        hopPitch: 0,
        hopCooldown: 0,
        shortcutId: -1,
        shortcutS: 0,
        shortcutLat: 0,
        surfaceY: p.y,
        bellCooldown: 0,
        wheelieAngle: p.wheelieAngle,
        wheelieHoldTimer: 0,
        skidAngle: p.skidAngle,
        skidding: false,
        celebrating: p.celebrating,
        finished: false,
        finishTime: 0,
        targetLat: 0,
        aiBasePace: 1,
        aiLaneTimer: 0,
        aiSkill: 1,
        rank: 1,
      };

      const cyclist = new CyclistMesh(freeRoamWorld.group, racerState);
      cyclist.setHeadlightActive(timeOfDay === 'malam');
      const walker = new WalkingRiderMesh(freeRoamWorld.group, racerState);
      walker.root.visible = p.onFoot;

      const nameTag = createNameTagSprite(p.name, p.accentColor);
      nameTag.position.set(p.x, p.y + 2.05, p.z);
      freeRoamWorld.group.add(nameTag);

      remoteRiders.set(p.id, {
        id: p.id,
        name: p.name,
        jerseyColor: p.jerseyColor,
        racerState,
        cyclist,
        walker,
        nameTag,
        x: p.x,
        y: p.y,
        z: p.z,
        yaw: p.yaw,
        pitchSlope: p.pitchSlope,
        speed: p.speed,
        lean: p.lean,
        steerAngle: p.steerAngle,
        hopY: p.hopY,
        wheelieAngle: p.wheelieAngle,
        skidAngle: p.skidAngle,
        onFoot: p.onFoot,
        bikeX: p.bikeX,
        bikeY: p.bikeY,
        bikeZ: p.bikeZ,
        bikeYaw: p.bikeYaw,
        walkPhase: p.walkPhase,
        target: p,
      });
    }
  };

  const updateRemoteRiders = (dt: number): void => {
    syncRemoteRiders(multiplayer.getRemotePlayers());
    if (remoteRiders.size === 0) {
      hud.updateFreeRoamPeers([]);
      return;
    }
    const alpha = 1 - Math.exp(-12 * dt);
    const isNight = timeOfDay === 'malam';
    const minimapPeers: Array<{ x: number; z: number; color: string }> = [];

    for (const v of remoteRiders.values()) {
      const t = v.target;
      v.x += (t.x - v.x) * alpha;
      v.y += (t.y - v.y) * alpha;
      v.z += (t.z - v.z) * alpha;
      v.yaw += shortestAngleDiff(v.yaw, t.yaw) * alpha;
      v.pitchSlope += (t.pitchSlope - v.pitchSlope) * alpha;
      v.speed += (t.speed - v.speed) * alpha;
      v.lean += (t.lean - v.lean) * alpha;
      v.steerAngle += (t.steerAngle - v.steerAngle) * alpha;
      v.hopY += (t.hopY - v.hopY) * alpha;
      v.wheelieAngle += (t.wheelieAngle - v.wheelieAngle) * alpha;
      v.skidAngle += (t.skidAngle - v.skidAngle) * alpha;
      v.onFoot = t.onFoot;
      v.bikeX += (t.bikeX - v.bikeX) * alpha;
      v.bikeY += (t.bikeY - v.bikeY) * alpha;
      v.bikeZ += (t.bikeZ - v.bikeZ) * alpha;
      v.bikeYaw += shortestAngleDiff(v.bikeYaw, t.bikeYaw) * alpha;

      if (v.onFoot) {
        v.walkPhase += Math.abs(v.speed) * 2.5 * dt;
      } else {
        v.racerState.wheelAngle += (v.speed / 0.42) * dt;
        v.racerState.pedalPhase += Math.max(0, v.speed) * 0.85 * dt;
      }

      v.racerState.speed = v.speed;
      v.racerState.lean = v.lean;
      v.racerState.steerAngle = v.steerAngle;
      v.racerState.hopY = v.hopY;
      v.racerState.wheelieAngle = v.wheelieAngle;
      v.racerState.skidAngle = v.skidAngle;
      v.racerState.sprinting = t.sprinting;
      v.racerState.coasting = t.coasting;
      v.racerState.celebrating = t.celebrating;

      remotePosTmp.set(v.x, v.y, v.z);
      const dist = camera.position.distanceTo(remotePosTmp);
      v.cyclist.setLOD(dist > 35);
      v.cyclist.setHeadlightActive(isNight);

      if (v.onFoot) {
        v.cyclist.setRiderVisible(false);
        remoteBikePosTmp.set(v.bikeX, v.bikeY, v.bikeZ);
        v.cyclist.updateWorld(v.racerState, remoteBikePosTmp, v.bikeYaw, 0);
        v.walker.root.visible = true;
        v.walker.update(remotePosTmp, v.yaw, v.walkPhase, v.speed, v.hopY, t.celebrating);
      } else {
        v.cyclist.setRiderVisible(true);
        v.walker.root.visible = false;
        v.cyclist.updateWorld(v.racerState, remotePosTmp, v.yaw, v.pitchSlope);
      }

      v.nameTag.position.set(v.x, v.y + 2.08 + v.hopY, v.z);
      v.nameTag.visible = dist < 120;
      minimapPeers.push({ x: v.x, z: v.z, color: v.jerseyColor });
    }

    hud.updateFreeRoamPeers(minimapPeers);
  };

  const multiplayer = new FreeRoamMultiplayer({
    onPlayersChange: (players) => {
      syncRemoteRiders(players);
      if (multiplayer.isConnected()) {
        hud.setOnlineBadge(
          multiplayer.getRoomCode(),
          multiplayer.getPlayerCount(),
          multiplayer.getRole() === 'host'
        );
      }
    },
    onPlayerJoin: (name) => {
      hud.showToast(`👋 ${name} bergabung ke room!`, 2.0);
    },
    onPlayerLeave: (name) => {
      hud.showToast(`🚪 ${name} keluar dari room.`, 1.8);
    },
    onBell: (name, x, z) => {
      if (!freeRoamSim) return;
      const dist = Math.hypot(x - freeRoamSim.x, z - freeRoamSim.z);
      if (dist < 48) {
        audio.playBicycleBell();
      }
      if (dist < 22) {
        hud.showToast(`🔔 ${name}: Kring-Kring!`, 1.4);
      }
    },
    onHostDisconnected: () => {
      clearRemoteRiders();
      hud.setOnlineBadge(null, 1, false);
      hud.showToast('Host menutup room — lanjut mode Offline.', 2.6);
    },
  });

  const disconnectMultiplayer = (): void => {
    mpAttemptToken++;
    multiplayer.leave();
    clearRemoteRiders();
    hud.setOnlineBadge(null, 1, false);
    mpBusy = false;
  };

  let phase: GamePhase = 'title';
  let cameraMode: CameraMode = 'chase';
  let camOrbitYaw = 0;
  let camOrbitPitch = 0;
  let camDragPointerId: number | null = null;
  let camDragLastX = 0;
  let camDragLastY = 0;
  let camDragActive = false;
  let camOrbitIdleTimer = 0;
  const resetCameraOrbit = (): void => {
    camOrbitYaw = 0;
    camOrbitPitch = 0;
    camOrbitIdleTimer = 0;
  };
  let timeOfDay: TimeOfDay = 'pagi';
  let countdownTimer = 0;
  let lastBeep = 4;
  let save = loadSave();

  hud.initMinimap(track, racers);
  hud.setMode('race');

  const isMobileTouch = (): boolean =>
    window.matchMedia('(hover: none) and (pointer: coarse)').matches;

  const settingsModal = document.getElementById('settings-modal');
  const modeSelectModal = document.getElementById('mode-select-modal');
  const exitScreen = document.getElementById('exit-screen');
  const isAnyOverlayOpen = (): boolean =>
    ticketModalOpen ||
    Boolean(settingsModal && !settingsModal.hidden) ||
    Boolean(modeSelectModal && !modeSelectModal.hidden) ||
    Boolean(exitScreen && !exitScreen.hidden);

  let suppressPauseOnUnlock = false;
  const isDesktopPointerLocked = (): boolean =>
    document.pointerLockElement === renderer.domElement;
  const requestDesktopPointerLock = (): void => {
    if (isMobileTouch()) return;
    if (phase !== 'racing' && phase !== 'countdown') return;
    if (isAnyOverlayOpen()) return;
    if (isDesktopPointerLocked()) return;
    try {
      const maybePromise = renderer.domElement.requestPointerLock() as unknown as
        | Promise<void>
        | undefined;
      if (maybePromise && typeof maybePromise.catch === 'function') {
        void maybePromise.catch(() => {});
      }
    } catch {
      // ignore if pointer lock is blocked
    }
  };
  const releaseDesktopPointerLock = (): void => {
    if (!isDesktopPointerLocked()) return;
    suppressPauseOnUnlock = true;
    try {
      document.exitPointerLock();
    } catch {
      suppressPauseOnUnlock = false;
    }
  };

  let qualityPreset: QualityPreset = loadQualityPreset(isMobileTouch());
  let cullDist = qualityPreset === 'ringan' ? 75 : qualityPreset === 'standar' ? 120 : 160;

  const applyQualityPreset = (preset: QualityPreset): void => {
    qualityPreset = preset;
    saveQualityPreset(preset);
    cullDist = preset === 'ringan' ? 75 : preset === 'standar' ? 120 : 160;
    const maxDpr = preset === 'ringan' ? 1.0 : preset === 'standar' ? 1.35 : 1.5;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, maxDpr));
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
    document.querySelectorAll<HTMLButtonElement>('#quality-picker .quality-opt').forEach((el) => {
      el.classList.toggle('active', el.dataset.quality === preset);
    });
  };
  applyQualityPreset(qualityPreset);

  document.querySelectorAll<HTMLButtonElement>('#quality-picker .quality-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      const q = btn.dataset.quality as QualityPreset | undefined;
      if (q === 'ringan' || q === 'standar' || q === 'tinggi') {
        applyQualityPreset(q);
      }
    });
  });

  const renderScene = (): void => {
    const useBloom =
      qualityPreset === 'tinggi' || (qualityPreset === 'standar' && timeOfDay === 'malam');
    if (useBloom) {
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  };

  hud.setLoadingProgress(0, 'Menyiapkan aset 3D...');
  void Promise.all([
    loadBikeTemplates().catch(() => null),
    preloadPolyAssets(ALL_POLY_ASSET_PATHS, (done, total) => {
      const pct = total > 0 ? Math.round((done / total) * 92) : 92;
      hud.setLoadingProgress(pct, `Memuat aset 3D (${done}/${total})...`);
    }),
  ]).then(() => {
    hud.setLoadingProgress(96, 'Menyiapkan shader GPU...');
    requestAnimationFrame(() => {
      try {
        renderer.compile(scene, camera);
      } catch {
        // ignore compile errors on older drivers
      }
      hud.setLoadingProgress(100, 'Siap gowes!');
      hud.hideLoading();
    });
  });

  const openSettingsModal = (): void => {
    if (settingsModal) settingsModal.hidden = false;
  };
  const closeSettingsModal = (): void => {
    if (settingsModal) settingsModal.hidden = true;
  };
  const openModeSelectModal = (): void => {
    if (modeSelectModal) modeSelectModal.hidden = false;
  };
  const closeModeSelectModal = (): void => {
    if (modeSelectModal) modeSelectModal.hidden = true;
  };
  const closeExitScreen = (): void => {
    if (exitScreen) exitScreen.hidden = true;
  };

  const ticketModal = document.getElementById('ticket-modal');
  let ticketModalOpen = false;
  const openTicketModal = (): void => {
    releaseDesktopPointerLock();
    if (ticketModal) ticketModal.hidden = false;
    ticketModalOpen = true;
  };
  const closeTicketModal = (): void => {
    if (ticketModal) ticketModal.hidden = true;
    ticketModalOpen = false;
  };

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
    freeRoamSim.player.cyclistId = selectedCyclist;
    freeRoamPlayerMesh = new CyclistMesh(freeRoamWorld.group, freeRoamSim.player);
    freeRoamPlayerMesh.setHeadlightActive(timeOfDay === 'malam');
    freeRoamWalkerMesh = new WalkingRiderMesh(freeRoamWorld.group, freeRoamSim.player);
    freeRoamWalkerMesh.root.visible = false;
    scene.add(freeRoamWorld.group);
    hud.initFreeRoamMinimap(freeRoamWorld);
  };

  const updateRoamNetUI = (): void => {
    document
      .querySelectorAll('#net-mode-picker .net-opt')
      .forEach((el) => el.classList.toggle('active', (el as HTMLElement).dataset.net === roamNetMode));
    if (mpOnlineBox) mpOnlineBox.hidden = roamNetMode !== 'online';

    document
      .querySelectorAll('#mp-role-picker .mp-tab')
      .forEach((el) => el.classList.toggle('active', (el as HTMLElement).dataset.role === mpRole));
    if (mpHostPanel) mpHostPanel.hidden = mpRole !== 'host';
    if (mpJoinPanel) mpJoinPanel.hidden = mpRole !== 'join';

    document
      .querySelectorAll('#mp-vis-picker .mp-tab')
      .forEach((el) => el.classList.toggle('active', (el as HTMLElement).dataset.vis === (mpPublic ? 'public' : 'private')));
    if (mpHostHint) {
      mpHostHint.textContent = mpPublic
        ? 'Kode room dibuat otomatis & tampil di daftar room publik.'
        : 'Kode room privat acak dibuat (tidak tampil di daftar publik).';
    }

    if (gameMode === 'freeroam') {
      if (roamNetMode === 'offline') {
        hud.setGarageGoLabel('GAS JALAN-JALAN!');
      } else if (mpRole === 'host') {
        hud.setGarageGoLabel('BUAT ROOM & GAS!');
      } else {
        hud.setGarageGoLabel('GABUNG ROOM');
      }
    }
  };

  const applyGameMode = (mode: GameMode): void => {
    gameMode = mode;
    hud.setMode(mode);

    if (mode === 'freeroam') {
      ensureFreeRoamWorld();
      streetEvents.clearParticles();
      raceWorldGroup.visible = false;
      if (freeRoamWorld) freeRoamWorld.group.visible = true;
      if (freeRoamSim && freeRoamPlayerMesh) {
        freeRoamSim.player.bikeType = selectedBike;
        freeRoamSim.player.cyclistId = selectedCyclist;
        freeRoamSim.stats.bikeType = selectedBike;
        freeRoamPlayerMesh.setBikeType(selectedBike);
        freeRoamPlayerMesh.setCyclistId(selectedCyclist);
        freeRoamWalkerMesh?.setCyclistId(selectedCyclist);
      }
      updateRoamNetUI();
    } else {
      disconnectMultiplayer();
      streetEvents.clearParticles();
      audio.updateFreeRoamAmbience(false, false, false, false, 0, 0.016, false);
      raceWorldGroup.visible = true;
      if (freeRoamWorld) freeRoamWorld.group.visible = false;
    }
  };

  const openGarage = (): void => {
    if (phase !== 'title' && phase !== 'paused' && phase !== 'finished') return;
    releaseDesktopPointerLock();
    if (finishModalTimer !== null) {
      clearTimeout(finishModalTimer);
      finishModalTimer = null;
    }
    disconnectMultiplayer();
    audio.updateFreeRoamAmbience(false, false, false, false, 0, 0.016, false);
    closeSettingsModal();
    closeModeSelectModal();
    resetCameraOrbit();
    hud.hideModal();
    tryEnterMobileFullscreen();
    audio.unlock();
    phase = 'garage';
    player.bikeType = selectedBike;
    player.cyclistId = selectedCyclist;
    cyclistMeshes.forEach((m, i) => {
      m.root.visible = racers[i].isPlayer;
      if (racers[i].isPlayer) {
        m.setBikeType(selectedBike);
        m.setCyclistId(selectedCyclist);
        m.setRiderVisible(false);
      }
    });
    raceGarageWalkerMesh.setCyclistId(selectedCyclist);
    raceGarageWalkerMesh.triggerEmote('wave', 1.8);
    if (freeRoamSim && freeRoamPlayerMesh) {
      freeRoamSim.player.bikeType = selectedBike;
      freeRoamSim.player.cyclistId = selectedCyclist;
      freeRoamPlayerMesh.setBikeType(selectedBike);
      freeRoamPlayerMesh.setCyclistId(selectedCyclist);
      freeRoamPlayerMesh.setRiderVisible(false);
    }
    if (freeRoamWalkerMesh) {
      freeRoamWalkerMesh.setCyclistId(selectedCyclist);
      freeRoamWalkerMesh.triggerEmote('wave', 1.8);
      freeRoamWalkerMesh.root.visible = false;
    }
    hud.setDismounted(false);
    hud.enterGarage();
    syncBikeCarouselUI(0);
    syncCyclistCarouselUI(0);
    hud.updateGarageStats(selectedBike);
    updateRoamNetUI();
  };

  const returnToMainMenu = (): void => {
    releaseDesktopPointerLock();
    if (finishModalTimer !== null) {
      clearTimeout(finishModalTimer);
      finishModalTimer = null;
    }
    disconnectMultiplayer();
    audio.updateFreeRoamAmbience(false, false, false, false, 0, 0.016, false);
    closeSettingsModal();
    closeModeSelectModal();
    closeTicketModal();
    closeExitScreen();
    resetCameraOrbit();
    if (gameMode !== 'race') {
      applyGameMode('race');
    }
    phase = 'title';
    raceGarageWalkerMesh.root.visible = false;
    if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
    cyclistMeshes.forEach((m) => {
      m.root.visible = true;
      m.setRiderVisible(true);
    });
    hud.enterTitle();
  };

  const backToTitle = (): void => {
    if (phase !== 'garage') return;
    returnToMainMenu();
    openModeSelectModal();
  };

  const handleExitGame = (): void => {
    releaseDesktopPointerLock();
    disconnectMultiplayer();
    audio.updateFreeRoamAmbience(false, false, false, false, 0, 0.016, false);
    closeSettingsModal();
    closeModeSelectModal();
    closeTicketModal();
    try {
      window.close();
    } catch {
      // ignore if browser blocks window.close()
    }
    if (exitScreen) exitScreen.hidden = false;
  };

  const enterFreeRoamPlay = (toastMsg: string): void => {
    phase = 'racing';
    hud.enterCountdown();
    hud.setCountdownText(null);
    hud.showToast(toastMsg, 2.8);
    requestDesktopPointerLock();
  };

  const resetFreeRoamSession = (): void => {
    ensureFreeRoamWorld();
    if (freeRoamSim && freeRoamWorld && freeRoamPlayerMesh) {
      freeRoamSim.reset(selectedBike, freeRoamWorld);
      freeRoamPlayerMesh.setBikeType(selectedBike);
      freeRoamPlayerMesh.setRiderVisible(true);
      if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
      hud.setDismounted(false);
      hud.initFreeRoamMinimap(freeRoamWorld);
    }
  };

  const renderRoomList = (rooms: PublicRoomInfo[]): void => {
    if (!mpRoomListEl) return;
    if (rooms.length === 0) {
      mpRoomListEl.innerHTML =
        '<div class="mp-room-empty">Belum ada room publik aktif. Buat room baru atau masukkan kode privat!</div>';
      return;
    }
    mpRoomListEl.innerHTML = '';
    for (const r of rooms) {
      const row = document.createElement('div');
      row.className = 'mp-room-item';

      const meta = document.createElement('div');
      meta.className = 'mp-room-meta';
      const title = document.createElement('strong');
      title.textContent = r.roomName;
      const sub = document.createElement('span');
      sub.textContent = `${r.code} · Host: ${r.hostName} · ${r.players}/${r.maxPlayers}`;
      meta.append(title, sub);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mp-mini-btn accent';
      btn.textContent = r.players >= r.maxPlayers ? 'PENUH' : 'GABUNG';
      btn.disabled = r.players >= r.maxPlayers;
      btn.addEventListener('click', () => {
        void startJoinRoom(r.code);
      });

      row.append(meta, btn);
      mpRoomListEl.appendChild(row);
    }
  };

  const refreshPublicRooms = async (): Promise<void> => {
    const token = ++scanCounter;
    if (mpRoomListEl) {
      mpRoomListEl.innerHTML = '<div class="mp-room-empty">Mencari room aktif...</div>';
    }
    if (mpRefreshBtn) mpRefreshBtn.disabled = true;
    try {
      const rooms = await multiplayer.scanPublicRooms();
      if (token !== scanCounter) return;
      renderRoomList(rooms);
    } catch {
      if (token !== scanCounter) return;
      if (mpRoomListEl) {
        mpRoomListEl.innerHTML = '<div class="mp-room-empty">Gagal memindai room. Coba Refresh lagi.</div>';
      }
    } finally {
      if (mpRefreshBtn) mpRefreshBtn.disabled = false;
    }
  };

  const startHostRoom = async (): Promise<void> => {
    if (mpBusy) return;
    mpBusy = true;
    const token = ++mpAttemptToken;
    const playerName = (mpPlayerNameInput?.value || 'Goweser').trim().slice(0, 14) || 'Goweser';
    const roomName = (mpRoomNameInput?.value || 'Gowes Bekasi').trim().slice(0, 20) || 'Gowes Bekasi';
    savePlayerName(playerName);

    setMpStatus('Membuat room online P2P...');
    try {
      resetFreeRoamSession();
      const res = await multiplayer.hostRoom(playerName, roomName, mpPublic, buildLocalPacket());
      if (token !== mpAttemptToken || phase !== 'garage' || gameMode !== 'freeroam') {
        multiplayer.leave();
        mpBusy = false;
        return;
      }
      mpBusy = false;
      setMpStatus(null);
      hud.setOnlineBadge(res.code, multiplayer.getPlayerCount(), true);
      const msg = res.fallbackPrivate
        ? `Slot publik penuh — Room Privat ${res.code} dibuat!`
        : `Room ${res.code} aktif! Bagikan kode ke temanmu.`;
      enterFreeRoamPlay(msg);
    } catch (err) {
      if (token !== mpAttemptToken) return;
      mpBusy = false;
      const msg = err instanceof Error ? err.message : 'Gagal membuat room online.';
      setMpStatus(msg, true);
    }
  };

  const startJoinRoom = async (rawCode: string): Promise<void> => {
    if (mpBusy) return;
    const clean = FreeRoamMultiplayer.sanitizeCode(rawCode);
    if (!clean) {
      setMpStatus('Masukkan kode room terlebih dahulu.', true);
      return;
    }
    mpBusy = true;
    const token = ++mpAttemptToken;
    const playerName = (mpPlayerNameInput?.value || 'Goweser').trim().slice(0, 14) || 'Goweser';
    savePlayerName(playerName);

    setMpStatus(`Menghubungkan ke room ${clean}...`);
    try {
      resetFreeRoamSession();
      const res = await multiplayer.joinRoom(clean, playerName, buildLocalPacket());
      if (token !== mpAttemptToken || phase !== 'garage' || gameMode !== 'freeroam') {
        multiplayer.leave();
        mpBusy = false;
        return;
      }
      mpBusy = false;
      setMpStatus(null);
      hud.setOnlineBadge(res.code, multiplayer.getPlayerCount(), false);
      enterFreeRoamPlay(`Berhasil gabung ke ${res.roomName} (${res.code})!`);
    } catch (err) {
      if (token !== mpAttemptToken) return;
      mpBusy = false;
      const msg = err instanceof Error ? err.message : 'Gagal bergabung ke room.';
      setMpStatus(msg, true);
    }
  };

  const launchPlay = (): void => {
    if (phase !== 'garage' && phase !== 'title') return;
    closeSettingsModal();
    closeModeSelectModal();
    resetCameraOrbit();
    tryEnterMobileFullscreen();
    audio.unlock();
    if (gameMode === 'freeroam') {
      if (roamNetMode === 'online') {
        if (mpRole === 'host') {
          void startHostRoom();
        } else {
          const code = mpJoinCodeInput?.value || '';
          void startJoinRoom(code);
        }
        return;
      }
      disconnectMultiplayer();
      resetFreeRoamSession();
      enterFreeRoamPlay('Jalan-Jalan — Tekan [F] untuk Turun Sepeda!');
      return;
    }

    player.bikeType = selectedBike;
    sim.stats.bikeType = selectedBike;
    raceGarageWalkerMesh.root.visible = false;
    cyclistMeshes.forEach((m, i) => {
      m.root.visible = true;
      m.setRiderVisible(true);
      m.setBikeType(racers[i].bikeType);
    });
    phase = 'countdown';
    countdownTimer = 3.2;
    lastBeep = 4;
    hud.enterCountdown();
    requestDesktopPointerLock();
  };

  const restartRace = (): void => {
    resetCameraOrbit();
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
      requestDesktopPointerLock();
      return;
    }

    racers = createInitialRacers(selectedBike, selectedCyclist);
    player = racers.find((r) => r.isPlayer)!;
    raceGarageWalkerMesh.root.visible = false;
    cyclistMeshes.forEach((m, i) => {
      m.root.visible = true;
      m.setRiderVisible(true);
      m.setBikeType(racers[i].bikeType);
      if (racers[i].cyclistId) m.setCyclistId(racers[i].cyclistId);
    });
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
    requestDesktopPointerLock();
  };

  const togglePause = (): void => {
    clearKuntilanakScare();
    if (ticketModalOpen) {
      closeTicketModal();
      return;
    }
    if (settingsModal && !settingsModal.hidden) {
      closeSettingsModal();
      return;
    }
    if (modeSelectModal && !modeSelectModal.hidden) {
      closeModeSelectModal();
      return;
    }
    if (exitScreen && !exitScreen.hidden) {
      closeExitScreen();
      return;
    }
    if (phase === 'racing') {
      releaseDesktopPointerLock();
      phase = 'paused';
      if (gameMode === 'freeroam' && freeRoamSim) {
        hud.showFreeRoamPauseModal(freeRoamSim);
      } else {
        hud.showPauseModal(player, sim.raceTime);
      }
    } else if (phase === 'paused') {
      phase = 'racing';
      hud.hideModal();
      requestDesktopPointerLock();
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
      if (phase === 'title' && !isAnyOverlayOpen()) openModeSelectModal();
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

  document.querySelectorAll<HTMLButtonElement>('#net-mode-picker .net-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      const net = btn.dataset.net as 'offline' | 'online' | undefined;
      if (!net) return;
      roamNetMode = net;
      setMpStatus(null);
      updateRoamNetUI();
      if (roamNetMode === 'online' && mpRole === 'join') {
        void refreshPublicRooms();
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('#mp-role-picker .mp-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const role = btn.dataset.role as 'host' | 'join' | undefined;
      if (!role) return;
      mpRole = role;
      setMpStatus(null);
      updateRoamNetUI();
      if (mpRole === 'join') {
        void refreshPublicRooms();
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('#mp-vis-picker .mp-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      mpPublic = btn.dataset.vis === 'public';
      updateRoamNetUI();
    });
  });

  mpRefreshBtn?.addEventListener('click', () => {
    void refreshPublicRooms();
  });

  document.getElementById('mp-join-code-btn')?.addEventListener('click', () => {
    void startJoinRoom(mpJoinCodeInput?.value || '');
  });

  mpJoinCodeInput?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      void startJoinRoom(mpJoinCodeInput.value);
    }
  });

  document.getElementById('btn-copy-room')?.addEventListener('click', (e) => {
    (e.currentTarget as HTMLElement).blur();
    const code = multiplayer.getRoomCode();
    if (!code) return;
    if (navigator.clipboard?.writeText) {
      void navigator.clipboard.writeText(code).catch(() => {});
    }
    hud.showToast(`Kode room disalin: ${code}`, 1.8);
  });

  window.addEventListener('beforeunload', () => {
    multiplayer.leave();
  });

  const BIKE_CATALOG: ReadonlyArray<{ id: BikeType; name: string; tag: string }> = [
    { id: 'roadbike', name: 'ROADBIKE', tag: '700c Aero' },
    { id: 'fixie', name: 'FIXIE', tag: 'Deep Dish' },
    { id: 'seli', name: 'SELI', tag: '20" Lipat' },
    { id: 'gravel', name: 'GRAVEL', tag: '700×45c Trail' },
    { id: 'mtb', name: 'MTB', tag: '29" Full-Sus' },
  ];

  const bikeSlideEl = document.getElementById('bike-slide');
  const bikeNameEl = document.getElementById('bike-name');
  const bikeTagEl = document.getElementById('bike-tag');
  const bikeCounterEl = document.getElementById('bike-counter');
  const bikeDotsEl = document.getElementById('bike-dots');

  const cyclistSlideEl = document.getElementById('cyclist-slide');
  const cyclistNameEl = document.getElementById('cyclist-name');
  const cyclistCounterEl = document.getElementById('cyclist-counter');
  const cyclistDotsEl = document.getElementById('cyclist-dots');

  const triggerSlideAnim = (stage: HTMLElement | null, dir: -1 | 0 | 1): void => {
    if (!stage || dir === 0) return;
    stage.classList.remove('slide-next', 'slide-prev');
    void stage.offsetWidth;
    stage.classList.add(dir > 0 ? 'slide-next' : 'slide-prev');
  };

  const renderCarouselDots = (
    container: HTMLElement | null,
    count: number,
    onPick: (index: number) => void
  ): HTMLButtonElement[] => {
    if (!container) return [];
    container.innerHTML = '';
    const dots: HTMLButtonElement[] = [];
    for (let i = 0; i < count; i++) {
      const dot = document.createElement('button');
      dot.type = 'button';
      dot.className = 'carousel-dot';
      dot.setAttribute('aria-label', `Pilih item ${i + 1}`);
      dot.addEventListener('click', (e) => {
        e.stopPropagation();
        onPick(i);
      });
      container.appendChild(dot);
      dots.push(dot);
    }
    return dots;
  };

  const bindCarouselSwipe = (stage: HTMLElement | null, onStep: (delta: -1 | 1) => void): void => {
    if (!stage) return;
    let swipeId: number | null = null;
    let startX = 0;
    let startY = 0;
    stage.addEventListener('pointerdown', (e) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      swipeId = e.pointerId;
      startX = e.clientX;
      startY = e.clientY;
    });
    const finishSwipe = (e: PointerEvent): void => {
      if (swipeId !== e.pointerId) return;
      const dx = e.clientX - startX;
      const dy = e.clientY - startY;
      swipeId = null;
      if (Math.abs(dx) >= 26 && Math.abs(dx) > Math.abs(dy)) {
        onStep(dx < 0 ? 1 : -1);
      }
    };
    stage.addEventListener('pointerup', finishSwipe);
    stage.addEventListener('pointercancel', () => {
      swipeId = null;
    });
    stage.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        onStep(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        onStep(1);
      }
    });
  };

  let bikeDotBtns: HTMLButtonElement[] = [];
  let cyclistDotBtns: HTMLButtonElement[] = [];

  const syncBikeCarouselUI = (dir: -1 | 0 | 1 = 0): void => {
    const idx = Math.max(
      0,
      BIKE_CATALOG.findIndex((b) => b.id === selectedBike)
    );
    const entry = BIKE_CATALOG[idx];
    if (bikeNameEl) bikeNameEl.textContent = entry.name;
    if (bikeTagEl) bikeTagEl.textContent = entry.tag;
    if (bikeCounterEl) bikeCounterEl.textContent = `${idx + 1} / ${BIKE_CATALOG.length}`;
    bikeDotBtns.forEach((d, i) => d.classList.toggle('active', i === idx));
    triggerSlideAnim(bikeSlideEl, dir);
  };

  const selectBikeByIndex = (rawIdx: number, dir: -1 | 0 | 1 = 0): void => {
    const idx = ((rawIdx % BIKE_CATALOG.length) + BIKE_CATALOG.length) % BIKE_CATALOG.length;
    const b = BIKE_CATALOG[idx].id;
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
    syncBikeCarouselUI(dir);
  };

  const syncCyclistCarouselUI = (dir: -1 | 0 | 1 = 0): void => {
    const idx = Math.max(
      0,
      CYCLIST_CATALOG.findIndex((c) => c.id === selectedCyclist)
    );
    const entry = CYCLIST_CATALOG[idx];
    if (cyclistNameEl) cyclistNameEl.textContent = entry.name.toUpperCase();
    if (cyclistCounterEl) cyclistCounterEl.textContent = `${idx + 1} / ${CYCLIST_CATALOG.length}`;
    cyclistDotBtns.forEach((d, i) => d.classList.toggle('active', i === idx));
    triggerSlideAnim(cyclistSlideEl, dir);
  };

  const selectCyclistByIndex = (rawIdx: number, dir: -1 | 0 | 1 = 0, playEmote = true): void => {
    const idx = ((rawIdx % CYCLIST_CATALOG.length) + CYCLIST_CATALOG.length) % CYCLIST_CATALOG.length;
    const cid = CYCLIST_CATALOG[idx].id as CyclistId;
    selectedCyclist = cid;
    saveSelectedCyclist(cid);
    player.cyclistId = cid;
    cyclistMeshes[player.id]?.setCyclistId(cid);
    raceGarageWalkerMesh.setCyclistId(cid);
    if (freeRoamSim && freeRoamPlayerMesh) {
      freeRoamSim.player.cyclistId = cid;
      freeRoamPlayerMesh.setCyclistId(cid);
    }
    freeRoamWalkerMesh?.setCyclistId(cid);
    if (playEmote) {
      raceGarageWalkerMesh.triggerEmote();
      freeRoamWalkerMesh?.triggerEmote();
    }
    syncCyclistCarouselUI(dir);
  };

  bikeDotBtns = renderCarouselDots(bikeDotsEl, BIKE_CATALOG.length, (i) => {
    const cur = BIKE_CATALOG.findIndex((b) => b.id === selectedBike);
    selectBikeByIndex(i, i >= cur ? 1 : -1);
  });
  cyclistDotBtns = renderCarouselDots(cyclistDotsEl, CYCLIST_CATALOG.length, (i) => {
    const cur = CYCLIST_CATALOG.findIndex((c) => c.id === selectedCyclist);
    selectCyclistByIndex(i, i >= cur ? 1 : -1, true);
  });
  syncBikeCarouselUI(0);
  syncCyclistCarouselUI(0);

  document.getElementById('bike-prev-btn')?.addEventListener('click', () => {
    const cur = BIKE_CATALOG.findIndex((b) => b.id === selectedBike);
    selectBikeByIndex(cur - 1, -1);
  });
  document.getElementById('bike-next-btn')?.addEventListener('click', () => {
    const cur = BIKE_CATALOG.findIndex((b) => b.id === selectedBike);
    selectBikeByIndex(cur + 1, 1);
  });
  bindCarouselSwipe(bikeSlideEl, (delta) => {
    const cur = BIKE_CATALOG.findIndex((b) => b.id === selectedBike);
    selectBikeByIndex(cur + delta, delta);
  });

  document.getElementById('cyclist-prev-btn')?.addEventListener('click', () => {
    const cur = CYCLIST_CATALOG.findIndex((c) => c.id === selectedCyclist);
    selectCyclistByIndex(cur - 1, -1, true);
  });
  document.getElementById('cyclist-next-btn')?.addEventListener('click', () => {
    const cur = CYCLIST_CATALOG.findIndex((c) => c.id === selectedCyclist);
    selectCyclistByIndex(cur + 1, 1, true);
  });
  bindCarouselSwipe(cyclistSlideEl, (delta) => {
    const cur = CYCLIST_CATALOG.findIndex((c) => c.id === selectedCyclist);
    selectCyclistByIndex(cur + delta, delta, true);
  });

  document.getElementById('menu-play-btn')?.addEventListener('click', openModeSelectModal);
  document.getElementById('menu-setting-btn')?.addEventListener('click', openSettingsModal);
  document.getElementById('menu-exit-btn')?.addEventListener('click', handleExitGame);
  document.getElementById('exit-back-btn')?.addEventListener('click', closeExitScreen);
  document.getElementById('select-race-btn')?.addEventListener('click', () => {
    closeModeSelectModal();
    applyGameMode('race');
    openGarage();
  });
  document.getElementById('select-freeroam-btn')?.addEventListener('click', () => {
    closeModeSelectModal();
    applyGameMode('freeroam');
    openGarage();
  });
  document.getElementById('mode-select-back-btn')?.addEventListener('click', closeModeSelectModal);
  document.getElementById('garage-go-btn')?.addEventListener('click', launchPlay);
  document.getElementById('garage-back-btn')?.addEventListener('click', backToTitle);
  document.getElementById('settings-close-btn')?.addEventListener('click', closeSettingsModal);
  document.getElementById('setting-mute-btn')?.addEventListener('click', toggleMute);
  document.getElementById('ticket-close-btn')?.addEventListener('click', closeTicketModal);
  document.querySelectorAll<HTMLButtonElement>('#ticket-modal .ticket-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.boat as BoatKind | undefined;
      if (!kind || !freeRoamSim) return;
      freeRoamSim.buyBoatTicket(kind);
      closeTicketModal();
      audio.playOvertake();
      hud.showToast(`🎟️ Tiket ${BOAT_LABELS[kind]} aktif! Masuk area merah di Dermaga untuk naik.`, 3.0);
    });
  });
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
  document.getElementById('btn-pause-controls')?.addEventListener('click', openSettingsModal);
  document.getElementById('btn-mobile-pause')?.addEventListener('click', () => {
    if (phase === 'racing') togglePause();
  });
  const hudBrandBtn = document.getElementById('hud-brand-btn');
  hudBrandBtn?.addEventListener('click', () => {
    if (phase === 'racing') togglePause();
  });
  hudBrandBtn?.addEventListener('keydown', (e) => {
    if ((e.key === 'Enter' || e.key === ' ') && phase === 'racing') {
      e.preventDefault();
      togglePause();
    }
  });

  // Desktop: Pointer Lock free mouse-look (cursor hidden); Mobile: right-half touch drag
  const canvasEl = renderer.domElement;
  document.addEventListener('pointerlockchange', () => {
    const locked = isDesktopPointerLocked();
    canvasEl.classList.toggle('cam-dragging', locked);
    if (!locked) {
      if (suppressPauseOnUnlock) {
        suppressPauseOnUnlock = false;
        return;
      }
      if (phase === 'racing') {
        togglePause();
      }
    } else {
      suppressPauseOnUnlock = false;
    }
  });

  document.addEventListener('mousemove', (e) => {
    if (!isDesktopPointerLocked()) return;
    if (phase !== 'racing' && phase !== 'countdown') return;
    if (isAnyOverlayOpen()) return;
    if (Math.abs(e.movementX) > 250 || Math.abs(e.movementY) > 250) return;
    camOrbitIdleTimer = 0;
    camOrbitYaw -= e.movementX * 0.0032;
    if (cameraMode === 'helmet') {
      camOrbitYaw = THREE.MathUtils.clamp(camOrbitYaw, -1.35, 1.35);
    } else {
      while (camOrbitYaw > Math.PI) camOrbitYaw -= Math.PI * 2;
      while (camOrbitYaw < -Math.PI) camOrbitYaw += Math.PI * 2;
    }
    camOrbitPitch = THREE.MathUtils.clamp(camOrbitPitch + e.movementY * 0.0024, -0.35, 0.65);
  });

  canvasEl.addEventListener('pointerdown', (e) => {
    if (phase !== 'racing' && phase !== 'countdown') return;
    if (isAnyOverlayOpen()) return;
    if (e.pointerType === 'mouse') {
      e.preventDefault();
      if (!isDesktopPointerLocked()) {
        requestDesktopPointerLock();
      } else if (e.button === 2) {
        resetCameraOrbit();
      }
      return;
    }
    if (camDragPointerId !== null) return;
    if (e.clientX < window.innerWidth * 0.5) {
      return;
    }
    e.preventDefault();
    camDragPointerId = e.pointerId;
    camDragActive = true;
    camDragLastX = e.clientX;
    camDragLastY = e.clientY;
    camOrbitIdleTimer = 0;
    try {
      canvasEl.setPointerCapture(e.pointerId);
    } catch {
      // ignore if capture is unavailable
    }
    canvasEl.classList.add('cam-dragging');
  });

  canvasEl.addEventListener('pointermove', (e) => {
    if (e.pointerId !== camDragPointerId || !camDragActive) return;
    e.preventDefault();
    const dx = e.clientX - camDragLastX;
    const dy = e.clientY - camDragLastY;
    camDragLastX = e.clientX;
    camDragLastY = e.clientY;
    camOrbitIdleTimer = 0;
    const yawSens = e.pointerType === 'mouse' ? 0.0052 : 0.0065;
    const pitchSens = e.pointerType === 'mouse' ? 0.0038 : 0.0046;
    camOrbitYaw -= dx * yawSens;
    if (cameraMode === 'helmet') {
      camOrbitYaw = THREE.MathUtils.clamp(camOrbitYaw, -1.35, 1.35);
    } else {
      while (camOrbitYaw > Math.PI) camOrbitYaw -= Math.PI * 2;
      while (camOrbitYaw < -Math.PI) camOrbitYaw += Math.PI * 2;
    }
    camOrbitPitch = THREE.MathUtils.clamp(camOrbitPitch + dy * pitchSens, -0.35, 0.65);
  });

  const endCamDrag = (e?: PointerEvent): void => {
    if (e && e.pointerId !== camDragPointerId) return;
    camDragPointerId = null;
    camDragActive = false;
    canvasEl.classList.remove('cam-dragging');
  };
  canvasEl.addEventListener('pointerup', endCamDrag);
  canvasEl.addEventListener('pointercancel', endCamDrag);
  canvasEl.addEventListener('lostpointercapture', endCamDrag);
  window.addEventListener('blur', () => endCamDrag());
  canvasEl.addEventListener('dblclick', () => {
    if (phase === 'racing' || phase === 'countdown') resetCameraOrbit();
  });
  canvasEl.addEventListener('contextmenu', (e) => {
    if (phase === 'racing' || phase === 'countdown') e.preventDefault();
  });

  document.getElementById('btn-resume')?.addEventListener('click', togglePause);
  document.getElementById('btn-finish-roam')?.addEventListener('click', () => {
    if (gameMode === 'freeroam' && freeRoamSim) {
      releaseDesktopPointerLock();
      disconnectMultiplayer();
      audio.updateFreeRoamAmbience(false, false, false, false, 0, 0.016, false);
      phase = 'finished';
      hud.showFreeRoamFinishModal(freeRoamSim);
    }
  });
  document.getElementById('btn-restart')?.addEventListener('click', restartRace);
  document.getElementById('btn-mode')?.addEventListener('click', () => {
    returnToMainMenu();
    openModeSelectModal();
  });
  document.getElementById('btn-main-menu')?.addEventListener('click', returnToMainMenu);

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
      releaseDesktopPointerLock();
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

  const getGarageFraming = (): { rightDist: number; panFwd: number } => {
    const w = Math.max(320, window.innerWidth);
    const h = Math.max(240, window.innerHeight);
    const isCompact = w <= 860 || h <= 500;
    const rightDist = isCompact ? 3.65 : 3.35;
    if (w <= 640) return { rightDist, panFwd: 0.25 };
    const cardPx = Math.min(356, w * (isCompact ? 0.54 : 0.46)) + 24;
    const cardFrac = THREE.MathUtils.clamp(cardPx / w, 0.18, 0.58);
    const halfW =
      rightDist * Math.tan(THREE.MathUtils.degToRad(camera.fov * 0.5)) * camera.aspect;
    return { rightDist, panFwd: halfW * cardFrac * 1.02 };
  };

  const kuntiScareEl = document.getElementById('kuntilanak-scare');
  const kuntiPreload = new Image();
  kuntiPreload.src = './assets/images/kuntilanak.webp';
  let kuntiTimer: number | null = null;
  const clearKuntilanakScare = (): void => {
    if (kuntiTimer !== null) {
      window.clearTimeout(kuntiTimer);
      kuntiTimer = null;
    }
    if (kuntiScareEl) {
      kuntiScareEl.classList.remove('active');
      kuntiScareEl.hidden = true;
    }
  };
  const triggerKuntilanakScare = (): void => {
    audio.playKuntilanakJumpscare();
    if (!kuntiScareEl) return;
    if (kuntiTimer !== null) window.clearTimeout(kuntiTimer);
    kuntiScareEl.hidden = false;
    kuntiScareEl.classList.remove('active');
    void kuntiScareEl.offsetWidth;
    kuntiScareEl.classList.add('active');
    kuntiTimer = window.setTimeout(clearKuntilanakScare, 1900);
  };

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
      if (freeRoamSim?.onFoot) {
        freeRoamWalkerMesh?.triggerEmote('drink', 2.7);
      }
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
      if (multiplayer.isConnected() && freeRoamSim) {
        multiplayer.sendBell(freeRoamSim.x, freeRoamSim.z);
      }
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
      document
        .querySelectorAll('#bike-picker .bike-opt')
        .forEach((el) => el.classList.toggle('active', (el as HTMLElement).dataset.bike === newBike));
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
    onOpenTicketBooth: () => {
      audio.playInteract();
      openTicketModal();
    },
    onNeedBoatTicket: () => {
      audio.playHazardBump();
      hud.showToast('🎟️ Beli tiket dulu di Loket Wisata Air (area merah sebelah dermaga)!', 2.6);
    },
    onBoardBoat: (kind) => {
      audio.playOvertake();
      hud.setDismounted(false);
      const msg =
        kind === 'banana'
          ? '🍌 Naik Banana Boat! Dikemudikan NPC — nikmati ombak, tekan [F] untuk turun.'
          : kind === 'kapal'
            ? '⛵ Naik Perahu Wisata! Dikemudikan nahkoda NPC — duduk santai keliling Kalimalang, tekan [F] untuk turun.'
            : `🚤 Naik ${BOAT_LABELS[kind]}! Tekan [F] untuk turun kembali ke dermaga.`;
      hud.showToast(msg, 2.8);
    },
    onLeaveBoat: () => {
      audio.playInteract();
      hud.setDismounted(true);
      hud.showToast('🏝️ Turun ke Dermaga Kalimalang. Sepeda terparkir di dekat loket!', 2.2);
    },
    onEasterEggSpot: (kind, label, foundCount, total, firstTime) => {
      audio.playEasterEggSound(kind);
      const icon = kind === 'bigfoot' ? '🦶' : '👻';
      const action =
        kind === 'bigfoot'
          ? 'Awas ketabrak!'
          : kind === 'pocong'
            ? 'Lompat-lompat di semak!'
            : 'Melayang di tepi sungai!';
      const tag = firstTime ? `EASTER EGG ${foundCount}/${total}` : 'EASTER EGG';
      hud.showToast(`${icon} ${tag}: ${label}! ${action} +Boost`, 3.0);
    },
    onKuntilanakHit: () => {
      triggerKuntilanakScare();
    },
    onTelolet: () => {
      audio.playTelolet();
      hud.showToast('🎺 OM TELOLET OM!! Bus/Truk Bekasi Membalas!', 2.2);
    },
  };

  let prevTime = performance.now();
  let elapsed = 0;
  const roamPosTmp = new THREE.Vector3();
  const bikePosTmp = new THREE.Vector3();
  const roamFwdTmp = new THREE.Vector3();
  const roamRightTmp = new THREE.Vector3();
  const worldUpVec = new THREE.Vector3(0, 1, 0);

  const roamLookTmp = new THREE.Vector3();
  const orbitPivotTmp = new THREE.Vector3();
  const applyOrbitChaseCamera = (
    anchor: THREE.Vector3,
    baseFwd: THREE.Vector3,
    backDist: number,
    heightUp: number,
    focusH: number,
    lookAhead: number,
    pitchSlopeBias: number,
    lean: number,
    dt: number
  ): void => {
    const baseYaw = Math.atan2(baseFwd.x, baseFwd.z);
    const orbitYaw = baseYaw + camOrbitYaw;
    const radius = Math.hypot(backDist, heightUp - focusH);
    const basePitch = Math.atan2(heightUp - focusH, backDist);
    const pitch = THREE.MathUtils.clamp(basePitch + camOrbitPitch, 0.05, 1.08);
    const cosP = Math.cos(pitch);

    orbitPivotTmp.copy(anchor).addScaledVector(worldUpVec, focusH);
    desiredCamPos.set(
      orbitPivotTmp.x - Math.sin(orbitYaw) * cosP * radius,
      Math.max(anchor.y + 0.45, orbitPivotTmp.y + Math.sin(pitch) * radius),
      orbitPivotTmp.z - Math.cos(orbitYaw) * cosP * radius
    );

    const orbitBlend = THREE.MathUtils.clamp(Math.hypot(camOrbitYaw, camOrbitPitch) / 0.35, 0, 1);
    desiredTarget
      .copy(orbitPivotTmp)
      .addScaledVector(baseFwd, lookAhead * (1 - orbitBlend))
      .addScaledVector(worldUpVec, pitchSlopeBias * (1 - orbitBlend));

    const camOrbitActive = camDragActive || isDesktopPointerLocked();
    const posRate = camOrbitActive ? 18 : 10;
    const tgtRate = camOrbitActive ? 20 : 12;
    camPos.lerp(desiredCamPos, 1 - Math.exp(-posRate * dt));
    camTarget.lerp(desiredTarget, 1 - Math.exp(-tgtRate * dt));
    camera.position.copy(camPos);
    camera.lookAt(camTarget);
    camera.rotateZ(-lean * 0.16 * (1 - orbitBlend));
  };

  const animate = (now: number): void => {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) * 0.001));
    prevTime = now;

    if (phase === 'paused') {
      if (gameMode === 'freeroam' && multiplayer.isConnected()) {
        multiplayer.sendLocalState(buildLocalPacket());
        updateRemoteRiders(dt);
      }
      audio.updateRace(0, false, false, false, false, dt);
      audio.updateFreeRoamAmbience(false, false, false, false, 0, dt, false);
      renderScene();
      return;
    }

    elapsed += dt;
    city.skyMat.uniforms.uTime.value = elapsed;
    weather.update(dt, camera.position);

    if (gameMode === 'freeroam' && freeRoamWorld && freeRoamSim && freeRoamPlayerMesh) {
      if (phase === 'garage') {
        garageBikePosTmp.set(-10.1, 0.22, 42);
      }
      freeRoamWorld.update(
        dt,
        elapsed,
        camera.position.x,
        camera.position.z,
        cullDist,
        phase === 'garage' ? garageBikePosTmp : undefined
      );
      streetEvents.updateParticles(dt);

      if (phase === 'racing') {
        const roamInput = ticketModalOpen
          ? { steer: 0, pedal: false, brake: false, sprint: false, hop: false, wheelie: false, bell: false }
          : input.sample();
        freeRoamSim.step(roamInput, freeRoamWorld, freeRoamCallbacks, dt, weather.mode === 'gerimis');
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
        if (multiplayer.isConnected()) {
          multiplayer.sendLocalState(buildLocalPacket());
          updateRemoteRiders(dt);
        }
      } else if (phase === 'garage') {
        freeRoamSim.player.lean = 0;
        freeRoamSim.player.hopY = 0;
      }

      roamPosTmp.set(freeRoamSim.x, freeRoamSim.y, freeRoamSim.z);
      roamFwdTmp.set(Math.sin(freeRoamSim.yaw), 0, Math.cos(freeRoamSim.yaw));
      roamRightTmp.crossVectors(roamFwdTmp, worldUpVec).normalize();

      if (phase === 'garage') {
        roamFwdTmp.set(0, 0, -1);
        roamRightTmp.set(1, 0, 0);
        freeRoamWorld.hidePlayerBoat();
        freeRoamPlayerMesh.setRiderVisible(false);
        freeRoamPlayerMesh.updateWorld(freeRoamSim.player, garageBikePosTmp, Math.PI, 0);
        if (freeRoamWalkerMesh) {
          garageWalkerPosTmp
            .copy(garageBikePosTmp)
            .addScaledVector(roamRightTmp, 0.55)
            .addScaledVector(roamFwdTmp, -0.82);
          const standYaw = Math.atan2(
            roamRightTmp.x * 0.92 + roamFwdTmp.x * 0.38,
            roamRightTmp.z * 0.92 + roamFwdTmp.z * 0.38
          );
          freeRoamWalkerMesh.root.visible = true;
          freeRoamWalkerMesh.update(garageWalkerPosTmp, standYaw, 0, 0, 0, false);
        }
      } else if (freeRoamSim.activeBoat) {
        freeRoamPlayerMesh.setRiderVisible(false);
        bikePosTmp.set(freeRoamSim.bikeX, freeRoamSim.bikeY, freeRoamSim.bikeZ);
        freeRoamPlayerMesh.updateWorld(freeRoamSim.player, bikePosTmp, freeRoamSim.bikeYaw, 0);
        if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
        freeRoamWorld.updatePlayerBoat(
          freeRoamSim.activeBoat,
          selectedCyclist,
          freeRoamSim.x,
          freeRoamSim.y,
          freeRoamSim.z,
          freeRoamSim.yaw,
          freeRoamSim.boatRoll,
          freeRoamSim.player.speed,
          elapsed
        );
      } else if (freeRoamSim.onFoot && freeRoamWalkerMesh) {
        freeRoamWorld.hidePlayerBoat();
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
        freeRoamWorld.hidePlayerBoat();
        freeRoamPlayerMesh.setRiderVisible(true);
        if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
        freeRoamPlayerMesh.updateWorld(
          freeRoamSim.player,
          roamPosTmp,
          freeRoamSim.yaw,
          freeRoamSim.pitchSlope
        );
      }

      city.skyDome.position.copy(phase === 'garage' ? garageBikePosTmp : roamPosTmp);

      if (phase === 'garage') {
        const { rightDist, panFwd } = getGarageFraming();
        const sway = Math.sin(elapsed * 0.55) * 0.35;
        desiredCamPos
          .copy(garageBikePosTmp)
          .addScaledVector(roamRightTmp, rightDist)
          .addScaledVector(roamFwdTmp, panFwd + 0.65 + sway)
          .addScaledVector(worldUpVec, 1.14);
        desiredTarget
          .copy(garageBikePosTmp)
          .addScaledVector(roamFwdTmp, panFwd - 0.15)
          .addScaledVector(worldUpVec, 0.88);
        camPos.lerp(desiredCamPos, 1 - Math.exp(-7 * dt));
        camTarget.lerp(desiredTarget, 1 - Math.exp(-8 * dt));
        camera.position.copy(camPos);
        camera.lookAt(camTarget);
      } else if (cameraMode === 'helmet') {
        const clampedYaw = THREE.MathUtils.clamp(camOrbitYaw, -1.35, 1.35);
        roamLookTmp.copy(roamFwdTmp).applyAxisAngle(worldUpVec, clampedYaw);
        desiredCamPos
          .copy(roamPosTmp)
          .addScaledVector(roamFwdTmp, freeRoamSim.activeBoat ? 1.2 : freeRoamSim.onFoot ? 0.25 : 0.55)
          .addScaledVector(worldUpVec, freeRoamSim.activeBoat ? 1.85 : freeRoamSim.onFoot ? 1.68 : 1.62);
        desiredTarget
          .copy(roamPosTmp)
          .addScaledVector(roamLookTmp, 28)
          .addScaledVector(
            worldUpVec,
            (freeRoamSim.onFoot ? 1.55 : 1.3) + freeRoamSim.pitchSlope * 20 - Math.sin(camOrbitPitch) * 18
          );
        camera.position.copy(desiredCamPos);
        camera.lookAt(desiredTarget);
        camera.rotateZ(-freeRoamSim.player.lean * 0.3);
      } else {
        if (!camDragActive && !isDesktopPointerLocked() && (Math.abs(camOrbitYaw) > 0.001 || Math.abs(camOrbitPitch) > 0.001)) {
          if (Math.abs(freeRoamSim.player.speed) > 11 && !freeRoamSim.onFoot) {
            camOrbitIdleTimer += dt;
            if (camOrbitIdleTimer > 5.5) {
              const decay = Math.exp(-1.8 * dt);
              camOrbitYaw *= decay;
              camOrbitPitch *= decay;
            }
          } else {
            camOrbitIdleTimer = 0;
          }
        }
        const isBanana = freeRoamSim.activeBoat === 'banana';
        const backDist = freeRoamSim.activeBoat
          ? cameraMode === 'low'
            ? 5.5
            : isBanana
              ? 10.5
              : 7.2
          : freeRoamSim.onFoot
            ? cameraMode === 'low'
              ? 2.6
              : 4.8
            : cameraMode === 'low'
              ? 4.4
              : 6.4;
        const heightUp = freeRoamSim.activeBoat
          ? cameraMode === 'low'
            ? 2.0
            : isBanana
              ? 3.8
              : 2.8
          : freeRoamSim.onFoot
            ? cameraMode === 'low'
              ? 1.45
              : 2.35
            : cameraMode === 'low'
              ? 1.55
              : 2.95;
        const focusH = freeRoamSim.onFoot ? 1.25 : 1.15;
        const lookAhead = freeRoamSim.onFoot ? 8 : 14;
        applyOrbitChaseCamera(
          roamPosTmp,
          roamFwdTmp,
          backDist,
          heightUp,
          focusH,
          lookAhead,
          freeRoamSim.pitchSlope * 6,
          freeRoamSim.player.lean,
          dt
        );
      }

      const targetFov =
        64 +
        Math.max(0, (Math.abs(freeRoamSim.player.speed) - 12) / 14) * 10 +
        (freeRoamSim.player.boostTimer > 0 ? 5 : 0);
      if (Math.abs(camera.fov - targetFov) > 0.05) {
        camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6 * dt));
        camera.updateProjectionMatrix();
      }

      renderScene();
      return;
    }

    track.boostMat.uniforms.uTime.value = elapsed;

    if (phase === 'garage') {
      track.sampleRacerPose(player, sampleTmp);
      garageBikePosTmp
        .copy(sampleTmp.pos)
        .addScaledVector(sampleTmp.right, -10.85)
        .addScaledVector(sampleTmp.up, 0.22);
    }

    // Update live Indonesian morning traffic, animated Bekasi city, sidewalk pedestrians & street events
    city.update(dt, elapsed, camera.position.x, camera.position.z, cullDist);
    cityLife.update(
      dt,
      track,
      elapsed,
      camera.position.x,
      camera.position.z,
      cullDist,
      phase === 'garage' ? garageBikePosTmp : undefined
    );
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
      phase === 'racing',
      camera.position.x,
      camera.position.z,
      cullDist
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
      sim.step(racers, raceInput, track, cityLife, callbacks, dt, weather.mode === 'gerimis');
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
      player.lean = 0;
      player.hopY = 0;
    }

    // Update all 8 cyclist meshes
    for (let i = 0; i < racers.length; i++) {
      track.sampleRacerPose(racers[i], sampleTmp);
      if (phase === 'garage' && racers[i].isPlayer) {
        const bikeYaw = Math.atan2(sampleTmp.tangent.x, sampleTmp.tangent.z);
        cyclistMeshes[i].updateWorld(racers[i], garageBikePosTmp, bikeYaw, 0);
      } else {
        cyclistMeshes[i].update(racers[i], sampleTmp);
      }
    }

    // Update Camera relative to player
    track.sampleRacerPose(player, sampleTmp);
    const riderPos = sampleTmp.pos
      .clone()
      .addScaledVector(sampleTmp.right, track.getRacerLat(player))
      .addScaledVector(sampleTmp.up, player.surfaceY);
    city.skyDome.position.copy(phase === 'garage' ? garageBikePosTmp : riderPos);

    if (phase === 'garage') {
      garageWalkerPosTmp
        .copy(garageBikePosTmp)
        .addScaledVector(sampleTmp.right, 0.55)
        .addScaledVector(sampleTmp.tangent, -0.82);
      const standYaw = Math.atan2(
        sampleTmp.right.x * 0.92 + sampleTmp.tangent.x * 0.38,
        sampleTmp.right.z * 0.92 + sampleTmp.tangent.z * 0.38
      );
      raceGarageWalkerMesh.root.visible = true;
      raceGarageWalkerMesh.update(garageWalkerPosTmp, standYaw, 0, 0, 0, false);

      const { rightDist, panFwd } = getGarageFraming();
      const sway = Math.sin(elapsed * 0.55) * 0.35;
      desiredCamPos
        .copy(garageBikePosTmp)
        .addScaledVector(sampleTmp.right, rightDist)
        .addScaledVector(sampleTmp.tangent, panFwd + 0.65 + sway)
        .addScaledVector(sampleTmp.up, 1.14);
      desiredTarget
        .copy(garageBikePosTmp)
        .addScaledVector(sampleTmp.tangent, panFwd - 0.15)
        .addScaledVector(sampleTmp.up, 0.88);
      camPos.lerp(desiredCamPos, 1 - Math.exp(-7 * dt));
      camTarget.lerp(desiredTarget, 1 - Math.exp(-8 * dt));
      camera.position.copy(camPos);
      camera.lookAt(camTarget);
    } else {
      raceGarageWalkerMesh.root.visible = false;
    }
    if (phase === 'garage') {
      // camera already positioned above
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
      const clampedYaw = THREE.MathUtils.clamp(camOrbitYaw, -1.35, 1.35);
      roamLookTmp.copy(sampleTmp.tangent).applyAxisAngle(worldUpVec, clampedYaw);
      desiredCamPos
        .copy(riderPos)
        .addScaledVector(sampleTmp.tangent, 0.55)
        .addScaledVector(sampleTmp.up, 1.62);
      desiredTarget
        .copy(riderPos)
        .addScaledVector(roamLookTmp, 28)
        .addScaledVector(sampleTmp.up, 1.3 - Math.sin(camOrbitPitch) * 18);
      camera.position.copy(desiredCamPos);
      camera.lookAt(desiredTarget);
      camera.rotateZ(-player.lean * 0.3);
    } else {
      if (!camDragActive && !isDesktopPointerLocked() && (Math.abs(camOrbitYaw) > 0.001 || Math.abs(camOrbitPitch) > 0.001)) {
        if (player.speed > 5) {
          camOrbitIdleTimer += dt;
          if (camOrbitIdleTimer > 3.5) {
            const decay = Math.exp(-2.2 * dt);
            camOrbitYaw *= decay;
            camOrbitPitch *= decay;
          }
        } else {
          camOrbitIdleTimer = 0;
        }
      }
      const backDist = cameraMode === 'low' ? 4.4 : 6.4;
      const heightUp = cameraMode === 'low' ? 1.55 : 2.95;
      applyOrbitChaseCamera(
        riderPos,
        sampleTmp.tangent,
        backDist,
        heightUp,
        1.15,
        14,
        0,
        player.lean,
        dt
      );
    }

    const targetFov =
      64 + Math.max(0, (player.speed - 12) / 14) * 10 + (player.boostTimer > 0 ? 5 : 0);
    if (Math.abs(camera.fov - targetFov) > 0.05) {
      camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6 * dt));
      camera.updateProjectionMatrix();
    }

    renderScene();
  };

  requestAnimationFrame(animate);
}

main();
