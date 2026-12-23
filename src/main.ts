import './style.css';
import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import {
  createCinematicGradeShader,
  createProceduralSkyEnvMap,
  setGlobalShaderQuality,
  updateWorldShaderUniforms,
} from './assets/shaders';
import { GRAPHICS_QUALITY_CONFIG } from './core/graphics';

import {
  countUncachedAssets,
  initAssetManifest,
  precacheUrlsInBackground,
} from './assets/assetCache';
import { AnomalyCyclist, AnomalyPeloton, LongAnomalyBike, TallAnomalyBike } from './systems/anomaly';
import { ALL_CACHED_AUDIO_URLS, ProceduralAudio } from './audio/audio';
import { loadBikeTemplates } from './assets/bikeModels';
import { buildCity } from './modes/race/city';
import { CyclistMesh, WalkingRiderMesh } from './entities/cyclist';
import { StreetEvents } from './systems/events';
import {
  BoatKind,
  ClubRaceKind,
  FreeRoamCallbacks,
  FreeRoamSimulation,
  FreeRoamWorld,
  getForestRiverX,
  isInForest,
} from './modes/freeroam/freeroam';
import { BikeToWorkCallbacks, BikeToWorkController } from './modes/career/bikeToWorkSim';
import {
  CoastalCallbacks,
  CoastalGravelSimulation,
  createCoastalRacers,
} from './modes/coastal/coastalGravelSim';
import { CoastalGravelTrack } from './modes/coastal/coastalGravelTrack';
import { CoastalGravelWorld } from './modes/coastal/coastalGravelWorld';
import { CourierCallbacks, CourierRushController } from './modes/career/courierSim';
import {
  AuthFlowError,
  changeUserPassword,
  completeExternalProfileSetup,
  completePasswordlessEmailLinkSignIn,
  consumeGoogleRedirectResult,
  defaultSystemConfig,
  fetchSystemConfig,
  fetchUserAccount,
  isInternalSyntheticEmail,
  isPendingEmailLinkUrl,
  loginWithUsername,
  logoutUser,
  registerWithUsername,
  sendPasswordlessEmailLink,
  sendPasswordReset,
  signInWithGoogle,
  subscribeAuthState,
} from './core/auth';
import { auth } from './core/firebase';
import {
  fetchLeaderboard,
  getActiveAccount,
  getActiveCoinMultiplier,
  getSystemConfig,
  recordMatchAndLeaderboard,
  setCloudCurrentMode,
  startCloudSession,
  stopCloudSession,
  syncLanguagePreference,
  syncStatsToCloud,
} from './core/cloudSave';
import { GhostRecorder, GhostReplayer } from './core/ghost';
import { GarageWorld } from './modes/garage/garageWorld';
import { KoplingCallbacks, KoplingController } from './modes/career/koplingSim';
import {
  applyDomTranslations,
  getLang,
  localizeBikeLabel,
  localizeBoatLabel,
  localizeDistrictTitle,
  localizeDownhillSectorLabel,
  localizeEasterEggLabel,
  localizeFlowLabel,
  localizeFreeRoamZone,
  localizeMission,
  localizeSegmentName,
  localizeShortcutName,
  localizeSpotName,
  localizeWildlifeLabel,
  onLangChange,
  setLang,
  t,
} from './core/i18n';
import { HudController } from './ui/hud';
import {
  HANA_IMAGE_PATHS,
  HanaOnboarding,
  hasCompletedOnboarding,
} from './ui/onboarding';
import { initIcons } from './core/icons';
import { WeatherController } from './modes/race/indonesia';
import { InputController } from './core/input';
import {
  FreeRoamMultiplayer,
  LocalPlayerPacket,
  PublicRoomInfo,
  RemotePlayerState,
} from './modes/freeroam/multiplayer';
import {
  FreeRoamEventCallbacks,
  FreeRoamEventManager,
} from './modes/freeroam/freeRoamEvents';
import {
  createDownhillRacers,
  DownhillCallbacks,
  DownhillSimulation,
} from './modes/downhill/downhillSim';
import { DownhillTrack } from './modes/downhill/downhillTrack';
import { DownhillWorld } from './modes/downhill/downhillWorld';
import {
  ALL_POLY_ASSET_PATHS,
  BIKE_TO_WORK_POLY_ASSET_PATHS,
  BOOT_POLY_ASSET_PATHS,
  COASTAL_POLY_ASSET_PATHS,
  COURIER_POLY_ASSET_PATHS,
  CYCLIST_CATALOG,
  DOWNHILL_POLY_ASSET_PATHS,
  FREEROAM_POLY_ASSET_PATHS,
  GARAGE_POLY_ASSET_PATHS,
  getUnloadedPolyAssets,
  KOPLING_POLY_ASSET_PATHS,
  preloadPolyAssets,
  RACE_POLY_ASSET_PATHS,
  setPolyAtmosphereLevels,
  setPolyNightMode,
} from './assets/polyMollyAssets';
import { createInitialRacers, RaceCallbacks, RaceSimulation } from './modes/race/race';
import { CityTrack } from './modes/race/track';
import { CityLife } from './systems/traffic';
import {
  addGowesCoins,
  BIKE_SHOP_CATALOG,
  CYCLIST_SHOP_CATALOG,
  getBikeCost,
  getCyclistCost,
  getEffectiveHelmet,
  getGowesCoins,
  getSelectedBike,
  getSelectedCyclist,
  getSelectedHelmet,
  getSelectedHelmetColor,
  getSelectedLivery,
  getShowHelmet,
  getHelmetColorCost,
  getHelmetCost,
  getUnlockedBikes,
  getUnlockedCyclists,
  getUnlockedHelmets,
  getUnlockedLiveries,
  HELMET_CATALOG,
  HELMET_COLOR_CATALOG,
  isBikeUnlocked,
  isCyclistUnlocked,
  isHelmetColorUnlocked,
  isHelmetUnlocked,
  isLiveryUnlocked,
  LIVERY_CATALOG,
  loadProgression,
  setShowHelmet,
  unlockOrSelectBike,
  unlockOrSelectCyclist,
  unlockOrSelectHelmet,
  unlockOrSelectHelmetColor,
  unlockOrSelectLivery,
} from './core/progression';
import {
  CAREER_DIFFICULTIES,
  getDifficultyCoinMult,
  loadCareerDifficulty,
  saveCareerDifficulty,
} from './core/difficulty';
import {
  BikeLiveryId,
  BikeType,
  CareerDifficulty,
  CameraMode,
  CoastalSample,
  CyclistId,
  DownhillSample,
  GameMode,
  GamePhase,
  HelmetColorId,
  HelmetId,
  Language,
  LeaderboardEntryDoc,
  LeaderboardMode,
  QualityPreset,
  RacerState,
  SaveData,
  SystemConfigDoc,
  TimeOfDay,
  TrackSample,
  UserAccountDoc,
} from './core/types';
import { setVehicleNightMode } from './entities/vehicles';

const SAVE_KEY = 'tibatiba_cyc_save_v1';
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

function clearLocalSave(): void {
  try {
    localStorage.removeItem(SAVE_KEY);
  } catch {
    // ignore storage errors
  }
}

function getActiveRiderNickname(): string {
  return (getActiveAccount()?.username || t('mp_default_name')).slice(0, 14);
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
  initIcons();
  loadProgression();

  let renderer: THREE.WebGLRenderer;
  try {
    renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: true,
      powerPreference: 'high-performance',
    });
  } catch {
    hud.showLoadingError(t('loading_webgl_error'));
    return;
  }

  const getViewportSize = (): { w: number; h: number } => {
    const w = Math.max(
      1,
      Math.round(canvas.clientWidth || window.visualViewport?.width || window.innerWidth)
    );
    const h = Math.max(
      1,
      Math.round(canvas.clientHeight || window.visualViewport?.height || window.innerHeight)
    );
    return { w, h };
  };

  const initSize = getViewportSize();
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setSize(initSize.w, initSize.h, false);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  const scene = new THREE.Scene();
  scene.fog = new THREE.FogExp2('#cfe3f0', 0.00072);
  const skyEnvTex = createProceduralSkyEnvMap(renderer);
  scene.environment = skyEnvTex;
  scene.environmentIntensity = 0.52;

  const camera = new THREE.PerspectiveCamera(
    65,
    initSize.w / initSize.h,
    0.3,
    1550
  );

  const composer = new EffectComposer(renderer);
  composer.addPass(new RenderPass(scene, camera));
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(Math.max(1, Math.floor(initSize.w * 0.5)), Math.max(1, Math.floor(initSize.h * 0.5))),
    0.20,
    0.45,
    0.88
  );
  composer.addPass(bloomPass);
  const cinematicPass = new ShaderPass(createCinematicGradeShader());
  composer.addPass(cinematicPass);

  let lastRenderW = initSize.w;
  let lastRenderH = initSize.h;
  let lastRenderDpr = renderer.getPixelRatio();

  const syncViewportSize = (force = false): { w: number; h: number } => {
    const { w, h } = getViewportSize();
    const dpr = renderer.getPixelRatio();
    if (!force && w === lastRenderW && h === lastRenderH && dpr === lastRenderDpr) {
      return { w, h };
    }
    lastRenderW = w;
    lastRenderH = h;
    lastRenderDpr = dpr;
    camera.aspect = w / h;
    camera.updateProjectionMatrix();
    renderer.setSize(w, h, false);
    composer.setPixelRatio(dpr);
    composer.setSize(w, h);
    bloomPass.resolution.set(Math.max(1, Math.floor(w * 0.5)), Math.max(1, Math.floor(h * 0.5)));
    return { w, h };
  };

  // Crisp Indonesian Morning Sunlight (~06:45 WIB)
  const hemi = new THREE.HemisphereLight('#bfe6ff', '#6c7a6e', 1.25);
  scene.add(hemi);

  const sunDir = new THREE.Vector3(-0.58, 0.28, -0.76).normalize();
  const sun = new THREE.DirectionalLight('#fff2cc', 2.2);
  const shadowMapSize = window.matchMedia?.('(pointer: coarse)').matches ? 512 : 1024;
  sun.castShadow = true;
  sun.shadow.mapSize.set(shadowMapSize, shadowMapSize);
  sun.shadow.camera.left = -58;
  sun.shadow.camera.right = 58;
  sun.shadow.camera.top = 58;
  sun.shadow.camera.bottom = -58;
  sun.shadow.camera.near = 15;
  sun.shadow.camera.far = 260;
  sun.shadow.bias = -0.0006;
  sun.shadow.normalBias = 0.035;
  sun.position.copy(sunDir).multiplyScalar(110);
  scene.add(sun, sun.target);

  // Real Night Bike Headlight (SpotLight + close warm fill PointLight)
  const playerHeadlight = new THREE.SpotLight(0xfff1cc, 0, 68, Math.PI * 0.30, 0.58, 1.05);
  const playerHeadlightTarget = new THREE.Object3D();
  playerHeadlight.target = playerHeadlightTarget;
  scene.add(playerHeadlight, playerHeadlightTarget);

  const playerNightFill = new THREE.PointLight(0xffe7bd, 0, 18, 1.35);
  scene.add(playerNightFill);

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
  audio.setBgmTrack('menu');
  audio.setBellStyle('classic');
  let selectedRaceLaps = 2;
  let dhCheerPulse = 0;

  const raceGhostRec = new GhostRecorder();
  const raceGhostRep = new GhostReplayer();
  let raceGhostMesh: CyclistMesh | null = null;
  let raceGhostState: RacerState | null = null;

  const dhGhostRec = new GhostRecorder();
  const dhGhostRep = new GhostReplayer();
  let dhGhostMesh: CyclistMesh | null = null;
  let dhGhostState: RacerState | null = null;

  let onlineDuel: {
    targetName: string;
    targetX: number;
    targetZ: number;
    elapsedSec: number;
    finished: boolean;
  } | null = null;

  const garageCoinsEl = document.getElementById('garage-coins');
  const shopCoinsEl = document.getElementById('shop-coins');
  const menuCoinsEl = document.getElementById('menu-coins');
  const syncCoinsUI = (): void => {
    const val = String(getGowesCoins());
    if (garageCoinsEl) garageCoinsEl.textContent = val;
    if (shopCoinsEl) shopCoinsEl.textContent = val;
    if (menuCoinsEl) menuCoinsEl.textContent = val;
  };
  syncCoinsUI();

  const awardCoins = (baseCoins: number, applyCareerDiff = false): number => {
    if (baseCoins <= 0) return 0;
    const mult = getActiveCoinMultiplier();
    const diffMult = applyCareerDiff ? getDifficultyCoinMult(selectedDifficulty) : 1.0;
    const total = Math.max(1, Math.round(baseCoins * mult * diffMult));
    addGowesCoins(total);
    syncCoinsUI();
    audio.playCoinEarned();
    return total;
  };
  const getGameplayBgmTrack = (): 'freeroam' | 'race' | 'downhill' | 'courier' | 'coastal_gravel' =>
    gameMode === 'freeroam' || gameMode === 'kopling'
      ? 'freeroam'
      : gameMode === 'courier' || gameMode === 'bike_to_work'
        ? 'courier'
        : gameMode === 'coastal_gravel'
          ? 'coastal_gravel'
          : gameMode === 'downhill'
            ? 'downhill'
            : 'race';
  const unlockMenuAudio = (): void => {
    audio.unlock();
  };
  window.addEventListener('pointerdown', unlockMenuAudio, { passive: true });
  window.addEventListener('keydown', unlockMenuAudio, { passive: true });

  const MENU_CLICK_SELECTOR =
    '#auth-gate button, #maintenance-screen button, #change-pw-modal button, #leaderboard-modal button, #title button, #pause-menu button, #garage button, #shop-garage button, #settings-modal button, #about-modal button, #onboarding-overlay button, #modal button, #exit-screen button, #ticket-modal button';
  document.addEventListener('click', (e) => {
    const target = e.target as Element | null;
    const btn = target?.closest(MENU_CLICK_SELECTOR) as HTMLButtonElement | null;
    if (!btn || btn.disabled) return;
    audio.playMenuClick();
  });

  let lastHoveredBtn: Element | null = null;
  document.addEventListener('pointerover', (e) => {
    if (e.pointerType !== 'mouse') return;
    const target = e.target as Element | null;
    const btn = target?.closest('button, a.profile-action-btn');
    if (!btn || btn === lastHoveredBtn) return;
    if (btn instanceof HTMLButtonElement && btn.disabled) return;
    lastHoveredBtn = btn;
    audio.playMenuHover();
  });
  document.addEventListener('pointerout', (e) => {
    if (!lastHoveredBtn) return;
    const related = e.relatedTarget as Node | null;
    if (!related || !lastHoveredBtn.contains(related)) {
      lastHoveredBtn = null;
    }
  });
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

  let selectedBike: BikeType = getSelectedBike();
  let selectedCyclist: CyclistId = getSelectedCyclist();
  let gameMode: GameMode = 'race';
  let selectedDifficulty: CareerDifficulty = loadCareerDifficulty();
  hud.setDifficulty(selectedDifficulty);
  let racers = createInitialRacers(selectedBike, selectedCyclist, selectedDifficulty);
  const cyclistMeshes = racers.map((r) => new CyclistMesh(raceWorldGroup, r));
  let player = racers.find((r) => r.isPlayer)!;
  cyclistMeshes[player.id]?.setHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
  const raceGarageWalkerMesh = new WalkingRiderMesh(raceWorldGroup, player);
  raceGarageWalkerMesh.root.visible = false;
  const garageWalkerPosTmp = new THREE.Vector3();
  const garageBikePosTmp = new THREE.Vector3();
  let finishModalTimer: number | null = null;

  let freeRoamWorld: FreeRoamWorld | null = null;
  let freeRoamSim: FreeRoamSimulation | null = null;
  let freeRoamEvents: FreeRoamEventManager | null = null;
  let courierSim: CourierRushController | null = null;
  let bikeToWorkSim: BikeToWorkController | null = null;
  let koplingSim: KoplingController | null = null;
  let freeRoamPlayerMesh: CyclistMesh | null = null;
  let freeRoamWalkerMesh: WalkingRiderMesh | null = null;

  let downhillTrack: DownhillTrack | null = null;
  let downhillWorld: DownhillWorld | null = null;
  let downhillSim: DownhillSimulation | null = null;
  let downhillRacers: RacerState[] = [];
  let downhillMeshes: CyclistMesh[] = [];
  let downhillPlayer: RacerState | null = null;
  let downhillGarageWalkerMesh: WalkingRiderMesh | null = null;
  let modeSwitching = false;
  const dhSampleTmp: DownhillSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
    bankAngle: 0,
    halfWidth: 4.4,
    surface: 'hardpack',
    curvature: 0,
    sectorId: 0,
    elevation: 300,
  };
  const dhPosTmp = new THREE.Vector3();
  const dhFwdTmp = new THREE.Vector3();
  const dhRightTmp = new THREE.Vector3();

  let coastalTrack: CoastalGravelTrack | null = null;
  let coastalWorld: CoastalGravelWorld | null = null;
  let coastalSim: CoastalGravelSimulation | null = null;
  let coastalRacers: RacerState[] = [];
  let coastalMeshes: CyclistMesh[] = [];
  let coastalPlayer: RacerState | null = null;
  let coastalGarageWalkerMesh: WalkingRiderMesh | null = null;
  const coastalSampleTmp: CoastalSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
    halfWidth: 4.6,
    surface: 'wood_pier',
    sectorId: 0,
    bankAngle: 0,
    elevation: 0,
  };
  const coastalPosTmp = new THREE.Vector3();
  const coastalFwdTmp = new THREE.Vector3();
  const coastalRightTmp = new THREE.Vector3();
  let snapCameraNextFrame = false;

  let roamNetMode: 'offline' | 'online' = 'offline';
  let mpRole: 'host' | 'join' = 'host';
  let mpPublic = true;
  let mpBusy = false;
  let mpAttemptToken = 0;
  let scanCounter = 0;

  const remoteRiders = new Map<string, RemoteRiderVisual>();
  const remotePosTmp = new THREE.Vector3();
  const remoteBikePosTmp = new THREE.Vector3();

  const mpRoomNameInput = document.getElementById('mp-room-name') as HTMLInputElement | null;
  const mpJoinCodeInput = document.getElementById('mp-join-code') as HTMLInputElement | null;
  const mpOnlineBox = document.getElementById('mp-online-box');
  const mpHostPanel = document.getElementById('mp-host-panel');
  const mpJoinPanel = document.getElementById('mp-join-panel');
  const mpHostHint = document.getElementById('mp-host-hint');
  const mpRoomListEl = document.getElementById('mp-room-list');
  const mpStatusEl = document.getElementById('mp-status');
  const mpRefreshBtn = document.getElementById('mp-refresh-rooms') as HTMLButtonElement | null;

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
        v.walker.update(remotePosTmp, v.yaw, v.walkPhase, v.speed, v.hopY, t.celebrating, t.sprinting);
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
      hud.showToast(t('mp_toast_join', { name }), 2.0);
    },
    onPlayerLeave: (name) => {
      hud.showToast(t('mp_toast_leave', { name }), 1.8);
    },
    onBell: (name, x, z) => {
      if (!freeRoamSim) return;
      const dist = Math.hypot(x - freeRoamSim.x, z - freeRoamSim.z);
      if (dist < 48) {
        audio.playBicycleBell();
      }
      if (dist < 22) {
        hud.showToast(t('mp_toast_bell', { name }), 1.4);
      }
    },
    onHostDisconnected: () => {
      clearRemoteRiders();
      onlineDuel = null;
      hud.setOnlineSocialVisible(false);
      if (freeRoamSim && freeRoamWorld) {
        freeRoamSim.isOnline = false;
        freeRoamWorld.setOfflineClubHubsVisible(!freeRoamSim.courierMode);
      }
      hud.setOnlineBadge(null, 1, false);
      hud.showToast(t('mp_toast_host_closed'), 2.6);
    },
    onEmote: (id, name, emote, chatText) => {
      const v = remoteRiders.get(id);
      if (!v) return;
      v.cyclist.setChatBubble(chatText, 3.2);
      if (v.onFoot) {
        v.walker.triggerEmote(emote, 2.7);
      }
      hud.showToast(`${name}: ${chatText}`, 2.4);
    },
    onDuelStart: (hostName, targetName, targetX, targetZ) => {
      onlineDuel = { targetName, targetX, targetZ, elapsedSec: 0, finished: false };
      audio.playSegmentStart();
      hud.showToast(t('toast_duel_start', { host: hostName, target: targetName }), 2.8);
    },
    onDuelFinish: (name, timeSec) => {
      onlineDuel = null;
      audio.playMedal(false);
      hud.showToast(t('toast_duel_win', { name, sec: timeSec.toFixed(1) }), 2.8);
    },
  });

  const disconnectMultiplayer = (): void => {
    mpAttemptToken++;
    multiplayer.leave();
    clearRemoteRiders();
    onlineDuel = null;
    hud.setOnlineSocialVisible(false);
    if (freeRoamSim && freeRoamWorld) {
      freeRoamSim.isOnline = false;
      freeRoamWorld.setOfflineClubHubsVisible(!freeRoamSim.courierMode);
    }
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
  const TIME_OF_DAY_ORDER: readonly TimeOfDay[] = ['pagi', 'siang', 'sore', 'malam'];
  const FREEROAM_PHASE_SEC = 60; // 60s per phase => 4-minute full day cycle
  let freeRoamClockSec = 0;
  const getTimeOfDayToast = (tod: TimeOfDay): string =>
    tod === 'pagi'
      ? t('time_pagi')
      : tod === 'siang'
        ? t('time_siang')
        : tod === 'sore'
          ? t('time_sore')
          : t('time_malam');
  let countdownTimer = 0;
  let lastBeep = 4;
  let save = loadSave();

  hud.initMinimap(track, racers);
  hud.setMode('race');

  const isMobileTouch = (): boolean =>
    window.matchMedia('(hover: none) and (pointer: coarse)').matches;

  const settingsModal = document.getElementById('settings-modal');
  const aboutModal = document.getElementById('about-modal');
  const exitScreen = document.getElementById('exit-screen');
  const authGateEl = document.getElementById('auth-gate');
  const maintenanceScreenEl = document.getElementById('maintenance-screen');
  const changePwModalEl = document.getElementById('change-pw-modal');
  const leaderboardModalEl = document.getElementById('leaderboard-modal');
  const onboardingOverlayEl = document.getElementById('onboarding-overlay');
  const onboarding = new HanaOnboarding({
    onStartTypingSound: () => audio.startTypingSound(),
    onStopTypingSound: () => audio.stopTypingSound(),
    onClickSound: () => audio.playMenuClick(),
    onUnlockAudio: () => audio.unlock(),
  });
  const isAnyOverlayOpen = (): boolean =>
    ticketModalOpen ||
    Boolean(onboardingOverlayEl && !onboardingOverlayEl.hidden) ||
    Boolean(authGateEl && !authGateEl.hidden) ||
    Boolean(maintenanceScreenEl && !maintenanceScreenEl.hidden) ||
    Boolean(changePwModalEl && !changePwModalEl.hidden) ||
    Boolean(leaderboardModalEl && !leaderboardModalEl.hidden) ||
    Boolean(settingsModal && !settingsModal.hidden) ||
    Boolean(aboutModal && !aboutModal.hidden) ||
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
  let cullDist = GRAPHICS_QUALITY_CONFIG[qualityPreset].cullDist;
  let currentShadowMapSize = shadowMapSize;

  const applyQualityPreset = (preset: QualityPreset): void => {
    qualityPreset = preset;
    saveQualityPreset(preset);
    const cfg = GRAPHICS_QUALITY_CONFIG[preset];
    const mobile = isMobileTouch();
    setGlobalShaderQuality(cfg.shaderTier);
    cullDist = cfg.cullDist;
    if (camera.far !== cfg.cameraFar) {
      camera.far = cfg.cameraFar;
      camera.updateProjectionMatrix();
    }
    const maxDpr = mobile ? cfg.maxDprMobile : cfg.maxDprDesktop;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, maxDpr));
    scene.environment = cfg.iblScale > 0 ? skyEnvTex : null;

    if (!cfg.shadowsEnabled) {
      sun.castShadow = false;
      renderer.shadowMap.autoUpdate = false;
      renderer.shadowMap.needsUpdate = true;
    } else {
      renderer.shadowMap.autoUpdate = true;
      sun.castShadow = true;
      const targetMapSize = mobile ? cfg.shadowMapMobile : cfg.shadowMapDesktop;
      if (targetMapSize !== currentShadowMapSize) {
        sun.shadow.map?.dispose();
        sun.shadow.map = null;
        sun.shadow.mapSize.set(targetMapSize, targetMapSize);
        currentShadowMapSize = targetMapSize;
      }
      sun.shadow.camera.left = -cfg.shadowExtent;
      sun.shadow.camera.right = cfg.shadowExtent;
      sun.shadow.camera.top = cfg.shadowExtent;
      sun.shadow.camera.bottom = -cfg.shadowExtent;
      sun.shadow.camera.updateProjectionMatrix();
    }

    freeRoamWorld?.setGraphicsQuality(preset);
    syncViewportSize(true);
  };
  applyQualityPreset(qualityPreset);

  let lastShadowTx = Number.NaN;
  let lastShadowTy = Number.NaN;
  let lastShadowTz = Number.NaN;
  let lastShadowDirX = Number.NaN;
  let lastShadowDirY = Number.NaN;
  let lastShadowDirZ = Number.NaN;

  const updateFollowSunShadow = (fx: number, fy: number, fz: number): void => {
    const cfg = GRAPHICS_QUALITY_CONFIG[qualityPreset];
    if (!cfg.shadowsEnabled || phase === 'shop_garage' || weather.currentNightLevel > 0.72) {
      if (sun.castShadow) {
        sun.castShadow = false;
        lastShadowTx = Number.NaN;
      }
      return;
    }
    if (!sun.castShadow) {
      sun.castShadow = true;
      lastShadowTx = Number.NaN;
    }
    const tx = Math.round(fx * 0.5) * 2;
    const ty = Math.round(fy * 0.5) * 2;
    const tz = Math.round(fz * 0.5) * 2;
    const dir = weather.currentSunDir;
    const dy = Math.max(0.32, dir.y);
    if (
      tx === lastShadowTx &&
      ty === lastShadowTy &&
      tz === lastShadowTz &&
      Math.abs(dir.x - lastShadowDirX) < 1e-4 &&
      Math.abs(dy - lastShadowDirY) < 1e-4 &&
      Math.abs(dir.z - lastShadowDirZ) < 1e-4
    ) {
      return;
    }
    lastShadowTx = tx;
    lastShadowTy = ty;
    lastShadowTz = tz;
    lastShadowDirX = dir.x;
    lastShadowDirY = dy;
    lastShadowDirZ = dir.z;
    sun.target.position.set(tx, ty, tz);
    sun.target.updateMatrixWorld();
    sun.position.set(tx + dir.x * 110, ty + dy * 110, tz + dir.z * 110);
  };

  const renderScene = (): void => {
    const cfg = GRAPHICS_QUALITY_CONFIG[qualityPreset];
    if (cfg.cinematicGrade || cfg.bloomMode !== 'off') {
      bloomPass.enabled =
        cfg.bloomMode === 'always' || (cfg.bloomMode === 'night' && timeOfDay === 'malam');
      cinematicPass.enabled = true;
      cinematicPass.uniforms.uGradeEnabled.value =
        cfg.cinematicGrade && phase !== 'shop_garage' ? 1.0 : 0.0;
      composer.render();
    } else {
      renderer.render(scene, camera);
    }
  };

  applyDomTranslations();
  document.documentElement.lang = getLang();
  if (mpRoomNameInput && (mpRoomNameInput.value === 'Bekasi Ride' || mpRoomNameInput.value === 'Gowes Bekasi')) {
    mpRoomNameInput.value = t('mp_room_default');
  }
  hud.setLoadingProgress(0, t('loading_init'));
  if ((import.meta as unknown as { env?: { PROD?: boolean } }).env?.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      void navigator.serviceWorker.register('/sw.js').catch(() => {});
    });
  }
  void (async () => {
    await initAssetManifest();
    const bootUrls = [
      './models/bike-model.glb',
      ...BOOT_POLY_ASSET_PATHS.map((p) => `./assets/object/${p}`),
    ];
    const uncachedCount = await countUncachedAssets(bootUrls).catch(() => bootUrls.length);
    const bootProgressKey = uncachedCount === 0 ? 'loading_assets_cache' : 'loading_assets';
    await Promise.all([
      loadBikeTemplates().catch(() => null),
      preloadPolyAssets(BOOT_POLY_ASSET_PATHS, (done, total) => {
        const pct = total > 0 ? Math.round((done / total) * 92) : 92;
        hud.setLoadingProgress(pct, t(bootProgressKey, { done, total }));
      }),
    ]);
    hud.setLoadingProgress(96, t('loading_shaders'));
    requestAnimationFrame(() => {
      try {
        renderer.compile(scene, camera);
      } catch {
        // ignore compile errors on older drivers
      }
      assetsBootReady = true;
      void maybeFinishBootGate();
    });
  })();

  // --- Auth Gate, Cloud Save & Live-Ops Wiring ---
  const titleSectionEl = document.getElementById('title');
  const authFormEl = document.getElementById('auth-form') as HTMLFormElement | null;
  const authTabsEl = document.getElementById('auth-tabs');
  const authTabLoginBtn = document.getElementById('auth-tab-login');
  const authTabRegisterBtn = document.getElementById('auth-tab-register');
  const authTabEmailBtn = document.getElementById('auth-tab-email');
  const authSetupBannerEl = document.getElementById('auth-setup-banner');
  const authSetupTextEl = document.getElementById('auth-setup-text');
  const authEmailWrap = document.getElementById('auth-email-wrap');
  const authEmailInput = document.getElementById('auth-email-input') as HTMLInputElement | null;
  const authUsernameWrap = document.getElementById('auth-username-wrap');
  const authUsernameLabelEl = document.getElementById('auth-username-label');
  const authUsernameInput = document.getElementById('auth-username-input') as HTMLInputElement | null;
  const authUsernameHint = document.getElementById('auth-username-hint');
  const authPasswordWrap = document.getElementById('auth-password-wrap');
  const authPasswordInput = document.getElementById('auth-password-input') as HTMLInputElement | null;
  const authForgotBtn = document.getElementById('auth-forgot-btn');
  const authConfirmWrap = document.getElementById('auth-confirm-wrap');
  const authConfirmInput = document.getElementById('auth-confirm-input') as HTMLInputElement | null;
  const authInfoEl = document.getElementById('auth-info');
  const authErrorEl = document.getElementById('auth-error');
  const authSubmitBtn = document.getElementById('auth-submit-btn') as HTMLButtonElement | null;
  const authSubmitLabelEl = document.getElementById('auth-submit-label');
  const authCancelSetupBtn = document.getElementById('auth-cancel-setup-btn');
  const authGoogleWrapEl = document.getElementById('auth-google-wrap');
  const authGoogleBtn = document.getElementById('auth-google-btn') as HTMLButtonElement | null;
  const authLangBtn = document.getElementById('auth-lang-btn');
  const menuUsernameEl = document.getElementById('menu-username');
  const menuPwBtnEl = document.getElementById('menu-pw-btn');
  const menuAdminLinkEl = document.getElementById('menu-admin-link') as HTMLAnchorElement | null;
  const menuEventMultEl = document.getElementById('menu-event-mult');
  const menuAnnEl = document.getElementById('menu-announcement');
  const menuAnnTextEl = document.getElementById('menu-announcement-text');
  const maintenanceMsgEl = document.getElementById('maintenance-msg');

  let authMode: 'login' | 'register' | 'email_link' | 'email_confirm' | 'setup_username' | 'forgot_password' = 'login';
  let pendingExternalAuthMethod: 'email_link' | 'google' = 'email_link';
  let authBusy = false;
  let assetsBootReady = false;
  let initialAuthChecked = false;
  let initialAuthUid: string | null = null;
  let bootGateResolved = false;

  const formatAuthError = (err: unknown): string => {
    if (err instanceof AuthFlowError) {
      if (err.code === 'banned') {
        return t('auth_err_banned', {
          reason: err.detail || t('auth_err_banned_default'),
        });
      }
      if (err.code === 'maintenance') {
        return err.detail || t('maintenance_default_msg');
      }
      const map: Record<string, Parameters<typeof t>[0]> = {
        username_format: 'auth_err_username_format',
        username_reserved: 'auth_err_username_reserved',
        username_taken: 'auth_err_username_taken',
        pw_short: 'auth_err_pw_short',
        pw_mismatch: 'auth_err_pw_mismatch',
        wrong_creds: 'auth_err_wrong_creds',
        old_pw_wrong: 'auth_err_old_pw_wrong',
        reg_closed: 'auth_err_reg_closed',
        email_invalid: 'auth_err_email_invalid',
        email_taken: 'auth_err_email_taken',
        email_link_invalid: 'auth_err_email_link_invalid',
        email_needed: 'auth_link_confirm_email',
        google_cancelled: 'auth_err_google_cancelled',
        provider_disabled: 'auth_err_provider_disabled',
        permission_denied: 'auth_err_permission_denied',
        network: 'auth_err_network',
        unknown: 'auth_err_unknown',
      };
      return t(map[err.code] ?? 'auth_err_unknown');
    }
    return t('auth_err_unknown');
  };

  const setAuthError = (msg: string | null): void => {
    if (!authErrorEl) return;
    if (!msg) {
      authErrorEl.hidden = true;
      authErrorEl.textContent = '';
    } else {
      authErrorEl.hidden = false;
      authErrorEl.textContent = msg;
    }
  };

  const setAuthInfo = (msg: string | null): void => {
    if (!authInfoEl) return;
    if (!msg) {
      authInfoEl.hidden = true;
      authInfoEl.textContent = '';
    } else {
      authInfoEl.hidden = false;
      authInfoEl.textContent = msg;
    }
  };

  const setAuthMode = (
    mode: 'login' | 'register' | 'email_link' | 'email_confirm' | 'setup_username' | 'forgot_password'
  ): void => {
    authMode = mode;
    setAuthError(null);
    setAuthInfo(null);

    const isTabMode = mode === 'login' || mode === 'register' || mode === 'email_link';
    if (authTabsEl) authTabsEl.hidden = mode === 'email_confirm';
    authTabLoginBtn?.classList.toggle('active', mode === 'login' || mode === 'forgot_password');
    authTabRegisterBtn?.classList.toggle('active', mode === 'register' || mode === 'setup_username');
    authTabEmailBtn?.classList.toggle('active', mode === 'email_link');
    authTabLoginBtn?.setAttribute('aria-selected', String(mode === 'login' || mode === 'forgot_password'));
    authTabRegisterBtn?.setAttribute('aria-selected', String(mode === 'register' || mode === 'setup_username'));
    authTabEmailBtn?.setAttribute('aria-selected', String(mode === 'email_link'));

    const showEmail =
      mode === 'register' || mode === 'email_link' || mode === 'email_confirm' || mode === 'forgot_password';
    const showUsername = mode === 'login' || mode === 'register' || mode === 'setup_username';
    const showPassword = mode === 'login' || mode === 'register';
    const showConfirm = mode === 'register';

    if (authEmailWrap) authEmailWrap.hidden = !showEmail;
    if (authUsernameWrap) authUsernameWrap.hidden = !showUsername;
    if (authUsernameLabelEl) {
      const uKey = mode === 'login' ? 'auth_identifier' : 'auth_username';
      authUsernameLabelEl.setAttribute('data-i18n', uKey);
      authUsernameLabelEl.textContent = t(uKey);
    }
    if (authUsernameInput) {
      authUsernameInput.maxLength = mode === 'login' ? 120 : 16;
    }
    if (authUsernameHint) authUsernameHint.hidden = mode !== 'register' && mode !== 'setup_username';
    if (authPasswordWrap) authPasswordWrap.hidden = !showPassword;
    if (authForgotBtn) authForgotBtn.hidden = mode !== 'login';
    if (authConfirmWrap) authConfirmWrap.hidden = !showConfirm;
    if (authSetupBannerEl) {
      authSetupBannerEl.hidden =
        mode !== 'email_confirm' && mode !== 'setup_username' && mode !== 'forgot_password';
    }
    if (authCancelSetupBtn) {
      const showBackBtn =
        mode === 'email_confirm' || mode === 'setup_username' || mode === 'forgot_password';
      authCancelSetupBtn.hidden = !showBackBtn;
      const backKey = mode === 'forgot_password' ? 'auth_back_to_login' : 'auth_cancel_setup';
      authCancelSetupBtn.setAttribute('data-i18n', backKey);
      authCancelSetupBtn.textContent = t(backKey);
    }
    if (authGoogleWrapEl) authGoogleWrapEl.hidden = !isTabMode;

    if (authSetupTextEl) {
      const setupKey =
        mode === 'email_confirm'
          ? 'auth_link_confirm_email'
          : mode === 'forgot_password'
            ? 'auth_forgot_title'
            : pendingExternalAuthMethod === 'google'
              ? 'auth_google_not_found_register'
              : 'auth_setup_username_title';
      authSetupTextEl.setAttribute('data-i18n', setupKey);
      authSetupTextEl.textContent = t(setupKey);
    }

    if (authPasswordInput) {
      authPasswordInput.autocomplete = mode === 'login' ? 'current-password' : 'new-password';
    }
    if (authSubmitLabelEl) {
      const keyMap: Record<typeof mode, Parameters<typeof t>[0]> = {
        login: 'auth_btn_login',
        register: 'auth_btn_register',
        email_link: 'auth_btn_send_link',
        email_confirm: 'auth_btn_confirm_email',
        setup_username: 'auth_btn_save_username',
        forgot_password: 'auth_btn_send_reset',
      };
      const k = keyMap[mode];
      authSubmitLabelEl.setAttribute('data-i18n', k);
      authSubmitLabelEl.textContent = t(k);
    }
  };
  setAuthMode('login');

  const applyLiveSystemConfigUI = (cfg: SystemConfigDoc): void => {
    const lang = getLang();
    if (menuEventMultEl) {
      if (cfg.coinMultiplier > 1) {
        menuEventMultEl.hidden = false;
        menuEventMultEl.textContent = t('event_mult_badge', { mult: cfg.coinMultiplier });
      } else {
        menuEventMultEl.hidden = true;
      }
    }
    if (menuAnnEl && menuAnnTextEl) {
      const msg = (lang === 'id' ? cfg.announcementId : cfg.announcementEn).trim();
      if (cfg.announcementActive && msg) {
        menuAnnEl.hidden = false;
        menuAnnTextEl.textContent = msg;
      } else {
        menuAnnEl.hidden = true;
      }
    }
    if (maintenanceMsgEl) {
      const mMsg = (lang === 'id' ? cfg.maintenanceMessageId : cfg.maintenanceMessageEn).trim();
      maintenanceMsgEl.textContent = mMsg || t('maintenance_default_msg');
    }
  };

  const applyAccountToGame = (account: UserAccountDoc): void => {
    save = {
      ...account.stats,
    };
    writeSave(save);
    selectedBike = getSelectedBike();
    selectedCyclist = getSelectedCyclist();
    player.bikeType = selectedBike;
    player.cyclistId = selectedCyclist;
    const effLivery = getSelectedLivery();
    const effHelmet = getEffectiveHelmet();
    const effHelmetColor = getSelectedHelmetColor();
    cyclistMeshes.forEach((m, i) => {
      if (racers[i].isPlayer) {
        m.setBikeType(selectedBike);
        m.setCyclistId(selectedCyclist);
        m.setLivery(effLivery);
        m.setHelmet(effHelmet, effHelmetColor);
      }
    });
    syncCoinsUI();
    if (menuUsernameEl) menuUsernameEl.textContent = `@${account.username}`;
    if (menuPwBtnEl) {
      menuPwBtnEl.hidden = account.authMethod === 'email_link' || account.authMethod === 'google';
    }
    if (menuAdminLinkEl) menuAdminLinkEl.hidden = account.role !== 'super_admin';
  };

  const showAuthGateScreen = (errorMsg?: string): void => {
    if (titleSectionEl) titleSectionEl.hidden = true;
    if (maintenanceScreenEl) maintenanceScreenEl.hidden = true;
    if (authGateEl) authGateEl.hidden = false;
    setAuthError(errorMsg ?? null);
  };

  const enterAuthenticatedSession = (account: UserAccountDoc, migrated: boolean): void => {
    startCloudSession(account, {
      onForceBan: (reason) => {
        onboarding.close(false);
        if (phase !== 'title') returnToMainMenu();
        save = { bestTime: null, bestRank: null, racesWon: 0 };
        clearLocalSave();
        void logoutUser().catch(() => {});
        showAuthGateScreen(
          t('auth_err_banned', { reason: reason || t('auth_err_banned_default') })
        );
      },
      onMaintenanceLock: (cfg) => {
        onboarding.close(false);
        applyLiveSystemConfigUI(cfg);
        if (phase !== 'title') returnToMainMenu();
        if (titleSectionEl) titleSectionEl.hidden = true;
        if (authGateEl) authGateEl.hidden = true;
        if (maintenanceScreenEl) maintenanceScreenEl.hidden = false;
      },
      onSystemConfigChange: (cfg) => {
        applyLiveSystemConfigUI(cfg);
      },
      onRemoteAccountUpdate: (updated) => {
        applyAccountToGame(updated);
      },
    });

    applyAccountToGame(account);
    if (authGateEl) authGateEl.hidden = true;
    if (maintenanceScreenEl) maintenanceScreenEl.hidden = true;
    if (titleSectionEl) titleSectionEl.hidden = false;
    setCloudCurrentMode('menu');
    initIcons(document.body);
    if (!hasCompletedOnboarding() && phase === 'title') {
      onboarding.open(false);
    }
    if (migrated) {
      hud.showToast(t('auth_migrate_ok'), 3.2);
    }
  };

  const maybeFinishBootGate = async (): Promise<void> => {
    if (bootGateResolved || !assetsBootReady || !initialAuthChecked) return;
    bootGateResolved = true;
    try {
      const sysCfg = await fetchSystemConfig();
      applyLiveSystemConfigUI(sysCfg);

      if (isPendingEmailLinkUrl()) {
        try {
          const linkRes = await completePasswordlessEmailLinkSignIn(undefined, getLang());
          if (linkRes.status === 'signed_in') {
            enterAuthenticatedSession(linkRes.account, false);
          } else {
            pendingExternalAuthMethod = 'email_link';
            showAuthGateScreen();
            setAuthMode('setup_username');
            if (authUsernameInput && linkRes.suggestedUsername) {
              authUsernameInput.value = linkRes.suggestedUsername;
            }
          }
          return;
        } catch (err) {
          showAuthGateScreen();
          if (err instanceof AuthFlowError && err.code === 'email_needed') {
            setAuthMode('email_confirm');
          } else {
            setAuthMode('email_link');
            setAuthError(formatAuthError(err));
          }
          return;
        }
      }

      const redirectRes = await consumeGoogleRedirectResult(getLang()).catch((err) => {
        showAuthGateScreen(formatAuthError(err));
        return 'error' as const;
      });
      if (redirectRes === 'error') return;
      if (redirectRes) {
        if (redirectRes.status === 'signed_in') {
          enterAuthenticatedSession(redirectRes.account, false);
        } else {
          pendingExternalAuthMethod = 'google';
          showAuthGateScreen();
          setAuthMode('setup_username');
          if (authUsernameInput && redirectRes.suggestedUsername) {
            authUsernameInput.value = redirectRes.suggestedUsername;
          }
        }
        return;
      }

      if (initialAuthUid) {
        const account = await fetchUserAccount(initialAuthUid);
        if (!account) {
          if (!isInternalSyntheticEmail(auth.currentUser?.email)) {
            const isGoogle = auth.currentUser?.providerData.some((p) => p.providerId === 'google.com');
            pendingExternalAuthMethod = isGoogle ? 'google' : 'email_link';
            showAuthGateScreen();
            setAuthMode('setup_username');
          } else {
            await logoutUser().catch(() => {});
            showAuthGateScreen();
          }
        } else if (account.status === 'banned') {
          await logoutUser().catch(() => {});
          showAuthGateScreen(
            t('auth_err_banned', { reason: account.banReason || t('auth_err_banned_default') })
          );
        } else if (sysCfg.maintenanceMode && account.role !== 'super_admin') {
          if (titleSectionEl) titleSectionEl.hidden = true;
          if (maintenanceScreenEl) maintenanceScreenEl.hidden = false;
        } else {
          enterAuthenticatedSession(account, false);
        }
      } else {
        showAuthGateScreen();
      }
    } catch {
      showAuthGateScreen();
    } finally {
      hud.setLoadingProgress(100, t('loading_ready'));
      hud.hideLoading();
      precacheUrlsInBackground(
        [
          ...ALL_POLY_ASSET_PATHS.map((p) => `./assets/object/${p}`),
          ...ALL_CACHED_AUDIO_URLS,
          './assets/logo.webp',
          './assets/images/wallpaper.webp',
          './assets/images/kuntilanak.webp',
          ...HANA_IMAGE_PATHS,
        ],
        {
          isPaused: () => phase === 'racing' || phase === 'countdown' || modeSwitching,
        }
      );
    }
  };

  subscribeAuthState((user) => {
    if (!initialAuthChecked) {
      initialAuthChecked = true;
      initialAuthUid = user?.uid ?? null;
      void maybeFinishBootGate();
    }
  });

  document.querySelectorAll<HTMLButtonElement>('.pw-toggle').forEach((btn) => {
    btn.addEventListener('click', () => {
      const targetId = btn.dataset.pwTarget;
      const inp = targetId ? (document.getElementById(targetId) as HTMLInputElement | null) : null;
      if (!inp) return;
      const nextShow = inp.type === 'password';
      inp.type = nextShow ? 'text' : 'password';
      btn.innerHTML = `<i data-lucide="${nextShow ? 'EyeOff' : 'Eye'}"></i>`;
      initIcons(btn);
    });
  });

  const switchAuthTab = (target: 'login' | 'register' | 'email_link'): void => {
    if (authMode === 'setup_username') {
      void logoutUser().catch(() => {});
    }
    setAuthMode(target);
  };
  authTabLoginBtn?.addEventListener('click', () => switchAuthTab('login'));
  authTabRegisterBtn?.addEventListener('click', () => switchAuthTab('register'));
  authTabEmailBtn?.addEventListener('click', () => switchAuthTab('email_link'));
  authForgotBtn?.addEventListener('click', () => setAuthMode('forgot_password'));
  authCancelSetupBtn?.addEventListener('click', () => {
    if (authMode !== 'forgot_password') {
      void logoutUser().catch(() => {});
    }
    setAuthMode('login');
  });
  authLangBtn?.addEventListener('click', () => {
    setLang(getLang() === 'id' ? 'en' : 'id');
  });

  authFormEl?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (authBusy) return;
    const emailVal = authEmailInput?.value ?? '';
    const uname = authUsernameInput?.value ?? '';
    const pw = authPasswordInput?.value ?? '';
    const cpw = authConfirmInput?.value ?? '';
    authBusy = true;
    setAuthError(null);
    setAuthInfo(null);
    if (authSubmitBtn) authSubmitBtn.disabled = true;
    try {
      if (authMode === 'email_link') {
        await sendPasswordlessEmailLink(emailVal, getLang());
        setAuthInfo(t('auth_link_sent', { email: emailVal.trim() }));
      } else if (authMode === 'forgot_password') {
        await sendPasswordReset(emailVal);
        setAuthInfo(t('auth_reset_sent'));
      } else if (authMode === 'email_confirm') {
        const res = await completePasswordlessEmailLinkSignIn(emailVal, getLang());
        if (res.status === 'signed_in') {
          enterAuthenticatedSession(res.account, false);
        } else {
          pendingExternalAuthMethod = 'email_link';
          setAuthMode('setup_username');
          if (authUsernameInput && res.suggestedUsername) {
            authUsernameInput.value = res.suggestedUsername;
          }
        }
      } else if (authMode === 'setup_username') {
        const res = await completeExternalProfileSetup(uname, pendingExternalAuthMethod, getLang());
        enterAuthenticatedSession(res.account, res.migrated);
      } else if (authMode === 'register') {
        const res = await registerWithUsername(emailVal, uname, pw, cpw, getLang());
        enterAuthenticatedSession(res.account, res.migrated);
      } else {
        const account = await loginWithUsername(uname, pw, { lang: getLang() });
        enterAuthenticatedSession(account, false);
      }
      if (authPasswordInput) authPasswordInput.value = '';
      if (authConfirmInput) authConfirmInput.value = '';
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      authBusy = false;
      if (authSubmitBtn) authSubmitBtn.disabled = false;
    }
  });

  authGoogleBtn?.addEventListener('click', async () => {
    if (authBusy) return;
    authBusy = true;
    setAuthError(null);
    setAuthInfo(null);
    if (authGoogleBtn) authGoogleBtn.disabled = true;
    if (authSubmitBtn) authSubmitBtn.disabled = true;
    try {
      const res = await signInWithGoogle(getLang());
      if (res.status === 'signed_in') {
        enterAuthenticatedSession(res.account, false);
      } else if (res.status === 'needs_username') {
        pendingExternalAuthMethod = 'google';
        setAuthMode('setup_username');
        if (authUsernameInput && res.suggestedUsername) {
          authUsernameInput.value = res.suggestedUsername;
        }
      }
    } catch (err) {
      setAuthError(formatAuthError(err));
    } finally {
      authBusy = false;
      if (authGoogleBtn) authGoogleBtn.disabled = false;
      if (authSubmitBtn) authSubmitBtn.disabled = false;
    }
  });

  document.getElementById('maintenance-retry-btn')?.addEventListener('click', async () => {
    const cfg = await fetchSystemConfig();
    applyLiveSystemConfigUI(cfg);
    if (!cfg.maintenanceMode) {
      const uid = getActiveAccount()?.uid ?? initialAuthUid;
      if (uid) {
        const acc = await fetchUserAccount(uid);
        if (acc && acc.status === 'active') {
          enterAuthenticatedSession(acc, false);
          return;
        }
      }
      showAuthGateScreen();
    }
  });

  const handleLogoutClick = async (): Promise<void> => {
    onboarding.close(false);
    const uid = getActiveAccount()?.uid;
    stopCloudSession();
    save = { bestTime: null, bestRank: null, racesWon: 0 };
    clearLocalSave();
    await logoutUser(uid).catch(() => {});
    if (phase !== 'title') returnToMainMenu();
    showAuthGateScreen();
    hud.showToast(t('auth_logged_out'), 2.0);
  };

  document.getElementById('maintenance-logout-btn')?.addEventListener('click', () => {
    void handleLogoutClick();
  });
  document.getElementById('menu-logout-btn')?.addEventListener('click', () => {
    void handleLogoutClick();
  });

  // Change Password Modal
  const changePwFormEl = document.getElementById('change-pw-form') as HTMLFormElement | null;
  const pwOldInput = document.getElementById('pw-old-input') as HTMLInputElement | null;
  const pwNewInput = document.getElementById('pw-new-input') as HTMLInputElement | null;
  const pwConfirmInput = document.getElementById('pw-confirm-input') as HTMLInputElement | null;
  const changePwErrorEl = document.getElementById('change-pw-error');

  document.getElementById('menu-pw-btn')?.addEventListener('click', () => {
    if (changePwErrorEl) changePwErrorEl.hidden = true;
    changePwFormEl?.reset();
    if (changePwModalEl) changePwModalEl.hidden = false;
  });
  document.getElementById('change-pw-cancel-btn')?.addEventListener('click', () => {
    if (changePwModalEl) changePwModalEl.hidden = true;
  });
  changePwModalEl?.addEventListener('click', (e) => {
    if (e.target === changePwModalEl) changePwModalEl.hidden = true;
  });
  changePwFormEl?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (changePwErrorEl) changePwErrorEl.hidden = true;
    try {
      await changeUserPassword(
        pwOldInput?.value ?? '',
        pwNewInput?.value ?? '',
        pwConfirmInput?.value ?? ''
      );
      if (changePwModalEl) changePwModalEl.hidden = true;
      hud.showToast(t('auth_pw_updated'), 2.4);
    } catch (err) {
      if (changePwErrorEl) {
        changePwErrorEl.hidden = false;
        changePwErrorEl.textContent = formatAuthError(err);
      }
    }
  });

  // Global Leaderboard Modal
  const lbBodyEl = document.getElementById('lb-body');
  let activeLbMode: LeaderboardMode = 'race';
  const formatLbResult = (mode: LeaderboardMode, row: LeaderboardEntryDoc): string => {
    if (mode === 'courier') return `${row.bestScore ?? 0} pts`;
    if (mode === 'kopling') return `${row.bestScore ?? 0} (${row.bestDeliveries ?? 0} cup)`;
    if (mode === 'bike_to_work') return `${row.bestScore ?? 0} pts`;
    const sec = row.bestTime ?? 0;
    const min = Math.floor(sec / 60);
    const rem = (sec % 60).toFixed(2).padStart(5, '0');
    return min > 0 ? `${min}:${rem}` : `${rem}s`;
  };
  const loadAndRenderLeaderboard = async (mode: LeaderboardMode): Promise<void> => {
    activeLbMode = mode;
    document.querySelectorAll<HTMLButtonElement>('#lb-mode-tabs .lb-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.lbMode === mode);
    });
    if (lbBodyEl) lbBodyEl.innerHTML = `<div class="lb-empty">${t('lb_loading')}</div>`;
    try {
      const rows = await fetchLeaderboard(mode, 25);
      if (activeLbMode !== mode || !lbBodyEl) return;
      if (rows.length === 0) {
        lbBodyEl.innerHTML = `<div class="lb-empty">${t('lb_empty')}</div>`;
        return;
      }
      const myUid = getActiveAccount()?.uid;
      const bodyRows = rows
        .map((r, i) => {
          const isSelf = r.uid === myUid ? ' class="is-self"' : '';
          const bikeLabel = localizeBikeLabel(r.bike);
          return `<tr${isSelf}><td>#${i + 1}</td><td>@${r.username}</td><td>${bikeLabel}</td><td>${formatLbResult(mode, r)}</td></tr>`;
        })
        .join('');
      lbBodyEl.innerHTML = `<table class="lb-table"><thead><tr><th>${t('lb_col_rank')}</th><th>${t('lb_col_rider')}</th><th>${t('lb_col_bike')}</th><th>${t('lb_col_result')}</th></tr></thead><tbody>${bodyRows}</tbody></table>`;
    } catch {
      if (lbBodyEl) lbBodyEl.innerHTML = `<div class="lb-empty">${t('lb_error')}</div>`;
    }
  };
  document.getElementById('menu-leaderboard-btn')?.addEventListener('click', () => {
    if (leaderboardModalEl) leaderboardModalEl.hidden = false;
    void loadAndRenderLeaderboard(activeLbMode);
  });
  document.getElementById('lb-close-btn')?.addEventListener('click', () => {
    if (leaderboardModalEl) leaderboardModalEl.hidden = true;
  });
  leaderboardModalEl?.addEventListener('click', (e) => {
    if (e.target === leaderboardModalEl) leaderboardModalEl.hidden = true;
  });
  document.querySelectorAll<HTMLButtonElement>('#lb-mode-tabs .lb-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const m = btn.dataset.lbMode as LeaderboardMode | undefined;
      if (m) void loadAndRenderLeaderboard(m);
    });
  });

  const openSettingsModal = (): void => {
    if (settingsModal) settingsModal.hidden = false;
  };
  const closeSettingsModal = (): void => {
    if (settingsModal) settingsModal.hidden = true;
  };
  const openAboutModal = (): void => {
    if (aboutModal) aboutModal.hidden = false;
  };
  const closeAboutModal = (): void => {
    if (aboutModal) aboutModal.hidden = true;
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
    freeRoamWorld.setGraphicsQuality(qualityPreset);
    freeRoamSim = new FreeRoamSimulation(selectedBike);
    freeRoamEvents = new FreeRoamEventManager(freeRoamWorld);
    freeRoamSim.player.cyclistId = selectedCyclist;
    freeRoamPlayerMesh = new CyclistMesh(freeRoamWorld.group, freeRoamSim.player);
    freeRoamPlayerMesh.setHeadlightActive(timeOfDay === 'malam');
    freeRoamWalkerMesh = new WalkingRiderMesh(freeRoamWorld.group, freeRoamSim.player);
    freeRoamWalkerMesh.root.visible = false;
    freeRoamWorld.group.visible = false;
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
      mpHostHint.textContent = mpPublic ? t('mp_hint_public') : t('mp_hint_private');
    }

    if (gameMode === 'freeroam') {
      if (roamNetMode === 'offline') {
        hud.setGarageGoLabel(t('garage_go_freeroam'));
      } else if (mpRole === 'host') {
        hud.setGarageGoLabel(t('garage_go_host'));
      } else {
        hud.setGarageGoLabel(t('garage_go_join'));
      }
    }
  };

  const ensureDownhillWorld = (): void => {
    if (downhillWorld) return;
    downhillTrack = new DownhillTrack();
    downhillWorld = new DownhillWorld(downhillTrack);
    downhillSim = new DownhillSimulation();
    downhillRacers = createDownhillRacers(selectedBike, selectedCyclist);
    downhillPlayer = downhillRacers.find((r) => r.isPlayer)!;
    downhillMeshes = downhillRacers.map((r) => new CyclistMesh(downhillWorld!.group, r));
    downhillMeshes.forEach((m) => m.setHeadlightActive(timeOfDay === 'malam'));
    downhillGarageWalkerMesh = new WalkingRiderMesh(downhillWorld.group, downhillPlayer);
    downhillGarageWalkerMesh.root.visible = false;
    downhillWorld.group.visible = false;
    scene.add(downhillWorld.group);
    weather.applyAtmosphere(
      weather.mode,
      timeOfDay,
      scene,
      downhillWorld.skyMat,
      track.roadMat,
      hemi,
      sun,
      bloomPass
    );
    downhillWorld.setTimeOfDay(timeOfDay);
    hud.initDownhillMinimap(downhillTrack, downhillRacers);
  };

  const ensureCourierMode = (): CourierRushController | null => {
    ensureFreeRoamWorld();
    if (!courierSim && freeRoamWorld) {
      courierSim = new CourierRushController(freeRoamWorld);
    }
    return courierSim;
  };

  const ensureBikeToWorkMode = (): BikeToWorkController | null => {
    ensureFreeRoamWorld();
    if (!bikeToWorkSim && freeRoamWorld) {
      bikeToWorkSim = new BikeToWorkController(freeRoamWorld);
    }
    return bikeToWorkSim;
  };

  const ensureKoplingMode = (): KoplingController | null => {
    ensureFreeRoamWorld();
    if (!koplingSim && freeRoamWorld) {
      koplingSim = new KoplingController(freeRoamWorld);
    }
    return koplingSim;
  };

  const getEffectiveModeBike = (mode: GameMode): BikeType =>
    mode === 'kopling' ? 'kopling' : selectedBike;

  const getEffectiveModeLivery = (mode: GameMode): BikeLiveryId =>
    mode === 'kopling' && !isBikeUnlocked('kopling') ? 'default' : getSelectedLivery();

  const ensureCoastalWorld = (): void => {
    if (coastalWorld) return;
    coastalTrack = new CoastalGravelTrack();
    coastalWorld = new CoastalGravelWorld(coastalTrack);
    coastalSim = new CoastalGravelSimulation();
    coastalRacers = createCoastalRacers(selectedBike, selectedCyclist);
    coastalPlayer = coastalRacers.find((r) => r.isPlayer)!;
    coastalMeshes = coastalRacers.map((r) => new CyclistMesh(coastalWorld!.group, r));
    coastalMeshes.forEach((m) => m.setHeadlightActive(timeOfDay === 'malam'));
    coastalGarageWalkerMesh = new WalkingRiderMesh(coastalWorld.group, coastalPlayer);
    coastalGarageWalkerMesh.root.visible = false;
    coastalWorld.group.visible = false;
    scene.add(coastalWorld.group);
    weather.applyAtmosphere(
      weather.mode,
      timeOfDay,
      scene,
      coastalWorld.skyMat,
      track.roadMat,
      hemi,
      sun,
      bloomPass
    );
    coastalWorld.setTimeOfDay(timeOfDay);
    hud.initCoastalMinimap(coastalTrack, coastalRacers);
  };

  const hideAllWorlds = (): void => {
    raceWorldGroup.visible = false;
    if (freeRoamWorld) freeRoamWorld.group.visible = false;
    if (downhillWorld) downhillWorld.group.visible = false;
    if (coastalWorld) coastalWorld.group.visible = false;
    if (garageWorld) garageWorld.group.visible = false;
  };

  const applyGameMode = (mode: GameMode): void => {
    // 1. Prepare target world & meshes off-screen BEFORE toggling visibility or HUD/gameMode
    const isCityCareer = mode === 'courier' || mode === 'bike_to_work' || mode === 'kopling';
    const effBike = getEffectiveModeBike(mode);
    const effLivery = getEffectiveModeLivery(mode);
    courierSim?.setVisible(false);
    bikeToWorkSim?.setVisible(false);
    koplingSim?.setVisible(false);

    if (mode === 'freeroam' || isCityCareer) {
      ensureFreeRoamWorld();
      if (freeRoamWorld) {
        freeRoamWorld.setCourierMode(isCityCareer);
      }
      if (freeRoamSim && freeRoamPlayerMesh) {
        freeRoamSim.courierMode = isCityCareer;
        freeRoamSim.player.bikeType = effBike;
        freeRoamSim.player.cyclistId = selectedCyclist;
        freeRoamSim.stats.bikeType = effBike;
        freeRoamPlayerMesh.setBikeType(effBike);
        freeRoamPlayerMesh.setCyclistId(selectedCyclist);
        freeRoamPlayerMesh.setLivery(effLivery);
        freeRoamPlayerMesh.setHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
        freeRoamWalkerMesh?.setCyclistId(selectedCyclist);
      }
      if (mode === 'courier') {
        ensureCourierMode()?.setVisible(true);
      } else if (mode === 'bike_to_work') {
        ensureBikeToWorkMode()?.setVisible(true);
      } else if (mode === 'kopling') {
        ensureKoplingMode()?.setVisible(true);
      }
    } else if (mode === 'coastal_gravel') {
      ensureCoastalWorld();
      disconnectMultiplayer();
      audio.updateFreeRoamAmbience(false, false, false, false, 0, 0.016, false);
      if (coastalPlayer && coastalSim) {
        coastalPlayer.bikeType = selectedBike;
        coastalPlayer.cyclistId = selectedCyclist;
        coastalSim.stats.bikeType = selectedBike;
        coastalMeshes.forEach((m, i) => {
          m.setBikeType(coastalRacers[i].bikeType);
          if (coastalRacers[i].cyclistId) m.setCyclistId(coastalRacers[i].cyclistId);
        });
        coastalGarageWalkerMesh?.setCyclistId(selectedCyclist);
      }
    } else if (mode === 'downhill') {
      ensureDownhillWorld();
      disconnectMultiplayer();
      audio.updateFreeRoamAmbience(false, false, false, false, 0, 0.016, false);
      if (downhillPlayer && downhillSim) {
        downhillPlayer.bikeType = selectedBike;
        downhillPlayer.cyclistId = selectedCyclist;
        downhillSim.stats.bikeType = selectedBike;
        downhillMeshes.forEach((m, i) => {
          m.setBikeType(downhillRacers[i].bikeType);
          if (downhillRacers[i].cyclistId) m.setCyclistId(downhillRacers[i].cyclistId);
        });
        downhillGarageWalkerMesh?.setCyclistId(selectedCyclist);
      }
    } else {
      disconnectMultiplayer();
      audio.updateFreeRoamAmbience(false, false, false, false, 0, 0.016, false);
    }

    // 2. Commit visibility, state & HUD atomically after preparation succeeds
    streetEvents.clearParticles();
    hideAllWorlds();
    city.skyDome.visible = mode === 'race' || mode === 'freeroam' || isCityCareer;
    if (mode === 'freeroam' || isCityCareer) {
      if (freeRoamWorld) freeRoamWorld.group.visible = true;
    } else if (mode === 'coastal_gravel') {
      if (coastalWorld) coastalWorld.group.visible = true;
    } else if (mode === 'downhill') {
      if (downhillWorld) downhillWorld.group.visible = true;
    } else {
      raceWorldGroup.visible = true;
    }

    gameMode = mode;
    setCloudCurrentMode(mode);
    snapCameraNextFrame = true;
    hud.setMode(mode);
    hud.setKoplingNotice(mode === 'kopling', isBikeUnlocked('kopling'));
    hud.updateGarageStats(effBike);
    if (mode === 'freeroam') {
      updateRoamNetUI();
    }
  };

  const openGarage = (): void => {
    if (phase !== 'title' && phase !== 'paused' && phase !== 'finished') return;
    releaseDesktopPointerLock();
    snapCameraNextFrame = true;
    if (finishModalTimer !== null) {
      clearTimeout(finishModalTimer);
      finishModalTimer = null;
    }
    disconnectMultiplayer();
    audio.updateFreeRoamAmbience(false, false, false, false, 0, 0.016, false);
    audio.stopLoopingAmbience();
    audio.stopCountdown();
    audio.stopFinish();
    audio.setBgmTrack('menu');
    input.clearPending();
    input.setTouchWheelie(false);
    if (raceGhostMesh) raceGhostMesh.root.visible = false;
    if (dhGhostMesh) dhGhostMesh.root.visible = false;
    closeSettingsModal();
    resetCameraOrbit();
    hud.hideModal();
    tryEnterMobileFullscreen();
    audio.unlock();
    audio.setBgmTrack('menu');
    phase = 'garage';
    selectedBike = getSelectedBike();
    selectedCyclist = getSelectedCyclist();
    const effBike = getEffectiveModeBike(gameMode);
    const effLivery = getEffectiveModeLivery(gameMode);
    resetLiveryPreviewToEquipped();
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
    raceGarageWalkerMesh.setPreviewHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
    raceGarageWalkerMesh.triggerEmote('wave', 1.8);
    if (freeRoamSim && freeRoamPlayerMesh) {
      freeRoamSim.player.bikeType = effBike;
      freeRoamSim.player.cyclistId = selectedCyclist;
      freeRoamPlayerMesh.setBikeType(effBike);
      freeRoamPlayerMesh.setCyclistId(selectedCyclist);
      freeRoamPlayerMesh.setLivery(effLivery);
      freeRoamPlayerMesh.setHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
      freeRoamPlayerMesh.setRiderVisible(false);
    }
    if (freeRoamWalkerMesh) {
      freeRoamWalkerMesh.setCyclistId(selectedCyclist);
      freeRoamWalkerMesh.setPreviewHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
      freeRoamWalkerMesh.triggerEmote('wave', 1.8);
      freeRoamWalkerMesh.root.visible = false;
    }
    if (downhillPlayer && downhillMeshes.length > 0) {
      downhillPlayer.bikeType = selectedBike;
      downhillPlayer.cyclistId = selectedCyclist;
      if (downhillSim) downhillSim.stats.bikeType = selectedBike;
      downhillMeshes.forEach((m, i) => {
        m.root.visible = downhillRacers[i].isPlayer;
        if (downhillRacers[i].isPlayer) {
          m.setBikeType(selectedBike);
          m.setCyclistId(selectedCyclist);
          m.setRiderVisible(false);
        }
      });
      downhillGarageWalkerMesh?.setCyclistId(selectedCyclist);
      downhillGarageWalkerMesh?.setPreviewHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
      downhillGarageWalkerMesh?.triggerEmote('wave', 1.8);
    }
    if (coastalPlayer && coastalMeshes.length > 0) {
      coastalPlayer.bikeType = selectedBike;
      coastalPlayer.cyclistId = selectedCyclist;
      if (coastalSim) coastalSim.stats.bikeType = selectedBike;
      coastalMeshes.forEach((m, i) => {
        m.root.visible = coastalRacers[i].isPlayer;
        if (coastalRacers[i].isPlayer) {
          m.setBikeType(selectedBike);
          m.setCyclistId(selectedCyclist);
          m.setRiderVisible(false);
        }
      });
      coastalGarageWalkerMesh?.setCyclistId(selectedCyclist);
      coastalGarageWalkerMesh?.setPreviewHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
      coastalGarageWalkerMesh?.triggerEmote('wave', 1.8);
    }
    hud.setDismounted(false);
    hud.enterGarage();
    syncBikeCarouselUI(0);
    syncCyclistCarouselUI(0);
    syncCareerModeTabsUI(0);
    syncDifficultyCarouselUI(0);
    syncLiveryUI();
    syncHelmetUI();
    hud.setKoplingNotice(gameMode === 'kopling', isBikeUnlocked('kopling'));
    hud.updateGarageStats(effBike);
    updateRoamNetUI();
  };

  let garageWorld: GarageWorld | null = null;
  let savedOutdoorFog: THREE.Fog | THREE.FogExp2 | null = null;
  const ensureGarageWorld = (): GarageWorld => {
    if (!garageWorld) {
      garageWorld = new GarageWorld(selectedBike, selectedCyclist, getSelectedLivery(), getEffectiveHelmet(), getSelectedHelmetColor());
      garageWorld.group.visible = false;
      scene.add(garageWorld.group);
    }
    return garageWorld;
  };

  const restoreOutdoorSceneFromShop = (): void => {
    if (garageWorld) garageWorld.group.visible = false;
    hemi.visible = true;
    sun.visible = true;
    city.skyDome.visible = gameMode !== 'downhill' && gameMode !== 'coastal_gravel';
    scene.background = null;
    if (savedOutdoorFog) {
      scene.fog = savedOutdoorFog;
      savedOutdoorFog = null;
    }
  };

  const CAREER_MODES: ReadonlyArray<
    'race' | 'downhill' | 'courier' | 'coastal_gravel' | 'bike_to_work' | 'kopling'
  > = ['race', 'downhill', 'courier', 'coastal_gravel', 'bike_to_work', 'kopling'];
  const careerModeSlideEl = document.getElementById('career-mode-slide');
  const careerModeNameEl = document.getElementById('career-mode-name');
  const careerModeCounterEl = document.getElementById('career-mode-counter');
  const careerModeDotsEl = document.getElementById('career-mode-dots');
  let careerModeDotBtns: HTMLButtonElement[] = [];

  const careerDiffSlideEl = document.getElementById('career-diff-slide');
  const careerDiffNameEl = document.getElementById('career-diff-name');
  const careerDiffTagEl = document.getElementById('career-diff-tag');
  const careerDiffCounterEl = document.getElementById('career-diff-counter');
  const careerDiffDotsEl = document.getElementById('career-diff-dots');
  let careerDiffDotBtns: HTMLButtonElement[] = [];

  const MODE_PREP_CONFIG: Record<
    GameMode | 'shop_garage',
    {
      paths: readonly string[];
      startKey: Parameters<typeof t>[0];
      pctKey: Parameters<typeof t>[0];
      readyKey: Parameters<typeof t>[0];
    }
  > = {
    race: {
      paths: RACE_POLY_ASSET_PATHS,
      startKey: 'loading_init',
      pctKey: 'loading_assets',
      readyKey: 'loading_ready',
    },
    freeroam: {
      paths: FREEROAM_POLY_ASSET_PATHS,
      startKey: 'loading_freeroam',
      pctKey: 'loading_freeroam_pct',
      readyKey: 'loading_freeroam_ready',
    },
    courier: {
      paths: COURIER_POLY_ASSET_PATHS,
      startKey: 'loading_courier',
      pctKey: 'loading_courier_pct',
      readyKey: 'loading_courier_ready',
    },
    downhill: {
      paths: DOWNHILL_POLY_ASSET_PATHS,
      startKey: 'loading_downhill',
      pctKey: 'loading_downhill_pct',
      readyKey: 'loading_downhill_ready',
    },
    coastal_gravel: {
      paths: COASTAL_POLY_ASSET_PATHS,
      startKey: 'loading_coastal',
      pctKey: 'loading_coastal_pct',
      readyKey: 'loading_coastal_ready',
    },
    bike_to_work: {
      paths: BIKE_TO_WORK_POLY_ASSET_PATHS,
      startKey: 'loading_btw',
      pctKey: 'loading_btw_pct',
      readyKey: 'loading_btw_ready',
    },
    kopling: {
      paths: KOPLING_POLY_ASSET_PATHS,
      startKey: 'loading_kopling',
      pctKey: 'loading_kopling_pct',
      readyKey: 'loading_kopling_ready',
    },
    shop_garage: {
      paths: GARAGE_POLY_ASSET_PATHS,
      startKey: 'loading_garage',
      pctKey: 'loading_garage_pct',
      readyKey: 'loading_garage_ready',
    },
  };

  const prepareAndSwitchMode = (
    target: GameMode | 'shop_garage',
    onReady: () => void
  ): void => {
    if (modeSwitching) return;
    const cfg = MODE_PREP_CONFIG[target];
    const unloaded = getUnloadedPolyAssets(cfg.paths);
    const needsInit =
      (target === 'freeroam' && !freeRoamWorld) ||
      (target === 'courier' && (!freeRoamWorld || !courierSim)) ||
      (target === 'bike_to_work' && (!freeRoamWorld || !bikeToWorkSim)) ||
      (target === 'kopling' && (!freeRoamWorld || !koplingSim)) ||
      (target === 'downhill' && !downhillWorld) ||
      (target === 'coastal_gravel' && !coastalWorld) ||
      (target === 'shop_garage' && !garageWorld);

    if (unloaded.length === 0 && !needsInit) {
      try {
        onReady();
      } catch (err) {
        console.error(`[mode-switch] Failed switching to ${target}:`, err);
        hud.showToast(t('toast_mode_load_failed'), 3.0);
      }
      return;
    }

    modeSwitching = true;
    const loadEl = document.getElementById('loading');
    if (loadEl) loadEl.hidden = false;
    hud.setLoadingProgress(0, t(cfg.startKey));

    void (async () => {
      try {
        if (unloaded.length > 0) {
          const unloadedUrls = unloaded.map((p) => `./assets/object/${p}`);
          const missingCount = await countUncachedAssets(unloadedUrls).catch(() => unloaded.length);
          await preloadPolyAssets(unloaded, (done, total) => {
            const pct = total > 0 ? Math.round((done / total) * 88) : 88;
            const msg =
              missingCount === 0
                ? t('loading_assets_cache', { done, total })
                : t(cfg.pctKey, { done, total });
            hud.setLoadingProgress(pct, msg);
          });
        }
        hud.setLoadingProgress(92, t('loading_shaders'));
        if (target === 'freeroam') {
          ensureFreeRoamWorld();
        } else if (target === 'courier') {
          ensureCourierMode();
        } else if (target === 'bike_to_work') {
          ensureBikeToWorkMode();
        } else if (target === 'kopling') {
          ensureKoplingMode();
        } else if (target === 'downhill') {
          ensureDownhillWorld();
        } else if (target === 'coastal_gravel') {
          ensureCoastalWorld();
        } else if (target === 'shop_garage') {
          ensureGarageWorld();
        }

        onReady();
        try {
          if (typeof renderer.compileAsync === 'function') {
            await renderer.compileAsync(scene, camera);
          } else {
            renderer.compile(scene, camera);
          }
        } catch {
          try {
            renderer.compile(scene, camera);
          } catch {
            // ignore compile errors on older drivers
          }
        }
        await new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve()))
        );
        hud.setLoadingProgress(100, t(cfg.readyKey));
        hud.hideLoading();
      } catch (err) {
        console.error(`[mode-switch] Failed loading ${target}:`, err);
        hud.hideLoading();
        hud.showToast(t('toast_mode_load_failed'), 3.0);
      } finally {
        modeSwitching = false;
      }
    })();
  };

  const selectCareerMode = (
    targetMode: 'race' | 'downhill' | 'courier' | 'coastal_gravel' | 'bike_to_work' | 'kopling',
    dir: -1 | 0 | 1 = 0
  ): void => {
    if (targetMode === gameMode && phase === 'garage') return;
    prepareAndSwitchMode(targetMode, () => {
      applyGameMode(targetMode);
      phase = 'title';
      openGarage();
      triggerSlideAnim(careerModeSlideEl, dir);
    });
  };

  const syncCareerModeTabsUI = (dir: -1 | 0 | 1 = 0): void => {
    const idx = Math.max(0, CAREER_MODES.indexOf(gameMode as (typeof CAREER_MODES)[number]));
    const modeId = CAREER_MODES[idx];
    if (careerModeNameEl) {
      careerModeNameEl.textContent =
        modeId === 'downhill'
          ? t('garage_mode_downhill')
          : modeId === 'courier'
            ? t('garage_mode_courier')
            : modeId === 'coastal_gravel'
              ? t('garage_mode_gravel')
              : modeId === 'bike_to_work'
                ? t('garage_mode_btw')
                : modeId === 'kopling'
                  ? t('garage_mode_kopling')
                  : t('garage_mode_roadrace');
    }
    if (careerModeCounterEl) {
      careerModeCounterEl.textContent = `${idx + 1} / ${CAREER_MODES.length}`;
    }
    if (careerModeDotBtns.length !== CAREER_MODES.length) {
      careerModeDotBtns = renderCarouselDots(careerModeDotsEl, CAREER_MODES.length, (i) => {
        const cur = Math.max(0, CAREER_MODES.indexOf(gameMode as (typeof CAREER_MODES)[number]));
        selectCareerMode(CAREER_MODES[i], i >= cur ? 1 : -1);
      });
    }
    careerModeDotBtns.forEach((d, i) => d.classList.toggle('active', i === idx));
    triggerSlideAnim(careerModeSlideEl, dir);
  };

  const syncDifficultyCarouselUI = (dir: -1 | 0 | 1 = 0): void => {
    const idx = Math.max(0, CAREER_DIFFICULTIES.indexOf(selectedDifficulty));
    const diff = CAREER_DIFFICULTIES[idx];
    if (careerDiffNameEl) {
      careerDiffNameEl.textContent =
        diff === 'easy' ? t('diff_easy') : diff === 'high' ? t('diff_high') : t('diff_medium');
    }
    if (careerDiffTagEl) {
      careerDiffTagEl.textContent =
        diff === 'easy'
          ? t('diff_tag_easy')
          : diff === 'high'
            ? t('diff_tag_high')
            : t('diff_tag_medium');
    }
    if (careerDiffCounterEl) {
      careerDiffCounterEl.textContent = `${idx + 1} / ${CAREER_DIFFICULTIES.length}`;
    }
    if (careerDiffSlideEl) {
      careerDiffSlideEl.classList.remove('is-easy', 'is-medium', 'is-high');
      careerDiffSlideEl.classList.add(`is-${diff}`);
    }
    if (careerDiffDotBtns.length !== CAREER_DIFFICULTIES.length) {
      careerDiffDotBtns = renderCarouselDots(careerDiffDotsEl, CAREER_DIFFICULTIES.length, (i) => {
        const cur = Math.max(0, CAREER_DIFFICULTIES.indexOf(selectedDifficulty));
        selectDifficulty(CAREER_DIFFICULTIES[i], i >= cur ? 1 : -1);
      });
    }
    careerDiffDotBtns.forEach((d, i) => d.classList.toggle('active', i === idx));
    triggerSlideAnim(careerDiffSlideEl, dir);
  };

  const selectDifficulty = (diff: CareerDifficulty, dir: -1 | 0 | 1 = 0): void => {
    selectedDifficulty = diff;
    saveCareerDifficulty(diff);
    hud.setDifficulty(diff);
    syncDifficultyCarouselUI(dir);
  };

  const returnToMainMenu = (): void => {
    releaseDesktopPointerLock();
    snapCameraNextFrame = true;
    if (finishModalTimer !== null) {
      clearTimeout(finishModalTimer);
      finishModalTimer = null;
    }
    disconnectMultiplayer();
    audio.updateFreeRoamAmbience(false, false, false, false, 0, 0.016, false);
    audio.stopLoopingAmbience();
    audio.stopCountdown();
    audio.stopFinish();
    audio.setBgmTrack('menu');
    closeSettingsModal();
    closeAboutModal();
    closeTicketModal();
    closeExitScreen();
    resetCameraOrbit();
    resetLiveryPreviewToEquipped();
    resetHelmetPreviewToEquipped();
    freeRoamEvents?.reset();
    restoreOutdoorSceneFromShop();
    applyGameMode('race');
    phase = 'title';
    setCloudCurrentMode('menu');
    input.clearPending();
    input.setTouchWheelie(false);
    if (raceGhostMesh) raceGhostMesh.root.visible = false;
    if (dhGhostMesh) dhGhostMesh.root.visible = false;
    raceGarageWalkerMesh.root.visible = false;
    if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
    if (downhillGarageWalkerMesh) downhillGarageWalkerMesh.root.visible = false;
    if (coastalGarageWalkerMesh) coastalGarageWalkerMesh.root.visible = false;
    cyclistMeshes.forEach((m) => {
      m.root.visible = true;
      m.setRiderVisible(true);
    });
    hud.enterTitle();
  };

  const backToTitle = (): void => {
    if (phase !== 'garage') return;
    returnToMainMenu();
  };

  const handleExitGame = (): void => {
    releaseDesktopPointerLock();
    disconnectMultiplayer();
    audio.updateFreeRoamAmbience(false, false, false, false, 0, 0.016, false);
    audio.stopLoopingAmbience();
    audio.stopCountdown();
    audio.stopFinish();
    audio.setBgmTrack('menu');
    closeSettingsModal();
    closeAboutModal();
    closeTicketModal();
    try {
      window.close();
    } catch {
      // ignore if browser blocks window.close()
    }
    if (exitScreen) exitScreen.hidden = false;
  };

  const enterFreeRoamPlay = (toastMsg: string): void => {
    audio.stopCountdown();
    audio.stopFinish();
    audio.setBgmTrack('freeroam', true);
    const isOnline = multiplayer.isConnected();
    if (isOnline) {
      const idx = Math.floor(Date.now() / (FREEROAM_PHASE_SEC * 1000)) % TIME_OF_DAY_ORDER.length;
      timeOfDay = TIME_OF_DAY_ORDER[idx];
      applyAtmosphereNow();
      hud.setTimeOfDay(timeOfDay);
    } else {
      freeRoamClockSec = Math.max(0, TIME_OF_DAY_ORDER.indexOf(timeOfDay)) * FREEROAM_PHASE_SEC;
    }
    if (freeRoamSim && freeRoamWorld) {
      freeRoamSim.isOnline = isOnline;
      freeRoamWorld.setOfflineClubHubsVisible(!isOnline);
    }
    hud.setOnlineSocialVisible(isOnline);
    phase = 'racing';
    hud.enterCountdown();
    hud.setCountdownText(null);
    hud.showToast(toastMsg, 2.8);
    requestDesktopPointerLock();
  };

  const resetFreeRoamSession = (): void => {
    ensureFreeRoamWorld();
    if (freeRoamSim && freeRoamWorld && freeRoamPlayerMesh) {
      const isOnline = multiplayer.isConnected();
      freeRoamSim.isOnline = isOnline;
      freeRoamSim.reset(selectedBike, freeRoamWorld);
      freeRoamEvents?.reset();
      freeRoamPlayerMesh.setBikeType(selectedBike);
      freeRoamPlayerMesh.setLivery(getSelectedLivery());
      freeRoamPlayerMesh.setHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
      freeRoamPlayerMesh.setRiderVisible(true);
      if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
      hud.setDismounted(false);
      hud.initFreeRoamMinimap(freeRoamWorld);
    }
  };

  let lastPublicRooms: PublicRoomInfo[] = [];
  const renderRoomList = (rooms: PublicRoomInfo[]): void => {
    lastPublicRooms = rooms;
    if (!mpRoomListEl) return;
    if (rooms.length === 0) {
      mpRoomListEl.innerHTML = `<div class="mp-room-empty">${t('mp_room_empty')}</div>`;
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
      sub.textContent = t('mp_room_meta', {
        code: r.code,
        host: r.hostName,
        players: r.players,
        max: r.maxPlayers,
      });
      meta.append(title, sub);

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'mp-mini-btn accent';
      btn.textContent = r.players >= r.maxPlayers ? t('mp_full') : t('mp_join_btn');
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
      mpRoomListEl.innerHTML = `<div class="mp-room-empty">${t('mp_room_scanning')}</div>`;
    }
    if (mpRefreshBtn) mpRefreshBtn.disabled = true;
    try {
      let rooms = await multiplayer.scanPublicRooms(5500, (partialRooms) => {
        if (token === scanCounter && partialRooms.length > 0) {
          renderRoomList(partialRooms);
        }
      });
      if (token !== scanCounter) return;
      if (rooms.length === 0 && roamNetMode === 'online' && mpRole === 'join') {
        rooms = await multiplayer.scanPublicRooms(3500, (partialRooms) => {
          if (token === scanCounter && partialRooms.length > 0) {
            renderRoomList(partialRooms);
          }
        });
        if (token !== scanCounter) return;
      }
      renderRoomList(rooms);
    } catch {
      if (token !== scanCounter) return;
      if (mpRoomListEl) {
        mpRoomListEl.innerHTML = `<div class="mp-room-empty">${t('mp_room_scan_fail')}</div>`;
      }
    } finally {
      if (mpRefreshBtn) mpRefreshBtn.disabled = false;
    }
  };

  const startHostRoom = async (): Promise<void> => {
    if (mpBusy) return;
    mpBusy = true;
    const token = ++mpAttemptToken;
    const playerName = getActiveRiderNickname();
    const defaultRoom = t('mp_room_default');
    const roomName = (mpRoomNameInput?.value || defaultRoom).trim().slice(0, 20) || defaultRoom;

    setMpStatus(t('mp_creating'));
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
        ? t('mp_host_fallback_priv', { code: res.code })
        : t('mp_host_ok', { code: res.code });
      enterFreeRoamPlay(msg);
    } catch (err) {
      if (token !== mpAttemptToken) return;
      mpBusy = false;
      const msg = err instanceof Error ? err.message : t('mp_err_host');
      setMpStatus(msg, true);
    }
  };

  const startJoinRoom = async (rawCode: string): Promise<void> => {
    if (mpBusy) return;
    const clean = FreeRoamMultiplayer.sanitizeCode(rawCode);
    if (!clean) {
      setMpStatus(t('mp_enter_code'), true);
      return;
    }
    mpBusy = true;
    const token = ++mpAttemptToken;
    const playerName = getActiveRiderNickname();

    setMpStatus(t('mp_connecting', { code: clean }));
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
      enterFreeRoamPlay(t('mp_join_ok', { roomName: res.roomName, code: res.code }));
    } catch (err) {
      if (token !== mpAttemptToken) return;
      mpBusy = false;
      const msg = err instanceof Error ? err.message : t('mp_err_join');
      setMpStatus(msg, true);
    }
  };

  const syncRaceGhost = (): void => {
    if (raceGhostRep.load('tibatiba_ghost_race_v1')) {
      if (!raceGhostMesh) {
        raceGhostState = { ...player, id: 889, isPlayer: false, bikeType: raceGhostRep.getBikeType() };
        raceGhostMesh = new CyclistMesh(raceWorldGroup, raceGhostState);
        raceGhostMesh.setGhostMode(true);
      } else if (raceGhostState) {
        raceGhostState.bikeType = raceGhostRep.getBikeType();
        raceGhostMesh.setBikeType(raceGhostState.bikeType);
      }
      raceGhostMesh.root.visible = true;
    } else if (raceGhostMesh) {
      raceGhostMesh.root.visible = false;
    }
  };

  const syncDownhillGhost = (): void => {
    if (!downhillWorld || !downhillPlayer) return;
    if (dhGhostRep.load('tibatiba_ghost_downhill_v1')) {
      if (!dhGhostMesh) {
        dhGhostState = { ...downhillPlayer, id: 888, isPlayer: false, bikeType: dhGhostRep.getBikeType() };
        dhGhostMesh = new CyclistMesh(downhillWorld.group, dhGhostState);
        dhGhostMesh.setGhostMode(true);
      } else if (dhGhostState) {
        dhGhostState.bikeType = dhGhostRep.getBikeType();
        dhGhostMesh.setBikeType(dhGhostState.bikeType);
      }
      dhGhostMesh.root.visible = true;
    } else if (dhGhostMesh) {
      dhGhostMesh.root.visible = false;
    }
  };

  const launchPlay = (): void => {
    if (phase !== 'garage' && phase !== 'title') return;
    input.clearPending();
    input.setTouchWheelie(false);
    audio.setLoopingAmbiencePaused(false);
    resetLiveryPreviewToEquipped();
    resetHelmetPreviewToEquipped();
    closeSettingsModal();
    resetCameraOrbit();
    snapCameraNextFrame = true;
    tryEnterMobileFullscreen();
    audio.unlock();
    if (gameMode === 'bike_to_work') {
      disconnectMultiplayer();
      const btw = ensureBikeToWorkMode();
      if (freeRoamSim && freeRoamWorld && freeRoamPlayerMesh && btw) {
        if (freeRoamSim.activeClubRace) {
          freeRoamSim.cancelClubRace(freeRoamWorld, freeRoamCallbacks);
        }
        btw.reset(selectedDifficulty);
        const sp = btw.getSpawnPose();
        freeRoamSim.courierMode = true;
        freeRoamSim.reset(selectedBike, freeRoamWorld);
        freeRoamSim.x = sp.x;
        freeRoamSim.z = sp.z;
        freeRoamSim.yaw = sp.yaw;
        freeRoamWorld.setCourierMode(true);
        freeRoamPlayerMesh.setBikeType(selectedBike);
        freeRoamPlayerMesh.setCyclistId(selectedCyclist);
        freeRoamPlayerMesh.setLivery(getSelectedLivery());
        freeRoamPlayerMesh.setHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
        freeRoamPlayerMesh.setRiderVisible(true);
        if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
        hud.setDismounted(false);
        hud.initFreeRoamMinimap(freeRoamWorld);
        hud.setMode('bike_to_work');
        btw.setVisible(true);
      }
      audio.stopFinish();
      audio.stopCountdown();
      audio.setBgmTrack('none');
      phase = 'countdown';
      countdownTimer = 3.2;
      lastBeep = 4;
      hud.enterCountdown();
      requestDesktopPointerLock();
      return;
    }
    if (gameMode === 'kopling') {
      disconnectMultiplayer();
      const kopling = ensureKoplingMode();
      const effBike = getEffectiveModeBike('kopling');
      const effLivery = getEffectiveModeLivery('kopling');
      if (freeRoamSim && freeRoamWorld && freeRoamPlayerMesh && kopling) {
        if (freeRoamSim.activeClubRace) {
          freeRoamSim.cancelClubRace(freeRoamWorld, freeRoamCallbacks);
        }
        freeRoamSim.courierMode = true;
        freeRoamSim.reset(effBike, freeRoamWorld);
        freeRoamWorld.setCourierMode(true);
        freeRoamPlayerMesh.setBikeType(effBike);
        freeRoamPlayerMesh.setCyclistId(selectedCyclist);
        freeRoamPlayerMesh.setLivery(effLivery);
        freeRoamPlayerMesh.setHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
        freeRoamPlayerMesh.setRiderVisible(true);
        if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
        hud.setDismounted(false);
        hud.initFreeRoamMinimap(freeRoamWorld);
        hud.setMode('kopling');
        kopling.setVisible(true);
        kopling.reset(selectedDifficulty);
      }
      audio.stopFinish();
      audio.stopCountdown();
      audio.setBgmTrack('none');
      phase = 'countdown';
      countdownTimer = 3.2;
      lastBeep = 4;
      hud.enterCountdown();
      requestDesktopPointerLock();
      return;
    }
    if (gameMode === 'courier') {
      disconnectMultiplayer();
      const courier = ensureCourierMode();
      if (freeRoamSim && freeRoamWorld && freeRoamPlayerMesh && courier) {
        if (freeRoamSim.activeClubRace) {
          freeRoamSim.cancelClubRace(freeRoamWorld, freeRoamCallbacks);
        }
        freeRoamSim.courierMode = true;
        freeRoamSim.reset(selectedBike, freeRoamWorld);
        freeRoamWorld.setCourierMode(true);
        freeRoamPlayerMesh.setBikeType(selectedBike);
        freeRoamPlayerMesh.setCyclistId(selectedCyclist);
        freeRoamPlayerMesh.setLivery(getSelectedLivery());
        freeRoamPlayerMesh.setHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
        freeRoamPlayerMesh.setRiderVisible(true);
        if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
        hud.setDismounted(false);
        hud.initFreeRoamMinimap(freeRoamWorld);
        hud.setMode('courier');
        courier.setVisible(true);
        courier.reset(freeRoamSim.x, freeRoamSim.z, selectedDifficulty);
      }
      audio.stopFinish();
      audio.stopCountdown();
      audio.setBgmTrack('none');
      phase = 'countdown';
      countdownTimer = 3.2;
      lastBeep = 4;
      hud.enterCountdown();
      requestDesktopPointerLock();
      return;
    }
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
      enterFreeRoamPlay(t('toast_freeroam_start'));
      return;
    }
    if (gameMode === 'coastal_gravel') {
      ensureCoastalWorld();
      if (coastalSim && coastalTrack && coastalWorld && coastalPlayer) {
        coastalRacers = createCoastalRacers(selectedBike, selectedCyclist, selectedDifficulty);
        coastalPlayer = coastalRacers.find((r) => r.isPlayer)!;
        coastalSim.setTotalLaps(selectedRaceLaps === 3 ? 3 : 2);
        coastalSim.reset(coastalRacers, selectedBike, selectedDifficulty);
        coastalWorld.reset();
        if (coastalGarageWalkerMesh) coastalGarageWalkerMesh.root.visible = false;
        coastalMeshes.forEach((m, i) => {
          m.root.visible = true;
          m.setRiderVisible(true);
          m.setBikeType(coastalRacers[i].bikeType);
          if (coastalRacers[i].cyclistId) m.setCyclistId(coastalRacers[i].cyclistId);
          if (coastalRacers[i].isPlayer) {
            m.setLivery(getSelectedLivery());
            m.setHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
          }
        });
        hud.initCoastalMinimap(coastalTrack, coastalRacers);
      }
      audio.stopFinish();
      audio.stopCountdown();
      audio.setBgmTrack('none');
      phase = 'countdown';
      countdownTimer = 3.2;
      lastBeep = 4;
      hud.enterCountdown();
      requestDesktopPointerLock();
      return;
    }
    if (gameMode === 'downhill') {
      ensureDownhillWorld();
      if (downhillSim && downhillTrack && downhillWorld && downhillPlayer) {
        downhillRacers = createDownhillRacers(selectedBike, selectedCyclist, selectedDifficulty);
        downhillPlayer = downhillRacers.find((r) => r.isPlayer)!;
        downhillSim.reset(selectedBike, save.downhillBestSplits ?? [], selectedDifficulty);
        downhillWorld.reset();
        dhGhostRec.reset();
        syncDownhillGhost();
        if (downhillGarageWalkerMesh) downhillGarageWalkerMesh.root.visible = false;
        downhillMeshes.forEach((m, i) => {
          m.root.visible = true;
          m.setRiderVisible(true);
          m.setBikeType(downhillRacers[i].bikeType);
          if (downhillRacers[i].cyclistId) m.setCyclistId(downhillRacers[i].cyclistId);
          if (downhillRacers[i].isPlayer) {
            m.setLivery(getSelectedLivery());
            m.setHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
          }
        });
        hud.initDownhillMinimap(downhillTrack, downhillRacers);
      }
      audio.stopFinish();
      audio.stopCountdown();
      audio.setBgmTrack('none');
      phase = 'countdown';
      countdownTimer = 3.2;
      lastBeep = 4;
      hud.enterCountdown();
      requestDesktopPointerLock();
      return;
    }

    racers = createInitialRacers(selectedBike, selectedCyclist, selectedDifficulty);
    player = racers.find((r) => r.isPlayer)!;
    sim.setTotalLaps(selectedRaceLaps);
    sim.reset(selectedBike, selectedDifficulty);
    raceGhostRec.reset();
    cityLife.reset();
    anomaly.reset();
    anomalyPeloton.reset();
    longAnomaly.reset();
    tallAnomaly.reset();
    streetEvents.reset();
    hud.initMinimap(track, racers);
    syncRaceGhost();
    player.bikeType = selectedBike;
    sim.stats.bikeType = selectedBike;
    raceGarageWalkerMesh.root.visible = false;
    cyclistMeshes.forEach((m, i) => {
      m.root.visible = true;
      m.setRiderVisible(true);
      m.setBikeType(racers[i].bikeType);
      if (racers[i].cyclistId) m.setCyclistId(racers[i].cyclistId);
      if (racers[i].isPlayer) {
        m.setLivery(getSelectedLivery());
        m.setHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
      }
    });
    audio.stopFinish();
    audio.stopCountdown();
    audio.setBgmTrack('none');
    phase = 'countdown';
    countdownTimer = 3.2;
    lastBeep = 4;
    hud.enterCountdown();
    requestDesktopPointerLock();
  };

  const restartRace = (): void => {
    clearKuntilanakScare();
    closeSettingsModal();
    closeTicketModal();
    input.clearPending();
    input.setTouchWheelie(false);
    audio.setLoopingAmbiencePaused(false);
    audio.stopFinish();
    audio.stopCountdown();
    audio.setBgmTrack(gameMode === 'freeroam' ? 'freeroam' : 'none', gameMode === 'freeroam');
    resetCameraOrbit();
    snapCameraNextFrame = true;
    tryEnterMobileFullscreen();
    if (finishModalTimer !== null) {
      clearTimeout(finishModalTimer);
      finishModalTimer = null;
    }
    if (gameMode === 'bike_to_work') {
      const btw = ensureBikeToWorkMode();
      if (freeRoamSim && freeRoamWorld && freeRoamPlayerMesh && btw) {
        btw.reset(selectedDifficulty);
        const sp = btw.getSpawnPose();
        freeRoamSim.courierMode = true;
        freeRoamSim.reset(selectedBike, freeRoamWorld);
        freeRoamSim.x = sp.x;
        freeRoamSim.z = sp.z;
        freeRoamSim.yaw = sp.yaw;
        freeRoamWorld.setCourierMode(true);
        freeRoamPlayerMesh.setBikeType(selectedBike);
        freeRoamPlayerMesh.setCyclistId(selectedCyclist);
        freeRoamPlayerMesh.setLivery(getSelectedLivery());
        freeRoamPlayerMesh.setHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
        freeRoamPlayerMesh.setRiderVisible(true);
        if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
        hud.setDismounted(false);
        hud.initFreeRoamMinimap(freeRoamWorld);
        hud.setMode('bike_to_work');
        btw.setVisible(true);
      }
      phase = 'countdown';
      countdownTimer = 3.2;
      lastBeep = 4;
      hud.enterCountdown();
      requestDesktopPointerLock();
      return;
    }
    if (gameMode === 'kopling') {
      const kopling = ensureKoplingMode();
      const effBike = getEffectiveModeBike('kopling');
      const effLivery = getEffectiveModeLivery('kopling');
      if (freeRoamSim && freeRoamWorld && freeRoamPlayerMesh && kopling) {
        freeRoamSim.courierMode = true;
        freeRoamSim.reset(effBike, freeRoamWorld);
        freeRoamWorld.setCourierMode(true);
        freeRoamPlayerMesh.setBikeType(effBike);
        freeRoamPlayerMesh.setCyclistId(selectedCyclist);
        freeRoamPlayerMesh.setLivery(effLivery);
        freeRoamPlayerMesh.setHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
        freeRoamPlayerMesh.setRiderVisible(true);
        if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
        hud.setDismounted(false);
        hud.initFreeRoamMinimap(freeRoamWorld);
        hud.setMode('kopling');
        kopling.setVisible(true);
        kopling.reset(selectedDifficulty);
      }
      phase = 'countdown';
      countdownTimer = 3.2;
      lastBeep = 4;
      hud.enterCountdown();
      requestDesktopPointerLock();
      return;
    }
    if (gameMode === 'courier') {
      const courier = ensureCourierMode();
      if (freeRoamSim && freeRoamWorld && freeRoamPlayerMesh && courier) {
        freeRoamSim.courierMode = true;
        freeRoamSim.reset(selectedBike, freeRoamWorld);
        freeRoamWorld.setCourierMode(true);
        freeRoamPlayerMesh.setBikeType(selectedBike);
        freeRoamPlayerMesh.setCyclistId(selectedCyclist);
        freeRoamPlayerMesh.setLivery(getSelectedLivery());
        freeRoamPlayerMesh.setHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
        freeRoamPlayerMesh.setRiderVisible(true);
        if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
        hud.setDismounted(false);
        hud.initFreeRoamMinimap(freeRoamWorld);
        hud.setMode('courier');
        courier.setVisible(true);
        courier.reset(freeRoamSim.x, freeRoamSim.z, selectedDifficulty);
      }
      phase = 'countdown';
      countdownTimer = 3.2;
      lastBeep = 4;
      hud.enterCountdown();
      requestDesktopPointerLock();
      return;
    }
    if (gameMode === 'freeroam') {
      ensureFreeRoamWorld();
      if (freeRoamSim && freeRoamWorld && freeRoamPlayerMesh) {
        if (freeRoamSim.activeClubRace) {
          freeRoamSim.cancelClubRace(freeRoamWorld, freeRoamCallbacks);
        }
        freeRoamSim.reset(selectedBike, freeRoamWorld);
        freeRoamEvents?.reset();
        freeRoamPlayerMesh.setBikeType(selectedBike);
        freeRoamPlayerMesh.setLivery(getSelectedLivery());
        freeRoamPlayerMesh.setHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
        freeRoamPlayerMesh.setRiderVisible(true);
        if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
        hud.setDismounted(false);
        hud.initFreeRoamMinimap(freeRoamWorld);
      }
      phase = 'racing';
      hud.enterCountdown();
      hud.setCountdownText(null);
      hud.showToast(t('toast_freeroam_restart'), 2.0);
      requestDesktopPointerLock();
      return;
    }
    if (gameMode === 'coastal_gravel') {
      ensureCoastalWorld();
      if (coastalSim && coastalTrack && coastalWorld) {
        coastalRacers = createCoastalRacers(selectedBike, selectedCyclist, selectedDifficulty);
        coastalPlayer = coastalRacers.find((r) => r.isPlayer)!;
        coastalSim.setTotalLaps(selectedRaceLaps === 3 ? 3 : 2);
        coastalSim.reset(coastalRacers, selectedBike, selectedDifficulty);
        coastalWorld.reset();
        if (coastalGarageWalkerMesh) coastalGarageWalkerMesh.root.visible = false;
        coastalMeshes.forEach((m, i) => {
          m.root.visible = true;
          m.setRiderVisible(true);
          m.setBikeType(coastalRacers[i].bikeType);
          if (coastalRacers[i].cyclistId) m.setCyclistId(coastalRacers[i].cyclistId);
          if (coastalRacers[i].isPlayer) {
            m.setLivery(getSelectedLivery());
            m.setHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
          }
        });
        hud.initCoastalMinimap(coastalTrack, coastalRacers);
      }
      phase = 'countdown';
      countdownTimer = 3.2;
      lastBeep = 4;
      hud.enterCountdown();
      requestDesktopPointerLock();
      return;
    }
    if (gameMode === 'downhill') {
      ensureDownhillWorld();
      if (downhillSim && downhillTrack && downhillWorld) {
        downhillRacers = createDownhillRacers(selectedBike, selectedCyclist, selectedDifficulty);
        downhillPlayer = downhillRacers.find((r) => r.isPlayer)!;
        downhillSim.reset(selectedBike, save.downhillBestSplits ?? [], selectedDifficulty);
        downhillWorld.reset();
        dhGhostRec.reset();
        syncDownhillGhost();
        if (downhillGarageWalkerMesh) downhillGarageWalkerMesh.root.visible = false;
        downhillMeshes.forEach((m, i) => {
          m.root.visible = true;
          m.setRiderVisible(true);
          m.setBikeType(downhillRacers[i].bikeType);
          if (downhillRacers[i].cyclistId) m.setCyclistId(downhillRacers[i].cyclistId);
          if (downhillRacers[i].isPlayer) {
            m.setLivery(getSelectedLivery());
            m.setHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
          }
        });
        hud.initDownhillMinimap(downhillTrack, downhillRacers);
      }
      phase = 'countdown';
      countdownTimer = 3.2;
      lastBeep = 4;
      hud.enterCountdown();
      requestDesktopPointerLock();
      return;
    }

    racers = createInitialRacers(selectedBike, selectedCyclist, selectedDifficulty);
    player = racers.find((r) => r.isPlayer)!;
    raceGarageWalkerMesh.root.visible = false;
    cyclistMeshes.forEach((m, i) => {
      m.root.visible = true;
      m.setRiderVisible(true);
      m.setBikeType(racers[i].bikeType);
      if (racers[i].cyclistId) m.setCyclistId(racers[i].cyclistId);
      if (racers[i].isPlayer) {
        m.setLivery(getSelectedLivery());
        m.setHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
      }
    });
    sim.setTotalLaps(selectedRaceLaps);
    sim.reset(selectedBike, selectedDifficulty);
    raceGhostRec.reset();
    cityLife.reset();
    anomaly.reset();
    anomalyPeloton.reset();
    longAnomaly.reset();
    tallAnomaly.reset();
    streetEvents.reset();
    hud.initMinimap(track, racers);
    syncRaceGhost();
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
    if (aboutModal && !aboutModal.hidden) {
      closeAboutModal();
      return;
    }
    if (phase === 'shop_garage') {
      closeShopGarage();
      return;
    }
    if (exitScreen && !exitScreen.hidden) {
      closeExitScreen();
      return;
    }
    if (phase === 'racing') {
      releaseDesktopPointerLock();
      phase = 'paused';
      input.setTouchWheelie(false);
      audio.setLoopingAmbiencePaused(true);
      audio.setBgmTrack('menu');
      if (gameMode === 'freeroam' && freeRoamSim) {
        hud.showFreeRoamPauseModal(freeRoamSim);
      } else if (gameMode === 'courier' && courierSim) {
        hud.showCourierPauseModal(courierSim);
      } else if (gameMode === 'bike_to_work' && bikeToWorkSim) {
        hud.showBikeToWorkPauseModal(bikeToWorkSim);
      } else if (gameMode === 'kopling' && koplingSim) {
        hud.showKoplingPauseModal(koplingSim);
      } else if (gameMode === 'coastal_gravel' && coastalSim && coastalPlayer) {
        hud.showCoastalPauseModal(coastalPlayer, coastalSim.raceTime, coastalSim);
      } else if (gameMode === 'downhill' && downhillSim && downhillPlayer) {
        hud.showDownhillPauseModal(downhillPlayer, downhillSim);
      } else {
        hud.showPauseModal(player, sim.raceTime);
      }
    } else if (phase === 'paused') {
      phase = 'racing';
      input.clearPending();
      audio.setLoopingAmbiencePaused(false);
      audio.setBgmTrack(getGameplayBgmTrack());
      hud.hideModal();
      requestDesktopPointerLock();
    }
  };

  const cycleCamera = (): void => {
    if (phase !== 'racing' && phase !== 'countdown') return;
    const order: CameraMode[] = ['chase', 'low', 'helmet'];
    cameraMode = order[(order.indexOf(cameraMode) + 1) % order.length];
    const label: Record<CameraMode, string> = {
      chase: t('cam_chase'),
      low: t('cam_low'),
      helmet: t('cam_helmet'),
    };
    hud.showToast(label[cameraMode], 1.5);
  };

  const toggleMute = (): void => {
    audio.unlock();
    hud.setMuted(audio.toggleMute());
  };

  let lastHeadlightsOn = false;
  const getAtmosphereTargets = () => {
    const skyMats: THREE.ShaderMaterial[] = [city.skyMat];
    if (coastalWorld) skyMats.push(coastalWorld.skyMat);
    if (downhillWorld) skyMats.push(downhillWorld.skyMat);
    return {
      scene,
      skyMats,
      roadMat: track.roadMat,
      sidewalkMat: track.sidewalkMat,
      hemi,
      sun,
      bloomPass,
    };
  };

  const syncWorldAtmosphereLevels = (nightLevel: number, eveningLevel: number): void => {
    setPolyAtmosphereLevels(nightLevel, eveningLevel);
    city.setAtmosphereLevels(nightLevel, eveningLevel);
    freeRoamWorld?.setAtmosphereLevels(nightLevel, eveningLevel);
    downhillWorld?.setAtmosphereLevels(nightLevel, eveningLevel);
    coastalWorld?.setAtmosphereLevels(nightLevel, eveningLevel);
    const lightsOn = nightLevel > 0.45;
    if (lightsOn !== lastHeadlightsOn) {
      lastHeadlightsOn = lightsOn;
      setVehicleNightMode(lightsOn);
      cyclistMeshes.forEach((m) => m.setHeadlightActive(lightsOn));
      freeRoamPlayerMesh?.setHeadlightActive(lightsOn);
      downhillMeshes.forEach((m) => m.setHeadlightActive(lightsOn));
      coastalMeshes.forEach((m) => m.setHeadlightActive(lightsOn));
    }
  };

  const applyAtmosphereNow = (instant = true): void => {
    if (phase === 'shop_garage') return;
    if (!instant) {
      weather.startTransition(weather.mode, timeOfDay, 2.4);
      freeRoamWorld?.setTimeOfDayDiscrete(timeOfDay);
      return;
    }
    weather.applyAtmosphere(
      weather.mode,
      timeOfDay,
      scene,
      city.skyMat,
      track.roadMat,
      hemi,
      sun,
      bloomPass,
      track.sidewalkMat
    );
    const isNight = timeOfDay === 'malam';
    const isEvening = timeOfDay === 'sore';
    lastHeadlightsOn = isNight;
    setVehicleNightMode(isNight);
    setPolyNightMode(isNight, isEvening);
    city.setTimeOfDay(timeOfDay);
    freeRoamWorld?.setTimeOfDay(timeOfDay);
    cyclistMeshes.forEach((m) => m.setHeadlightActive(isNight));
    freeRoamPlayerMesh?.setHeadlightActive(isNight);
    downhillMeshes.forEach((m) => m.setHeadlightActive(isNight));
    if (coastalWorld) {
      weather.applyAtmosphere(
        weather.mode,
        timeOfDay,
        scene,
        coastalWorld.skyMat,
        track.roadMat,
        hemi,
        sun,
        bloomPass,
        track.sidewalkMat
      );
      coastalWorld.setTimeOfDay(timeOfDay);
    }
    coastalMeshes.forEach((m) => m.setHeadlightActive(isNight));
    if (downhillWorld) {
      downhillWorld.setTimeOfDay(timeOfDay);
      weather.applyAtmosphere(
        weather.mode,
        timeOfDay,
        scene,
        downhillWorld.skyMat,
        track.roadMat,
        hemi,
        sun,
        bloomPass,
        track.sidewalkMat
      );
    }
  };

  const toggleWeather = (): void => {
    if (phase === 'shop_garage') return;
    const next = weather.mode === 'cerah' ? 'gerimis' : 'cerah';
    weather.mode = next;
    applyAtmosphereNow(false);
    streetEvents.setWeather(next);
    freeRoamWorld?.setWeather(next);
    hud.setWeather(next);
    hud.showToast(next === 'gerimis' ? t('weather_rain') : t('weather_clear'), 2.0);
  };

  const cycleTimeOfDay = (): void => {
    if (phase === 'shop_garage') return;
    timeOfDay = TIME_OF_DAY_ORDER[(TIME_OF_DAY_ORDER.indexOf(timeOfDay) + 1) % TIME_OF_DAY_ORDER.length];
    freeRoamClockSec = Math.max(0, TIME_OF_DAY_ORDER.indexOf(timeOfDay)) * FREEROAM_PHASE_SEC;
    applyAtmosphereNow(false);
    hud.setTimeOfDay(timeOfDay);
    hud.showToast(getTimeOfDayToast(timeOfDay), 2.0);
  };

  const input = new InputController({
    onTogglePause: togglePause,
    onToggleMute: toggleMute,
    onCycleCamera: cycleCamera,
    onToggleWeather: toggleWeather,
    onCycleTimeOfDay: cycleTimeOfDay,
    onToggleSecretTurbo: () => {
      if (phase === 'racing') {
        if (
          (gameMode === 'freeroam' ||
            gameMode === 'courier' ||
            gameMode === 'bike_to_work' ||
            gameMode === 'kopling') &&
          freeRoamSim
        ) {
          freeRoamSim.secretTurbo = !freeRoamSim.secretTurbo;
        } else if (gameMode === 'downhill' && downhillSim) {
          downhillSim.secretTurbo = !downhillSim.secretTurbo;
        } else if (gameMode === 'coastal_gravel' && coastalSim) {
          coastalSim.secretTurbo = !coastalSim.secretTurbo;
        } else {
          sim.secretTurbo = !sim.secretTurbo;
        }
      }
    },
    onRestart: () => {
      if (isAnyOverlayOpen()) return;
      if (phase === 'racing' || phase === 'paused' || phase === 'finished') {
        restartRace();
      }
    },
    onStartFromKey: () => {
      if (modeSwitching) return;
      if (phase === 'title' && !isAnyOverlayOpen()) {
        applyGameMode('race');
        openGarage();
      } else if (phase === 'garage') launchPlay();
    },
    onToggleDismount: () => {
      const isCityCareer =
        gameMode === 'courier' || gameMode === 'bike_to_work' || gameMode === 'kopling';
      if (
        phase === 'racing' &&
        freeRoamSim &&
        freeRoamWorld &&
        (gameMode === 'freeroam' || (isCityCareer && freeRoamSim.onFoot))
      ) {
        freeRoamSim.toggleDismount(freeRoamWorld, freeRoamCallbacks);
      }
    },
    onInteract: () => {
      const isCityCareer =
        gameMode === 'courier' || gameMode === 'bike_to_work' || gameMode === 'kopling';
      if (phase !== 'racing' || !freeRoamSim || !freeRoamWorld) return false;
      if (gameMode === 'freeroam') {
        if (freeRoamSim.onFoot && freeRoamSim.bikeFallen && freeRoamSim.getDistanceToBike() <= 4.4) {
          freeRoamSim.toggleDismount(freeRoamWorld, freeRoamCallbacks);
          return true;
        }
        if (freeRoamEvents?.tryInteract(freeRoamSim, freeRoamWorld, freeRoamEventCallbacks)) {
          return true;
        }
        return freeRoamSim.tryInteract(freeRoamWorld, freeRoamCallbacks);
      }
      if (isCityCareer && freeRoamSim.onFoot && freeRoamSim.bikeFallen) {
        freeRoamSim.toggleDismount(freeRoamWorld, freeRoamCallbacks);
        return true;
      }
      if (gameMode === 'kopling' && koplingSim && koplingSim.inHotspot && !freeRoamSim.onFoot) {
        audio.playBicycleBell();
        if (koplingSim.onBellRing(freeRoamSim.x, freeRoamSim.z)) {
          hud.showToast(t('kopling_bell_called_toast'), 1.8);
          return true;
        }
      }
      return false;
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
    hud.showToast(t('mp_toast_copied', { code }), 1.8);
  });

  window.addEventListener('beforeunload', () => {
    multiplayer.leave();
  });

  const BIKE_CATALOG: ReadonlyArray<{
    id: BikeType;
    name: string;
    tagKey:
      | 'bike_tag_roadbike'
      | 'bike_tag_fixie'
      | 'bike_tag_seli'
      | 'bike_tag_gravel'
      | 'bike_tag_mtb'
      | 'bike_tag_commuter'
      | 'bike_tag_kopling';
  }> = [
    { id: 'roadbike', name: 'ROADBIKE', tagKey: 'bike_tag_roadbike' },
    { id: 'fixie', name: 'FIXIE', tagKey: 'bike_tag_fixie' },
    { id: 'seli', name: 'SELI', tagKey: 'bike_tag_seli' },
    { id: 'gravel', name: 'GRAVEL', tagKey: 'bike_tag_gravel' },
    { id: 'mtb', name: 'MTB', tagKey: 'bike_tag_mtb' },
    { id: 'commuter', name: 'COMMUTER', tagKey: 'bike_tag_commuter' },
    { id: 'kopling', name: 'KOPLING', tagKey: 'bike_tag_kopling' },
  ];

  const bikeSlideEl = document.getElementById('bike-slide');
  const bikeNameEl = document.getElementById('bike-name');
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
    window.addEventListener('pointerup', finishSwipe);
    window.addEventListener('pointercancel', (e) => {
      if (swipeId === e.pointerId) swipeId = null;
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

  const getOwnedBikeEntries = () => {
    const owned = new Set(getUnlockedBikes());
    const list = BIKE_CATALOG.filter((b) => owned.has(b.id));
    return list.length > 0 ? list : [BIKE_CATALOG[2]];
  };

  const getOwnedCyclistEntries = () => {
    const owned = new Set(getUnlockedCyclists());
    const list = CYCLIST_CATALOG.filter((c) => owned.has(c.id as CyclistId));
    return list.length > 0 ? list : [CYCLIST_CATALOG[0]];
  };

  const getOwnedLiveryEntries = () => {
    const owned = new Set(getUnlockedLiveries());
    const list = LIVERY_CATALOG.filter((l) => owned.has(l.id));
    return list.length > 0 ? list : [LIVERY_CATALOG[0]];
  };

  const getOwnedHelmetEntries = () => {
    const owned = new Set(getUnlockedHelmets());
    const list = HELMET_CATALOG.filter((h) => owned.has(h.id));
    return list.length > 0 ? list : [HELMET_CATALOG[0]];
  };

  const syncBikeCarouselUI = (dir: -1 | 0 | 1 = 0): void => {
    const entries = getOwnedBikeEntries();
    const idx = Math.max(0, entries.findIndex((b) => b.id === selectedBike));
    const entry = entries[idx];
    if (bikeNameEl) bikeNameEl.textContent = localizeBikeLabel(entry.id).toUpperCase();
    if (bikeCounterEl) bikeCounterEl.textContent = `${idx + 1} / ${entries.length}`;
    if (bikeDotBtns.length !== entries.length) {
      bikeDotBtns = renderCarouselDots(bikeDotsEl, entries.length, (i) => {
        const cur = getOwnedBikeEntries().findIndex((b) => b.id === selectedBike);
        selectBikeByIndex(i, i >= cur ? 1 : -1);
      });
    }
    bikeDotBtns.forEach((d, i) => d.classList.toggle('active', i === idx));
    triggerSlideAnim(bikeSlideEl, dir);
  };

  const selectBikeByIndex = (rawIdx: number, dir: -1 | 0 | 1 = 0): void => {
    const entries = getOwnedBikeEntries();
    const idx = ((rawIdx % entries.length) + entries.length) % entries.length;
    const b = entries[idx].id;
    selectedBike = b;
    unlockOrSelectBike(b);
    player.bikeType = b;
    sim.stats.bikeType = b;
    cyclistMeshes[player.id]?.setBikeType(b);
    if (freeRoamSim && freeRoamPlayerMesh) {
      freeRoamSim.player.bikeType = b;
      freeRoamSim.stats.bikeType = b;
      freeRoamPlayerMesh.setBikeType(b);
    }
    if (downhillPlayer && downhillSim) {
      downhillPlayer.bikeType = b;
      downhillSim.stats.bikeType = b;
      const dhIdx = downhillRacers.findIndex((r) => r.isPlayer);
      if (dhIdx >= 0) downhillMeshes[dhIdx]?.setBikeType(b);
    }
    if (coastalPlayer && coastalSim) {
      coastalPlayer.bikeType = b;
      coastalSim.stats.bikeType = b;
      const cgIdx = coastalRacers.findIndex((r) => r.isPlayer);
      if (cgIdx >= 0) coastalMeshes[cgIdx]?.setBikeType(b);
    }
    hud.updateGarageStats(b);
    syncBikeCarouselUI(dir);
  };

  // Livery Carousel, Race Laps & Bell Sound Carousel
  const liveryNameEl = document.getElementById('livery-name');
  const liveryCounterEl = document.getElementById('livery-counter');
  const liverySwatchEl = document.getElementById('livery-swatch');
  const liverySlideEl = document.getElementById('livery-slide');
  const liveryDotsEl = document.getElementById('livery-dots');
  let liveryDotBtns: HTMLButtonElement[] = [];

  const syncLiveryUI = (): void => {
    const entries = getOwnedLiveryEntries();
    const equippedId = getSelectedLivery();
    const idx = Math.max(0, entries.findIndex((l) => l.id === equippedId));
    const spec = entries[idx];
    liverySlideEl?.classList.remove('is-locked');
    if (liveryNameEl) liveryNameEl.textContent = t(`livery_${spec.id}` as Parameters<typeof t>[0]);
    if (liveryCounterEl) liveryCounterEl.textContent = `${idx + 1} / ${entries.length}`;
    if (liverySwatchEl) liverySwatchEl.style.background = spec.swatchCss;
    if (liveryDotBtns.length !== entries.length) {
      liveryDotBtns = renderCarouselDots(liveryDotsEl, entries.length, (i) => {
        const picked = getOwnedLiveryEntries()[i];
        if (!picked) return;
        unlockOrSelectLivery(picked.id);
        applyLiveryPreview(picked.id);
        syncLiveryUI();
      });
    }
    liveryDotBtns.forEach((d, i) => d.classList.toggle('active', i === idx));
  };
  syncLiveryUI();

  const applyLiveryPreview = (id: BikeLiveryId): void => {
    cyclistMeshes[player.id]?.setLivery(id);
    freeRoamPlayerMesh?.setLivery(id);
    const dhIdx = downhillRacers.findIndex((r) => r.isPlayer);
    if (dhIdx >= 0) downhillMeshes[dhIdx]?.setLivery(id);
    const cgIdx = coastalRacers.findIndex((r) => r.isPlayer);
    if (cgIdx >= 0) coastalMeshes[cgIdx]?.setLivery(id);
  };

  function resetLiveryPreviewToEquipped(): void {
    const equipped = getSelectedLivery();
    applyLiveryPreview(equipped);
    syncLiveryUI();
  }

  const stepOwnedLivery = (delta: -1 | 1): void => {
    const entries = getOwnedLiveryEntries();
    const cur = Math.max(0, entries.findIndex((l) => l.id === getSelectedLivery()));
    const nextIdx = (cur + delta + entries.length) % entries.length;
    const spec = entries[nextIdx];
    unlockOrSelectLivery(spec.id);
    applyLiveryPreview(spec.id);
    syncLiveryUI();
  };

  document.getElementById('livery-prev-btn')?.addEventListener('click', () => {
    audio.playMenuClick();
    stepOwnedLivery(-1);
  });
  document.getElementById('livery-next-btn')?.addEventListener('click', () => {
    audio.playMenuClick();
    stepOwnedLivery(1);
  });
  bindCarouselSwipe(liverySlideEl, (delta) => {
    audio.playMenuClick();
    stepOwnedLivery(delta);
  });

  // Helmet Carousel (Career menu — owned helmets only)
  const helmetNameEl = document.getElementById('helmet-name');
  const helmetCounterEl = document.getElementById('helmet-counter');
  const helmetSlideEl = document.getElementById('helmet-slide');
  const helmetDotsEl = document.getElementById('helmet-dots');
  let helmetDotBtns: HTMLButtonElement[] = [];

  const syncHelmetUI = (): void => {
    const entries = getOwnedHelmetEntries();
    const equippedId = getSelectedHelmet();
    const idx = Math.max(0, entries.findIndex((h) => h.id === equippedId));
    const spec = entries[idx];
    if (helmetNameEl) helmetNameEl.textContent = t(`helmet_${spec.id}` as Parameters<typeof t>[0]);
    if (helmetCounterEl) helmetCounterEl.textContent = `${idx + 1} / ${entries.length}`;
    if (helmetDotBtns.length !== entries.length) {
      helmetDotBtns = renderCarouselDots(helmetDotsEl, entries.length, (i) => {
        const picked = getOwnedHelmetEntries()[i];
        if (!picked) return;
        unlockOrSelectHelmet(picked.id);
        applyHelmetPreview(picked.id);
        syncHelmetUI();
      });
    }
    helmetDotBtns.forEach((d, i) => d.classList.toggle('active', i === idx));
  };
  syncHelmetUI();

  const applyHelmetPreview = (id: HelmetId | null, colorId: HelmetColorId = getSelectedHelmetColor()): void => {
    cyclistMeshes[player.id]?.setHelmet(id, colorId);
    freeRoamPlayerMesh?.setHelmet(id, colorId);
    raceGarageWalkerMesh.setPreviewHelmet(id, colorId);
    downhillGarageWalkerMesh?.setPreviewHelmet(id, colorId);
    coastalGarageWalkerMesh?.setPreviewHelmet(id, colorId);
    const dhIdx = downhillRacers.findIndex((r) => r.isPlayer);
    if (dhIdx >= 0) downhillMeshes[dhIdx]?.setHelmet(id, colorId);
    const cgIdx = coastalRacers.findIndex((r) => r.isPlayer);
    if (cgIdx >= 0) coastalMeshes[cgIdx]?.setHelmet(id, colorId);
  };

  function resetHelmetPreviewToEquipped(): void {
    const equipped = getEffectiveHelmet();
    applyHelmetPreview(equipped, getSelectedHelmetColor());
    syncHelmetUI();
  }

  const stepOwnedHelmet = (delta: -1 | 1): void => {
    const entries = getOwnedHelmetEntries();
    const cur = Math.max(0, entries.findIndex((h) => h.id === getSelectedHelmet()));
    const nextIdx = (cur + delta + entries.length) % entries.length;
    const spec = entries[nextIdx];
    unlockOrSelectHelmet(spec.id);
    applyHelmetPreview(spec.id);
    syncHelmetUI();
  };

  document.getElementById('helmet-prev-btn')?.addEventListener('click', () => {
    audio.playMenuClick();
    stepOwnedHelmet(-1);
  });
  document.getElementById('helmet-next-btn')?.addEventListener('click', () => {
    audio.playMenuClick();
    stepOwnedHelmet(1);
  });
  bindCarouselSwipe(helmetSlideEl, (delta) => {
    audio.playMenuClick();
    stepOwnedHelmet(delta);
  });

  document.querySelectorAll<HTMLButtonElement>('#race-laps-row .lap-pill').forEach((btn) => {
    btn.addEventListener('click', () => {
      const laps = Number(btn.dataset.laps || '2');
      selectedRaceLaps = laps === 3 || laps === 5 ? laps : 2;
      document.querySelectorAll('#race-laps-row .lap-pill').forEach((b) => b.classList.toggle('active', b === btn));
      hud.setRaceLapsSubtitle(selectedRaceLaps);
      audio.playMenuClick();
    });
  });

  // Mobile Downhill Whip via #touch-interact
  const touchInteractBtn = document.getElementById('touch-interact');
  touchInteractBtn?.addEventListener('pointerdown', (e) => {
    if (gameMode === 'downhill' && phase === 'racing') {
      try {
        touchInteractBtn.setPointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      input.setTouchWheelie(true);
    }
  });
  const endTouchWhip = (): void => {
    if (gameMode === 'downhill') {
      input.setTouchWheelie(false);
    }
  };
  touchInteractBtn?.addEventListener('pointerup', endTouchWhip);
  touchInteractBtn?.addEventListener('pointercancel', endTouchWhip);
  touchInteractBtn?.addEventListener('pointerleave', endTouchWhip);
  touchInteractBtn?.addEventListener('lostpointercapture', endTouchWhip);

  // Online Quick Messages
  const triggerLocalEmote = (emote: 'wave' | 'drink' | 'eat', labelKey: Parameters<typeof t>[0]): void => {
    if (!multiplayer.isConnected()) return;
    const text = t(labelKey);
    multiplayer.sendEmote(emote, text);
    if (freeRoamSim?.onFoot) {
      freeRoamWalkerMesh?.triggerEmote(emote, 2.7);
      hud.showToast(`${getActiveRiderNickname()}: ${text}`, 2.0);
    } else {
      freeRoamPlayerMesh?.setChatBubble(text, 3.0);
    }
  };
  document.getElementById('mp-btn-wave')?.addEventListener('click', () => triggerLocalEmote('wave', 'mp_emote_wave'));
  document.getElementById('mp-btn-go')?.addEventListener('click', () => triggerLocalEmote('wave', 'mp_emote_go'));
  document.getElementById('mp-btn-wait')?.addEventListener('click', () => triggerLocalEmote('wave', 'mp_emote_wait'));
  window.addEventListener('pagehide', () => multiplayer.leave());

  const syncCyclistCarouselUI = (dir: -1 | 0 | 1 = 0): void => {
    const entries = getOwnedCyclistEntries();
    const idx = Math.max(0, entries.findIndex((c) => c.id === selectedCyclist));
    const entry = entries[idx];
    if (cyclistNameEl) cyclistNameEl.textContent = entry.name.toUpperCase();
    if (cyclistCounterEl) cyclistCounterEl.textContent = `${idx + 1} / ${entries.length}`;
    if (cyclistDotBtns.length !== entries.length) {
      cyclistDotBtns = renderCarouselDots(cyclistDotsEl, entries.length, (i) => {
        const cur = getOwnedCyclistEntries().findIndex((c) => c.id === selectedCyclist);
        selectCyclistByIndex(i, i >= cur ? 1 : -1, true);
      });
    }
    cyclistDotBtns.forEach((d, i) => d.classList.toggle('active', i === idx));
    triggerSlideAnim(cyclistSlideEl, dir);
  };

  const selectCyclistByIndex = (rawIdx: number, dir: -1 | 0 | 1 = 0, playEmote = true): void => {
    const entries = getOwnedCyclistEntries();
    const idx = ((rawIdx % entries.length) + entries.length) % entries.length;
    const cid = entries[idx].id as CyclistId;
    selectedCyclist = cid;
    unlockOrSelectCyclist(cid);
    player.cyclistId = cid;
    cyclistMeshes[player.id]?.setCyclistId(cid);
    raceGarageWalkerMesh.setCyclistId(cid);
    if (freeRoamSim && freeRoamPlayerMesh) {
      freeRoamSim.player.cyclistId = cid;
      freeRoamPlayerMesh.setCyclistId(cid);
    }
    freeRoamWalkerMesh?.setCyclistId(cid);
    if (downhillPlayer) {
      downhillPlayer.cyclistId = cid;
      const dhIdx = downhillRacers.findIndex((r) => r.isPlayer);
      if (dhIdx >= 0) downhillMeshes[dhIdx]?.setCyclistId(cid);
    }
    downhillGarageWalkerMesh?.setCyclistId(cid);
    if (coastalPlayer) {
      coastalPlayer.cyclistId = cid;
      const cgIdx = coastalRacers.findIndex((r) => r.isPlayer);
      if (cgIdx >= 0) coastalMeshes[cgIdx]?.setCyclistId(cid);
    }
    coastalGarageWalkerMesh?.setCyclistId(cid);
    if (playEmote) {
      raceGarageWalkerMesh.triggerEmote();
      freeRoamWalkerMesh?.triggerEmote();
      downhillGarageWalkerMesh?.triggerEmote();
      coastalGarageWalkerMesh?.triggerEmote();
    }
    syncCyclistCarouselUI(dir);
  };

  syncBikeCarouselUI(0);
  syncCyclistCarouselUI(0);

  document.getElementById('bike-prev-btn')?.addEventListener('click', () => {
    const entries = getOwnedBikeEntries();
    const cur = entries.findIndex((b) => b.id === selectedBike);
    selectBikeByIndex(cur - 1, -1);
  });
  document.getElementById('bike-next-btn')?.addEventListener('click', () => {
    const entries = getOwnedBikeEntries();
    const cur = entries.findIndex((b) => b.id === selectedBike);
    selectBikeByIndex(cur + 1, 1);
  });
  bindCarouselSwipe(bikeSlideEl, (delta) => {
    const entries = getOwnedBikeEntries();
    const cur = entries.findIndex((b) => b.id === selectedBike);
    selectBikeByIndex(cur + delta, delta);
  });

  document.getElementById('cyclist-prev-btn')?.addEventListener('click', () => {
    const entries = getOwnedCyclistEntries();
    const cur = entries.findIndex((c) => c.id === selectedCyclist);
    selectCyclistByIndex(cur - 1, -1, true);
  });
  document.getElementById('cyclist-next-btn')?.addEventListener('click', () => {
    const entries = getOwnedCyclistEntries();
    const cur = entries.findIndex((c) => c.id === selectedCyclist);
    selectCyclistByIndex(cur + 1, 1, true);
  });
  bindCarouselSwipe(cyclistSlideEl, (delta) => {
    const entries = getOwnedCyclistEntries();
    const cur = entries.findIndex((c) => c.id === selectedCyclist);
    selectCyclistByIndex(cur + delta, delta, true);
  });

  const QUALITY_CATALOG: Array<{
    id: QualityPreset;
    nameKey: 'quality_ringan_name' | 'quality_standar_name' | 'quality_tinggi_name';
    tagKey: 'quality_ringan_tag' | 'quality_standar_tag' | 'quality_tinggi_tag';
  }> = [
    { id: 'ringan', nameKey: 'quality_ringan_name', tagKey: 'quality_ringan_tag' },
    { id: 'standar', nameKey: 'quality_standar_name', tagKey: 'quality_standar_tag' },
    { id: 'tinggi', nameKey: 'quality_tinggi_name', tagKey: 'quality_tinggi_tag' },
  ];
  const qualitySlideEl = document.getElementById('quality-slide');
  const qualityNameEl = document.getElementById('quality-name');
  const qualityTagEl = document.getElementById('quality-tag');
  const qualityCounterEl = document.getElementById('quality-counter');
  const qualityDotsEl = document.getElementById('quality-dots');
  const qualitySpecGridEl = document.getElementById('quality-spec-grid');
  let qualityDotBtns: HTMLButtonElement[] = [];

  const syncQualityCarouselUI = (dir: -1 | 0 | 1 = 0): void => {
    const idx = Math.max(
      0,
      QUALITY_CATALOG.findIndex((q) => q.id === qualityPreset)
    );
    const entry = QUALITY_CATALOG[idx];
    const cfg = GRAPHICS_QUALITY_CONFIG[entry.id];
    const mobile = isMobileTouch();
    if (qualityNameEl) qualityNameEl.textContent = t(entry.nameKey);
    if (qualityTagEl) qualityTagEl.textContent = t(entry.tagKey);
    if (qualityCounterEl) qualityCounterEl.textContent = `${idx + 1} / ${QUALITY_CATALOG.length}`;
    if (qualitySpecGridEl) {
      const dprVal = Math.min(window.devicePixelRatio || 1, mobile ? cfg.maxDprMobile : cfg.maxDprDesktop);
      const shadowVal = cfg.shadowsEnabled
        ? `${mobile ? cfg.shadowMapMobile : cfg.shadowMapDesktop}px`
        : t('qspec_off');
      const glslVal =
        cfg.shaderTier === 0 ? t('qspec_fast') : cfg.shaderTier === 1 ? t('qspec_std') : t('qspec_full');
      const postVal =
        cfg.bloomMode === 'off'
          ? t('qspec_off')
          : cfg.bloomMode === 'night'
            ? t('qspec_grade_night')
            : t('qspec_full_bloom');
      const specs: Array<[string, string]> = [
        [t('qspec_res'), `${dprVal.toFixed(2)}×`],
        [t('qspec_shadow'), shadowVal],
        [t('qspec_glsl'), glslVal],
        [t('qspec_post'), postVal],
        [t('qspec_view'), `${cfg.cullDist}m`],
      ];
      qualitySpecGridEl.innerHTML = specs
        .map(([k, v]) => `<div class="quality-spec-chip"><span>${k}</span><strong>${v}</strong></div>`)
        .join('');
    }
    qualityDotBtns.forEach((d, i) => d.classList.toggle('active', i === idx));
    triggerSlideAnim(qualitySlideEl, dir);
  };

  const selectQualityByIndex = (rawIdx: number, dir: -1 | 0 | 1 = 0): void => {
    const idx = ((rawIdx % QUALITY_CATALOG.length) + QUALITY_CATALOG.length) % QUALITY_CATALOG.length;
    applyQualityPreset(QUALITY_CATALOG[idx].id);
    syncQualityCarouselUI(dir);
  };

  qualityDotBtns = renderCarouselDots(qualityDotsEl, QUALITY_CATALOG.length, (i) => {
    const cur = QUALITY_CATALOG.findIndex((q) => q.id === qualityPreset);
    selectQualityByIndex(i, i >= cur ? 1 : -1);
  });
  syncQualityCarouselUI(0);

  document.getElementById('quality-prev-btn')?.addEventListener('click', () => {
    const cur = QUALITY_CATALOG.findIndex((q) => q.id === qualityPreset);
    selectQualityByIndex(cur - 1, -1);
  });
  document.getElementById('quality-next-btn')?.addEventListener('click', () => {
    const cur = QUALITY_CATALOG.findIndex((q) => q.id === qualityPreset);
    selectQualityByIndex(cur + 1, 1);
  });
  bindCarouselSwipe(qualitySlideEl, (delta) => {
    const cur = QUALITY_CATALOG.findIndex((q) => q.id === qualityPreset);
    selectQualityByIndex(cur + delta, delta);
  });

  const LANG_CATALOG: Array<{
    id: Language;
    nameKey: 'lang_en_name' | 'lang_id_name';
    tagKey: 'lang_en_tag' | 'lang_id_tag';
  }> = [
    { id: 'id', nameKey: 'lang_id_name', tagKey: 'lang_id_tag' },
    { id: 'en', nameKey: 'lang_en_name', tagKey: 'lang_en_tag' },
  ];
  const langSlideEl = document.getElementById('lang-slide');
  const langNameEl = document.getElementById('lang-name');
  const langTagEl = document.getElementById('lang-tag');
  const langCounterEl = document.getElementById('lang-counter');
  const langDotsEl = document.getElementById('lang-dots');
  let langDotBtns: HTMLButtonElement[] = [];

  const syncLangCarouselUI = (dir: -1 | 0 | 1 = 0): void => {
    const curLang = getLang();
    const idx = Math.max(
      0,
      LANG_CATALOG.findIndex((l) => l.id === curLang)
    );
    const entry = LANG_CATALOG[idx];
    if (langNameEl) langNameEl.textContent = t(entry.nameKey);
    if (langTagEl) langTagEl.textContent = t(entry.tagKey);
    if (langCounterEl) langCounterEl.textContent = `${idx + 1} / ${LANG_CATALOG.length}`;
    langDotBtns.forEach((d, i) => d.classList.toggle('active', i === idx));
    triggerSlideAnim(langSlideEl, dir);
  };

  const selectLangByIndex = (rawIdx: number, dir: -1 | 0 | 1 = 0): void => {
    const idx = ((rawIdx % LANG_CATALOG.length) + LANG_CATALOG.length) % LANG_CATALOG.length;
    setLang(LANG_CATALOG[idx].id);
    syncLangCarouselUI(dir);
  };

  langDotBtns = renderCarouselDots(langDotsEl, LANG_CATALOG.length, (i) => {
    const cur = LANG_CATALOG.findIndex((l) => l.id === getLang());
    selectLangByIndex(i, i >= cur ? 1 : -1);
  });
  syncLangCarouselUI(0);

  document.getElementById('lang-prev-btn')?.addEventListener('click', () => {
    const cur = LANG_CATALOG.findIndex((l) => l.id === getLang());
    selectLangByIndex(cur - 1, -1);
  });
  document.getElementById('lang-next-btn')?.addEventListener('click', () => {
    const cur = LANG_CATALOG.findIndex((l) => l.id === getLang());
    selectLangByIndex(cur + 1, 1);
  });
  bindCarouselSwipe(langSlideEl, (delta) => {
    const cur = LANG_CATALOG.findIndex((l) => l.id === getLang());
    selectLangByIndex(cur + delta, delta);
  });

  type ShopTab = 'bike' | 'char' | 'helmet' | 'livery';
  let shopReturnTo: 'title' | 'garage' = 'title';
  let shopActiveTab: ShopTab = 'bike';
  let shopViewedBike: BikeType = getSelectedBike();
  let shopViewedCyclist: CyclistId = getSelectedCyclist();
  let shopViewedHelmet: HelmetId = getSelectedHelmet();
  let shopViewedHelmetColor: HelmetColorId = getSelectedHelmetColor();
  let shopViewedLivery: BikeLiveryId = getSelectedLivery();
  const shopCamTarget = new THREE.Vector3(0.4, 0.72, 0);
  let shopCamDist = 3.1;
  let shopDefaultYaw = 0.45;
  let shopDefaultPitch = 0.16;

  const shopBikeNameEl = document.getElementById('shop-bike-name');
  const shopBikeCounterEl = document.getElementById('shop-bike-counter');
  const shopBikeSlideEl = document.getElementById('shop-bike-slide');
  const shopBikeDotsEl = document.getElementById('shop-bike-dots');
  const shopCharNameEl = document.getElementById('shop-char-name');
  const shopCharCounterEl = document.getElementById('shop-char-counter');
  const shopCharSlideEl = document.getElementById('shop-char-slide');
  const shopCharDotsEl = document.getElementById('shop-char-dots');
  const shopHelmetNameEl = document.getElementById('shop-helmet-name');
  const shopHelmetCounterEl = document.getElementById('shop-helmet-counter');
  const shopHelmetSlideEl = document.getElementById('shop-helmet-slide');
  const shopHelmetDotsEl = document.getElementById('shop-helmet-dots');
  const shopHelmetColorBlockEl = document.getElementById('shop-helmet-color-block');
  const shopHelmetColorNameEl = document.getElementById('shop-helmet-color-name');
  const shopHelmetColorSwatchEl = document.getElementById('shop-helmet-color-swatch');
  const shopHelmetColorCounterEl = document.getElementById('shop-helmet-color-counter');
  const shopHelmetColorSlideEl = document.getElementById('shop-helmet-color-slide');
  const shopHelmetColorDotsEl = document.getElementById('shop-helmet-color-dots');
  const shopHelmetToggleBtn = document.getElementById('shop-helmet-toggle') as HTMLButtonElement | null;
  const shopLiveryNameEl = document.getElementById('shop-livery-name');
  const shopLiverySwatchEl = document.getElementById('shop-livery-swatch');
  const shopLiveryCounterEl = document.getElementById('shop-livery-counter');
  const shopLiverySlideEl = document.getElementById('shop-livery-slide');
  const shopLiveryDotsEl = document.getElementById('shop-livery-dots');
  const shopActionBtn = document.getElementById('shop-action-btn') as HTMLButtonElement | null;

  let shopBikeDotBtns: HTMLButtonElement[] = [];
  let shopCharDotBtns: HTMLButtonElement[] = [];
  let shopHelmetDotBtns: HTMLButtonElement[] = [];
  let shopHelmetColorDotBtns: HTMLButtonElement[] = [];
  let shopLiveryDotBtns: HTMLButtonElement[] = [];

  const syncShopGarageUI = (): void => {
    const coins = getGowesCoins();
    const bIdx = Math.max(0, BIKE_SHOP_CATALOG.findIndex((b) => b.id === shopViewedBike));
    const bSpec = BIKE_SHOP_CATALOG[bIdx];
    const bUnlocked = isBikeUnlocked(bSpec.id);
    const bEquipped = getSelectedBike() === bSpec.id;
    if (shopBikeNameEl) shopBikeNameEl.textContent = localizeBikeLabel(bSpec.id).toUpperCase();
    if (shopBikeCounterEl) shopBikeCounterEl.textContent = `${bIdx + 1} / ${BIKE_SHOP_CATALOG.length}`;
    shopBikeDotBtns.forEach((d, i) => d.classList.toggle('active', i === bIdx));
    hud.updateShopBikeStats(shopViewedBike);

    const cIdx = Math.max(0, CYCLIST_SHOP_CATALOG.findIndex((c) => c.id === shopViewedCyclist));
    const cSpec = CYCLIST_SHOP_CATALOG[cIdx];
    const cEntry = CYCLIST_CATALOG.find((c) => c.id === cSpec.id) ?? CYCLIST_CATALOG[0];
    const cUnlocked = isCyclistUnlocked(cSpec.id);
    const cEquipped = getSelectedCyclist() === cSpec.id;
    if (shopCharNameEl) shopCharNameEl.textContent = cEntry.name.toUpperCase();
    if (shopCharCounterEl) shopCharCounterEl.textContent = `${cIdx + 1} / ${CYCLIST_SHOP_CATALOG.length}`;
    shopCharDotBtns.forEach((d, i) => d.classList.toggle('active', i === cIdx));

    const hIdx = Math.max(0, HELMET_CATALOG.findIndex((h) => h.id === shopViewedHelmet));
    const hSpec = HELMET_CATALOG[hIdx];
    const hUnlocked = isHelmetUnlocked(hSpec.id);
    const hEquipped = getSelectedHelmet() === hSpec.id;
    const isSupreme = hSpec.id === 'supreme';
    if (shopHelmetNameEl) shopHelmetNameEl.textContent = t(`helmet_${hSpec.id}` as Parameters<typeof t>[0]);
    if (shopHelmetCounterEl) shopHelmetCounterEl.textContent = `${hIdx + 1} / ${HELMET_CATALOG.length}`;
    shopHelmetDotBtns.forEach((d, i) => d.classList.toggle('active', i === hIdx));
    if (shopHelmetColorBlockEl) shopHelmetColorBlockEl.hidden = isSupreme;

    const hcIdx = Math.max(0, HELMET_COLOR_CATALOG.findIndex((c) => c.id === shopViewedHelmetColor));
    const hcSpec = HELMET_COLOR_CATALOG[hcIdx];
    const hcUnlocked = isHelmetColorUnlocked(hcSpec.id);
    const hcEquipped = getSelectedHelmetColor() === hcSpec.id;
    if (shopHelmetColorNameEl) shopHelmetColorNameEl.textContent = t(`helmet_color_${hcSpec.id}` as Parameters<typeof t>[0]);
    if (shopHelmetColorSwatchEl) shopHelmetColorSwatchEl.style.background = hcSpec.swatchCss;
    if (shopHelmetColorCounterEl) shopHelmetColorCounterEl.textContent = `${hcIdx + 1} / ${HELMET_COLOR_CATALOG.length}`;
    shopHelmetColorDotBtns.forEach((d, i) => d.classList.toggle('active', i === hcIdx));

    if (shopHelmetToggleBtn) {
      const shown = getShowHelmet();
      shopHelmetToggleBtn.classList.toggle('active', shown);
      shopHelmetToggleBtn.setAttribute('aria-checked', shown ? 'true' : 'false');
      shopHelmetToggleBtn.textContent = shown ? t('toggle_on') : t('toggle_off');
    }

    const lIdx = Math.max(0, LIVERY_CATALOG.findIndex((l) => l.id === shopViewedLivery));
    const lSpec = LIVERY_CATALOG[lIdx];
    const lUnlocked = isLiveryUnlocked(lSpec.id);
    const lEquipped = getSelectedLivery() === lSpec.id;
    if (shopLiveryNameEl) shopLiveryNameEl.textContent = t(`livery_${lSpec.id}` as Parameters<typeof t>[0]);
    if (shopLiverySwatchEl) shopLiverySwatchEl.style.background = lSpec.swatchCss;
    if (shopLiveryCounterEl) shopLiveryCounterEl.textContent = `${lIdx + 1} / ${LIVERY_CATALOG.length}`;
    shopLiveryDotBtns.forEach((d, i) => d.classList.toggle('active', i === lIdx));

    if (shopActionBtn) {
      let equipped = false;
      let unlocked = false;
      let cost = 0;
      if (shopActiveTab === 'bike') {
        equipped = bEquipped;
        unlocked = bUnlocked;
        cost = getBikeCost(shopViewedBike);
      } else if (shopActiveTab === 'char') {
        equipped = cEquipped;
        unlocked = cUnlocked;
        cost = getCyclistCost(shopViewedCyclist);
      } else if (shopActiveTab === 'helmet') {
        if (!hUnlocked) {
          equipped = false;
          unlocked = false;
          cost = getHelmetCost(shopViewedHelmet);
        } else if (!hEquipped) {
          equipped = false;
          unlocked = true;
          cost = 0;
        } else if (!isSupreme && !hcUnlocked) {
          equipped = false;
          unlocked = false;
          cost = getHelmetColorCost(shopViewedHelmetColor);
        } else if (!isSupreme && !hcEquipped) {
          equipped = false;
          unlocked = true;
          cost = 0;
        } else {
          equipped = true;
          unlocked = true;
          cost = 0;
        }
      } else {
        equipped = lEquipped;
        unlocked = lUnlocked;
        cost = lSpec.cost;
      }
      shopActionBtn.disabled = equipped;
      shopActionBtn.textContent = equipped
        ? t('shop_equipped')
        : unlocked
          ? t('shop_equip')
          : coins >= cost
            ? t('shop_buy', { cost })
            : t('shop_need_coins', { cost });
    }
  };

  const setShopTab = (tab: ShopTab): void => {
    shopActiveTab = tab;
    document.querySelectorAll<HTMLButtonElement>('#shop-tabs .shop-tab').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.shopTab === tab);
    });
    const bikePanel = document.getElementById('shop-tab-bike');
    const charPanel = document.getElementById('shop-tab-char');
    const helmetPanel = document.getElementById('shop-tab-helmet');
    const liveryPanel = document.getElementById('shop-tab-livery');
    if (bikePanel) bikePanel.hidden = tab !== 'bike';
    if (charPanel) charPanel.hidden = tab !== 'char';
    if (helmetPanel) helmetPanel.hidden = tab !== 'helmet';
    if (liveryPanel) liveryPanel.hidden = tab !== 'livery';

    if (tab === 'char') {
      shopCamTarget.set(-0.85, 0.95, 0.15);
      shopCamDist = 2.9;
      shopDefaultYaw = -0.25;
      shopDefaultPitch = 0.12;
      garageWorld?.setPreviewHelmet(null);
    } else if (tab === 'helmet') {
      shopCamTarget.set(-0.85, 1.48, 0.15);
      shopCamDist = 1.45;
      shopDefaultYaw = -0.32;
      shopDefaultPitch = 0.08;
      garageWorld?.setPreviewHelmet(getShowHelmet() ? shopViewedHelmet : null, shopViewedHelmetColor);
    } else if (tab === 'livery') {
      shopCamTarget.set(0.4, 0.72, 0);
      shopCamDist = 2.45;
      shopDefaultYaw = 0.95;
      shopDefaultPitch = 0.14;
      garageWorld?.setPreviewHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
    } else {
      shopCamTarget.set(0.4, 0.72, 0);
      shopCamDist = 3.1;
      shopDefaultYaw = 0.45;
      shopDefaultPitch = 0.16;
      garageWorld?.setPreviewHelmet(getEffectiveHelmet(), getSelectedHelmetColor());
    }
    camOrbitYaw = shopDefaultYaw;
    camOrbitPitch = shopDefaultPitch;
    syncShopGarageUI();
  };

  const stepShopBike = (delta: -1 | 1, dir?: -1 | 0 | 1): void => {
    const cur = BIKE_SHOP_CATALOG.findIndex((b) => b.id === shopViewedBike);
    const next = (cur + delta + BIKE_SHOP_CATALOG.length) % BIKE_SHOP_CATALOG.length;
    shopViewedBike = BIKE_SHOP_CATALOG[next].id;
    garageWorld?.setPreviewBike(shopViewedBike, shopViewedLivery);
    triggerSlideAnim(shopBikeSlideEl, dir ?? delta);
    syncShopGarageUI();
  };

  const stepShopChar = (delta: -1 | 1, dir?: -1 | 0 | 1): void => {
    const cur = CYCLIST_SHOP_CATALOG.findIndex((c) => c.id === shopViewedCyclist);
    const next = (cur + delta + CYCLIST_SHOP_CATALOG.length) % CYCLIST_SHOP_CATALOG.length;
    shopViewedCyclist = CYCLIST_SHOP_CATALOG[next].id;
    garageWorld?.setPreviewCyclist(shopViewedCyclist);
    triggerSlideAnim(shopCharSlideEl, dir ?? delta);
    syncShopGarageUI();
  };

  const stepShopHelmet = (delta: -1 | 1, dir?: -1 | 0 | 1): void => {
    const cur = HELMET_CATALOG.findIndex((h) => h.id === shopViewedHelmet);
    const next = (cur + delta + HELMET_CATALOG.length) % HELMET_CATALOG.length;
    shopViewedHelmet = HELMET_CATALOG[next].id;
    garageWorld?.setPreviewHelmet(getShowHelmet() ? shopViewedHelmet : null, shopViewedHelmetColor);
    triggerSlideAnim(shopHelmetSlideEl, dir ?? delta);
    syncShopGarageUI();
  };

  const stepShopHelmetColor = (delta: -1 | 1, dir?: -1 | 0 | 1): void => {
    const cur = HELMET_COLOR_CATALOG.findIndex((c) => c.id === shopViewedHelmetColor);
    const next = (cur + delta + HELMET_COLOR_CATALOG.length) % HELMET_COLOR_CATALOG.length;
    shopViewedHelmetColor = HELMET_COLOR_CATALOG[next].id;
    garageWorld?.setPreviewHelmet(getShowHelmet() ? shopViewedHelmet : null, shopViewedHelmetColor);
    triggerSlideAnim(shopHelmetColorSlideEl, dir ?? delta);
    syncShopGarageUI();
  };

  const stepShopLivery = (delta: -1 | 1, dir?: -1 | 0 | 1): void => {
    const cur = LIVERY_CATALOG.findIndex((l) => l.id === shopViewedLivery);
    const next = (cur + delta + LIVERY_CATALOG.length) % LIVERY_CATALOG.length;
    shopViewedLivery = LIVERY_CATALOG[next].id;
    garageWorld?.setPreviewBike(shopViewedBike, shopViewedLivery);
    triggerSlideAnim(shopLiverySlideEl, dir ?? delta);
    syncShopGarageUI();
  };

  shopBikeDotBtns = renderCarouselDots(shopBikeDotsEl, BIKE_SHOP_CATALOG.length, (i) => {
    const cur = BIKE_SHOP_CATALOG.findIndex((b) => b.id === shopViewedBike);
    shopViewedBike = BIKE_SHOP_CATALOG[i].id;
    garageWorld?.setPreviewBike(shopViewedBike, shopViewedLivery);
    triggerSlideAnim(shopBikeSlideEl, i >= cur ? 1 : -1);
    syncShopGarageUI();
  });
  shopCharDotBtns = renderCarouselDots(shopCharDotsEl, CYCLIST_SHOP_CATALOG.length, (i) => {
    const cur = CYCLIST_SHOP_CATALOG.findIndex((c) => c.id === shopViewedCyclist);
    shopViewedCyclist = CYCLIST_SHOP_CATALOG[i].id;
    garageWorld?.setPreviewCyclist(shopViewedCyclist);
    triggerSlideAnim(shopCharSlideEl, i >= cur ? 1 : -1);
    syncShopGarageUI();
  });
  shopHelmetDotBtns = renderCarouselDots(shopHelmetDotsEl, HELMET_CATALOG.length, (i) => {
    const cur = HELMET_CATALOG.findIndex((h) => h.id === shopViewedHelmet);
    shopViewedHelmet = HELMET_CATALOG[i].id;
    garageWorld?.setPreviewHelmet(getShowHelmet() ? shopViewedHelmet : null, shopViewedHelmetColor);
    triggerSlideAnim(shopHelmetSlideEl, i >= cur ? 1 : -1);
    syncShopGarageUI();
  });
  shopHelmetColorDotBtns = renderCarouselDots(shopHelmetColorDotsEl, HELMET_COLOR_CATALOG.length, (i) => {
    const cur = HELMET_COLOR_CATALOG.findIndex((c) => c.id === shopViewedHelmetColor);
    shopViewedHelmetColor = HELMET_COLOR_CATALOG[i].id;
    garageWorld?.setPreviewHelmet(getShowHelmet() ? shopViewedHelmet : null, shopViewedHelmetColor);
    triggerSlideAnim(shopHelmetColorSlideEl, i >= cur ? 1 : -1);
    syncShopGarageUI();
  });
  shopLiveryDotBtns = renderCarouselDots(shopLiveryDotsEl, LIVERY_CATALOG.length, (i) => {
    const cur = LIVERY_CATALOG.findIndex((l) => l.id === shopViewedLivery);
    shopViewedLivery = LIVERY_CATALOG[i].id;
    garageWorld?.setPreviewBike(shopViewedBike, shopViewedLivery);
    triggerSlideAnim(shopLiverySlideEl, i >= cur ? 1 : -1);
    syncShopGarageUI();
  });

  const openShopGarage = (returnTo: 'title' | 'garage'): void => {
    releaseDesktopPointerLock();
    disconnectMultiplayer();
    audio.updateFreeRoamAmbience(false, false, false, false, 0, 0.016, false);
    audio.stopLoopingAmbience();
    audio.stopCountdown();
    audio.stopFinish();
    audio.setBgmTrack('garage');
    closeSettingsModal();
    closeAboutModal();
    closeTicketModal();
    closeExitScreen();
    audio.unlock();

    const gw = ensureGarageWorld();
    hideAllWorlds();
    city.skyDome.visible = false;
    hemi.visible = false;
    sun.visible = false;
    if (!savedOutdoorFog) savedOutdoorFog = scene.fog;
    scene.fog = null;
    scene.background = new THREE.Color(0x141820);
    gw.group.visible = true;

    shopViewedBike = getSelectedBike();
    shopViewedCyclist = getSelectedCyclist();
    shopViewedHelmet = getSelectedHelmet();
    shopViewedHelmetColor = getSelectedHelmetColor();
    shopViewedLivery = getSelectedLivery();
    gw.setPreviewBike(shopViewedBike, shopViewedLivery);
    gw.setPreviewCyclist(shopViewedCyclist);
    gw.setPreviewHelmet(getEffectiveHelmet(), shopViewedHelmetColor);

    shopReturnTo = returnTo;
    phase = 'shop_garage';
    setCloudCurrentMode('shop_garage');
    snapCameraNextFrame = true;
    setShopTab('bike');
    syncCoinsUI();
    hud.enterShopGarage();
  };

  const closeShopGarage = (): void => {
    selectedBike = getSelectedBike();
    selectedCyclist = getSelectedCyclist();
    resetLiveryPreviewToEquipped();
    resetHelmetPreviewToEquipped();
    restoreOutdoorSceneFromShop();
    if (shopReturnTo === 'garage') {
      phase = 'title';
      applyGameMode(gameMode);
      openGarage();
    } else {
      returnToMainMenu();
    }
  };

  document.querySelectorAll<HTMLButtonElement>('#shop-tabs .shop-tab').forEach((btn) => {
    btn.addEventListener('click', () => {
      const tab = btn.dataset.shopTab as ShopTab | undefined;
      if (tab === 'bike' || tab === 'char' || tab === 'helmet' || tab === 'livery') {
        setShopTab(tab);
      }
    });
  });
  document.getElementById('shop-bike-prev')?.addEventListener('click', () => stepShopBike(-1));
  document.getElementById('shop-bike-next')?.addEventListener('click', () => stepShopBike(1));
  bindCarouselSwipe(shopBikeSlideEl, (d) => stepShopBike(d));

  document.getElementById('shop-char-prev')?.addEventListener('click', () => stepShopChar(-1));
  document.getElementById('shop-char-next')?.addEventListener('click', () => stepShopChar(1));
  bindCarouselSwipe(shopCharSlideEl, (d) => stepShopChar(d));

  document.getElementById('shop-helmet-prev')?.addEventListener('click', () => stepShopHelmet(-1));
  document.getElementById('shop-helmet-next')?.addEventListener('click', () => stepShopHelmet(1));
  bindCarouselSwipe(shopHelmetSlideEl, (d) => stepShopHelmet(d));
  document.getElementById('shop-helmet-color-prev')?.addEventListener('click', () => stepShopHelmetColor(-1));
  document.getElementById('shop-helmet-color-next')?.addEventListener('click', () => stepShopHelmetColor(1));
  bindCarouselSwipe(shopHelmetColorSlideEl, (d) => stepShopHelmetColor(d));
  shopHelmetToggleBtn?.addEventListener('click', () => {
    const nextShow = !getShowHelmet();
    setShowHelmet(nextShow);
    audio.playMenuClick();
    applyHelmetPreview(getEffectiveHelmet(), getSelectedHelmetColor());
    garageWorld?.setPreviewHelmet(nextShow ? shopViewedHelmet : null, shopViewedHelmetColor);
    syncShopGarageUI();
  });

  document.getElementById('shop-livery-prev')?.addEventListener('click', () => stepShopLivery(-1));
  document.getElementById('shop-livery-next')?.addEventListener('click', () => stepShopLivery(1));
  bindCarouselSwipe(shopLiverySlideEl, (d) => stepShopLivery(d));

  shopActionBtn?.addEventListener('click', () => {
    if (shopActiveTab === 'bike') {
      const res = unlockOrSelectBike(shopViewedBike);
      if (res.ok) {
        selectedBike = shopViewedBike;
        player.bikeType = shopViewedBike;
        sim.stats.bikeType = shopViewedBike;
        cyclistMeshes[player.id]?.setBikeType(shopViewedBike);
        freeRoamPlayerMesh?.setBikeType(shopViewedBike);
        if (downhillPlayer) downhillPlayer.bikeType = shopViewedBike;
        if (res.purchased) {
          syncCoinsUI();
          audio.playCoinEarned();
          hud.showToast(t('toast_unlocked', { name: localizeBikeLabel(shopViewedBike) }), 1.8);
        }
        syncBikeCarouselUI(0);
        hud.updateGarageStats(shopViewedBike);
        syncShopGarageUI();
      } else {
        audio.playNotEnoughCoin();
        hud.showToast(t('toast_need_coins', { cost: res.cost }), 1.8);
      }
    } else if (shopActiveTab === 'char') {
      const res = unlockOrSelectCyclist(shopViewedCyclist);
      if (res.ok) {
        selectedCyclist = shopViewedCyclist;
        player.cyclistId = shopViewedCyclist;
        cyclistMeshes[player.id]?.setCyclistId(shopViewedCyclist);
        raceGarageWalkerMesh.setCyclistId(shopViewedCyclist);
        freeRoamPlayerMesh?.setCyclistId(shopViewedCyclist);
        freeRoamWalkerMesh?.setCyclistId(shopViewedCyclist);
        if (downhillPlayer) downhillPlayer.cyclistId = shopViewedCyclist;
        downhillGarageWalkerMesh?.setCyclistId(shopViewedCyclist);
        if (res.purchased) {
          syncCoinsUI();
          audio.playCoinEarned();
          const cName = CYCLIST_CATALOG.find((c) => c.id === shopViewedCyclist)?.name ?? shopViewedCyclist;
          hud.showToast(t('toast_unlocked', { name: cName }), 1.8);
        }
        syncCyclistCarouselUI(0);
        syncShopGarageUI();
      } else {
        audio.playNotEnoughCoin();
        hud.showToast(t('toast_need_coins', { cost: res.cost }), 1.8);
      }
    } else if (shopActiveTab === 'helmet') {
      const hUnlocked = isHelmetUnlocked(shopViewedHelmet);
      const hEquipped = getSelectedHelmet() === shopViewedHelmet;
      if (!hUnlocked || !hEquipped) {
        const res = unlockOrSelectHelmet(shopViewedHelmet);
        if (res.ok) {
          setShowHelmet(true);
          if (shopViewedHelmet !== 'supreme' && isHelmetColorUnlocked(shopViewedHelmetColor)) {
            unlockOrSelectHelmetColor(shopViewedHelmetColor);
          }
          const colorToApply = getSelectedHelmetColor();
          applyHelmetPreview(shopViewedHelmet, colorToApply);
          garageWorld?.setPreviewHelmet(shopViewedHelmet, shopViewedHelmetColor);
          if (res.purchased) {
            syncCoinsUI();
            audio.playCoinEarned();
            hud.showToast(t('toast_unlocked', { name: t(`helmet_${shopViewedHelmet}` as Parameters<typeof t>[0]) }), 1.8);
          }
          syncHelmetUI();
          syncShopGarageUI();
        } else {
          audio.playNotEnoughCoin();
          hud.showToast(t('toast_need_coins', { cost: res.cost }), 1.8);
        }
      } else if (shopViewedHelmet !== 'supreme') {
        const res = unlockOrSelectHelmetColor(shopViewedHelmetColor);
        if (res.ok) {
          setShowHelmet(true);
          applyHelmetPreview(shopViewedHelmet, shopViewedHelmetColor);
          garageWorld?.setPreviewHelmet(shopViewedHelmet, shopViewedHelmetColor);
          if (res.purchased) {
            syncCoinsUI();
            audio.playCoinEarned();
            hud.showToast(t('toast_unlocked', { name: t(`helmet_color_${shopViewedHelmetColor}` as Parameters<typeof t>[0]) }), 1.8);
          }
          syncHelmetUI();
          syncShopGarageUI();
        } else {
          audio.playNotEnoughCoin();
          hud.showToast(t('toast_need_coins', { cost: res.cost }), 1.8);
        }
      }
    } else {
      const res = unlockOrSelectLivery(shopViewedLivery);
      if (res.ok) {
        applyLiveryPreview(shopViewedLivery);
        if (res.purchased) {
          syncCoinsUI();
          audio.playCoinEarned();
          hud.showToast(t('toast_unlocked', { name: t(`livery_${shopViewedLivery}` as Parameters<typeof t>[0]) }), 1.8);
        }
        syncLiveryUI();
        syncShopGarageUI();
      } else {
        audio.playNotEnoughCoin();
        hud.showToast(t('toast_need_coins', { cost: res.cost }), 1.8);
      }
    }
  });
  document.getElementById('shop-back-btn')?.addEventListener('click', closeShopGarage);

  onLangChange((lang) => {
    document.documentElement.lang = lang;
    applyDomTranslations();
    syncLanguagePreference(lang);
    applyLiveSystemConfigUI(getActiveAccount() ? getSystemConfig() : defaultSystemConfig());
    syncBikeCarouselUI(0);
    syncCyclistCarouselUI(0);
    syncCareerModeTabsUI(0);
    syncDifficultyCarouselUI(0);
    syncQualityCarouselUI(0);
    syncLangCarouselUI(0);
    syncLiveryUI();
    syncHelmetUI();
    syncShopGarageUI();
    hud.refreshLanguage();
    onboarding.refreshLanguage();
    hud.setRaceLapsSubtitle(selectedRaceLaps);
    updateRoamNetUI();
    if (mpRoomNameInput && (mpRoomNameInput.value === 'Bekasi Ride' || mpRoomNameInput.value === 'Gowes Bekasi')) {
      mpRoomNameInput.value = t('mp_room_default');
    }
    if (mpJoinPanel && !mpJoinPanel.hidden) {
      renderRoomList(lastPublicRooms);
    }
    if (player) player.name = t('player_you');
    if (downhillPlayer) downhillPlayer.name = t('player_you');
    if (coastalPlayer) coastalPlayer.name = t('player_you');
    if (phase === 'paused') {
      if (gameMode === 'freeroam' && freeRoamSim) {
        hud.showFreeRoamPauseModal(freeRoamSim);
      } else if (gameMode === 'courier' && courierSim) {
        hud.showCourierPauseModal(courierSim);
      } else if (gameMode === 'bike_to_work' && bikeToWorkSim) {
        hud.showBikeToWorkPauseModal(bikeToWorkSim);
      } else if (gameMode === 'kopling' && koplingSim) {
        hud.showKoplingPauseModal(koplingSim);
      } else if (gameMode === 'coastal_gravel' && coastalPlayer && coastalSim) {
        hud.showCoastalPauseModal(coastalPlayer, coastalSim.raceTime, coastalSim);
      } else if (gameMode === 'downhill' && downhillPlayer && downhillSim) {
        hud.showDownhillPauseModal(downhillPlayer, downhillSim);
      } else {
        hud.showPauseModal(player, sim.raceTime);
      }
    }
  });

  document.getElementById('menu-career-btn')?.addEventListener('click', () => {
    applyGameMode('race');
    openGarage();
  });
  document.getElementById('menu-freeroam-btn')?.addEventListener('click', () => {
    prepareAndSwitchMode('freeroam', () => {
      applyGameMode('freeroam');
      openGarage();
    });
  });
  document.getElementById('menu-garage-btn')?.addEventListener('click', () => {
    prepareAndSwitchMode('shop_garage', () => openShopGarage('title'));
  });
  document.getElementById('menu-setting-btn')?.addEventListener('click', openSettingsModal);
  document.getElementById('menu-about-btn')?.addEventListener('click', openAboutModal);
  document.getElementById('about-close-btn')?.addEventListener('click', closeAboutModal);
  aboutModal?.addEventListener('click', (e) => {
    if (e.target === aboutModal) closeAboutModal();
  });
  document.getElementById('menu-exit-btn')?.addEventListener('click', handleExitGame);
  document.getElementById('exit-back-btn')?.addEventListener('click', closeExitScreen);

  const stepCareerMode = (delta: -1 | 1): void => {
    const cur = Math.max(0, CAREER_MODES.indexOf(gameMode as (typeof CAREER_MODES)[number]));
    const next = (cur + delta + CAREER_MODES.length) % CAREER_MODES.length;
    selectCareerMode(CAREER_MODES[next], delta);
  };
  document.getElementById('career-mode-prev-btn')?.addEventListener('click', () => stepCareerMode(-1));
  document.getElementById('career-mode-next-btn')?.addEventListener('click', () => stepCareerMode(1));
  bindCarouselSwipe(careerModeSlideEl, (delta) => stepCareerMode(delta));

  const stepDifficulty = (delta: -1 | 1): void => {
    const cur = Math.max(0, CAREER_DIFFICULTIES.indexOf(selectedDifficulty));
    const next = (cur + delta + CAREER_DIFFICULTIES.length) % CAREER_DIFFICULTIES.length;
    selectDifficulty(CAREER_DIFFICULTIES[next], delta);
  };
  document.getElementById('career-diff-prev-btn')?.addEventListener('click', () => stepDifficulty(-1));
  document.getElementById('career-diff-next-btn')?.addEventListener('click', () => stepDifficulty(1));
  bindCarouselSwipe(careerDiffSlideEl, (delta) => stepDifficulty(delta));

  document.getElementById('garage-open-shop-btn')?.addEventListener('click', () => {
    prepareAndSwitchMode('shop_garage', () => openShopGarage('garage'));
  });
  document.getElementById('garage-go-btn')?.addEventListener('click', launchPlay);
  document.getElementById('garage-back-btn')?.addEventListener('click', backToTitle);
  document.getElementById('settings-close-btn')?.addEventListener('click', closeSettingsModal);
  document.getElementById('setting-mute-btn')?.addEventListener('click', toggleMute);
  document.getElementById('setting-onboarding-btn')?.addEventListener('click', () => {
    closeSettingsModal();
    onboarding.open(true);
    if (onboardingOverlayEl) initIcons(onboardingOverlayEl);
  });
  document.getElementById('ticket-close-btn')?.addEventListener('click', closeTicketModal);
  document.querySelectorAll<HTMLButtonElement>('#ticket-modal .ticket-opt').forEach((btn) => {
    btn.addEventListener('click', () => {
      const kind = btn.dataset.boat as BoatKind | undefined;
      if (!kind || !freeRoamSim) return;
      freeRoamSim.buyBoatTicket(kind);
      closeTicketModal();
      audio.playOvertake();
      hud.showToast(t('toast_ticket_bought', { boat: localizeBoatLabel(kind) }), 3.0);
    });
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
    if (phase === 'shop_garage') {
      if (isAnyOverlayOpen()) return;
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (camDragPointerId !== null) return;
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
      return;
    }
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
    else if (phase === 'shop_garage') {
      camOrbitYaw = shopDefaultYaw;
      camOrbitPitch = shopDefaultPitch;
    }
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
      audio.stopLoopingAmbience();
      phase = 'finished';
      hud.showFreeRoamFinishModal(freeRoamSim);
    }
  });
  document.getElementById('btn-restart')?.addEventListener('click', restartRace);
  document.getElementById('btn-mode')?.addEventListener('click', returnToMainMenu);
  document.getElementById('btn-main-menu')?.addEventListener('click', returnToMainMenu);
  document.getElementById('pause-resume-btn')?.addEventListener('click', togglePause);
  document.getElementById('pause-setting-btn')?.addEventListener('click', openSettingsModal);
  document.getElementById('pause-restart-btn')?.addEventListener('click', restartRace);
  document.getElementById('pause-main-menu-btn')?.addEventListener('click', returnToMainMenu);

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && phase === 'racing') {
      togglePause();
    }
    audio.syncVisibility(document.hidden);
  });

  const callbacks: RaceCallbacks = {
    onBoostPad: () => {
      audio.playBoost();
      hud.showToast(t('toast_boost_strip'), 1.2);
    },
    onCloseCall: (kind) => {
      audio.playCloseCall();
      if (kind === 'moto' || kind === 'car' || kind === 'emak') {
        audio.playHorn(kind !== 'car');
      }
      const key =
        kind === 'emak'
          ? 'toast_emak'
          : kind === 'moto'
            ? 'toast_near_miss_moto'
            : kind === 'car'
              ? 'toast_near_miss_car'
              : 'toast_close_call';
      hud.showToast(t(key), 1.5);
    },
    onHop: () => {
      audio.playHop();
    },
    onLand: () => {
      audio.playLand();
    },
    onHopClear: () => {
      audio.playCloseCall();
      hud.showToast(t('toast_hop_clear'), 1.4);
    },
    onWheelieBonus: () => {
      audio.playCloseCall();
      hud.showToast(t('toast_wheelie'), 1.5);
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
      hud.showToast(t(reactedCount > 0 ? 'toast_bell_clear' : 'toast_bell'), 1.1);
    },
    onSidewalkHop: () => {
      hud.showToast(t('toast_sidewalk'), 1.2);
    },
    onShortcutEnter: (name) => {
      hud.showToast(t('toast_shortcut_enter', { name: localizeShortcutName(name) }), 1.7);
    },
    onShortcutExit: () => {
      audio.playBoost();
      hud.showToast(t('toast_shortcut_exit'), 1.5);
    },
    onSpeedBumpHit: () => {
      audio.playSpeedBump();
      hud.showToast(t('toast_bump'), 1.1);
    },
    onSpeedBumpClear: () => {
      audio.playCloseCall();
      hud.showToast(t('toast_bump_clear'), 1.4);
    },
    onHazardHit: () => {
      audio.playHazardBump();
      hud.showToast(t('toast_cone'), 1.3);
    },
    onTrafficBump: (kind) => {
      audio.playHorn(kind === 'moto');
      audio.playBikeCrash();
      if (gameMode === 'courier' && courierSim && freeRoamSim) {
        courierSim.onTrafficBump(freeRoamSim.player.bikeType, courierCallbacks);
        return;
      }
      hud.showToast(t(kind === 'moto' ? 'toast_bump_moto' : 'toast_bump_car'), 1.4);
    },
    onOvertake: (newRank) => {
      audio.playOvertake();
      hud.showToast(t('toast_overtake_race', { rank: newRank }), 1.3);
    },
    onLap: (lap) => {
      audio.playLapBell();
      hud.showToast(lap === sim.totalLaps ? t('toast_lap_final') : t('toast_lap_n', { lap }), 2.2);
    },
    onDistrictChange: (district) => {
      hud.showToast(localizeDistrictTitle(district.id), 2.0);
    },
    onSlingshot: () => {
      audio.playSlingshotWhoosh();
      hud.showToast(t('toast_slingshot'), 1.6);
    },
    onKomWin: (winnerName, isPlayer) => {
      if (isPlayer) {
        awardCoins(60);
        audio.playMedal(true);
        hud.showToast(t('toast_kom_win'), 2.2);
      } else {
        hud.showToast(t('toast_kom_other', { name: winnerName }), 1.8);
      }
    },
    onWaterStation: () => {
      audio.playWaterStationSip();
      hud.showToast(t('toast_water_station'), 1.6);
    },
    onFinalLap: () => {
      audio.playCheer();
      track.sampleRacerPose(player, sampleTmp);
      streetEvents.spawnConfetti(sampleTmp.pos);
      hud.showToast(t('toast_final_lap'), 2.2);
    },
    onFinish: (rank, finishTime) => {
      if (phase === 'finished') return;
      releaseDesktopPointerLock();
      phase = 'finished';
      audio.setBgmTrack('none');
      audio.playFinish(rank <= 3);
      if (rank <= 3) audio.playCheer(0.6);
      raceGhostRec.saveIfBest('tibatiba_ghost_race_v1', finishTime, selectedBike);
      const basePodiumCoins = rank === 1 ? 180 : rank === 2 ? 120 : rank === 3 ? 80 : 40;
      const coinsAwarded = awardCoins(basePodiumCoins, true);
      if (rank <= 3) {
        track.sampleRacerPose(player, sampleTmp);
        const partyPos = sampleTmp.pos
          .clone()
          .addScaledVector(sampleTmp.right, track.getRacerLat(player));
        streetEvents.spawnConfetti(partyPos);
        hud.showToast(t('toast_podium', { rank }), 2.2);
      }
      const isBetterRank = save.bestRank === null || rank < save.bestRank;
      const isBetterTime =
        save.bestTime === null || (rank <= (save.bestRank ?? 99) && finishTime < save.bestTime);
      if (isBetterRank || isBetterTime || rank === 1) {
        save = {
          ...save,
          bestRank: save.bestRank === null ? rank : Math.min(save.bestRank, rank),
          bestTime: save.bestTime === null ? finishTime : Math.min(save.bestTime, finishTime),
          racesWon: save.racesWon + (rank === 1 ? 1 : 0),
        };
        writeSave(save);
      }
      syncStatsToCloud(save, { distanceKm: sim.stats.distanceKm, coinsEarned: coinsAwarded });
      void recordMatchAndLeaderboard({
        mode: 'race',
        bike: selectedBike,
        difficulty: selectedDifficulty,
        rank,
        laps: sim.totalLaps,
        finishTime,
        score: null,
        deliveries: null,
        medal: null,
        coinsEarned: coinsAwarded,
        distanceKm: sim.stats.distanceKm,
      });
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
    const { w, h } = syncViewportSize(true);

    if (isMobileTouch() && h > w && phase === 'racing') {
      togglePause();
    }
  };
  let rotateTimers: number[] = [];
  const handleOrientationChange = (): void => {
    handleResizeOrRotate();
    for (const id of rotateTimers) window.clearTimeout(id);
    rotateTimers = [120, 350, 700].map((ms) => window.setTimeout(handleResizeOrRotate, ms));
  };
  window.addEventListener('resize', handleResizeOrRotate);
  window.addEventListener('orientationchange', handleOrientationChange);
  window.visualViewport?.addEventListener('resize', handleResizeOrRotate);
  if (typeof ResizeObserver !== 'undefined') {
    const canvasResizeObserver = new ResizeObserver(() => handleResizeOrRotate());
    canvasResizeObserver.observe(canvas);
  }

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

  const courierCallbacks: CourierCallbacks = {
    onPickup: (order) => {
      audio.playOrderDing();
      hud.showToast(t('courier_pickup_prompt', { shop: order.shopName }), 1.8);
    },
    onDeliver: (_order, scoreEarned, timeBonusSec, streak) => {
      audio.playOrderDing();
      audio.playMedal(streak >= 3);
      hud.showToast(
        `${t('courier_delivered', { score: scoreEarned })} · ${t('courier_time_bonus', { sec: timeBonusSec })}`,
        2.2
      );
    },
    onRivalPass: () => {
      audio.playCloseCall();
      if (freeRoamSim) {
        freeRoamSim.player.stamina = Math.min(1, freeRoamSim.player.stamina + 0.15);
      }
      hud.showToast(t('courier_rival_pass'), 1.5);
    },
    onShortcutBonus: () => {
      audio.playBoost();
      hud.showToast(t('courier_shortcut_bonus'), 1.6);
    },
    onConditionDamaged: (cond, streakLost) => {
      const pct = Math.round(cond * 100);
      hud.showToast(
        streakLost ? `${t('courier_damaged', { pct })} (STREAK RESET)` : t('courier_damaged', { pct }),
        1.5
      );
    },
    onConeHit: () => {
      audio.playHazardBump();
      hud.showToast(t('courier_cone_hit'), 1.4);
    },
    onFinish: () => {
      if (!courierSim || !freeRoamSim) return;
      releaseDesktopPointerLock();
      audio.updateRace(0, false, false, false, false, 0.016);
      audio.updateFreeRoamAmbience(false, false, false, false, 0, 0.016, false);
      const coinsEarned = awardCoins(courierSim.getCoinsReward(), true);
      const isNewPb = !save.courierBestScore || courierSim.score > save.courierBestScore;
      if (isNewPb) save.courierBestScore = courierSim.score;
      if (!save.courierBestDeliveries || courierSim.deliveries > save.courierBestDeliveries) {
        save.courierBestDeliveries = courierSim.deliveries;
      }
      const m = courierSim.getMedal();
      if (m === 'gold' || (m === 'silver' && save.courierMedal !== 'gold') || (m === 'bronze' && !save.courierMedal)) {
        save.courierMedal = m;
      }
      writeSave(save);
      syncStatsToCloud(save, { distanceKm: freeRoamSim.stats.distanceKm, coinsEarned });
      void recordMatchAndLeaderboard({
        mode: 'courier',
        bike: freeRoamSim.player.bikeType,
        difficulty: selectedDifficulty,
        rank: null,
        laps: null,
        finishTime: null,
        score: courierSim.score,
        deliveries: courierSim.deliveries,
        medal: m,
        coinsEarned,
        distanceKm: freeRoamSim.stats.distanceKm,
      });
      audio.setBgmTrack('none');
      audio.playFinish(m === 'gold' || m === 'silver');
      if (m === 'gold' || m === 'silver') audio.playCheer(0.55);
      phase = 'finished';
      hud.showCourierFinishModal(courierSim, freeRoamSim.stats, coinsEarned, isNewPb);
    },
  };

  const bikeToWorkCallbacks: BikeToWorkCallbacks = {
    onCheckpoint: (idx, total) => {
      audio.playOrderDing();
      hud.showToast(t('btw_cp_toast', { n: idx, total }), 1.5);
    },
    onCoffeeGrab: () => {
      audio.playDrink();
      hud.showToast(t('btw_coffee_toast'), 2.0);
    },
    onPuddleSplash: (neatness) => {
      audio.playSplash();
      hud.showToast(t('btw_puddle_toast', { pct: Math.round(neatness * 100) }), 1.6);
    },
    onNeatnessDrop: (reason, neatness) => {
      const pct = Math.round(neatness * 100);
      const key =
        reason === 'traffic'
          ? 'btw_traffic_toast'
          : reason === 'bump'
            ? 'btw_bump_toast'
            : 'btw_sweat_toast';
      hud.showToast(t(key, { pct }), 1.5);
    },
    onConeHit: () => {
      audio.playHazardBump();
      hud.showToast(t('btw_cone_toast'), 1.4);
    },
    onFinish: (arrivedOnTime) => {
      if (!bikeToWorkSim || !freeRoamSim) return;
      releaseDesktopPointerLock();
      audio.updateRace(0, false, false, false, false, 0.016);
      audio.updateFreeRoamAmbience(false, false, false, false, 0, 0.016, false);
      const reward = bikeToWorkSim.getCoinsReward();
      const btwCoins = awardCoins(reward.total, true);
      const isNewPb =
        bikeToWorkSim.arrived &&
        (!save.btwBestTime || bikeToWorkSim.clockMinutes < save.btwBestTime);
      if (isNewPb) save.btwBestTime = bikeToWorkSim.clockMinutes;
      if (reward.total > (save.btwBestScore ?? 0)) save.btwBestScore = reward.total;
      const m = bikeToWorkSim.getMedal();
      if (m === 'gold' || (m === 'silver' && save.btwMedal !== 'gold') || (m === 'bronze' && !save.btwMedal)) {
        save.btwMedal = m;
      }
      writeSave(save);
      syncStatsToCloud(save, { distanceKm: freeRoamSim.stats.distanceKm, coinsEarned: btwCoins });
      void recordMatchAndLeaderboard({
        mode: 'bike_to_work',
        bike: freeRoamSim.player.bikeType,
        difficulty: selectedDifficulty,
        rank: null,
        laps: null,
        finishTime: null,
        score: btwCoins,
        deliveries: null,
        medal: m,
        coinsEarned: btwCoins,
        distanceKm: freeRoamSim.stats.distanceKm,
      });
      audio.setBgmTrack('none');
      audio.playFinish(arrivedOnTime);
      if (m === 'gold' || m === 'silver') audio.playCheer(0.5);
      phase = 'finished';
      hud.showBikeToWorkFinishModal(bikeToWorkSim, freeRoamSim.stats, btwCoins, isNewPb);
    },
  };

  const koplingCallbacks: KoplingCallbacks = {
    onCupSold: (rev, streak, busSurge) => {
      audio.playOrderDing();
      audio.playCoinEarned();
      hud.showToast(
        t(busSurge ? 'kopling_sold_surge_toast' : 'kopling_sold_toast', { rev, streak }),
        1.7
      );
    },
    onRestock: () => {
      audio.playInteract();
      hud.showToast(t('kopling_restock_toast'), 1.8);
    },
    onPatrolEscape: () => {
      audio.playCloseCall();
      hud.showToast(t('kopling_patrol_escape_toast'), 1.8);
    },
    onPatrolFine: (fine) => {
      audio.playHazardBump();
      hud.showToast(t('kopling_patrol_fine_toast', { fine }), 2.2);
    },
    onFinish: () => {
      if (!koplingSim || !freeRoamSim) return;
      releaseDesktopPointerLock();
      audio.updateRace(0, false, false, false, false, 0.016);
      audio.updateFreeRoamAmbience(false, false, false, false, 0, 0.016, false);
      const ownsKopling = isBikeUnlocked('kopling');
      const reward = koplingSim.getCoinsReward(ownsKopling);
      const koplingCoins = awardCoins(reward.total, true);
      const isNewPb = !save.koplingBestRevenue || koplingSim.revenue > save.koplingBestRevenue;
      if (isNewPb) save.koplingBestRevenue = koplingSim.revenue;
      if (!save.koplingBestCups || koplingSim.cupsSold > save.koplingBestCups) {
        save.koplingBestCups = koplingSim.cupsSold;
      }
      const m = koplingSim.getMedal();
      if (m === 'gold' || (m === 'silver' && save.koplingMedal !== 'gold') || (m === 'bronze' && !save.koplingMedal)) {
        save.koplingMedal = m;
      }
      writeSave(save);
      syncStatsToCloud(save, { distanceKm: freeRoamSim.stats.distanceKm, coinsEarned: koplingCoins });
      void recordMatchAndLeaderboard({
        mode: 'kopling',
        bike: 'kopling',
        difficulty: selectedDifficulty,
        rank: null,
        laps: null,
        finishTime: null,
        score: koplingSim.revenue,
        deliveries: koplingSim.cupsSold,
        medal: m,
        coinsEarned: koplingCoins,
        distanceKm: freeRoamSim.stats.distanceKm,
      });
      audio.setBgmTrack('none');
      audio.playFinish(m === 'gold' || m === 'silver');
      if (m === 'gold' || m === 'silver') audio.playCheer(0.55);
      phase = 'finished';
      hud.showKoplingFinishModal(
        koplingSim,
        freeRoamSim.stats,
        koplingCoins,
        reward.ownerBonus,
        isNewPb
      );
    },
  };

  const freeRoamEventCallbacks: FreeRoamEventCallbacks = {
    onEventToast: (msg, dur) => {
      hud.showToast(msg, dur ?? 3.2);
    },
    onAwardCoins: (coins) => {
      awardCoins(coins, false);
    },
    onStaminaBoost: (delta) => {
      if (freeRoamSim) {
        freeRoamSim.player.stamina = Math.min(1, freeRoamSim.player.stamina + delta);
      }
    },
    onPlaySfx: (kind) => {
      if (kind === 'alert') audio.playSegmentStart();
      else if (kind === 'interact') audio.playInteract();
      else if (kind === 'catch') audio.playOvertake();
      else if (kind === 'cat_meow') audio.playCatMeow();
      else if (kind === 'startle') audio.playHorn(true);
      else if (kind === 'win') audio.playMedal(true);
      else if (kind === 'fail') audio.playHazardBump();
    },
  };

  const freeRoamCallbacks: FreeRoamCallbacks = {
    onSpotFound: (spot, foundCount, total) => {
      audio.playOvertake();
      hud.showToast(
        t('toast_spot_found', { name: localizeSpotName(spot.id), count: foundCount, total }),
        2.2
      );
    },
    onAllSpotsFound: () => {
      audio.playCheer();
      hud.showToast(t('toast_all_spots'), 2.8);
    },
    onCoffeeBoost: (shopName) => {
      audio.playDrink();
      audio.playBoost();
      if (freeRoamSim?.onFoot) {
        freeRoamWalkerMesh?.triggerEmote('drink', 2.7);
      }
      hud.showToast(t('toast_coffee_boost', { shop: shopName }), 2.0);
    },
    onRampLaunch: () => {
      audio.playHop();
      hud.showToast(t('toast_ramp_alun'), 1.5);
    },
    onHop: () => {
      audio.playHop();
    },
    onLand: () => {
      audio.playLand();
    },
    onWheelieBonus: () => {
      audio.playCloseCall();
      hud.showToast(t('toast_wheelie'), 1.5);
    },
    onSkid: (pos) => {
      audio.playSkid();
      streetEvents.spawnSkidPuff(pos);
    },
    onBell: (reacted) => {
      if (freeRoamSim?.activeBoat) {
        audio.playBoatHorn();
      } else {
        audio.playBicycleBell();
      }
      if (gameMode === 'kopling' && koplingSim && freeRoamSim) {
        if (koplingSim.onBellRing(freeRoamSim.x, freeRoamSim.z)) {
          hud.showToast(t('kopling_bell_called_toast'), 1.8);
          return;
        }
      }
      if (
        gameMode === 'freeroam' &&
        !multiplayer.isConnected() &&
        freeRoamSim &&
        freeRoamEvents?.onPlayerBell(freeRoamSim, freeRoamEventCallbacks)
      ) {
        return;
      }
      if (multiplayer.isConnected() && freeRoamSim) {
        multiplayer.sendBell(freeRoamSim.x, freeRoamSim.z);
      }
      hud.showToast(t(reacted > 0 ? 'toast_bell_clear' : 'toast_bell'), 1.1);
    },
    onTrafficBump: (kind) => {
      audio.playHorn(kind === 'moto');
      audio.playBikeCrash();
      if (gameMode === 'courier' && courierSim && freeRoamSim) {
        courierSim.onTrafficBump(freeRoamSim.player.bikeType, courierCallbacks);
        return;
      }
      if (gameMode === 'bike_to_work' && bikeToWorkSim && freeRoamSim) {
        bikeToWorkSim.onTrafficBump(freeRoamSim.player.bikeType, bikeToWorkCallbacks);
        return;
      }
      hud.showToast(t(kind === 'moto' ? 'toast_bump_moto' : 'toast_bump_car'), 1.4);
    },
    onZoneChange: (zoneName) => {
      hud.showToast(localizeFreeRoamZone(zoneName), 1.8);
    },
    onDismount: () => {
      hud.setDismounted(true);
      hud.showToast(t('toast_dismount'), 2.0);
    },
    onMount: () => {
      hud.setDismounted(false);
      hud.showToast(t('toast_mount'), 1.2);
    },
    onTooFarFromBike: (distMeters) => {
      hud.showToast(t('toast_too_far_bike', { dist: distMeters }), 1.5);
    },
    onNearMiss: (kind, combo) => {
      audio.playCloseCall();
      audio.playHorn(kind !== 'car');
      if (gameMode === 'courier' && courierSim) {
        courierSim.onNearMiss();
      }
      if (combo >= 2) {
        const label =
          kind === 'emak'
            ? t('combo_emak')
            : kind === 'moto'
              ? t('toast_near_miss_moto').replace(/\s*\+Stamina$/i, '')
              : t('toast_near_miss_car').replace(/\s*\+Stamina$/i, '');
        hud.showToast(t('toast_near_miss_combo', { label, combo }), 1.5);
      } else {
        hud.showToast(
          t(kind === 'emak' ? 'toast_emak' : kind === 'moto' ? 'toast_near_miss_moto' : 'toast_near_miss_car'),
          1.5
        );
      }
    },
    onCombo: (label, count) => {
      hud.showToast(t('toast_combo', { count, label }), 1.4);
    },
    onSegmentStart: (seg) => {
      audio.playSegmentStart();
      hud.showToast(
        t('toast_seg_start', { name: localizeSegmentName(seg.id), sec: seg.goldSec }),
        2.2
      );
    },
    onSegmentFinish: (seg, timeSec, medal, isPb) => {
      audio.playMedal(medal === 'GOLD');
      if (medal) {
        awardCoins(medal === 'GOLD' ? 80 : medal === 'SILVER' ? 50 : 30);
      }
      const medalTag = medal ? ` · ${medal}` : '';
      const pbTag = isPb ? t('toast_new_pb') : '';
      hud.showToast(
        t('toast_seg_finish', {
          name: localizeSegmentName(seg.id),
          time: timeSec.toFixed(2),
          medal: medalTag,
          pb: pbTag,
        }),
        2.8
      );
    },
    onMissionStart: (mission) => {
      freeRoamEvents?.cancelSilent();
      audio.playSegmentStart();
      const loc = localizeMission(mission.id);
      hud.showToast(t('toast_mission_start', { desc: loc.desc, sec: mission.timeLimitSec }), 2.5);
    },
    onMissionComplete: (mission) => {
      audio.playMedal(true);
      awardCoins(45);
      const loc = localizeMission(mission.id);
      hud.showToast(t('toast_mission_done', { title: loc.title }), 2.6);
    },
    onMissionFail: (mission) => {
      audio.playHazardBump();
      const loc = localizeMission(mission.id);
      hud.showToast(t('toast_mission_fail', { title: loc.title }), 2.0);
    },
    onPhotoSnap: (source, label) => {
      audio.playCameraShutter();
      hud.triggerCameraFlash();
      if (gameMode === 'courier' && courierSim) {
        courierSim.onPhotoSnap();
      }
      hud.showToast(
        source === 'pose' ? t('toast_photo_pose', { label }) : t('toast_photo_cfd'),
        1.8
      );
    },
    onCatHit: () => {
      audio.playCatMeow();
      if (gameMode === 'courier' && courierSim && freeRoamSim) {
        courierSim.onCatHit(freeRoamSim.player.bikeType, courierCallbacks);
        return;
      }
      hud.showToast(t('toast_cat_gang'), 1.5);
    },
    onCatClear: () => {
      audio.playCloseCall();
      if (gameMode === 'courier' && courierSim) {
        courierSim.onCatClear();
      }
      hud.showToast(t('toast_cat_gang_clear'), 1.5);
    },
    onSpeedBumpHit: () => {
      audio.playSpeedBump();
      if (gameMode === 'courier' && courierSim && freeRoamSim) {
        courierSim.onSpeedBumpHit(freeRoamSim.player.bikeType, courierCallbacks);
        return;
      }
      if (gameMode === 'bike_to_work' && bikeToWorkSim) {
        bikeToWorkSim.onSpeedBumpHit(bikeToWorkCallbacks);
        return;
      }
      hud.showToast(t('toast_bump_gang'), 1.1);
    },
    onSpeedBumpClear: () => {
      audio.playCloseCall();
      if (gameMode === 'courier' && courierSim) {
        courierSim.onSpeedBumpClear();
      }
      hud.showToast(t('toast_bump_clear'), 1.4);
    },
    onBikeSwap: (newBike) => {
      audio.playInteract();
      selectedBike = newBike;
      unlockOrSelectBike(newBike);
      freeRoamPlayerMesh?.setBikeType(newBike);
      syncBikeCarouselUI(0);
      hud.updateGarageStats(newBike);
      hud.showToast(t('toast_bike_swap', { bike: localizeBikeLabel(newBike) }), 1.8);
    },
    onBikeRackLocked: () => {
      audio.playHazardBump();
      hud.showToast(t('toast_rack_locked'), 2.2);
    },
    onShopOrder: (shopName, item, kind) => {
      if (kind === 'food') {
        audio.playEat();
      } else {
        audio.playDrink();
      }
      const anim: 'eat' | 'drink' = kind === 'food' ? 'eat' : 'drink';
      if (freeRoamSim?.onFoot) {
        freeRoamWalkerMesh?.triggerEmote(anim, 2.8);
      } else {
        freeRoamPlayerMesh?.triggerShopAction(anim, 2.8);
      }
      hud.showToast(t('toast_shop_order', { item, shop: shopName }), 2.4);
    },
    onLogHit: () => {
      audio.playSpeedBump();
      hud.showToast(t('toast_log_hit'), 1.2);
    },
    onLogClear: () => {
      audio.playCloseCall();
      hud.showToast(t('toast_log_clear'), 1.4);
    },
    onWildlifeHit: (animalName) => {
      audio.playHazardBump();
      hud.showToast(t('toast_wild_hit', { animal: animalName }), 1.5);
    },
    onWildlifeClear: (animalName) => {
      audio.playCloseCall();
      hud.showToast(t('toast_wild_clear', { animal: animalName }), 1.5);
    },
    onWaterSplash: (isMud) => {
      audio.playSplash();
      if (gameMode === 'bike_to_work' && bikeToWorkSim && freeRoamSim) {
        bikeToWorkSim.onWaterSplash(freeRoamSim.player.bikeType, bikeToWorkCallbacks);
        return;
      }
      hud.showToast(t(isMud ? 'toast_splash_mud' : 'toast_splash_river'), 1.3);
    },
    onOpenTicketBooth: () => {
      audio.playInteract();
      openTicketModal();
    },
    onNeedBoatTicket: () => {
      audio.playHazardBump();
      hud.showToast(t('toast_need_ticket'), 2.6);
    },
    onBoardBoat: (kind) => {
      freeRoamEvents?.cancelSilent();
      audio.playBoatHorn();
      hud.setDismounted(false);
      const msg =
        kind === 'banana'
          ? t('toast_board_banana')
          : kind === 'kapal'
            ? t('toast_board_kapal')
            : t('toast_board_speed', { boat: localizeBoatLabel(kind) });
      hud.showToast(msg, 2.8);
    },
    onLeaveBoat: () => {
      audio.updateBoatAmbience(false, 0);
      audio.playInteract();
      hud.setDismounted(true);
      hud.showToast(t('toast_leave_boat'), 2.2);
    },
    onCrash: () => {
      audio.playBikeCrash();
      audio.playSkid();
      if (gameMode === 'bike_to_work' && bikeToWorkSim) {
        bikeToWorkSim.noFallClean = false;
      }
      hud.setDismounted(true);
      hud.showToast(t('toast_crash_fall'), 2.8);
    },
    onBikeLifted: () => {
      audio.playInteract();
    },
    onEasterEggSpot: (kind, _label, foundCount, total, firstTime) => {
      audio.playEasterEggSound(kind);
      const action =
        kind === 'bigfoot'
          ? t('easter_act_bigfoot')
          : kind === 'pocong'
            ? t('easter_act_pocong')
            : t('easter_act_kunti');
      const tag = firstTime
        ? t('easter_tag_first', { count: foundCount, total })
        : t('easter_tag_repeat');
      hud.showToast(
        t('toast_easter_egg', {
          tag,
          label: localizeEasterEggLabel(kind),
          action,
        }),
        3.0
      );
    },
    onKuntilanakHit: () => {
      triggerKuntilanakScare();
    },
    onTelolet: () => {
      audio.playTelolet();
      hud.showToast(t('toast_telolet'), 2.2);
    },
    onTrafficHorn: () => {
      audio.playCarHornShort();
    },
    onClubRaceStart: (kind: ClubRaceKind, laps: number, rivalsCount: number) => {
      freeRoamEvents?.cancelSilent();
      audio.playSegmentStart();
      hud.showToast(
        t('toast_club_start', {
          club: t(kind === 'bekasi_loop' ? 'club_bekasi_short' : 'club_gravel_short'),
          laps,
          rivals: rivalsCount,
        }),
        2.5
      );
    },
    onClubRaceCountdown: (countText: string | null) => {
      hud.setCountdownText(countText);
      if (countText === '3') audio.playCountdownTrack();
    },
    onClubRaceLap: (lap: number, totalLaps: number) => {
      audio.playLapBell();
      hud.showToast(t('toast_club_lap', { lap, total: totalLaps }), 2.0);
    },
    onClubRaceFinish: (kind: ClubRaceKind, rank: number, total: number, timeSec: number, isPb: boolean) => {
      audio.playFinish(rank <= 3);
      if (rank <= 3 && freeRoamSim) {
        streetEvents.spawnConfetti(new THREE.Vector3(freeRoamSim.x, freeRoamSim.y + 0.5, freeRoamSim.z));
      }
      const baseCoins = kind === 'gravel_loop'
        ? (rank === 1 ? 250 : rank === 2 ? 150 : rank === 3 ? 90 : 45)
        : (rank === 1 ? 200 : rank === 2 ? 120 : rank === 3 ? 75 : 35);
      const clubCoins = awardCoins(baseCoins);
      syncStatsToCloud(save, { distanceKm: freeRoamSim?.stats.distanceKm ?? 0, coinsEarned: clubCoins });
      void recordMatchAndLeaderboard({
        mode: 'freeroam',
        bike: freeRoamSim?.player.bikeType ?? selectedBike,
        rank,
        laps: kind === 'gravel_loop' ? 2 : 1,
        finishTime: timeSec,
        score: null,
        deliveries: null,
        medal: null,
        coinsEarned: clubCoins,
        distanceKm: freeRoamSim?.stats.distanceKm ?? 0,
      });
      hud.showToast(
        t('toast_club_finish', {
          club: t(kind === 'bekasi_loop' ? 'club_bekasi_short' : 'club_gravel_short'),
          rank,
          total,
          time: timeSec.toFixed(1),
          pb: isPb ? t('toast_new_pb') : '',
        }),
        3.2
      );
    },
    onClubRaceCancel: () => {
      hud.showToast(t('toast_club_cancel'), 1.8);
    },
  };

  const coastalCallbacks: CoastalCallbacks = {
    onHop: () => audio.playHop(),
    onLand: () => audio.playLand(),
    onSkid: () => audio.playSkid(),
    onLogClear: () => {
      audio.playCloseCall();
      hud.showToast(t('toast_log_clear'), 1.3);
    },
    onLogHit: () => {
      audio.playSpeedBump();
      hud.showToast(t('toast_log_hit'), 1.2);
    },
    onWildlifeDodge: (kind) => {
      audio.playCloseCall();
      const label = localizeWildlifeLabel(kind === 'dog' ? 'anjing' : kind === 'chicken' ? 'ayam' : 'babi');
      hud.showToast(t('toast_wild_clear', { animal: label }), 1.4);
    },
    onWildlifeHit: (kind) => {
      audio.playHazardBump();
      audio.playAnimalSound(kind, 0.9);
      const label = localizeWildlifeLabel(kind === 'dog' ? 'anjing' : kind === 'chicken' ? 'ayam' : 'babi');
      hud.showToast(t('toast_wild_hit', { animal: label }), 1.5);
    },
    onCrocNear: () => {
      audio.playAnimalSound('alligator', 0.8);
    },
    onPhotoSnap: () => {
      audio.playCameraShutter();
      hud.triggerCameraFlash();
      coastalWorld?.triggerPhotoFlash();
      hud.showToast(t('coastal_photo_toast'), 1.8);
    },
    onWaterSplash: () => {
      audio.playSplash();
      hud.showToast(t('coastal_ford_splash'), 1.2);
    },
    onBell: () => audio.playBicycleBell(),
    onSectorChange: (labelKey) => {
      hud.showToast(t(labelKey as Parameters<typeof t>[0]), 1.6);
    },
    onOvertake: (newRank) => {
      audio.playOvertake();
      hud.showToast(t('toast_overtake_race', { rank: newRank }), 1.2);
    },
    onLapComplete: (newLap, totalLaps) => {
      audio.playSegmentStart();
      hud.showToast(t('hud_lap', { lap: newLap, total: totalLaps }), 1.6);
    },
    onFinish: (playerRank, finishTime) => {
      if (!coastalSim || !coastalPlayer) return;
      releaseDesktopPointerLock();
      const baseCoins = playerRank === 1 ? 150 : playerRank === 2 ? 110 : playerRank === 3 ? 85 : 50;
      const isNewPb = save.gravelBestTime == null || finishTime < save.gravelBestTime;
      const coinsEarned = awardCoins(baseCoins + (isNewPb ? 20 : 0), true);
      if (isNewPb) save.gravelBestTime = finishTime;
      if (save.gravelBestRank == null || playerRank < save.gravelBestRank) save.gravelBestRank = playerRank;
      if (playerRank === 1) save.gravelWins = (save.gravelWins ?? 0) + 1;
      writeSave(save);
      syncStatsToCloud(save, { distanceKm: coastalSim.stats.distanceKm, coinsEarned });
      void recordMatchAndLeaderboard({
        mode: 'coastal_gravel',
        bike: selectedBike,
        difficulty: selectedDifficulty,
        rank: playerRank,
        laps: coastalSim.totalLaps,
        finishTime,
        score: null,
        deliveries: null,
        medal: null,
        coinsEarned,
        distanceKm: coastalSim.stats.distanceKm,
      });
      audio.setBgmTrack('none');
      audio.playFinish(playerRank <= 3);
      if (playerRank <= 3) audio.playCheer(0.6);
      phase = 'finished';
      finishModalTimer = window.setTimeout(() => {
        finishModalTimer = null;
        if (phase !== 'finished' || !coastalPlayer || !coastalSim) return;
        hud.showCoastalFinishModal(coastalRacers, coastalPlayer, coastalSim.stats, coinsEarned, isNewPb);
      }, 900);
    },
  };

  const downhillCallbacks: DownhillCallbacks = {
    onHop: () => audio.playHop(),
    onLand: () => audio.playLand(),
    onCleanLanding: (airtimeSec) => {
      dhCheerPulse = 1.6;
      audio.playCleanLanding();
      hud.showToast(t('toast_dh_clean', { sec: airtimeSec.toFixed(1) }), 1.5);
    },
    onWhipStart: () => {
      audio.playWhipSwoosh();
    },
    onWhipTrick: () => {
      dhCheerPulse = 1.8;
      audio.playCloseCall();
      awardCoins(25);
      hud.showToast(t('toast_whip_clean'), 1.8);
    },
    onProLine: () => {
      audio.playOvertake();
      awardCoins(20);
      hud.showToast(t('toast_pro_line'), 1.6);
    },
    onHardCrash: () => {
      audio.playBikeCrash();
      audio.playRockClatter();
      hud.showToast(t('toast_dh_hard_crash'), 1.7);
    },
    onMudSplatter: (intensity) => {
      hud.updateMudSplatter(intensity);
    },
    onHardLanding: () => {
      audio.playHardLanding();
      hud.showToast(t('toast_dh_hard'), 1.3);
    },
    onSkid: () => audio.playSkid(),
    onLogClear: () => {
      audio.playCloseCall();
      hud.showToast(t('toast_dh_log_clear'), 1.4);
    },
    onLogHit: () => {
      audio.playHazardBump();
      hud.showToast(t('toast_dh_log_hit'), 1.4);
    },
    onRockHit: () => {
      audio.playRockClatter();
      audio.playHazardBump();
      hud.showToast(t('toast_dh_rock_hit'), 1.4);
    },
    onWildlifeDodge: (kind) => {
      audio.playCloseCall();
      const label =
        kind === 'pig' ? t('wild_dh_pig') : kind === 'dog' ? t('wild_dh_dog') : t('wild_dh_chicken');
      hud.showToast(t('toast_dh_wild_dodge', { animal: label }), 1.4);
    },
    onWildlifeHit: (kind) => {
      audio.playHazardBump();
      audio.playAnimalSound(kind, 1.0, true);
      const label =
        kind === 'pig' ? t('wild_dh_pig') : kind === 'dog' ? t('wild_dh_dog') : t('wild_dh_chicken');
      hud.showToast(t('toast_dh_wild_hit', { animal: label }), 1.4);
    },
    onPhotoSnap: () => {
      audio.playCameraShutter();
      hud.triggerCameraFlash();
      hud.showToast(t('toast_dh_photo'), 1.5);
    },
    onWaterSplash: (isMud) => {
      audio.playSplash();
      hud.showToast(t(isMud ? 'toast_dh_mud' : 'toast_dh_stream'), 1.2);
    },
    onBell: () => audio.playBicycleBell(),
    onCheckpoint: (sectorIdx, _splitSec, deltaSec) => {
      audio.playOvertake();
      const deltaStr =
        deltaSec === null
          ? ''
          : deltaSec <= 0
            ? ` · ${deltaSec.toFixed(1)}s`
            : ` · +${deltaSec.toFixed(1)}s`;
      hud.showToast(t('toast_dh_checkpoint', { idx: sectorIdx, delta: deltaStr }), 2.0);
    },
    onSectorChange: (label) => {
      const idx = ['BASECAMP', 'HUTAN PINUS', 'GERBANG BATU', 'PUNGGUNGAN', 'SPRINT LEMBAH'].findIndex(
        (k) => label.toUpperCase().includes(k)
      );
      hud.showToast(idx >= 0 ? localizeDownhillSectorLabel(idx) : label, 2.0);
    },
    onFlowCombo: (label, count) =>
      hud.showToast(t('toast_dh_flow', { count, label: localizeFlowLabel(label) }), 1.4),
    onCliffRespawn: () => {
      audio.playBikeCrash();
      hud.showToast(t('toast_dh_cliff'), 1.6);
    },
    onOvertake: (newRank) => {
      audio.playOvertake();
      hud.showToast(t('toast_dh_overtake', { rank: newRank }), 1.2);
    },
    onFinish: (playerRank, finishTime, medal) => {
      audio.setBgmTrack('none');
      audio.playFinish(playerRank <= 3);
      if (playerRank <= 3) audio.playCheer(0.6);
      dhGhostRec.saveIfBest('tibatiba_ghost_downhill_v1', finishTime, selectedBike);
      const dhCoins = awardCoins(medal === 'gold' ? 220 : medal === 'silver' ? 140 : medal === 'bronze' ? 90 : 50, true);
      const isNewPb = !save.downhillBestTime || finishTime < save.downhillBestTime;
      if (isNewPb) {
        save.downhillBestTime = finishTime;
        if (downhillSim) save.downhillBestSplits = [...downhillSim.splitTimes];
        if (medal) save.downhillMedal = medal;
        writeSave(save);
      }
      syncStatsToCloud(save, { distanceKm: downhillSim?.stats.distanceKm ?? 0, coinsEarned: dhCoins });
      void recordMatchAndLeaderboard({
        mode: 'downhill',
        bike: selectedBike,
        difficulty: selectedDifficulty,
        rank: playerRank,
        laps: 1,
        finishTime,
        score: null,
        deliveries: null,
        medal,
        coinsEarned: dhCoins,
        distanceKm: downhillSim?.stats.distanceKm ?? 0,
      });
      releaseDesktopPointerLock();
      phase = 'finished';
      finishModalTimer = window.setTimeout(() => {
        finishModalTimer = null;
        if (phase === 'finished' && downhillSim && downhillPlayer) {
          hud.showDownhillFinishModal(
            downhillRacers,
            downhillPlayer,
            downhillSim,
            save.downhillBestTime ?? null,
            isNewPb
          );
        }
      }, 1100);
    },
  };

  let prevTime = performance.now();
  let elapsed = 0;
  const raceBellCooldowns = new Map<number, number>();
  const dhBellCooldowns = new Map<number, number>();
  const roamBellCooldowns = new Map<number, number>();
  const tickCooldownMap = (map: Map<number, number>, dt: number): void => {
    for (const [id, rem] of map.entries()) {
      const next = rem - dt;
      if (next <= 0) map.delete(id);
      else map.set(id, next);
    }
  };
  const roamPosTmp = new THREE.Vector3();
  const bikePosTmp = new THREE.Vector3();
  const roamFwdTmp = new THREE.Vector3();
  const roamRightTmp = new THREE.Vector3();
  const worldUpVec = new THREE.Vector3(0, 1, 0);

  const roamLookTmp = new THREE.Vector3();
  const orbitPivotTmp = new THREE.Vector3();
  const updatePlayerNightLight = (
    origin: THREE.Vector3,
    fwd: THREE.Vector3,
    active: boolean,
    pitchSlope = 0,
    scale = 1
  ): void => {
    const nl = weather.currentNightLevel;
    const el = weather.currentEveningLevel;
    const headI = Math.min(28, nl * 28 + el * 7) * scale;
    const fillI = Math.min(4.8, nl * 4.8 + el * 1.1) * scale;
    if (!active || headI < 0.05) {
      playerHeadlight.intensity = 0;
      playerNightFill.intensity = 0;
      return;
    }
    playerHeadlight.intensity = headI;
    playerHeadlight.position.set(origin.x + fwd.x * 0.45, origin.y + 1.25, origin.z + fwd.z * 0.45);
    playerHeadlightTarget.position.set(
      origin.x + fwd.x * 16.0,
      origin.y + 0.05 + pitchSlope * 16.0,
      origin.z + fwd.z * 16.0
    );
    playerHeadlightTarget.updateMatrixWorld();

    playerNightFill.intensity = fillI;
    playerNightFill.position.set(origin.x + fwd.x * 1.8, origin.y + 1.9, origin.z + fwd.z * 1.8);
  };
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
    if (snapCameraNextFrame || camPos.distanceToSquared(desiredCamPos) > 1600) {
      camPos.copy(desiredCamPos);
      camTarget.copy(desiredTarget);
      snapCameraNextFrame = false;
    } else {
      camPos.lerp(desiredCamPos, 1 - Math.exp(-posRate * dt));
      camTarget.lerp(desiredTarget, 1 - Math.exp(-tgtRate * dt));
    }
    camera.position.copy(camPos);
    camera.lookAt(camTarget);
    camera.rotateZ(-lean * 0.16 * (1 - orbitBlend));
  };

  const animate = (now: number): void => {
    requestAnimationFrame(animate);
    const dt = Math.min(0.05, Math.max(0.001, (now - prevTime) * 0.001));
    prevTime = now;

    if (phase === 'paused') {
      renderer.shadowMap.autoUpdate = false;
      if (gameMode === 'freeroam' && multiplayer.isConnected()) {
        multiplayer.sendLocalState(buildLocalPacket());
        updateRemoteRiders(dt);
      }
      audio.updateRace(0, false, false, false, false, dt);
      audio.updateFreeRoamAmbience(false, false, false, false, 0, dt, false);
      renderScene();
      return;
    }

    const wantAutoShadow = GRAPHICS_QUALITY_CONFIG[qualityPreset].shadowsEnabled;
    if (renderer.shadowMap.autoUpdate !== wantAutoShadow) {
      renderer.shadowMap.autoUpdate = wantAutoShadow;
    }

    elapsed += dt;

    if (phase === 'shop_garage' && garageWorld) {
      sun.castShadow = false;
      scene.environmentIntensity = 0.35;
      garageWorld.update(dt);
      const clampedPitch = THREE.MathUtils.clamp(camOrbitPitch, 0.02, 0.55);
      const horiz = Math.cos(clampedPitch) * shopCamDist;
      desiredTarget.copy(shopCamTarget);
      desiredCamPos.set(
        shopCamTarget.x + Math.sin(camOrbitYaw) * horiz,
        shopCamTarget.y + Math.sin(clampedPitch) * shopCamDist,
        shopCamTarget.z + Math.cos(camOrbitYaw) * horiz
      );
      if (snapCameraNextFrame) {
        camPos.copy(desiredCamPos);
        camTarget.copy(desiredTarget);
        snapCameraNextFrame = false;
      } else {
        const rate = camDragActive ? 18 : 8;
        camPos.lerp(desiredCamPos, 1 - Math.exp(-rate * dt));
        camTarget.lerp(desiredTarget, 1 - Math.exp(-rate * dt));
      }
      camera.position.copy(camPos);
      camera.lookAt(camTarget);
      renderScene();
      return;
    }

    city.skyMat.uniforms.uTime.value = elapsed;
    weather.update(dt, camera.position);
    if (weather.stepAtmosphere(dt, getAtmosphereTargets())) {
      syncWorldAtmosphereLevels(weather.currentNightLevel, weather.currentEveningLevel);
    }

    const activeSpeedKmh =
      (gameMode === 'freeroam' ||
        gameMode === 'courier' ||
        gameMode === 'bike_to_work' ||
        gameMode === 'kopling') &&
      freeRoamSim
        ? Math.abs(freeRoamSim.player.speed) * 3.6
        : gameMode === 'downhill' && downhillPlayer
          ? Math.abs(downhillPlayer.speed) * 3.6
          : gameMode === 'coastal_gravel' && coastalPlayer
            ? Math.abs(coastalPlayer.speed) * 3.6
            : Math.abs(player.speed) * 3.6;
    const speedRatio =
      phase === 'racing' ? THREE.MathUtils.clamp((activeSpeedKmh - 28) / 34, 0, 1) : 0;
    const qCfg = GRAPHICS_QUALITY_CONFIG[qualityPreset];
    const windStrength =
      (gameMode === 'coastal_gravel' && coastalSim
        ? 1.0 + Math.abs(coastalSim.currentWindSpeedKmh) / 22 + weather.currentWetness * 0.65
        : 1.0 + weather.currentWetness * 0.75) * qCfg.windScale;
    updateWorldShaderUniforms({
      time: elapsed,
      windStrength,
      wetness: weather.currentWetness,
      cloudCover: weather.currentCloudCover,
      night: weather.currentNightLevel,
      evening: weather.currentEveningLevel,
      skyTint: weather.currentHemiColor,
      speedRatio: qCfg.speedBlur ? speedRatio : 0,
    });
    if (scene.environment) {
      scene.environmentIntensity =
        THREE.MathUtils.clamp(
          0.56 - weather.currentNightLevel * 0.40 - weather.currentEveningLevel * 0.14 - weather.currentWetness * 0.08,
          0.14,
          0.62
        ) * qCfg.iblScale;
    }

    if (
      (gameMode === 'freeroam' ||
        gameMode === 'courier' ||
        gameMode === 'bike_to_work' ||
        gameMode === 'kopling') &&
      freeRoamWorld &&
      freeRoamSim &&
      freeRoamPlayerMesh
    ) {
      if (phase === 'garage') {
        garageBikePosTmp.set(-10.1, 0.22, 42);
      } else {
        roamPosTmp.set(freeRoamSim.x, freeRoamSim.y, freeRoamSim.z);
      }
      freeRoamWorld.update(
        dt,
        elapsed,
        camera.position.x,
        camera.position.z,
        cullDist,
        phase === 'garage' ? garageBikePosTmp : roamPosTmp,
        freeRoamCallbacks.onTrafficHorn,
        phase === 'garage' ? garageBikePosTmp : undefined
      );
      streetEvents.updateParticles(dt);

      if (phase === 'countdown') {
        countdownTimer -= dt;
        const sec = Math.ceil(countdownTimer);
        if (sec < lastBeep && sec >= 1 && sec <= 3) {
          if (sec === 3) {
            audio.playCountdownTrack();
          }
          lastBeep = sec;
          hud.setCountdownText(String(sec));
        }
        if (gameMode === 'courier' && courierSim) {
          courierSim.updateVisuals(dt, elapsed);
          hud.updateCourier(freeRoamSim, courierSim, dt);
        } else if (gameMode === 'bike_to_work' && bikeToWorkSim) {
          bikeToWorkSim.updateVisuals(dt, elapsed);
          hud.updateBikeToWork(freeRoamSim, bikeToWorkSim, dt);
        } else if (gameMode === 'kopling' && koplingSim) {
          koplingSim.updateVisuals(dt, elapsed);
          hud.updateKopling(freeRoamSim, koplingSim, dt);
        }
        if (countdownTimer <= 0) {
          phase = 'racing';
          hud.setCountdownText(t('countdown_go'));
          audio.setBgmTrack(getGameplayBgmTrack(), true);
          setTimeout(() => hud.setCountdownText(null), 650);
        }
      } else if (phase === 'racing') {
        if (gameMode === 'freeroam') {
          let clockSec: number;
          if (multiplayer.isConnected()) {
            clockSec = (Date.now() / 1000) % (FREEROAM_PHASE_SEC * TIME_OF_DAY_ORDER.length);
          } else {
            freeRoamClockSec = (freeRoamClockSec + dt) % (FREEROAM_PHASE_SEC * TIME_OF_DAY_ORDER.length);
            clockSec = freeRoamClockSec;
          }
          const phaseFloat = clockSec / FREEROAM_PHASE_SEC;
          const idx = Math.floor(phaseFloat) % TIME_OF_DAY_ORDER.length;
          const phaseFrac = phaseFloat - Math.floor(phaseFloat);
          const nextIdx = (idx + 1) % TIME_OF_DAY_ORDER.length;
          const nextTod = TIME_OF_DAY_ORDER[idx];
          if (nextTod !== timeOfDay) {
            timeOfDay = nextTod;
            freeRoamWorld.setTimeOfDayDiscrete(timeOfDay);
            hud.setTimeOfDay(timeOfDay);
            hud.showToast(getTimeOfDayToast(timeOfDay), 2.0);
          }
          if (!weather.isTransitioning) {
            const blendT = THREE.MathUtils.clamp((phaseFrac - 44 / 60) / (16 / 60), 0, 1);
            weather.applyContinuousBlend(
              weather.mode,
              TIME_OF_DAY_ORDER[idx],
              TIME_OF_DAY_ORDER[nextIdx],
              blendT,
              getAtmosphereTargets()
            );
            syncWorldAtmosphereLevels(weather.currentNightLevel, weather.currentEveningLevel);
          }
        }
        const roamInput = ticketModalOpen
          ? { steer: 0, pedal: false, brake: false, sprint: false, hop: false, wheelie: false, bell: false }
          : input.sample();
        freeRoamSim.step(roamInput, freeRoamWorld, freeRoamCallbacks, dt, weather.mode === 'gerimis');
        if (
          !freeRoamSim.onFoot &&
          freeRoamWorld.knockdownNearbyNpcs(
            freeRoamSim.x,
            freeRoamSim.z,
            freeRoamSim.yaw,
            freeRoamSim.player.speed,
            freeRoamSim.player.hopY,
            freeRoamSim.onFlyover
          )
        ) {
          freeRoamSim.player.speed *= 0.82;
          freeRoamSim.player.wobbleTimer = Math.max(freeRoamSim.player.wobbleTimer, 0.24);
          audio.playHazardBump();
        }
        if (gameMode === 'freeroam' && freeRoamEvents) {
          if (multiplayer.isConnected()) {
            freeRoamEvents.cancelSilent();
          } else {
            const allowEvents =
              !freeRoamSim.courierMode &&
              !freeRoamSim.activeClubRace &&
              !freeRoamSim.activeMission &&
              !freeRoamSim.activeSegment &&
              !freeRoamSim.activeBoat;
            freeRoamEvents.step(dt, elapsed, freeRoamSim, freeRoamWorld, allowEvents, freeRoamEventCallbacks);
          }
        }
        if (gameMode === 'courier' && courierSim) {
          courierSim.step(
            freeRoamSim.x,
            freeRoamSim.z,
            freeRoamSim.onFlyover,
            freeRoamSim.player.bikeType,
            dt,
            elapsed,
            courierCallbacks,
            freeRoamSim.player.hopY
          );
        } else if (gameMode === 'bike_to_work' && bikeToWorkSim) {
          const res = bikeToWorkSim.step(
            freeRoamSim.x,
            freeRoamSim.z,
            Math.abs(freeRoamSim.player.speed),
            freeRoamSim.player.hopY,
            freeRoamSim.player.stamina,
            freeRoamSim.player.sprinting,
            freeRoamSim.onFlyover,
            freeRoamSim.player.bikeType,
            dt,
            elapsed,
            bikeToWorkCallbacks
          );
          if (res.staminaBoost > 0) {
            freeRoamSim.player.stamina = Math.min(1, freeRoamSim.player.stamina + res.staminaBoost);
          }
        } else if (gameMode === 'kopling' && koplingSim) {
          const kCol = koplingSim.step(
            freeRoamSim.x,
            freeRoamSim.z,
            Math.abs(freeRoamSim.player.speed),
            freeRoamSim.onFlyover,
            weather.mode,
            freeRoamWorld,
            dt,
            elapsed,
            koplingCallbacks,
            freeRoamSim.player.hopY
          );
          if (kCol.pushX !== 0 || kCol.pushZ !== 0) {
            freeRoamSim.x += kCol.pushX;
            freeRoamSim.z += kCol.pushZ;
            freeRoamSim.clampAfterExternalPush(freeRoamWorld);
            if (kCol.bumped) {
              freeRoamSim.player.speed *= 0.55;
              freeRoamSim.player.wobbleTimer = 0.45;
              audio.playHazardBump();
            }
          }
        }
        tickCooldownMap(roamBellCooldowns, dt);
        for (const w of freeRoamWorld.wildlife) {
          const d = Math.hypot(freeRoamSim.x - w.x, freeRoamSim.z - w.z);
          if (w.kind === 'buaya' && d < 20) {
            audio.playAnimalSound('alligator', Math.max(0.35, 1 - d / 20));
          } else if (w.kind === 'babi' && d < 15) {
            audio.playAnimalSound('pig', Math.max(0.35, 1 - d / 15));
          } else if (w.kind === 'anjing' && d < 15) {
            audio.playAnimalSound('dog', Math.max(0.35, 1 - d / 15));
          } else if (w.kind === 'kucing' && d < 14) {
            audio.playAnimalSound('cat', Math.max(0.35, 1 - d / 14));
          } else if (w.kind === 'ayam' && d < 15) {
            audio.playAnimalSound('chicken', Math.max(0.35, 1 - d / 15));
          }
        }
        for (const cat of freeRoamWorld.gangCats) {
          const d = Math.hypot(freeRoamSim.x - cat.x, freeRoamSim.z - cat.z);
          if (d < 14) {
            audio.playAnimalSound('cat', Math.max(0.4, 1 - d / 14));
          }
        }
        for (let i = 0; i < freeRoamWorld.roamingPleton.length; i++) {
          const rider = freeRoamWorld.roamingPleton[i];
          const d = Math.hypot(freeRoamSim.x - rider.x, freeRoamSim.z - rider.z);
          if (d < 9.5 && !roamBellCooldowns.has(i)) {
            roamBellCooldowns.set(i, 7.5);
            audio.playNearbyCyclistBell(Math.max(0.4, 1 - d / 9.5));
          }
        }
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
        const nearShops =
          Math.hypot(freeRoamSim.x - 140, freeRoamSim.z - 50) < 90 ||
          Math.hypot(freeRoamSim.x + 140, freeRoamSim.z - 130) < 60;
        audio.updateFreeRoamAmbience(
          nearLrt,
          nearWater,
          inKampung,
          inForest,
          onGravelSpeed,
          dt,
          true,
          nearShops,
          freeRoamSim.player.coasting,
          Math.abs(freeRoamSim.player.speed)
        );
        audio.updateBoatAmbience(
          phase === 'racing' && freeRoamSim.activeBoat !== null,
          freeRoamSim.player.speed
        );
        if (onlineDuel && !onlineDuel.finished) {
          onlineDuel.elapsedSec += dt;
          if (Math.hypot(freeRoamSim.x - onlineDuel.targetX, freeRoamSim.z - onlineDuel.targetZ) < 16) {
            onlineDuel.finished = true;
            const winSec = onlineDuel.elapsedSec;
            multiplayer.sendDuelFinish(winSec);
            awardCoins(100);
            audio.playFinish(true);
            hud.showToast(t('toast_duel_win', { name: getActiveRiderNickname(), sec: winSec.toFixed(1) }), 3.0);
            onlineDuel = null;
          }
        }
        if (gameMode === 'courier' && courierSim) {
          hud.updateCourier(freeRoamSim, courierSim, dt);
        } else if (gameMode === 'bike_to_work' && bikeToWorkSim) {
          hud.updateBikeToWork(freeRoamSim, bikeToWorkSim, dt);
        } else if (gameMode === 'kopling' && koplingSim) {
          hud.updateKopling(freeRoamSim, koplingSim, dt);
        } else {
          hud.updateFreeRoam(
            freeRoamSim,
            freeRoamWorld,
            dt,
            onlineDuel,
            gameMode === 'freeroam' && !multiplayer.isConnected() ? freeRoamEvents : null
          );
        }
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

      freeRoamPlayerMesh.setBikeFallAngle(freeRoamSim.bikeFallAngle);
      if (phase === 'garage') {
        roamFwdTmp.set(0, 0, -1);
        roamRightTmp.set(1, 0, 0);
        freeRoamWorld.hidePlayerBoat();
        freeRoamPlayerMesh.setBikeFallAngle(0);
        freeRoamPlayerMesh.setCrashProgress(0);
        freeRoamPlayerMesh.setLiftProgress(0);
        freeRoamPlayerMesh.setMountBlend(0);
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
      } else if (freeRoamSim.mountState === 'crashing') {
        freeRoamWorld.hidePlayerBoat();
        freeRoamPlayerMesh.setCrashProgress(freeRoamSim.crashProgress);
        freeRoamPlayerMesh.setLiftProgress(0);
        freeRoamPlayerMesh.setMountBlend(0);
        freeRoamPlayerMesh.setRiderVisible(true);
        if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
        bikePosTmp.set(freeRoamSim.bikeX, freeRoamSim.bikeY, freeRoamSim.bikeZ);
        freeRoamPlayerMesh.updateWorld(
          freeRoamSim.player,
          bikePosTmp,
          freeRoamSim.bikeYaw,
          0
        );
      } else if (freeRoamSim.mountState === 'lifting') {
        freeRoamWorld.hidePlayerBoat();
        freeRoamPlayerMesh.setCrashProgress(0);
        freeRoamPlayerMesh.setLiftProgress(freeRoamSim.liftProgress);
        freeRoamPlayerMesh.setMountBlend(0);
        freeRoamPlayerMesh.setRiderVisible(true);
        if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
        bikePosTmp.set(freeRoamSim.bikeX, freeRoamSim.bikeY, freeRoamSim.bikeZ);
        freeRoamPlayerMesh.updateWorld(
          freeRoamSim.player,
          bikePosTmp,
          freeRoamSim.bikeYaw,
          0
        );
      } else if (
        freeRoamSim.mountState === 'dismounting' ||
        freeRoamSim.mountState === 'mounting'
      ) {
        freeRoamWorld.hidePlayerBoat();
        freeRoamPlayerMesh.setCrashProgress(0);
        freeRoamPlayerMesh.setLiftProgress(0);
        const blend =
          freeRoamSim.mountState === 'dismounting'
            ? freeRoamSim.mountProgress
            : 1 - freeRoamSim.mountProgress;
        freeRoamPlayerMesh.setMountBlend(blend);
        freeRoamPlayerMesh.setRiderVisible(true);
        if (freeRoamWalkerMesh) freeRoamWalkerMesh.root.visible = false;
        bikePosTmp.set(freeRoamSim.bikeX, freeRoamSim.bikeY, freeRoamSim.bikeZ);
        freeRoamPlayerMesh.updateWorld(
          freeRoamSim.player,
          bikePosTmp,
          freeRoamSim.bikeYaw,
          freeRoamSim.pitchSlope
        );
      } else if (freeRoamSim.activeBoat) {
        freeRoamPlayerMesh.setCrashProgress(0);
        freeRoamPlayerMesh.setLiftProgress(0);
        freeRoamPlayerMesh.setMountBlend(0);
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
        freeRoamPlayerMesh.setCrashProgress(0);
        freeRoamPlayerMesh.setLiftProgress(0);
        freeRoamPlayerMesh.setMountBlend(0);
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
          freeRoamSim.poseTimer > 0,
          freeRoamSim.player.sprinting
        );
      } else {
        freeRoamWorld.hidePlayerBoat();
        freeRoamPlayerMesh.setCrashProgress(0);
        freeRoamPlayerMesh.setLiftProgress(0);
        freeRoamPlayerMesh.setMountBlend(0);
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
      updatePlayerNightLight(
        phase === 'garage' ? garageBikePosTmp : roamPosTmp,
        roamFwdTmp,
        true,
        phase === 'garage' ? 0 : freeRoamSim.pitchSlope,
        freeRoamSim.onFoot && phase !== 'garage' ? 0.5 : 1.0
      );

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
        if (snapCameraNextFrame || camPos.distanceToSquared(desiredCamPos) > 1600) {
          camPos.copy(desiredCamPos);
          camTarget.copy(desiredTarget);
          snapCameraNextFrame = false;
        } else {
          camPos.lerp(desiredCamPos, 1 - Math.exp(-7 * dt));
          camTarget.lerp(desiredTarget, 1 - Math.exp(-8 * dt));
        }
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

      const shadowFocus = phase === 'garage' ? garageBikePosTmp : roamPosTmp;
      updateFollowSunShadow(shadowFocus.x, shadowFocus.y, shadowFocus.z);
      renderScene();
      return;
    }

    if (gameMode === 'downhill' && downhillTrack && downhillWorld && downhillSim && downhillPlayer) {
      if (dhCheerPulse > 0) dhCheerPulse = Math.max(0, dhCheerPulse - dt);
      downhillWorld.skyMat.uniforms.uTime.value = elapsed;
      downhillWorld.update(
        dt,
        elapsed,
        camera.position.x,
        camera.position.z,
        cullDist,
        downhillSim.currentWindDir,
        downhillSim.currentWindSpeedKmh,
        downhillPlayer.hopY > 0.8,
        dhCheerPulse
      );

      if (phase === 'countdown') {
        countdownTimer -= dt;
        const sec = Math.ceil(countdownTimer);
        if (sec < lastBeep && sec >= 1 && sec <= 3) {
          if (sec === 3) {
            audio.playCountdownTrack();
          }
          lastBeep = sec;
          hud.setCountdownText(String(sec));
        }
        if (countdownTimer <= 0) {
          phase = 'racing';
          hud.setCountdownText(t('countdown_drop'));
          audio.setBgmTrack('downhill', true);
          setTimeout(() => hud.setCountdownText(null), 650);
        }
      } else if (phase === 'racing' || phase === 'finished') {
        const dhInput = input.sample();
        downhillSim.step(
          downhillRacers,
          dhInput,
          downhillTrack,
          downhillWorld,
          downhillCallbacks,
          dt,
          weather.mode === 'gerimis'
        );
        if (phase === 'racing') {
          tickCooldownMap(dhBellCooldowns, dt);
          for (const w of downhillTrack.wildlife) {
            if (w.kind === 'pig' || w.kind === 'dog' || w.kind === 'chicken') {
              const d = Math.hypot(downhillPlayer.totalS - w.s, downhillPlayer.lat - w.lat);
              if (d < 16) {
                audio.playAnimalSound(w.kind, Math.max(0.4, 1 - d / 16));
              }
            }
          }
          for (const dr of downhillRacers) {
            if (dr.isPlayer) continue;
            const d = Math.hypot(downhillPlayer.totalS - dr.totalS, downhillPlayer.lat - dr.lat);
            if (d < 8.5 && !dhBellCooldowns.has(dr.id)) {
              dhBellCooldowns.set(dr.id, 7.0);
              audio.playNearbyCyclistBell(Math.max(0.4, 1 - d / 8.5));
            }
          }
        }
        downhillWorld.applyAltitudeAtmosphere(
          downhillSim.currentElevation,
          weather.mode,
          timeOfDay,
          scene,
          weather.currentBaseFogDensity,
          weather.currentNightLevel
        );
        const nearPlane =
          camera.position.distanceTo(downhillWorld.flyingPlanePos) < 160;
        audio.updateDownhillAmbience(
          downhillPlayer.speed,
          downhillPlayer.hopY > 0.08,
          downhillSim.currentSurface,
          downhillSim.currentWindSpeedKmh,
          nearPlane,
          dt,
          phase === 'racing',
          weather.mode,
          downhillPlayer.coasting
        );
        hud.updateMudSplatter(downhillSim.mudSplatterIntensity);
        hud.setDownhillWhipReady(isMobileTouch() && downhillPlayer.hopY > 0.30);
        if (phase === 'racing') {
          dhGhostRec.record(downhillSim.raceTime, downhillPlayer.totalS, downhillPlayer.lat, downhillPlayer.hopY);
        }
        if (dhGhostMesh && dhGhostState && dhGhostRep.hasGhost()) {
          const gs = dhGhostRep.sample(downhillSim.raceTime);
          dhGhostMesh.root.visible = gs.active;
          if (gs.active) {
            dhGhostState.totalS = gs.totalS;
            dhGhostState.lat = gs.lat;
            dhGhostState.hopY = gs.hopY;
            dhGhostState.speed = 16;
            dhGhostState.wheelAngle += (16 / 0.42) * dt;
            dhGhostState.pedalPhase += 6 * dt;
            downhillTrack.samplePose(gs.totalS, gs.lat, dhSampleTmp);
            dhGhostMesh.updateWorld(dhGhostState, dhSampleTmp.pos, Math.atan2(dhSampleTmp.tangent.x, dhSampleTmp.tangent.z), dhSampleTmp.slope);
          }
        }
        hud.updateDownhill(downhillRacers, downhillPlayer, downhillTrack, downhillSim, dt);
      }

      for (let i = 0; i < downhillRacers.length; i++) {
        const dr = downhillRacers[i];
        downhillTrack.samplePose(dr.totalS, dr.lat, dhSampleTmp);
        const yaw = Math.atan2(dhSampleTmp.tangent.x, dhSampleTmp.tangent.z);
        downhillMeshes[i].updateWorld(dr, dhSampleTmp.pos, yaw, dhSampleTmp.slope);
      }

      downhillTrack.samplePose(downhillPlayer.totalS, downhillPlayer.lat, dhSampleTmp);
      downhillWorld.skyDome.position.copy(dhSampleTmp.pos);

      if (phase === 'garage') {
        const anchor = downhillWorld.getGarageAnchor();
        downhillWorld.skyDome.position.copy(anchor.pos);
        downhillPlayer.lean = 0;
        downhillPlayer.hopY = 0;
        downhillMeshes.forEach((m, i) => {
          if (downhillRacers[i].isPlayer) {
            m.updateWorld(downhillPlayer!, anchor.pos, anchor.yaw, 0);
          }
        });
        if (downhillGarageWalkerMesh) {
          downhillGarageWalkerMesh.root.visible = true;
          downhillGarageWalkerMesh.update(anchor.walkerPos, anchor.walkerYaw, 0, 0, 0, false);
        }
        const { rightDist, panFwd } = getGarageFraming();
        const sway = Math.sin(elapsed * 0.55) * 0.35;
        dhFwdTmp.set(Math.sin(anchor.yaw), 0, Math.cos(anchor.yaw));
        dhRightTmp.set(-dhFwdTmp.z, 0, dhFwdTmp.x);
        desiredCamPos
          .copy(anchor.pos)
          .addScaledVector(dhRightTmp, rightDist)
          .addScaledVector(dhFwdTmp, panFwd + 0.65 + sway)
          .addScaledVector(worldUpVec, 1.14);
        desiredTarget
          .copy(anchor.pos)
          .addScaledVector(dhFwdTmp, panFwd - 0.15)
          .addScaledVector(worldUpVec, 0.88);
        if (snapCameraNextFrame || camPos.distanceToSquared(desiredCamPos) > 1600) {
          camPos.copy(desiredCamPos);
          camTarget.copy(desiredTarget);
          snapCameraNextFrame = false;
          if (Math.abs(camera.fov - 64) > 0.05) {
            camera.fov = 64;
            camera.updateProjectionMatrix();
          }
        } else {
          camPos.lerp(desiredCamPos, 1 - Math.exp(-7 * dt));
          camTarget.lerp(desiredTarget, 1 - Math.exp(-8 * dt));
          if (Math.abs(camera.fov - 64) > 0.05) {
            camera.fov += (64 - camera.fov) * (1 - Math.exp(-6 * dt));
            camera.updateProjectionMatrix();
          }
        }
        camera.position.copy(camPos);
        camera.lookAt(camTarget);
        updatePlayerNightLight(anchor.pos, dhFwdTmp, true, 0, 1.0);
      } else {
        if (downhillGarageWalkerMesh) downhillGarageWalkerMesh.root.visible = false;
        dhPosTmp.copy(dhSampleTmp.pos);
        dhFwdTmp.copy(dhSampleTmp.tangent);
        updatePlayerNightLight(dhPosTmp, dhFwdTmp, true, dhSampleTmp.slope, 1.0);

        if (cameraMode === 'helmet') {
          const clampedYaw = THREE.MathUtils.clamp(camOrbitYaw, -1.35, 1.35);
          roamLookTmp.copy(dhFwdTmp).applyAxisAngle(worldUpVec, clampedYaw);
          desiredCamPos.copy(dhPosTmp).addScaledVector(dhFwdTmp, 0.55).addScaledVector(worldUpVec, 1.62);
          desiredTarget
            .copy(dhPosTmp)
            .addScaledVector(roamLookTmp, 28)
            .addScaledVector(worldUpVec, 1.3 - Math.sin(camOrbitPitch) * 18);
          camTarget.copy(dhPosTmp);
          camera.position.copy(desiredCamPos);
          camera.lookAt(desiredTarget);
          camera.rotateZ(-downhillPlayer.lean * 0.3);
        } else {
          const backDist = cameraMode === 'low' ? 4.2 : 6.2;
          const heightUp = cameraMode === 'low' ? 1.55 : 2.85;
          applyOrbitChaseCamera(
            dhPosTmp,
            dhFwdTmp,
            backDist,
            heightUp,
            1.15,
            14,
            dhSampleTmp.slope * 6,
            downhillPlayer.lean,
            dt
          );
          if (downhillSim.cameraShake > 0.01) {
            const amp = downhillSim.cameraShake * 0.08;
            camera.position.x += Math.sin(elapsed * 52) * amp;
            camera.position.y += Math.cos(elapsed * 47) * amp;
          }
        }

        const speedKmh = downhillPlayer.speed * 3.6;
        const targetFov =
          64 +
          Math.max(0, (speedKmh - 42) / 38) * 10 +
          (downhillPlayer.hopY > 0.2 ? 3.5 : 0) +
          (downhillPlayer.boostTimer > 0 ? 4 : 0);
        if (Math.abs(camera.fov - targetFov) > 0.05) {
          camera.fov += (targetFov - camera.fov) * (1 - Math.exp(-6 * dt));
          camera.updateProjectionMatrix();
        }
      }

      updateFollowSunShadow(camTarget.x, camTarget.y, camTarget.z);
      renderScene();
      return;
    }

    if (gameMode === 'coastal_gravel' && coastalTrack && coastalWorld && coastalSim && coastalPlayer) {
      coastalWorld.skyMat.uniforms.uTime.value = elapsed;
      coastalWorld.update(
        dt,
        elapsed,
        coastalSim.currentWindDir,
        coastalSim.currentWindSpeedKmh,
        camera.position.x,
        camera.position.z,
        cullDist
      );
      audio.setOceanAmbience(phase === 'racing' || phase === 'countdown' || phase === 'finished');

      if (phase === 'countdown') {
        countdownTimer -= dt;
        const sec = Math.ceil(countdownTimer);
        if (sec < lastBeep && sec >= 1 && sec <= 3) {
          if (sec === 3) audio.playCountdownTrack();
          lastBeep = sec;
          hud.setCountdownText(String(sec));
        }
        if (countdownTimer <= 0) {
          phase = 'racing';
          hud.setCountdownText(t('countdown_go'));
          audio.setBgmTrack('coastal_gravel', true);
          setTimeout(() => hud.setCountdownText(null), 650);
        }
      } else if (phase === 'racing' || phase === 'finished') {
        const cgInput = input.sample();
        coastalSim.step(coastalRacers, cgInput, coastalTrack, coastalCallbacks, dt, weather.mode === 'gerimis');
        audio.updateRace(
          coastalPlayer.speed,
          coastalPlayer.drafting,
          coastalPlayer.sprinting,
          coastalPlayer.coasting,
          phase === 'racing',
          dt,
          weather.mode
        );
      }

      if (phase !== 'garage') {
        hud.updateCoastal(coastalRacers, coastalPlayer, coastalTrack, coastalSim, dt);
      }

      for (let i = 0; i < coastalRacers.length; i++) {
        const r = coastalRacers[i];
        const m = coastalMeshes[i];
        if (!m) continue;
        if (phase === 'garage' && !r.isPlayer) {
          m.root.visible = false;
          continue;
        }
        m.root.visible = true;
        coastalTrack.sampleAt(r.totalS, coastalSampleTmp);
        coastalPosTmp.copy(coastalSampleTmp.pos).addScaledVector(coastalSampleTmp.right, r.lat);
        coastalPosTmp.y += Math.sin(coastalSampleTmp.bankAngle) * r.lat * 0.45 + 0.04;
        const wsCoastal = coastalTrack.wrapS(r.totalS);
        const wb = coastalTrack.woodBridge;
        if (Math.abs(r.lat - wb.latCenter) <= wb.halfWidth) {
          if (wsCoastal >= wb.sStart && wsCoastal <= wb.sEnd) {
            coastalPosTmp.y += 0.44;
          } else if (wsCoastal >= wb.sStart - 4.5 && wsCoastal < wb.sStart) {
            coastalPosTmp.y += ((wsCoastal - (wb.sStart - 4.5)) / 4.5) * 0.44;
          } else if (wsCoastal > wb.sEnd && wsCoastal <= wb.sEnd + 4.5) {
            coastalPosTmp.y += ((wb.sEnd + 4.5 - wsCoastal) / 4.5) * 0.44;
          }
        }
        if (phase === 'garage' && r.isPlayer) {
          m.setRiderVisible(false);
          m.updateWorld(r, coastalPosTmp, Math.atan2(coastalSampleTmp.tangent.x, coastalSampleTmp.tangent.z), 0);
        } else {
          m.setRiderVisible(true);
          m.updateWorld(
            r,
            coastalPosTmp,
            Math.atan2(coastalSampleTmp.tangent.x, coastalSampleTmp.tangent.z),
            coastalSampleTmp.slope
          );
        }
      }

      coastalTrack.sampleAt(coastalPlayer.totalS, coastalSampleTmp);
      coastalWorld.skyDome.position.copy(coastalSampleTmp.pos);

      if (phase === 'garage') {
        coastalPosTmp.copy(coastalSampleTmp.pos).addScaledVector(coastalSampleTmp.right, coastalPlayer.lat);
        coastalFwdTmp.copy(coastalSampleTmp.tangent);
        coastalRightTmp.copy(coastalSampleTmp.right);
        if (coastalGarageWalkerMesh) {
          garageWalkerPosTmp
            .copy(coastalPosTmp)
            .addScaledVector(coastalRightTmp, 0.55)
            .addScaledVector(coastalFwdTmp, -0.82);
          const standYaw = Math.atan2(
            coastalRightTmp.x * 0.92 + coastalFwdTmp.x * 0.38,
            coastalRightTmp.z * 0.92 + coastalFwdTmp.z * 0.38
          );
          coastalGarageWalkerMesh.root.visible = true;
          coastalGarageWalkerMesh.update(garageWalkerPosTmp, standYaw, 0, 0, 0, false);
        }
        const { rightDist, panFwd } = getGarageFraming();
        const sway = Math.sin(elapsed * 0.55) * 0.35;
        desiredCamPos
          .copy(coastalPosTmp)
          .addScaledVector(coastalRightTmp, rightDist)
          .addScaledVector(coastalFwdTmp, panFwd + 0.65 + sway)
          .addScaledVector(worldUpVec, 1.14);
        desiredTarget
          .copy(coastalPosTmp)
          .addScaledVector(coastalFwdTmp, panFwd - 0.15)
          .addScaledVector(worldUpVec, 0.88);
        if (snapCameraNextFrame || camPos.distanceToSquared(desiredCamPos) > 1600) {
          camPos.copy(desiredCamPos);
          camTarget.copy(desiredTarget);
          snapCameraNextFrame = false;
        } else {
          camPos.lerp(desiredCamPos, 1 - Math.exp(-7 * dt));
          camTarget.lerp(desiredTarget, 1 - Math.exp(-8 * dt));
        }
        camera.position.copy(camPos);
        camera.lookAt(camTarget);
      } else {
        if (coastalGarageWalkerMesh) coastalGarageWalkerMesh.root.visible = false;
        coastalPosTmp.copy(coastalSampleTmp.pos).addScaledVector(coastalSampleTmp.right, coastalPlayer.lat);
        coastalFwdTmp.copy(coastalSampleTmp.tangent);
        updatePlayerNightLight(coastalPosTmp, coastalFwdTmp, true, coastalSampleTmp.slope, 1.0);
        if (cameraMode === 'helmet') {
          const clampedYaw = THREE.MathUtils.clamp(camOrbitYaw, -1.35, 1.35);
          roamLookTmp.copy(coastalFwdTmp).applyAxisAngle(worldUpVec, clampedYaw);
          desiredCamPos.copy(coastalPosTmp).addScaledVector(coastalFwdTmp, 0.55).addScaledVector(worldUpVec, 1.62);
          desiredTarget
            .copy(coastalPosTmp)
            .addScaledVector(roamLookTmp, 28)
            .addScaledVector(worldUpVec, 1.3 - Math.sin(camOrbitPitch) * 18);
          camTarget.copy(coastalPosTmp);
          camera.position.copy(desiredCamPos);
          camera.lookAt(desiredTarget);
          camera.rotateZ(-coastalPlayer.lean * 0.3);
        } else {
          const backDist = cameraMode === 'low' ? 4.2 : 6.2;
          const heightUp = cameraMode === 'low' ? 1.55 : 2.85;
          applyOrbitChaseCamera(
            coastalPosTmp,
            coastalFwdTmp,
            backDist,
            heightUp,
            1.15,
            14,
            coastalSampleTmp.slope * 6,
            coastalPlayer.lean,
            dt
          );
        }
      }

      updateFollowSunShadow(camTarget.x, camTarget.y, camTarget.z);
      renderScene();
      return;
    }

    track.boostMat.uniforms.uTime.value = elapsed;

    if (phase === 'garage') {
      track.sampleRacerPose(player, sampleTmp);
      garageBikePosTmp
        .copy(sampleTmp.pos)
        .addScaledVector(sampleTmp.right, -10.85)
        .addScaledVector(sampleTmp.up, 0.30);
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
          hud.showToast(t('toast_photo_race'), 1.5);
        },
        onCatHit: () => {
          audio.playCatMeow();
          hud.showToast(t('toast_cat_hit'), 1.5);
        },
        onCatClear: () => {
          audio.playCloseCall();
          hud.showToast(t('toast_cat_clear'), 1.5);
        },
        onCatNearby: (distRatio) => {
          audio.playAnimalSound('cat', distRatio);
        },
        onPotholeHit: () => {
          audio.playSplash();
          audio.playSkid();
          hud.showToast(t('toast_race_slip'), 1.5);
        },
        onPotholeClear: () => {
          audio.playCloseCall();
          hud.showToast(t('toast_pothole_clear'), 1.4);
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
        if (sec === 3) {
          audio.playCountdownTrack();
        }
        lastBeep = sec;
        hud.setCountdownText(String(sec));
      }
      if (countdownTimer <= 0) {
        phase = 'racing';
        hud.setCountdownText(t('countdown_go'));
        audio.setBgmTrack('race', true);
        setTimeout(() => hud.setCountdownText(null), 650);
      }
    } else if (phase === 'racing' || phase === 'finished') {
      const raceInput = input.sample();
      sim.step(racers, raceInput, track, cityLife, callbacks, dt, weather.mode === 'gerimis');
      if (phase === 'racing') {
        tickCooldownMap(raceBellCooldowns, dt);
        for (const r of racers) {
          if (r.isPlayer) continue;
          const d = Math.hypot(player.totalS - r.totalS, player.lat - r.lat);
          if (d < 7.5 && !raceBellCooldowns.has(r.id)) {
            raceBellCooldowns.set(r.id, 7.0);
            audio.playNearbyCyclistBell(Math.max(0.4, 1 - d / 7.5));
          }
        }
        anomaly.update(
          dt,
          player,
          track,
          cityLife,
          () => {
            // audio.playAnomalyAudio();
            hud.showToast(t('toast_anomaly'), 2.4);
          },
          () => {
            anomalyPeloton.scheduleSpawn(20.0);
          }
        );
        anomalyPeloton.update(dt, player, track, cityLife, () => {
          hud.showToast(t('toast_anomaly_peloton'), 2.5);
        });
        longAnomaly.update(dt, player, track, cityLife, () => {
          audio.playBicycleBell();
          hud.showToast(t('toast_anomaly_long'), 2.4);
        });
        tallAnomaly.update(dt, player, track, cityLife, () => {
          audio.playBicycleBell();
          hud.showToast(t('toast_anomaly_tall'), 2.4);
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
      if (phase === 'racing') {
        raceGhostRec.record(sim.raceTime, player.totalS, player.lat, player.hopY);
      }
      if (raceGhostMesh && raceGhostState && raceGhostRep.hasGhost()) {
        const gs = raceGhostRep.sample(sim.raceTime);
        raceGhostMesh.root.visible = gs.active;
        if (gs.active) {
          raceGhostState.totalS = gs.totalS;
          raceGhostState.lat = gs.lat;
          raceGhostState.hopY = gs.hopY;
          raceGhostState.speed = 15;
          raceGhostState.wheelAngle += (15 / 0.42) * dt;
          raceGhostState.pedalPhase += 6 * dt;
          track.sampleRacerPose(raceGhostState, sampleTmp);
          raceGhostMesh.update(raceGhostState, sampleTmp);
        }
      }
      hud.update(racers, player, track, district, sim.raceTime, dt, sim.totalLaps);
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
    updatePlayerNightLight(
      phase === 'garage' ? garageBikePosTmp : riderPos,
      sampleTmp.tangent,
      true,
      phase === 'garage' ? 0 : sampleTmp.slope,
      1.0
    );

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
      if (snapCameraNextFrame || camPos.distanceToSquared(desiredCamPos) > 1600) {
        camPos.copy(desiredCamPos);
        camTarget.copy(desiredTarget);
        snapCameraNextFrame = false;
      } else {
        camPos.lerp(desiredCamPos, 1 - Math.exp(-7 * dt));
        camTarget.lerp(desiredTarget, 1 - Math.exp(-8 * dt));
      }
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
      if (snapCameraNextFrame || camPos.distanceToSquared(desiredCamPos) > 1600) {
        camPos.copy(desiredCamPos);
        camTarget.copy(desiredTarget);
        snapCameraNextFrame = false;
      } else {
        camPos.lerp(desiredCamPos, 1 - Math.exp(-4 * dt));
        camTarget.lerp(desiredTarget, 1 - Math.exp(-4 * dt));
      }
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

    updateFollowSunShadow(camTarget.x, camTarget.y, camTarget.z);
    renderScene();
  };

  requestAnimationFrame(animate);
}

main();
