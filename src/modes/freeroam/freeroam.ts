import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { buildHorizonHillsRing } from '../race/city';
import { CyclistMesh } from '../../entities/cyclist';
import {
  createCartoonWaterMaterial,
  getGrassTuftTexture,
  getPainterlyGrassTexture,
  patchAsphaltAndCloudMaterial,
  patchCloudShadowMaterial,
  patchFoliageWindMaterial,
} from '../../assets/shaders';
import { createTreeCanopyShadowMaterial } from '../../assets/shadows';
import { getUnlockedBikes } from '../../core/progression';
import {
  NpcKnockdownState,
  ObbCollider,
  SpatialCircleGrid,
  createNpcKnockdown,
  obbIntersectsCircle,
  resolveCircleVsObb,
  stepNpcKnockdown,
  triggerNpcKnockdown,
} from '../../core/collision';
import {
  localizeBoatLabel,
  localizeEasterEggLabel,
  localizeMission,
  localizeSegmentName,
  localizeWildlifeLabel,
  t,
} from '../../core/i18n';
import {
  ALL_POLY_CHARACTER_PATHS,
  attachPolyPhotographer,
  attachSeatedPolyCharacter,
  buildInstancedPolyModel,
  freezeStaticSubtree,
  instantiatePolyCharacter,
  instantiatePolyStatic,
  loadPolyAsset,
  POLY_ANIMALS,
  POLY_BUILDINGS,
  POLY_CHARACTERS,
  POLY_CYCLISTS,
  POLY_TREES,
  POLY_UTILITIES,
  POLY_VEHICLES,
  POLY_WATERCRAFT,
  PolyInstanceTransform,
} from '../../assets/polyMollyAssets';
import { RaceInput } from '../race/race';
import { BikeType, CyclistId, QualityPreset, RaceStats, RacerState, TimeOfDay, WeatherMode } from '../../core/types';
import { attachPolyVehicleDriver, buildVehicleMesh, VehicleVariant } from '../../entities/vehicles';

export interface StravaSegment {
  id: string;
  name: string;
  startX: number;
  startZ: number;
  finishX: number;
  finishZ: number;
  onFlyover?: boolean;
  goldSec: number;
  silverSec: number;
  bronzeSec: number;
}

export interface MiniMissionSpec {
  id: string;
  title: string;
  desc: string;
  kind: 'goto' | 'ramps' | 'nearmiss';
  targetX: number;
  targetZ: number;
  waypoint2?: { x: number; z: number };
  noCrash?: boolean;
  targetCount: number;
  timeLimitSec: number;
}

export type BoatKind = 'speedboat' | 'banana' | 'kapal';
export type ClubRaceKind = 'bekasi_loop' | 'gravel_loop';

export interface ClubRaceHub {
  kind: ClubRaceKind;
  leaderName: string;
  laps: 1 | 2;
  x: number;
  y: number;
  z: number;
  radius: number;
  group: THREE.Group;
  markerRing: THREE.Mesh;
  markerBeam: THREE.Mesh;
  leaderMesh: CyclistMesh;
  crewMeshes: CyclistMesh[];
  colliders: Array<{ x: number; z: number; r: number }>;
}

export interface ActiveClubRaceState {
  kind: ClubRaceKind;
  totalLaps: 1 | 2;
  lap: number;
  checkpointIdx: number;
  waypoints: THREE.Vector3[];
  curve: THREE.CatmullRomCurve3;
  curveLen: number;
  aiRacers: Array<{
    name: string;
    isLeader: boolean;
    bikeType: BikeType;
    cyclistId: CyclistId;
    mesh: CyclistMesh;
    state: RacerState;
    s: number;
    latOff: number;
    baseSpeed: number;
    lap: number;
    finished: boolean;
    finishTime: number;
  }>;
  elapsedSec: number;
  countdownSec: number;
  lastCountdownNum: number;
  playerRank: number;
  totalRacers: number;
  playerProgress: number;
}

export const BOAT_LABELS: Record<BoatKind, string> = {
  speedboat: 'Speed Boat',
  banana: 'Banana Boat',
  kapal: 'Kapal Wisata',
};

export interface InteractPrompt {
  kind: 'rack' | 'shop' | 'mission' | 'photo' | 'ticket' | 'board' | 'lift_bike' | 'club_race' | 'random_event';
  text: string;
  targetName: string;
}

export interface CompassTarget {
  x: number;
  z: number;
  label: string;
  dist: number;
  deg: number;
  kind: 'mission' | 'segment' | 'spot' | 'bike' | 'pier' | 'club_race' | 'random_event';
}

export interface FreeRoamSpot {
  id: number;
  name: string;
  zone: string;
  x: number;
  z: number;
  minY?: number;
  discovered: boolean;
  ringMesh: THREE.Mesh;
  beamMesh: THREE.Mesh;
}

export interface FreeRoamCallbacks {
  onSpotFound: (spot: FreeRoamSpot, foundCount: number, total: number) => void;
  onAllSpotsFound: () => void;
  onCoffeeBoost: (shopName: string) => void;
  onRampLaunch: () => void;
  onHop: () => void;
  onLand: () => void;
  onWheelieBonus: () => void;
  onSkid: (pos: THREE.Vector3) => void;
  onBell: (reacted: number) => void;
  onTrafficBump: (kind: 'moto' | 'car') => void;
  onZoneChange: (zoneName: string) => void;
  onDismount: () => void;
  onMount: () => void;
  onTooFarFromBike: (distMeters: number) => void;
  onNearMiss: (kind: 'moto' | 'car' | 'emak', combo: number) => void;
  onCombo: (label: string, count: number) => void;
  onSegmentStart: (seg: StravaSegment) => void;
  onSegmentFinish: (
    seg: StravaSegment,
    timeSec: number,
    medal: 'GOLD' | 'SILVER' | 'BRONZE' | null,
    isPb: boolean
  ) => void;
  onMissionStart: (mission: MiniMissionSpec) => void;
  onMissionComplete: (mission: MiniMissionSpec) => void;
  onMissionFail: (mission: MiniMissionSpec) => void;
  onPhotoSnap: (source: 'cfd' | 'pose', label: string) => void;
  onCatHit: () => void;
  onCatClear: () => void;
  onSpeedBumpHit: () => void;
  onSpeedBumpClear: () => void;
  onBikeSwap: (newBike: BikeType) => void;
  onBikeRackLocked?: () => void;
  onShopOrder: (shopName: string, item: string, kind: 'food' | 'drink') => void;
  onLogHit: () => void;
  onLogClear: () => void;
  onWildlifeHit: (animalName: string) => void;
  onWildlifeClear: (animalName: string) => void;
  onWaterSplash: (isMud: boolean) => void;
  onEasterEggSpot?: (
    kind: EasterEggKind,
    label: string,
    foundCount: number,
    total: number,
    firstTime: boolean
  ) => void;
  onKuntilanakHit?: () => void;
  onTelolet?: () => void;
  onOpenTicketBooth?: () => void;
  onNeedBoatTicket?: () => void;
  onBoardBoat?: (kind: BoatKind) => void;
  onLeaveBoat?: () => void;
  onCrash?: () => void;
  onBikeLifted?: () => void;
  onTrafficHorn?: () => void;
  onClubRaceStart?: (kind: ClubRaceKind, laps: number, rivalsCount: number) => void;
  onClubRaceCountdown?: (countText: string | null) => void;
  onClubRaceLap?: (lap: number, totalLaps: number) => void;
  onClubRaceFinish?: (kind: ClubRaceKind, rank: number, total: number, timeSec: number, isPb: boolean) => void;
  onClubRaceCancel?: () => void;
}

interface AABBCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface CircleCollider {
  x: number;
  z: number;
  r: number;
}

interface FreeRoamVehicle {
  id: number;
  kind: 'moto' | 'car';
  variant: VehicleVariant;
  axis: 'x' | 'z';
  dir: 1 | -1;
  pos: number;
  minPos: number;
  maxPos: number;
  fixedCoord: number;
  y: number;
  speed: number;
  baseSpeed: number;
  halfW: number;
  halfL: number;
  dodgeOffset: number;
  latShift: number;
  dodgeTimer: number;
  hitCooldown: number;
  closeCallCooldown: number;
  ngetem: boolean;
  ngetemTimer: number;
  wheelAngle: number;
  group: THREE.Group;
  wheels: THREE.Object3D[];
  blinkers?: THREE.Mesh[];
  blinkerL?: THREE.Mesh;
  blinkerR?: THREE.Mesh;
  loopS?: number;
  worldX?: number;
  worldZ?: number;
  yaw?: number;
}

interface GangCat {
  x: number;
  z: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
  cooldown: number;
  group: THREE.Group;
}

interface GangSpeedBump {
  x: number;
  z: number;
  cooldown: number;
}

interface RoamPhotographer {
  x: number;
  z: number;
  cooldown: number;
  flashTimer: number;
  flashMesh: THREE.Mesh;
}

interface RoamAnomalyRider {
  state: RacerState;
  mesh: CyclistMesh;
  x: number;
  z: number;
  yaw: number;
  loopIndex: 0 | 1;
  s: number;
  laneOffset: number;
  waveTimer?: number;
}

interface ForestLog {
  x: number;
  z: number;
  yaw: number;
  cooldown: number;
}

export type EasterEggKind = 'bigfoot' | 'pocong' | 'kuntilanak';

export interface ForestEasterEgg {
  kind: EasterEggKind;
  label: string;
  baseX: number;
  baseZ: number;
  x: number;
  z: number;
  phase: number;
  alertTimer: number;
  cooldown: number;
  discovered: boolean;
  group: THREE.Group;
  limbs: THREE.Object3D[];
  glowMats: THREE.MeshStandardMaterial[];
}

interface ForestWildlife {
  kind: 'buaya' | 'babi' | 'anjing' | 'ayam' | 'kucing';
  label: string;
  baseX: number;
  baseZ: number;
  x: number;
  z: number;
  radius: number;
  speed: number;
  phase: number;
  scatterTimer: number;
  cooldown: number;
  group: THREE.Group;
}

export interface CityBusState {
  id: number;
  group: THREE.Group;
  wheels: THREE.Object3D[];
  doorsFront: Array<{ node: THREE.Object3D; baseZ: number }>;
  doorsRear: Array<{ node: THREE.Object3D; baseZ: number }>;
  s: number;
  speed: number;
  maxSpeed: number;
  wheelAngle: number;
  stopTimer: number;
  doorOpen: number;
  lastStopIdx: number;
  x: number;
  z: number;
  yaw: number;
  halfW: number;
  halfL: number;
  hitCooldown: number;
  closeCallCooldown: number;
}

interface PedWaypoint {
  x: number;
  z: number;
  neighbors: number[];
  isPlaza?: boolean;
}

interface FreeRoamPed {
  x: number;
  z: number;
  yaw: number;
  fromNode: number;
  toNode: number;
  lateralOffset: number;
  dodgeX: number;
  dodgeZ: number;
  dodgeTimer: number;
  pauseTimer: number;
  speed: number;
  isJogger: boolean;
  phase: number;
  group?: THREE.Group;
  mixer?: THREE.AnimationMixer;
  play?: (clipName: string, speed?: number, startAtZero?: boolean) => void;
  activeClip: string;
  accum: number;
  knock: NpcKnockdownState;
}

interface TrafficLightRig {
  x: number;
  z: number;
  axis: 'x' | 'z';
  rMat: THREE.MeshBasicMaterial;
  yMat: THREE.MeshBasicMaterial;
  gMat: THREE.MeshBasicMaterial;
  phase: number;
}

interface AnglerAnim {
  rodPivot: THREE.Group;
  bobber: THREE.Mesh;
  ripple: THREE.Mesh;
  phase: number;
}

interface WatercraftAnim {
  group: THREE.Group;
  banana?: THREE.Group;
  x: number;
  baseZ: number;
  dir: 1 | -1;
  speed: number;
  phase: number;
  isFast: boolean;
}

const BRIDGE_XS = [-280, 0, 280];
const FLYOVER_X = 140;
const FLYOVER_Z_MIN = -260;
const FLYOVER_Z_MAX = 240;

export const FOREST_X_MIN = -468;
export const FOREST_X_MAX = -296;
export const FOREST_Z_MIN = -262;
export const FOREST_Z_MAX = 242;

export function isInForest(x: number, z: number): boolean {
  return x <= FOREST_X_MAX && x >= FOREST_X_MIN - 6 && z >= FOREST_Z_MIN && z <= FOREST_Z_MAX;
}

export function getForestRiverX(z: number): number {
  return -382 + Math.sin(z * 0.017) * 32 + Math.cos(z * 0.009) * 14;
}

const FOREST_BRIDGE_HALF_LEN = 14.0;
const FOREST_MUD_ZONES: Array<[number, number]> = [
  [-326, 65],
  [-442, 120],
];

export function isOnForestBridge(x: number, z: number): boolean {
  if (z >= -218.2 && z <= -211.8 && Math.abs(x - getForestRiverX(-215)) <= FOREST_BRIDGE_HALF_LEN) return true;
  if (z >= 201.8 && z <= 208.2 && Math.abs(x - getForestRiverX(205)) <= FOREST_BRIDGE_HALF_LEN) return true;
  return false;
}

export function getForestBridgeY(x: number, z: number): number {
  const bz = z < 0 ? -215 : 205;
  const rx = getForestRiverX(bz);
  const yL = getForestTerrainY(rx - FOREST_BRIDGE_HALF_LEN, bz);
  const yR = getForestTerrainY(rx + FOREST_BRIDGE_HALF_LEN, bz);
  const t = THREE.MathUtils.clamp((x - (rx - FOREST_BRIDGE_HALF_LEN)) / (FOREST_BRIDGE_HALF_LEN * 2), 0, 1);
  return THREE.MathUtils.lerp(yL, yR, t) + Math.pow(Math.sin(t * Math.PI), 1.35) * 1.15;
}

export function getForestTerrainY(x: number, z: number): number {
  if (!isInForest(x, z)) return 0;
  const edgeEast = THREE.MathUtils.clamp((FOREST_X_MAX - x) / 16, 0, 1);
  const edgeN = THREE.MathUtils.clamp((z - FOREST_Z_MIN) / 16, 0, 1);
  const edgeS = THREE.MathUtils.clamp((FOREST_Z_MAX - z) / 16, 0, 1);
  const edgeFade = Math.min(edgeEast, edgeN, edgeS);

  const dRiv = Math.abs(x - getForestRiverX(z));
  const riverT = 1 - THREE.MathUtils.clamp(dRiv / 12.5, 0, 1);
  const fordDepth = Math.abs(z) < 14 ? -0.18 : -0.32;
  const riverDip = riverT * riverT * fordDepth;

  const bankFactor = THREE.MathUtils.clamp((dRiv - 10) / 10, 0, 1);
  const dx1 = x + 435;
  const dz1 = z + 125;
  const hill1 = 2.3 * Math.exp(-(dx1 * dx1 + dz1 * dz1) / 1450);
  const dx2 = x + 435;
  const dz2 = z - 115;
  const hill2 = 2.0 * Math.exp(-(dx2 * dx2 + dz2 * dz2) / 1450);
  const rollers =
    (Math.sin(z * 0.055) * 0.5 + 0.5) * 0.52 + (Math.cos(x * 0.06) * 0.5 + 0.5) * 0.4;

  return edgeFade * (bankFactor * (hill1 + hill2 + rollers)) + riverDip;
}

export type FreeRoamSurface = 'asphalt' | 'gravel' | 'mud' | 'river' | 'bridge';

export function getFreeRoamSurface(x: number, z: number, onFlyover: boolean): FreeRoamSurface {
  if (onFlyover || !isInForest(x, z)) return 'asphalt';
  if (isOnForestBridge(x, z)) return 'bridge';
  if (Math.abs(x - getForestRiverX(z)) < 8.8) return 'river';
  if (FOREST_MUD_ZONES.some(([mx, mz]) => Math.hypot(x - mx, z - mz) < 8.5)) return 'mud';
  return 'gravel';
}

export function getFlyoverHeight(z: number): number {
  const u = THREE.MathUtils.clamp((z - FLYOVER_Z_MIN) / (FLYOVER_Z_MAX - FLYOVER_Z_MIN), 0, 1);
  if (u < 0.22) {
    return 0.5 * (1 - Math.cos(Math.PI * (u / 0.22))) * 8.5;
  }
  if (u > 0.78) {
    return 0.5 * (1 - Math.cos(Math.PI * ((1 - u) / 0.22))) * 8.5;
  }
  return 8.5;
}

export function getBridgeHeight(z: number): number {
  const u = THREE.MathUtils.clamp((z - 272) / 66, 0, 1);
  return 0.05 + 0.5 * (1 - Math.cos(2 * Math.PI * u)) * 3.15;
}

export function worldToMinimapFreeRoam(x: number, z: number): [number, number] {
  const nx = ((x + 480) / 870) * 88 + 6;
  const ny = ((z + 390) / 780) * 88 + 6;
  return [THREE.MathUtils.clamp(nx, 3, 97), THREE.MathUtils.clamp(ny, 3, 97)];
}

export function getFreeRoamZone(x: number, z: number, onFlyover: boolean): string {
  if (onFlyover) return '05 / FLYOVER KH NOER ALI';
  if (x < -294 && z > -265 && z < 245) return '09 / HUTAN KOTA GRAVEL BEKASI';
  if (Math.hypot(x, z + 280) < 68) return '02 / BUNDARAN SUMMARECON';
  if (z > 272 && z < 355) return '06 / KANAL KALIMALANG';
  if (x > 12 && x < 268 && z > -154 && z < -126) return '08 / GANG HARAPAN';
  if (x < -25 && x > -265 && z < -20 && z > -265) return '03 / STADION PATRIOT';
  if (x < -20 && x > -265 && z > 20 && z < 245) return '04 / ALUN-ALUN M. HASIBUAN';
  if (x > 25 && z > 20 && z < 255) return '07 / KORIDOR NGOPI GALAXY';
  return '01 / JL. AHMAD YANI BEKASI';
}

function makeAsphaltRoadTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#282c34';
  ctx.fillRect(0, 0, 256, 256);

  for (let i = 0; i < 650; i++) {
    const gx = (i * 73) % 256;
    const gy = (i * 137) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.035)' : 'rgba(0,0,0,0.06)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  ctx.fillStyle = '#198448';
  ctx.fillRect(6, 0, 32, 256);
  ctx.fillRect(218, 0, 32, 256);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(4, 0, 2, 256);
  ctx.fillRect(38, 0, 3, 256);
  ctx.fillRect(215, 0, 3, 256);
  ctx.fillRect(250, 0, 2, 256);

  ctx.fillStyle = '#eab308';
  ctx.fillRect(124, 0, 3, 256);
  ctx.fillRect(129, 0, 3, 256);

  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePlazaIntersectionTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#282c34';
  ctx.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 420; i++) {
    const gx = (i * 73) % 256;
    const gy = (i * 137) % 256;
    ctx.fillStyle = i % 2 === 0 ? 'rgba(255,255,255,0.03)' : 'rgba(0,0,0,0.05)';
    ctx.fillRect(gx, gy, 2, 2);
  }

  // Continuous green bike lanes along all 4 sides (6..38 and 218..250)
  ctx.fillStyle = '#198448';
  ctx.fillRect(6, 0, 32, 256);
  ctx.fillRect(218, 0, 32, 256);
  ctx.fillRect(0, 6, 256, 32);
  ctx.fillRect(0, 218, 256, 32);

  // Outer solid white edge lines at corners
  ctx.fillStyle = '#e2e8f0';
  for (const [x, y, w, h] of [
    [4, 0, 2, 6],
    [250, 0, 2, 6],
    [4, 250, 2, 6],
    [250, 250, 2, 6],
    [0, 4, 6, 2],
    [250, 4, 6, 2],
    [0, 250, 6, 2],
    [250, 250, 6, 2],
  ]) {
    ctx.fillRect(x, y, w, h);
  }

  // Dashed white inner crossing borders across motor lanes (41..215)
  for (let p = 44; p < 212; p += 24) {
    ctx.fillRect(38, p, 3, 14);
    ctx.fillRect(215, p, 3, 14);
    ctx.fillRect(p, 38, 14, 3);
    ctx.fillRect(p, 215, 14, 3);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTJunctionTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 256;
  cv.height = 256;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#282c34';
  ctx.fillRect(0, 0, 256, 256);

  // Continuous straight green bike lane along top (-Z) edge
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 4, 256, 2);
  ctx.fillStyle = '#198448';
  ctx.fillRect(0, 6, 256, 32);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 38, 256, 3);

  // Bottom (+Z) green bike lane connecting smoothly into Flyover mouth bike lanes
  ctx.fillStyle = '#198448';
  ctx.fillRect(0, 218, 256, 32);
  ctx.fillRect(16, 218, 28, 38);
  ctx.fillRect(212, 218, 28, 38);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 250, 16, 2);
  ctx.fillRect(240, 250, 16, 2);
  ctx.fillRect(14, 218, 2, 38);
  ctx.fillRect(240, 218, 2, 38);
  for (let p = 48; p < 208; p += 24) {
    ctx.fillRect(p, 215, 14, 3);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWorldSidewalkMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {
      uNight: { value: 0.0 },
      uEvening: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec4 localPos = vec4(position, 1.0);
        vec3 localNormal = normal;
        #ifdef USE_INSTANCING
          localPos = instanceMatrix * localPos;
          localNormal = mat3(instanceMatrix) * localNormal;
        #endif
        vec4 wp = modelMatrix * localPos;
        vWorldPos = wp.xyz;
        vWorldNormal = normalize(mat3(modelMatrix) * localNormal);
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uNight;
      uniform float uEvening;
      varying vec3 vWorldPos;
      varying vec3 vWorldNormal;
      void main() {
        vec3 n = normalize(vWorldNormal);
        float rBund = length(vWorldPos.xz - vec2(0.0, -280.0));
        float dBund = max(0.0, rBund - 36.0);
        float dx = min(abs(vWorldPos.x), min(abs(vWorldPos.x + 280.0), abs(vWorldPos.x - 280.0)));
        float dz = min(abs(vWorldPos.z), min(abs(vWorldPos.z + 280.0), abs(vWorldPos.z - 260.0)));
        float dRoad = min(dx, dz);
        bool onBundCurve = rBund < 49.0 && dBund < dRoad;
        dRoad = min(dRoad, dBund);
        float coord = onBundCurve
          ? atan(vWorldPos.z + 280.0, vWorldPos.x) * 44.0
          : (vWorldPos.x + vWorldPos.z);

        vec3 lightTint = mix(vec3(1.0), vec3(0.86, 0.72, 0.60), uEvening);
        lightTint = mix(lightTint, vec3(0.24, 0.30, 0.42), uNight);

        if (n.y > 0.65) {
          vec3 col = vec3(0.66, 0.63, 0.58);

          if (dRoad < 8.45) {
            float kanstin = step(0.5, fract(coord * 0.45));
            col = mix(vec3(0.14, 0.16, 0.20), vec3(0.92, 0.94, 0.96), kanstin);
          }
          gl_FragColor = vec4(col * lightTint, 1.0);
        } else {
          float stripe = step(0.5, fract(coord * 0.45));
          vec3 curb = mix(vec3(0.14, 0.16, 0.20), vec3(0.92, 0.94, 0.96), stripe);
          gl_FragColor = vec4(curb * 0.88 * lightTint, 1.0);
        }
      }
    `,
  });
}

function makeGlassTowerTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 256;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#bcc8d6';
  ctx.fillRect(0, 0, 128, 256);
  const cols = 8;
  const rows = 16;
  const cw = 128 / cols;
  const rh = 256 / rows;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const rnd = Math.sin(r * 19.3 + c * 7.7) * 43758.5453;
      const frac = rnd - Math.floor(rnd);
      ctx.fillStyle = frac > 0.65 ? '#7bb8e0' : frac > 0.3 ? '#5389b5' : '#3b6487';
      ctx.fillRect(c * cw + 2, r * rh + 3, cw - 4, rh - 6);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeSignTexture(
  title: string,
  sub: string,
  bg: string,
  fg: string,
  acc: string
): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 144;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 144);
  ctx.strokeStyle = acc;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 128);
  ctx.fillStyle = fg;
  ctx.font = 'bold 38px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 54);
  ctx.fillStyle = acc;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(sub, 256, 102);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeLitSignMat(map: THREE.Texture): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ map, roughness: 0.78, metalness: 0.04 });
}

function makeRppjTexture(badge: string, main: string, next: string): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 768;
  cv.height = 160;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#0b6e4f';
  ctx.fillRect(0, 0, 768, 160);
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 752, 144);
  ctx.fillStyle = '#facc15';
  ctx.fillRect(24, 24, 136, 42);
  ctx.fillStyle = '#111827';
  ctx.font = 'bold 22px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(badge, 92, 46);
  ctx.fillStyle = '#ffffff';
  ctx.font = 'bold 32px sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(main, 182, 54);
  ctx.fillStyle = '#d1fae5';
  ctx.font = 'bold 24px sans-serif';
  ctx.fillText(next, 182, 112);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class FreeRoamWorld {
  readonly group = new THREE.Group();
  readonly spots: FreeRoamSpot[] = [];
  readonly coffeeZones: Array<{ name: string; x: number; z: number; radius: number }> = [];
  readonly interactShops: Array<{ name: string; item: string; kind: 'food' | 'drink'; x: number; z: number; radius: number }> = [];
  readonly bikeRacks: Array<{ name: string; x: number; z: number; radius: number }> = [];
  readonly missionBoards: Array<{ name: string; x: number; z: number; radius: number }> = [];
  ticketBoothSpot: { x: number; z: number; radius: number } | null = null;
  boatBoardSpot: { x: number; z: number; radius: number } | null = null;
  private readonly interactionMarkers: Array<{ group: THREE.Group; x: number; z: number; baseY: number }> = [];
  private readonly redMarkerRingMat = new THREE.MeshBasicMaterial({
    color: 0xff2a2a,
    transparent: true,
    opacity: 0.92,
    side: THREE.DoubleSide,
  });
  private readonly redMarkerDiscMat = new THREE.MeshBasicMaterial({
    color: 0xef4444,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  private readonly redMarkerBeamMat = new THREE.MeshBasicMaterial({
    color: 0xff2a2a,
    transparent: true,
    opacity: 0.28,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  private playerBoatGroup: THREE.Group | null = null;
  private playerBoatMeshes: Record<BoatKind, THREE.Group> | null = null;
  private playerBoatRiderAnchors: Record<BoatKind, THREE.Group> | null = null;
  private playerBoatCyclistId: CyclistId | null = null;
  private playerBoatKind: BoatKind | null = null;
  private playerBoatRiderToken = 0;
  readonly segments: StravaSegment[] = [];
  readonly gangBumps: GangSpeedBump[] = [];
  readonly gangCats: GangCat[] = [];
  readonly photographers: RoamPhotographer[] = [];
  readonly roamingPleton: RoamAnomalyRider[] = [];
  readonly forestLogs: ForestLog[] = [];
  readonly wildlife: ForestWildlife[] = [];
  readonly easterEggs: ForestEasterEgg[] = [];
  readonly gravelMinimapPoints: Array<[number, number]> = [];
  readonly gravelConnectorMinimapPaths: Array<Array<[number, number]>> = [];
  readonly forestRiverMinimapPoints: Array<[number, number]> = [];
  readonly gravelLoopPoints: THREE.Vector3[] = [];
  readonly bekasiLoopPoints: THREE.Vector3[] = [];
  readonly clubRaceHubs: ClubRaceHub[] = [];
  private clubCheckpointMesh: THREE.Group | null = null;
  private clubNextCheckpointMesh: THREE.Mesh | null = null;
  isNightMode = false;
  private trafficHornCooldown = 0;
  private fireflies: THREE.Points | null = null;
  readonly photoLandmarks: Array<{ name: string; x: number; z: number; radius: number }> = [
    { name: 'Piramida Terbalik Summarecon', x: 0, z: -280, radius: 54 },
    { name: 'Stadion Patriot Chandrabhaga', x: -140, z: -140, radius: 75 },
    { name: 'Tugu Patriot Bambu Runcing', x: -44, z: -44, radius: 24 },
    { name: 'Alun-Alun M. Hasibuan', x: -140, z: 130, radius: 42 },
    { name: 'Masjid Agung Al-Barkah', x: -222, z: 68, radius: 34 },
    { name: 'Jembatan Kalimalang', x: 0, z: 305, radius: 26 },
    { name: 'Sungai Hutan Kota Bekasi', x: -382, z: 0, radius: 34 },
  ];
  readonly ramps: Array<{
    x: number;
    z: number;
    halfW: number;
    halfL: number;
    rotY: number;
    height: number;
    cooldown: number;
  }> = [];
  readonly aabbs: AABBCollider[] = [];
  readonly circles: CircleCollider[] = [];
  readonly ellipses: Array<{ x: number; z: number; rx: number; rz: number }> = [];
  readonly obbs: ObbCollider[] = [];
  readonly propGrid = new SpatialCircleGrid(24);
  readonly vehicles: FreeRoamVehicle[] = [];
  readonly cityBuses: CityBusState[] = [];
  private readonly cityBusRoutePts: Array<{ x: number; z: number; s: number; yaw: number }> = [];
  private cityBusTotalLen = 0;
  private readonly cityBusStopS: number[] = [];
  private readonly pelotonLoops: Array<{ pts: Array<{ x: number; z: number; s: number; yaw: number }>; totalLen: number }> = [];
  private readonly pedNodes: PedWaypoint[] = [];
  private readonly peds: FreeRoamPed[] = [];
  private readonly shopFronts: Array<{ x: number; z: number; fx: number; fz: number }> = [];
  private readonly sidewalkBoxes: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
  private readonly shopGlassMats: THREE.MeshStandardMaterial[] = [];
  private sidewalkMat: THREE.ShaderMaterial | null = null;
  private lampLensMat: THREE.MeshBasicMaterial | null = null;
  private lampLensInst: THREE.InstancedMesh | null = null;
  private lampPoolMat: THREE.MeshBasicMaterial | null = null;
  private lampPoolsInst: THREE.InstancedMesh | null = null;
  private readonly smokePuffs: Array<{
    mesh: THREE.Mesh;
    baseX: number;
    baseY: number;
    baseZ: number;
    phase: number;
  }> = [];
  private readonly pakOgahList: Array<{
    x: number;
    z: number;
    waveTimer: number;
    phase: number;
    group?: THREE.Group;
    mixer?: THREE.AnimationMixer;
    accum: number;
    baseY?: number;
    baseRotY?: number;
    knock: NpcKnockdownState;
  }> = [];
  private cfdGroup: THREE.Group | null = null;
  private readonly cfdMixers: THREE.AnimationMixer[] = [];
  private cfdAccum = 0;
  private planetTempMat: THREE.MeshStandardMaterial | null = null;
  private readonly nightWarmMats: THREE.MeshStandardMaterial[] = [];
  private readonly polyActors: Array<{
    group: THREE.Object3D;
    mixer: THREE.AnimationMixer;
    x: number;
    z: number;
    accum: number;
    baseY?: number;
    baseRotY?: number;
    knock: NpcKnockdownState;
  }> = [];
  private readonly polyBikeRacks: Array<{ group: THREE.Group; visual: THREE.Group }> = [];
  private readonly polyHouses: Array<{ relPath: string; x: number; z: number; rotY: number; scale: number }> = [];
  private polyHospitalPlot: THREE.Group | null = null;

  private readonly roadMat: THREE.MeshStandardMaterial;
  private readonly roadMats: THREE.MeshStandardMaterial[] = [];
  private readonly pavingTileTransforms: PolyInstanceTransform[] = [];
  private readonly groundGrassTransforms: PolyInstanceTransform[] = [];
  private readonly groundGravelTransforms: PolyInstanceTransform[] = [];
  private readonly groundDirtTransforms: PolyInstanceTransform[] = [];
  private readonly groundSandTransforms: PolyInstanceTransform[] = [];
  private readonly waterMats: THREE.ShaderMaterial[] = [];
  private readonly treeShadowEntries: Array<{ x: number; y: number; z: number; scale: number }> = [];
  private treeShadowDecalMat: THREE.MeshBasicMaterial | null = null;
  private treeShadowDecals: THREE.InstancedMesh | null = null;
  private grassTuftsInst: THREE.InstancedMesh | null = null;
  private readonly pyramidLedMats: THREE.MeshBasicMaterial[] = [];
  private readonly trafficLights: TrafficLightRig[] = [];
  private readonly lrtTrains: Array<{ group: THREE.Group; x: number; dir: 1 | -1; speed: number }> = [];
  private readonly anglers: AnglerAnim[] = [];
  readonly watercrafts: WatercraftAnim[] = [];
  private gravelRaceBarriersGroup: THREE.Group | null = null;
  private courierModeActive = false;

  private readonly dummy = new THREE.Object3D();

  constructor() {
    this.dummy.rotation.order = 'YXZ';

    // 10x10 tiled ground-tile-grass.glb base terrain
    for (let gx = 0; gx < 10; gx++) {
      for (let gz = 0; gz < 10; gz++) {
        this.groundGrassTransforms.push({
          x: -1260 + gx * 280,
          y: -0.35,
          z: -1260 + gz * 280,
          rotY: 0,
          scale: 1,
          scaleX: 140,
          scaleY: 1,
          scaleZ: 140,
        });
      }
    }

    // 5x5 tiled ground-tile-gravel.glb urban apron beneath city blocks (east of Hutan Kota)
    for (let ax = 0; ax < 5; ax++) {
      for (let az = 0; az < 5; az++) {
        this.groundGravelTransforms.push({
          x: -226 + ax * 138,
          y: -0.32,
          z: -284 + az * 153,
          rotY: 0,
          scale: 1,
          scaleX: 69,
          scaleY: 1,
          scaleZ: 76.5,
        });
      }
    }

    const baseRoadTex = makeAsphaltRoadTexture();
    this.roadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: baseRoadTex,
      roughness: 0.86,
      metalness: 0.08,
    });
    patchAsphaltAndCloudMaterial(this.roadMat);

    const plazaMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makePlazaIntersectionTexture(),
      roughness: 0.86,
    });
    patchAsphaltAndCloudMaterial(plazaMat);
    this.roadMats.push(this.roadMat, plazaMat);

    const conblockMat = new THREE.MeshStandardMaterial({
      color: 0x6b6359,
      roughness: 0.92,
    });
    patchCloudShadowMaterial(conblockMat, false);

    const sidewalkMat = makeWorldSidewalkMaterial();
    this.sidewalkMat = sidewalkMat;

    // Core Infrastructure
    this.buildRoadGrid(baseRoadTex, plazaMat, sidewalkMat, conblockMat);
    this.buildBundaranPiramida(baseRoadTex);
    this.buildFlyover(baseRoadTex);
    this.buildKalimalangCanal(baseRoadTex, conblockMat);
    this.buildKalimalangLife();
    this.buildLRTJabodebek();

    // Iconic Real-World Bekasi Landmarks
    this.buildStadionAndTugu();
    this.buildAlunAlun(conblockMat);
    this.buildBekasiMallsAndMasjid();
    this.buildGangHarapanAndBusiness(conblockMat);
    this.buildCoffeeCorridor();

    // Dense Streetscape, Rukos, Towers, Gantries, Signals, PLN & Trees
    this.buildBekasiIndonesiaCulture();
    this.buildDenseBekasiStreetscape();
    this.buildHutanKotaGravel();
    this.buildBekasiLoopPoints();
    this.buildRaceClubHubs();
    this.buildCityOutskirts();
    this.buildRppjGantries();
    this.buildTrafficLights();
    this.buildParkBenches();
    this.buildPolesAndWires();

    // Freeze all static city/park/road/canal/LRT geometry before adding dynamic actors
    const dynamicExclude = new Set<THREE.Object3D>();
    for (const t of this.lrtTrains) dynamicExclude.add(t.group);
    for (const w of this.watercrafts) dynamicExclude.add(w.group);
    for (const a of this.anglers) {
      dynamicExclude.add(a.rodPivot);
      dynamicExclude.add(a.bobber);
      dynamicExclude.add(a.ripple);
    }
    for (const s of this.smokePuffs) dynamicExclude.add(s.mesh);
    for (const a of this.polyActors) dynamicExclude.add(a.group);
    for (const p of this.pakOgahList) if (p.group) dynamicExclude.add(p.group);
    if (this.cfdGroup) dynamicExclude.add(this.cfdGroup);
    if (this.clubCheckpointMesh) dynamicExclude.add(this.clubCheckpointMesh);
    if (this.clubNextCheckpointMesh) dynamicExclude.add(this.clubNextCheckpointMesh);
    for (const mk of this.interactionMarkers) dynamicExclude.add(mk.group);
    for (const child of this.group.children) {
      freezeStaticSubtree(child, dynamicExclude);
    }

    // 6 Discovery Spots, Segments, Racks, Drama & Roaming Peloton
    this.buildSpots();
    this.buildSegments();
    this.buildRacksAndMissionBoards();
    this.buildGangHarapanDrama();
    this.buildPhotographers();
    this.buildRoamingPleton();

    // Bustling Traffic, Pedestrians, Crowds & Morning Birds
    this.buildCityBuses();
    this.buildAmbientTraffic();
    this.buildStaticCrowds();
    buildInstancedPolyModel(POLY_UTILITIES.pavingTile, this.pavingTileTransforms, this.group);
    buildInstancedPolyModel(POLY_UTILITIES.groundTileGrass, this.groundGrassTransforms, this.group);
    buildInstancedPolyModel(POLY_UTILITIES.groundTileGravel, this.groundGravelTransforms, this.group);
    buildInstancedPolyModel(POLY_UTILITIES.groundTileDirt, this.groundDirtTransforms, this.group);
    buildInstancedPolyModel(POLY_UTILITIES.groundTileSand, this.groundSandTransforms, this.group);
    this.buildTreeCanopyShadows();
    this.buildGrassTufts();
    this.attachPolyMollyEnhancements();
    this.buildPedWaypointGraph();
    this.initPedestrians(38);
  }

  private buildBekasiLoopPoints(): void {
    const pts: THREE.Vector3[] = [];
    const pushSeg = (x0: number, z0: number, x1: number, z1: number, steps: number): void => {
      for (let i = 0; i < steps; i++) {
        const u = i / steps;
        pts.push(new THREE.Vector3(THREE.MathUtils.lerp(x0, x1, u), 0.05, THREE.MathUtils.lerp(z0, z1, u)));
      }
    };
    pushSeg(-235, 256.5, 276.5, 256.5, 11);
    pushSeg(276.5, 256.5, 276.5, -276.5, 11);
    pushSeg(276.5, -283.5, 45, -283.5, 5);
    for (let i = 0; i <= 5; i++) {
      const a = (i / 5) * Math.PI;
      pts.push(new THREE.Vector3(Math.cos(a) * 38, 0.05, -280 - Math.sin(a) * 38));
    }
    pushSeg(-45, -283.5, -276.5, -283.5, 5);
    pushSeg(-283.5, -276.5, -283.5, 256.5, 11);
    pushSeg(-276.5, 256.5, -235, 256.5, 2);
    this.bekasiLoopPoints.push(...pts);
  }

  private buildRaceClubHubs(): void {
    const makeStaticRiderState = (
      id: number,
      name: string,
      bikeType: BikeType,
      cyclistId: CyclistId
    ): RacerState => ({
      id,
      name,
      isPlayer: false,
      bikeType,
      cyclistId,
      jerseyColor: '#dc2626',
      accentColor: '#ffffff',
      totalS: 0,
      lat: 0,
      latVel: 0,
      steerAngle: 0,
      speed: 0,
      stamina: 1,
      lean: 0,
      sprinting: false,
      coasting: false,
      drafting: false,
      draftTargetId: -1,
      boostTimer: 0,
      wobbleTimer: 0,
      pedalPhase: 0,
      wheelAngle: 0,
      hopY: 0,
      hopVel: 0,
      hopPitch: 0,
      hopCooldown: 0,
      shortcutId: -1,
      shortcutS: 0,
      shortcutLat: 0,
      surfaceY: 0,
      bellCooldown: 0,
      wheelieAngle: 0,
      wheelieHoldTimer: 0,
      skidAngle: 0,
      skidding: false,
      celebrating: false,
      finished: false,
      finishTime: 0,
      targetLat: 0,
      aiBasePace: 15,
      aiLaneTimer: 0,
      aiSkill: 0.9,
      rank: 1,
    });

    const specs: Array<{
      kind: ClubRaceKind;
      leaderName: string;
      badge: string;
      laps: 1 | 2;
      cx: number;
      cz: number;
      lx: number;
      lz: number;
      yaw: number;
      mx: number;
      mz: number;
      bike: BikeType;
      crewOffsets: Array<[number, number, BikeType, CyclistId]>;
    }> = [
      {
        kind: 'bekasi_loop',
        leaderName: 'Bang Rey',
        badge: 'BEKASI LOOP · 1 LAP',
        laps: 1,
        cx: -248,
        cz: 240,
        lx: -248,
        lz: 243.8,
        yaw: 0,
        mx: -248,
        mz: 247.0,
        bike: 'roadbike',
        crewOffsets: [
          [-250.4, 241.6, 'roadbike', 'cyclist-2'],
          [-245.6, 241.6, 'fixie', 'cyclist-3'],
          [-251.2, 239.4, 'roadbike', 'cyclist-female-1'],
          [-244.8, 239.4, 'fixie', 'cyclist-4'],
        ],
      },
      {
        kind: 'gravel_loop',
        leaderName: 'Mbak Nisa',
        badge: 'GRAVEL LOOP · 1 LAP',
        laps: 1,
        cx: -304,
        cz: 28,
        lx: -306.5,
        lz: 28,
        yaw: -Math.PI * 0.5,
        mx: -309.8,
        mz: 28,
        bike: 'gravel',
        crewOffsets: [
          [-303.8, 30.2, 'gravel', 'cyclist-1'],
          [-303.8, 25.8, 'mtb', 'cyclist-3'],
          [-301.8, 31.4, 'mtb', 'cyclist-female-3'],
          [-301.8, 24.6, 'gravel', 'cyclist-4'],
        ],
      },
    ];

    for (const sp of specs) {
      const hubGrp = new THREE.Group();
      this.group.add(hubGrp);

      const ly = isInForest(sp.lx, sp.lz) ? getForestTerrainY(sp.lx, sp.lz) : 0.05;
      const leaderState = makeStaticRiderState(300, sp.leaderName, sp.bike, sp.kind === 'bekasi_loop' ? 'cyclist-1' : 'cyclist-female-2');
      const leaderMesh = new CyclistMesh(hubGrp, leaderState);
      leaderMesh.setLeaderBadge(sp.badge);
      leaderMesh.updateWorld(leaderState, new THREE.Vector3(sp.lx, ly, sp.lz), sp.yaw, 0);

      const colliders: Array<{ x: number; z: number; r: number }> = [
        { x: sp.lx, z: sp.lz, r: 0.65 },
      ];

      const crewMeshes: CyclistMesh[] = [];
      sp.crewOffsets.forEach(([ox, oz, bType, cId], idx) => {
        const oy = isInForest(ox, oz) ? getForestTerrainY(ox, oz) : 0.05;
        const cState = makeStaticRiderState(310 + idx, `Crew ${idx}`, bType, cId);
        const cMesh = new CyclistMesh(hubGrp, cState);
        cMesh.updateWorld(cState, new THREE.Vector3(ox, oy, oz), sp.yaw + (idx % 2 === 0 ? 0.25 : -0.25), 0);
        crewMeshes.push(cMesh);
        colliders.push({ x: ox, z: oz, r: 0.65 });
      });

      const my = isInForest(sp.mx, sp.mz) ? getForestTerrainY(sp.mx, sp.mz) : 0.05;
      const ringGeo = new THREE.RingGeometry(1.7, 2.15, 28);
      ringGeo.rotateX(-Math.PI / 2);
      const markerRing = new THREE.Mesh(ringGeo, this.redMarkerRingMat);
      markerRing.position.set(sp.mx, my + 0.08, sp.mz);
      const beamGeo = new THREE.CylinderGeometry(1.9, 1.9, 1.6, 24, 1, true);
      const markerBeam = new THREE.Mesh(beamGeo, this.redMarkerBeamMat);
      markerBeam.position.set(sp.mx, my + 0.85, sp.mz);
      hubGrp.add(markerRing, markerBeam);

      this.clubRaceHubs.push({
        kind: sp.kind,
        leaderName: sp.leaderName,
        laps: sp.laps,
        x: sp.mx,
        y: my,
        z: sp.mz,
        radius: 2.6,
        group: hubGrp,
        markerRing,
        markerBeam,
        leaderMesh,
        crewMeshes,
        colliders,
      });
    }

    // Reusable 3D Checkpoint Gate for active Club Races
    const cpGrp = new THREE.Group();
    const ringMat = new THREE.MeshBasicMaterial({ color: 0x22d3ee, side: THREE.DoubleSide, transparent: true, opacity: 0.85 });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(4.2, 0.18, 8, 28, Math.PI), ringMat);
    ring.position.y = 0.2;
    const baseMat = new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.45, side: THREE.DoubleSide, depthWrite: false });
    const baseStrip = new THREE.Mesh(new THREE.PlaneGeometry(8.4, 1.4), baseMat);
    baseStrip.rotation.x = -Math.PI / 2;
    baseStrip.position.y = 0.08;
    cpGrp.add(ring, baseStrip);
    cpGrp.visible = false;
    this.group.add(cpGrp);
    this.clubCheckpointMesh = cpGrp;

    const nextGeo = new THREE.RingGeometry(1.8, 2.4, 24);
    nextGeo.rotateX(-Math.PI / 2);
    const nextMesh = new THREE.Mesh(
      nextGeo,
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.45, side: THREE.DoubleSide })
    );
    nextMesh.visible = false;
    this.group.add(nextMesh);
    this.clubNextCheckpointMesh = nextMesh;
  }

  setOfflineClubHubsVisible(visible: boolean): void {
    for (const hub of this.clubRaceHubs) {
      hub.group.visible = visible;
    }
  }

  setCourierMode(active: boolean): void {
    this.courierModeActive = active;
    for (const sp of this.spots) {
      sp.ringMesh.visible = false;
      sp.beamMesh.visible = false;
    }
    for (const m of this.interactionMarkers) {
      m.group.visible = !active;
    }
    this.setOfflineClubHubsVisible(!active);
  }

  setGravelRaceBarriersVisible(visible: boolean): void {
    if (this.gravelRaceBarriersGroup) {
      this.gravelRaceBarriersGroup.visible = visible;
    }
  }

  updateClubCheckpointVisuals(curPt: THREE.Vector3 | null, lookAtPt: THREE.Vector3 | null, nextPt: THREE.Vector3 | null): void {
    if (this.clubCheckpointMesh) {
      if (curPt && lookAtPt) {
        this.clubCheckpointMesh.visible = true;
        this.clubCheckpointMesh.position.set(curPt.x, curPt.y, curPt.z);
        this.clubCheckpointMesh.lookAt(lookAtPt.x, curPt.y, lookAtPt.z);
      } else {
        this.clubCheckpointMesh.visible = false;
      }
    }
    if (this.clubNextCheckpointMesh) {
      if (nextPt) {
        this.clubNextCheckpointMesh.visible = true;
        this.clubNextCheckpointMesh.position.set(nextPt.x, nextPt.y + 0.14, nextPt.z);
      } else {
        this.clubNextCheckpointMesh.visible = false;
      }
    }
  }

  private isClearOfLayout(x: number, z: number, pad = 0, allowGangHarapan = false): boolean {
    // Roads & intersections
    if (Math.abs(x) < 16 + pad) return false;
    if (Math.abs(x + 280) < 16 + pad) return false;
    if (Math.abs(x - 280) < 16 + pad) return false;
    if (Math.abs(z) < 16 + pad) return false;
    if (Math.abs(z + 280) < 16 + pad) return false;
    if (Math.abs(z - 260) < 16 + pad) return false;

    // Flyover KH Noer Ali & Bundaran
    if (Math.abs(x - FLYOVER_X) < 16 + pad && z > -275 && z < 265) return false;
    if (Math.hypot(x, z + 280) < 52 + pad) return false;

    // Kanal Kalimalang & Waterfront
    if (z > 270 - pad && z < 358 + pad) return false;

    // Elevated LRT Jabodebek corridor
    if (z > 224 - pad && z < 244 + pad) return false;

    // Gang Harapan
    if (!allowGangHarapan && z > -152 - pad && z < -128 + pad && x > 10 && x < 270) return false;

    // Stadion Patriot & Tugu Patriot
    if (Math.hypot(x + 140, z + 140) < 68 + pad) return false;
    if (Math.hypot(x + 44, z + 44) < 15 + pad) return false;

    // Alun-Alun M. Hasibuan & Masjid Agung Al-Barkah
    if (x > -256 - pad && x < -28 + pad && z > 24 - pad && z < 236 + pad) return false;

    // Kopdes Merah Putih forecourt & SPBU Bekasi forecourt
    if (x > -46 - pad && x < -15 + pad && z > -106 - pad && z < -86 + pad) return false;
    if (x > 16 - pad && x < 47 + pad && z > 141 - pad && z < 163 + pad) return false;

    // Hutan Kota & Gravel Park Bekasi
    if (x < -292 + pad && z > -268 - pad && z < 248 + pad) return false;

    // Hero Malls (SMB, Grand Met, MM, BCP)
    if (x > 62 - pad && x < 158 + pad && z > -368 - pad && z < -316 + pad) return false;
    if (x > 88 - pad && x < 192 + pad && z > 362 - pad && z < 414 + pad) return false;
    if (x > -188 - pad && x < -92 + pad && z > 362 - pad && z < 414 + pad) return false;
    if (x > 174 - pad && x < 230 + pad && z > -75 - pad && z < -29 + pad) return false;

    // Existing circles & coffee shops
    for (const c of this.circles) {
      if (Math.hypot(x - c.x, z - c.z) < c.r + pad + 4) return false;
    }

    // Existing AABB buildings & stalls
    for (const b of this.aabbs) {
      if (
        allowGangHarapan &&
        b.maxZ - b.minZ < 1.0 &&
        Math.abs((b.minZ + b.maxZ) * 0.5 + 140) < 5
      ) {
        continue;
      }
      if (
        x > b.minX - pad - 2 &&
        x < b.maxX + pad + 2 &&
        z > b.minZ - pad - 2 &&
        z < b.maxZ + pad + 2
      ) {
        return false;
      }
    }
    return true;
  }

  private addRoadStrip(
    x: number,
    y: number,
    z: number,
    width: number,
    length: number,
    axis: 'x' | 'z',
    baseTex: THREE.CanvasTexture
  ): void {
    const tex = baseTex.clone();
    tex.needsUpdate = true;
    tex.repeat.set(1, Math.max(1, length / 18));
    const mat = this.roadMat.clone();
    mat.map = tex;
    patchAsphaltAndCloudMaterial(mat);
    this.roadMats.push(mat);
    const geo = new THREE.PlaneGeometry(width, length);
    geo.rotateX(-Math.PI / 2);
    if (axis === 'x') geo.rotateY(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  private buildRoadGrid(
    baseRoadTex: THREE.CanvasTexture,
    plazaMat: THREE.MeshStandardMaterial,
    sidewalkMat: THREE.ShaderMaterial,
    conblockMat: THREE.MeshStandardMaterial
  ): void {
    this.addRoadStrip(-402, 0.04, -280, 16, 716, 'x', baseRoadTex);
    this.addRoadStrip(402, 0.04, -280, 16, 716, 'x', baseRoadTex);
    this.addRoadStrip(234, 0.04, 0, 16, 1052, 'x', baseRoadTex);
    this.addRoadStrip(0, 0.04, 260, 16, 1520, 'x', baseRoadTex);

    this.addRoadStrip(-280, 0.045, -224, 16, 992, 'z', baseRoadTex);
    this.addRoadStrip(280, 0.045, -224, 16, 992, 'z', baseRoadTex);
    this.addRoadStrip(0, 0.045, 18, 16, 512, 'z', baseRoadTex);
    this.addRoadStrip(0, 0.045, -521, 16, 398, 'z', baseRoadTex);

    const plazaGeo = new THREE.PlaneGeometry(16, 16);
    plazaGeo.rotateX(-Math.PI / 2);
    const crossings: Array<[number, number]> = [
      [-280, -280],
      [280, -280],
      [-280, 0],
      [0, 0],
      [280, 0],
      [-280, 260],
      [0, 260],
      [280, 260],
    ];
    for (const [cx, cz] of crossings) {
      const p = new THREE.Mesh(plazaGeo, plazaMat);
      p.position.set(cx, 0.052, cz);
      p.receiveShadow = true;
      this.group.add(p);
    }

    const spans: Array<[number, number, number, number]> = [];
    const addSpan = (cx: number, cz: number, w: number, l: number): void => {
      spans.push([cx, cz, w, l]);
    };

    const bundInR = 44.0;
    const bundOutR = 48.2;
    const bundInEdge = Math.sqrt(bundInR * bundInR - 8.0 * 8.0);
    const bundSeam = Math.sqrt(bundOutR * bundOutR - 12.2 * 12.2);

    // EW sidewalk spans (4.2m wide covering +/-8.0m .. +/-12.2m)
    // West block: x in [-267.8, -bundSeam]; East block: x in [bundSeam, 267.8] around Bundaran
    for (const zRoad of [-280, 0, 260]) {
      for (const sSide of [-1, 1]) {
        const sz = zRoad + sSide * 10.1;
        // West block
        if (zRoad === -280) {
          addSpan(-(267.8 + bundSeam) * 0.5, sz, 267.8 - bundSeam, 4.2);
        } else if (zRoad === 0 && sSide === 1) {
          // Leave opening for Alun-Alun NS promenade at x = -140 (+/-6.5m)
          addSpan(-207.15, sz, 121.3, 4.2);
          addSpan(-72.85, sz, 121.3, 4.2);
        } else if (zRoad === 260 && sSide === -1) {
          addSpan(-207.15, sz, 121.3, 4.2);
          addSpan(-72.85, sz, 121.3, 4.2);
        } else {
          addSpan(-140, sz, 255.6, 4.2);
        }

        // East block
        if (zRoad === -280) {
          if (sSide === -1) {
            addSpan((bundSeam + 267.8) * 0.5, sz, 267.8 - bundSeam, 4.2);
          } else {
            // Split around Bundaran & Flyover north connector (x = 140 +/- 12.2 for rounded corners)
            addSpan((bundSeam + 127.8) * 0.5, sz, 127.8 - bundSeam, 4.2);
            addSpan(210.0, sz, 115.6, 4.2);
          }
        } else if (zRoad === 260 && sSide === -1) {
          // Split around Flyover south connector (x = 140 +/- 12.2 for rounded corners)
          addSpan(70.0, sz, 115.6, 4.2);
          addSpan(210.0, sz, 115.6, 4.2);
        } else {
          addSpan(140, sz, 255.6, 4.2);
        }

        // Outer ends terminated cleanly at city-limit portals
        if (zRoad !== 0) {
          addSpan(-336.1, sz, 87.8, 4.2);
        }
        addSpan(331.1, sz, 77.8, 4.2);
      }
    }

    // NS sidewalk spans
    for (const xRoad of [-280, 0, 280]) {
      for (const sSide of [-1, 1]) {
        const sx = xRoad + sSide * 10.1;
        // North block (z in [-267.8, -12.2])
        if (xRoad === 0) {
          // Connect flush to Bundaran curve (zTop = -280 + bundSeam) and leave opening for Gang Harapan
          const zTop = -280 + bundSeam;
          if (sSide === 1) {
            addSpan(sx, (zTop - 144.0) * 0.5, 4.2, -144.0 - zTop);
            addSpan(sx, -74.1, 4.2, 123.8);
          } else {
            addSpan(sx, (zTop - 12.2) * 0.5, 4.2, -12.2 - zTop);
          }
          // North outer-end NS sidewalks beyond Bundaran
          const zBot = -280 - bundSeam;
          addSpan(sx, (-342.0 + zBot) * 0.5, 4.2, zBot + 342.0);
        } else if (xRoad === 280 && sSide === -1) {
          // Gang Harapan entrance on West side of Jl. Harapan Indah
          addSpan(sx, -205.9, 4.2, 123.8);
          addSpan(sx, -74.1, 4.2, 123.8);
          addSpan(sx, -317.1, 4.2, 49.8);
        } else if (xRoad === -280 && sSide === -1) {
          // Leave opening for Hutan Kota North connector at z = -140 (+/- 7m)
          addSpan(sx, -207.4, 4.2, 120.8);
          addSpan(sx, -72.6, 4.2, 120.8);
          addSpan(sx, -317.1, 4.2, 49.8);
        } else {
          addSpan(sx, -140, 4.2, 255.6);
          addSpan(sx, -317.1, 4.2, 49.8);
        }

        // South block (z in [12.2, 247.8])
        if ((xRoad === -280 && sSide === 1) || (xRoad === 0 && sSide === -1)) {
          // Leave opening for Alun-Alun EW promenade at z = 130 (+/-6.5m)
          addSpan(sx, 67.85, 4.2, 111.3);
          addSpan(sx, 192.15, 4.2, 111.3);
        } else if (xRoad === -280 && sSide === -1) {
          // Leave opening for Hutan Kota South connector at z = 130 (+/- 7m)
          addSpan(sx, 67.6, 4.2, 110.8);
          addSpan(sx, 192.4, 4.2, 110.8);
        } else {
          addSpan(sx, 130, 4.2, 235.6);
        }
      }
    }

    // 32 Intersection Corner Pads: register collision boxes, render rounded curb-corner.glb + quarter-circle pads
    const cornerPadTransforms: Array<{ x: number; y: number; z: number; rotY: number }> = [];
    const curbCornerTransforms: PolyInstanceTransform[] = [];
    const pushCorner = (cx: number, cz: number, sx: -1 | 1, sz: -1 | 1): void => {
      const px = cx + sx * 10.1;
      const pz = cz + sz * 10.1;
      this.sidewalkBoxes.push({
        minX: px - 2.1,
        maxX: px + 2.1,
        minZ: pz - 2.1,
        maxZ: pz + 2.1,
      });
      const padRotY =
        sx === -1 && sz === 1
          ? 0
          : sx === -1 && sz === -1
            ? -Math.PI * 0.5
            : sx === 1 && sz === 1
              ? Math.PI * 0.5
              : Math.PI;
      cornerPadTransforms.push({
        x: cx + sx * 12.2,
        y: -0.382,
        z: cz + sz * 12.2,
        rotY: padRotY,
      });
      const curbRotY =
        sx === -1 && sz === -1
          ? 0
          : sx === -1 && sz === 1
            ? Math.PI * 0.5
            : sx === 1 && sz === 1
              ? Math.PI
              : -Math.PI * 0.5;
      curbCornerTransforms.push({
        x: px,
        y: 0.056,
        z: pz,
        rotY: curbRotY,
        scale: 4.2,
        scaleY: 1.55,
      });
    };

    for (const [cx, cz] of crossings) {
      for (const sx of [-1, 1] as const) {
        for (const sz of [-1, 1] as const) {
          pushCorner(cx, cz, sx, sz);
        }
      }
    }

    // 4 curbCorner + pad pieces at Flyover T-junction mouths
    pushCorner(FLYOVER_X, -280, -1, 1);
    pushCorner(FLYOVER_X, -280, 1, 1);
    pushCorner(FLYOVER_X, 260, -1, -1);
    pushCorner(FLYOVER_X, 260, 1, -1);
    buildInstancedPolyModel(POLY_UTILITIES.curbCorner, curbCornerTransforms, this.group);

    const cornerShape = new THREE.Shape();
    cornerShape.moveTo(0, 0);
    cornerShape.lineTo(3.62, 0);
    cornerShape.absarc(0, 0, 3.62, 0, Math.PI * 0.5, false);
    cornerShape.closePath();
    const cornerPadGeo = new THREE.ExtrudeGeometry(cornerShape, {
      depth: 0.6,
      bevelEnabled: false,
      curveSegments: 16,
    });
    cornerPadGeo.rotateX(-Math.PI / 2);
    const cornerPadMat = new THREE.MeshStandardMaterial({ color: 0xa29c92, roughness: 0.88 });
    const cornerPadInst = new THREE.InstancedMesh(cornerPadGeo, cornerPadMat, cornerPadTransforms.length);
    cornerPadInst.frustumCulled = false;
    cornerPadInst.receiveShadow = true;
    cornerPadTransforms.forEach((cp, idx) => {
      this.dummy.position.set(cp.x, cp.y, cp.z);
      this.dummy.rotation.set(0, cp.rotY, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      cornerPadInst.setMatrixAt(idx, this.dummy.matrix);
    });
    cornerPadInst.instanceMatrix.needsUpdate = true;
    this.group.add(cornerPadInst);

    const swGeo = new THREE.BoxGeometry(1, 0.6, 1);
    const swInst = new THREE.InstancedMesh(swGeo, sidewalkMat, spans.length);
    swInst.frustumCulled = false;
    swInst.receiveShadow = true;
    spans.forEach(([cx, cz, w, l], idx) => {
      this.sidewalkBoxes.push({
        minX: cx - w * 0.5,
        maxX: cx + w * 0.5,
        minZ: cz - l * 0.5,
        maxZ: cz + l * 0.5,
      });
      this.dummy.position.set(cx, -0.08, cz);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(w, 1, l);
      this.dummy.updateMatrix();
      swInst.setMatrixAt(idx, this.dummy.matrix);

      if (w > l) {
        const nearestZ = Math.abs(cz + 280) < Math.abs(cz) && Math.abs(cz + 280) < Math.abs(cz - 260)
          ? -280
          : Math.abs(cz) < Math.abs(cz - 260)
            ? 0
            : 260;
        const sSide = cz > nearestZ ? 1 : -1;
        const tz = cz + sSide * 0.22;
        const n = Math.max(1, Math.round(w / 3.72));
        const step = w / n;
        for (let i = 0; i < n; i++) {
          this.pavingTileTransforms.push({
            x: cx - w * 0.5 + (i + 0.5) * step,
            y: 0.221,
            z: tz,
            rotY: 0,
            scale: 1,
            scaleX: step * 0.5,
            scaleY: 1,
            scaleZ: 1.86,
          });
        }
      } else {
        const nearestX = Math.abs(cx + 280) < Math.abs(cx) && Math.abs(cx + 280) < Math.abs(cx - 280)
          ? -280
          : Math.abs(cx) < Math.abs(cx - 280)
            ? 0
            : 280;
        const sSide = cx > nearestX ? 1 : -1;
        const tx = cx + sSide * 0.22;
        const n = Math.max(1, Math.round(l / 3.72));
        const step = l / n;
        for (let i = 0; i < n; i++) {
          this.pavingTileTransforms.push({
            x: tx,
            y: 0.221,
            z: cz - l * 0.5 + (i + 0.5) * step,
            rotY: 0,
            scale: 1,
            scaleX: 1.86,
            scaleY: 1,
            scaleZ: step * 0.5,
          });
        }
      }
    });
    swInst.instanceMatrix.needsUpdate = true;
    this.group.add(swInst);

    // 4 Curved Bundaran Piramida Sidewalk Quadrants connecting straight N/S/E/W sidewalks
    const bundShape = new THREE.Shape();
    const aInStart = Math.atan2(bundInEdge, 8.0);
    const aInEnd = Math.atan2(8.0, bundInEdge);
    const aOutStart = Math.atan2(12.2, bundSeam);
    const aOutEnd = Math.atan2(bundSeam, 12.2);
    bundShape.moveTo(8.0, bundSeam);
    bundShape.lineTo(8.0, bundInEdge);
    bundShape.absarc(0, 0, bundInR, aInStart, aInEnd, true);
    bundShape.lineTo(bundSeam, 8.0);
    bundShape.lineTo(bundSeam, 12.2);
    bundShape.absarc(0, 0, bundOutR, aOutStart, aOutEnd, false);
    bundShape.closePath();

    const bundGeo = new THREE.ExtrudeGeometry(bundShape, {
      depth: 0.6,
      bevelEnabled: false,
      curveSegments: 24,
    });
    bundGeo.rotateX(-Math.PI / 2);
    for (let k = 0; k < 4; k++) {
      const bundMesh = new THREE.Mesh(bundGeo, sidewalkMat);
      bundMesh.position.set(0, -0.38, -280);
      bundMesh.rotation.y = k * Math.PI * 0.5;
      this.group.add(bundMesh);

      const qStart = aOutStart + k * Math.PI * 0.5;
      const qEnd = aOutEnd + k * Math.PI * 0.5;
      for (let i = 0; i < 12; i++) {
        const ang = THREE.MathUtils.lerp(qStart, qEnd, (i + 0.5) / 12);
        this.pavingTileTransforms.push({
          x: Math.cos(ang) * 46.3,
          y: 0.221,
          z: -280 - Math.sin(ang) * 46.3,
          rotY: ang,
          scale: 1,
          scaleX: 1.75,
          scaleY: 1,
          scaleZ: 1.85,
        });
      }
    }

    // 3D 1-stripe crosswalk.glb (0.5m x 3.0m) at all 8 crossings + 2 Flyover T-junctions
    const crosswalkTransforms: PolyInstanceTransform[] = [];
    for (const [cx, cz] of crossings) {
      for (let i = 0; i < 14; i++) {
        const off = -6.5 + i * 1.0;
        crosswalkTransforms.push(
          { x: cx + off, y: 0.055, z: cz - 9.6, rotY: 0, scale: 1, scaleZ: 0.85 },
          { x: cx + off, y: 0.055, z: cz + 9.6, rotY: 0, scale: 1, scaleZ: 0.85 },
          { x: cx - 9.6, y: 0.055, z: cz + off, rotY: Math.PI * 0.5, scale: 1, scaleZ: 0.85 },
          { x: cx + 9.6, y: 0.055, z: cz + off, rotY: Math.PI * 0.5, scale: 1, scaleZ: 0.85 }
        );
      }
    }
    for (let i = 0; i < 14; i++) {
      const off = -6.5 + i * 1.0;
      crosswalkTransforms.push(
        { x: FLYOVER_X - 9.6, y: 0.055, z: -280 + off, rotY: Math.PI * 0.5, scale: 1, scaleZ: 0.8 },
        { x: FLYOVER_X + 9.6, y: 0.055, z: -280 + off, rotY: Math.PI * 0.5, scale: 1, scaleZ: 0.8 },
        { x: FLYOVER_X - 9.6, y: 0.055, z: 260 + off, rotY: Math.PI * 0.5, scale: 1, scaleZ: 0.8 },
        { x: FLYOVER_X + 9.6, y: 0.055, z: 260 + off, rotY: Math.PI * 0.5, scale: 1, scaleZ: 0.8 }
      );
    }
    for (let i = 0; i < 12; i++) {
      const off = -5.5 + i * 1.0;
      crosswalkTransforms.push(
        { x: FLYOVER_X + off, y: 0.055, z: -280 + 9.4, rotY: 0, scale: 1, scaleZ: 0.8 },
        { x: FLYOVER_X + off, y: 0.055, z: 260 - 9.4, rotY: 0, scale: 1, scaleZ: 0.8 }
      );
    }
    buildInstancedPolyModel(POLY_UTILITIES.crosswalk, crosswalkTransforms, this.group);

    // 3D ground-marking-line.glb along EW & NS roads (2 clean lane dividers)
    const laneLineTransforms: PolyInstanceTransform[] = [];
    for (const zRoad of [-280, 0, 260]) {
      const startX = zRoad === 0 ? -266 : -352;
      for (let x = startX; x <= 352; x += 8.0) {
        if (crossings.some(([cx, cz]) => cz === zRoad && Math.abs(x - cx) < 13.2)) continue;
        if (Math.hypot(x, zRoad + 280) < 48.5) continue;
        if (zRoad !== 0 && Math.abs(x - FLYOVER_X) < 12.5) continue;
        for (const laneOff of [-2.85, 2.85]) {
          laneLineTransforms.push({
            x,
            y: 0.046,
            z: zRoad + laneOff,
            rotY: Math.PI * 0.5,
            scale: 1,
            scaleX: 0.6,
            scaleY: 0.55,
            scaleZ: 0.5,
          });
        }
      }
    }
    for (const xRoad of [-280, 0, 280]) {
      for (let z = -332; z <= 248; z += 8.0) {
        if (crossings.some(([cx, cz]) => cx === xRoad && Math.abs(z - cz) < 13.2)) continue;
        if (Math.hypot(xRoad, z + 280) < 48.5) continue;
        for (const laneOff of [-2.85, 2.85]) {
          laneLineTransforms.push({
            x: xRoad + laneOff,
            y: 0.051,
            z,
            rotY: 0,
            scale: 1,
            scaleX: 0.6,
            scaleY: 0.55,
            scaleZ: 0.5,
          });
        }
      }
    }
    buildInstancedPolyModel(POLY_UTILITIES.groundMarkingLine, laneLineTransforms, this.group);

    // 3D ground-marking-arrow.glb along green left-hand bike lanes
    const bikeArrowTransforms: PolyInstanceTransform[] = [];
    for (const zRoad of [-280, 0, 260]) {
      const startX = zRoad === 0 ? -256 : -344;
      for (let x = startX; x <= 344; x += 36) {
        if (crossings.some(([cx, cz]) => cz === zRoad && Math.abs(x - cx) < 18)) continue;
        if (Math.hypot(x, zRoad + 280) < 54) continue;
        if (zRoad !== 0 && Math.abs(x - FLYOVER_X) < 16) continue;
        bikeArrowTransforms.push(
          { x, y: 0.048, z: zRoad - 6.625, rotY: Math.PI * 0.5, scale: 1, scaleX: 0.78, scaleY: 1, scaleZ: 0.88 },
          { x, y: 0.048, z: zRoad + 6.625, rotY: -Math.PI * 0.5, scale: 1, scaleX: 0.78, scaleY: 1, scaleZ: 0.88 }
        );
      }
    }
    for (const xRoad of [-280, 0, 280]) {
      for (let z = -324; z <= 236; z += 36) {
        if (crossings.some(([cx, cz]) => cx === xRoad && Math.abs(z - cz) < 18)) continue;
        if (Math.hypot(xRoad, z + 280) < 54) continue;
        bikeArrowTransforms.push(
          { x: xRoad + 6.625, y: 0.053, z, rotY: 0, scale: 1, scaleX: 0.78, scaleY: 1, scaleZ: 0.88 },
          { x: xRoad - 6.625, y: 0.053, z, rotY: Math.PI, scale: 1, scaleX: 0.78, scaleY: 1, scaleZ: 0.88 }
        );
      }
    }
    buildInstancedPolyModel(POLY_UTILITIES.groundMarkingArrow, bikeArrowTransforms, this.group);

    // 3D drain-cover.glb along road gutters
    const drainCoverTransforms: PolyInstanceTransform[] = [];
    for (const zRoad of [-280, 0, 260]) {
      const startX = zRoad === 0 ? -252 : -340;
      for (let x = startX; x <= 340; x += 32) {
        if (crossings.some(([cx, cz]) => cz === zRoad && Math.abs(x - cx) < 18)) continue;
        if (Math.hypot(x, zRoad + 280) < 52) continue;
        if (zRoad !== 0 && Math.abs(x - FLYOVER_X) < 14) continue;
        for (const curbOff of [-7.45, 7.45]) {
          drainCoverTransforms.push({
            x,
            y: 0.046,
            z: zRoad + curbOff,
            rotY: 0,
            scale: 0.95,
          });
        }
      }
    }
    for (const xRoad of [-280, 0, 280]) {
      for (let z = -320; z <= 240; z += 32) {
        if (crossings.some(([cx, cz]) => cx === xRoad && Math.abs(z - cz) < 18)) continue;
        if (Math.hypot(xRoad, z + 280) < 52) continue;
        for (const curbOff of [-7.45, 7.45]) {
          drainCoverTransforms.push({
            x: xRoad + curbOff,
            y: 0.051,
            z,
            rotY: Math.PI * 0.5,
            scale: 0.95,
          });
        }
      }
    }
    buildInstancedPolyModel(POLY_UTILITIES.drainCover, drainCoverTransforms, this.group);

    // South Kalimalang Waterfront Bike Path (z = +342)
    const wfGeo = new THREE.PlaneGeometry(10, 680);
    wfGeo.rotateX(-Math.PI / 2);
    wfGeo.rotateY(Math.PI / 2);
    const wf = new THREE.Mesh(wfGeo, conblockMat);
    wf.position.set(0, 0.05, 342);
    this.group.add(wf);
    for (let wx = -337.5; wx <= 337.5; wx += 5) {
      for (const wz of [339.5, 344.5]) {
        this.pavingTileTransforms.push({
          x: wx,
          y: 0.062,
          z: wz,
          rotY: 0,
          scale: 2.5,
          scaleY: 1,
        });
      }
    }

    // Cap both ends of South Kalimalang Waterfront with concrete bollard rows
    const wfBolGeo = new THREE.CylinderGeometry(0.18, 0.22, 0.9, 8);
    const wfBolMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.65 });
    for (const bx of [-340, 340]) {
      for (const bz of [337.8, 340.6, 343.4, 346.2]) {
        const bol = new THREE.Mesh(wfBolGeo, wfBolMat);
        bol.position.set(bx, 0.45, bz);
        this.group.add(bol);
        this.propGrid.add({ x: bx, z: bz, r: 0.26 });
      }
    }
  }

  private buildBundaranPiramida(baseRoadTex: THREE.CanvasTexture): void {
    const cx = 0;
    const cz = -280;

    const ringGeo = new THREE.RingGeometry(26, 44, 48);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(
      ringGeo,
      new THREE.MeshStandardMaterial({ color: 0x2a2f38, roughness: 0.85 })
    );
    ring.position.set(cx, 0.055, cz);
    ring.receiveShadow = true;
    this.group.add(ring);

    const lineGeo = new THREE.RingGeometry(34.6, 35.3, 48);
    lineGeo.rotateX(-Math.PI / 2);
    const line = new THREE.Mesh(lineGeo, new THREE.MeshBasicMaterial({ color: 0xf8fafc }));
    line.position.set(cx, 0.06, cz);
    this.group.add(line);

    // Outer-edge green bike lane & white border around Bundaran Piramida
    const bLaneGeo = new THREE.RingGeometry(41.5, 43.8, 48);
    bLaneGeo.rotateX(-Math.PI / 2);
    const bLane = new THREE.Mesh(
      bLaneGeo,
      new THREE.MeshStandardMaterial({ color: 0x198448, roughness: 0.82 })
    );
    bLane.position.set(cx, 0.058, cz);
    const bBorderGeo = new THREE.RingGeometry(41.25, 41.55, 48);
    bBorderGeo.rotateX(-Math.PI / 2);
    const bBorder = new THREE.Mesh(bBorderGeo, new THREE.MeshBasicMaterial({ color: 0xe2e8f0 }));
    bBorder.position.set(cx, 0.059, cz);
    this.group.add(bLane, bBorder);

    const island = new THREE.Mesh(
      new THREE.CylinderGeometry(26, 26.5, 0.55, 36),
      new THREE.MeshStandardMaterial({ color: 0x4b6e48, roughness: 0.9 })
    );
    island.position.set(cx, -0.05, cz);
    this.group.add(island);
    this.circles.push({ x: cx, z: cz, r: 26.2 });

    // Inverted Pyramid Summarecon Bekasi + Color-Kinetic LED strips
    const plaza = new THREE.Mesh(
      new THREE.BoxGeometry(20, 2.0, 20),
      new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.7 })
    );
    plaza.position.set(cx, 1.0, cz);
    const invPyr = new THREE.Mesh(
      new THREE.ConeGeometry(13, 26, 4),
      new THREE.MeshStandardMaterial({ color: 0xd9463e, roughness: 0.28, metalness: 0.45 })
    );
    invPyr.rotation.x = Math.PI;
    invPyr.rotation.y = Math.PI * 0.25;
    invPyr.position.set(cx, 15.0, cz);
    const pyrCap = new THREE.Mesh(
      new THREE.BoxGeometry(19, 1.3, 19),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
    );
    pyrCap.position.set(cx, 28.4, cz);
    this.group.add(plaza, invPyr, pyrCap);

    for (let k = 0; k < 4; k++) {
      const ledMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
      this.pyramidLedMats.push(ledMat);
      const led = new THREE.Mesh(new THREE.BoxGeometry(19.4, 0.55, 0.55), ledMat);
      const ang = (k * Math.PI) / 2;
      led.position.set(cx + Math.sin(ang) * 9.6, 28.4, cz + Math.cos(ang) * 9.6);
      led.rotation.y = ang;
      this.group.add(led);
    }

    this.addRoadStrip(FLYOVER_X, 0.045, -266, 14, 12, 'z', baseRoadTex);
  }

  private buildFlyover(baseRoadTex: THREE.CanvasTexture): void {
    const segs = 64;
    const halfW = 7.0;
    const verts: number[] = [];
    const uvs: number[] = [];
    const idx: number[] = [];
    const railVerts: number[] = [];
    const railIdx: number[] = [];
    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x9aa3ae,
      roughness: 0.78,
      side: THREE.DoubleSide,
    });

    const fTex = baseRoadTex.clone();
    fTex.needsUpdate = true;
    fTex.repeat.set(1, 1);
    fTex.anisotropy = 4;
    const fMat = this.roadMat.clone();
    fMat.map = fTex;
    fMat.side = THREE.DoubleSide;
    this.roadMats.push(fMat);

    for (let i = 0; i <= segs; i++) {
      const z = THREE.MathUtils.lerp(FLYOVER_Z_MIN, FLYOVER_Z_MAX, i / segs);
      const y = getFlyoverHeight(z) + 0.06;
      const dist = z - FLYOVER_Z_MIN;
      verts.push(FLYOVER_X - halfW, y, z, FLYOVER_X + halfW, y, z);
      uvs.push(0, dist / 18, 1, dist / 18);

      const yTop = y + 0.92;
      const yBot = y - 0.65;
      railVerts.push(
        FLYOVER_X - halfW, yBot, z,
        FLYOVER_X - halfW, yTop, z,
        FLYOVER_X + halfW, yBot, z,
        FLYOVER_X + halfW, yTop, z
      );

      if (i < segs) {
        const a = i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        const r = i * 4;
        railIdx.push(
          r + 0, r + 4, r + 1, r + 4, r + 5, r + 1,
          r + 2, r + 3, r + 6, r + 6, r + 3, r + 7
        );
      }

      if (i % 7 === 0 && y > 3.2 && Math.abs(z) > 16) {
        const pGeo = new THREE.CylinderGeometry(1.1, 1.35, y + 0.4, 8);
        const pillar = new THREE.Mesh(pGeo, curbMat);
        pillar.position.set(FLYOVER_X, (y - 0.4) * 0.5, z);
        this.group.add(pillar);
        this.circles.push({ x: FLYOVER_X, z, r: 1.5 });
      }
    }

    // Solid under-ramp & side-wall colliders for low flyover ramp bellies (leaving +/-8m mouths open)
    this.aabbs.push(
      { minX: FLYOVER_X - 6.6, maxX: FLYOVER_X + 6.6, minZ: FLYOVER_Z_MIN + 8, maxZ: FLYOVER_Z_MIN + 48 },
      { minX: FLYOVER_X - 6.6, maxX: FLYOVER_X + 6.6, minZ: FLYOVER_Z_MAX - 48, maxZ: FLYOVER_Z_MAX - 8 }
    );

    const deckGeo = new THREE.BufferGeometry();
    deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    deckGeo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    deckGeo.setIndex(idx);
    deckGeo.computeVertexNormals();
    this.group.add(new THREE.Mesh(deckGeo, fMat));

    const railGeo = new THREE.BufferGeometry();
    railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railVerts, 3));
    railGeo.setIndex(railIdx);
    railGeo.computeVertexNormals();
    this.group.add(new THREE.Mesh(railGeo, curbMat));

    this.addRoadStrip(FLYOVER_X, 0.045, 246, 14, 12, 'z', baseRoadTex);

    const tJuncMat = new THREE.MeshStandardMaterial({
      map: makeTJunctionTexture(),
      roughness: 0.85,
    });
    const tJuncGeo = new THREE.PlaneGeometry(16, 16);
    tJuncGeo.rotateX(-Math.PI / 2);
    const tNorth = new THREE.Mesh(tJuncGeo, tJuncMat);
    tNorth.position.set(FLYOVER_X, 0.052, -280);
    const tSouth = new THREE.Mesh(tJuncGeo, tJuncMat);
    tSouth.position.set(FLYOVER_X, 0.052, 260);
    tSouth.rotation.y = Math.PI;
    this.group.add(tNorth, tSouth);
  }

  private buildKalimalangCanal(
    baseRoadTex: THREE.CanvasTexture,
    conblockMat: THREE.MeshStandardMaterial
  ): void {
    const canalWaterMat = createCartoonWaterMaterial({
      uvScale: 0.036,
      waterColor: '#00a8f0',
      waterSpeed: [-0.14, -0.06],
      foamMode: 'uv_y',
      foamWidth: 0.065,
      foamStrength: 0.90,
    });
    this.waterMats.push(canalWaterMat);
    const canalWater = new THREE.Mesh(new THREE.PlaneGeometry(1840, 41), canalWaterMat);
    canalWater.rotation.x = -Math.PI / 2;
    canalWater.position.set(0, -0.16, 305);
    this.group.add(canalWater);

    // Sandy boat pier cove & riverside fishing ledges
    this.groundSandTransforms.push(
      { x: 55, y: 0.058, z: 332, rotY: 0, scale: 1, scaleX: 6.0, scaleY: 1, scaleZ: 5.0 },
      { x: -120, y: 0.058, z: 334, rotY: 0, scale: 1, scaleX: 8.0, scaleY: 1, scaleZ: 3.5 },
      { x: 185, y: 0.058, z: 334, rotY: 0, scale: 1, scaleX: 8.0, scaleY: 1, scaleZ: 3.5 }
    );

    const bankMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ae, roughness: 0.85 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xc83e37, roughness: 0.6 });
    const spans: Array<[number, number]> = [
      [-910, -289],
      [-271, -9],
      [9, 49],
      [61, 271],
      [289, 910],
    ];
    for (const [x1, x2] of spans) {
      const len = x2 - x1;
      const cx = (x1 + x2) * 0.5;
      for (const bz of [284, 326]) {
        // Keep north embankment continuous across [9, 271]; only leave opening at south pier x = 55
        if (bz === 284 && (x1 === 9 || x1 === 61)) continue;
        const wall = new THREE.Mesh(new THREE.BoxGeometry(len, 2.2, 2.4), bankMat);
        wall.position.set(cx, -0.7, bz);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.55, 0.3), railMat);
        rail.position.set(cx, 0.65, bz);
        this.group.add(wall, rail);
      }
    }
    const northMidWall = new THREE.Mesh(new THREE.BoxGeometry(262, 2.2, 2.4), bankMat);
    northMidWall.position.set(140, -0.7, 284);
    const northMidRail = new THREE.Mesh(new THREE.BoxGeometry(262, 0.55, 0.3), railMat);
    northMidRail.position.set(140, 0.65, 284);
    this.group.add(northMidWall, northMidRail);

    const segs = 24;
    const halfW = 7.0;
    const bTex = baseRoadTex.clone();
    bTex.needsUpdate = true;
    bTex.repeat.set(1, 1);
    bTex.anisotropy = 4;
    const bMat = this.roadMat.clone();
    bMat.map = bTex;
    bMat.side = THREE.DoubleSide;
    patchAsphaltAndCloudMaterial(bMat);
    this.roadMats.push(bMat);

    const topY = getBridgeHeight(290) - 0.16;
    const botY = -0.45;
    const pierH = topY - botY;
    const pierY = (topY + botY) * 0.5;
    const pierGeo = new THREE.CylinderGeometry(0.95, 1.15, pierH, 8);

    const bridgeRailMat = new THREE.MeshStandardMaterial({
      color: 0x9aa3ae,
      roughness: 0.85,
      side: THREE.DoubleSide,
    });
    const bridgeTrimMat = new THREE.MeshStandardMaterial({
      color: 0xc83e37,
      roughness: 0.58,
      side: THREE.DoubleSide,
    });

    for (const bx of BRIDGE_XS) {
      const verts: number[] = [];
      const uvs: number[] = [];
      const idx: number[] = [];
      const railVerts: number[] = [];
      const railIdx: number[] = [];
      const trimVerts: number[] = [];
      const trimIdx: number[] = [];
      const wallHalfThick = 0.14;

      for (let i = 0; i <= segs; i++) {
        const z = THREE.MathUtils.lerp(272, 338, i / segs);
        const y = getBridgeHeight(z);
        verts.push(bx - halfW, y, z, bx + halfW, y, z);
        uvs.push(0, (i / segs) * 3.6, 1, (i / segs) * 3.6);

        const rTop = y + 0.92;
        const rBot = y - 0.35;
        const tTop = rTop + 0.12;
        // 8 vertices per slice (west parapet inner/outer + east parapet inner/outer)
        for (const side of [-1, 1] as const) {
          const innerX = bx + side * (halfW - wallHalfThick);
          const outerX = bx + side * (halfW + wallHalfThick);
          railVerts.push(
            innerX, rBot, z,
            innerX, rTop, z,
            outerX, rTop, z,
            outerX, rBot, z
          );
          trimVerts.push(
            innerX, rTop, z,
            innerX, tTop, z,
            outerX, tTop, z,
            outerX, rTop, z
          );
        }

        if (i < segs) {
          const a = i * 2;
          idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);

          const b0 = i * 8;
          const b1 = (i + 1) * 8;
          for (let s = 0; s < 2; s++) {
            const p0 = b0 + s * 4;
            const p1 = b1 + s * 4;
            // Inner face, top cap, outer face
            railIdx.push(
              p0 + 0, p0 + 1, p1 + 0, p1 + 0, p0 + 1, p1 + 1,
              p0 + 1, p0 + 2, p1 + 1, p1 + 1, p0 + 2, p1 + 2,
              p0 + 2, p0 + 3, p1 + 2, p1 + 2, p0 + 3, p1 + 3
            );
            trimIdx.push(
              p0 + 0, p0 + 1, p1 + 0, p1 + 0, p0 + 1, p1 + 1,
              p0 + 1, p0 + 2, p1 + 1, p1 + 1, p0 + 2, p1 + 2,
              p0 + 2, p0 + 3, p1 + 2, p1 + 2, p0 + 3, p1 + 3
            );
          }
        }
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      const deckMesh = new THREE.Mesh(geo, bMat);
      deckMesh.receiveShadow = true;
      this.group.add(deckMesh);

      const railGeo = new THREE.BufferGeometry();
      railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railVerts, 3));
      railGeo.setIndex(railIdx);
      railGeo.computeVertexNormals();
      const railMesh = new THREE.Mesh(railGeo, bridgeRailMat);
      railMesh.castShadow = true;
      railMesh.receiveShadow = true;
      this.group.add(railMesh);

      const trimGeo = new THREE.BufferGeometry();
      trimGeo.setAttribute('position', new THREE.Float32BufferAttribute(trimVerts, 3));
      trimGeo.setIndex(trimIdx);
      trimGeo.computeVertexNormals();
      const trimMesh = new THREE.Mesh(trimGeo, bridgeTrimMat);
      trimMesh.castShadow = true;
      trimMesh.receiveShadow = true;
      this.group.add(trimMesh);

      // Grounded bridge piers into canal bed
      for (const pz of [290, 320]) {
        for (const pxOff of [-4.2, 4.2]) {
          const pier = new THREE.Mesh(pierGeo, bankMat);
          pier.position.set(bx + pxOff, pierY, pz);
          this.group.add(pier);
        }
      }

      const conn = new THREE.Mesh(new THREE.PlaneGeometry(14, 12), conblockMat);
      conn.rotation.x = -Math.PI / 2;
      conn.position.set(bx, 0.05, 340);
      this.group.add(conn);
      for (const ox of [-4.66, 0, 4.66]) {
        for (const oz of [-4, 0, 4]) {
          this.pavingTileTransforms.push({
            x: bx + ox,
            y: 0.062,
            z: 340 + oz,
            rotY: 0,
            scale: 1,
            scaleX: 2.33,
            scaleY: 1,
            scaleZ: 2.0,
          });
        }
      }
    }
  }

  private buildKalimalangLife(): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5338, roughness: 0.82 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x4a3525, roughness: 0.88 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 });
    const orangeVestMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.38 });
    const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.42 });
    const wakeMat = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0.55,
      depthWrite: false,
      side: THREE.DoubleSide,
    });

    // 1. Dermaga Wisata Kalimalang (Wooden Waterfront Jetty at x = 55, z = 323.5)
    const jetty = new THREE.Group();
    jetty.position.set(55, 0, 323.5);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.24, 3.2), woodMat);
    deck.position.set(0, 0.20, 0);
    jetty.add(deck);
    for (const px of [-4.5, 4.5]) {
      for (const pz of [-1.3, 1.3]) {
        const piling = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.18, 1.5, 8), postMat);
        piling.position.set(px, -0.25, pz);
        jetty.add(piling);
      }
      const bollard = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.48, 8), postMat);
      bollard.position.set(px, 0.52, -1.25);
      jetty.add(bollard);
    }
    const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.52, 6), darkMat);
    signPost.position.set(-3.6, 0.96, 1.3);
    const jSignMat = makeLitSignMat(
      makeSignTexture(
        'WISATA KALIMALANG',
        'SPEED BOAT · BANANA BOAT · KAPAL',
        '#0c4a6e',
        '#ffffff',
        '#facc15'
      )
    );
    const jSign = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.9, 0.06),
      [darkMat, darkMat, darkMat, darkMat, jSignMat, jSignMat]
    );
    jSign.position.set(-3.6, 2.15, 1.34);
    const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.08, 8, 14), orangeVestMat);
    buoy.position.set(3.8, 1.15, 1.3);
    const buoyPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 6), darkMat);
    buoyPost.position.set(3.8, 0.75, 1.3);
    jetty.add(signPost, jSign, buoy, buoyPost);
    this.group.add(jetty);

    // Wooden walkway connecting Kalimalang South Waterfront (z = 337) to Jetty (z = 323.5)
    const walkway = new THREE.Mesh(new THREE.BoxGeometry(10.0, 0.24, 14.0), woodMat);
    walkway.position.set(55, 0.12, 330.2);
    this.group.add(walkway);

    // Loket Tiket Wisata Air (ticket-booth.glb) + GTA Red Markers
    buildInstancedPolyModel(
      POLY_BUILDINGS.ticketBooth,
      [{ x: 46.5, y: 0.06, z: 333.5, rotY: 0, scale: 1.15 }],
      this.group
    );
    this.circles.push({ x: 46.5, z: 333.5, r: 1.6 });
    this.ticketBoothSpot = { x: 46.5, z: 336.6, radius: 2.5 };
    this.addInteractionMarker(46.5, 336.6, 2.5, 0.08);
    this.boatBoardSpot = { x: 55, z: 325.2, radius: 2.7 };
    this.addInteractionMarker(55, 325.2, 2.7, 0.24);

    // 2. 10 Animated Anglers (Orang Mancing) along Kalimalang Embankments
    const anglerChars = [
      POLY_CHARACTERS.deckhand,
      POLY_CHARACTERS.maleTraveller,
      POLY_CHARACTERS.constructionWorker,
      POLY_CHARACTERS.deliveryMan,
    ];
    const anglerSpots: Array<{ x: number; z: number; rotY: number }> = [
      { x: -230, z: 325.1, rotY: Math.PI },
      { x: -162, z: 325.1, rotY: Math.PI },
      { x: -92, z: 325.1, rotY: Math.PI },
      { x: -38, z: 325.1, rotY: Math.PI },
      { x: 112, z: 325.1, rotY: Math.PI },
      { x: 192, z: 325.1, rotY: Math.PI },
      { x: -195, z: 284.9, rotY: 0 },
      { x: -64, z: 284.9, rotY: 0 },
      { x: 84, z: 284.9, rotY: 0 },
      { x: 218, z: 284.9, rotY: 0 },
    ];

    const bucketGeo = new THREE.CylinderGeometry(0.16, 0.13, 0.28, 8);
    const rodGeo = new THREE.CylinderGeometry(0.012, 0.028, 3.2, 6);
    rodGeo.rotateX(Math.PI / 2);
    const lineGeo = new THREE.CylinderGeometry(0.006, 0.006, 1.55, 4);
    const bobberGeo = new THREE.SphereGeometry(0.065, 8, 8);
    const rippleGeo = new THREE.RingGeometry(0.14, 0.22, 14);
    rippleGeo.rotateX(-Math.PI / 2);

    anglerSpots.forEach((sp, idx) => {
      const grp = new THREE.Group();
      grp.position.set(sp.x, 0.40, sp.z);
      grp.rotation.y = sp.rotY;

      attachSeatedPolyCharacter(grp, {
        charPath: anglerChars[idx % anglerChars.length],
        clip: 'sit',
        pos: [0, -0.34, -0.06],
        scale: 0.92,
      });

      const bucket = new THREE.Mesh(bucketGeo, idx % 2 === 0 ? blueMat : redMat);
      bucket.position.set(0.38, 0.14, -0.05);

      const rodPivot = new THREE.Group();
      rodPivot.position.set(0.16, 0.36, 0.12);
      const rod = new THREE.Mesh(rodGeo, darkMat);
      rod.position.set(0, 0.48, 1.48);
      rod.rotation.x = -0.30;
      const line = new THREE.Mesh(lineGeo, whiteMat);
      line.position.set(0, 0.18, 2.95);
      rodPivot.add(rod, line);

      const bobber = new THREE.Mesh(bobberGeo, redMat);
      bobber.position.set(0.16, -0.55, 3.07);
      const ripple = new THREE.Mesh(rippleGeo, wakeMat);
      ripple.position.set(0.16, -0.54, 3.07);

      grp.add(bucket, rodPivot, bobber, ripple);
      this.group.add(grp);
      this.anglers.push({ rodPivot, bobber, ripple, phase: idx * 1.15 });
    });

    // 3. Moving Wisata Air (Speed Boat + Banana Boat, Solo Speed Boat, 2 Kapal Wisata)
    const paxChars = [
      POLY_CHARACTERS.arcadeTeen,
      POLY_CHARACTERS.studentF,
      POLY_CHARACTERS.femaleTraveller,
      POLY_CHARACTERS.maleTraveller,
      POLY_CHARACTERS.suburbanMom,
      POLY_CHARACTERS.jogger,
    ];
    let paxIdx = 0;
    const buildSeatedRider = (_shirtColor: number, vestMat: THREE.Material): THREE.Group => {
      const r = new THREE.Group();
      const isCaptain = vestMat === navyMat;
      attachSeatedPolyCharacter(r, {
        charPath: isCaptain ? POLY_CHARACTERS.deckhand : paxChars[paxIdx++ % paxChars.length],
        clip: isCaptain ? 'drive_low' : 'sit',
        pos: [0, -0.42, 0],
        scale: 0.85,
      });
      return r;
    };

    const attachWatercraftModel = (
      parent: THREE.Group,
      relPath: string,
      scale = 1.0,
      yOff = 0
    ): void => {
      void loadPolyAsset(relPath)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, scale);
          inst.group.position.y = yOff;
          parent.add(inst.group);
        })
        .catch(() => {});
    };

    const buildSpeedBoatMesh = (withPassenger: boolean): THREE.Group => {
      const g = new THREE.Group();
      attachWatercraftModel(g, POLY_WATERCRAFT.speedboat, 1.0, -0.08);
      const driver = buildSeatedRider(0x2563eb, navyMat);
      driver.position.set(-0.35, 0.85, -0.35);
      g.add(driver);
      if (withPassenger) {
        const pax = buildSeatedRider(0x16a34a, orangeVestMat);
        pax.position.set(0.35, 0.85, -0.35);
        g.add(pax);
      }
      return g;
    };

    // A. Speed Boat + Towed Banana Boat Combo (+Z forward)
    const sbCombo = buildSpeedBoatMesh(false);
    const towRope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 4.0, 5), whiteMat);
    towRope.rotation.x = Math.PI / 2;
    towRope.position.set(0, 0.48, -5.2);
    sbCombo.add(towRope);

    const banana = new THREE.Group();
    banana.position.set(0, 0, -9.4);
    attachWatercraftModel(banana, POLY_WATERCRAFT.bananaBoat, 1.0, -0.04);
    for (const bz of [0.85, 0.0, -0.85]) {
      const br = buildSeatedRider(0, orangeVestMat);
      br.position.set(0, 0.56, bz);
      banana.add(br);
    }
    sbCombo.add(banana);
    this.group.add(sbCombo);
    this.watercrafts.push({
      group: sbCombo,
      banana,
      x: -180,
      baseZ: 301.0,
      dir: 1,
      speed: 11.5,
      phase: 0.4,
      isFast: true,
    });

    // B. Solo Sport Speed Boat (+Z forward)
    const sbSolo = buildSpeedBoatMesh(true);
    this.group.add(sbSolo);
    this.watercrafts.push({
      group: sbSolo,
      x: 210,
      baseZ: 310.5,
      dir: -1,
      speed: 13.5,
      phase: 2.1,
      isFast: true,
    });

    // C. 2 Perahu Wisata Kalimalang (PolyMolly boat.glb, +Z forward)
    const buildKapalWisata = (): THREE.Group => {
      const g = new THREE.Group();
      attachWatercraftModel(g, POLY_WATERCRAFT.boat, 1.0, -0.14);
      attachSeatedPolyCharacter(g, {
        charPath: POLY_CHARACTERS.deckhand,
        clip: 'sit',
        pos: [0, 0.29, -3.12],
        scale: 0.85,
      });

      const ambientTourists: Array<{ path: string; pos: [number, number, number]; rotY: number }> = [
        { path: POLY_CHARACTERS.femaleTraveller, pos: [-0.42, 0.33, -0.8], rotY: 0.12 },
        { path: POLY_CHARACTERS.maleTraveller, pos: [0.42, 0.27, -0.8], rotY: -0.1 },
        { path: POLY_CHARACTERS.arcadeTeen, pos: [-0.42, 0.32, 0.8], rotY: 0.1 },
        { path: POLY_CHARACTERS.studentF, pos: [0.42, 0.29, 0.8], rotY: -0.12 },
      ];
      for (const pax of ambientTourists) {
        attachSeatedPolyCharacter(g, {
          charPath: pax.path,
          clip: 'sit',
          pos: pax.pos,
          rotY: pax.rotY,
          scale: 0.85,
        });
      }

      return g;
    };

    const kapal1 = buildKapalWisata();
    this.group.add(kapal1);
    this.watercrafts.push({
      group: kapal1,
      x: 35,
      baseZ: 308.0,
      dir: 1,
      speed: 5.0,
      phase: 1.2,
      isFast: false,
    });

    const kapal2 = buildKapalWisata();
    this.group.add(kapal2);
    this.watercrafts.push({
      group: kapal2,
      x: -85,
      baseZ: 298.0,
      dir: -1,
      speed: 4.6,
      phase: 3.7,
      isFast: false,
    });

    // 4. Rideable Player Watercraft Rig (+Z forward)
    const pBoatGroup = new THREE.Group();
    pBoatGroup.visible = false;

    const makePlayerSpeedboat = (): { grp: THREE.Group; seat: THREE.Group } => {
      const g = new THREE.Group();
      attachWatercraftModel(g, POLY_WATERCRAFT.speedboat, 1.0, -0.08);
      const seat = new THREE.Group();
      seat.position.set(-0.35, 0.85, -0.35);
      g.add(seat);
      return { grp: g, seat };
    };

    // A) Speed Boat (player drives)
    const pSb = makePlayerSpeedboat();

    // B) Banana Boat (player sits as passenger, towed autonomously by NPC-driven speedboat ahead)
    const pBanana = new THREE.Group();
    attachWatercraftModel(pBanana, POLY_WATERCRAFT.bananaBoat, 1.0, -0.04);
    const bTowRope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 4.0, 5), whiteMat);
    bTowRope.rotation.x = Math.PI / 2;
    bTowRope.position.set(0, 0.48, 4.35);
    const bTug = makePlayerSpeedboat();
    bTug.grp.position.set(0, 0, 9.4);
    attachSeatedPolyCharacter(bTug.seat, {
      charPath: POLY_CHARACTERS.deckhand,
      clip: 'drive_low',
      pos: [0, -0.42, 0],
      scale: 0.85,
    });
    for (const pz of [0.90, -0.80]) {
      const buddy = buildSeatedRider(0, orangeVestMat);
      buddy.position.set(0, 0.56, pz);
      pBanana.add(buddy);
    }
    const pBananaSeat = new THREE.Group();
    pBananaSeat.position.set(0, 0.56, 0.05);
    pBanana.add(bTowRope, bTug.grp, pBananaSeat);

    // C) Perahu Wisata (PolyMolly boat.glb — driven autonomously by NPC captain)
    const pKapal = new THREE.Group();
    attachWatercraftModel(pKapal, POLY_WATERCRAFT.boat, 1.0, -0.14);
    attachSeatedPolyCharacter(pKapal, {
      charPath: POLY_CHARACTERS.deckhand,
      clip: 'sit',
      pos: [0, 0.29, -3.12],
      scale: 0.85,
    });
    const kapalTourists: Array<{ path: string; pos: [number, number, number]; rotY: number }> = [
      { path: POLY_CHARACTERS.femaleTraveller, pos: [-0.42, 0.33, -2.4], rotY: 0.12 },
      { path: POLY_CHARACTERS.maleTraveller, pos: [0.42, 0.27, -0.8], rotY: -0.1 },
      { path: POLY_CHARACTERS.arcadeTeen, pos: [-0.42, 0.32, 0.8], rotY: 0.1 },
    ];
    for (const pax of kapalTourists) {
      attachSeatedPolyCharacter(pKapal, {
        charPath: pax.path,
        clip: 'sit',
        pos: pax.pos,
        rotY: pax.rotY,
        scale: 0.85,
      });
    }
    const pKapalSeat = new THREE.Group();
    pKapalSeat.position.set(0, 0.83, 1.65);
    pKapal.add(pKapalSeat);

    pBoatGroup.add(pSb.grp, pBanana, pKapal);
    this.group.add(pBoatGroup);
    this.playerBoatGroup = pBoatGroup;
    this.playerBoatMeshes = { speedboat: pSb.grp, banana: pBanana, kapal: pKapal };
    this.playerBoatRiderAnchors = { speedboat: pSb.seat, banana: pBananaSeat, kapal: pKapalSeat };
  }

  private addInteractionMarker(x: number, z: number, radius = 2.5, y = 0.06): void {
    const grp = new THREE.Group();
    grp.position.set(x, y, z);

    const ringGeo = new THREE.RingGeometry(radius * 0.78, radius, 28);
    ringGeo.rotateX(-Math.PI / 2);
    const ring = new THREE.Mesh(ringGeo, this.redMarkerRingMat);
    ring.position.y = 0.02;

    const discGeo = new THREE.CircleGeometry(radius * 0.78, 24);
    discGeo.rotateX(-Math.PI / 2);
    const disc = new THREE.Mesh(discGeo, this.redMarkerDiscMat);
    disc.position.y = 0.015;

    const beamGeo = new THREE.CylinderGeometry(radius * 0.96, radius * 0.96, 1.25, 24, 1, true);
    const beam = new THREE.Mesh(beamGeo, this.redMarkerBeamMat);
    beam.position.y = 0.64;

    grp.add(ring, disc, beam);
    this.group.add(grp);
    this.interactionMarkers.push({ group: grp, x, z, baseY: y });
  }

  updatePlayerBoat(
    kind: BoatKind,
    cyclistId: CyclistId,
    x: number,
    y: number,
    z: number,
    yaw: number,
    roll: number,
    speed: number,
    elapsed: number
  ): void {
    if (!this.playerBoatGroup || !this.playerBoatMeshes || !this.playerBoatRiderAnchors) return;
    this.playerBoatGroup.visible = true;
    this.playerBoatGroup.position.set(x, y, z);
    this.playerBoatGroup.rotation.set(0, yaw, roll);
    this.playerBoatMeshes.speedboat.visible = kind === 'speedboat';
    this.playerBoatMeshes.banana.visible = kind === 'banana';
    this.playerBoatMeshes.kapal.visible = kind === 'kapal';
    void speed;

    if (this.playerBoatCyclistId !== cyclistId || this.playerBoatKind !== kind) {
      this.playerBoatCyclistId = cyclistId;
      this.playerBoatKind = kind;
      const token = ++this.playerBoatRiderToken;
      for (const anchor of Object.values(this.playerBoatRiderAnchors)) {
        anchor.clear();
      }
      const clip = kind === 'speedboat' ? 'drive_low' : 'sit';
      const targetAnchor = this.playerBoatRiderAnchors[kind];
      void loadPolyAsset(POLY_CYCLISTS[cyclistId])
        .then((tpl) => {
          if (token !== this.playerBoatRiderToken) return;
          const ch = instantiatePolyCharacter(tpl, clip, 0.88, 1.0);
          ch.group.position.set(0, -0.42, 0);
          ch.mixer.update(0.25);
          targetAnchor.add(ch.group);
        })
        .catch(() => { });
    } else if (this.playerBoatRiderAnchors[kind].children.length === 0) {
      for (const anchor of Object.values(this.playerBoatRiderAnchors)) {
        if (anchor.children.length > 0) {
          this.playerBoatRiderAnchors[kind].add(anchor.children[0]);
          break;
        }
      }
    }
    void elapsed;
  }

  hidePlayerBoat(): void {
    if (this.playerBoatGroup) this.playerBoatGroup.visible = false;
  }

  private buildLRTJabodebek(): void {
    // Elevated LRT Jabodebek Viaduct along z = +234, y = 14.5m (clears 8.5m Flyover at x = +140)
    const viaductMat = new THREE.MeshStandardMaterial({ color: 0xb6bec8, roughness: 0.7 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(1840, 1.4, 7.6), viaductMat);
    deck.position.set(0, 14.5, 234);
    this.group.add(deck);

    // Support pillars skipping road crossings (-280, 0, +140, +280) and extending to horizon
    for (const px of [-840, -750, -660, -570, -480, -360, -210, -70, 70, 210, 360, 450, 540, 630, 720, 810]) {
      const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.4, 15.0, 2.4), viaductMat);
      pillar.position.set(px, 7.0, 234);
      this.group.add(pillar);
      this.circles.push({ x: px, z: 234, r: 1.8 });
    }

    // Stasiun LRT Bekasi Barat (-140, 14.5, 234)
    const stGroup = new THREE.Group();
    stGroup.position.set(-140, 14.5, 234);
    const platform = new THREE.Mesh(
      new THREE.BoxGeometry(58, 0.8, 13.5),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.7 })
    );
    platform.position.y = 0.6;
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(58, 1.2, 14),
      new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 })
    );
    roof.position.y = 5.4;
    const fascia = new THREE.Mesh(
      new THREE.BoxGeometry(58.4, 0.8, 14.4),
      new THREE.MeshStandardMaterial({ color: 0xc83e37, roughness: 0.45 })
    );
    fascia.position.y = 4.6;
    const stGlassMat = new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.28,
      roughness: 0.2,
    });
    for (const sz of [-6.6, 6.6]) {
      const wall = new THREE.Mesh(new THREE.BoxGeometry(56, 3.2, 0.14), stGlassMat);
      wall.position.set(0, 2.5, sz);
      stGroup.add(wall);
    }
    const stColGeo = new THREE.CylinderGeometry(0.28, 0.28, 4.4, 6);
    for (const cx of [-24, -8, 8, 24]) {
      for (const cz of [-6.2, 6.2]) {
        const col = new THREE.Mesh(stColGeo, viaductMat);
        col.position.set(cx, 2.9, cz);
        stGroup.add(col);
      }
    }
    const stSignMat = makeLitSignMat(
      makeSignTexture('STASIUN LRT BEKASI BARAT', 'LRT JABODEBEK', '#111827', '#ffffff', '#c83e37')
    );
    const stSignN = new THREE.Mesh(new THREE.PlaneGeometry(24, 2.4), stSignMat);
    stSignN.position.set(0, 4.6, -7.3);
    stSignN.rotation.y = Math.PI;
    const stSignS = new THREE.Mesh(new THREE.PlaneGeometry(24, 2.4), stSignMat);
    stSignS.position.set(0, 4.6, 7.3);
    stGroup.add(platform, roof, fascia, stSignN, stSignS);
    this.group.add(stGroup);

    // 2 Animated 4-Car LRT Jabodebek Trains
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xc83e37, roughness: 0.4 });
    const winMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });

    for (const [startX, dir, zLane] of [
      [-320, 1, 232.2],
      [320, -1, 235.8],
    ] as const) {
      const train = new THREE.Group();
      train.position.set(startX, 16.2, zLane);
      for (let c = 0; c < 4; c++) {
        const cx = (c - 1.5) * 14.2;
        const car = new THREE.Mesh(new THREE.BoxGeometry(13.0, 2.7, 2.7), whiteMat);
        car.position.x = cx;
        const stripe = new THREE.Mesh(new THREE.BoxGeometry(13.1, 0.52, 2.75), redMat);
        stripe.position.set(cx, -0.5, 0);
        const win = new THREE.Mesh(new THREE.BoxGeometry(10.8, 0.9, 2.78), winMat);
        win.position.set(cx, 0.35, 0);
        train.add(car, stripe, win);
      }
      this.group.add(train);
      this.lrtTrains.push({ group: train, x: startX, dir, speed: 24 });
    }
  }

  private buildStadionAndTugu(): void {
    const sx = -140;
    const sz = -140;

    const outer = new THREE.Mesh(
      new THREE.CylinderGeometry(54, 58, 16, 28, 1, true),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5, side: THREE.DoubleSide })
    );
    outer.scale.set(1.1, 1, 0.85);
    outer.position.set(sx, 7.6, sz);
    const roof = new THREE.Mesh(
      new THREE.TorusGeometry(51, 5.2, 8, 28),
      new THREE.MeshStandardMaterial({ color: 0xc83e37, roughness: 0.45 })
    );
    roof.rotation.x = Math.PI / 2;
    roof.scale.set(1.1, 0.85, 1);
    roof.position.set(sx, 15.8, sz);
    const pitch = new THREE.Mesh(
      new THREE.CircleGeometry(46, 28),
      new THREE.MeshStandardMaterial({ color: 0x2e8b47, roughness: 0.85 })
    );
    pitch.rotation.x = -Math.PI / 2;
    pitch.scale.set(1.1, 0.85, 1);
    pitch.position.set(sx, 0.08, sz);
    this.group.add(outer, roof, pitch);
    this.ellipses.push({ x: sx, z: sz, rx: 63.8, rz: 49.3 });

    const towerMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 });
    const lightMat = new THREE.MeshBasicMaterial({ color: 0xfff8dc });
    for (const [fx, fz] of [
      [-60, -48],
      [60, -48],
      [-60, 48],
      [60, 48],
    ]) {
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.9, 1.3, 30, 8), towerMat);
      pole.position.set(sx + fx, 14.5, sz + fz);
      const bank = new THREE.Mesh(new THREE.BoxGeometry(7, 3.5, 1.2), lightMat);
      bank.position.set(sx + fx, 29.5, sz + fz);
      bank.lookAt(sx, 2, sz);
      this.group.add(pole, bank);
      this.circles.push({ x: sx + fx, z: sz + fz, r: 1.4 });
    }

    // Authentic Tugu Patriot / Bambu Runcing Bekasi (-44, -44)
    const tx = -44;
    const tz = -44;
    const tStoneStep = new THREE.Mesh(
      new THREE.CylinderGeometry(9.2, 9.8, 1.2, 8),
      new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75 })
    );
    tStoneStep.position.set(tx, 0.0, tz);
    const tBase = new THREE.Mesh(
      new THREE.CylinderGeometry(6.2, 7.8, 3.2, 8),
      new THREE.MeshStandardMaterial({ color: 0xc83e37, roughness: 0.6 })
    );
    tBase.position.set(tx, 1.8, tz);
    this.group.add(tStoneStep, tBase);

    const whiteSpearMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 });
    const redTipMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4 });
    for (let b = 0; b < 5; b++) {
      const ang = (b / 5) * Math.PI * 2;
      const spear = new THREE.Group();
      spear.position.set(tx + Math.cos(ang) * 1.4, 2.8, tz + Math.sin(ang) * 1.4);
      spear.rotation.z = -Math.cos(ang) * 0.11;
      spear.rotation.x = Math.sin(ang) * 0.11;
      const h = 24 + (b % 2) * 4;
      const shaft = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.85, h, 8), whiteSpearMat);
      shaft.position.y = h * 0.5;
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.65, 3.5, 8), redTipMat);
      tip.position.y = h + 1.6;
      spear.add(shaft, tip);
      this.group.add(spear);
    }
    this.circles.push({ x: tx, z: tz, r: 9.8 });
  }

  private buildAlunAlun(conblockMat: THREE.MeshStandardMaterial): void {
    const ax = -140;
    const az = 130;

    const alunLawnTex = getPainterlyGrassTexture().clone();
    alunLawnTex.repeat.set(16, 16);
    alunLawnTex.needsUpdate = true;
    const alunLawnMat = new THREE.MeshStandardMaterial({
      map: alunLawnTex,
      color: 0xffffff,
      roughness: 0.93,
    });
    patchCloudShadowMaterial(alunLawnMat, true);
    const lawn = new THREE.Mesh(
      new THREE.BoxGeometry(214, 0.4, 194),
      alunLawnMat
    );
    lawn.position.set(ax, -0.21, az);
    lawn.receiveShadow = true;
    this.group.add(lawn);
    for (let lx = 0; lx < 4; lx++) {
      for (let lz = 0; lz < 4; lz++) {
        this.groundGrassTransforms.push({
          x: ax - 80.25 + lx * 53.5,
          y: 0.01,
          z: az - 72.75 + lz * 48.5,
          rotY: 0,
          scale: 1,
          scaleX: 26.75,
          scaleY: 1,
          scaleZ: 24.25,
        });
      }
    }

    const ewPath = new THREE.Mesh(new THREE.PlaneGeometry(250, 11), conblockMat);
    ewPath.rotation.x = -Math.PI / 2;
    ewPath.position.set(ax, 0.045, az);
    ewPath.receiveShadow = true;
    const nsPath = new THREE.Mesh(new THREE.PlaneGeometry(11, 238), conblockMat);
    nsPath.rotation.x = -Math.PI / 2;
    nsPath.position.set(ax, 0.047, az);
    nsPath.receiveShadow = true;
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(26, 28), conblockMat);
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(ax, 0.05, az);
    plaza.receiveShadow = true;
    this.group.add(ewPath, nsPath, plaza);

    for (let px = ax - 122.25; px <= ax + 122.25; px += 5.5) {
      for (const pz of [az - 2.75, az + 2.75]) {
        if (Math.hypot(px - ax, pz - az) < 25) continue;
        this.pavingTileTransforms.push({ x: px, y: 0.058, z: pz, rotY: 0, scale: 2.75, scaleY: 1 });
      }
    }
    for (let pz = az - 116.25; pz <= az + 116.25; pz += 5.5) {
      for (const px of [ax - 2.75, ax + 2.75]) {
        if (Math.hypot(px - ax, pz - az) < 25) continue;
        this.pavingTileTransforms.push({ x: px, y: 0.058, z: pz, rotY: 0, scale: 2.75, scaleY: 1 });
      }
    }
    for (let px = ax - 22; px <= ax + 22; px += 5.5) {
      for (let pz = az - 22; pz <= az + 22; pz += 5.5) {
        const d = Math.hypot(px - ax, pz - az);
        if (d > 5.8 && d < 23.2) {
          this.pavingTileTransforms.push({ x: px, y: 0.058, z: pz, rotY: 0, scale: 2.75, scaleY: 1 });
        }
      }
    }

    // Recreation sand patch beside Alun-Alun seating
    this.groundSandTransforms.push({
      x: ax + 48,
      y: 0.02,
      z: az + 48,
      rotY: 0,
      scale: 1,
      scaleX: 7.5,
      scaleY: 1,
      scaleZ: 7.5,
    });

    // Fountain centerpiece
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 6.0, 0.85, 16),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 })
    );
    rim.position.set(ax, 0.4, az);
    this.group.add(rim);
    const fountainWaterMat = createCartoonWaterMaterial({
      uvScale: 0.16,
      waterColor: '#22c5f6',
      waterSpeed: [-0.1, -0.12],
      specularBrightness: 1.6,
      foamMode: 'radial',
      foamWidth: 0.085,
      foamStrength: 0.85,
    });
    this.waterMats.push(fountainWaterMat);
    const fountainWater = new THREE.Mesh(new THREE.CircleGeometry(5.15, 24), fountainWaterMat);
    fountainWater.rotation.x = -Math.PI / 2;
    fountainWater.position.set(ax, 0.84, az);
    this.group.add(fountainWater);
    this.circles.push({ x: ax, z: az, r: 6.2 });

    // 6 Iconic White Umbrella Canopies of Alun-Alun M. Hasibuan (right-side-up + grounded plinths)
    const canopyMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4, side: THREE.DoubleSide });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.45, metalness: 0.4 });
    const poleGeo = new THREE.CylinderGeometry(0.32, 0.42, 7.6, 8);
    const plinthGeo = new THREE.CylinderGeometry(0.75, 0.85, 0.6, 8);
    const topGeo = new THREE.ConeGeometry(5.6, 1.5, 8);
    const canopyCoords: Array<[number, number]> = [
      [-115, 105],
      [-165, 105],
      [-115, 155],
      [-165, 155],
      [-140, 82],
      [-140, 178],
    ];
    for (const [ux, uz] of canopyCoords) {
      const plinth = new THREE.Mesh(plinthGeo, poleMat);
      plinth.position.set(ux, -0.05, uz);
      const pole = new THREE.Mesh(poleGeo, poleMat);
      pole.position.set(ux, 3.6, uz);
      const top = new THREE.Mesh(topGeo, canopyMat);
      top.position.set(ux, 7.8, uz);
      this.group.add(plinth, pole, top);
      this.circles.push({ x: ux, z: uz, r: 1.0 });
    }

    // 2 Clean Wedge Prism Freestyle Ramps (flush on ground y = 0.05..1.05)
    const rampMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.45 });
    const buildWedgeGeo = (dirSign: 1 | -1): THREE.BufferGeometry => {
      const hw = 2.8;
      const hl = 3.2;
      const y0 = 0.05;
      const y1 = 1.05;
      const xLow = -dirSign * hw;
      const xHigh = dirSign * hw;
      const pts = [
        // Slope face
        xLow, y0, -hl, xLow, y0, hl, xHigh, y1, -hl,
        xLow, y0, hl, xHigh, y1, hl, xHigh, y1, -hl,
        // Back vertical face
        xHigh, y0, -hl, xHigh, y1, -hl, xHigh, y0, hl,
        xHigh, y1, -hl, xHigh, y1, hl, xHigh, y0, hl,
        // Side -Z
        xLow, y0, -hl, xHigh, y1, -hl, xHigh, y0, -hl,
        // Side +Z
        xLow, y0, hl, xHigh, y0, hl, xHigh, y1, hl,
      ];
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pts, 3));
      g.computeVertexNormals();
      return g;
    };
    for (const [rx, dirSign] of [
      [-100, -1],
      [-180, 1],
    ] as const) {
      const ramp = new THREE.Mesh(buildWedgeGeo(dirSign), rampMat);
      ramp.position.set(rx, 0, az);
      this.group.add(ramp);
      this.ramps.push({
        x: rx,
        z: az,
        halfW: 2.8,
        halfL: 3.2,
        rotY: dirSign > 0 ? Math.PI * 0.5 : -Math.PI * 0.5,
        height: 1.0,
        cooldown: 0,
      });
    }
  }

  private buildBekasiMallsAndMasjid(): void {
    const glassTex = makeGlassTowerTexture();
    const glassMallMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: glassTex,
      roughness: 0.35,
      metalness: 0.25,
    });

    const addMall = (
      title: string,
      sub: string,
      x: number,
      z: number,
      w: number,
      h: number,
      d: number,
      rotY: number,
      bodyColor: number,
      signBg: string,
      signFg: string,
      signAcc: string
    ): void => {
      const mTex = glassTex.clone();
      mTex.needsUpdate = true;
      mTex.repeat.set(Math.max(1, Math.round(w / 18)), Math.max(1, Math.round(h / 16)));
      const grp = new THREE.Group();
      grp.position.set(x, -0.35, z);
      grp.rotation.y = rotY;
      const body = new THREE.Mesh(
        new THREE.BoxGeometry(w, h, d),
        new THREE.MeshStandardMaterial({ color: bodyColor, map: mTex, roughness: 0.4 })
      );
      body.position.y = h * 0.5;
      const roofTrim = new THREE.Mesh(
        new THREE.BoxGeometry(w + 0.8, 0.9, d + 0.8),
        new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 })
      );
      roofTrim.position.y = h + 0.35;
      const canopy = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.55, 1.2, 6),
        new THREE.MeshStandardMaterial({ color: signAcc, roughness: 0.5 })
      );
      canopy.position.set(0, 5.2, d * 0.5 + 2.5);
      const entranceGlass = new THREE.Mesh(
        new THREE.BoxGeometry(w * 0.36, 4.4, 0.3),
        new THREE.MeshStandardMaterial({ color: 0x38bdf8, emissive: 0xffd7a3, emissiveIntensity: 0.35 })
      );
      entranceGlass.position.set(0, 2.2, d * 0.5 + 0.15);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(w * 0.6, 5.4),
        makeLitSignMat(makeSignTexture(title, sub, signBg, signFg, signAcc))
      );
      sign.position.set(0, h - 5.2, d * 0.5 + 0.35);
      grp.add(body, roofTrim, canopy, entranceGlass, sign);
      this.group.add(grp);
      this.aabbs.push({ minX: x - w * 0.5, maxX: x + w * 0.5, minZ: z - d * 0.5, maxZ: z + d * 0.5 });
    };

    // Summarecon Mall Bekasi (SMB)
    addMall(
      'SUMMARECON MALL BEKASI',
      'DOWNTOWN WALK · LA TERRAZZA',
      110,
      -342,
      88,
      24,
      44,
      0,
      0xe2e8f0,
      '#111827',
      '#ffffff',
      '#c83e37'
    );

    // Grand Metropolitan Mall (facing Kalimalang Waterfront)
    addMall(
      'GRAND METROPOLITAN',
      'BEKASI BARAT · LIFESTYLE MALL',
      140,
      388,
      94,
      28,
      44,
      Math.PI,
      0xcbd5e1,
      '#0f172a',
      '#facc15',
      '#d4b46a'
    );

    // Metropolitan Mall Bekasi (MM)
    addMall(
      'METROPOLITAN MALL',
      'METMAL BEKASI · EST. 1993',
      -140,
      388,
      86,
      24,
      42,
      Math.PI,
      0xf3ebe0,
      '#7f1d1d',
      '#ffffff',
      '#facc15'
    );

    // Bekasi Cyber Park (BCP)
    addMall(
      'BEKASI CYBER PARK',
      'GADGET & TECH CENTER',
      202,
      -52,
      48,
      22,
      38,
      0,
      0xdbeafe,
      '#1e3a8a',
      '#ffffff',
      '#38bdf8'
    );

    // Masjid Agung Al-Barkah at NW corner of Alun-Alun M. Hasibuan (-222, +68)
    const mx = -222;
    const mz = 68;
    const msq = new THREE.Group();
    msq.position.set(mx, -0.35, mz);
    msq.rotation.y = Math.PI * 0.5;
    void loadPolyAsset(POLY_BUILDINGS.mosque)
      .then((tpl) => {
        const inst = instantiatePolyStatic(tpl, 2.6);
        msq.add(inst.group);
      })
      .catch(() => {});
    this.group.add(msq);
    this.aabbs.push({ minX: mx - 15.9, maxX: mx + 15.9, minZ: mz - 15.9, maxZ: mz + 15.9 });
    void glassMallMat;
  }

  private buildGangHarapanAndBusiness(conblockMat: THREE.MeshStandardMaterial): void {
    const alley = new THREE.Mesh(new THREE.PlaneGeometry(256, 5.2), conblockMat);
    alley.rotation.x = -Math.PI / 2;
    alley.position.set(140, 0.052, -140);
    this.group.add(alley);

    for (let gx = 13.3; gx <= 266.7; gx += 2.6) {
      for (const gz of [-141.3, -138.7]) {
        this.pavingTileTransforms.push({ x: gx, y: 0.062, z: gz, rotY: 0, scale: 1.3, scaleY: 1 });
      }
    }
    this.groundDirtTransforms.push(
      { x: 15, y: 0.03, z: -140, rotY: 0, scale: 1, scaleX: 2.2, scaleY: 1, scaleZ: 3.4 },
      { x: 265, y: 0.03, z: -140, rotY: 0, scale: 1, scaleX: 2.2, scaleY: 1, scaleZ: 3.4 }
    );

    const wallMat = new THREE.MeshStandardMaterial({ color: 0xe2d8ca, roughness: 0.86 });
    for (const [x1, x2] of [
      [18, 124],
      [156, 262],
    ]) {
      const len = x2 - x1;
      const cx = (x1 + x2) * 0.5;
      for (const wz of [-143.1, -136.9]) {
        const w = new THREE.Mesh(new THREE.BoxGeometry(len, 1.45, 0.32), wallMat);
        w.position.set(cx, 0.55, wz);
        this.group.add(w);
        this.aabbs.push({ minX: x1, maxX: x2, minZ: wz - 0.2, maxZ: wz + 0.2 });
      }
    }

    // Instanced 17-an Merah-Putih Buntings overhead in Gang Harapan (2 draw calls instead of 70)
    const flagGeo = new THREE.PlaneGeometry(0.65, 0.45);
    const redFlagMat = new THREE.MeshBasicMaterial({ color: 0xdc2626, side: THREE.DoubleSide });
    const whiteFlagMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
    const redFlagsInst = new THREE.InstancedMesh(flagGeo, redFlagMat, 48);
    const whiteFlagsInst = new THREE.InstancedMesh(flagGeo, whiteFlagMat, 48);
    redFlagsInst.frustumCulled = false;
    whiteFlagsInst.frustumCulled = false;
    let rfIdx = 0;
    let wfIdx = 0;
    for (let bx = 28; bx <= 252; bx += 16) {
      if (Math.abs(bx - FLYOVER_X) < 12) continue;
      for (let f = -2; f <= 2; f++) {
        this.dummy.position.set(bx, 3.85 - Math.abs(f) * 0.08, -140 + f * 1.0);
        this.dummy.rotation.set(0, Math.PI * 0.5, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        if ((f + bx) % 2 === 0 && rfIdx < 48) {
          redFlagsInst.setMatrixAt(rfIdx++, this.dummy.matrix);
        } else if (wfIdx < 48) {
          whiteFlagsInst.setMatrixAt(wfIdx++, this.dummy.matrix);
        }
      }
    }
    redFlagsInst.count = rfIdx;
    whiteFlagsInst.count = wfIdx;
    redFlagsInst.instanceMatrix.needsUpdate = true;
    whiteFlagsInst.instanceMatrix.needsUpdate = true;
    this.group.add(redFlagsInst, whiteFlagsInst);

    const gapRed = new THREE.MeshStandardMaterial({ color: 0xc83e37, roughness: 0.55 });
    const gapWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
    const signMat = makeLitSignMat(
      makeSignTexture('GANG HARAPAN', 'JALAN TIKUS BEKASI', '#0b6e4f', '#ffffff', '#facc15')
    );

    for (const [gx, lookX] of [
      [18, -1],
      [262, 1],
    ]) {
      const g = new THREE.Group();
      g.position.set(gx, 0, -140);
      g.rotation.y = lookX > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      for (const side of [-1, 1]) {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.65, 0.54), gapWhite);
        plinth.position.set(side * 2.85, 0.325, 0);
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.55, 0.42), gapRed);
        shaft.position.set(side * 2.85, 2.425, 0);
        g.add(plinth, shaft);
      }
      const bar = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.5, 0.48), gapRed);
      bar.position.set(0, 3.65, 0);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.84, 0.96), signMat);
      sign.position.set(0, 3.65, 0.28);
      g.add(bar, sign);
      this.group.add(g);
    }

    // Mattea Coffee Flagship (+252, -85)
    this.buildShopBox(
      'MATTEA COFFEE',
      'MATCHA & ARTISAN BREW',
      '#1f4232',
      '#ffffff',
      '#d4b46a',
      252,
      -85,
      Math.PI * 0.5,
      true,
      'cafe-large'
    );
  }

  private buildBekasiIndonesiaCulture(): void {
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.5 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.5 });
    const greenMat = new THREE.MeshStandardMaterial({ color: 0x0b6e4f, roughness: 0.55 });
    const darkSteelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.45, metalness: 0.5 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.82 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.5 });
    const warmBulbMat = new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xfbbf24,
      emissiveIntensity: 0.28,
      roughness: 0.35,
    });
    this.nightWarmMats.push(warmBulbMat);

    // 1. KOPDES MERAH PUTIH (-29.5, -96) facing East (april-mart.glb)
    {
      const kx = -29.5;
      const kz = -96;
      const grp = new THREE.Group();
      grp.position.set(kx, -0.35, kz);
      grp.rotation.y = Math.PI * 0.5;
      void loadPolyAsset(POLY_BUILDINGS.aprilMart)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, 0.72);
          grp.add(inst.group);
        })
        .catch(() => {});

      const signBack = new THREE.Mesh(
        new THREE.BoxGeometry(7.6, 1.75, 0.24),
        new THREE.MeshStandardMaterial({ color: 0x991b1b, roughness: 0.6 })
      );
      signBack.position.set(0, 4.95, 2.02);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(7.4, 1.65),
        makeLitSignMat(
          makeSignTexture('KOPDES MERAH PUTIH', 'KOPERASI DESA · SEMBAKO & UMKM', '#b91c1c', '#ffffff', '#facc15')
        )
      );
      sign.position.set(0, 4.95, 2.16);
      // Flagpole Merah-Putih (front-left corner of parking lot)
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 7.5, 6), darkSteelMat);
      pole.position.set(-5.4, 3.75, 11.2);
      const flagR = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 0.04), redMat);
      flagR.position.set(-4.6, 7.1, 11.2);
      const flagW = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.45, 0.04), whiteMat);
      flagW.position.set(-4.6, 6.65, 11.2);
      // Rice sacks / UMKM crates on veranda
      for (let i = 0; i < 3; i++) {
        const crate = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.75, 0.9), woodMat);
        crate.position.set(2.6 + i * 1.25, 0.72, 2.8);
        grp.add(crate);
      }
      grp.add(signBack, sign, pole, flagR, flagW);
      this.group.add(grp);
      this.aabbs.push(
        { minX: kx - 14.5, maxX: kx + 2.2, minZ: kz - 6.4, maxZ: kz + 6.4 },
        { minX: kx + 12.2, maxX: kx + 14.2, minZ: kz - 6.2, maxZ: kz - 4.8 }
      );
      this.photoLandmarks.push({ name: 'Kopdes Merah Putih Bekasi', x: kx + 10, z: kz, radius: 18 });
      this.interactShops.push({
        name: 'Kopdes Merah Putih',
        item: 'Paket Minuman & Snack UMKM',
        kind: 'drink',
        x: kx + 7.2,
        z: kz,
        radius: 2.5,
      });
      this.addInteractionMarker(kx + 7.2, kz, 2.5);
    }

    // 1b. SPBU BEKASI / GAS STATION (31.5, 152) facing West toward Jl. Ahmad Yani
    {
      const gx = 31.5;
      const gz = 152;
      const grp = new THREE.Group();
      grp.position.set(gx, -0.35, gz);
      grp.rotation.y = -Math.PI * 0.5;
      void loadPolyAsset(POLY_BUILDINGS.gasStation)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, 0.84);
          grp.add(inst.group);
        })
        .catch(() => {});
      this.group.add(grp);
      this.aabbs.push(
        { minX: gx + 2.5, maxX: gx + 13.5, minZ: gz - 8.2, maxZ: gz + 8.2 },
        { minX: gx - 5.2, maxX: gx - 1.5, minZ: gz - 5.5, maxZ: gz + 5.5 },
        { minX: gx - 13.2, maxX: gx - 10.8, minZ: gz - 2.0, maxZ: gz + 2.0 }
      );
      this.photoLandmarks.push({ name: 'SPBU Bekasi', x: gx - 12, z: gz, radius: 22 });
      this.interactShops.push({
        name: 'SPBU Bekasi',
        item: 'Air Mineral & Kopi Kaleng',
        kind: 'drink',
        x: gx - 14.5,
        z: gz + 4.5,
        radius: 2.5,
      });
      this.addInteractionMarker(gx - 14.5, gz + 4.5, 2.5);
    }

    // 2. DAPUR MBG / SPPG BEKASI (32, -96) facing West
    {
      const dx = 32;
      const dz = -96;
      const grp = new THREE.Group();
      grp.position.set(dx, -0.35, dz);
      grp.rotation.y = -Math.PI * 0.5;
      const body = new THREE.Mesh(new THREE.BoxGeometry(16, 5.4, 11.5), whiteMat);
      body.position.y = 2.7;
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(16.2, 0.75, 11.7), blueMat);
      stripe.position.y = 4.6;
      const roof = new THREE.Mesh(new THREE.BoxGeometry(16.6, 0.65, 12.2), greenMat);
      roof.position.y = 5.65;
      const vent = new THREE.Mesh(new THREE.BoxGeometry(4.2, 1.1, 2.2), darkSteelMat);
      vent.position.set(0, 6.5, -1.5);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(12.4, 2.3),
        makeLitSignMat(
          makeSignTexture('DAPUR MBG', 'MAKAN BERGIZI GRATIS · SPPG BEKASI', '#1e3a8a', '#ffffff', '#22c55e')
        )
      );
      sign.position.set(0, 7.1, 5.6);
      const win = new THREE.Mesh(
        new THREE.BoxGeometry(6.2, 2.6, 0.25),
        new THREE.MeshStandardMaterial({ color: 0xbae6fd, emissive: 0xfff3c4, emissiveIntensity: 0.3 })
      );
      win.position.set(0, 2.3, 5.75);
      // Stacked stainless food tray crates + parked MBG delivery van
      for (let i = 0; i < 4; i++) {
        const tray = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.55, 0.85), darkSteelMat);
        tray.position.set(-4.2 + (i % 2) * 0.95, 0.62 + Math.floor(i / 2) * 0.56, 6.4);
        grp.add(tray);
      }
      grp.add(body, stripe, roof, vent, sign, win);
      this.group.add(grp);
      this.aabbs.push({ minX: dx - 6.5, maxX: dx + 6.5, minZ: dz - 8.5, maxZ: dz + 8.5 });
      this.photoLandmarks.push({ name: 'Dapur MBG SPPG Bekasi', x: dx - 10, z: dz, radius: 18 });
      this.interactShops.push({
        name: 'Dapur MBG Bekasi',
        item: 'Paket Makan Bergizi Gratis',
        kind: 'food',
        x: dx - 9.2,
        z: dz,
        radius: 2.5,
      });
      this.addInteractionMarker(dx - 9.2, dz, 2.5);
    }

    // 4. GERBANG TOL BEKASI BARAT (335, 0)
    {
      const tx = 335;
      const tz = 0;
      const grp = new THREE.Group();
      grp.position.set(tx, 0, tz);
      grp.rotation.y = Math.PI * 0.5;
      const canopy = new THREE.Mesh(new THREE.BoxGeometry(24, 1.5, 9), greenMat);
      canopy.position.set(0, 6.2, 0);
      const trim = new THREE.Mesh(new THREE.BoxGeometry(24.4, 0.45, 9.4), whiteMat);
      trim.position.set(0, 6.9, 0);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(18, 2.2),
        makeLitSignMat(
          makeSignTexture('GT BEKASI BARAT', 'TOL JAKARTA - CIKAMPEK · E-TOLL', '#065f46', '#ffffff', '#facc15')
        )
      );
      sign.position.set(0, 6.2, 4.55);
      const signBack = sign.clone();
      signBack.rotation.y = Math.PI;
      signBack.position.z = -4.55;
      grp.add(canopy, trim, sign, signBack);
      for (const bx of [-8.8, 0, 8.8]) {
        const island = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.5, 8.5), whiteMat);
        island.position.set(bx, 0.25, 0);
        const booth = new THREE.Mesh(new THREE.BoxGeometry(1.5, 2.6, 3.2), greenMat);
        booth.position.set(bx, 1.6, 0);
        const pillar = new THREE.Mesh(new THREE.BoxGeometry(0.65, 5.8, 0.65), whiteMat);
        pillar.position.set(bx, 3.1, 0);
        grp.add(island, booth, pillar);
      }
      this.group.add(grp);
      this.aabbs.push({ minX: tx - 4.5, maxX: tx + 4.5, minZ: tz - 10, maxZ: tz - 7.8 });
      this.aabbs.push({ minX: tx - 4.5, maxX: tx + 4.5, minZ: tz - 1.0, maxZ: tz + 1.0 });
      this.aabbs.push({ minX: tx - 4.5, maxX: tx + 4.5, minZ: tz + 7.8, maxZ: tz + 10 });
      this.photoLandmarks.push({ name: 'Gerbang Tol Bekasi Barat', x: tx, z: tz, radius: 22 });
    }

    // 5. JPO JL. AHMAD YANI (0, 48) — PolyMolly crossing-bridge.glb + Bekasi Municipal Signage
    {
      const jz = 48;
      const grp = new THREE.Group();
      grp.position.set(0, -0.05, jz);

      void loadPolyAsset(POLY_UTILITIES.crossingBridge)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, 1.16);
          grp.add(inst.group);
        })
        .catch(() => {});

      const mainSignMat = makeLitSignMat(
        makeSignTexture(
          'JPO AHMAD YANI',
          'PEMERINTAH KOTA BEKASI · KOTA PATRIOT',
          '#0c2d57',
          '#ffffff',
          '#2dd4bf'
        )
      );
      const signFaceGeo = new THREE.PlaneGeometry(11.6, 0.92);
      for (const zSide of [-1, 1]) {
        const face = new THREE.Mesh(signFaceGeo, mainSignMat);
        face.position.set(0, 7.71, zSide * 1.72);
        if (zSide < 0) face.rotation.y = Math.PI;
        grp.add(face);
      }

      this.group.add(grp);
      this.aabbs.push({ minX: -13.4, maxX: -8.75, minZ: jz - 4.75, maxZ: jz + 4.75 });
      this.aabbs.push({ minX: 8.75, maxX: 13.4, minZ: jz - 4.75, maxZ: jz + 4.75 });
    }

    // 6. TUGU "BEKASI" 3D + PAPAN SUHU "PLANET BEKASI"
    {
      const plinth = new THREE.Mesh(new THREE.BoxGeometry(12.5, 0.8, 3.2), whiteMat);
      plinth.position.set(-24, 0.4, 24);
      plinth.rotation.y = Math.PI * 0.25;
      const monSign = new THREE.Mesh(
        new THREE.PlaneGeometry(11.5, 3.0),
        makeLitSignMat(
          makeSignTexture('BEKASI', 'PATRIOT CITY · TIBA-TIBA.CYC', '#c83e37', '#ffffff', '#facc15')
        )
      );
      monSign.position.set(-24, 2.4, 24);
      monSign.rotation.y = Math.PI * 0.25;
      const monBack = monSign.clone();
      monBack.rotation.y = Math.PI * 1.25;
      this.group.add(plinth, monSign, monBack);
      this.obbs.push({ x: -24, z: 24, halfW: 6.25, halfL: 1.6, rotY: Math.PI * 0.25 });

      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.32, 8), darkSteelMat);
      pole.position.set(-15, 2.16, 18);
      this.propGrid.add({ x: -15, z: 18, r: 0.28 });
      this.planetTempMat = makeLitSignMat(
        makeSignTexture('31°C PAGI', 'BEKASI CERAH · GOWES SANTAI', '#090b10', '#22c55e', '#facc15')
      );
      const ledBoard = new THREE.Mesh(new THREE.BoxGeometry(4.8, 1.6, 0.32), darkSteelMat);
      ledBoard.position.set(-15, 5.1, 18);
      ledBoard.rotation.y = Math.PI * 0.25;
      const ledFace = new THREE.Mesh(new THREE.PlaneGeometry(4.5, 1.35), this.planetTempMat);
      ledFace.position.set(0, 0, 0.18);
      const ledFaceB = ledFace.clone();
      ledFaceB.rotation.y = Math.PI;
      ledFaceB.position.z = -0.18;
      ledBoard.add(ledFace, ledFaceB);
      this.group.add(pole, ledBoard);
    }

    // 7. WARUNG TENDA KULINER (PolyMolly reed-market-stall.glb: Pecel Lele, Sate Madura + Asap, Gabus Pucung)
    const warungStalls: PolyInstanceTransform[] = [];
    const buildWarungTenda = (
      title: string,
      sub: string,
      item: string,
      x: number,
      z: number,
      rotY: number,
      withSmoke = false
    ): void => {
      warungStalls.push({ x, y: -0.32, z, rotY, scale: 1.65 });
      const grp = new THREE.Group();
      grp.position.set(x, -0.32, z);
      grp.rotation.y = rotY;
      const banner = new THREE.Mesh(
        new THREE.PlaneGeometry(5.2, 1.05),
        makeLitSignMat(makeSignTexture(title, sub, '#ffffff', '#b91c1c', '#1d4ed8'))
      );
      banner.position.set(0, 3.25, 2.05);
      const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.18, 8, 8), warmBulbMat);
      bulb.position.set(0, 2.85, 0.4);
      grp.add(banner, bulb);
      if (withSmoke) {
        const grill = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.75, 0.6), darkSteelMat);
        grill.position.set(2.1, 0.38, 1.5);
        grp.add(grill);
        const smokeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.48 });
        for (let s = 0; s < 4; s++) {
          const puff = new THREE.Mesh(new THREE.SphereGeometry(0.18 + s * 0.04, 6, 6), smokeMat);
          const wx = x + Math.cos(rotY) * 2.1 + Math.sin(rotY) * 1.5;
          const wz = z - Math.sin(rotY) * 2.1 + Math.cos(rotY) * 1.5;
          puff.position.set(wx, 1.1 + s * 0.55, wz);
          this.group.add(puff);
          this.smokePuffs.push({ mesh: puff, baseX: wx, baseY: 1.05, baseZ: wz, phase: s * 1.6 });
        }
      }
      this.group.add(grp);
      const swapped = Math.abs(Math.sin(rotY)) > 0.5;
      const hx = swapped ? 2.25 : 2.60;
      const hz = swapped ? 2.60 : 2.25;
      this.aabbs.push({ minX: x - hx, maxX: x + hx, minZ: z - hz, maxZ: z + hz });
      const fx = Math.sin(rotY);
      const fz = Math.cos(rotY);
      const mx = x + fx * 4.4;
      const mz = z + fz * 4.4;
      this.interactShops.push({ name: title, item, kind: 'food', x: mx, z: mz, radius: 2.3 });
      this.addInteractionMarker(mx, mz, 2.3);
    };
    buildWarungTenda('PECEL LELE LAMONGAN', 'LELE · AYAM · SAMBAL TERASI', 'Pecel Lele Komplit', -19.5, 195, Math.PI * 0.5);
    buildWarungTenda('SATE MADURA CAK MAT', 'SATE AYAM · LONTONG · BUMBU KACANG', 'Sate Ayam 10 Tusuk', 236, -18.5, 0, true);
    buildWarungTenda('GABUS PUCUNG BEKASI', 'KULINER KHAS BETAWI BEKASI', 'Sayur Gabus Pucung', -19.5, -185, Math.PI * 0.5);
    buildInstancedPolyModel(POLY_BUILDINGS.reedMarketStall, warungStalls, this.group);

    // 7b. HALTE TRANSPATRIOT BEKASI (PolyMolly bus-shelter.glb)
    const busShelterSpecs: Array<[number, number, number]> = [
      [-15, -55, Math.PI * 0.5],
      [14.5, 98, -Math.PI * 0.5],
      [-85, 274, Math.PI],
      [85, -295, 0],
      [294.5, -55, -Math.PI * 0.5],
      [-294.5, 45, Math.PI * 0.5],
    ];
    const busShelters: PolyInstanceTransform[] = busShelterSpecs.map(([bx, bz, rotY]) => {
      const swapped = Math.abs(Math.sin(rotY)) > 0.5;
      const hx = swapped ? 1.15 : 2.95;
      const hz = swapped ? 2.95 : 1.15;
      this.aabbs.push({ minX: bx - hx, maxX: bx + hx, minZ: bz - hz, maxZ: bz + hz });
      return { x: bx, y: -0.32, z: bz, rotY, scale: 1.25 };
    });
    buildInstancedPolyModel(POLY_UTILITIES.busShelter, busShelters, this.group);

    // 8. MINIMARKET KEMBAR + TUKANG PARKIR (306, -126 & -105) facing West
    for (const [title, bg, acc, zPos] of [
      ['INDOMART BEKASI', '#1d4ed8', '#facc15', -126],
      ['ALFAMART BEKASI', '#dc2626', '#1d4ed8', -105],
    ] as const) {
      this.buildShopBox(title, 'PARKIR GRATIS (KATANYA)', bg, '#ffffff', acc, 306, zPos, -Math.PI * 0.5, false, 'supermarket');
      void loadPolyAsset(POLY_CHARACTERS.constructionWorker)
        .then((tpl) => {
          const pk = instantiatePolyCharacter(tpl, 'wave', 0.98, 1.0);
          pk.group.position.set(296, this.getNpcGroundY(296, zPos + 3), zPos + 3);
          pk.group.rotation.y = -Math.PI * 0.5;
          this.group.add(pk.group);
          this.polyActors.push({
            group: pk.group,
            mixer: pk.mixer,
            x: 296,
            z: zPos + 3,
            accum: Math.random() * 0.05,
            baseY: pk.group.position.y,
            baseRotY: pk.group.rotation.y,
            knock: createNpcKnockdown(),
          });
        })
        .catch(() => { });
    }

    // 9. PANGKALAN OJOL BEKASI (-26, 242)
    {
      const grp = new THREE.Group();
      grp.position.set(-26, 0, 242);
      grp.rotation.y = Math.PI * 0.5;
      const ojolMat = new THREE.MeshStandardMaterial({ color: 0x00aa5b, roughness: 0.55 });
      const roof = new THREE.Mesh(new THREE.BoxGeometry(7.2, 0.16, 3.2), ojolMat);
      roof.position.set(0, 2.55, 0);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(6.2, 1.0),
        makeLitSignMat(makeSignTexture('PANGKALAN OJOL', 'GOJEK · GRAB · BEKASI', '#065f46', '#ffffff', '#4ade80'))
      );
      sign.position.set(0, 2.55, 1.64);
      grp.add(roof, sign);
      for (const sx of [-3.2, 3.2]) {
        const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.55, 6), darkSteelMat);
        p.position.set(sx, 1.28, -1.2);
        grp.add(p);
      }
      this.group.add(grp);
      this.propGrid.add({ x: -27.2, z: 238.8, r: 0.22 });
      this.propGrid.add({ x: -27.2, z: 245.2, r: 0.22 });
    }

    // 10. PEDAGANG STARLING & GEROBAK BAKSO / NASI GORENG (PolyMolly carriage.glb)
    const gerobakCarriages: PolyInstanceTransform[] = [];
    const addGerobak = (
      title: string,
      item: string,
      kind: 'food' | 'drink',
      x: number,
      z: number,
      rotY: number
    ): void => {
      gerobakCarriages.push({ x, y: 0.04, z, rotY, scale: 0.92 });
      this.circles.push({ x, z, r: 1.2 });
      const mx = x + Math.sin(rotY) * 2.8;
      const mz = z + Math.cos(rotY) * 2.8;
      this.interactShops.push({ name: title, item, kind, x: mx, z: mz, radius: 2.3 });
      this.addInteractionMarker(mx, mz, 2.3);
    };
    addGerobak('STARLING BEKASI', 'Kopi Sachet Es', 'drink', -124, 122, 0);
    addGerobak('STARLING KALIMALANG', 'Es Teh Manis', 'drink', -24, 274, Math.PI);
    addGerobak('BAKSO SOLO MAS JOKO', 'Bakso Urat Komplit', 'food', -158, 122, 0);
    addGerobak('NASGOR TEK-TEK', 'Nasi Goreng Gila', 'food', 15.5, 174, -Math.PI * 0.5);
    buildInstancedPolyModel(POLY_UTILITIES.carriage, gerobakCarriages, this.group);

    // 11. PAK OGAH DI U-TURN
    for (const [px, pz] of [
      [0, -110],
      [0, 110],
      [280, -60],
    ]) {
      const entry: {
        x: number;
        z: number;
        waveTimer: number;
        phase: number;
        group?: THREE.Group;
        mixer?: THREE.AnimationMixer;
        accum: number;
        baseY?: number;
        baseRotY?: number;
        knock: NpcKnockdownState;
      } = {
        x: px,
        z: pz,
        waveTimer: 0,
        phase: px * 0.1 + pz * 0.05,
        accum: Math.random() * 0.05,
        knock: createNpcKnockdown(),
      };
      this.pakOgahList.push(entry);
      void loadPolyAsset(POLY_CHARACTERS.constructionWorker)
        .then((tpl) => {
          const ch = instantiatePolyCharacter(tpl, 'wave', 0.98, 1.0);
          const py = this.getNpcGroundY(px, pz);
          const rotY = px === 280 ? -Math.PI * 0.5 : pz < 0 ? 0 : Math.PI;
          ch.group.position.set(px, py, pz);
          ch.group.rotation.y = rotY;
          this.group.add(ch.group);
          entry.group = ch.group;
          entry.mixer = ch.mixer;
          entry.baseY = py;
          entry.baseRotY = rotY;
        })
        .catch(() => { });
    }

    // 12. GANG HARAPAN: TENDA KONDANGAN + JANUR KUNING & POS RONDA
    {
      const tenda = new THREE.Group();
      tenda.position.set(92, 0, -141.3);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(9.5, 0.18, 3.2), blueMat);
      roof.position.y = 2.85;
      const trimW = new THREE.Mesh(new THREE.BoxGeometry(9.6, 0.35, 3.3), whiteMat);
      trimW.position.y = 2.65;
      tenda.add(roof, trimW);
      for (const tx of [-4.4, 4.4]) {
        for (const tz of [-1.4, 1.4]) {
          const p = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.85, 6), darkSteelMat);
          p.position.set(tx, 1.42, tz);
          tenda.add(p);
        }
      }
      this.group.add(tenda);
      this.aabbs.push({ minX: 87.2, maxX: 96.8, minZ: -143.0, maxZ: -139.6 });

      const janurPole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.09, 4.8, 6), greenMat);
      janurPole.position.set(22, 2.4, -143.2);
      const janurArch = new THREE.Mesh(new THREE.BoxGeometry(0.25, 0.28, 3.2), yellowMat);
      janurArch.position.set(22, 4.45, -141.8);
      janurArch.rotation.x = 0.25;
      this.group.add(janurPole, janurArch);

      const pos = new THREE.Group();
      pos.position.set(248, 0, -133);
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.35, 3.4), woodMat);
      base.position.y = 0.18;
      const pRoof = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.2, 4), redMat);
      pRoof.rotation.y = Math.PI * 0.25;
      pRoof.position.y = 3.1;
      const kentongan = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.12, 0.7, 6), woodMat);
      kentongan.position.set(1.4, 1.8, 1.4);
      const posBulb = new THREE.Mesh(new THREE.SphereGeometry(0.16, 8, 8), warmBulbMat);
      posBulb.position.set(0, 2.45, 0);
      pos.add(base, pRoof, kentongan, posBulb);
      for (const px of [-1.4, 1.4]) {
        for (const pz of [-1.4, 1.4]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 2.5, 6), woodMat);
          post.position.set(px, 1.35, pz);
          pos.add(post);
        }
      }
      this.group.add(pos);
      this.aabbs.push({ minX: 246.2, maxX: 249.8, minZ: -134.8, maxZ: -131.2 });
    }

    // 13. SPANDUK PINGGIR JALAN KHAS INDONESIA (2-sided non-mirrored BoxGeometry, lit)
    const spandukSpecs: Array<[string, string, number, number, number, string]> = [
      ['SEDOT WC BEKASI', 'MURAH · CEPAT · 0812-XXXX', 13, 32, -Math.PI * 0.5, '#facc15'],
      ['SERVICE AC 24 JAM', 'DINGIN KEMBALI · GARANSI', -13, -52, Math.PI * 0.5, '#38bdf8'],
      ['JUAL KAVLING SYARIAH', 'DP 0% · BEBAS BANJIR (AMIN)', 293, -45, -Math.PI * 0.5, '#22c55e'],
      ['AWAS BANYAK ANAK', 'PELAN-PELAN DI GANG', 45, -136.5, 0, '#ef4444'],
      ['KOST PUTRA/PUTRI AC', 'FREE WIFI · PARKIR SEPEDA', -293, 62, Math.PI * 0.5, '#a855f7'],
      ['TAMBAL BAN & BENSIN', 'PERTAMINI · ISI ANGIN', 120, 273, 0, '#f97316'],
    ];
    for (const [t, s, sx, sz, ry, acc] of spandukSpecs) {
      const grp = new THREE.Group();
      grp.position.set(sx, 0, sz);
      grp.rotation.y = ry;
      for (const px of [-1.35, 1.35]) {
        const post = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.05, 1.94, 6), woodMat);
        post.position.set(px, 0.97, 0);
        grp.add(post);
      }
      const spMat = makeLitSignMat(makeSignTexture(t, s, '#ffffff', '#111827', acc));
      const sp = new THREE.Mesh(
        new THREE.BoxGeometry(3.6, 1.05, 0.06),
        [woodMat, woodMat, woodMat, woodMat, spMat, spMat]
      );
      sp.position.set(0, 2.45, 0);
      grp.add(sp);
      this.group.add(grp);
    }

    // 14. SENAM AEROBIK CFD PAGI + TENDA UMKM DI ALUN-ALUN (-140, 158)
    {
      const cfd = new THREE.Group();
      const cfdCharPool = [
        POLY_CHARACTERS.jogger,
        POLY_CHARACTERS.gymMember,
        POLY_CHARACTERS.arcadeTeen,
        POLY_CHARACTERS.studentF,
        POLY_CHARACTERS.suburbanMom,
      ];
      for (let i = 0; i < 10; i++) {
        const isLeader = i === 0;
        const dx = isLeader ? -140 : -144 + ((i - 1) % 3) * 4;
        const dz = isLeader ? 150 : 156 + Math.floor((i - 1) / 3) * 4;
        void loadPolyAsset(cfdCharPool[i % cfdCharPool.length])
          .then((tpl) => {
            const ch = instantiatePolyCharacter(tpl, 'dance', 0.98, 1.0);
            ch.group.position.set(dx, this.getNpcGroundY(dx, dz), dz);
            ch.group.rotation.y = isLeader ? 0 : Math.PI;
            cfd.add(ch.group);
            this.cfdMixers.push(ch.mixer);
          })
          .catch(() => { });
      }
      for (const [bx, col] of [
        [-162, redMat],
        [-118, blueMat],
      ] as const) {
        const tent = new THREE.Mesh(new THREE.ConeGeometry(2.6, 1.2, 4), col);
        tent.rotation.y = Math.PI * 0.25;
        tent.position.set(bx, 2.8, 162);
        const table = new THREE.Mesh(new THREE.BoxGeometry(2.8, 0.8, 1.1), woodMat);
        table.position.set(bx, 0.45, 162);
        cfd.add(tent, table);
        this.aabbs.push({ minX: bx - 1.4, maxX: bx + 1.4, minZ: 162 - 0.6, maxZ: 162 + 0.6 });
      }
      this.group.add(cfd);
      this.cfdGroup = cfd;
    }

    // 15. RSUD KOTA BEKASI PLOT (-195, -242, facing North toward z = -280) + 12 PERUMAHAN BEKASI
    {
      const hx = -195;
      const hz = -242;
      const hPlot = new THREE.Group();
      hPlot.position.set(hx, -0.32, hz);
      hPlot.rotation.y = Math.PI;
      const hSign = new THREE.Mesh(
        new THREE.PlaneGeometry(14, 2.4),
        makeLitSignMat(
          makeSignTexture('RSUD KOTA BEKASI', 'IGD 24 JAM · AMBULANS', '#ffffff', '#dc2626', '#0ea5e9')
        )
      );
      hSign.position.set(0, 4.2, 13.5);
      hPlot.add(hSign);
      this.group.add(hPlot);
      this.polyHospitalPlot = hPlot;
      this.aabbs.push({ minX: hx - 13, maxX: hx + 13, minZ: hz - 13, maxZ: hz + 13 });
      this.photoLandmarks.push({ name: 'RSUD Kota Bekasi', x: hx, z: hz - 15, radius: 22 });

      const houseSpecs: Array<{ relPath: string; x: number; z: number; rotY: number; scale: number }> = [
        { relPath: POLY_BUILDINGS.capeCod, x: -120, z: -308, rotY: 0, scale: 1.05 },
        { relPath: POLY_BUILDINGS.craftsman, x: -156, z: -308, rotY: 0, scale: 1.0 },
        { relPath: POLY_BUILDINGS.splitLevel, x: -234, z: -308, rotY: 0, scale: 1.0 },
        { relPath: POLY_BUILDINGS.cottage, x: -235, z: 368, rotY: Math.PI, scale: 1.2 },
        { relPath: POLY_BUILDINGS.capeCod, x: -82, z: 368, rotY: Math.PI, scale: 1.05 },
        { relPath: POLY_BUILDINGS.craftsman, x: 75, z: 368, rotY: Math.PI, scale: 1.0 },
        { relPath: POLY_BUILDINGS.splitLevel, x: 225, z: 368, rotY: Math.PI, scale: 1.0 },
        { relPath: POLY_BUILDINGS.cottage, x: 314, z: -205, rotY: -Math.PI * 0.5, scale: 1.2 },
        { relPath: POLY_BUILDINGS.capeCod, x: 314, z: -170, rotY: -Math.PI * 0.5, scale: 1.05 },
        { relPath: POLY_BUILDINGS.craftsman, x: 314, z: 55, rotY: -Math.PI * 0.5, scale: 1.0 },
        { relPath: POLY_BUILDINGS.splitLevel, x: 314, z: 115, rotY: -Math.PI * 0.5, scale: 1.0 },
        { relPath: POLY_BUILDINGS.cottage, x: 314, z: 175, rotY: -Math.PI * 0.5, scale: 1.2 },
      ];
      for (const hs of houseSpecs) {
        this.polyHouses.push(hs);
        const swapped = Math.abs(Math.sin(hs.rotY)) > 0.5;
        const baseW =
          hs.relPath === POLY_BUILDINGS.cottage
            ? 4.1
            : hs.relPath === POLY_BUILDINGS.splitLevel
              ? 6.9
              : 5.7;
        const baseD =
          hs.relPath === POLY_BUILDINGS.cottage
            ? 4.0
            : hs.relPath === POLY_BUILDINGS.craftsman
              ? 6.15
              : hs.relPath === POLY_BUILDINGS.splitLevel
                ? 5.35
                : 5.7;
        const hx = (swapped ? baseD : baseW) * hs.scale;
        const hz = (swapped ? baseW : baseD) * hs.scale;
        this.aabbs.push({ minX: hs.x - hx, maxX: hs.x + hx, minZ: hs.z - hz, maxZ: hs.z + hz });
      }
    }
  }

  private buildShopBox(
    title: string,
    sub: string,
    bg: string,
    fg: string,
    acc: string,
    x: number,
    z: number,
    rotY: number,
    registerCoffee = true,
    kind: 'cafe' | 'cafe-large' | 'supermarket' | 'kiosk' | 'store' | 'store-2' = 'cafe'
  ): void {
    const grp = new THREE.Group();
    grp.position.set(x, -0.35, z);
    grp.rotation.y = rotY;

    if (kind === 'supermarket' || kind === 'kiosk') {
      const isSuper = kind === 'supermarket';
      const relPath = isSuper ? POLY_BUILDINGS.convenienceStore : POLY_BUILDINGS.streetKiosk;
      const modelScale = isSuper ? 0.85 : 1.45;
      void loadPolyAsset(relPath)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, modelScale);
          inst.group.position.y = 0.03;
          grp.add(inst.group);
        })
        .catch(() => { });
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(isSuper ? 6.8 : 4.2, isSuper ? 1.5 : 1.05),
        makeLitSignMat(makeSignTexture(title, sub, bg, fg, acc))
      );
      sign.position.set(0, isSuper ? 4.55 : 4.35, isSuper ? 3.65 : 1.95);
      grp.add(sign);
    } else {
      const isCafe = kind === 'cafe' || kind === 'cafe-large';
      const relPath =
        kind === 'cafe-large'
          ? POLY_BUILDINGS.coffeeShopMultiLevel
          : kind === 'cafe'
            ? POLY_BUILDINGS.coffeeShop
            : kind === 'store-2'
              ? POLY_BUILDINGS.store2
              : POLY_BUILDINGS.store;
      const modelScale =
        kind === 'cafe-large'
          ? 1.75
          : kind === 'cafe'
            ? 1.65
            : kind === 'store-2'
              ? 0.148
              : 0.0175;
      void loadPolyAsset(relPath)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, modelScale);
          inst.group.position.y = 0.03;
          grp.add(inst.group);
        })
        .catch(() => { });

      // Freestanding sidewalk signboard with posts strictly below the panel
      const signX = 3.5;
      const signZ = isCafe ? 3.45 : 4.55;
      const signPostMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.45 });
      const signBack = new THREE.Mesh(new THREE.BoxGeometry(3.7, 1.02, 0.14), signPostMat);
      signBack.position.set(signX, 2.66, signZ - 0.08);
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(3.6, 0.95),
        makeLitSignMat(makeSignTexture(title, sub, bg, fg, acc))
      );
      sign.position.set(signX, 2.66, signZ);
      const postGeo = new THREE.CylinderGeometry(0.06, 0.07, 2.15, 6);
      for (const pxOff of [-1.4, 1.4]) {
        const post = new THREE.Mesh(postGeo, signPostMat);
        post.position.set(signX + pxOff, 1.075, signZ - 0.08);
        grp.add(post);
      }
      grp.add(signBack, sign);

      if (isCafe) {
        const potMat = new THREE.MeshStandardMaterial({ color: 0xb85c38, roughness: 0.8 });
        const potGeo = new THREE.CylinderGeometry(0.32, 0.24, 0.5, 8);
        for (const px of [-4.6, 4.9]) {
          const pot = new THREE.Mesh(potGeo, potMat);
          pot.position.set(px, 0.25, 2.95);
          grp.add(pot);
          void loadPolyAsset(POLY_TREES.bush)
            .then((tpl) => {
              const inst = instantiatePolyStatic(tpl, 0.55);
              inst.group.position.set(px, 0.48, 2.95);
              grp.add(inst.group);
            })
            .catch(() => { });
        }
      }
    }

    this.group.add(grp);
    const shopBaseHalf =
      kind === 'cafe'
        ? [5.2, 2.5]
        : kind === 'cafe-large'
          ? [5.5, 2.6]
          : kind === 'store'
            ? [6.3, 3.45]
            : kind === 'store-2'
              ? [6.05, 4.55]
              : kind === 'supermarket'
                ? [5.3, 4.55]
                : [3.2, 2.7];
    const shopSwapped = Math.abs(Math.sin(rotY)) > 0.5;
    const shopHx = shopSwapped ? shopBaseHalf[1] : shopBaseHalf[0];
    const shopHz = shopSwapped ? shopBaseHalf[0] : shopBaseHalf[1];
    this.aabbs.push({ minX: x - shopHx, maxX: x + shopHx, minZ: z - shopHz, maxZ: z + shopHz });
    const fx = Math.sin(rotY);
    const fz = Math.cos(rotY);
    this.shopFronts.push({ x, z, fx, fz });
    if (registerCoffee) {
      this.coffeeZones.push({ name: title, x, z, radius: 26 });
    }
    if (registerCoffee || title === 'WARMINDO 24 JAM') {
      const item =
        title === 'TOKO KOPI TUKU'
          ? 'Es Kopi Susu Tetangga'
          : title === 'MATTEA COFFEE'
            ? 'Matcha Latte'
            : title === 'KOPITAGRAM'
              ? 'Es Kopi Aren'
              : 'Indomie Telor + Es Teh';
      const shopKind: 'food' | 'drink' = title === 'WARMINDO 24 JAM' ? 'food' : 'drink';
      const dist = kind === 'kiosk' ? 5.5 : 9.2;
      const rad = kind === 'kiosk' ? 2.4 : 2.6;
      const mx = x + fx * dist;
      const mz = z + fz * dist;
      this.interactShops.push({ name: title, item, kind: shopKind, x: mx, z: mz, radius: rad });
      this.addInteractionMarker(mx, mz, rad);
    }
  }

  private buildCoffeeCorridor(): void {
    this.buildShopBox(
      'TOKO KOPI TUKU',
      'TETANGGA TUKU · KOPI SUSU',
      '#f6efe6',
      '#3a261c',
      '#c45e32',
      252,
      120,
      Math.PI * 0.5,
      true,
      'cafe'
    );
    this.buildShopBox(
      'KOPITAGRAM',
      'NGGAK HARUS RIBET',
      '#14161c',
      '#ffffff',
      '#e04d45',
      65,
      232,
      0,
      true,
      'cafe-large'
    );

    // Authentic local Bekasi shops: Bekasi Mart, Toko Sepeda, Toko Kelontong, Warmindo 24 Jam, Tambal Ban
    this.buildShopBox(
      'BEKASI MART',
      'MINIMARKET · ATM · KOPI DINGIN',
      '#ffffff',
      '#1d4ed8',
      '#dc2626',
      -250,
      -210,
      -Math.PI * 0.5,
      false,
      'supermarket'
    );
    this.buildShopBox(
      'TOKO SEPEDA BEKASI',
      'SPAREPART · HELM · AKSESORIS',
      '#0f172a',
      '#ffffff',
      '#38bdf8',
      252,
      168,
      Math.PI * 0.5,
      false,
      'store'
    );
    this.buildShopBox(
      'TOKO KELONTONG JAYA',
      'SEMBAKO · MINUMAN DINGIN',
      '#7c2d12',
      '#ffffff',
      '#facc15',
      -250,
      -162,
      -Math.PI * 0.5,
      false,
      'store-2'
    );
    this.buildShopBox(
      'WARMINDO 24 JAM',
      'INDOMIE · GORENGAN · ES TEH',
      '#14532d',
      '#ffffff',
      '#facc15',
      252,
      48,
      Math.PI * 0.5,
      false,
      'kiosk'
    );
    this.buildShopBox(
      'TAMBAL BAN',
      'ISI ANGIN · TUBELESS · 24 JAM',
      '#111827',
      '#facc15',
      '#ef4444',
      30,
      80,
      -Math.PI * 0.5,
      false,
      'kiosk'
    );

    // PKL Gerobak (PolyMolly carriage.glb)
    const pklCoords: Array<[number, number, number]> = [
      [-180, 352, Math.PI],
      [-70, 352, Math.PI],
      [70, 352, Math.PI],
      [190, 352, Math.PI],
      [18, -75, -Math.PI * 0.5],
      [-18, 170, Math.PI * 0.5],
    ];
    const pklCarriages: PolyInstanceTransform[] = pklCoords.map(([px, pz, rotY]) => {
      this.circles.push({ x: px, z: pz, r: 1.25 });
      return { x: px, y: -0.32, z: pz, rotY: rotY + Math.PI * 0.5, scale: 0.96 };
    });
    buildInstancedPolyModel(POLY_UTILITIES.carriage, pklCarriages, this.group);
  }

  private buildDenseBekasiStreetscape(): void {
    // 1. Dense 1-2 Story Ruko & Stores Bekasi rows along main boulevards (pit-garage, store, store-2)
    const maxRukos = 160;
    const pitGarage2List: PolyInstanceTransform[] = [];
    const pitGarage1List: PolyInstanceTransform[] = [];
    const store1List: PolyInstanceTransform[] = [];
    const store2List: PolyInstanceTransform[] = [];

    let seed = 739182;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const placedRukos: Array<{ x: number; z: number; r: number }> = [];
    const isClearOfRukos = (x: number, z: number, minD: number): boolean => {
      for (const rk of placedRukos) {
        if (Math.hypot(x - rk.x, z - rk.z) < rk.r + minD) return false;
      }
      return true;
    };

    // 0a. Corner Apartments at Street Intersections (corner-apartement.glb)
    const cornerAptSpecs: Array<[number, number, number]> = [
      // Center intersection (0, 0)
      [-22.5, -22.5, 0],
      [22.5, -22.5, -Math.PI * 0.5],
      [22.5, 22.5, Math.PI],
      // East intersection (280, 0)
      [302.5, -22.5, -Math.PI * 0.5],
      [257.5, 22.5, Math.PI * 0.5],
      [302.5, 22.5, Math.PI],
      // NE intersection (280, -280)
      [257.5, -302.5, 0],
      [302.5, -302.5, -Math.PI * 0.5],
      [257.5, -257.5, Math.PI * 0.5],
      [302.5, -257.5, Math.PI],
      // NW intersection (-280, -280)
      [-302.5, -302.5, 0],
      [-257.5, -302.5, -Math.PI * 0.5],
      [-257.5, -257.5, Math.PI],
      // West intersection (-280, 0)
      [-257.5, -22.5, -Math.PI * 0.5],
    ];
    const cornerAptTransforms: PolyInstanceTransform[] = [];
    for (const [ax, az, rotY] of cornerAptSpecs) {
      if (!this.isClearOfLayout(ax, az, 6.0)) continue;
      cornerAptTransforms.push({ x: ax, y: -0.32, z: az, rotY, scale: 1.55 });
      placedRukos.push({ x: ax, z: az, r: 9.5 });
      this.circles.push({ x: ax, z: az, r: 8.5 });
      this.aabbs.push({ minX: ax - 8.2, maxX: ax + 8.2, minZ: az - 8.2, maxZ: az + 8.2 });
    }
    buildInstancedPolyModel(POLY_BUILDINGS.cornerApartment, cornerAptTransforms, this.group);

    // 0b. Mid-Block Urban Apartments along Main Boulevards (apartment.glb)
    const midAptCorridors: Array<{ axis: 'x' | 'z'; fixed: number; pts: number[] }> = [
      { axis: 'x', fixed: 0, pts: [-185, -105, -45, 45, 105, 185] },
      { axis: 'x', fixed: -280, pts: [-200, -100, 185] },
      { axis: 'z', fixed: 0, pts: [-175, -65, 65, 175] },
      { axis: 'z', fixed: 280, pts: [-175, -65, 65, 175] },
      { axis: 'z', fixed: -280, pts: [-175, -65, 65, 175] },
    ];
    const midAptTransforms: PolyInstanceTransform[] = [];
    for (const cor of midAptCorridors) {
      for (const p of cor.pts) {
        if (midAptTransforms.length >= 24) break;
        const side = (Math.abs(p) + midAptTransforms.length) % 2 === 0 ? -1 : 1;
        const ax = cor.axis === 'x' ? p : cor.fixed + side * 22.5;
        const az = cor.axis === 'z' ? p : cor.fixed + side * 22.5;
        if (Math.abs(az - 234) < 12) continue;
        if (!this.isClearOfLayout(ax, az, 7.5)) continue;
        if (!isClearOfRukos(ax, az, 9.5)) continue;
        const rotY = cor.axis === 'x' ? (side > 0 ? Math.PI : 0) : side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
        midAptTransforms.push({ x: ax, y: -0.32, z: az, rotY, scale: 1.55 });
        placedRukos.push({ x: ax, z: az, r: 9.0 });
        const aptSwapped = Math.abs(Math.sin(rotY)) > 0.5;
        const aptHx = aptSwapped ? 7.6 : 4.65;
        const aptHz = aptSwapped ? 4.65 : 7.6;
        this.aabbs.push({ minX: ax - aptHx, maxX: ax + aptHx, minZ: az - aptHz, maxZ: az + aptHz });
      }
    }
    buildInstancedPolyModel(POLY_BUILDINGS.apartment, midAptTransforms, this.group);

    let rIdx = 0;
    const kampungHouses: PolyInstanceTransform[] = [];
    const corridors: Array<{ axis: 'x' | 'z'; fixed: number; min: number; max: number }> = [
      { axis: 'x', fixed: 0, min: -255, max: 255 },
      { axis: 'x', fixed: -280, min: -255, max: 255 },
      { axis: 'x', fixed: 260, min: -255, max: 255 },
      { axis: 'z', fixed: 0, min: -255, max: 235 },
      { axis: 'z', fixed: 280, min: -255, max: 235 },
      { axis: 'z', fixed: -280, min: -255, max: 235 },
      { axis: 'x', fixed: -140, min: 25, max: 255 }, // Gang Harapan kampung houses
    ];

    for (const cor of corridors) {
      for (let p = cor.min; p <= cor.max && rIdx < maxRukos; p += 18) {
        for (const side of [-1, 1]) {
          if (rIdx >= maxRukos) break;
          const isGangHarapan = cor.fixed === -140;
          const off = isGangHarapan ? side * 10.5 : side * 22.5;
          const rx = cor.axis === 'x' ? p : cor.fixed + off;
          const rz = cor.axis === 'z' ? p : cor.fixed + off;
          const h = isGangHarapan ? 4.2 + rand() * 1.8 : 7.5 + rand() * 4.5;

          if (!this.isClearOfLayout(rx, rz, isGangHarapan ? 4.0 : 6.2, isGangHarapan)) continue;
          if (!isClearOfRukos(rx, rz, isGangHarapan ? 4.8 : 7.2)) continue;

          const yaw = cor.axis === 'x' ? (side > 0 ? Math.PI : 0) : side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
          if (isGangHarapan) {
            kampungHouses.push({
              x: rx,
              y: -0.32,
              z: rz,
              rotY: yaw,
              scale: 0.062 + rand() * 0.012,
            });
            placedRukos.push({ x: rx, z: rz, r: 5.5 });
            this.aabbs.push({ minX: rx - 4.0, maxX: rx + 4.0, minZ: rz - 3.6, maxZ: rz + 3.6 });
            continue;
          }

          const rRoll = rand();
          let sc = 0.78 + rand() * 0.1;
          let rw = 12.42 * sc;
          let rd = 15.04 * sc;
          let targetList = pitGarage1List;
          if (rRoll < 0.2) {
            sc = 0.0165 + rand() * 0.0018;
            rw = 718.55 * sc;
            rd = 392.05 * sc;
            targetList = store1List;
          } else if (rRoll < 0.4) {
            sc = 0.14 + rand() * 0.012;
            rw = 81.32 * sc;
            rd = 61.46 * sc;
            targetList = store2List;
          } else if (h >= 9.6) {
            targetList = pitGarage2List;
          }
          targetList.push({
            x: rx,
            y: -0.32,
            z: rz,
            rotY: yaw,
            scale: sc,
          });

          placedRukos.push({ x: rx, z: rz, r: Math.max(rw, rd) * 0.52 });
          const halfX = (cor.axis === 'z' ? rd : rw) * 0.5;
          const halfZ = (cor.axis === 'z' ? rw : rd) * 0.5;
          this.aabbs.push({ minX: rx - halfX, maxX: rx + halfX, minZ: rz - halfZ, maxZ: rz + halfZ });
          rIdx++;
        }
      }
    }
    buildInstancedPolyModel(POLY_BUILDINGS.pitGarage2, pitGarage2List, this.group);
    buildInstancedPolyModel(POLY_BUILDINGS.pitGarage, pitGarage1List, this.group);
    buildInstancedPolyModel(POLY_BUILDINGS.store, store1List, this.group);
    buildInstancedPolyModel(POLY_BUILDINGS.store2, store2List, this.group);
    buildInstancedPolyModel(POLY_BUILDINGS.house, kampungHouses, this.group);

    // 2. Urban Office & Apartment Towers (PolyMolly large-building.glb)
    const innerTowers: PolyInstanceTransform[] = [];
    for (let i = 0; i < 40 && innerTowers.length < 40; i++) {
      const bx = -245 + (i % 7) * 82 + (rand() - 0.5) * 10;
      const bz = -245 + Math.floor(i / 7) * 96 + (rand() - 0.5) * 10;
      if (bx < -255 || bx > 255 || bz < -255 || bz > 235) continue;
      if (!this.isClearOfLayout(bx, bz, 14)) continue;
      if (!isClearOfRukos(bx, bz, 13)) continue;

      const w = 16 + rand() * 14;
      const d = 16 + rand() * 14;
      const h = 24 + rand() * 30;
      let bestDist = Infinity;
      let towerYaw = 0;
      for (const rx of [-280, 0, 280]) {
        const dist = Math.abs(rx - bx);
        if (dist < bestDist) {
          bestDist = dist;
          towerYaw = rx > bx ? Math.PI * 0.5 : -Math.PI * 0.5;
        }
      }
      for (const rz of [-280, 0, 260, 342]) {
        const dist = Math.abs(rz - bz);
        if (dist < bestDist) {
          bestDist = dist;
          towerYaw = rz > bz ? 0 : Math.PI;
        }
      }

      innerTowers.push({
        x: bx,
        y: -0.32,
        z: bz,
        rotY: towerYaw,
        scale: 1,
        scaleX: w / 1.24,
        scaleY: h / 4.48,
        scaleZ: d / 1.24,
      });
      placedRukos.push({ x: bx, z: bz, r: Math.max(w, d) * 0.58 });
      const swapped = Math.abs(Math.sin(towerYaw)) > 0.5;
      const halfX = (swapped ? d : w) * 0.56;
      const halfZ = (swapped ? w : d) * 0.56;
      this.aabbs.push({ minX: bx - halfX, maxX: bx + halfX, minZ: bz - halfZ, maxZ: bz + halfZ });
    }
    buildInstancedPolyModel(POLY_BUILDINGS.largeBuilding, innerTowers, this.group);

    // 3. Lush Boulevard & Riverside Trees (PolyMolly instanced trees & palms)
    const maxTrees = 180;
    const cityTreeTransforms: PolyInstanceTransform[] = [];
    const cityPalmTransforms: PolyInstanceTransform[] = [];
    const cityCoconutTransforms: PolyInstanceTransform[] = [];

    let tIdx = 0;
    for (let i = 0; i < 240 && tIdx < maxTrees; i++) {
      let tx: number;
      let tz: number;
      const isRiverside = i < 48;
      if (isRiverside) {
        // Kalimalang riverside trees
        tx = -330 + (i % 24) * 28;
        tz = i < 24 ? 275 : 352;
      } else {
        tx = -340 + ((i - 48) % 14) * 52 + (rand() - 0.5) * 14;
        tz = -320 + Math.floor((i - 48) / 14) * 48 + (rand() - 0.5) * 14;
      }
      if (Math.abs(tx) < 16 || Math.abs(tx + 280) < 16 || Math.abs(tx - 280) < 16) continue;
      if (Math.abs(tz) < 16 || Math.abs(tz + 280) < 16 || Math.abs(tz - 260) < 16) continue;
      if (tx < -290 && tz > -272 && tz < 252) continue;
      if (tz > 280 && tz < 346) continue;
      if (Math.hypot(tx + 140, tz + 140) < 62 || Math.hypot(tx, tz + 280) < 48) continue;
      if (!isClearOfRukos(tx, tz, 3.2)) continue;
      if (!isRiverside) {
        if (!this.isClearOfLayout(tx, tz, 2.2)) continue;
      } else {
        let clearRiverTree = true;
        for (const c of this.circles) {
          if (Math.hypot(tx - c.x, tz - c.z) < c.r + 3.0) {
            clearRiverTree = false;
            break;
          }
        }
        if (clearRiverTree) {
          for (const b of this.aabbs) {
            if (tx > b.minX - 3.0 && tx < b.maxX + 3.0 && tz > b.minZ - 3.0 && tz < b.maxZ + 3.0) {
              clearRiverTree = false;
              break;
            }
          }
        }
        if (!clearRiverTree) continue;
      }

      const rotY = rand() * Math.PI * 2;
      if (isRiverside) {
        const sc = 0.95 + rand() * 0.25;
        if (i % 2 === 0) {
          cityPalmTransforms.push({ x: tx, y: -0.35, z: tz, rotY, scale: sc });
        } else {
          cityCoconutTransforms.push({ x: tx, y: -0.35, z: tz, rotY, scale: sc });
        }
      } else if (tIdx % 4 === 0) {
        const sc = 0.9 + rand() * 0.25;
        if (tIdx % 8 === 0) {
          cityPalmTransforms.push({ x: tx, y: -0.35, z: tz, rotY, scale: sc });
        } else {
          cityCoconutTransforms.push({ x: tx, y: -0.35, z: tz, rotY, scale: sc });
        }
      } else {
        cityTreeTransforms.push({ x: tx, y: -0.35, z: tz, rotY, scale: 1.25 + rand() * 0.45 });
      }
      tIdx++;
    }
    buildInstancedPolyModel(POLY_TREES.tree, cityTreeTransforms, this.group);
    buildInstancedPolyModel(POLY_TREES.palm, cityPalmTransforms, this.group);
    buildInstancedPolyModel(POLY_TREES.coconutPalm, cityCoconutTransforms, this.group);
    for (const t of cityTreeTransforms) this.treeShadowEntries.push({ x: t.x, y: t.y, z: t.z, scale: t.scale });
    for (const t of cityPalmTransforms) this.treeShadowEntries.push({ x: t.x, y: t.y, z: t.z, scale: t.scale * 0.85 });
    for (const t of cityCoconutTransforms) this.treeShadowEntries.push({ x: t.x, y: t.y, z: t.z, scale: t.scale * 0.85 });
  }

  private buildHutanKotaGravel(): void {
    // 1. Undulating Forest Terrain Mesh (x in [-472..-296], z in [-266..+246])
    const tGeo = new THREE.PlaneGeometry(176, 512, 56, 128);
    tGeo.rotateX(-Math.PI / 2);
    tGeo.translate(-384, 0, -10);
    const posAttr = tGeo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);
    const col = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const wx = posAttr.getX(i);
      const wz = posAttr.getZ(i);
      const wy = getForestTerrainY(wx, wz);
      posAttr.setY(i, wy);

      const dRiv = Math.abs(wx - getForestRiverX(wz));
      if (dRiv < 7.5) {
        col.setHex(0x3a3228); // riverbed pebble/mud
      } else if (dRiv < 12.2) {
        col.setHex(0x8e795c); // sandy riverbank
      } else if (wy > 1.0) {
        col.setHex(0x3d6636); // ridge forest moss
      } else {
        col.setHex(0x4a7340); // lush forest floor
      }
      colors[i * 3] = col.r;
      colors[i * 3 + 1] = col.g;
      colors[i * 3 + 2] = col.b;
    }
    tGeo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    tGeo.computeVertexNormals();
    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.02,
    });
    this.group.add(new THREE.Mesh(tGeo, terrainMat));

    // 2. Sungai Hutan Kota Water Ribbon (ground-tile-water.glb) & Sandy Riverbanks (ground-tile-sand.glb)
    const rSegs = 64;
    const riverVerts: number[] = [];
    const riverUvs: number[] = [];
    const riverIdx: number[] = [];
    const bankLVerts: number[] = [];
    const bankRVerts: number[] = [];
    const bankIdx: number[] = [];
    for (let i = 0; i <= rSegs; i++) {
      const u = i / rSegs;
      const z = THREE.MathUtils.lerp(-256, 236, u);
      const rx = getForestRiverX(z);
      if (i % 2 === 0) {
        this.forestRiverMinimapPoints.push(worldToMinimapFreeRoam(rx, z));
      }
      riverVerts.push(rx - 9.2, -0.16, z, rx + 9.2, -0.16, z);
      riverUvs.push(0, u, 1, u);
      const bl0 = rx - 12.2;
      const bl1 = rx - 7.4;
      const br0 = rx + 7.4;
      const br1 = rx + 12.2;
      bankLVerts.push(bl0, getForestTerrainY(bl0, z) + 0.04, z, bl1, getForestTerrainY(bl1, z) + 0.04, z);
      bankRVerts.push(br0, getForestTerrainY(br0, z) + 0.04, z, br1, getForestTerrainY(br1, z) + 0.04, z);
      if (i < rSegs) {
        const a = i * 2;
        riverIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        bankIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const riverGeo = new THREE.BufferGeometry();
    riverGeo.setAttribute('position', new THREE.Float32BufferAttribute(riverVerts, 3));
    riverGeo.setAttribute('uv', new THREE.Float32BufferAttribute(riverUvs, 2));
    riverGeo.setIndex(riverIdx);
    riverGeo.computeVertexNormals();
    const riverWaterMat = createCartoonWaterMaterial({
      uvScale: 0.048,
      waterColor: '#0284c7',
      waterSpeed: [0.02, -0.22],
      foamMode: 'uv_x',
      foamWidth: 0.11,
      foamStrength: 0.85,
      side: THREE.DoubleSide,
    });
    this.waterMats.push(riverWaterMat);
    this.group.add(new THREE.Mesh(riverGeo, riverWaterMat));
    const sandBankMat = new THREE.MeshStandardMaterial({
      color: 0xc2a679,
      roughness: 0.95,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
    });
    for (const bVerts of [bankLVerts, bankRVerts]) {
      const bGeo = new THREE.BufferGeometry();
      bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bVerts, 3));
      bGeo.setIndex(bankIdx);
      bGeo.computeVertexNormals();
      this.group.add(new THREE.Mesh(bGeo, sandBankMat));
    }

    // 3. Unified Winding Gravel Trail Network (ground-tile-gravel.glb)

    const rxN = getForestRiverX(-215);
    const rxS = getForestRiverX(205);
    const rxC = getForestRiverX(0);

    const eastCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(rxS + 13.6, 0, 205),
        new THREE.Vector3(rxS + 26, 0, 205),
        new THREE.Vector3(-332, 0, 194),
        new THREE.Vector3(-316, 0, 130),
        new THREE.Vector3(-328, 0, 65),
        new THREE.Vector3(-312, 0, 0),
        new THREE.Vector3(-328, 0, -72),
        new THREE.Vector3(-316, 0, -140),
        new THREE.Vector3(-332, 0, -200),
        new THREE.Vector3(rxN + 26, 0, -215),
        new THREE.Vector3(rxN + 13.6, 0, -215),
      ],
      false
    );
    const westCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(rxN - 13.6, 0, -215),
        new THREE.Vector3(rxN - 26, 0, -215),
        new THREE.Vector3(-434, 0, -200),
        new THREE.Vector3(-446, 0, -145),
        new THREE.Vector3(-435, 0, -75),
        new THREE.Vector3(-444, 0, 0),
        new THREE.Vector3(-432, 0, 75),
        new THREE.Vector3(-444, 0, 145),
        new THREE.Vector3(-432, 0, 194),
        new THREE.Vector3(rxS - 26, 0, 205),
        new THREE.Vector3(rxS - 13.6, 0, 205),
      ],
      false
    );
    const fordCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-289, 0, 0),
        new THREE.Vector3(-298, 0, 0),
        new THREE.Vector3(-312, 0, 0),
        new THREE.Vector3(-342, 0, 0),
        new THREE.Vector3(rxC, 0, 0),
        new THREE.Vector3(-412, 0, 0),
        new THREE.Vector3(-444, 0, 0),
      ],
      false
    );
    const neConnCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-289, 0, -140),
        new THREE.Vector3(-302, 0, -140),
        new THREE.Vector3(-316, 0, -140),
      ],
      false
    );
    const seConnCurve = new THREE.CatmullRomCurve3(
      [
        new THREE.Vector3(-289, 0, 130),
        new THREE.Vector3(-302, 0, 130),
        new THREE.Vector3(-316, 0, 130),
      ],
      false
    );

    const eastSamples = eastCurve.getSpacedPoints(185);
    const westSamples = westCurve.getSpacedPoints(185);
    const fordSamples = fordCurve.getSpacedPoints(65);
    const neSamples = neConnCurve.getSpacedPoints(14);
    const seSamples = seConnCurve.getSpacedPoints(14);

    for (let i = 0; i < eastSamples.length; i += 4) {
      this.gravelMinimapPoints.push(worldToMinimapFreeRoam(eastSamples[i].x, eastSamples[i].z));
    }
    this.gravelMinimapPoints.push(worldToMinimapFreeRoam(rxN - 13.6, -215));
    for (let i = 0; i < westSamples.length; i += 4) {
      this.gravelMinimapPoints.push(worldToMinimapFreeRoam(westSamples[i].x, westSamples[i].z));
    }
    this.gravelMinimapPoints.push(worldToMinimapFreeRoam(rxS + 13.6, 205));

    for (let i = 0; i < eastSamples.length; i += 10) {
      const p = eastSamples[i];
      this.gravelLoopPoints.push(new THREE.Vector3(p.x, getForestTerrainY(p.x, p.z), p.z));
    }
    this.gravelLoopPoints.push(new THREE.Vector3(rxN, getForestBridgeY(rxN, -215), -215));
    for (let i = 0; i < westSamples.length; i += 10) {
      const p = westSamples[i];
      this.gravelLoopPoints.push(new THREE.Vector3(p.x, getForestTerrainY(p.x, p.z), p.z));
    }
    this.gravelLoopPoints.push(new THREE.Vector3(rxS, getForestBridgeY(rxS, 205), 205));

    this.gravelConnectorMinimapPaths.push(
      fordSamples.filter((_, idx) => idx % 4 === 0).map((p) => worldToMinimapFreeRoam(p.x, p.z)),
      neSamples.map((p) => worldToMinimapFreeRoam(p.x, p.z)),
      seSamples.map((p) => worldToMinimapFreeRoam(p.x, p.z))
    );

    const trailSurfaceY = (x: number, z: number): number => {
      if (isOnForestBridge(x, z)) return getForestBridgeY(x, z) + 0.035;
      const base = getForestTerrainY(x, z) + 0.09;
      if (x > -296) {
        const t = THREE.MathUtils.clamp((x - -296) / 7, 0, 1);
        return THREE.MathUtils.lerp(base, 0.06, t);
      }
      return base;
    };

    const dirtCv = document.createElement('canvas');
    dirtCv.width = 256;
    dirtCv.height = 256;
    const dCtx = dirtCv.getContext('2d')!;
    dCtx.fillStyle = '#7b5636';
    dCtx.fillRect(0, 0, 256, 256);
    // Darker soil borders on left/right edges
    const edgeGradL = dCtx.createLinearGradient(0, 0, 32, 0);
    edgeGradL.addColorStop(0, 'rgba(72, 46, 24, 0.72)');
    edgeGradL.addColorStop(1, 'rgba(72, 46, 24, 0)');
    dCtx.fillStyle = edgeGradL;
    dCtx.fillRect(0, 0, 32, 256);
    const edgeGradR = dCtx.createLinearGradient(224, 0, 256, 0);
    edgeGradR.addColorStop(0, 'rgba(72, 46, 24, 0)');
    edgeGradR.addColorStop(1, 'rgba(72, 46, 24, 0.72)');
    dCtx.fillStyle = edgeGradR;
    dCtx.fillRect(224, 0, 32, 256);
    // Subtle twin tire tracks
    dCtx.fillStyle = 'rgba(84, 54, 30, 0.42)';
    dCtx.fillRect(68, 0, 26, 256);
    dCtx.fillRect(162, 0, 26, 256);
    // Organic dirt grain & pebbles
    for (let i = 0; i < 900; i++) {
      const px = (i * 73 + 19) % 256;
      const py = (i * 137 + 41) % 256;
      const sz = 1 + (i % 3);
      dCtx.fillStyle = i % 3 === 0 ? 'rgba(143, 103, 67, 0.42)' : i % 3 === 1 ? 'rgba(92, 60, 34, 0.42)' : 'rgba(110, 77, 48, 0.35)';
      dCtx.fillRect(px, py, sz, sz);
    }
    const dirtTex = new THREE.CanvasTexture(dirtCv);
    dirtTex.wrapS = THREE.RepeatWrapping;
    dirtTex.wrapT = THREE.RepeatWrapping;
    dirtTex.anisotropy = 4;
    dirtTex.colorSpace = THREE.SRGBColorSpace;
    const dirtTrailMat = new THREE.MeshStandardMaterial({
      map: dirtTex,
      roughness: 0.94,
      metalness: 0.02,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });

    const addTrailRibbon = (pts: THREE.Vector3[], halfW: number): void => {
      const verts: number[] = [];
      const uvs: number[] = [];
      const indices: number[] = [];
      let accumDist = 0;
      let prevPt: THREE.Vector3 | null = null;
      let hasActiveRun = false;

      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const pNext = pts[Math.min(pts.length - 1, i + 1)];
        const pPrev = pts[Math.max(0, i - 1)];
        const dx = pNext.x - pPrev.x;
        const dz = pNext.z - pPrev.z;
        const len = Math.hypot(dx, dz) || 1;
        const rx = -dz / len;
        const rz = dx / len;

        if (prevPt) {
          accumDist += Math.hypot(p.x - prevPt.x, p.z - prevPt.z);
        }
        prevPt = p;

        const onBridge = isOnForestBridge(p.x, p.z);
        if (onBridge) {
          hasActiveRun = false;
          continue;
        }

        const lx = p.x + rx * halfW;
        const lz = p.z + rz * halfW;
        const rxp = p.x - rx * halfW;
        const rzp = p.z - rz * halfW;
        const ly = trailSurfaceY(lx, lz);
        const cy = trailSurfaceY(p.x, p.z);
        const ry = trailSurfaceY(rxp, rzp);
        const curBase = verts.length / 3;
        verts.push(lx, ly, lz, p.x, cy, p.z, rxp, ry, rzp);
        const vCoord = accumDist / 5.5;
        uvs.push(0, vCoord, 0.5, vCoord, 1, vCoord);

        if (hasActiveRun && curBase >= 3) {
          const prevBase = curBase - 3;
          indices.push(prevBase, curBase, prevBase + 1, prevBase + 1, curBase, curBase + 1);
          indices.push(prevBase + 1, curBase + 1, prevBase + 2, prevBase + 2, curBase + 1, curBase + 2);
        }
        hasActiveRun = true;
      }

      if (indices.length > 0) {
        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
        geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
        geo.setIndex(indices);
        geo.computeVertexNormals();
        const mesh = new THREE.Mesh(geo, dirtTrailMat);
        mesh.receiveShadow = true;
        this.group.add(mesh);
      }
    };

    const addTerrainDirtDisc = (
      cx: number,
      cz: number,
      radius: number,
      mat: THREE.Material,
      yOff: number,
      wavySeed = 0
    ): void => {
      const segs = 20;
      const verts: number[] = [cx, trailSurfaceY(cx, cz) + yOff, cz];
      const uvs: number[] = [0.5, 0.5];
      const idx: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2;
        const wobble = wavySeed > 0 ? 1 + 0.16 * Math.sin(a * 3 + wavySeed) + 0.09 * Math.cos(a * 5 - wavySeed) : 1;
        const px = cx + Math.cos(a) * radius * wobble;
        const pz = cz + Math.sin(a) * radius * wobble;
        verts.push(px, trailSurfaceY(px, pz) + yOff, pz);
        uvs.push(0.5 + Math.cos(a) * 0.5, 0.5 + Math.sin(a) * 0.5);
        if (i > 0) idx.push(0, i + 1, i);
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      this.group.add(new THREE.Mesh(geo, mat));
    };

    addTrailRibbon(eastSamples, 2.8);
    addTrailRibbon(westSamples, 2.8);
    addTrailRibbon(fordSamples, 2.8);
    addTrailRibbon(neSamples, 2.6);
    addTrailRibbon(seSamples, 2.6);

    // Smooth dirt junction pads at T/X intersections
    for (const [jx, jz] of [
      [-312, 0],
      [-444, 0],
      [-316, -140],
      [-316, 130],
    ]) {
      addTerrainDirtDisc(jx, jz, 3.25, dirtTrailMat, 0.005);
    }

    // 4. Two Rustic Wooden Log Bridges at z = -215 & z = +205 (flush with approaches)
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x784f2a, roughness: 0.85 });
    const logMat = new THREE.MeshStandardMaterial({ color: 0x5c3a1e, roughness: 0.9 });
    for (const bz of [-215, 205]) {
      const rx = getForestRiverX(bz);
      const segs = 16;
      const bVerts: number[] = [];
      const bIdx: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const bx = THREE.MathUtils.lerp(rx - FOREST_BRIDGE_HALF_LEN, rx + FOREST_BRIDGE_HALF_LEN, i / segs);
        const by = getForestBridgeY(bx, bz);
        bVerts.push(bx, by, bz - 3.1, bx, by, bz + 3.1);
        if (i < segs) {
          const a = i * 2;
          bIdx.push(a, a + 1, a + 2, a + 2, a + 1, a + 3);
        }
      }
      const bGeo = new THREE.BufferGeometry();
      bGeo.setAttribute('position', new THREE.Float32BufferAttribute(bVerts, 3));
      bGeo.setIndex(bIdx);
      bGeo.computeVertexNormals();
      this.group.add(new THREE.Mesh(bGeo, woodMat));

      for (const side of [-3.0, 3.0]) {
        const railPosts = 6;
        for (let i = 0; i <= railPosts; i++) {
          const px = THREE.MathUtils.lerp(rx - 13.0, rx + 13.0, i / railPosts);
          const py = getForestBridgeY(px, bz);
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.05, 6), logMat);
          post.position.set(px, py + 0.5, bz + side);
          this.group.add(post);

          if (i < railPosts) {
            const nx = THREE.MathUtils.lerp(rx - 13.0, rx + 13.0, (i + 1) / railPosts);
            const ny = getForestBridgeY(nx, bz);
            const spanLen = Math.hypot(nx - px, ny - py);
            const segRail = new THREE.Mesh(new THREE.BoxGeometry(spanLen + 0.08, 0.12, 0.12), woodMat);
            segRail.position.set((px + nx) * 0.5, (py + ny) * 0.5 + 0.92, bz + side);
            segRail.rotation.z = Math.atan2(ny - py, nx - px);
            this.group.add(segRail);
          }
        }
      }
      for (const pxOff of [-6.5, 6.5]) {
        for (const pzOff of [-2.4, 2.4]) {
          const pier = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.32, 3.2, 6), logMat);
          pier.position.set(rx + pxOff, -0.4, bz + pzOff);
          this.group.add(pier);
        }
      }
    }

    // 5. Trailhead Wooden Gapura at (-296, 0)
    const gap = new THREE.Group();
    gap.position.set(-296, 0, 0);
    gap.rotation.y = Math.PI * 0.5;
    for (const sx of [-3.4, 3.4]) {
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.05, 8), logMat);
      post.position.set(sx, 2.025, 0);
      gap.add(post);
      this.propGrid.add({ x: -296, z: sx, r: 0.30 });
    }
    const gBar = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.55, 0.45), woodMat);
    gBar.position.set(0, 4.3, 0);
    const gSign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 1.25),
      makeLitSignMat(
        makeSignTexture('HUTAN KOTA BEKASI', 'GRAVEL PARK · SUNGAI · SATWA', '#14532d', '#ffffff', '#facc15')
      )
    );
    gSign.position.set(0, 4.3, 0.25);
    gap.add(gBar, gSign);
    this.group.add(gap);

    // 6. Two Dirt Jump Ramps (proper wedge facing travel direction), 4 Fallen Logs & 2 Organic Mud Puddles
    const dirtRampMat = new THREE.MeshStandardMaterial({ color: 0x7c5836, roughness: 0.92 });
    const plankMat = new THREE.MeshStandardMaterial({ color: 0x9a6b3e, roughness: 0.82 });
    const wedgeShape = new THREE.Shape();
    wedgeShape.moveTo(-2.2, 0.02);
    wedgeShape.lineTo(2.2, 0.02);
    wedgeShape.lineTo(2.2, 0.78);
    wedgeShape.closePath();
    const wedgeGeo = new THREE.ExtrudeGeometry(wedgeShape, { depth: 3.8, bevelEnabled: false });
    wedgeGeo.translate(0, 0, -1.9);
    wedgeGeo.rotateY(-Math.PI * 0.5); // local -Z is low entry lip, +Z is 0.78m launch crest
    const plankGeo = new THREE.BoxGeometry(3.75, 0.08, 0.45);
    for (const u of [0.28, 0.72]) {
      const rp = westCurve.getPointAt(u);
      const rTan = westCurve.getTangentAt(u);
      const ry = getForestTerrainY(rp.x, rp.z);
      const rampGrp = new THREE.Group();
      rampGrp.position.set(rp.x, ry, rp.z);
      rampGrp.rotation.y = Math.atan2(rTan.x, rTan.z);
      const wedge = new THREE.Mesh(wedgeGeo, dirtRampMat);
      const plank = new THREE.Mesh(plankGeo, plankMat);
      plank.position.set(0, 0.75, 1.98);
      rampGrp.add(wedge, plank);
      this.group.add(rampGrp);
      this.ramps.push({
        x: rp.x,
        z: rp.z,
        halfW: 1.9,
        halfL: 2.2,
        rotY: Math.atan2(rTan.x, rTan.z),
        height: 0.78,
        cooldown: 0,
      });
    }

    const logGeo = new THREE.CylinderGeometry(0.22, 0.25, 4.4, 8);
    logGeo.rotateZ(Math.PI * 0.5);
    const logTargets: Array<{ curve: THREE.CatmullRomCurve3; u: number }> = [
      { curve: eastCurve, u: 0.24 },
      { curve: eastCurve, u: 0.76 },
      { curve: westCurve, u: 0.44 },
      { curve: westCurve, u: 0.62 },
    ];
    for (const lt of logTargets) {
      const lp = lt.curve.getPointAt(lt.u);
      const lTan = lt.curve.getTangentAt(lt.u);
      const ly = getForestTerrainY(lp.x, lp.z);
      const yaw = Math.atan2(lTan.x, lTan.z);
      const logMesh = new THREE.Mesh(logGeo, logMat);
      logMesh.position.set(lp.x, ly + 0.22, lp.z);
      logMesh.rotation.y = yaw;
      this.group.add(logMesh);
      this.forestLogs.push({ x: lp.x, z: lp.z, yaw, cooldown: 0 });
    }

    const mudMat = new THREE.MeshStandardMaterial({
      color: 0x4b331d,
      roughness: 0.82,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -3,
      polygonOffsetUnits: -3,
    });
    const puddleMat = new THREE.MeshStandardMaterial({
      color: 0x4a4332,
      roughness: 0.14,
      metalness: 0.22,
      transparent: true,
      opacity: 0.88,
      side: THREE.DoubleSide,
      polygonOffset: true,
      polygonOffsetFactor: -4,
      polygonOffsetUnits: -4,
    });
    const mudPts = [eastCurve.getPointAt(0.65), westCurve.getPointAt(0.66)];
    FOREST_MUD_ZONES.length = 0;
    mudPts.forEach((mp, idx) => {
      FOREST_MUD_ZONES.push([mp.x, mp.z]);
      addTerrainDirtDisc(mp.x, mp.z, 4.1, mudMat, 0.018, 1.7 + idx * 2.1);
      addTerrainDirtDisc(mp.x, mp.z, 2.5, puddleMat, 0.032, 3.1 + idx * 1.9);
    });

    const easterEggAnchors: Array<[number, number]> = [
      [-456, -118], // Bigfoot
      [-338, -176], // Pocong
      [-368, 188], // Kuntilanak
    ];
    for (const [ex, ez] of easterEggAnchors) {
      addTerrainDirtDisc(ex, ez, 3.2, dirtTrailMat, 0.005, 0.9);
    }
    for (const tz of [-140, 0, 130]) {
      addTerrainDirtDisc(-296, tz, 3.0, dirtTrailMat, 0.005);
    }

    // Race-only eastern park exit barriers (shown only during active Gravel Loop Club Race)
    const barriersGrp = new THREE.Group();
    barriersGrp.visible = false;
    const barOrangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.5 });
    const barWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const barPostGeo = new THREE.CylinderGeometry(0.08, 0.1, 1.25, 6);
    const barRailGeo = new THREE.BoxGeometry(0.14, 0.28, 7.2);
    for (const bz of [-140, 0, 130]) {
      const by = getForestTerrainY(-296.5, bz);
      const bItem = new THREE.Group();
      bItem.position.set(-296.5, by, bz);
      for (const sz of [-3.2, 0, 3.2]) {
        const post = new THREE.Mesh(barPostGeo, barWhiteMat);
        post.position.set(0, 0.62, sz);
        bItem.add(post);
      }
      const railTop = new THREE.Mesh(barRailGeo, barOrangeMat);
      railTop.position.set(0, 1.05, 0);
      const railBot = new THREE.Mesh(barRailGeo, barWhiteMat);
      railBot.position.set(0, 0.65, 0);
      bItem.add(railTop, railBot);
      barriersGrp.add(bItem);
    }
    this.group.add(barriersGrp);
    this.gravelRaceBarriersGroup = barriersGrp;
    const allTrailSamples = [
      ...eastSamples,
      ...westSamples,
      ...fordSamples,
      ...neSamples,
      ...seSamples,
    ];

    // 7. Dense Instanced PolyMolly Tropical Trees, Bushes & River Boulders
    const treeCount = 220;
    const isClearOfTrail = (px: number, pz: number, minD: number): boolean => {
      if (Math.abs(px - getForestRiverX(pz)) < minD + 8.5) return false;
      if (Math.abs(pz) < minD + 3.2) return false;
      if (Math.hypot(px + 304, pz - 28) < minD + 8.5) return false;
      for (const [ex, ez] of easterEggAnchors) {
        if (Math.hypot(px - ex, pz - ez) < minD + 5.5) return false;
      }
      for (const sp of allTrailSamples) {
        if (Math.hypot(px - sp.x, pz - sp.z) < minD + 3.8) return false;
      }
      return true;
    };

    let fSeed = 918273;
    const fRand = (): number => {
      fSeed = (fSeed * 1664525 + 1013904223) >>> 0;
      return fSeed / 4294967296;
    };

    const forestTreeTransforms: PolyInstanceTransform[] = [];
    const forestPalmTransforms: PolyInstanceTransform[] = [];
    const forestCoconutTransforms: PolyInstanceTransform[] = [];
    const forestDeadTransforms: PolyInstanceTransform[] = [];

    let tCount = 0;
    for (let i = 0; i < 420 && tCount < treeCount; i++) {
      const tx = -464 + fRand() * 162;
      const tz = -254 + fRand() * 488;
      if (!isClearOfTrail(tx, tz, 1.5)) continue;
      const ty = getForestTerrainY(tx, tz);
      const rotY = fRand() * Math.PI * 2;
      const roll = fRand();
      if (roll < 0.7) {
        forestTreeTransforms.push({ x: tx, y: ty, z: tz, rotY, scale: 1.35 + fRand() * 0.65 });
      } else if (roll < 0.82) {
        forestPalmTransforms.push({ x: tx, y: ty, z: tz, rotY, scale: 0.95 + fRand() * 0.35 });
      } else if (roll < 0.92) {
        forestCoconutTransforms.push({ x: tx, y: ty, z: tz, rotY, scale: 0.95 + fRand() * 0.35 });
      } else {
        forestDeadTransforms.push({ x: tx, y: ty, z: tz, rotY, scale: 0.95 + fRand() * 0.3 });
      }
      this.propGrid.add({ x: tx, z: tz, r: 0.36 });
      tCount++;
    }
    buildInstancedPolyModel(POLY_TREES.tree, forestTreeTransforms, this.group);
    buildInstancedPolyModel(POLY_TREES.palm, forestPalmTransforms, this.group);
    buildInstancedPolyModel(POLY_TREES.coconutPalm, forestCoconutTransforms, this.group);
    buildInstancedPolyModel(POLY_TREES.deadTree, forestDeadTransforms, this.group);
    for (const t of forestTreeTransforms) this.treeShadowEntries.push({ x: t.x, y: t.y, z: t.z, scale: t.scale });
    for (const t of forestPalmTransforms) this.treeShadowEntries.push({ x: t.x, y: t.y, z: t.z, scale: t.scale * 0.85 });
    for (const t of forestCoconutTransforms) this.treeShadowEntries.push({ x: t.x, y: t.y, z: t.z, scale: t.scale * 0.85 });

    const fernCount = 140;
    const forestBushTransforms: PolyInstanceTransform[] = [];
    let fnIdx = 0;
    for (let i = 0; i < 240 && fnIdx < fernCount; i++) {
      const fx = -464 + fRand() * 162;
      const fz = -254 + fRand() * 488;
      if (!isClearOfTrail(fx, fz, 0.4)) continue;
      const fy = getForestTerrainY(fx, fz);
      forestBushTransforms.push({
        x: fx,
        y: fy,
        z: fz,
        rotY: fRand() * Math.PI * 2,
        scale: 0.85 + fRand() * 0.7,
      });
      fnIdx++;
    }
    buildInstancedPolyModel(POLY_TREES.bush, forestBushTransforms, this.group);

    const rockCount = 60;
    const forestRockTransforms: PolyInstanceTransform[] = [];
    for (let i = 0; i < rockCount; i++) {
      const rz = -250 + (i / rockCount) * 485;
      const side = i % 2 === 0 ? -1 : 1;
      const rx = getForestRiverX(rz) + side * (8.8 + fRand() * 3.0);
      const ry = getForestTerrainY(rx, rz);
      const rockScale = 0.75 + fRand() * 0.95;
      forestRockTransforms.push({
        x: rx,
        y: ry - 0.08,
        z: rz,
        rotY: fRand() * Math.PI * 2,
        scale: rockScale,
      });
      this.propGrid.add({ x: rx, z: rz, r: rockScale * 0.65 });
    }
    for (let i = 0; i < 16; i++) {
      const kx = -245 + i * 32;
      if (Math.abs(kx) < 22 || Math.abs(kx - 55) < 12) continue;
      const kz = i % 2 === 0 ? 286.2 : 323.8;
      forestRockTransforms.push({
        x: kx,
        y: -0.06,
        z: kz,
        rotY: fRand() * Math.PI * 2,
        scale: 0.7 + fRand() * 0.65,
      });
    }
    buildInstancedPolyModel(POLY_UTILITIES.rock, forestRockTransforms, this.group);

    // 8. Night Fireflies over the Forest River
    const ffCount = 45;
    const ffPos = new Float32Array(ffCount * 3);
    for (let i = 0; i < ffCount; i++) {
      const fz = -240 + fRand() * 460;
      const fx = getForestRiverX(fz) + (fRand() - 0.5) * 24;
      ffPos[i * 3] = fx;
      ffPos[i * 3 + 1] = 0.9 + fRand() * 2.2;
      ffPos[i * 3 + 2] = fz;
    }
    const ffGeo = new THREE.BufferGeometry();
    ffGeo.setAttribute('position', new THREE.BufferAttribute(ffPos, 3));
    this.fireflies = new THREE.Points(
      ffGeo,
      new THREE.PointsMaterial({ color: 0xfde047, size: 0.42, transparent: true, opacity: 0.88 })
    );
    this.fireflies.visible = false;
    this.group.add(this.fireflies);

    // 9. Animated PolyMolly Animals (Buaya, Babi Hutan, Anjing, Ayam, Kucing)
    const animalAssetByKind: Record<ForestWildlife['kind'], { path: string; scale: number }> = {
      buaya: { path: POLY_ANIMALS.crocodile, scale: 0.9 },
      babi: { path: POLY_ANIMALS.pig, scale: 1.05 },
      anjing: { path: POLY_ANIMALS.dog, scale: 1.05 },
      ayam: { path: POLY_ANIMALS.chicken, scale: 1.2 },
      kucing: { path: POLY_ANIMALS.cat, scale: 1.05 },
    };

    const spawnWildlife = (
      kind: ForestWildlife['kind'],
      label: string,
      bx: number,
      bz: number,
      radius: number,
      speed: number,
      phase: number
    ): void => {
      const grp = new THREE.Group();
      const spec = animalAssetByKind[kind];
      void loadPolyAsset(spec.path)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, spec.scale);
          grp.add(inst.group);
        })
        .catch(() => { });

      this.group.add(grp);
      this.wildlife.push({
        kind,
        label,
        baseX: bx,
        baseZ: bz,
        x: bx,
        z: bz,
        radius,
        speed,
        phase,
        scatterTimer: 0,
        cooldown: 0,
        group: grp,
      });
    };

    // 3 Buaya Sungai, 2 Babi Hutan, 4 Anjing, 3 Ayam Hutan, + 4 Hewan Kampung/Kota
    spawnWildlife('buaya', 'Buaya Sungai', getForestRiverX(4), 4, 8, 0.52, 0.6);
    spawnWildlife('buaya', 'Buaya Sungai', getForestRiverX(-80), -80, 9, 0.48, 2.1);
    spawnWildlife('buaya', 'Buaya Sungai', getForestRiverX(110), 110, 9, 0.46, 4.2);

    spawnWildlife('babi', 'Babi Hutan', -435, -180, 7, 0.72, 1.0);
    spawnWildlife('babi', 'Babi Hutan', -348, -175, 7, 0.68, 3.1);

    spawnWildlife('anjing', 'Anjing Hutan', -415, -165, 11, 0.55, 0.2);
    spawnWildlife('anjing', 'Anjing Hutan', -410, -45, 10, 0.52, 1.4);
    spawnWildlife('anjing', 'Anjing Hutan', -352, 85, 11, 0.5, 2.5);
    spawnWildlife('anjing', 'Anjing Hutan', -418, 160, 10, 0.54, 3.8);

    spawnWildlife('ayam', 'Ayam Hutan', getForestRiverX(-215) - 10, -206, 3.5, 0.9, 0.4);
    spawnWildlife('ayam', 'Ayam Hutan', getForestRiverX(205) + 10, 196, 3.5, 0.95, 1.9);
    spawnWildlife('ayam', 'Ayam Hutan', getForestRiverX(0) + 11, 8, 3.2, 0.85, 3.4);

    // Kampung & Alun-Alun animals
    spawnWildlife('ayam', 'Ayam Kampung', 48, -135, 3.2, 0.85, 0.8);
    spawnWildlife('ayam', 'Ayam Kampung', 168, -145, 3.0, 0.9, 2.2);
    spawnWildlife('anjing', 'Anjing Kampung', 236, -135, 4.5, 0.65, 1.1);
    spawnWildlife('kucing', 'Kucing Kampung', -132, 126, 4.2, 0.7, 2.8);

    // 10. Forest Easter Eggs: Bigfoot, Pocong & Kuntilanak
    const buildBigfoot = (): void => {
      const grp = new THREE.Group();
      const furMat = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 0.94 });
      const darkFurMat = new THREE.MeshStandardMaterial({ color: 0x261a12, roughness: 0.92 });
      const eyeMat = new THREE.MeshStandardMaterial({
        color: 0xf59e0b,
        emissive: 0xf59e0b,
        emissiveIntensity: 0.4,
        roughness: 0.25,
      });

      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.95, 1.15, 0.56), furMat);
      torso.position.set(0, 1.65, 0);
      torso.rotation.x = 0.14;
      const hump = new THREE.Mesh(new THREE.DodecahedronGeometry(0.42, 0), darkFurMat);
      hump.position.set(0, 2.18, -0.08);
      const head = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.52, 0.44), furMat);
      head.position.set(0, 2.48, 0.14);
      const brow = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.12, 0.18), darkFurMat);
      brow.position.set(0, 2.6, 0.32);
      grp.add(torso, hump, head, brow);

      for (const ex of [-0.11, 0.11]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.045, 6, 6), eyeMat);
        eye.position.set(ex, 2.52, 0.36);
        grp.add(eye);
      }

      const armGeo = new THREE.CylinderGeometry(0.14, 0.11, 1.08, 7);
      armGeo.translate(0, -0.5, 0);
      const legGeo = new THREE.CylinderGeometry(0.17, 0.14, 0.96, 7);
      legGeo.translate(0, -0.48, 0);
      const footGeo = new THREE.BoxGeometry(0.28, 0.14, 0.56);

      const armL = new THREE.Mesh(armGeo, furMat);
      armL.position.set(-0.58, 2.08, 0.08);
      const armR = new THREE.Mesh(armGeo, furMat);
      armR.position.set(0.58, 2.08, 0.08);
      const legL = new THREE.Mesh(legGeo, darkFurMat);
      legL.position.set(-0.26, 1.08, 0);
      const footL = new THREE.Mesh(footGeo, darkFurMat);
      footL.position.set(0, -0.96, 0.14);
      legL.add(footL);
      const legR = new THREE.Mesh(legGeo, darkFurMat);
      legR.position.set(0.26, 1.08, 0);
      const footR = new THREE.Mesh(footGeo, darkFurMat);
      footR.position.set(0, -0.96, 0.14);
      legR.add(footR);

      grp.add(armL, armR, legL, legR);
      this.group.add(grp);
      this.easterEggs.push({
        kind: 'bigfoot',
        label: 'Bigfoot Hutan Kota',
        baseX: -456,
        baseZ: -118,
        x: -456,
        z: -118,
        phase: 0.4,
        alertTimer: 0,
        cooldown: 0,
        discovered: false,
        group: grp,
        limbs: [armL, armR, legL, legR],
        glowMats: [eyeMat],
      });
    };

    const buildPocong = (): void => {
      const grp = new THREE.Group();
      const shroudMat = new THREE.MeshStandardMaterial({
        color: 0xece8dc,
        emissive: 0xcbd5e1,
        emissiveIntensity: 0.16,
        roughness: 0.85,
      });
      const tieMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 });
      const faceShadowMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.9 });
      const eyeMat = new THREE.MeshStandardMaterial({
        color: 0xe2e8f0,
        emissive: 0xbae6fd,
        emissiveIntensity: 0.45,
        roughness: 0.2,
      });

      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.2, 1.38, 10), shroudMat);
      body.position.set(0, 0.72, 0);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.23, 10, 10), shroudMat);
      head.position.set(0, 1.54, 0);
      const tuft = new THREE.Mesh(new THREE.ConeGeometry(0.11, 0.34, 8), shroudMat);
      tuft.position.set(0, 1.88, 0);
      tuft.rotation.z = 0.12;
      const faceDark = new THREE.Mesh(new THREE.CircleGeometry(0.14, 10), faceShadowMat);
      faceDark.position.set(0, 1.54, 0.21);
      grp.add(body, head, tuft, faceDark);

      for (const ex of [-0.055, 0.055]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.026, 6, 6), eyeMat);
        eye.position.set(ex, 1.56, 0.225);
        grp.add(eye);
      }

      for (const ty of [0.18, 0.88, 1.34, 1.72]) {
        const band = new THREE.Mesh(
          new THREE.TorusGeometry(ty > 1.5 ? 0.08 : ty > 1.2 ? 0.19 : 0.24, 0.025, 6, 12),
          tieMat
        );
        band.rotation.x = Math.PI * 0.5;
        band.position.set(0, ty, 0);
        grp.add(band);
      }

      this.group.add(grp);
      this.easterEggs.push({
        kind: 'pocong',
        label: 'Pocong Hutan Kota',
        baseX: -338,
        baseZ: -176,
        x: -338,
        z: -176,
        phase: 1.1,
        alertTimer: 0,
        cooldown: 0,
        discovered: false,
        group: grp,
        limbs: [],
        glowMats: [shroudMat, eyeMat],
      });
    };

    const buildKuntilanak = (): void => {
      const grp = new THREE.Group();
      const gownMat = new THREE.MeshStandardMaterial({
        color: 0xf1f5f9,
        emissive: 0x93c5fd,
        emissiveIntensity: 0.18,
        roughness: 0.72,
      });
      const hairMat = new THREE.MeshStandardMaterial({ color: 0x090b10, roughness: 0.88 });
      const skinMat = new THREE.MeshStandardMaterial({ color: 0xdbeafe, roughness: 0.65 });
      const eyeMat = new THREE.MeshStandardMaterial({
        color: 0xef4444,
        emissive: 0xef4444,
        emissiveIntensity: 0.5,
        roughness: 0.2,
      });

      const skirt = new THREE.Mesh(new THREE.ConeGeometry(0.42, 1.28, 12, 1, true), gownMat);
      skirt.position.set(0, 0.64, 0);
      const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.22, 0.54, 8), gownMat);
      torso.position.set(0, 1.28, 0);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 10), skinMat);
      head.position.set(0, 1.66, 0.02);
      const hairCap = new THREE.Mesh(new THREE.SphereGeometry(0.175, 10, 8), hairMat);
      hairCap.position.set(0, 1.69, -0.02);
      const hairBack = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.88, 0.12), hairMat);
      hairBack.position.set(0, 1.28, -0.14);
      grp.add(skirt, torso, head, hairCap, hairBack);

      for (const ex of [-0.055, 0.055]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.025, 6, 6), eyeMat);
        eye.position.set(ex, 1.67, 0.16);
        grp.add(eye);
      }

      const armGeo = new THREE.CylinderGeometry(0.045, 0.035, 0.58, 6);
      armGeo.translate(0, -0.28, 0);
      const armL = new THREE.Mesh(armGeo, gownMat);
      armL.position.set(-0.22, 1.44, 0.04);
      armL.rotation.x = -1.35;
      const armR = new THREE.Mesh(armGeo, gownMat);
      armR.position.set(0.22, 1.44, 0.04);
      armR.rotation.x = -1.35;
      grp.add(armL, armR);

      this.group.add(grp);
      this.easterEggs.push({
        kind: 'kuntilanak',
        label: 'Kuntilanak Sungai',
        baseX: -368,
        baseZ: 188,
        x: -368,
        z: 188,
        phase: 2.0,
        alertTimer: 0,
        cooldown: 0,
        discovered: false,
        group: grp,
        limbs: [armL, armR],
        glowMats: [gownMat, eyeMat],
      });
    };

    buildBigfoot();
    buildPocong();
    buildKuntilanak();
  }

  private buildCityOutskirts(): void {
    const placedOutskirts: Array<{ x: number; z: number; r: number }> = [];
    const isClearOfOutskirts = (x: number, z: number, pad = 0): boolean => {
      // Extended arterial roads
      if (Math.abs(x) < 15 + pad) return false;
      if (Math.abs(x + 280) < 15 + pad) return false;
      if (Math.abs(x - 280) < 15 + pad) return false;
      if (x > -296 - pad && Math.abs(z) < 15 + pad) return false;
      if (Math.abs(z + 280) < 15 + pad) return false;
      if (Math.abs(z - 260) < 15 + pad) return false;

      // Bundaran Summarecon
      if (Math.hypot(x, z + 280) < 54 + pad) return false;
      // Kalimalang canal + waterfront
      if (z > 274 - pad && z < 354 + pad) return false;
      // Elevated LRT Jabodebek
      if (Math.abs(z - 234) < 10 + pad) return false;
      // GT Bekasi Barat
      if (x > 322 - pad && x < 350 + pad && Math.abs(z) < 18 + pad) return false;
      // Hero Malls
      if (x > 62 - pad && x < 158 + pad && z > -368 - pad && z < -316 + pad) return false;
      if (x > 88 - pad && x < 192 + pad && z > 362 - pad && z < 414 + pad) return false;
      if (x > -188 - pad && x < -92 + pad && z > 362 - pad && z < 414 + pad) return false;
      if (x > 174 - pad && x < 230 + pad && z > -75 - pad && z < -29 + pad) return false;
      // Hutan Kota Gravel Park
      if (x < -290 + pad && x > -475 - pad && z > -268 - pad && z < 248 + pad) return false;

      for (const c of this.circles) {
        if (Math.hypot(x - c.x, z - c.z) < c.r + pad + 2) return false;
      }
      for (const b of this.aabbs) {
        if (x > b.minX - pad - 2 && x < b.maxX + pad + 2 && z > b.minZ - pad - 2 && z < b.maxZ + pad + 2) return false;
      }
      for (const po of placedOutskirts) {
        if (Math.hypot(x - po.x, z - po.z) < po.r + pad) return false;
      }
      return true;
    };

    // 1. "BATAS KOTA BEKASI" Overhead Portals & Roadblock Jersey Barriers
    const steelMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.4, metalness: 0.35 });
    const barWhiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.72 });
    const barOrangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65 });
    const poleGeo = new THREE.BoxGeometry(0.55, 6.68, 0.55);
    const beamGeo = new THREE.BoxGeometry(19.0, 0.9, 0.7);
    const barrierGeo = new THREE.BoxGeometry(3.2, 1.05, 0.85);

    const addBarrierRow = (bx: number, bz: number, yaw: number): void => {
      const row = new THREE.Group();
      row.position.set(bx, 0, bz);
      row.rotation.y = yaw;
      for (let i = 0; i < 4; i++) {
        const b = new THREE.Mesh(barrierGeo, i % 2 === 0 ? barOrangeMat : barWhiteMat);
        b.position.set(-5.4 + i * 3.6, 0.52, 0);
        row.add(b);
      }
      this.group.add(row);
      const isEW = Math.abs(Math.sin(yaw)) > 0.5;
      const hx = isEW ? 0.9 : 7.6;
      const hz = isEW ? 7.6 : 0.9;
      this.aabbs.push({ minX: bx - hx, maxX: bx + hx, minZ: bz - hz, maxZ: bz + hz });
    };

    const portals: Array<{ x: number; z: number; yaw: number; sub: string }> = [
      { x: 0, z: -344, yaw: 0, sub: 'ARAH TARUMAJAYA · MARUNDA' },
      { x: -280, z: -344, yaw: 0, sub: 'ARAH HARAPAN INDAH · CAKUNG' },
      { x: 280, z: -344, yaw: 0, sub: 'ARAH BABELAN · TAMBUN UTARA' },
      { x: -382, z: -280, yaw: Math.PI * 0.5, sub: 'ARAH JAKARTA TIMUR · PULO GEBANG' },
      { x: -382, z: 260, yaw: Math.PI * 0.5, sub: 'ARAH KALIMALANG · HALIM' },
      { x: 372, z: -280, yaw: -Math.PI * 0.5, sub: 'ARAH TAMBUN · CIBITUNG' },
      { x: 372, z: 260, yaw: -Math.PI * 0.5, sub: 'ARAH CIKARANG · KARAWANG' },
    ];

    for (const pt of portals) {
      const grp = new THREE.Group();
      grp.position.set(pt.x, 0, pt.z);
      grp.rotation.y = pt.yaw;

      const pL = new THREE.Mesh(poleGeo, steelMat);
      pL.position.set(-9.2, 3.34, 0);
      const pR = new THREE.Mesh(poleGeo, steelMat);
      pR.position.set(9.2, 3.34, 0);
      const beam = new THREE.Mesh(beamGeo, steelMat);
      beam.position.set(0, 7.1, 0);

      const signMat = makeLitSignMat(
        makeSignTexture('BATAS KOTA BEKASI', pt.sub, '#065f46', '#ffffff', '#facc15')
      );
      const signF = new THREE.Mesh(new THREE.PlaneGeometry(16.4, 2.3), signMat);
      signF.position.set(0, 6.9, 0.42);
      const signB = new THREE.Mesh(new THREE.PlaneGeometry(16.4, 2.3), signMat);
      signB.position.set(0, 6.9, -0.42);
      signB.rotation.y = Math.PI;

      grp.add(pL, pR, beam, signF, signB);
      this.group.add(grp);
      addBarrierRow(pt.x, pt.z, pt.yaw);
    }
    // Barrier behind GT Bekasi Barat (372, 0)
    addBarrierRow(372, 0, -Math.PI * 0.5);

    // 2. Perimeter Guardrails & Hutan Kota Wooden Reserve Fence (InstancedMesh)
    const railTransforms: Array<{ x: number; y: number; z: number; yaw: number; len: number }> = [];
    // North edge (z = -346)
    for (let x = -370; x <= 365; x += 14) {
      if (Math.abs(x) < 14 || Math.abs(x + 280) < 14 || Math.abs(x - 280) < 14) continue;
      if (x > 60 && x < 160) continue;
      railTransforms.push({ x, y: 0.41, z: -346, yaw: 0, len: 13.6 });
    }
    // East edge (x = 376)
    for (let z = -336; z <= 350; z += 14) {
      if (Math.abs(z + 280) < 14 || Math.abs(z) < 14 || Math.abs(z - 260) < 14) continue;
      if (z > 274 && z < 352) continue;
      railTransforms.push({ x: 376, y: 0.41, z, yaw: Math.PI * 0.5, len: 13.6 });
    }
    // South edge behind waterfront (z = 356)
    for (let x = -370; x <= 365; x += 14) {
      if (Math.abs(x - 140) < 52 || Math.abs(x + 140) < 48) continue;
      railTransforms.push({ x, y: 0.41, z: 356, yaw: 0, len: 13.6 });
    }

    if (railTransforms.length > 0) {
      const grGeo = new THREE.BoxGeometry(1, 0.85, 0.35);
      const grMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.55, metalness: 0.35 });
      const grInst = new THREE.InstancedMesh(grGeo, grMat, railTransforms.length);
      grInst.frustumCulled = false;
      railTransforms.forEach((rt, idx) => {
        this.dummy.position.set(rt.x, rt.y, rt.z);
        this.dummy.rotation.set(0, rt.yaw, 0);
        this.dummy.scale.set(rt.len, 1, 1);
        this.dummy.updateMatrix();
        grInst.setMatrixAt(idx, this.dummy.matrix);
      });
      grInst.instanceMatrix.needsUpdate = true;
      this.group.add(grInst);
    }

    // Hutan Kota rustic wooden reserve fence (x = -469, z = -263, z = 243)
    const fenceSegs: Array<{ x: number; z: number; yaw: number }> = [];
    const fencePosts: Array<{ x: number; z: number }> = [];
    for (let z = -256; z <= 236; z += 12) {
      fenceSegs.push({ x: -469, z, yaw: Math.PI * 0.5 });
      fencePosts.push({ x: -469, z: z - 6 }, { x: -469, z: z + 6 });
    }
    for (let x = -462; x <= -302; x += 12) {
      if (Math.abs(x - getForestRiverX(-263)) > 11) {
        fenceSegs.push({ x, z: -263, yaw: 0 });
        fencePosts.push({ x: x - 6, z: -263 }, { x: x + 6, z: -263 });
        this.aabbs.push({ minX: x - 6.0, maxX: x + 6.0, minZ: -263.35, maxZ: -262.65 });
      }
      if (Math.abs(x - getForestRiverX(243)) > 11) {
        fenceSegs.push({ x, z: 243, yaw: 0 });
        fencePosts.push({ x: x - 6, z: 243 }, { x: x + 6, z: 243 });
        this.aabbs.push({ minX: x - 6.0, maxX: x + 6.0, minZ: 242.65, maxZ: 243.35 });
      }
    }
    if (fenceSegs.length > 0) {
      const fGeo = new THREE.BoxGeometry(12.0, 0.75, 0.22);
      const fMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.9 });
      const fInst = new THREE.InstancedMesh(fGeo, fMat, fenceSegs.length);
      fInst.frustumCulled = false;
      fenceSegs.forEach((fs, idx) => {
        const fy = isInForest(fs.x, fs.z) ? getForestTerrainY(fs.x, fs.z) : 0;
        this.dummy.position.set(fs.x, fy + 0.37, fs.z);
        this.dummy.rotation.set(0, fs.yaw, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        fInst.setMatrixAt(idx, this.dummy.matrix);
      });
      fInst.instanceMatrix.needsUpdate = true;
      this.group.add(fInst);

      const fpGeo = new THREE.CylinderGeometry(0.11, 0.13, 1.1, 6);
      const fpInst = new THREE.InstancedMesh(fpGeo, fMat, fencePosts.length);
      fpInst.frustumCulled = false;
      fencePosts.forEach((fp, idx) => {
        const py = isInForest(fp.x, fp.z) ? getForestTerrainY(fp.x, fp.z) : 0;
        this.dummy.position.set(fp.x, py + 0.50, fp.z);
        this.dummy.rotation.set(0, 0, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        fpInst.setMatrixAt(idx, this.dummy.matrix);
      });
      fpInst.instanceMatrix.needsUpdate = true;
      this.group.add(fpInst);
    }

    // 3. Organized Suburban Perumahan Clusters (Instanced PolyMolly Houses)
    const houseModels = [
      POLY_BUILDINGS.capeCod,
      POLY_BUILDINGS.cottage,
      POLY_BUILDINGS.craftsman,
      POLY_BUILDINGS.splitLevel,
    ];
    const houseBuckets: PolyInstanceTransform[][] = [[], [], [], []];
    let hCount = 0;

    const addSuburbHouse = (hx: number, hz: number, rotY: number): void => {
      if (!isClearOfOutskirts(hx, hz, 8)) return;
      const bucket = hCount % houseModels.length;
      const sc = bucket === 1 ? 1.15 : 1.0;
      houseBuckets[bucket].push({
        x: hx,
        y: -0.35,
        z: hz,
        rotY,
        scale: sc,
      });
      if (hx >= -475 && hx <= 385 && hz >= -355 && hz <= 365) {
        const swapped = Math.abs(Math.sin(rotY)) > 0.5;
        const bw = bucket === 1 ? 4.1 : bucket === 3 ? 6.9 : 5.7;
        const bd = bucket === 1 ? 4.0 : bucket === 2 ? 6.15 : bucket === 3 ? 5.35 : 5.7;
        const ax = (swapped ? bd : bw) * sc;
        const az = (swapped ? bw : bd) * sc;
        this.aabbs.push({ minX: hx - ax, maxX: hx + ax, minZ: hz - az, maxZ: hz + az });
      }
      placedOutskirts.push({ x: hx, z: hz, r: 7.5 });
      hCount++;
    };

    // North suburbs
    for (let z = -435; z <= -365; z += 34) {
      for (let x = -350; x <= 350; x += 26) {
        addSuburbHouse(x, z, 0);
      }
    }
    // East suburbs
    for (let x = 394; x <= 468; x += 36) {
      for (let z = -250; z <= 220; z += 26) {
        addSuburbHouse(x, z, -Math.PI * 0.5);
      }
    }
    // South Kalimalang suburbs
    for (let z = 374; z <= 452; z += 36) {
      for (let x = -350; x <= 350; x += 26) {
        addSuburbHouse(x, z, Math.PI);
      }
    }
    // NW & SW suburbs outside Hutan Kota
    for (let x = -456; x <= -306; x += 26) {
      for (const z of [-406, -372, -310]) addSuburbHouse(x, z, 0);
      for (const z of [372, 408, 440]) addSuburbHouse(x, z, Math.PI);
    }

    for (let b = 0; b < houseModels.length; b++) {
      buildInstancedPolyModel(houseModels[b], houseBuckets[b], this.group);
    }

    // 4. Bekasi Timur Industrial Warehouses & 3 Stepped Backdrop CBD Skyline Pockets
    let seed = 884213;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const whSpecs: Array<{ x: number; z: number; w: number; h: number; d: number; roofIdx: number }> = [];
    for (let x = 492; x <= 592; x += 36) {
      for (let z = -330; z <= 210; z += 32) {
        const wx = x + (rand() - 0.5) * 4;
        const wz = z + (rand() - 0.5) * 4;
        if (!isClearOfOutskirts(wx, wz, 14)) continue;
        const w = 22 + rand() * 10;
        const h = 8 + rand() * 5.5;
        const d = 16 + rand() * 8;
        whSpecs.push({
          x: wx,
          z: wz,
          w,
          h,
          d,
          roofIdx: whSpecs.length % 2,
        });
        placedOutskirts.push({ x: wx, z: wz, r: Math.max(w, d) * 0.55 });
      }
    }
    if (whSpecs.length > 0) {
      const factoryTransforms: PolyInstanceTransform[] = whSpecs.map((ws) => ({
        x: ws.x,
        y: -0.35,
        z: ws.z,
        rotY: -Math.PI * 0.5,
        scale: 1,
        scaleX: ws.w / 1.82,
        scaleY: (ws.h + 2.5) / 1.69,
        scaleZ: ws.d / 1.39,
      }));
      buildInstancedPolyModel(POLY_BUILDINGS.factory, factoryTransforms, this.group);
    }

    // 3 Cohesive Stepped Backdrop CBD Skyline Clusters (PolyMolly large-building.glb)
    const cbdSpecs: Array<{ x: number; z: number; w: number; h: number; d: number; rotY: number }> = [];
    const addCbdPocket = (xMin: number, xMax: number, zMin: number, zMax: number, rotY: number): void => {
      const cx = (xMin + xMax) * 0.5;
      const cz = (zMin + zMax) * 0.5;
      const span = Math.max(xMax - xMin, zMax - zMin) * 0.5 + 1;
      for (let x = xMin; x <= xMax; x += 48) {
        for (let z = zMin; z <= zMax; z += 48) {
          if (!isClearOfOutskirts(x, z, 16)) continue;
          const dCenter = Math.hypot(x - cx, z - cz) / span;
          const h = THREE.MathUtils.clamp(62 - dCenter * 34 + (rand() - 0.5) * 10, 26, 64);
          const w = 22 + rand() * 12;
          const d = 22 + rand() * 12;
          cbdSpecs.push({ x, z, w, h, d, rotY });
          placedOutskirts.push({ x, z, r: Math.max(w, d) * 0.58 });
        }
      }
    };
    addCbdPocket(-180, 240, -580, -478, 0);              // North Summarecon Backdrop (faces South +Z)
    addCbdPocket(-220, 260, 480, 588, Math.PI);         // South Grand Kamala Backdrop (faces North -Z)
    addCbdPocket(620, 672, -110, 155, -Math.PI * 0.5);  // East Bekasi Commercial Backdrop (faces West -X)

    if (cbdSpecs.length > 0) {
      const cbdTowers: PolyInstanceTransform[] = cbdSpecs.map((cs) => ({
        x: cs.x,
        y: -0.35,
        z: cs.z,
        rotY: cs.rotY,
        scale: 1,
        scaleX: cs.w / 1.24,
        scaleY: cs.h / 4.48,
        scaleZ: cs.d / 1.24,
      }));
      buildInstancedPolyModel(POLY_BUILDINGS.largeBuilding, cbdTowers, this.group);
    }

    // 5. Continuous Outer Greenbelt Treeline & Deep West Forest Backdrop
    const bermGeo = new THREE.PlaneGeometry(150, 560, 16, 48);
    bermGeo.rotateX(-Math.PI / 2);
    bermGeo.translate(-545, 0, -10);
    const bermPos = bermGeo.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < bermPos.count; i++) {
      const bx = bermPos.getX(i);
      const bz = bermPos.getZ(i);
      const edgeT = THREE.MathUtils.clamp((-472 - bx) / 55, 0, 1);
      const zFade = THREE.MathUtils.clamp(1 - Math.abs(bz + 10) / 280, 0, 1);
      const bump = 1.8 + Math.sin(bz * 0.04) * 0.9 + Math.cos(bx * 0.05) * 0.7;
      bermPos.setY(i, -0.35 + edgeT * zFade * bump);
    }
    bermGeo.computeVertexNormals();
    const bermMat = new THREE.MeshStandardMaterial({ color: 0x456b3d, roughness: 0.96, metalness: 0.02 });
    this.group.add(new THREE.Mesh(bermGeo, bermMat));

    const outerTrees: PolyInstanceTransform[] = [];
    const outerPalms: PolyInstanceTransform[] = [];
    const outerCoconuts: PolyInstanceTransform[] = [];
    const outerBushes: PolyInstanceTransform[] = [];

    const pushForestUnit = (tx: number, tz: number, ty: number, dense: boolean): void => {
      const rotY = rand() * Math.PI * 2;
      const roll = rand();
      if (roll < 0.65) {
        outerTrees.push({ x: tx, y: ty, z: tz, rotY, scale: 1.4 + rand() * 0.65 });
      } else if (roll < 0.8) {
        outerPalms.push({ x: tx, y: ty, z: tz, rotY, scale: 1.0 + rand() * 0.35 });
      } else {
        outerCoconuts.push({ x: tx, y: ty, z: tz, rotY, scale: 1.0 + rand() * 0.35 });
      }
      if (dense && rand() < 0.55) {
        outerBushes.push({
          x: tx + (rand() - 0.5) * 8,
          y: ty,
          z: tz + (rand() - 0.5) * 8,
          rotY: rand() * Math.PI * 2,
          scale: 0.95 + rand() * 0.65,
        });
      }
    };

    // Deep Hutan Kota West/NW/SW forest wall
    for (let i = 0; i < 160; i++) {
      const tx = -610 + rand() * 134;
      const tz = -340 + rand() * 650;
      if (!isClearOfOutskirts(tx, tz, 10)) continue;
      pushForestUnit(tx, tz, -0.35, true);
    }

    // Outer suburban greenbelt treeline (North, East, South 520-680m)
    for (let i = 0; i < 180; i++) {
      const ang = (i / 180) * Math.PI * 2 + (rand() - 0.5) * 0.05;
      const dist = 530 + rand() * 145;
      const tx = Math.cos(ang) * dist;
      const tz = Math.sin(ang) * dist;
      if (!isClearOfOutskirts(tx, tz, 12)) continue;
      pushForestUnit(tx, tz, -0.35, false);
    }

    buildInstancedPolyModel(POLY_TREES.tree, outerTrees, this.group);
    buildInstancedPolyModel(POLY_TREES.palm, outerPalms, this.group);
    buildInstancedPolyModel(POLY_TREES.coconutPalm, outerCoconuts, this.group);
    buildInstancedPolyModel(POLY_TREES.bush, outerBushes, this.group);

    // 6. Distant Mountain & Hills Horizon Ring
    buildHorizonHillsRing(this.group, 0, 0, 740, 980);
  }

  private buildRppjGantries(): void {
    const poleGeo = new THREE.BoxGeometry(0.6, 8.2, 0.6);
    const barGeo = new THREE.BoxGeometry(18.0, 1.0, 0.8);
    const frameMat = new THREE.MeshStandardMaterial({ color: 0xe8edf2, roughness: 0.35, metalness: 0.25 });

    const specs: Array<{ x: number; z: number; yaw: number; badge: string; main: string; next: string }> = [
      { x: 0, z: -48, yaw: Math.PI, badge: 'BEKASI 01', main: 'BUNDARAN SUMMARECON ↑', next: 'STADION PATRIOT ↖' },
      { x: 0, z: 140, yaw: Math.PI, badge: 'BEKASI 02', main: 'JL. AHMAD YANI ↑', next: 'ALUN-ALUN M. HASIBUAN ↖' },
      { x: 140, z: 222, yaw: Math.PI, badge: 'BEKASI 03', main: 'FLYOVER KH NOER ALI ↑', next: 'SUMMARECON BEKASI ↑' },
      { x: -120, z: 260, yaw: Math.PI * 0.5, badge: 'KALIMALANG', main: 'GRAND METROPOLITAN ↘', next: 'LRT BEKASI BARAT ↑' },
      { x: 280, z: 60, yaw: 0, badge: 'GALAXY', main: 'KORIDOR NGOPI ↑', next: 'TOKO KOPI TUKU →' },
      { x: -280, z: -80, yaw: 0, badge: 'PATRIOT', main: 'STADION CHANDRABHAGA ↗', next: 'MASJID AL-BARKAH ↘' },
      { x: -140, z: 0, yaw: -Math.PI * 0.5, badge: 'BEKASI BARAT', main: 'HUTAN KOTA & GRAVEL PARK ↑', next: 'STADION PATRIOT ↗' },
    ];

    for (const sp of specs) {
      const grp = new THREE.Group();
      grp.position.set(sp.x, 0, sp.z);
      grp.rotation.y = sp.yaw;

      const pL = new THREE.Mesh(poleGeo, frameMat);
      pL.position.set(-8.8, 3.8, 0);
      const pR = new THREE.Mesh(poleGeo, frameMat);
      pR.position.set(8.8, 3.8, 0);
      const bar = new THREE.Mesh(barGeo, frameMat);
      bar.position.set(0, 7.9, 0);

      const signBack = new THREE.Mesh(new THREE.BoxGeometry(11.4, 2.4, 0.14), frameMat);
      signBack.position.set(0, 9.6, 0);
      const signFace = new THREE.Mesh(
        new THREE.PlaneGeometry(11.1, 2.25),
        makeLitSignMat(makeRppjTexture(sp.badge, sp.main, sp.next))
      );
      signFace.position.set(0, 9.6, -0.1);
      signFace.rotation.y = Math.PI;

      grp.add(pL, pR, bar, signBack, signFace);
      this.group.add(grp);
      const cosG = Math.cos(sp.yaw);
      const sinG = Math.sin(sp.yaw);
      for (const lx of [-8.8, 8.8]) {
        this.propGrid.add({ x: sp.x + lx * cosG, z: sp.z - lx * sinG, r: 0.38 });
      }
    }
  }

  private buildTrafficLights(): void {
    const lensGeo = new THREE.SphereGeometry(0.11, 8, 8);
    const coords: Array<[number, number, number]> = [
      [11.5, 11.5, 0],
      [-11.5, -11.5, Math.PI],
      [-268.5, 11.5, 0],
      [-291.5, -11.5, Math.PI],
      [291.5, 11.5, 0],
      [268.5, -11.5, Math.PI],
      [11.5, 271.5, 0],
      [291.5, 271.5, 0],
    ];

    const tlTransforms: PolyInstanceTransform[] = [];
    coords.forEach(([px, pz, rotY], idx) => {
      tlTransforms.push({ x: px, y: 0, z: pz, rotY, scale: 1.45 });

      const rMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const yMat = new THREE.MeshBasicMaterial({ color: 0x332908 });
      const gMat = new THREE.MeshBasicMaterial({ color: 0x112a1a });

      const grp = new THREE.Group();
      grp.position.set(px, 0, pz);
      grp.rotation.y = rotY;

      const rLens = new THREE.Mesh(lensGeo, rMat);
      rLens.position.set(0, 4.52, 0.50);
      const yLens = new THREE.Mesh(lensGeo, yMat);
      yLens.position.set(0, 4.06, 0.50);
      const gLens = new THREE.Mesh(lensGeo, gMat);
      gLens.position.set(0, 3.60, 0.50);

      grp.add(rLens, yLens, gLens);
      this.group.add(grp);
      this.propGrid.add({ x: px, z: pz, r: 0.28 });
      const axis: 'x' | 'z' = Math.abs(Math.sin(rotY)) > 0.5 ? 'x' : 'z';
      const ix = Math.round(px / 280) * 280;
      const iz = pz > 150 ? 260 : 0;
      this.trafficLights.push({ x: ix, z: iz, axis, rMat, yMat, gMat, phase: idx * 2.4 });
    });

    buildInstancedPolyModel(POLY_UTILITIES.trafficLight, tlTransforms, this.group);
  }

  private buildParkBenches(): void {
    const benches: PolyInstanceTransform[] = [];
    const addBench = (x: number, y: number, z: number, rotY: number): void => {
      benches.push({ x, y, z, rotY, scale: 1.15 });
      this.obbs.push({ x, z, halfW: 0.85, halfL: 0.36, rotY });
    };

    // 1. Alun-Alun M. Hasibuan: central fountain plaza ring
    const ax = -140;
    const az = 130;
    for (let i = 0; i < 8; i++) {
      const ang = Math.PI * 0.25 + (i * Math.PI) / 4;
      const bx = ax + Math.cos(ang) * 16.5;
      const bz = az + Math.sin(ang) * 16.5;
      addBench(bx, 0.06, bz, Math.atan2(ax - bx, az - bz));
    }

    // Alun-Alun 6 white umbrella canopies
    for (const [ux, uz] of [
      [-115, 105],
      [-165, 105],
      [-115, 155],
      [-165, 155],
      [-140, 82],
      [-140, 178],
    ]) {
      addBench(ux - 2.6, 0.02, uz, Math.PI * 0.5);
      addBench(ux + 2.6, 0.02, uz, -Math.PI * 0.5);
    }

    // Alun-Alun E-W & N-S conblock walkways
    for (const bx of [-215, -195, -85, -65]) {
      addBench(bx, 0.05, 123.2, 0);
      addBench(bx, 0.05, 136.8, Math.PI);
    }
    for (const bz of [55, 205]) {
      addBench(-146.8, 0.05, bz, Math.PI * 0.5);
      addBench(-133.2, 0.05, bz, -Math.PI * 0.5);
    }

    // 2. Kalimalang Waterfront Promenades
    for (const bx of [-175, -135, -95, -55, 15, 95, 135, 175]) {
      addBench(bx, 0.06, 335.5, Math.PI);
    }
    for (const bx of [-165, -110, -45, 45, 110, 165]) {
      addBench(bx, 0.06, 276.5, 0);
    }

    // 3. Tugu Patriot Plaza (-44, -44)
    addBench(-35, 0.04, -44, -Math.PI * 0.5);
    addBench(-53, 0.04, -44, Math.PI * 0.5);
    addBench(-44, 0.04, -35, Math.PI);
    addBench(-44, 0.04, -53, 0);

    // 4. Hutan Kota Gravel Park Rest Spots (safely off-trail)
    for (const [bx, bz, rotY] of [
      [-314, -62, -Math.PI * 0.5],
      [-314, 48, -Math.PI * 0.5],
      [-428, -18, -Math.PI * 0.5],
      [-428, 108, -Math.PI * 0.5],
    ] as const) {
      addBench(bx, getForestTerrainY(bx, bz), bz, rotY);
    }

    buildInstancedPolyModel(POLY_UTILITIES.streetBench, benches, this.group);
  }

  private buildPolesAndWires(): void {
    const cv = document.createElement('canvas');
    cv.width = 64;
    cv.height = 64;
    const ctx = cv.getContext('2d')!;
    const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 32);
    grad.addColorStop(0.0, 'rgba(255,244,205,0.95)');
    grad.addColorStop(0.45, 'rgba(255,220,145,0.45)');
    grad.addColorStop(1.0, 'rgba(255,210,120,0.0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, 64, 64);
    const poolTex = new THREE.CanvasTexture(cv);
    poolTex.needsUpdate = true;

    const lensGeo = new THREE.BoxGeometry(0.28, 0.06, 0.56);
    this.lampLensMat = new THREE.MeshBasicMaterial({ color: 0xfff0be });
    const poolGeo = new THREE.PlaneGeometry(12, 12);
    poolGeo.rotateX(-Math.PI / 2);
    this.lampPoolMat = new THREE.MeshBasicMaterial({
      color: 0xffdf9e,
      map: poolTex,
      transparent: true,
      opacity: 0.34,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const placements: Array<{ x: number; z: number; inX: number; inZ: number }> = [];
    for (let p = -240; p <= 240; p += 60) {
      if (Math.abs(p) < 20) continue;
      placements.push(
        { x: p, z: 10.2, inX: 0, inZ: -1 },
        { x: p, z: -10.2, inX: 0, inZ: 1 },
        { x: 10.2, z: p, inX: -1, inZ: 0 },
        { x: -10.2, z: p, inX: 1, inZ: 0 },
        { x: p, z: 270.2, inX: 0, inZ: -1 }
      );
    }

    const streetLampTransforms: PolyInstanceTransform[] = [];
    this.lampLensInst = new THREE.InstancedMesh(lensGeo, this.lampLensMat, placements.length);
    this.lampPoolsInst = new THREE.InstancedMesh(poolGeo, this.lampPoolMat, placements.length);
    this.lampLensInst.frustumCulled = false;
    this.lampPoolsInst.frustumCulled = false;
    this.lampLensInst.visible = false;
    this.lampPoolsInst.visible = false;

    const scale = 0.96;
    placements.forEach(({ x, z, inX, inZ }, idx) => {
      const rotY = Math.atan2(inX, inZ);
      streetLampTransforms.push({
        x: x + inX * 0.915 * scale,
        y: 0.02,
        z: z + inZ * 0.915 * scale,
        rotY,
        scale,
      });

      this.dummy.position.set(x + inX * 1.70 * scale, 0.02 + 7.82 * scale, z + inZ * 1.70 * scale);
      this.dummy.rotation.set(0, rotY, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.lampLensInst!.setMatrixAt(idx, this.dummy.matrix);

      this.dummy.position.set(x + inX * 2.15 * scale, 0.08, z + inZ * 2.15 * scale);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.updateMatrix();
      this.lampPoolsInst!.setMatrixAt(idx, this.dummy.matrix);
    });
    this.lampLensInst.instanceMatrix.needsUpdate = true;
    this.lampPoolsInst.instanceMatrix.needsUpdate = true;
    buildInstancedPolyModel(POLY_UTILITIES.streetLamp, streetLampTransforms, this.group);
    this.group.add(this.lampLensInst, this.lampPoolsInst);
  }

  private buildSegments(): void {
    const specs: StravaSegment[] = [
      {
        id: 'sprint-ayani',
        name: 'Sprint Jl. Ahmad Yani',
        startX: 0,
        startZ: 195,
        finishX: 0,
        finishZ: -195,
        goldSec: 18,
        silverSec: 22,
        bronzeSec: 27,
      },
      {
        id: 'kom-flyover',
        name: 'KOM Flyover KH Noer Ali',
        startX: 140,
        startZ: 232,
        finishX: 140,
        finishZ: -232,
        onFlyover: true,
        goldSec: 22,
        silverSec: 27,
        bronzeSec: 34,
      },
      {
        id: 'sprint-kalimalang',
        name: 'Sprint Kanal Kalimalang',
        startX: -255,
        startZ: 260,
        finishX: 255,
        finishZ: 260,
        goldSec: 23,
        silverSec: 28,
        bronzeSec: 35,
      },
      {
        id: 'sprint-galaxy',
        name: 'Sprint Koridor Ngopi',
        startX: 280,
        startZ: 220,
        finishX: 280,
        finishZ: -220,
        goldSec: 20,
        silverSec: 25,
        bronzeSec: 31,
      },
      {
        id: 'gravel-hutan-kota',
        name: 'KOM Hutan Kota Gravel',
        startX: -446,
        startZ: -145,
        finishX: -443,
        finishZ: 150,
        goldSec: 26,
        silverSec: 33,
        bronzeSec: 42,
      },
    ];

    const pylonGeo = new THREE.CylinderGeometry(0.14, 0.18, 3.8, 8);
    const capGeo = new THREE.SphereGeometry(0.28, 8, 8);
    const startMat = new THREE.MeshBasicMaterial({ color: 0xf97316 });
    const finishMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });
    const poleMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.4 });

    for (const seg of specs) {
      this.segments.push(seg);
      const isZRoad = Math.abs(seg.startX - seg.finishX) < 20;
      const off = seg.onFlyover ? 7.3 : seg.id === 'gravel-hutan-kota' ? 4.2 : 9.1;
      for (const [px, pz, mat] of [
        [seg.startX, seg.startZ, startMat],
        [seg.finishX, seg.finishZ, finishMat],
      ] as const) {
        const baseY = seg.onFlyover
          ? getFlyoverHeight(pz)
          : isInForest(px, pz)
            ? getForestTerrainY(px, pz)
            : 0;
        for (const s of [-1, 1]) {
          const gx = isZRoad ? px + s * off : px;
          const gz = isZRoad ? pz : pz + s * off;
          const pylon = new THREE.Mesh(pylonGeo, poleMat);
          pylon.position.set(gx, baseY + 1.9, gz);
          const cap = new THREE.Mesh(capGeo, mat);
          cap.position.set(gx, baseY + 3.9, gz);
          this.group.add(pylon, cap);
        }
      }
    }
  }

  private buildRacksAndMissionBoards(): void {
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.6 });
    const rackRedMat = new THREE.MeshStandardMaterial({ color: 0xc83e37, roughness: 0.4 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x181b22, roughness: 0.85 });
    const rackSignMat = makeLitSignMat(
      makeSignTexture('RAK SEPEDA', 'TEKAN [E] TUKAR SEPEDA', '#0f172a', '#ffffff', '#38bdf8')
    );

    const rackSpecs: Array<{ name: string; x: number; z: number; rotY: number }> = [
      { name: 'Rak Sepeda Alun-Alun', x: -126, z: 146, rotY: Math.PI },
      { name: 'Rak Sepeda Grand Galaxy', x: 262, z: 106, rotY: Math.PI * 0.5 },
      { name: 'Rak Sepeda Gravel Hutan Kota', x: -302, z: 12, rotY: Math.PI },
    ];
    for (const rk of rackSpecs) {
      const grp = new THREE.Group();
      const ry = isInForest(rk.x, rk.z) ? getForestTerrainY(rk.x, rk.z) : 0;
      grp.position.set(rk.x, ry, rk.z);
      grp.rotation.y = rk.rotY;
      const visual = new THREE.Group();
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.1, 1.2), steelMat);
      base.position.y = 0.05;
      visual.add(base);
      for (const sx of [-1.4, -0.45, 0.45, 1.4]) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 6, 12, Math.PI), rackRedMat);
        hoop.position.set(sx, 0.08, 0);
        visual.add(hoop);
      }
      for (const bx of [-0.92, 0.92]) {
        const w = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 6, 12), tireMat);
        w.rotation.y = Math.PI * 0.5;
        w.position.set(bx, 0.35, 0.28);
        visual.add(w);
      }
      grp.add(visual);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.88, 6), steelMat);
      post.position.set(0, 0.94, -0.45);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.55), rackSignMat);
      board.position.set(0, 2.15, -0.42);
      grp.add(post, board);
      this.group.add(grp);
      this.polyBikeRacks.push({ group: grp, visual });
      const mx = rk.x + Math.sin(rk.rotY) * 2.8;
      const mz = rk.z + Math.cos(rk.rotY) * 2.8;
      const my = isInForest(mx, mz) ? getForestTerrainY(mx, mz) + 0.06 : 0.06;
      this.bikeRacks.push({ name: rk.name, x: mx, z: mz, radius: 2.5 });
      this.addInteractionMarker(mx, mz, 2.5, my);
      this.circles.push({ x: rk.x, z: rk.z, r: 1.5 });
    }

    const missionSignMat = makeLitSignMat(
      makeSignTexture('MISI GOWES', 'TEKAN [E] MULAI TANTANGAN', '#7f1d1d', '#ffffff', '#facc15')
    );
    const boardSpecs: Array<{ name: string; x: number; z: number; rotY: number }> = [
      { name: 'Pos Tantangan Alun-Alun', x: -140, z: 108, rotY: 0 },
      { name: 'Pos Tantangan Tuku', x: 262, z: 128, rotY: Math.PI * 0.5 },
    ];
    for (const mb of boardSpecs) {
      const grp = new THREE.Group();
      grp.position.set(mb.x, 0, mb.z);
      grp.rotation.y = mb.rotY;
      const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 1.68, 6), steelMat);
      p1.position.set(-0.9, 0.84, 0);
      const p2 = p1.clone();
      p2.position.x = 0.9;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.78, 0.1), steelMat);
      panel.position.set(0, 2.05, 0);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 0.66), missionSignMat);
      face.position.set(0, 2.05, 0.06);
      grp.add(p1, p2, panel, face);
      this.group.add(grp);
      const mx = mb.x + Math.sin(mb.rotY) * 2.6;
      const mz = mb.z + Math.cos(mb.rotY) * 2.6;
      this.missionBoards.push({ name: mb.name, x: mx, z: mz, radius: 2.5 });
      this.addInteractionMarker(mx, mz, 2.5);
      this.circles.push({ x: mb.x, z: mb.z, r: 1.2 });
    }
  }

  private buildGangHarapanDrama(): void {
    // 3 Polisi Tidur in Gang Harapan (z = -140) using speed-bump.glb
    const gangBumpTransforms: PolyInstanceTransform[] = [];
    for (const bx of [60, 175, 225]) {
      gangBumpTransforms.push({
        x: bx,
        y: 0.07,
        z: -140,
        rotY: Math.PI * 0.5,
        scale: 1,
        scaleX: 4.8 / 9.924,
        scaleY: 0.18 / 0.3114,
        scaleZ: 0.75 / 2.0,
      });
      this.gangBumps.push({ x: bx, z: -140, cooldown: 0 });
    }
    buildInstancedPolyModel(POLY_UTILITIES.speedBump, gangBumpTransforms, this.group);

    // 2 Kucing Oren crossing Gang Harapan (PolyMolly cat.glb)
    for (const [idx, cx] of [
      [0, 95],
      [1, 205],
    ] as const) {
      const cat = new THREE.Group();
      void loadPolyAsset(POLY_ANIMALS.cat)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, 1.05);
          cat.add(inst.group);
        })
        .catch(() => { });
      cat.position.set(cx, 0.06, -140);
      this.group.add(cat);
      this.gangCats.push({
        x: cx,
        z: idx === 0 ? -141.6 : -138.4,
        dir: idx === 0 ? 1 : -1,
        speed: 2.3 + idx * 0.3,
        phase: idx * 1.5,
        cooldown: 0,
        group: cat,
      });
    }
  }

  private buildPhotographers(): void {
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x1e3a5f,
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.8,
    });
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const spots: Array<{ x: number; z: number; lookX: number; lookZ: number }> = [
      { x: -126, z: 122, lookX: -140, lookZ: 130 },
      { x: 18, z: 336, lookX: 0, lookZ: 342 },
      { x: 30, z: -252, lookX: 0, lookZ: -280 },
    ];

    for (const sp of spots) {
      const grp = new THREE.Group();
      grp.position.set(sp.x, 0.06, sp.z);
      grp.lookAt(sp.lookX, 0.06, sp.lookZ);

      attachPolyPhotographer(grp, POLY_CHARACTERS.referee, 0.96);

      const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.13), darkMat);
      camBody.position.set(0, 1.43, 0.27);
      const viewfinder = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.09), darkMat);
      viewfinder.position.set(0, 1.5, 0.26);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.26, 10), darkMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, 1.42, 0.42);
      const lensGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.015, 10), glassMat);
      lensGlass.rotation.x = Math.PI / 2;
      lensGlass.position.set(0, 1.42, 0.55);
      const flashMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), flashMat);
      flashMesh.position.set(0, 1.54, 0.46);
      flashMesh.visible = false;

      grp.add(camBody, viewfinder, lens, lensGlass, flashMesh);
      this.group.add(grp);
      this.photographers.push({ x: sp.x, z: sp.z, cooldown: 0, flashTimer: 0, flashMesh });
    }
  }

  private getNpcGroundY(x: number, z: number): number {
    const onBridge = BRIDGE_XS.some((bx) => Math.abs(x - bx) < 6.8);
    if (onBridge && z >= 272 && z <= 338) {
      return getBridgeHeight(z) + 0.04;
    }
    if (isInForest(x, z)) return getForestTerrainY(x, z) + 0.02;
    if (this.isOnSidewalk(x, z)) return 0.23;
    return 0.06;
  }

  isOnSidewalk(x: number, z: number): boolean {
    const dxB = Math.abs(x);
    const dzB = Math.abs(z + 280);
    if (dxB >= 8.0 && dzB >= 8.0) {
      const rB = Math.hypot(dxB, dzB);
      if (rB >= 44.0 && rB <= 48.2) return true;
    }
    for (const b of this.sidewalkBoxes) {
      if (x >= b.minX && x <= b.maxX && z >= b.minZ && z <= b.maxZ) {
        return true;
      }
    }
    return false;
  }

  private buildPelotonLoop(rawPts: Array<{ x: number; z: number }>): {
    pts: Array<{ x: number; z: number; s: number; yaw: number }>;
    totalLen: number;
  } {
    const pts: Array<{ x: number; z: number; s: number; yaw: number }> = [];
    let totalS = 0;
    for (let i = 0; i < rawPts.length; i++) {
      const p0 = rawPts[i];
      const p1 = rawPts[(i + 1) % rawPts.length];
      const segLen = Math.hypot(p1.x - p0.x, p1.z - p0.z);
      if (segLen < 0.05) continue;
      pts.push({
        x: p0.x,
        z: p0.z,
        s: totalS,
        yaw: Math.atan2(p1.x - p0.x, p1.z - p0.z),
      });
      totalS += segLen;
    }
    return { pts, totalLen: totalS };
  }

  private samplePelotonLoop(
    loop: { pts: Array<{ x: number; z: number; s: number; yaw: number }>; totalLen: number },
    s: number
  ): { x: number; z: number; yaw: number } {
    const pts = loop.pts;
    if (pts.length === 0 || loop.totalLen <= 0) return { x: 0, z: 0, yaw: 0 };
    const wrapped = ((s % loop.totalLen) + loop.totalLen) % loop.totalLen;
    let lo = 0;
    let hi = pts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (pts[mid].s <= wrapped) lo = mid;
      else hi = mid - 1;
    }
    const p0 = pts[lo];
    const p1 = pts[(lo + 1) % pts.length];
    const segLen = lo + 1 < pts.length ? p1.s - p0.s : loop.totalLen - p0.s;
    const u = segLen > 0.001 ? Math.min(1, Math.max(0, (wrapped - p0.s) / segLen)) : 0;
    const x = THREE.MathUtils.lerp(p0.x, p1.x, u);
    const z = THREE.MathUtils.lerp(p0.z, p1.z, u);
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const yaw = Math.hypot(dx, dz) > 0.001 ? Math.atan2(dx, dz) : p0.yaw;
    return { x, z, yaw };
  }

  private buildRoamingPleton(): void {
    const pushLine = (
      dst: Array<{ x: number; z: number }>,
      x0: number,
      z0: number,
      x1: number,
      z1: number,
      step = 5
    ): void => {
      const dist = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.max(1, Math.round(dist / step));
      for (let i = 0; i < n; i++) {
        const t = i / n;
        dst.push({ x: THREE.MathUtils.lerp(x0, x1, t), z: THREE.MathUtils.lerp(z0, z1, t) });
      }
    };
    const pushCorner = (
      dst: Array<{ x: number; z: number }>,
      x0: number,
      z0: number,
      cx: number,
      cz: number,
      x1: number,
      z1: number,
      n = 6
    ): void => {
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const omt = 1 - t;
        dst.push({
          x: omt * omt * x0 + 2 * omt * t * cx + t * t * x1,
          z: omt * omt * z0 + 2 * omt * t * cz + t * t * z1,
        });
      }
    };

    // Loop 0: Grand Bekasi Left-Hand-Traffic Bike Lane Loop
    const loop0Pts: Array<{ x: number; z: number }> = [];
    pushLine(loop0Pts, 6.2, -242, 6.2, 250);
    pushCorner(loop0Pts, 6.2, 250, 6.2, 266.2, -10, 266.2);
    pushLine(loop0Pts, -10, 266.2, -270, 266.2);
    pushCorner(loop0Pts, -270, 266.2, -286.2, 266.2, -286.2, 250);
    pushLine(loop0Pts, -286.2, 250, -286.2, -270);
    pushCorner(loop0Pts, -286.2, -270, -286.2, -286.2, -270, -286.2);
    pushLine(loop0Pts, -270, -286.2, -42, -286.2);
    for (let i = 0; i < 12; i++) {
      const a = Math.PI - (i / 12) * Math.PI;
      loop0Pts.push({ x: Math.cos(a) * 40.5, z: -280 - Math.sin(a) * 40.5 });
    }
    pushLine(loop0Pts, 42, -286.2, 270, -286.2);
    pushCorner(loop0Pts, 270, -286.2, 286.2, -286.2, 286.2, -270);
    pushLine(loop0Pts, 286.2, -270, 286.2, -10);
    pushCorner(loop0Pts, 286.2, -10, 286.2, 6.2, 270, 6.2);
    pushLine(loop0Pts, 270, 6.2, 10, 6.2);
    pushCorner(loop0Pts, 10, 6.2, -6.2, 6.2, -6.2, -10);
    pushLine(loop0Pts, -6.2, -10, -6.2, -242);
    pushCorner(loop0Pts, -6.2, -242, -40, -262, -40, -280, 6);
    for (let i = 0; i < 12; i++) {
      const a = Math.PI - (i / 12) * Math.PI;
      loop0Pts.push({ x: Math.cos(a) * 40.5, z: -280 - Math.sin(a) * 40.5 });
    }
    pushCorner(loop0Pts, 40, -280, 40, -262, 6.2, -242, 6);

    // Loop 1: South-East Bekasi Loop (Ahmad Yani -> Kalimalang -> Galaxy -> KH Noer Ali)
    const loop1Pts: Array<{ x: number; z: number }> = [];
    pushLine(loop1Pts, 6.2, 12, 6.2, 248);
    pushCorner(loop1Pts, 6.2, 248, 6.2, 253.8, 12, 253.8);
    pushLine(loop1Pts, 12, 253.8, 268, 253.8);
    pushCorner(loop1Pts, 268, 253.8, 273.8, 253.8, 273.8, 248);
    pushLine(loop1Pts, 273.8, 248, 273.8, 12);
    pushCorner(loop1Pts, 273.8, 12, 273.8, 6.2, 268, 6.2);
    pushLine(loop1Pts, 268, 6.2, 12, 6.2);
    pushCorner(loop1Pts, 12, 6.2, 6.2, 6.2, 6.2, 12);

    this.pelotonLoops.push(this.buildPelotonLoop(loop0Pts), this.buildPelotonLoop(loop1Pts));

    const specs: Array<{
      id: number;
      name: string;
      loopIndex: 0 | 1;
      sFrac: number;
      speed: number;
      laneOffset: number;
      isAnomaly?: boolean;
      isAnomalyVest?: boolean;
      jerseyColor: string;
      accentColor: string;
    }> = [
      { id: 91, name: 'CAPTAIN ANOMALI', loopIndex: 0, sFrac: 0.08, speed: 14.5, laneOffset: 0.0, isAnomalyVest: true, jerseyColor: '#111927', accentColor: '#c83e37' },
      { id: 92, name: 'DOMESTIQUE BEKASI', loopIndex: 0, sFrac: 0.077, speed: 14.5, laneOffset: -0.7, isAnomaly: true, jerseyColor: '#c83e37', accentColor: '#ffffff' },
      { id: 93, name: 'KAKAK KALIMALANG', loopIndex: 0, sFrac: 0.28, speed: 13.4, laneOffset: 0.0, jerseyColor: '#0284c7', accentColor: '#bae6fd' },
      { id: 94, name: 'GOWES BARAT', loopIndex: 0, sFrac: 0.54, speed: 13.8, laneOffset: 0.0, jerseyColor: '#16a34a', accentColor: '#fef08a' },
      { id: 95, name: 'PATRIOT CYCLIST', loopIndex: 1, sFrac: 0.12, speed: 13.0, laneOffset: 0.0, jerseyColor: '#ea580c', accentColor: '#ffffff' },
      { id: 96, name: 'GALAXY SPRINTER', loopIndex: 1, sFrac: 0.62, speed: 13.2, laneOffset: -0.5, jerseyColor: '#7c3aed', accentColor: '#fde047' },
    ];
    for (const sp of specs) {
      const loop = this.pelotonLoops[sp.loopIndex];
      const s = sp.sFrac * loop.totalLen;
      const sample = this.samplePelotonLoop(loop, s);
      const state: RacerState = {
        id: sp.id,
        name: sp.name,
        isPlayer: false,
        isAnomaly: sp.isAnomaly,
        isAnomalyVest: sp.isAnomalyVest,
        bikeType: 'roadbike',
        jerseyColor: sp.jerseyColor,
        accentColor: sp.accentColor,
        totalS: 0,
        lat: 0,
        latVel: 0,
        steerAngle: 0,
        speed: sp.speed,
        stamina: 1,
        lean: 0,
        sprinting: false,
        coasting: false,
        drafting: false,
        draftTargetId: -1,
        boostTimer: 0,
        wobbleTimer: 0,
        pedalPhase: 0,
        wheelAngle: 0,
        hopY: 0,
        hopVel: 0,
        hopPitch: 0,
        hopCooldown: 0,
        shortcutId: -1,
        shortcutS: 0,
        shortcutLat: 0,
        surfaceY: 0,
        bellCooldown: 0,
        wheelieAngle: 0,
        wheelieHoldTimer: 0,
        skidAngle: 0,
        skidding: false,
        celebrating: false,
        finished: false,
        finishTime: 0,
        targetLat: 0,
        aiBasePace: sp.speed,
        aiLaneTimer: 0,
        aiSkill: 1,
        rank: 1,
      };
      const mesh = new CyclistMesh(this.group, state);
      this.roamingPleton.push({
        state,
        mesh,
        x: sample.x + Math.cos(sample.yaw) * sp.laneOffset,
        z: sample.z - Math.sin(sample.yaw) * sp.laneOffset,
        yaw: sample.yaw,
        loopIndex: sp.loopIndex,
        s,
        laneOffset: sp.laneOffset,
        waveTimer: 0,
      });
    }
  }

  setAtmosphereLevels(nightLevel: number, eveningLevel: number): void {
    const nl = THREE.MathUtils.clamp(nightLevel, 0, 1);
    const el = THREE.MathUtils.clamp(eveningLevel, 0, 1);
    const glow = Math.max(nl, el * 0.35);
    if (this.sidewalkMat) {
      this.sidewalkMat.uniforms.uNight.value = nl;
      this.sidewalkMat.uniforms.uEvening.value = el;
    }
    if (this.lampPoolsInst) {
      this.lampPoolsInst.visible = glow > 0.02;
    }
    if (this.lampPoolMat) {
      this.lampPoolMat.opacity = THREE.MathUtils.clamp(nl * 0.34 + el * 0.1, 0, 0.34);
    }
    if (this.lampLensInst) {
      this.lampLensInst.visible = glow > 0.02;
    }
    if (this.lampLensMat) {
      const denom = Math.max(0.001, nl + el);
      this.lampLensMat.color.setHex(0xffd199).lerp(new THREE.Color(0xfff0be), nl / denom);
    }
    const shopIntensity = Math.min(1.05, 0.32 + el * 0.33 + nl * 0.73);
    for (const gm of this.shopGlassMats) {
      gm.emissiveIntensity = shopIntensity;
    }
    if (this.fireflies) {
      this.fireflies.visible = glow > 0.25;
    }
    const eggIntensity = Math.min(0.9, 0.18 + el * 0.27 + nl * 0.72);
    for (const eg of this.easterEggs) {
      for (const gm of eg.glowMats) {
        gm.emissiveIntensity = eggIntensity;
      }
    }
    const warmIntensity = Math.min(1.15, 0.22 + el * 0.43 + nl * 0.93);
    for (const wm of this.nightWarmMats) {
      wm.emissiveIntensity = warmIntensity;
    }
    if (this.treeShadowDecalMat) {
      this.treeShadowDecalMat.opacity = 0.34 * (1 - nl * 0.88) * (1 - el * 0.25);
    }
    if (this.treeShadowDecals) {
      this.treeShadowDecals.visible = nl < 0.92;
    }
    for (const wm of this.waterMats) {
      wm.uniforms.uNight.value = nl;
      wm.uniforms.uEvening.value = el;
    }
  }

  private buildTreeCanopyShadows(): void {
    if (this.treeShadowEntries.length === 0) return;
    const geo = new THREE.PlaneGeometry(1, 1);
    geo.rotateX(-Math.PI / 2);
    this.treeShadowDecalMat = createTreeCanopyShadowMaterial(0.34);
    const inst = new THREE.InstancedMesh(geo, this.treeShadowDecalMat, this.treeShadowEntries.length);
    inst.frustumCulled = false;
    for (let i = 0; i < this.treeShadowEntries.length; i++) {
      const e = this.treeShadowEntries[i];
      this.dummy.position.set(e.x + 1.2, Math.max(0.036, e.y + 0.39), e.z + 1.5);
      this.dummy.rotation.set(0, (i * 0.73) % (Math.PI * 2), 0);
      const s = 4.4 * e.scale;
      this.dummy.scale.set(s, 1, s);
      this.dummy.updateMatrix();
      inst.setMatrixAt(i, this.dummy.matrix);
    }
    inst.instanceMatrix.needsUpdate = true;
    inst.computeBoundingSphere();
    if (inst.boundingSphere) {
      inst.boundingSphere.radius += 1.5;
      inst.frustumCulled = true;
    }
    inst.updateMatrix();
    inst.matrixAutoUpdate = false;
    this.treeShadowDecals = inst;
    this.group.add(inst);
  }

  private buildGrassTufts(): void {
    const q1 = new THREE.PlaneGeometry(0.58, 0.42);
    q1.translate(0, 0.21, 0);
    const q2 = new THREE.PlaneGeometry(0.58, 0.42);
    q2.rotateY(Math.PI * 0.5);
    q2.translate(0, 0.21, 0);
    const tuftGeo = mergeGeometries([q1, q2], false);
    q1.dispose();
    q2.dispose();
    if (!tuftGeo) return;

    const tuftMat = new THREE.MeshStandardMaterial({
      map: getGrassTuftTexture(),
      alphaTest: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.88,
      metalness: 0.0,
    });
    patchFoliageWindMaterial(tuftMat, 0.08, 0.04, 0.36);

    const placements: Array<{ x: number; y: number; z: number; rotY: number; scale: number }> = [];
    let seed = 4242;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const ax = -140;
    const az = 130;
    for (let i = 0; i < 420 && placements.length < 240; i++) {
      const tx = ax - 102 + rand() * 204;
      const tz = az - 92 + rand() * 184;
      if (Math.abs(tx - ax) < 8.0 || Math.abs(tz - az) < 8.0) continue;
      if (Math.hypot(tx - ax, tz - az) < 28.5) continue;
      if (Math.hypot(tx - (ax + 48), tz - (az + 48)) < 9.5) continue;
      if (!this.isClearOfLayout(tx, tz, 1.2)) continue;
      placements.push({ x: tx, y: 0.01, z: tz, rotY: rand() * Math.PI, scale: 0.75 + rand() * 0.65 });
    }

    for (let i = 0; i < 240 && placements.length < 380; i++) {
      const tx = -458 + rand() * 150;
      const tz = -246 + rand() * 472;
      if (!this.isClearOfLayout(tx, tz, 1.5)) continue;
      const y = getForestTerrainY(tx, tz);
      if (y < 0.04) continue;
      placements.push({ x: tx, y, z: tz, rotY: rand() * Math.PI, scale: 0.8 + rand() * 0.7 });
    }

    if (placements.length === 0) {
      tuftGeo.dispose();
      tuftMat.dispose();
      return;
    }

    const inst = new THREE.InstancedMesh(tuftGeo, tuftMat, placements.length);
    inst.frustumCulled = false;
    inst.castShadow = false;
    inst.receiveShadow = true;
    const tint = new THREE.Color();
    for (let i = 0; i < placements.length; i++) {
      const p = placements[i];
      this.dummy.position.set(p.x, p.y, p.z);
      this.dummy.rotation.set(0, p.rotY, 0);
      this.dummy.scale.set(p.scale, p.scale * (0.85 + (i % 3) * 0.14), p.scale);
      this.dummy.updateMatrix();
      inst.setMatrixAt(i, this.dummy.matrix);
      tint.setHSL(0.24 + (rand() - 0.5) * 0.04, 0.52 + rand() * 0.16, 0.44 + rand() * 0.14);
      inst.setColorAt(i, tint);
    }
    inst.instanceMatrix.needsUpdate = true;
    if (inst.instanceColor) inst.instanceColor.needsUpdate = true;
    inst.computeBoundingSphere();
    if (inst.boundingSphere) {
      inst.boundingSphere.radius += 1.5;
      inst.frustumCulled = true;
    }
    inst.updateMatrix();
    inst.matrixAutoUpdate = false;
    this.grassTuftsInst = inst;
    this.group.add(inst);
  }

  setGraphicsQuality(preset: QualityPreset): void {
    if (this.grassTuftsInst) {
      this.grassTuftsInst.visible = preset !== 'ringan';
    }
  }

  setTimeOfDayDiscrete(tod: TimeOfDay): void {
    this.isNightMode = tod === 'malam';
    if (this.cfdGroup) {
      this.cfdGroup.visible = tod !== 'malam';
    }
    if (this.planetTempMat) {
      const oldMap = this.planetTempMat.map;
      if (tod === 'pagi') {
        this.planetTempMat.map = makeSignTexture('31°C PAGI', 'BEKASI CERAH · GOWES SANTAI', '#090b10', '#22c55e', '#facc15');
      } else if (tod === 'siang') {
        this.planetTempMat.map = makeSignTexture('42°C PLANET BEKASI!', 'PANAS TERIK · MINUM ES TEH', '#090b10', '#ef4444', '#facc15');
      } else if (tod === 'sore') {
        this.planetTempMat.map = makeSignTexture('33°C SORE SENJA', 'BEKASI SYAHDU · GOWES SORE', '#090b10', '#f59e0b', '#facc15');
      } else {
        this.planetTempMat.map = makeSignTexture('28°C MALAM ADEM', 'NIGHT RIDE BEKASI · NYAMAN', '#090b10', '#38bdf8', '#22c55e');
      }
      this.planetTempMat.needsUpdate = true;
      oldMap?.dispose();
    }
  }

  setTimeOfDay(tod: TimeOfDay): void {
    this.setTimeOfDayDiscrete(tod);
    this.setAtmosphereLevels(tod === 'malam' ? 1 : 0, tod === 'sore' ? 1 : 0);
  }

  isNearLrtTrain(px: number, pz: number): boolean {
    if (Math.abs(pz - 234) > 75) return false;
    for (const tr of this.lrtTrains) {
      if (Math.abs(tr.x - px) < 75) return true;
    }
    return false;
  }

  private buildSpots(): void {
    const specs: Array<{ name: string; zone: string; x: number; z: number; minY?: number }> = [
      { name: 'Piramida Terbalik Summarecon', zone: 'Bundaran Summarecon', x: 0, z: -230 },
      { name: 'Stadion Patriot Chandrabhaga', zone: 'Stadion Patriot', x: -140, z: -24 },
      { name: 'Alun-Alun M. Hasibuan', zone: 'Alun-Alun Bekasi', x: -140, z: 130 },
      { name: 'Puncak Flyover KH Noer Ali', zone: 'Flyover KH Noer Ali', x: FLYOVER_X, z: 0, minY: 5.0 },
      { name: 'Jembatan Kanal Kalimalang', zone: 'Kanal Kalimalang', x: 0, z: 305 },
      { name: 'Koridor Ngopi Grand Galaxy', zone: 'Koridor Ngopi', x: 255, z: 120 },
      { name: 'Hutan Kota Gravel Bekasi', zone: 'Hutan Kota Gravel', x: -435, z: -75 },
    ];

    const ringGeo = new THREE.TorusGeometry(2.6, 0.18, 8, 28);
    ringGeo.rotateX(Math.PI / 2);
    const beamGeo = new THREE.CylinderGeometry(0.45, 0.9, 26, 12, 1, true);

    specs.forEach((sp, idx) => {
      const baseY = sp.minY
        ? getFlyoverHeight(sp.z)
        : isInForest(sp.x, sp.z)
          ? getForestTerrainY(sp.x, sp.z)
          : sp.z > 272 && sp.z < 338
            ? getBridgeHeight(sp.z)
            : 0;
      const ringMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
      const beamMat = new THREE.MeshBasicMaterial({
        color: 0xfacc15,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
      });

      const ringMesh = new THREE.Mesh(ringGeo, ringMat);
      ringMesh.position.set(sp.x, baseY + 1.4, sp.z);
      ringMesh.visible = false;
      const beamMesh = new THREE.Mesh(beamGeo, beamMat);
      beamMesh.position.set(sp.x, baseY + 13, sp.z);
      beamMesh.visible = false;
      this.group.add(ringMesh, beamMesh);

      this.spots.push({
        id: idx,
        name: sp.name,
        zone: sp.zone,
        x: sp.x,
        z: sp.z,
        minY: sp.minY,
        discovered: false,
        ringMesh,
        beamMesh,
      });
    });
  }

  private buildAmbientTraffic(): void {
    const routes: Array<{
      axis: 'x' | 'z';
      dir: 1 | -1;
      fixedCoord: number;
      minPos: number;
      maxPos: number;
      variant: VehicleVariant;
      loopFrac?: number;
    }> = [
        { axis: 'x', dir: 1, fixedCoord: -2.6, minPos: -272, maxPos: 460, variant: 'ojol' },
        { axis: 'x', dir: -1, fixedCoord: 2.6, minPos: -272, maxPos: 460, variant: 'angkot' },
        { axis: 'x', dir: -1, fixedCoord: 3.5, minPos: -272, maxPos: 460, variant: 'mpv' },
        { axis: 'x', dir: 1, fixedCoord: 257.4, minPos: -460, maxPos: 460, variant: 'angkot' },
        { axis: 'x', dir: -1, fixedCoord: 262.6, minPos: -460, maxPos: 460, variant: 'emak' },
        { axis: 'x', dir: 1, fixedCoord: 256.5, minPos: -460, maxPos: 460, variant: 'taxi' },
        { axis: 'x', dir: -1, fixedCoord: 263.5, minPos: -460, maxPos: 460, variant: 'matic' },
        { axis: 'z', dir: 1, fixedCoord: 2.6, minPos: -220, maxPos: 245, variant: 'taxi' },
        { axis: 'z', dir: -1, fixedCoord: -2.6, minPos: -220, maxPos: 245, variant: 'emak' },
        { axis: 'z', dir: 1, fixedCoord: 3.5, minPos: -220, maxPos: 245, variant: 'ojol' },
        { axis: 'z', dir: -1, fixedCoord: -3.5, minPos: -220, maxPos: 245, variant: 'angkot' },
        { axis: 'z', dir: 1, fixedCoord: 282.6, minPos: -460, maxPos: 250, variant: 'mpv' },
        { axis: 'z', dir: -1, fixedCoord: 277.4, minPos: -460, maxPos: 250, variant: 'emak' },
        { axis: 'z', dir: 1, fixedCoord: 283.5, minPos: -460, maxPos: 250, variant: 'angkot' },
        { axis: 'z', dir: -1, fixedCoord: 276.5, minPos: -460, maxPos: 250, variant: 'cfd_bike' },
        { axis: 'z', dir: 1, fixedCoord: -277.4, minPos: -460, maxPos: 250, variant: 'angkot' },
        { axis: 'z', dir: -1, fixedCoord: -282.6, minPos: -460, maxPos: 250, variant: 'cfd_bike' },
        { axis: 'z', dir: -1, fixedCoord: -283.5, minPos: -460, maxPos: 250, variant: 'ojol' },
        { axis: 'x', dir: 1, fixedCoord: 0, minPos: 0, maxPos: 1, variant: 'ojol', loopFrac: 0.11 },
        { axis: 'x', dir: 1, fixedCoord: 0, minPos: 0, maxPos: 1, variant: 'mpv', loopFrac: 0.36 },
        { axis: 'x', dir: 1, fixedCoord: 0, minPos: 0, maxPos: 1, variant: 'angkot', loopFrac: 0.61 },
        { axis: 'x', dir: 1, fixedCoord: 0, minPos: 0, maxPos: 1, variant: 'taxi', loopFrac: 0.86 },
        { axis: 'z', dir: 1, fixedCoord: FLYOVER_X + 3.2, minPos: -250, maxPos: 230, variant: 'ojol' },
        { axis: 'z', dir: -1, fixedCoord: FLYOVER_X - 3.2, minPos: -250, maxPos: 230, variant: 'taxi' },
        { axis: 'z', dir: 1, fixedCoord: FLYOVER_X + 3.0, minPos: -250, maxPos: 230, variant: 'mpv' },
        { axis: 'z', dir: -1, fixedCoord: FLYOVER_X - 3.0, minPos: -250, maxPos: 230, variant: 'ojol' },
        { axis: 'x', dir: 1, fixedCoord: -4.2, minPos: -272, maxPos: 460, variant: 'truk' },
        { axis: 'x', dir: -1, fixedCoord: 263.8, minPos: -460, maxPos: 460, variant: 'truk' },
        { axis: 'z', dir: 1, fixedCoord: 283.8, minPos: -460, maxPos: 245, variant: 'truk' },
        { axis: 'z', dir: 1, fixedCoord: 2.6, minPos: -240, maxPos: 240, variant: 'patrol' },
        { axis: 'z', dir: -1, fixedCoord: -2.6, minPos: -240, maxPos: 240, variant: 'patwal' },
        { axis: 'x', dir: 1, fixedCoord: -2.6, minPos: -260, maxPos: 460, variant: 'sportcar' },
        { axis: 'z', dir: 1, fixedCoord: 282.6, minPos: -460, maxPos: 240, variant: 'superbike' },
        { axis: 'z', dir: -1, fixedCoord: -282.6, minPos: -460, maxPos: 240, variant: 'chopper' },
      ];

    const mpvPalette = ['#e6eaf0', '#9aa5b4', '#1e293b', '#0f766e'];
    const maticPalette = ['#dc2626', '#2563eb', '#1e293b', '#f59e0b'];

    routes.forEach((rt, idx) => {
      const isMoto =
        rt.variant === 'ojol' ||
        rt.variant === 'matic' ||
        rt.variant === 'emak' ||
        rt.variant === 'cfd_bike' ||
        rt.variant === 'patwal' ||
        rt.variant === 'superbike' ||
        rt.variant === 'chopper';
      const isBus = rt.variant === 'transpatriot';
      const isTruk = rt.variant === 'truk';
      const color =
        rt.variant === 'ojol'
          ? '#00aa5b'
          : rt.variant === 'emak'
            ? idx % 2 === 0
              ? '#ec4899'
              : '#a855f7'
            : rt.variant === 'angkot'
              ? '#cc4422'
              : rt.variant === 'transpatriot'
                ? '#c83e37'
                : rt.variant === 'truk'
                  ? '#eab308'
                  : rt.variant === 'taxi'
                    ? '#1d4ed8'
                    : rt.variant === 'cfd_bike'
                      ? '#f97316'
                      : rt.variant === 'matic'
                        ? maticPalette[idx % maticPalette.length]
                        : mpvPalette[idx % mpvPalette.length];

      const vis = buildVehicleMesh(rt.variant, color);
      this.group.add(vis.group);
      const span = rt.maxPos - rt.minPos;
      const startPos = rt.minPos + ((idx * 0.29) % 1) * span;
      const baseSpeed =
        rt.variant === 'cfd_bike' ? 6.5 : isBus ? 8.8 : isTruk ? 8.2 : isMoto ? 11.2 : 9.6;

      const initLoopS =
        rt.loopFrac !== undefined && this.cityBusTotalLen > 0
          ? rt.loopFrac * this.cityBusTotalLen
          : undefined;
      const initPose = initLoopS !== undefined ? this.sampleCityBusRoute(initLoopS) : undefined;
      if (initPose) {
        vis.group.position.set(initPose.x, 0.05, initPose.z);
        vis.group.rotation.y = initPose.yaw;
      }

      this.vehicles.push({
        id: idx,
        kind: isMoto ? 'moto' : 'car',
        variant: rt.variant,
        axis: rt.axis,
        dir: rt.dir,
        pos: startPos,
        minPos: rt.minPos,
        maxPos: rt.maxPos,
        fixedCoord: rt.fixedCoord,
        y: 0.05,
        speed: baseSpeed,
        baseSpeed,
        halfW: isBus ? 1.25 : isTruk ? 1.15 : isMoto ? 0.45 : 1.05,
        halfL: isBus ? 3.85 : isTruk ? 3.62 : rt.variant === 'chopper' ? 1.34 : isMoto ? 1.0 : 2.2,
        dodgeOffset: 0,
        latShift: 0,
        dodgeTimer: 0,
        hitCooldown: 0,
        closeCallCooldown: 0,
        ngetem: rt.variant === 'angkot',
        ngetemTimer: (idx % 5) * 2.5,
        wheelAngle: 0,
        group: vis.group,
        wheels: vis.wheels,
        blinkers: vis.blinkers,
        blinkerL: vis.blinkerL,
        blinkerR: vis.blinkerR,
        loopS: initLoopS,
        worldX: initPose?.x,
        worldZ: initPose?.z,
        yaw: initPose?.yaw,
      });
    });
  }

  private buildCityBuses(): void {
    // Closed Indonesian left-hand-traffic city loop visiting all 6 Halte Trans Bekasi:
    // Jl. Ahmad Yani (S) -> Kalimalang (W) -> West Ring (N) -> Summarecon (E) ->
    // East Ring / Galaxy (S) -> KH Noer Ali (W) -> Jl. Ahmad Yani (N) -> Bundaran Piramida -> repeat
    const rawPts: Array<{ x: number; z: number }> = [];
    const pushLine = (x0: number, z0: number, x1: number, z1: number, step = 4): void => {
      const dist = Math.hypot(x1 - x0, z1 - z0);
      const n = Math.max(1, Math.round(dist / step));
      for (let i = 0; i < n; i++) {
        const t = i / n;
        rawPts.push({ x: THREE.MathUtils.lerp(x0, x1, t), z: THREE.MathUtils.lerp(z0, z1, t) });
      }
    };
    const pushCorner = (x0: number, z0: number, cx: number, cz: number, x1: number, z1: number, n = 6): void => {
      for (let i = 0; i < n; i++) {
        const t = i / n;
        const omt = 1 - t;
        rawPts.push({
          x: omt * omt * x0 + 2 * omt * t * cx + t * t * x1,
          z: omt * omt * z0 + 2 * omt * t * cz + t * t * z1,
        });
      }
    };

    // 1. Jl. Ahmad Yani Southbound (Halte Alun-Alun Timur at z=98)
    pushLine(4.8, -242, 4.8, 250);
    pushCorner(4.8, 250, 4.8, 264.8, -10, 264.8);
    // 2. Jl. Kalimalang Westbound (Halte Kalimalang Selatan at x=-85)
    pushLine(-10, 264.8, -270, 264.8);
    pushCorner(-270, 264.8, -284.8, 264.8, -284.8, 250);
    // 3. West Ring Northbound (Halte Hutan Kota Barat at z=45)
    pushLine(-284.8, 250, -284.8, -270);
    pushCorner(-284.8, -270, -284.8, -284.8, -270, -284.8);
    // 4. Jl. Summarecon Eastbound + Bundaran North Arc (Halte Summarecon Utara at x=85)
    pushLine(-270, -284.8, -42, -284.8);
    for (let i = 0; i < 12; i++) {
      const a = Math.PI - (i / 12) * Math.PI; // West -> North -> East
      rawPts.push({ x: Math.cos(a) * 39, z: -280 - Math.sin(a) * 39 });
    }
    pushLine(42, -284.8, 270, -284.8);
    pushCorner(270, -284.8, 284.8, -284.8, 284.8, -270);
    // 5. East Ring / Galaxy Southbound (Halte Grand Galaxy Timur at z=45)
    pushLine(284.8, -270, 284.8, -10);
    pushCorner(284.8, -10, 284.8, 4.8, 270, 4.8);
    // 6. Jl. KH Noer Ali Westbound (passes under Flyover at x=140)
    pushLine(270, 4.8, 10, 4.8);
    pushCorner(10, 4.8, -4.8, 4.8, -4.8, -10);
    // 7. Jl. Ahmad Yani Northbound (Halte Stadion Barat at z=-55)
    pushLine(-4.8, -10, -4.8, -242);
    // 8. Bundaran Piramida Loop back to (4.8, -242)
    pushCorner(-4.8, -242, -38, -262, -38, -280, 6);
    for (let i = 0; i < 12; i++) {
      const a = Math.PI - (i / 12) * Math.PI;
      rawPts.push({ x: Math.cos(a) * 38, z: -280 - Math.sin(a) * 38 });
    }
    pushCorner(38, -280, 38, -262, 4.8, -242, 6);

    let totalS = 0;
    for (let i = 0; i < rawPts.length; i++) {
      const p0 = rawPts[i];
      const p1 = rawPts[(i + 1) % rawPts.length];
      const segLen = Math.hypot(p1.x - p0.x, p1.z - p0.z);
      if (segLen < 0.05) continue;
      this.cityBusRoutePts.push({
        x: p0.x,
        z: p0.z,
        s: totalS,
        yaw: Math.atan2(p1.x - p0.x, p1.z - p0.z),
      });
      totalS += segLen;
    }
    this.cityBusTotalLen = totalS;

    // Project each of the 6 Halte stops onto exact closest route s
    const halteTargets: Array<[number, number]> = [
      [-5.4, -55],   // Halte Stadion / Ahmad Yani Barat
      [5.4, 98],     // Halte Alun-Alun / Ahmad Yani Timur
      [-85, 265.4],  // Halte Kalimalang Selatan
      [85, -285.4],  // Halte Summarecon Utara
      [285.4, -55],  // Halte Grand Galaxy Timur
      [-285.4, 45],  // Halte Hutan Kota Barat
    ];
    for (const [hx, hz] of halteTargets) {
      let bestS = 0;
      let bestD = Infinity;
      for (const pt of this.cityBusRoutePts) {
        const d = (pt.x - hx) * (pt.x - hx) + (pt.z - hz) * (pt.z - hz);
        if (d < bestD) {
          bestD = d;
          bestS = pt.s;
        }
      }
      this.cityBusStopS.push(bestS);
    }

    const busCount = 3;
    const driverChars = [POLY_CHARACTERS.maleTraveller, POLY_CHARACTERS.constructionWorker, POLY_CHARACTERS.deliveryMan];
    for (let i = 0; i < busCount; i++) {
      const s0 = (i * this.cityBusTotalLen) / busCount;
      const sample = this.sampleCityBusRoute(s0);
      const busHolder = new THREE.Group();
      busHolder.position.set(sample.x, 0.04, sample.z);
      busHolder.rotation.y = sample.yaw;
      this.group.add(busHolder);

      const state: CityBusState = {
        id: i,
        group: busHolder,
        wheels: [],
        doorsFront: [],
        doorsRear: [],
        s: s0,
        speed: 9.2,
        maxSpeed: 10.2,
        wheelAngle: 0,
        stopTimer: 0,
        doorOpen: 0,
        lastStopIdx: -1,
        x: sample.x,
        z: sample.z,
        yaw: sample.yaw,
        halfW: 1.15,
        halfL: 5.2,
        hitCooldown: 0,
        closeCallCooldown: 0,
      };
      this.cityBuses.push(state);

      const driverChar = driverChars[i % driverChars.length];
      void loadPolyAsset(POLY_VEHICLES.bus)
        .then((tpl) => {
          const busScene = tpl.scene.clone(true);
          busScene.scale.setScalar(0.88);
          busScene.traverse((obj) => {
            if (/^wheel_\d+$/i.test(obj.name)) {
              state.wheels.push(obj);
            } else if (/^door_\d+_f$/i.test(obj.name)) {
              state.doorsFront.push({ node: obj, baseZ: obj.position.z });
            } else if (/^door_\d+_r$/i.test(obj.name)) {
              state.doorsRear.push({ node: obj, baseZ: obj.position.z });
            }
          });
          busHolder.add(busScene);
          attachSeatedPolyCharacter(busHolder, {
            charPath: driverChar,
            clip: 'sit',
            pos: [0.616, 0.72, 4.31],
            scale: 0.88,
          });
        })
        .catch(() => { });
    }
  }

  private sampleCityBusRoute(s: number): { x: number; z: number; yaw: number } {
    const pts = this.cityBusRoutePts;
    if (pts.length === 0 || this.cityBusTotalLen <= 0) return { x: 0, z: 0, yaw: 0 };
    const wrapped = ((s % this.cityBusTotalLen) + this.cityBusTotalLen) % this.cityBusTotalLen;
    let lo = 0;
    let hi = pts.length - 1;
    while (lo < hi) {
      const mid = (lo + hi + 1) >> 1;
      if (pts[mid].s <= wrapped) lo = mid;
      else hi = mid - 1;
    }
    const p0 = pts[lo];
    const p1 = pts[(lo + 1) % pts.length];
    const segLen = lo + 1 < pts.length ? p1.s - p0.s : this.cityBusTotalLen - p0.s;
    const u = segLen > 0.001 ? Math.min(1, Math.max(0, (wrapped - p0.s) / segLen)) : 0;
    const x = THREE.MathUtils.lerp(p0.x, p1.x, u);
    const z = THREE.MathUtils.lerp(p0.z, p1.z, u);
    const dx = p1.x - p0.x;
    const dz = p1.z - p0.z;
    const yaw = Math.hypot(dx, dz) > 0.001 ? Math.atan2(dx, dz) : p0.yaw;
    return { x, z, yaw };
  }

  private updateCityBuses(
    dt: number,
    excludePos?: { x: number; y: number; z: number },
    onTrafficHorn?: () => void
  ): void {
    if (this.cityBusTotalLen <= 0) return;
    const L = this.cityBusTotalLen;

    for (const bus of this.cityBuses) {
      if (bus.hitCooldown > 0) bus.hitCooldown = Math.max(0, bus.hitCooldown - dt);
      if (bus.closeCallCooldown > 0) bus.closeCallCooldown = Math.max(0, bus.closeCallCooldown - dt);

      // Find nearest Halte ahead along loop
      let nextStopIdx = -1;
      let minAhead = Infinity;
      for (let i = 0; i < this.cityBusStopS.length; i++) {
        const d = (this.cityBusStopS[i] - bus.s + L) % L;
        if (d < minAhead) {
          minAhead = d;
          nextStopIdx = i;
        }
      }
      if (bus.lastStopIdx >= 0) {
        const distSinceLast = (bus.s - this.cityBusStopS[bus.lastStopIdx] + L) % L;
        if (distSinceLast > 18 && distSinceLast < L - 18) {
          bus.lastStopIdx = -1;
        }
      }

      let desiredSpeed = bus.maxSpeed;
      if (bus.stopTimer > 0) {
        bus.stopTimer = Math.max(0, bus.stopTimer - dt);
        desiredSpeed = 0;
        const targetDoor = bus.stopTimer > 0.85 ? 1 : 0;
        bus.doorOpen += (targetDoor - bus.doorOpen) * Math.min(1, 6.0 * dt);
      } else {
        bus.doorOpen += (0 - bus.doorOpen) * Math.min(1, 7.0 * dt);
        if (nextStopIdx >= 0 && nextStopIdx !== bus.lastStopIdx) {
          if (minAhead < 2.2) {
            bus.stopTimer = 5.5;
            bus.lastStopIdx = nextStopIdx;
            desiredSpeed = 0;
          } else if (minAhead < 26) {
            desiredSpeed = Math.max(1.8, bus.maxSpeed * (minAhead / 26));
          }
        }
      }

      // Yield to another city bus ahead
      if (desiredSpeed > 0.5) {
        for (const other of this.cityBuses) {
          if (other.id === bus.id) continue;
          const gap = (other.s - bus.s + L) % L;
          if (gap > 0.5 && gap < 15) {
            desiredSpeed = Math.min(desiredSpeed, Math.max(0, other.speed * 0.7));
            break;
          }
        }
      }

      // Yield to player cyclist directly in front of the bus (ground level only)
      if (excludePos && excludePos.y < 2.5 && desiredSpeed > 0.5) {
        const dx = excludePos.x - bus.x;
        const dz = excludePos.z - bus.z;
        const fwd = dx * Math.sin(bus.yaw) + dz * Math.cos(bus.yaw);
        const side = dx * Math.cos(bus.yaw) - dz * Math.sin(bus.yaw);
        if (fwd > bus.halfL && fwd < bus.halfL + 7.5 && Math.abs(side) < bus.halfW + 1.2) {
          desiredSpeed = 0;
          if (this.trafficHornCooldown <= 0) {
            this.trafficHornCooldown = 3.5;
            onTrafficHorn?.();
          }
        }
      }

      bus.speed += (desiredSpeed - bus.speed) * Math.min(1, 2.8 * dt);
      bus.s = (bus.s + bus.speed * dt) % L;
      bus.wheelAngle += (bus.speed / 0.44) * dt;

      const sample = this.sampleCityBusRoute(bus.s);
      bus.x = sample.x;
      bus.z = sample.z;
      bus.yaw = sample.yaw;
      bus.group.position.set(sample.x, 0.04, sample.z);
      bus.group.rotation.y = sample.yaw;

      for (const w of bus.wheels) {
        w.rotation.x = bus.wheelAngle;
      }
      for (const d of bus.doorsFront) {
        d.node.position.z = d.baseZ + bus.doorOpen * 0.42;
      }
      for (const d of bus.doorsRear) {
        d.node.position.z = d.baseZ - bus.doorOpen * 0.42;
      }
    }
  }

  private attachPolyMollyEnhancements(): void {
    // 1. RSUD Kota Bekasi (buildings/hospital.glb)
    if (this.polyHospitalPlot) {
      const plot = this.polyHospitalPlot;
      void loadPolyAsset(POLY_BUILDINGS.hospital)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, 2.0);
          plot.add(inst.group);
        })
        .catch(() => { });
    }

    // 2. Residential Houses (4 house GLBs)
    for (const hs of this.polyHouses) {
      void loadPolyAsset(hs.relPath)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, hs.scale);
          inst.group.position.set(hs.x, -0.32, hs.z);
          inst.group.rotation.y = hs.rotY;
          this.group.add(inst.group);
        })
        .catch(() => { });
    }

    // 3. Bike Racks (utilities/bike-rack.glb)
    void loadPolyAsset(POLY_UTILITIES.bikeRack)
      .then((tpl) => {
        for (const rk of this.polyBikeRacks) {
          rk.group.remove(rk.visual);
          const inst = instantiatePolyStatic(tpl, 1.15);
          rk.group.add(inst.group);
        }
      })
      .catch(() => { });

    // 4. Parked PolyMolly Vehicles at Iconic Spots (every vehicle has its matching driver)
    const parkedVehicles: Array<{ path: string; x: number; z: number; rotY: number }> = [
      { path: POLY_VEHICLES.patrolCar, x: -183, z: -257, rotY: Math.PI * 0.5 },
      { path: POLY_VEHICLES.policeMoto, x: -176, z: -257, rotY: Math.PI * 0.5 },
      { path: POLY_VEHICLES.companyCar, x: -206, z: -257, rotY: -Math.PI * 0.5 },
      { path: POLY_VEHICLES.companyCar, x: 24, z: -102, rotY: 0 },
      { path: POLY_VEHICLES.courierScooter, x: -25, z: 240, rotY: Math.PI * 0.5 },
      { path: POLY_VEHICLES.courierScooter, x: -25, z: 242, rotY: Math.PI * 0.5 },
      { path: POLY_VEHICLES.courierScooter, x: -25, z: 244, rotY: Math.PI * 0.5 },
      { path: POLY_VEHICLES.gtCar, x: 95, z: -312, rotY: Math.PI * 0.5 },
      { path: POLY_VEHICLES.superbike, x: 72, z: 239, rotY: 0 },
      { path: POLY_VEHICLES.chopper, x: 245, z: -80, rotY: Math.PI * 0.5 },
    ];
    for (const pv of parkedVehicles) {
      const isGt = pv.path === POLY_VEHICLES.gtCar;
      const isCar = pv.path === POLY_VEHICLES.patrolCar || pv.path === POLY_VEHICLES.companyCar;
      const isScooter = pv.path === POLY_VEHICLES.courierScooter;
      const isChopper = pv.path === POLY_VEHICLES.chopper;
      this.obbs.push({
        x: pv.x,
        z: pv.z,
        halfW: isGt ? 1.02 : isCar ? 1.0 : isChopper ? 0.44 : isScooter ? 0.4 : 0.42,
        halfL: isGt ? 2.35 : isCar ? 2.3 : isChopper ? 1.32 : isScooter ? 0.98 : 1.08,
        rotY: pv.rotY,
      });
      void loadPolyAsset(pv.path)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, 1.0);
          inst.group.position.set(pv.x, 0.05, pv.z);
          inst.group.rotation.y = pv.rotY;
          this.group.add(inst.group);
          attachPolyVehicleDriver(inst.group, pv.path);
        })
        .catch(() => { });
    }

    // 5. Tropical Palms, Trees, Bushes & Spooky Dead Trees (all 5 tree GLBs)
    const palmSpots: Array<[number, number, boolean]> = [];
    for (let x = -250; x <= 250; x += 50) {
      if (Math.abs(x) < 25 || Math.abs(x - 140) < 25) continue;
      palmSpots.push([x, 274, x % 100 === 0]);
      palmSpots.push([x, 336, x % 100 !== 0]);
    }
    for (const [px, pz, isCoconut] of palmSpots) {
      void loadPolyAsset(isCoconut ? POLY_TREES.coconutPalm : POLY_TREES.palm)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, 1.05);
          inst.group.position.set(px, 0, pz);
          inst.group.rotation.y = (px + pz) * 0.1;
          this.group.add(inst.group);
        })
        .catch(() => { });
    }

    const forestDecor: Array<[string, number, number, number]> = [
      [POLY_TREES.tree, -304, -12, 1.25],
      [POLY_TREES.tree, -304, 12, 1.25],
      [POLY_TREES.tree, -322, -162, 1.3],
      [POLY_TREES.tree, -322, 152, 1.3],
      [POLY_TREES.tree, -424, -172, 1.35],
      [POLY_TREES.tree, -424, 170, 1.35],
      [POLY_TREES.tree, -152, 118, 1.15],
      [POLY_TREES.tree, -128, 142, 1.15],
      [POLY_TREES.bush, -302, -6, 1.2],
      [POLY_TREES.bush, -302, 6, 1.2],
      [POLY_TREES.bush, -342, -18, 1.3],
      [POLY_TREES.bush, -342, 18, 1.3],
      [POLY_TREES.bush, -420, -16, 1.3],
      [POLY_TREES.bush, -420, 16, 1.3],
      [POLY_TREES.bush, -148, 114, 1.1],
      [POLY_TREES.bush, -132, 146, 1.1],
      [POLY_TREES.bush, -18, 22, 1.15],
      [POLY_TREES.bush, -30, 30, 1.15],
      // Spooky dead trees framing Bigfoot, Pocong & Kuntilanak Easter Eggs
      [POLY_TREES.deadTree, -463, -125, 1.1],
      [POLY_TREES.deadTree, -462, -110, 1.0],
      [POLY_TREES.deadTree, -345, -182, 1.05],
      [POLY_TREES.deadTree, -332, -184, 0.95],
      [POLY_TREES.deadTree, -374, 195, 1.05],
      [POLY_TREES.deadTree, -360, 196, 1.0],
    ];
    for (const [path, fx, fz, sc] of forestDecor) {
      void loadPolyAsset(path)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, sc);
          const fy = isInForest(fx, fz) ? getForestTerrainY(fx, fz) : 0;
          inst.group.position.set(fx, fy, fz);
          inst.group.rotation.y = (fx * 0.37 + fz * 0.19) % (Math.PI * 2);
          this.group.add(inst.group);
        })
        .catch(() => { });
    }

    // 6. Ambient Landmark Rigged Characters (AnimationMixer)
    const charPlacements: Array<{
      path: string;
      clip: string;
      x: number;
      z: number;
      rotY: number;
    }> = [
        // Police & Delivery ambient at RSUD, Dapur MBG & Pangkalan Ojol
        { path: POLY_CHARACTERS.policeOfficer, clip: 'idle', x: -179, z: -258, rotY: Math.PI },
        { path: POLY_CHARACTERS.deliveryMan, clip: 'carry', x: 22, z: -98, rotY: -Math.PI * 0.5 },
        { path: POLY_CHARACTERS.deliveryMan, clip: 'talk', x: -21, z: 243, rotY: Math.PI * 0.5 },
        // Kalimalang Waterfront & Jetty (deckhand)
        { path: POLY_CHARACTERS.deckhand, clip: 'relaxed', x: -55, z: 278, rotY: 0 },
        { path: POLY_CHARACTERS.deckhand, clip: 'idle', x: 55, z: 278, rotY: 0 },
        { path: POLY_CHARACTERS.deckhand, clip: 'wave', x: 145, z: 332, rotY: Math.PI },
        // Alun-Alun Joggers (jogger, gymMember)
        { path: POLY_CHARACTERS.jogger, clip: 'jog', x: -120, z: 130, rotY: Math.PI * 0.5 },
        { path: POLY_CHARACTERS.gymMember, clip: 'jog', x: -160, z: 130, rotY: -Math.PI * 0.5 },
        // Marshals (referee)
        { path: POLY_CHARACTERS.referee, clip: 'wave', x: -11.3, z: 44.5, rotY: Math.PI * 0.5 },
        { path: POLY_CHARACTERS.referee, clip: 'idle', x: -304, z: -6, rotY: Math.PI * 0.5 },
        // Visitors at Kopdes, Dapur MBG, RSUD & Warung
        { path: POLY_CHARACTERS.suburbanMom, clip: 'talk', x: -22, z: -94, rotY: -Math.PI * 0.5 },
        { path: POLY_CHARACTERS.studentF, clip: 'drink', x: 22, z: -94, rotY: Math.PI * 0.5 },
        { path: POLY_CHARACTERS.femaleTraveller, clip: 'eat', x: 245, z: 118, rotY: Math.PI * 0.5 },
        { path: POLY_CHARACTERS.maleTraveller, clip: 'drink', x: 65, z: 238, rotY: 0 },
        { path: POLY_CHARACTERS.studentF, clip: 'talk', x: -195, z: -257, rotY: Math.PI },
        { path: POLY_CHARACTERS.suburbanMom, clip: 'eat', x: -18, z: 195, rotY: -Math.PI * 0.5 },
        { path: POLY_CHARACTERS.maleTraveller, clip: 'eat', x: 245, z: -18, rotY: Math.PI * 0.5 },
        { path: POLY_CHARACTERS.femaleTraveller, clip: 'relaxed', x: -20, z: 24, rotY: Math.PI * 0.25 },
      ];

    for (const cp of charPlacements) {
      void loadPolyAsset(cp.path)
        .then((tpl) => {
          const char = instantiatePolyCharacter(tpl, cp.clip, 1.0, 1.0);
          const cy = this.getNpcGroundY(cp.x, cp.z);
          char.group.position.set(cp.x, cy, cp.z);
          char.group.rotation.y = cp.rotY;
          this.group.add(char.group);
          this.polyActors.push({
            group: char.group,
            mixer: char.mixer,
            x: cp.x,
            z: cp.z,
            accum: Math.random() * 0.05,
            baseY: cy,
            baseRotY: cp.rotY,
            knock: createNpcKnockdown(),
          });
        })
        .catch(() => { });
    }
  }

  private buildStaticCrowds(): void {
    const openHubs: Array<[number, number]> = [
      [-115, 105],
      [-165, 105],
      [-115, 155],
      [-165, 155],
      [-140, 82],
      [-70, 347],
      [70, 347],
      [190, 347],
      [-222, 92],
    ];
    const clips = ['talk', 'drink', 'eat', 'relaxed', 'idle'];
    let idx = 0;

    // 2 PolyMolly visitors in front of each shop patio
    for (let s = 0; s < this.shopFronts.length; s++) {
      const sf = this.shopFronts[s];
      const sideX = -sf.fz;
      const sideZ = sf.fx;
      for (let k = 0; k < 2; k++) {
        const fwdDist = 6.5 + k * 1.3;
        const latOff = k === 0 ? -1.4 : 1.4;
        const cx = sf.x + sf.fx * fwdDist + sideX * latOff;
        const cz = sf.z + sf.fz * fwdDist + sideZ * latOff;
        const yaw = Math.atan2(-sf.fx, -sf.fz);
        const charPath = ALL_POLY_CHARACTER_PATHS[idx % ALL_POLY_CHARACTER_PATHS.length];
        const clip = clips[idx % clips.length];
        idx++;
        void loadPolyAsset(charPath)
          .then((tpl) => {
            const ch = instantiatePolyCharacter(tpl, clip, 0.96, 1.0);
            const py = this.getNpcGroundY(cx, cz);
            ch.group.position.set(cx, py, cz);
            ch.group.rotation.y = yaw;
            this.group.add(ch.group);
            this.polyActors.push({
              group: ch.group,
              mixer: ch.mixer,
              x: cx,
              z: cz,
              accum: Math.random() * 0.05,
              baseY: py,
              baseRotY: yaw,
              knock: createNpcKnockdown(),
            });
          })
          .catch(() => { });
      }
    }

    // Open hub visitors (Alun-Alun, Kalimalang & Masjid plaza)
    for (let j = 0; j < 10; j++) {
      const [hx, hz] = openHubs[j % openHubs.length];
      const ang = (j * 1.9) % (Math.PI * 2);
      const r = 2.6 + (j % 3) * 1.0;
      const cx = hx + Math.cos(ang) * r;
      const cz = hz + Math.sin(ang) * r;
      const yaw = ang + Math.PI;
      const charPath = ALL_POLY_CHARACTER_PATHS[idx % ALL_POLY_CHARACTER_PATHS.length];
      const clip = clips[idx % clips.length];
      idx++;
      void loadPolyAsset(charPath)
        .then((tpl) => {
          const ch = instantiatePolyCharacter(tpl, clip, 0.96, 1.0);
          const py = this.getNpcGroundY(cx, cz);
          ch.group.position.set(cx, py, cz);
          ch.group.rotation.y = yaw;
          this.group.add(ch.group);
          this.polyActors.push({
            group: ch.group,
            mixer: ch.mixer,
            x: cx,
            z: cz,
            accum: Math.random() * 0.05,
            baseY: py,
            baseRotY: yaw,
            knock: createNpcKnockdown(),
          });
        })
        .catch(() => { });
    }
  }

  private buildPedWaypointGraph(): void {
    this.pedNodes.length = 0;
    const addNode = (x: number, z: number, isPlaza = false): number => {
      const idx = this.pedNodes.length;
      this.pedNodes.push({ x, z, neighbors: [], isPlaza });
      return idx;
    };
    const connect = (a: number, b: number): void => {
      if (a === b) return;
      if (!this.pedNodes[a].neighbors.includes(b)) this.pedNodes[a].neighbors.push(b);
      if (!this.pedNodes[b].neighbors.includes(a)) this.pedNodes[b].neighbors.push(a);
    };
    const linkChain = (ids: number[], closed = false): void => {
      for (let i = 0; i < ids.length - 1; i++) connect(ids[i], ids[i + 1]);
      if (closed && ids.length > 2) connect(ids[ids.length - 1], ids[0]);
    };

    // Main sidewalk intersection corner nodes (road half-width 8m, sidewalk center +/-10.1m)
    // West x: -290.1 / -269.9, Center x: -10.1 / 10.1, East x: 269.9 / 290.1
    // North z: -290.1 / -269.9, Mid z: -10.1 / 10.1, South z: 249.9 / 270.1
    const nwOut = addNode(-290.1, -290.1);
    const nwIn = addNode(-269.9, -269.9);
    const nwNE = addNode(-269.9, -290.1);
    const nwSW = addNode(-290.1, -269.9);
    connect(nwOut, nwNE);
    connect(nwOut, nwSW);
    connect(nwIn, nwNE);
    connect(nwIn, nwSW);

    const mwW = addNode(-290.1, -10.1);
    const mwE = addNode(-269.9, -10.1);
    const mwSW = addNode(-290.1, 10.1);
    const mwSE = addNode(-269.9, 10.1);
    connect(mwW, mwE);
    connect(mwSW, mwSE);
    connect(mwW, mwSW);
    connect(mwE, mwSE);

    const swNW = addNode(-290.1, 249.9);
    const swNE = addNode(-269.9, 249.9);
    const swSW = addNode(-290.1, 270.1);
    const swSE = addNode(-269.9, 270.1);
    connect(swNW, swNE);
    connect(swSW, swSE);
    connect(swNW, swSW);
    connect(swNE, swSE);

    const mcNW = addNode(-10.1, -10.1);
    const mcNE = addNode(10.1, -10.1);
    const mcSW = addNode(-10.1, 10.1);
    const mcSE = addNode(10.1, 10.1);
    connect(mcNW, mcNE);
    connect(mcSW, mcSE);
    connect(mcNW, mcSW);
    connect(mcNE, mcSE);

    const scNW = addNode(-10.1, 249.9);
    const scNE = addNode(10.1, 249.9);
    const scSW = addNode(-10.1, 270.1);
    const scSE = addNode(10.1, 270.1);
    connect(scNW, scNE);
    connect(scSW, scSE);
    connect(scNW, scSW);
    connect(scNE, scSE);

    const neNW = addNode(269.9, -290.1);
    const neNE = addNode(290.1, -290.1);
    const neSW = addNode(269.9, -269.9);
    const neSE = addNode(290.1, -269.9);
    connect(neNW, neNE);
    connect(neSW, neSE);
    connect(neNW, neSW);
    connect(neNE, neSE);

    const meNW = addNode(269.9, -10.1);
    const meNE = addNode(290.1, -10.1);
    const meSW = addNode(269.9, 10.1);
    const meSE = addNode(290.1, 10.1);
    connect(meNW, meNE);
    connect(meSW, meSE);
    connect(meNW, meSW);
    connect(meNE, meSE);

    const seNW = addNode(269.9, 249.9);
    const seNE = addNode(290.1, 249.9);
    const seSW = addNode(269.9, 270.1);
    const seSE = addNode(290.1, 270.1);
    connect(seNW, seNE);
    connect(seSW, seSE);
    connect(seNW, seSW);
    connect(seNE, seSE);

    // Bundaran Piramida perimeter ring (center 0,-280, radius 47.2m) + N/S/E/W junctions
    const bWestN = addNode(-47.2, -290.1);
    const bWest = addNode(-47.2, -280.0);
    const bWestS = addNode(-47.2, -269.9);
    const bNW = addNode(-33.4, -313.4);
    const bNorth = addNode(0.0, -327.2);
    const bNE = addNode(33.4, -313.4);
    const bEastN = addNode(47.2, -290.1);
    const bEast = addNode(47.2, -280.0);
    const bEastS = addNode(47.2, -269.9);
    const bSE = addNode(33.4, -246.6);
    const bAYEast = addNode(10.1, -234.5);
    const bAYWest = addNode(-10.1, -234.5);
    const bSW = addNode(-33.4, -246.6);
    linkChain([bWest, bNW, bNorth, bNE, bEast, bSE, bAYEast, bAYWest, bSW], true);
    connect(bWestN, bWest);
    connect(bWestS, bWest);
    connect(bEastN, bEast);
    connect(bEastS, bEast);
    connect(bAYEast, bAYWest);

    // Alun-Alun M. Hasibuan 4 Park Entrances spliced into adjacent city sidewalks
    const alunN = addNode(-140, 10.1);
    const alunS = addNode(-140, 249.9);
    const alunW = addNode(-269.9, 130);
    const alunE = addNode(-10.1, 130);

    // Straight N/S sidewalk runs
    connect(nwSW, mwW);
    connect(nwIn, mwE);
    connect(mwSW, swNW);
    linkChain([mwSE, alunW, swNE]);

    connect(bAYWest, mcNW);
    connect(bAYEast, mcNE);
    linkChain([mcSW, alunE, scNW]);
    connect(mcSE, scNE);

    connect(neSW, meNW);
    connect(neSE, meNE);
    connect(meSW, seNW);
    connect(meSE, seNE);

    // Straight E/W sidewalk runs
    connect(nwNE, bWestN);
    connect(nwIn, bWestS);
    connect(bEastN, neNW);
    connect(bEastS, neSW);

    connect(mwE, mcNW);
    connect(mwSE, alunN);
    connect(alunN, mcSW);
    connect(mcNE, meNW);
    connect(mcSE, meSW);

    connect(swNE, alunS);
    connect(alunS, scNW);
    connect(swSE, scSW);
    connect(scNE, seNW);
    connect(scSE, seSW);

    // Alun-Alun Central Plaza Ring (radius 19m around (-140, 130), clears central fountain r=5.5m)
    const pN = addNode(-140, 111, true);
    const pNE = addNode(-126.5, 116.5, true);
    const pE = addNode(-121, 130, true);
    const pSE = addNode(-126.5, 143.5, true);
    const pS = addNode(-140, 149, true);
    const pSW = addNode(-153.5, 143.5, true);
    const pW = addNode(-159, 130, true);
    const pNW = addNode(-153.5, 116.5, true);
    linkChain([pN, pNE, pE, pSE, pS, pSW, pW, pNW], true);
    connect(alunN, pN);
    connect(alunS, pS);
    connect(alunW, pW);
    connect(alunE, pE);

    // Kalimalang Bridge Deck Edges (strictly inside +/-7.0m bridge width) & Waterfront Boardwalk (z = 342)
    const brWN = addNode(-5.6, 271.5);
    const brWM = addNode(-5.6, 305.0);
    const brWS = addNode(-5.6, 338.5);
    const brEN = addNode(5.6, 271.5);
    const brEM = addNode(5.6, 305.0);
    const brES = addNode(5.6, 338.5);
    const wfW250 = addNode(-250, 342);
    const wfW170 = addNode(-170, 342);
    const wfW90 = addNode(-90, 342, true);
    const wfWC = addNode(-10.1, 342);
    const wfEC = addNode(10.1, 342);
    const wfE90 = addNode(90, 342, true);
    const wfE170 = addNode(170, 342);
    const wfE250 = addNode(250, 342);
    linkChain([wfW250, wfW170, wfW90, wfWC, wfEC, wfE90, wfE170, wfE250]);
    linkChain([scSW, brWN, brWM, brWS, wfWC]);
    linkChain([scSE, brEN, brEM, brES, wfEC]);
  }

  private initPedestrians(count: number): void {
    const edges: Array<[number, number]> = [];
    for (let i = 0; i < this.pedNodes.length; i++) {
      for (const nb of this.pedNodes[i].neighbors) {
        if (i < nb) edges.push([i, nb]);
      }
    }
    if (edges.length === 0) return;

    for (let i = 0; i < count; i++) {
      const [a, b] = edges[(i * 7 + 3) % edges.length];
      const reverse = i % 2 === 1;
      const fromNode = reverse ? b : a;
      const toNode = reverse ? a : b;
      const na = this.pedNodes[fromNode];
      const nb = this.pedNodes[toNode];
      const u = 0.15 + ((i * 0.37) % 0.7);
      const x = THREE.MathUtils.lerp(na.x, nb.x, u);
      const z = THREE.MathUtils.lerp(na.z, nb.z, u);
      const yaw = Math.atan2(nb.x - na.x, nb.z - na.z);
      const isJogger = i % 10 < 3;
      const clipName = isJogger ? 'jog' : 'walk';

      const ped: FreeRoamPed = {
        x,
        z,
        yaw,
        fromNode,
        toNode,
        lateralOffset: (((i * 19) % 11) - 5) * 0.16,
        dodgeX: 0,
        dodgeZ: 0,
        dodgeTimer: 0,
        pauseTimer: 0,
        speed: isJogger ? 2.6 + (i % 4) * 0.22 : 1.35 + (i % 5) * 0.15,
        isJogger,
        phase: i * 1.1,
        activeClip: clipName,
        accum: Math.random() * 0.05,
        knock: createNpcKnockdown(),
      };
      this.peds.push(ped);
      const charPath = ALL_POLY_CHARACTER_PATHS[i % ALL_POLY_CHARACTER_PATHS.length];
      void loadPolyAsset(charPath)
        .then((tpl) => {
          const ch = instantiatePolyCharacter(tpl, clipName, 0.96, isJogger ? 1.15 : 1.0);
          ch.group.position.set(ped.x, this.getNpcGroundY(ped.x, ped.z), ped.z);
          ch.group.rotation.y = ped.yaw;
          this.group.add(ch.group);
          ped.group = ch.group;
          ped.mixer = ch.mixer;
          ped.play = ch.play;
        })
        .catch(() => { });
    }
  }

  setWeather(mode: WeatherMode): void {
    const wet = mode === 'gerimis';
    for (const m of this.roadMats) {
      m.roughness = wet ? 0.24 : 0.86;
      m.color.set(wet ? '#9aa6b5' : '#ffffff');
    }
  }

  resetSpots(): void {
    for (const sp of this.spots) {
      sp.discovered = false;
      (sp.ringMesh.material as THREE.MeshBasicMaterial).color.setHex(0xfacc15);
      (sp.beamMesh.material as THREE.MeshBasicMaterial).color.setHex(0xfacc15);
      (sp.beamMesh.material as THREE.MeshBasicMaterial).opacity = 0.22;
    }
  }

  markSpotDiscovered(spot: FreeRoamSpot): void {
    spot.discovered = true;
    (spot.ringMesh.material as THREE.MeshBasicMaterial).color.setHex(0x22c55e);
    (spot.beamMesh.material as THREE.MeshBasicMaterial).color.setHex(0x22c55e);
    (spot.beamMesh.material as THREE.MeshBasicMaterial).opacity = 0.08;
  }

  resetDynamicState(): void {
    for (const v of this.vehicles) {
      v.dodgeOffset = 0;
      v.latShift = 0;
      v.dodgeTimer = 0;
      v.hitCooldown = 0;
      v.closeCallCooldown = 0;
      v.speed = v.baseSpeed;
    }
    for (const r of this.ramps) r.cooldown = 0;
    for (const gb of this.gangBumps) gb.cooldown = 0;
    for (const c of this.gangCats) c.cooldown = 0;
    for (const ph of this.photographers) {
      ph.cooldown = 0;
      ph.flashTimer = 0;
      ph.flashMesh.visible = false;
    }
    for (const lg of this.forestLogs) lg.cooldown = 0;
    for (const w of this.wildlife) {
      w.cooldown = 0;
      w.scatterTimer = 0;
    }
    for (const eg of this.easterEggs) {
      eg.cooldown = 0;
      eg.alertTimer = 0;
      eg.discovered = false;
    }
  }

  ringBell(
    px: number,
    pz: number,
    playerOnFlyover = false
  ): { reacted: number; telolet: boolean } {
    let reacted = 0;
    let telolet = false;
    for (const v of this.vehicles) {
      if (v.loopS !== undefined) {
        const vx = v.worldX ?? 0;
        const vz = v.worldZ ?? 0;
        if (Math.hypot(vx - px, vz - pz) < 36) {
          if (v.variant === 'transpatriot' || v.variant === 'truk') telolet = true;
          v.dodgeOffset = 1.6;
          v.dodgeTimer = 2.4;
          if (v.ngetem) v.ngetemTimer = 0;
          reacted++;
        }
        continue;
      }
      const vOnFly = Math.abs(v.fixedCoord - FLYOVER_X) < 10 && v.axis === 'z';
      if (vOnFly !== playerOnFlyover) continue;
      const vLat = v.fixedCoord + v.latShift;
      const vx = v.axis === 'x' ? v.pos : vLat;
      const vz = v.axis === 'z' ? v.pos : vLat;
      if (Math.hypot(vx - px, vz - pz) < 36) {
        if (v.variant === 'transpatriot' || v.variant === 'truk') {
          telolet = true;
        }
        const pLat = v.axis === 'z' ? px : pz;
        const away = vLat >= pLat ? 1 : -1;
        v.dodgeOffset = away * 2.2;
        v.dodgeTimer = 2.4;
        if (v.ngetem) v.ngetemTimer = 0;
        reacted++;
      }
    }
    for (const b of this.cityBuses) {
      if (Math.hypot(b.x - px, b.z - pz) < 40) {
        telolet = true;
        reacted++;
      }
    }
    for (const po of this.pakOgahList) {
      if (Math.hypot(po.x - px, po.z - pz) < 28) {
        po.waveTimer = 3.0;
        reacted++;
      }
    }
    for (const p of this.peds) {
      const dx = p.x - px;
      const dz = p.z - pz;
      const dist = Math.hypot(dx, dz);
      if (dist < 28) {
        const nx = dist > 0.05 ? dx / dist : 1;
        const nz = dist > 0.05 ? dz / dist : 0;
        p.dodgeX = nx * 1.45;
        p.dodgeZ = nz * 1.45;
        p.dodgeTimer = 2.2;
        p.pauseTimer = 0;
        reacted++;
      }
    }
    for (const w of this.wildlife) {
      if (Math.hypot(w.x - px, w.z - pz) < 26) {
        w.scatterTimer = 2.5;
        reacted++;
      }
    }
    for (const eg of this.easterEggs) {
      if (Math.hypot(eg.x - px, eg.z - pz) < 30) {
        eg.alertTimer = 4.0;
        reacted++;
      }
    }
    for (const rp of this.roamingPleton) {
      if (Math.hypot(rp.x - px, rp.z - pz) < 22) {
        rp.waveTimer = 1.6;
        reacted++;
      }
    }
    return { reacted, telolet };
  }

  private getIntersectionSignal(ix: number, iz: number, axis: 'x' | 'z', elapsed: number): 'green' | 'yellow' | 'red' {
    const phaseOffset = (Math.abs(ix) + Math.abs(iz)) * 0.013;
    const cycle = (elapsed + phaseOffset) % 14.0;
    if (axis === 'z') {
      if (cycle < 6.0) return 'green';
      if (cycle < 7.2) return 'yellow';
      return 'red';
    }
    if (cycle < 7.2) return 'red';
    if (cycle < 13.0) return 'green';
    return 'yellow';
  }

  knockdownNearbyNpcs(
    px: number,
    pz: number,
    playerYaw: number,
    playerSpeed: number,
    hopY: number,
    onFlyover: boolean
  ): boolean {
    if (onFlyover || hopY > 1.15 || Math.abs(playerSpeed) < 0.8) return false;
    const hitSq = 0.92 * 0.92;
    const fwdX = Math.sin(playerYaw);
    const fwdZ = Math.cos(playerYaw);
    let hit = false;

    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      if (!p.group || !p.group.visible || p.knock.state !== 'none' || p.knock.cooldown > 0) continue;
      const dx = p.x - px;
      const dz = p.z - pz;
      if (dx * dx + dz * dz < hitSq) {
        triggerNpcKnockdown(p.knock, dx + fwdX * 0.55, dz + fwdZ * 0.55);
        hit = true;
      }
    }

    for (let i = 0; i < this.polyActors.length; i++) {
      const actor = this.polyActors[i];
      if (!actor.group.visible || actor.knock.state !== 'none' || actor.knock.cooldown > 0) continue;
      const dx = actor.x - px;
      const dz = actor.z - pz;
      if (dx * dx + dz * dz < hitSq) {
        triggerNpcKnockdown(actor.knock, dx + fwdX * 0.55, dz + fwdZ * 0.55);
        hit = true;
      }
    }

    for (let i = 0; i < this.pakOgahList.length; i++) {
      const po = this.pakOgahList[i];
      if (!po.group || !po.group.visible || po.knock.state !== 'none' || po.knock.cooldown > 0) continue;
      const dx = po.x - px;
      const dz = po.z - pz;
      if (dx * dx + dz * dz < hitSq) {
        triggerNpcKnockdown(po.knock, dx + fwdX * 0.55, dz + fwdZ * 0.55);
        hit = true;
      }
    }

    return hit;
  }

  update(
    dt: number,
    elapsed: number,
    viewX = 0,
    viewZ = 0,
    cullDist = 120,
    excludePos?: THREE.Vector3,
    onTrafficHorn?: () => void,
    hideNearPos?: THREE.Vector3
  ): void {
    if (this.trafficHornCooldown > 0) this.trafficHornCooldown = Math.max(0, this.trafficHornCooldown - dt);
    for (const wm of this.waterMats) {
      wm.uniforms.uTime.value = elapsed;
    }
    const cullSq = cullDist * cullDist;
    const npcShowDist = Math.max(cullDist * 1.65, 200);
    const npcShowSq = npcShowDist * npcShowDist;
    const npcHideSq = (npcShowDist + 22) * (npcShowDist + 22);
    const midSq = 55 * 55;

    // Color-Kinetic Pyramid LEDs
    for (let k = 0; k < this.pyramidLedMats.length; k++) {
      const hue = (elapsed * 0.12 + k * 0.08) % 1;
      this.pyramidLedMats[k].color.setHSL(hue, 0.85, 0.58);
    }

    // Animated Traffic Lights (synchronized N/S vs E/W)
    for (const tl of this.trafficLights) {
      const sig = this.getIntersectionSignal(tl.x, tl.z, tl.axis, elapsed);
      tl.gMat.color.setHex(sig === 'green' ? 0x22c55e : 0x112a1a);
      tl.yMat.color.setHex(sig === 'yellow' ? 0xfacc15 : 0x332908);
      tl.rMat.color.setHex(sig === 'red' ? 0xef4444 : 0x381010);
    }

    // Elevated LRT Jabodebek trains
    for (const tr of this.lrtTrains) {
      tr.x += tr.dir * tr.speed * dt;
      if (tr.x > 640) tr.x = -640;
      if (tr.x < -640) tr.x = 640;
      tr.group.position.x = tr.x;
    }

    // Sate Madura grill smoke puffs
    for (const sp of this.smokePuffs) {
      const cyc = (elapsed * 0.55 + sp.phase) % 1;
      sp.mesh.position.set(
        sp.baseX + Math.sin(elapsed * 2.5 + sp.phase) * 0.25,
        sp.baseY + cyc * 2.6,
        sp.baseZ + Math.cos(elapsed * 2.1 + sp.phase) * 0.2
      );
      sp.mesh.scale.setScalar(0.6 + cyc * 1.4);
    }

    // Pak Ogah waving at U-Turns (distance culled & throttled)
    for (const po of this.pakOgahList) {
      if (po.waveTimer > 0) po.waveTimer = Math.max(0, po.waveTimer - dt);
      const knocked = stepNpcKnockdown(po.knock, dt);
      const dx = po.x - viewX;
      const dz = po.z - viewZ;
      const dSq = dx * dx + dz * dz;
      const nearEx =
        hideNearPos !== undefined &&
        (po.x - hideNearPos.x) * (po.x - hideNearPos.x) +
          (po.z - hideNearPos.z) * (po.z - hideNearPos.z) <
          72.25;
      const wasVis = po.group ? po.group.visible : false;
      const vis = !nearEx && (wasVis ? dSq <= npcHideSq : dSq <= npcShowSq);
      if (po.group) {
        po.group.visible = vis;
        if (vis) {
          if (po.baseY === undefined) po.baseY = po.group.position.y;
          if (po.baseRotY === undefined) po.baseRotY = po.group.rotation.y;
          po.group.position.set(po.x + po.knock.offsetX, po.baseY + po.knock.yOffset, po.z + po.knock.offsetZ);
          po.group.rotation.order = 'YXZ';
          if (knocked) {
            po.group.rotation.y = Math.atan2(po.knock.dirX, po.knock.dirZ);
            po.group.rotation.x = po.knock.fallAngle;
            po.group.rotation.z = 0;
          } else {
            po.group.rotation.y = po.baseRotY;
            po.group.rotation.x = 0;
            po.group.rotation.z = 0;
          }
        }
      }
      if (vis && po.mixer && po.knock.state !== 'falling' && po.knock.state !== 'down') {
        const rate = po.knock.state === 'getting_up' ? 0.5 : po.waveTimer > 0 ? 2.2 : 1.0;
        if (dSq > midSq) {
          po.accum += dt * rate;
          if (po.accum >= 0.05) {
            po.mixer.update(po.accum);
            po.accum = 0;
          }
        } else {
          po.mixer.update(dt * rate);
        }
      }
    }

    // Senam Aerobik CFD Alun-Alun (distance culled & throttled)
    if (this.cfdGroup && this.cfdGroup.visible) {
      const cdx = -140 - viewX;
      const cdz = 156 - viewZ;
      const cdSq = cdx * cdx + cdz * cdz;
      const cfdCull = cullDist + 35;
      if (cdSq <= cfdCull * cfdCull) {
        if (cdSq > midSq) {
          this.cfdAccum += dt;
          if (this.cfdAccum >= 0.05) {
            for (const m of this.cfdMixers) m.update(this.cfdAccum);
            this.cfdAccum = 0;
          }
        } else {
          for (const m of this.cfdMixers) m.update(dt);
        }
      }
    }

    // Kalimalang Anglers (bobber, ripple, subtle rod tug)
    for (const a of this.anglers) {
      const nibble = Math.max(0, Math.sin(elapsed * 0.7 + a.phase) - 0.82) * 5.5;
      a.rodPivot.rotation.x = Math.sin(elapsed * 2.4 + a.phase) * 0.04 + nibble * 0.08 * Math.sin(elapsed * 16);
      a.bobber.position.y = -0.55 + Math.sin(elapsed * 2.8 + a.phase) * 0.035 - nibble * 0.05;
      const rScale = 0.7 + 0.6 * ((elapsed * 0.75 + a.phase) % 1);
      a.ripple.scale.set(rScale, 1, rScale);
    }

    for (const actor of this.polyActors) {
      const knocked = stepNpcKnockdown(actor.knock, dt);
      const dx = actor.x - viewX;
      const dz = actor.z - viewZ;
      const dSq = dx * dx + dz * dz;
      const nearEx =
        hideNearPos !== undefined &&
        (actor.x - hideNearPos.x) * (actor.x - hideNearPos.x) +
          (actor.z - hideNearPos.z) * (actor.z - hideNearPos.z) <
          72.25;
      const vis = !nearEx && (actor.group.visible ? dSq <= npcHideSq : dSq <= npcShowSq);
      if (!vis) {
        actor.group.visible = false;
        continue;
      }
      actor.group.visible = true;
      if (actor.baseY === undefined) actor.baseY = actor.group.position.y;
      if (actor.baseRotY === undefined) actor.baseRotY = actor.group.rotation.y;
      actor.group.position.set(
        actor.x + actor.knock.offsetX,
        actor.baseY + actor.knock.yOffset,
        actor.z + actor.knock.offsetZ
      );
      actor.group.rotation.order = 'YXZ';
      if (knocked) {
        actor.group.rotation.y = Math.atan2(actor.knock.dirX, actor.knock.dirZ);
        actor.group.rotation.x = actor.knock.fallAngle;
        actor.group.rotation.z = 0;
      } else {
        actor.group.rotation.y = actor.baseRotY;
        actor.group.rotation.x = 0;
        actor.group.rotation.z = 0;
      }
      if (actor.knock.state !== 'falling' && actor.knock.state !== 'down') {
        const rate = actor.knock.state === 'getting_up' ? 0.5 : 1.0;
        if (dSq > midSq) {
          actor.accum += dt * rate;
          if (actor.accum >= 0.05) {
            actor.mixer.update(actor.accum);
            actor.accum = 0;
          }
        } else {
          actor.mixer.update(dt * rate);
        }
      }
    }

    // Moving Kalimalang Watercraft (Speed Boats, Banana Boat, Kapal Wisata)
    for (const wc of this.watercrafts) {
      wc.x += wc.dir * wc.speed * dt;
      if (wc.x > 415) wc.x = -415;
      if (wc.x < -415) wc.x = 415;

      const swayZ = Math.sin(elapsed * (wc.isFast ? 0.9 : 0.45) + wc.phase) * (wc.isFast ? 0.75 : 0.35);
      wc.group.position.set(
        wc.x,
        -0.16 + Math.sin(elapsed * (wc.isFast ? 4.2 : 2.0) + wc.phase) * 0.05,
        wc.baseZ + swayZ
      );
      wc.group.rotation.y = wc.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
      wc.group.rotation.x = -(wc.isFast ? 0.045 : 0.015) - Math.sin(elapsed * 3.4 + wc.phase) * 0.02;
      wc.group.rotation.z = Math.cos(elapsed * 2.5 + wc.phase) * 0.035;

      if (wc.banana) {
        wc.banana.position.x = Math.sin(elapsed * 2.1 + wc.phase) * 1.15;
        wc.banana.position.y = Math.abs(Math.sin(elapsed * 4.6 + wc.phase)) * 0.09;
        wc.banana.rotation.z = Math.cos(elapsed * 2.1 + wc.phase) * 0.18;
      }
    }

    for (const sp of this.spots) {
      sp.ringMesh.rotation.z = elapsed * 1.4;
      const baseY = sp.minY
        ? getFlyoverHeight(sp.z)
        : isInForest(sp.x, sp.z)
          ? getForestTerrainY(sp.x, sp.z)
          : sp.z > 272 && sp.z < 338
            ? getBridgeHeight(sp.z)
            : 0;
      sp.ringMesh.position.y = baseY + 1.4 + Math.sin(elapsed * 2.2 + sp.id) * 0.25;
    }

    for (const r of this.ramps) {
      if (r.cooldown > 0) r.cooldown = Math.max(0, r.cooldown - dt);
    }

    for (const v of this.vehicles) {
      if (v.hitCooldown > 0) v.hitCooldown = Math.max(0, v.hitCooldown - dt);
      if (v.closeCallCooldown > 0) v.closeCallCooldown = Math.max(0, v.closeCallCooldown - dt);
      if (v.dodgeTimer > 0) {
        v.dodgeTimer = Math.max(0, v.dodgeTimer - dt);
        if (v.dodgeTimer === 0) v.dodgeOffset = 0;
      }

      let isAngkotStopped = false;
      let desiredSpeed = v.baseSpeed;
      if (v.ngetem) {
        v.ngetemTimer = (v.ngetemTimer + dt) % 14.0;
        if (v.ngetemTimer > 9.0 && v.dodgeTimer <= 0) {
          isAngkotStopped = true;
          desiredSpeed = 0.28;
        }
      }

      let emakSwerve = 0;
      let emakFakeRight = false;
      let emakSignaling = false;
      if (v.variant === 'emak') {
        v.ngetemTimer = (v.ngetemTimer + dt) % 11.0;
        emakFakeRight = v.id % 2 === 0;
        if (v.ngetemTimer >= 5.0 && v.ngetemTimer < 10.2) {
          emakSignaling = true;
        }
        if (v.ngetemTimer >= 7.2 && v.ngetemTimer < 10.2 && v.dodgeTimer <= 0) {
          // Physical LEFT in +Z-forward local space is +X; map to world lateral sign
          const leftWorldSign = v.axis === 'z' ? v.dir : -v.dir;
          emakSwerve = (emakFakeRight ? 1 : -1) * leftWorldSign * 2.4;
        }
      }

      if (v.loopS !== undefined && this.cityBusTotalLen > 0) {
        const curPose = this.sampleCityBusRoute(v.loopS);
        if (excludePos && excludePos.y < 2.5 && desiredSpeed > 0.5) {
          const dx = excludePos.x - curPose.x;
          const dz = excludePos.z - curPose.z;
          const sinY = Math.sin(curPose.yaw);
          const cosY = Math.cos(curPose.yaw);
          const fwdDist = dx * sinY + dz * cosY;
          const sideDist = Math.abs(dx * cosY - dz * sinY);
          if (fwdDist > v.halfL && fwdDist < v.halfL + 6.5 && sideDist < v.halfW + 1.1) {
            desiredSpeed = 0;
            if (this.trafficHornCooldown <= 0) {
              this.trafficHornCooldown = 3.5;
              onTrafficHorn?.();
            }
          }
        }
        v.speed += (desiredSpeed - v.speed) * Math.min(1, 3.0 * dt);
        v.loopS = (v.loopS + v.speed * dt) % this.cityBusTotalLen;
        v.wheelAngle += (v.speed / 0.3) * dt;
        const pose = this.sampleCityBusRoute(v.loopS);
        v.latShift += (v.dodgeOffset - v.latShift) * Math.min(1, 5.0 * dt);
        const latShift = v.latShift;
        const wx = pose.x + Math.cos(pose.yaw) * latShift;
        const wz = pose.z - Math.sin(pose.yaw) * latShift;
        v.worldX = wx;
        v.worldZ = wz;
        v.yaw = pose.yaw;
        v.group.position.set(wx, 0.05, wz);
        v.group.rotation.y = pose.yaw;
        for (const w of v.wheels) w.rotation.x = v.wheelAngle;
        if (v.blinkers && v.blinkers.length > 0) {
          const blinkOn = isAngkotStopped && Math.sin(elapsed * 14) > 0;
          for (const b of v.blinkers) b.visible = blinkOn;
        }
        continue;
      }

      const onFly = Math.abs(v.fixedCoord - FLYOVER_X) < 10 && v.axis === 'z';
      if (!onFly && desiredSpeed > 0.5) {
        const stopCoords = v.axis === 'z' ? [0, 260] : [-280, 0, 280];
        for (const sc of stopCoords) {
          const distAhead = (sc - v.pos) * v.dir;
          if (distAhead > 12.5 && distAhead < 25.0) {
            const ix = v.axis === 'z' ? Math.round(v.fixedCoord / 280) * 280 : sc;
            const iz = v.axis === 'z' ? sc : Math.abs(v.fixedCoord - 260) < 20 ? 260 : 0;
            const sig = this.getIntersectionSignal(ix, iz, v.axis, elapsed);
            if (sig !== 'green') {
              desiredSpeed = 0;
              break;
            }
          }
        }
      }

      if (desiredSpeed > 0.5) {
        for (const other of this.vehicles) {
          if (other.id === v.id || other.axis !== v.axis || other.dir !== v.dir) continue;
          if (Math.abs(other.fixedCoord - v.fixedCoord) > 2.2) continue;
          const distAhead = (other.pos - v.pos) * v.dir;
          if (distAhead > 0 && distAhead < v.halfL + other.halfL + 5.5) {
            desiredSpeed = Math.min(desiredSpeed, Math.max(0, other.speed * 0.8));
            break;
          }
        }
      }

      if (
        excludePos &&
        desiredSpeed > 0.5 &&
        (onFly ? excludePos.y >= 2.0 && Math.abs(excludePos.x - FLYOVER_X) < 7.0 : excludePos.y < 2.5)
      ) {
        const pxAxis = v.axis === 'x' ? excludePos.x : excludePos.z;
        const pxCross = v.axis === 'x' ? excludePos.z : excludePos.x;
        const distAhead = (pxAxis - v.pos) * v.dir;
        if (distAhead > v.halfL && distAhead < v.halfL + 6.5 && Math.abs(pxCross - (v.fixedCoord + v.latShift)) < v.halfW + 1.1) {
          desiredSpeed = 0;
          if (this.trafficHornCooldown <= 0) {
            this.trafficHornCooldown = 3.5;
            onTrafficHorn?.();
          }
        }
      }

      v.speed += (desiredSpeed - v.speed) * Math.min(1, 3.0 * dt);
      v.pos += v.dir * v.speed * dt;
      if (v.pos > v.maxPos) v.pos = v.minPos;
      if (v.pos < v.minPos) v.pos = v.maxPos;
      v.wheelAngle += (v.speed / 0.3) * dt;

      const vy = onFly ? getFlyoverHeight(v.pos) + 0.06 : 0.05;
      const latShift = v.dodgeOffset + emakSwerve;
      v.latShift = latShift;
      const wx = v.axis === 'x' ? v.pos : v.fixedCoord + latShift;
      const wz = v.axis === 'z' ? v.pos : v.fixedCoord + latShift;
      v.group.position.set(wx, vy, wz);
      const yaw = v.axis === 'x' ? (v.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) : v.dir > 0 ? 0 : Math.PI;
      v.group.rotation.y = yaw;
      for (const w of v.wheels) w.rotation.x = v.wheelAngle;

      if (v.blinkers && v.blinkers.length > 0) {
        const blinkOn = isAngkotStopped && Math.sin(elapsed * 14) > 0;
        for (const b of v.blinkers) b.visible = blinkOn;
      }
      if (v.blinkerL && v.blinkerR) {
        const pulse = emakSignaling && Math.sin(elapsed * 16) > 0;
        v.blinkerL.visible = pulse && !emakFakeRight;
        v.blinkerR.visible = pulse && emakFakeRight;
      }
    }

    this.updateCityBuses(dt, excludePos, onTrafficHorn);

    // Update Gang Harapan Polisi Tidur, Kucing Oren, CFD Photographers & Roaming Peloton
    for (const gb of this.gangBumps) {
      if (gb.cooldown > 0) gb.cooldown = Math.max(0, gb.cooldown - dt);
    }
    for (const cat of this.gangCats) {
      if (cat.cooldown > 0) cat.cooldown = Math.max(0, cat.cooldown - dt);
      cat.z += cat.dir * cat.speed * dt;
      if (cat.z > -137.9) {
        cat.z = -137.9;
        cat.dir = -1;
      } else if (cat.z < -142.1) {
        cat.z = -142.1;
        cat.dir = 1;
      }
      cat.phase += cat.speed * 4.5 * dt;
      cat.group.position.set(cat.x, 0.06 + Math.abs(Math.sin(cat.phase)) * 0.04, cat.z);
      cat.group.rotation.y = cat.dir > 0 ? 0 : Math.PI;
    }
    for (const ph of this.photographers) {
      if (ph.cooldown > 0) ph.cooldown = Math.max(0, ph.cooldown - dt);
      if (ph.flashTimer > 0) {
        ph.flashTimer -= dt;
        ph.flashMesh.visible = ph.flashTimer > 0;
      }
    }
    for (const rp of this.roamingPleton) {
      if (rp.waveTimer && rp.waveTimer > 0) {
        rp.waveTimer = Math.max(0, rp.waveTimer - dt);
        rp.state.celebrating = rp.waveTimer > 0;
      } else {
        rp.state.celebrating = false;
      }
      const loop = this.pelotonLoops[rp.loopIndex];
      if (!loop || loop.totalLen <= 0) continue;
      rp.s = (rp.s + rp.state.speed * dt) % loop.totalLen;
      const sample = this.samplePelotonLoop(loop, rp.s);
      let dYaw = sample.yaw - rp.yaw;
      while (dYaw > Math.PI) dYaw -= Math.PI * 2;
      while (dYaw < -Math.PI) dYaw += Math.PI * 2;
      rp.state.lean = THREE.MathUtils.clamp(dYaw * 2.2, -0.32, 0.32);
      rp.yaw = sample.yaw;
      rp.x = sample.x + Math.cos(sample.yaw) * rp.laneOffset;
      rp.z = sample.z - Math.sin(sample.yaw) * rp.laneOffset;
      rp.state.wheelAngle += (rp.state.speed / 0.42) * dt;
      rp.state.pedalPhase += 7.2 * dt;
      this.dummy.position.set(rp.x, 0.05, rp.z);
      rp.mesh.updateWorld(rp.state, this.dummy.position, rp.yaw, 0);
    }

    // Update Forest Logs & Animated Wildlife
    for (const fl of this.forestLogs) {
      if (fl.cooldown > 0) fl.cooldown = Math.max(0, fl.cooldown - dt);
    }
    for (const w of this.wildlife) {
      if (w.cooldown > 0) w.cooldown = Math.max(0, w.cooldown - dt);
      if (w.scatterTimer > 0) w.scatterTimer = Math.max(0, w.scatterTimer - dt);
      const mult = w.scatterTimer > 0 ? 2.6 : 1.0;
      w.phase += w.speed * mult * dt;
      const ang = w.phase;
      w.x = w.baseX + Math.cos(ang) * w.radius;
      w.z = w.baseZ + Math.sin(ang) * (w.kind === 'buaya' ? 2.5 : w.radius * 0.72);
      const wy = isInForest(w.x, w.z) ? getForestTerrainY(w.x, w.z) : 0.05;
      const yaw = Math.atan2(
        -Math.sin(ang) * w.radius,
        Math.cos(ang) * (w.kind === 'buaya' ? 2.5 : w.radius * 0.72)
      );
      const hop =
        w.kind === 'ayam'
          ? Math.abs(Math.sin(w.phase * 5.2)) * 0.09
          : w.kind === 'kucing' || w.kind === 'anjing'
            ? Math.abs(Math.sin(w.phase * 4.2)) * 0.05
            : 0;
      const dxw = w.x - viewX;
      const dzw = w.z - viewZ;
      const dSqW = dxw * dxw + dzw * dzw;
      const visW = w.group.visible ? dSqW <= npcHideSq : dSqW <= npcShowSq;
      w.group.visible = visW;
      if (visW) {
        w.group.position.set(w.x, wy + hop, w.z);
        w.group.rotation.y = yaw;
        w.group.rotation.z = Math.sin(w.phase * 6) * (w.kind === 'buaya' ? 0.025 : 0.06);
      }
    }

    // Update Forest Easter Eggs (Bigfoot, Pocong, Kuntilanak)
    for (const eg of this.easterEggs) {
      if (eg.cooldown > 0) eg.cooldown = Math.max(0, eg.cooldown - dt);
      if (eg.alertTimer > 0) eg.alertTimer = Math.max(0, eg.alertTimer - dt);
      const alertMult = eg.alertTimer > 0 ? 1.75 : 1.0;
      eg.phase += dt * alertMult;

      if (eg.kind === 'bigfoot') {
        const patrol = Math.sin(eg.phase * 0.45);
        const velSign = Math.cos(eg.phase * 0.45) >= 0 ? 1 : -1;
        eg.x = eg.baseX + Math.sin(eg.phase * 0.22) * 2.2;
        eg.z = eg.baseZ + patrol * 10;
        const wy = getForestTerrainY(eg.x, eg.z);
        eg.group.position.set(eg.x, wy, eg.z);
        eg.group.rotation.y = eg.alertTimer > 0 ? Math.PI * 0.5 : velSign > 0 ? 0 : Math.PI;
        const stride = Math.sin(eg.phase * 3.8) * 0.52;
        if (eg.limbs.length >= 4) {
          if (eg.alertTimer > 0) {
            eg.limbs[0].rotation.x = -2.45 + Math.sin(eg.phase * 10) * 0.35;
            eg.limbs[1].rotation.x = -2.45 - Math.sin(eg.phase * 10) * 0.35;
            eg.limbs[2].rotation.x = 0;
            eg.limbs[3].rotation.x = 0;
          } else {
            eg.limbs[0].rotation.x = stride;
            eg.limbs[1].rotation.x = -stride;
            eg.limbs[2].rotation.x = -stride;
            eg.limbs[3].rotation.x = stride;
          }
        }
      } else if (eg.kind === 'pocong') {
        const hopCycle = eg.phase * 3.8;
        const hop = Math.abs(Math.sin(hopCycle)) * (eg.alertTimer > 0 ? 0.72 : 0.54);
        eg.x = eg.baseX + Math.cos(eg.phase * 0.6) * 3.8;
        eg.z = eg.baseZ + Math.sin(eg.phase * 0.6) * 3.8;
        const wy = getForestTerrainY(eg.x, eg.z);
        eg.group.position.set(eg.x, wy + hop, eg.z);
        eg.group.rotation.y = Math.atan2(-Math.sin(eg.phase * 0.6), Math.cos(eg.phase * 0.6));
        eg.group.rotation.z = Math.sin(hopCycle) * 0.14;
      } else {
        const hover = 0.85 + (eg.alertTimer > 0 ? 0.35 : 0) + Math.sin(eg.phase * 1.9) * 0.36;
        eg.x = eg.baseX + Math.sin(eg.phase * 0.5) * 4.5;
        eg.z = eg.baseZ + Math.sin(eg.phase) * 2.5;
        const wy = getForestTerrainY(eg.x, eg.z);
        eg.group.position.set(eg.x, wy + hover, eg.z);
        eg.group.rotation.y = Math.atan2(
          Math.cos(eg.phase * 0.5) * 4.5 * 0.5,
          Math.cos(eg.phase) * 2.5
        );
        if (eg.limbs.length >= 2) {
          eg.limbs[0].rotation.x = -1.35 + Math.sin(eg.phase * 2.6) * 0.22;
          eg.limbs[1].rotation.x = -1.35 - Math.sin(eg.phase * 2.6) * 0.22;
        }
      }
    }

    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      const knocked = stepNpcKnockdown(p.knock, dt);
      if (p.dodgeTimer > 0) {
        p.dodgeTimer = Math.max(0, p.dodgeTimer - dt);
        if (p.dodgeTimer === 0) {
          p.dodgeX = 0;
          p.dodgeZ = 0;
        }
      }

      if (!knocked && this.pedNodes.length > 0) {
        if (p.pauseTimer > 0) {
          p.pauseTimer = Math.max(0, p.pauseTimer - dt);
          if (p.activeClip !== 'idle') {
            p.activeClip = 'idle';
            p.play?.('idle', 1.0);
          }
        } else {
          const wantedClip = p.isJogger ? 'jog' : 'walk';
          if (p.activeClip !== wantedClip) {
            p.activeClip = wantedClip;
            p.play?.(wantedClip, p.isJogger ? 1.15 : 1.0);
          }
          const fromN = this.pedNodes[p.fromNode];
          const toN = this.pedNodes[p.toNode];
          const segDx = toN.x - fromN.x;
          const segDz = toN.z - fromN.z;
          const segLen = Math.max(0.01, Math.hypot(segDx, segDz));
          const perpX = -segDz / segLen;
          const perpZ = segDx / segLen;
          const onBridgeSpan = p.z > 271.5 && p.z < 338.5;
          const effLat = onBridgeSpan ? 0 : p.lateralOffset;
          const effDodgeX = onBridgeSpan ? 0 : p.dodgeX;
          const targetX = toN.x + perpX * effLat + effDodgeX;
          const targetZ = toN.z + perpZ * effLat + p.dodgeZ;
          const dx = targetX - p.x;
          const dz = targetZ - p.z;
          const dist = Math.hypot(dx, dz);
          if (dist < 0.85) {
            const curNode = toN;
            const fwdX = segDx / segLen;
            const fwdZ = segDz / segLen;
            let bestNb = p.fromNode;
            let bestScore = -999;
            for (const nb of curNode.neighbors) {
              if (curNode.neighbors.length > 1 && nb === p.fromNode) continue;
              const nn = this.pedNodes[nb];
              const ndx = nn.x - curNode.x;
              const ndz = nn.z - curNode.z;
              const nlen = Math.max(0.01, Math.hypot(ndx, ndz));
              const dot = (ndx / nlen) * fwdX + (ndz / nlen) * fwdZ;
              const score = 0.35 + Math.max(0, dot) + Math.random() * 0.85;
              if (score > bestScore) {
                bestScore = score;
                bestNb = nb;
              }
            }
            p.fromNode = p.toNode;
            p.toNode = bestNb;
            if (curNode.isPlaza ? Math.random() < (p.isJogger ? 0.08 : 0.3) : Math.random() < (p.isJogger ? 0.03 : 0.14)) {
              p.pauseTimer = 1.6 + Math.random() * 2.4;
            }
          } else {
            const step = Math.min(dist, p.speed * dt);
            p.x += (dx / dist) * step;
            p.z += (dz / dist) * step;
            const wantedYaw = Math.atan2(dx, dz);
            let dYaw = wantedYaw - p.yaw;
            while (dYaw > Math.PI) dYaw -= Math.PI * 2;
            while (dYaw < -Math.PI) dYaw += Math.PI * 2;
            p.yaw += dYaw * Math.min(1, 6.5 * dt);
          }
          p.phase += p.speed * 4.2 * dt;
        }
      }

      let renderX = p.x + p.knock.offsetX;
      if (p.z > 271.5 && p.z < 338.5) {
        for (const bx of BRIDGE_XS) {
          if (Math.abs(renderX - bx) < 8.5) {
            renderX = THREE.MathUtils.clamp(renderX, bx - 6.2, bx + 6.2);
            break;
          }
        }
      }
      const pedBaseY = this.getNpcGroundY(renderX, p.z);
      const dxp = p.x - viewX;
      const dzp = p.z - viewZ;
      const dSqP = dxp * dxp + dzp * dzp;
      const wasVisP = p.group ? p.group.visible : false;
      const visP = wasVisP ? dSqP <= npcHideSq : dSqP <= npcShowSq;
      if (!visP) {
        if (p.group) p.group.visible = false;
        continue;
      }
      if (p.group) {
        p.group.visible = true;
        p.group.position.set(renderX, pedBaseY + p.knock.yOffset, p.z + p.knock.offsetZ);
        p.group.rotation.order = 'YXZ';
        if (knocked) {
          p.group.rotation.y = Math.atan2(p.knock.dirX, p.knock.dirZ);
          p.group.rotation.x = p.knock.fallAngle;
          p.group.rotation.z = 0;
        } else {
          p.group.rotation.y = p.yaw;
          p.group.rotation.x = 0;
          p.group.rotation.z = 0;
        }
      }
      if (p.mixer && p.knock.state !== 'falling' && p.knock.state !== 'down') {
        const rate = p.knock.state === 'getting_up' ? 0.5 : 1.0;
        if (dSqP > midSq) {
          p.accum += dt * rate;
          if (p.accum >= 0.05) {
            p.mixer.update(p.accum);
            p.accum = 0;
          }
        } else {
          p.mixer.update(dt * rate);
        }
      }
    }

    // Pulse GTA San Andreas Red Interaction Markers
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 4.5);
    this.redMarkerRingMat.opacity = 0.72 + pulse * 0.28;
    this.redMarkerBeamMat.opacity = 0.16 + pulse * 0.18;
    this.redMarkerDiscMat.opacity = 0.16 + pulse * 0.14;
    for (const mk of this.interactionMarkers) {
      const dxm = mk.x - viewX;
      const dzm = mk.z - viewZ;
      const vis = !this.courierModeActive && dxm * dxm + dzm * dzm <= cullSq;
      mk.group.visible = vis;
      if (vis) {
        mk.group.position.y = mk.baseY + pulse * 0.03;
      }
    }
  }
}

const SEGMENT_PB_KEY = 'tibatiba_freeroam_segments_v1';

const MINI_MISSIONS: MiniMissionSpec[] = [
  {
    id: 'misi-kalimalang',
    title: 'Antar Kopi ke Kalimalang',
    desc: 'Gowes cepat ke Jembatan Kalimalang',
    kind: 'goto',
    targetX: 0,
    targetZ: 305,
    targetCount: 1,
    timeLimitSec: 40,
  },
  {
    id: 'misi-ramp',
    title: 'Freestyle Alun-Alun',
    desc: 'Lompat di 2× Ramp Alun-Alun',
    kind: 'ramps',
    targetX: -140,
    targetZ: 130,
    targetCount: 2,
    timeLimitSec: 45,
  },
  {
    id: 'misi-piramida',
    title: 'Sprint ke Piramida',
    desc: 'Gowes cepat ke Bundaran Summarecon',
    kind: 'goto',
    targetX: 0,
    targetZ: -230,
    targetCount: 1,
    timeLimitSec: 45,
  },
  {
    id: 'misi-gravel',
    title: 'Jelajah Jembatan Hutan Kota',
    desc: 'Tembus Sungai & Jembatan Selatan Hutan Kota',
    kind: 'goto',
    targetX: -395,
    targetZ: 205,
    targetCount: 1,
    timeLimitSec: 48,
  },
  {
    id: 'misi-antar-paket',
    title: 'Antar Paket Berantai',
    desc: 'Kopdes ke RSUD Bekasi',
    kind: 'goto',
    targetX: -206,
    targetZ: -115,
    waypoint2: { x: -195, z: -259 },
    targetCount: 2,
    timeLimitSec: 58,
  },
  {
    id: 'misi-gravel-clean',
    title: 'Gravel Tanpa Jatuh',
    desc: 'Tembus Hutan Kota tanpa jatuh',
    kind: 'goto',
    targetX: -380,
    targetZ: -215,
    noCrash: true,
    targetCount: 1,
    timeLimitSec: 52,
  },
  {
    id: 'misi-nearmiss-kota',
    title: 'Slalom Lalu Lintas Bekasi',
    desc: 'Lakukan 4x salip tipis',
    kind: 'nearmiss',
    targetX: 0,
    targetZ: 0,
    targetCount: 4,
    timeLimitSec: 50,
  },
];

export type MountAnimState = 'none' | 'dismounting' | 'approaching' | 'lifting' | 'mounting' | 'crashing';

export class FreeRoamSimulation {
  readonly player: RacerState;
  x = 0;
  z = 36;
  y = 0;
  yaw = Math.PI;
  pitchSlope = 0;
  onFlyover = false;
  onFoot = false;
  mountState: MountAnimState = 'none';
  mountProgress = 0;
  bikeFallen = false;
  bikeFallAngle = 0;
  crashProgress = 0;
  liftProgress = 0;
  private dismountTargetX = 0;
  private dismountTargetZ = 0;
  private mountStartX = 0;
  private mountStartZ = 0;
  private mountStartYaw = 0;
  private readonly tmpPropCircles: CircleCollider[] = [];
  private approachTimer = 0;
  bikeX = 0;
  bikeY = 0;
  bikeZ = 36;
  bikeYaw = Math.PI;
  bikeOnFlyover = false;
  walkPhase = 0;
  elapsedTime = 0;
  currentZone = '01 / JL. AHMAD YANI BEKASI';
  currentSurface: FreeRoamSurface = 'asphalt';
  stats: RaceStats;

  comboCount = 0;
  comboTimer = 0;
  comboLabel = '';
  coffeeBuffTimer = 0;
  poseTimer = 0;
  activeSegment: StravaSegment | null = null;
  segmentTimer = 0;
  segmentPbs: Record<string, number> = {};
  activeMission: MiniMissionSpec | null = null;
  missionTimer = 0;
  missionProgress = 0;
  private missionStage = 0;
  isOnline = false;
  courierMode = false;
  activeClubRace: ActiveClubRaceState | null = null;
  secretTurbo = false;
  ownedBoatTicket: BoatKind | null = null;
  activeBoat: BoatKind | null = null;
  boatRoll = 0;
  private bananaAutoDir: 1 | -1 = -1;
  private bananaAutoPhase = 0;

  private speedSum = 0;
  private speedSamples = 0;
  private wheelieBonusTimer = 0;
  private coffeeCooldown = 0;
  private splashCooldown = 0;
  private segmentCooldown = 0;
  private missionIndex = 0;
  private kuntilanakScareCooldown = 0;
  private clubCountdownClearTimer: number | null = null;

  constructor(bikeType: BikeType = 'roadbike') {
    this.player = this.makeInitialPlayer(bikeType);
    this.segmentPbs = this.loadSegmentPbs();
    this.stats = {
      distanceKm: 0,
      avgSpeedKmh: 0,
      maxSpeedKmh: 0,
      bunnyhops: 0,
      nearMisses: 0,
      shortcutsUsed: 0,
      photosTaken: 0,
      wheelieSeconds: 0,
      bikeType,
      spotsFound: 0,
      totalSpots: 7,
      segmentsCleared: 0,
      missionsDone: 0,
      comboBest: 0,
    };
  }

  private loadSegmentPbs(): Record<string, number> {
    try {
      const raw = localStorage.getItem(SEGMENT_PB_KEY);
      if (raw) return JSON.parse(raw) as Record<string, number>;
    } catch {
      // ignore storage errors
    }
    return {};
  }

  private saveSegmentPbs(): void {
    try {
      localStorage.setItem(SEGMENT_PB_KEY, JSON.stringify(this.segmentPbs));
    } catch {
      // ignore storage errors
    }
  }

  private makeInitialPlayer(bikeType: BikeType): RacerState {
    return {
      id: 0,
      name: 'KAMU',
      isPlayer: true,
      bikeType,
      jerseyColor: '#d64038',
      accentColor: '#ffffff',
      totalS: 0,
      lat: 0,
      latVel: 0,
      steerAngle: 0,
      speed: 0,
      stamina: 1.0,
      lean: 0,
      sprinting: false,
      coasting: false,
      drafting: false,
      draftTargetId: -1,
      boostTimer: 0,
      wobbleTimer: 0,
      pedalPhase: 0,
      wheelAngle: 0,
      hopY: 0,
      hopVel: 0,
      hopPitch: 0,
      hopCooldown: 0,
      shortcutId: -1,
      shortcutS: 0,
      shortcutLat: 0,
      surfaceY: 0,
      bellCooldown: 0,
      wheelieAngle: 0,
      wheelieHoldTimer: 0,
      skidAngle: 0,
      skidding: false,
      celebrating: false,
      finished: false,
      finishTime: 0,
      targetLat: 0,
      aiBasePace: 14.5,
      aiLaneTimer: 0,
      aiSkill: 1,
      rank: 1,
    };
  }

  reset(bikeType: BikeType, world?: FreeRoamWorld): void {
    const fresh = this.makeInitialPlayer(bikeType);
    Object.assign(this.player, fresh);
    this.x = 0;
    this.z = 36;
    this.y = 0;
    this.yaw = Math.PI;
    this.pitchSlope = 0;
    this.onFlyover = false;
    this.onFoot = false;
    this.mountState = 'none';
    this.mountProgress = 0;
    this.bikeFallen = false;
    this.bikeFallAngle = 0;
    this.crashProgress = 0;
    this.liftProgress = 0;
    this.approachTimer = 0;
    this.bikeX = 0;
    this.bikeY = 0;
    this.bikeZ = 36;
    this.bikeYaw = Math.PI;
    this.bikeOnFlyover = false;
    this.walkPhase = 0;
    this.elapsedTime = 0;
    this.currentZone = '01 / JL. AHMAD YANI BEKASI';
    this.speedSum = 0;
    this.speedSamples = 0;
    this.wheelieBonusTimer = 0;
    this.coffeeCooldown = 0;
    this.splashCooldown = 0;
    if (this.clubCountdownClearTimer !== null) {
      window.clearTimeout(this.clubCountdownClearTimer);
      this.clubCountdownClearTimer = null;
    }
    this.comboCount = 0;
    this.currentSurface = 'asphalt';
    this.comboTimer = 0;
    this.comboLabel = '';
    this.coffeeBuffTimer = 0;
    this.poseTimer = 0;
    this.activeSegment = null;
    this.segmentTimer = 0;
    this.segmentCooldown = 0;
    this.activeMission = null;
    this.missionTimer = 0;
    this.missionProgress = 0;
    this.missionStage = 0;
    this.missionIndex = 0;
    if (this.activeClubRace) {
      for (const ai of this.activeClubRace.aiRacers) {
        ai.mesh.dispose();
      }
      this.activeClubRace = null;
    }
    world?.setOfflineClubHubsVisible(!this.isOnline);
    world?.setGravelRaceBarriersVisible(false);
    world?.updateClubCheckpointVisuals(null, null, null);
    this.secretTurbo = false;
    this.kuntilanakScareCooldown = 0;
    this.ownedBoatTicket = null;
    this.activeBoat = null;
    this.boatRoll = 0;
    this.bananaAutoDir = -1;
    this.bananaAutoPhase = 0;
    world?.resetSpots();
    world?.resetDynamicState();
    this.stats = {
      distanceKm: 0,
      avgSpeedKmh: 0,
      maxSpeedKmh: 0,
      bunnyhops: 0,
      nearMisses: 0,
      shortcutsUsed: 0,
      photosTaken: 0,
      wheelieSeconds: 0,
      bikeType,
      spotsFound: 0,
      totalSpots: world ? world.spots.length : 7,
      segmentsCleared: 0,
      missionsDone: 0,
      comboBest: 0,
    };
  }

  buyBoatTicket(kind: BoatKind): void {
    this.ownedBoatTicket = kind;
  }

  boardBoat(kind: BoatKind, callbacks: FreeRoamCallbacks): void {
    if (this.mountState !== 'none') return;
    if (!this.onFoot) {
      this.bikeX = 55;
      this.bikeY = 0.24;
      this.bikeZ = 334.5;
      this.bikeYaw = Math.PI;
      this.bikeOnFlyover = false;
    }
    this.activeBoat = kind;
    this.ownedBoatTicket = null;
    this.onFoot = false;
    this.onFlyover = false;
    this.x = 55;
    this.y = -0.14;
    this.z = kind === 'banana' ? 307.5 : kind === 'kapal' ? 313.0 : 312.5;
    this.yaw = -Math.PI * 0.5;
    this.pitchSlope = 0;
    this.boatRoll = 0;
    this.bananaAutoDir = -1;
    this.bananaAutoPhase = 0;
    this.player.speed = kind === 'banana' ? 6.5 : kind === 'kapal' ? 4.5 : 0;
    this.player.hopY = 0;
    this.player.hopVel = 0;
    this.player.lean = 0;
    this.currentZone = '06 / WISATA AIR KALIMALANG';
    callbacks.onBoardBoat?.(kind);
  }

  leaveBoat(callbacks: FreeRoamCallbacks): void {
    this.activeBoat = null;
    this.boatRoll = 0;
    this.onFoot = true;
    this.onFlyover = false;
    this.x = 55;
    this.y = 0.24;
    this.z = 331.5;
    this.yaw = 0;
    this.pitchSlope = 0;
    this.player.speed = 0;
    callbacks.onLeaveBoat?.();
  }

  getActivePrompt(world: FreeRoamWorld): InteractPrompt | null {
    if (this.activeBoat) return null;
    if (!this.onFoot && Math.abs(this.player.speed) > 4.5) return null;

    if (!this.isOnline && !this.activeClubRace) {
      for (const hub of world.clubRaceHubs) {
        if (Math.hypot(this.x - hub.x, this.z - hub.z) <= hub.radius) {
          return {
            kind: 'club_race',
            text: t(hub.kind === 'bekasi_loop' ? 'prompt_club_bekasi' : 'prompt_club_gravel'),
            targetName: hub.kind,
          };
        }
      }
    }

    if (
      world.ticketBoothSpot &&
      Math.hypot(this.x - world.ticketBoothSpot.x, this.z - world.ticketBoothSpot.z) <= world.ticketBoothSpot.radius
    ) {
      return {
        kind: 'ticket',
        text: t('prompt_ticket'),
        targetName: 'Loket Tiket',
      };
    }
    if (
      world.boatBoardSpot &&
      Math.hypot(this.x - world.boatBoardSpot.x, this.z - world.boatBoardSpot.z) <= world.boatBoardSpot.radius
    ) {
      if (this.ownedBoatTicket) {
        return {
          kind: 'board',
          text: t('prompt_board_boat', { boat: localizeBoatLabel(this.ownedBoatTicket) }),
          targetName: this.ownedBoatTicket,
        };
      }
      return {
        kind: 'board',
        text: t('prompt_pier_need_ticket'),
        targetName: 'need-ticket',
      };
    }

    for (const rk of world.bikeRacks) {
      if (Math.hypot(this.x - rk.x, this.z - rk.z) <= rk.radius) {
        return {
          kind: 'rack',
          text: t('prompt_bike_rack'),
          targetName: rk.name,
        };
      }
    }
    for (const sh of world.interactShops) {
      if (Math.hypot(this.x - sh.x, this.z - sh.z) <= sh.radius) {
        return { kind: 'shop', text: t('prompt_shop', { item: sh.item, shop: sh.name }), targetName: sh.name };
      }
    }
    if (!this.activeMission) {
      for (const mb of world.missionBoards) {
        if (Math.hypot(this.x - mb.x, this.z - mb.z) <= mb.radius) {
          const next = MINI_MISSIONS[this.missionIndex % MINI_MISSIONS.length];
          const locM = localizeMission(next.id);
          return { kind: 'mission', text: t('prompt_mission', { title: locM.title }), targetName: next.id };
        }
      }
    }
    if (this.onFoot && this.bikeFallen && this.getDistanceToBike() <= 4.4 && this.onFlyover === this.bikeOnFlyover) {
      return {
        kind: 'lift_bike',
        text: t('prompt_lift_bike'),
        targetName: 'bike',
      };
    }

    if (this.onFoot) {
      for (const lm of world.photoLandmarks) {
        if (Math.hypot(this.x - lm.x, this.z - lm.z) < lm.radius) {
          return { kind: 'photo', text: t('prompt_photo', { name: lm.name }), targetName: lm.name };
        }
      }
    }
    return null;
  }

  tryInteract(world: FreeRoamWorld, callbacks: FreeRoamCallbacks): boolean {
    if (this.mountState !== 'none') return false;
    const prompt = this.getActivePrompt(world);
    if (!prompt) return false;

    if (prompt.kind === 'lift_bike') {
      this.toggleDismount(world, callbacks);
      return true;
    }

    if (prompt.kind === 'club_race') {
      const kind = prompt.targetName as ClubRaceKind;
      this.startClubRace(kind, world, callbacks);
      return true;
    }

    if (prompt.kind === 'ticket') {
      callbacks.onOpenTicketBooth?.();
      return true;
    }

    if (prompt.kind === 'board') {
      if (this.ownedBoatTicket) {
        this.boardBoat(this.ownedBoatTicket, callbacks);
      } else {
        callbacks.onNeedBoatTicket?.();
      }
      return true;
    }

    if (prompt.kind === 'rack') {
      const unlocked = getUnlockedBikes();
      if (unlocked.length <= 1) {
        callbacks.onBikeRackLocked?.();
        return false;
      }
      const idx = unlocked.indexOf(this.player.bikeType);
      const next = unlocked[(idx >= 0 ? idx + 1 : 0) % unlocked.length];
      this.player.bikeType = next;
      this.stats.bikeType = next;
      callbacks.onBikeSwap(next);
      return true;
    }

    if (prompt.kind === 'shop') {
      const sh = world.interactShops.find((s) => s.name === prompt.targetName);
      if (sh) {
        this.player.stamina = 1.0;
        this.coffeeBuffTimer = 20.0;
        this.player.boostTimer = Math.max(this.player.boostTimer, 2.0);
        callbacks.onShopOrder(sh.name, sh.item, sh.kind);
        return true;
      }
    }

    if (prompt.kind === 'mission') {
      const m = MINI_MISSIONS[this.missionIndex % MINI_MISSIONS.length];
      this.missionIndex++;
      this.activeMission = m;
      this.missionTimer = m.timeLimitSec;
      this.missionProgress = 0;
      this.missionStage = 0;
      callbacks.onMissionStart(m);
      return true;
    }

    if (prompt.kind === 'photo') {
      this.poseTimer = 1.8;
      this.stats.photosTaken++;
      this.player.stamina = Math.min(1, this.player.stamina + 0.25);
      callbacks.onPhotoSnap('pose', prompt.targetName);
      return true;
    }

    return false;
  }

  getCompassTarget(world: FreeRoamWorld): CompassTarget | null {
    let tx: number | null = null;
    let tz: number | null = null;
    let label = '';
    let kind: CompassTarget['kind'] = 'spot';

    if (this.activeClubRace) {
      const cp = this.activeClubRace.waypoints[this.activeClubRace.checkpointIdx];
      tx = cp.x;
      tz = cp.z;
      label = t(this.activeClubRace.kind === 'bekasi_loop' ? 'club_bekasi_short' : 'club_gravel_short');
      kind = 'club_race';
    } else if (this.activeMission) {
      const useWp2 = this.activeMission.waypoint2 && this.missionStage === 1;
      tx = useWp2 ? this.activeMission.waypoint2!.x : this.activeMission.targetX;
      tz = useWp2 ? this.activeMission.waypoint2!.z : this.activeMission.targetZ;
      label = localizeMission(this.activeMission.id).title;
      kind = 'mission';
    } else if (this.ownedBoatTicket && !this.activeBoat && world.boatBoardSpot) {
      tx = world.boatBoardSpot.x;
      tz = world.boatBoardSpot.z;
      label = t('compass_pier');
      kind = 'pier';
    } else if (this.activeSegment) {
      tx = this.activeSegment.finishX;
      tz = this.activeSegment.finishZ;
      label = t('compass_finish', { name: localizeSegmentName(this.activeSegment.id) });
      kind = 'segment';
    } else if (this.onFoot && this.getDistanceToBike() > 14) {
      tx = this.bikeX;
      tz = this.bikeZ;
      label = t('compass_bike');
      kind = 'bike';
    }

    if (tx === null || tz === null) return null;
    const dx = tx - this.x;
    const dz = tz - this.z;
    const dist = Math.round(Math.hypot(dx, dz));
    const dotF = dx * Math.sin(this.yaw) + dz * Math.cos(this.yaw);
    const dotR = dx * -Math.cos(this.yaw) + dz * Math.sin(this.yaw);
    const deg = (Math.atan2(dotR, dotF) * 180) / Math.PI;
    return { x: tx, z: tz, label, dist, deg, kind };
  }

  private addCombo(
    label: string,
    staminaGain: number,
    boostSec: number,
    callbacks: FreeRoamCallbacks
  ): void {
    this.comboCount++;
    this.comboTimer = 4.5;
    this.comboLabel = label;
    if ((this.stats.comboBest ?? 0) < this.comboCount) {
      this.stats.comboBest = this.comboCount;
    }
    this.player.stamina = Math.min(1, this.player.stamina + staminaGain);
    if (boostSec > 0) {
      this.player.boostTimer = Math.max(this.player.boostTimer, boostSec);
    }
    if (this.comboCount >= 2) {
      callbacks.onCombo(label, this.comboCount);
    }
  }

  getDistanceToBike(): number {
    return Math.hypot(this.x - this.bikeX, this.z - this.bikeZ);
  }

  private getGroundY(x: number, z: number, onFlyover: boolean, world: FreeRoamWorld): number {
    if (onFlyover) return getFlyoverHeight(z);
    const onPier = Math.abs(x - 55) < 4.8 && z >= 322.5 && z <= 338.0;
    if (onPier) return 0.24;
    const onBridge = BRIDGE_XS.some((bx) => Math.abs(x - bx) < 6.5);
    if (onBridge && z >= 272 && z <= 338) return getBridgeHeight(z);
    if (isOnForestBridge(x, z)) return getForestBridgeY(x, z);
    for (const ramp of world.ramps) {
      const dx = x - ramp.x;
      const dz = z - ramp.z;
      const cosR = Math.cos(ramp.rotY);
      const sinR = Math.sin(ramp.rotY);
      const lx = dx * cosR - dz * sinR;
      const lz = dx * sinR + dz * cosR;
      if (Math.abs(lx) < ramp.halfW && lz >= -ramp.halfL && lz <= ramp.halfL) {
        const u = THREE.MathUtils.clamp((lz + ramp.halfL) / (2 * ramp.halfL), 0, 1);
        return (isInForest(x, z) ? getForestTerrainY(x, z) : 0.05) + u * ramp.height;
      }
    }
    if (isInForest(x, z)) return getForestTerrainY(x, z);
    return world.isOnSidewalk(x, z) ? 0.22 : 0.05;
  }

  private clampLateralToRoadBounds(x: number, z: number, onFlyover: boolean): { x: number; z: number } {
    let cx = THREE.MathUtils.clamp(x, -468, 375);
    let cz = THREE.MathUtils.clamp(z, -345, 355);
    if (onFlyover) {
      cx = THREE.MathUtils.clamp(cx, FLYOVER_X - 6.1, FLYOVER_X + 6.1);
    } else {
      const bridgeX =
        cz > 282 && cz < 328
          ? BRIDGE_XS.find((bx) => Math.abs(this.bikeX - bx) < 6.5)
          : undefined;
      if (bridgeX !== undefined) {
        cx = THREE.MathUtils.clamp(cx, bridgeX - 6.1, bridgeX + 6.1);
      } else if (cz > 282 && cz < 328 && Math.abs(cx - 55) >= 4.8) {
        cz = cz < 305 ? 282 : 328;
      }
    }
    return { x: cx, z: cz };
  }

  private computeSideStandPos(): { x: number; z: number } {
    const sideOffset = this.bikeFallen ? 1.14 : 0.95;
    const rawX = this.bikeX + Math.cos(this.bikeYaw) * sideOffset;
    const rawZ = this.bikeZ - Math.sin(this.bikeYaw) * sideOffset;
    return this.clampLateralToRoadBounds(rawX, rawZ, this.bikeOnFlyover);
  }

  toggleDismount(_world: FreeRoamWorld, callbacks: FreeRoamCallbacks): void {
    if (this.courierMode && !this.onFoot) return;
    if (this.activeBoat) {
      this.leaveBoat(callbacks);
      return;
    }
    if (this.mountState !== 'none') return;
    const r = this.player;
    if (!this.onFoot) {
      this.bikeX = this.x;
      this.bikeY = this.y;
      this.bikeZ = this.z;
      this.bikeYaw = this.yaw;
      this.bikeOnFlyover = this.onFlyover;

      r.wheelieAngle = 0;
      r.skidding = false;
      r.skidAngle = 0;
      r.hopY = 0;
      r.hopVel = 0;
      r.hopPitch = 0;
      r.drafting = false;

      const side = this.computeSideStandPos();
      this.dismountTargetX = side.x;
      this.dismountTargetZ = side.z;
      this.mountState = 'dismounting';
      this.mountProgress = 0;
    } else {
      const dist = this.getDistanceToBike();
      if (dist <= 4.4 && this.onFlyover === this.bikeOnFlyover) {
        const side = this.computeSideStandPos();
        if (Math.hypot(this.x - side.x, this.z - side.z) > 0.32) {
          this.mountState = 'approaching';
          this.approachTimer = 0;
        } else if (this.bikeFallen) {
          this.x = side.x;
          this.z = side.z;
          r.speed = 0;
          this.mountState = 'lifting';
          this.liftProgress = 0;
        } else {
          this.mountStartX = this.x;
          this.mountStartZ = this.z;
          this.mountStartYaw = this.yaw;
          r.speed = 0;
          this.mountState = 'mounting';
          this.mountProgress = 0;
        }
      } else {
        callbacks.onTooFarFromBike(Math.round(dist));
      }
    }
  }

  private triggerCrash(callbacks: FreeRoamCallbacks, _impactSpeed: number): void {
    const r = this.player;
    this.bikeX = this.x;
    this.bikeY = this.y;
    this.bikeZ = this.z;
    this.bikeYaw = this.yaw;
    this.bikeOnFlyover = this.onFlyover;
    this.bikeFallen = true;
    this.bikeFallAngle = 0;
    this.mountState = 'crashing';
    this.crashProgress = 0;

    if (this.activeMission?.noCrash) {
      const failed = this.activeMission;
      this.activeMission = null;
      callbacks.onMissionFail(failed);
    }

    r.speed = 0;
    r.lean = 0;
    r.steerAngle = 0;
    r.hopY = 0;
    r.hopVel = 0;
    r.hopPitch = 0;
    r.wheelieAngle = 0;
    r.skidding = false;
    r.skidAngle = 0;
    r.drafting = false;
    this.comboCount = 0;
    this.comboTimer = 0;
    callbacks.onCrash?.();
  }

  private resolveWorldCollisions(
    world: FreeRoamWorld,
    playerR: number
  ): { hit: boolean; normalX: number; normalZ: number; maxPen: number } {
    const r = this.player;
    let hit = false;
    let sumNx = 0;
    let sumNz = 0;
    let maxPen = 0;
    for (let pass = 0; pass < 2; pass++) {
      for (const c of world.circles) {
        const dx = this.x - c.x;
        const dz = this.z - c.z;
        const dist = Math.hypot(dx, dz);
        const minR = c.r + playerR;
        if (dist < minR && dist > 1e-4) {
          const pen = minR - dist;
          const nx = dx / dist;
          const nz = dz / dist;
          this.x = c.x + nx * minR;
          this.z = c.z + nz * minR;
          if (pass === 0) r.speed *= 0.92;
          hit = true;
          maxPen = Math.max(maxPen, pen);
          sumNx += nx;
          sumNz += nz;
        }
      }
      for (const el of world.ellipses) {
        const rx = el.rx + playerR;
        const rz = el.rz + playerR;
        const dx = this.x - el.x;
        const dz = this.z - el.z;
        const qx = dx / rx;
        const qz = dz / rz;
        const q = Math.hypot(qx, qz);
        if (q < 1 && q > 1e-4) {
          const invQ = 1 / q;
          const tx = el.x + dx * invQ;
          const tz = el.z + dz * invQ;
          const pen = Math.hypot(tx - this.x, tz - this.z);
          const nx = (dx / (rx * rx)) / Math.max(1e-4, Math.hypot(dx / (rx * rx), dz / (rz * rz)));
          const nz = (dz / (rz * rz)) / Math.max(1e-4, Math.hypot(dx / (rx * rx), dz / (rz * rz)));
          this.x = tx;
          this.z = tz;
          if (pass === 0) r.speed *= 0.92;
          hit = true;
          maxPen = Math.max(maxPen, pen);
          sumNx += nx;
          sumNz += nz;
        }
      }
      for (const hub of world.clubRaceHubs) {
        if (!hub.group.visible) continue;
        for (const c of hub.colliders) {
          const dx = this.x - c.x;
          const dz = this.z - c.z;
          const dist = Math.hypot(dx, dz);
          const minR = c.r + playerR;
          if (dist < minR && dist > 1e-4) {
            const pen = minR - dist;
            const nx = dx / dist;
            const nz = dz / dist;
            this.x = c.x + nx * minR;
            this.z = c.z + nz * minR;
            if (pass === 0) r.speed *= 0.92;
            hit = true;
            maxPen = Math.max(maxPen, pen);
            sumNx += nx;
            sumNz += nz;
          }
        }
      }
      for (const box of world.aabbs) {
        const cx = THREE.MathUtils.clamp(this.x, box.minX, box.maxX);
        const cz = THREE.MathUtils.clamp(this.z, box.minZ, box.maxZ);
        const dx = this.x - cx;
        const dz = this.z - cz;
        const dist = Math.hypot(dx, dz);
        if (dist < playerR) {
          let nx = 0;
          let nz = 0;
          let pen = 0;
          if (dist > 1e-4) {
            pen = playerR - dist;
            nx = dx / dist;
            nz = dz / dist;
            this.x = cx + nx * playerR;
            this.z = cz + nz * playerR;
          } else {
            const left = this.x - box.minX;
            const right = box.maxX - this.x;
            const top = this.z - box.minZ;
            const bottom = box.maxZ - this.z;
            const minPen = Math.min(left, right, top, bottom);
            pen = minPen + playerR;
            if (minPen === left) {
              this.x = box.minX - playerR;
              nx = -1;
            } else if (minPen === right) {
              this.x = box.maxX + playerR;
              nx = 1;
            } else if (minPen === top) {
              this.z = box.minZ - playerR;
              nz = -1;
            } else {
              this.z = box.maxZ + playerR;
              nz = 1;
            }
          }
          if (pass === 0) r.speed *= 0.92;
          hit = true;
          maxPen = Math.max(maxPen, pen);
          sumNx += nx;
          sumNz += nz;
        }
      }
      const nearProps = world.propGrid.query(this.x, this.z, playerR + 2.0, this.tmpPropCircles);
      for (const c of nearProps) {
        const dx = this.x - c.x;
        const dz = this.z - c.z;
        const dist = Math.hypot(dx, dz);
        const minR = c.r + playerR;
        if (dist < minR && dist > 1e-4) {
          const pen = minR - dist;
          const nx = dx / dist;
          const nz = dz / dist;
          this.x = c.x + nx * minR;
          this.z = c.z + nz * minR;
          if (pass === 0) r.speed *= 0.92;
          hit = true;
          maxPen = Math.max(maxPen, pen);
          sumNx += nx;
          sumNz += nz;
        }
      }
      for (const obb of world.obbs) {
        const res = resolveCircleVsObb(this.x, this.z, playerR, obb);
        if (res.hit) {
          this.x = res.x;
          this.z = res.z;
          if (pass === 0) r.speed *= 0.92;
          hit = true;
          maxPen = Math.max(maxPen, res.pen);
          sumNx += res.nx;
          sumNz += res.nz;
        }
      }
    }
    const nLen = Math.hypot(sumNx, sumNz);
    return {
      hit,
      normalX: nLen > 1e-4 ? sumNx / nLen : 0,
      normalZ: nLen > 1e-4 ? sumNz / nLen : 0,
      maxPen,
    };
  }

  public clampAfterExternalPush(world: FreeRoamWorld): void {
    this.x = THREE.MathUtils.clamp(this.x, -468, 375);
    this.z = THREE.MathUtils.clamp(this.z, -345, 355);
    if (!this.onFlyover) {
      this.resolveWorldCollisions(world, this.onFoot ? 0.55 : 0.85);
    }
  }

  getNearestUndiscoveredDist(world: FreeRoamWorld): { dist: number; name: string } | null {
    let best = Infinity;
    let bestName = '';
    for (const sp of world.spots) {
      if (sp.discovered) continue;
      const d = Math.hypot(sp.x - this.x, sp.z - this.z);
      if (d < best) {
        best = d;
        bestName = sp.name;
      }
    }
    return best < Infinity ? { dist: Math.round(best), name: bestName } : null;
  }

  step(
    input: RaceInput,
    world: FreeRoamWorld,
    callbacks: FreeRoamCallbacks,
    dt: number,
    isWet = false
  ): void {
    const r = this.player;
    this.elapsedTime += dt;
    if (r.boostTimer > 0) r.boostTimer = Math.max(0, r.boostTimer - dt);
    if (r.wobbleTimer > 0) r.wobbleTimer = Math.max(0, r.wobbleTimer - dt);
    if (r.hopCooldown > 0) r.hopCooldown = Math.max(0, r.hopCooldown - dt);
    if (r.bellCooldown > 0) r.bellCooldown = Math.max(0, r.bellCooldown - dt);
    if (this.coffeeCooldown > 0) this.coffeeCooldown = Math.max(0, this.coffeeCooldown - dt);
    if (this.splashCooldown > 0) this.splashCooldown = Math.max(0, this.splashCooldown - dt);
    if (this.coffeeBuffTimer > 0) this.coffeeBuffTimer = Math.max(0, this.coffeeBuffTimer - dt);
    if (this.poseTimer > 0) this.poseTimer = Math.max(0, this.poseTimer - dt);
    if (this.segmentCooldown > 0) this.segmentCooldown = Math.max(0, this.segmentCooldown - dt);
    if (this.kuntilanakScareCooldown > 0) this.kuntilanakScareCooldown = Math.max(0, this.kuntilanakScareCooldown - dt);
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) {
        this.comboCount = 0;
        this.comboLabel = '';
      }
    }

    if (this.activeClubRace) {
      this.stepClubRace(dt, world, callbacks);
      if (this.activeClubRace && this.activeClubRace.countdownSec > 0) {
        r.speed = 0;
        r.lean = 0;
        return;
      }
    }

    if (this.mountState === 'crashing') {
      this.crashProgress = Math.min(1, this.crashProgress + dt / 1.95);
      const ft = THREE.MathUtils.smoothstep(this.crashProgress, 0.0, 0.26);
      const bounce =
        this.crashProgress > 0.26 && this.crashProgress < 0.38
          ? Math.sin(((this.crashProgress - 0.26) / 0.12) * Math.PI) * 0.08
          : 0;
      this.bikeFallAngle = -1.43 * ft + bounce;

      const sinB = Math.sin(this.bikeYaw);
      const cosB = Math.cos(this.bikeYaw);
      const recClamped = this.clampLateralToRoadBounds(
        this.bikeX + cosB * 1.65 - sinB * 0.05,
        this.bikeZ - sinB * 1.65 - cosB * 0.05,
        this.bikeOnFlyover
      );
      const camT = THREE.MathUtils.smoothstep(this.crashProgress, 0.0, 0.56);
      this.x = THREE.MathUtils.lerp(this.bikeX, recClamped.x, camT);
      this.z = THREE.MathUtils.lerp(this.bikeZ, recClamped.z, camT);
      if (!this.bikeOnFlyover) {
        this.resolveWorldCollisions(world, 0.55);
      }
      if (this.crashProgress >= 1) {
        this.bikeFallAngle = -1.43;
        this.x = recClamped.x;
        this.z = recClamped.z;
        if (!this.bikeOnFlyover) {
          this.resolveWorldCollisions(world, 0.55);
        }
        this.y = this.getGroundY(this.x, this.z, this.bikeOnFlyover, world);
        this.yaw = this.bikeYaw;
        r.speed = 0;
        r.lean = 0;
        r.steerAngle = 0;
        this.onFoot = true;
        this.walkPhase = 0;
        this.mountState = 'none';
        this.crashProgress = 0;
      }
      return;
    }

    if (this.mountState === 'lifting') {
      this.liftProgress = Math.min(1, this.liftProgress + dt / 0.95);
      this.bikeFallAngle = -1.43 * (1 - THREE.MathUtils.smoothstep(this.liftProgress, 0.28, 0.84));
      const standX = THREE.MathUtils.lerp(1.14, 0.95, THREE.MathUtils.smoothstep(this.liftProgress, 0.28, 0.86));
      const standClamped = this.clampLateralToRoadBounds(
        this.bikeX + Math.cos(this.bikeYaw) * standX,
        this.bikeZ - Math.sin(this.bikeYaw) * standX,
        this.bikeOnFlyover
      );
      this.x = standClamped.x;
      this.z = standClamped.z;
      if (this.liftProgress >= 1) {
        this.bikeFallen = false;
        this.bikeFallAngle = 0;
        this.mountStartX = this.x;
        this.mountStartZ = this.z;
        this.mountStartYaw = this.bikeYaw;
        this.mountState = 'mounting';
        this.mountProgress = 0;
        this.liftProgress = 0;
        callbacks.onBikeLifted?.();
      }
      return;
    }

    if (this.mountState === 'dismounting') {
      r.speed *= Math.exp(-14 * dt);
      if (Math.abs(r.speed) < 0.08) r.speed = 0;
      if (Math.abs(r.speed) > 0.05) {
        const stepDist = r.speed * dt;
        const nextBike = this.clampLateralToRoadBounds(
          this.bikeX + Math.sin(this.bikeYaw) * stepDist,
          this.bikeZ + Math.cos(this.bikeYaw) * stepDist,
          this.bikeOnFlyover
        );
        this.bikeX = nextBike.x;
        this.bikeZ = nextBike.z;
        if (!this.bikeOnFlyover) {
          this.x = this.bikeX;
          this.z = this.bikeZ;
          this.resolveWorldCollisions(world, 0.85);
          this.bikeX = this.x;
          this.bikeZ = this.z;
        }
        this.bikeY = this.getGroundY(this.bikeX, this.bikeZ, this.bikeOnFlyover, world);
        const side = this.computeSideStandPos();
        this.dismountTargetX = side.x;
        this.dismountTargetZ = side.z;
      }
      this.mountProgress = Math.min(1, this.mountProgress + dt / 0.78);
      r.lean = 0;
      r.steerAngle = 0.12 * Math.sin(this.mountProgress * Math.PI);
      const camT = THREE.MathUtils.smoothstep(this.mountProgress, 0.1, 0.95);
      this.x = THREE.MathUtils.lerp(this.bikeX, this.dismountTargetX, camT);
      this.z = THREE.MathUtils.lerp(this.bikeZ, this.dismountTargetZ, camT);
      if (this.mountProgress >= 1) {
        this.x = this.dismountTargetX;
        this.z = this.dismountTargetZ;
        if (!this.bikeOnFlyover) {
          this.resolveWorldCollisions(world, 0.55);
        }
        this.y = this.getGroundY(this.x, this.z, this.bikeOnFlyover, world);
        this.yaw = this.bikeYaw;
        r.speed = 0;
        r.lean = 0;
        r.steerAngle = 0;
        this.onFoot = true;
        this.walkPhase = 0;
        this.mountState = 'none';
        this.mountProgress = 0;
        callbacks.onDismount();
      }
      return;
    }

    if (this.mountState === 'approaching') {
      this.approachTimer += dt;
      const side = this.computeSideStandPos();
      const dx = side.x - this.x;
      const dz = side.z - this.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.22 && this.approachTimer < 1.8) {
        const step = Math.min(dist, 4.2 * dt);
        this.x += (dx / dist) * step;
        this.z += (dz / dist) * step;
        if (!this.onFlyover) {
          this.resolveWorldCollisions(world, 0.55);
        }
        const targetYaw = Math.atan2(dx, dz);
        let diff = targetYaw - this.yaw;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        this.yaw += diff * Math.min(1, 12 * dt);
        r.speed = 3.2;
        this.walkPhase += 3.2 * 3.8 * dt;
        this.y = this.getGroundY(this.x, this.z, this.onFlyover, world);
      } else {
        this.x = side.x;
        this.z = side.z;
        r.speed = 0;
        if (this.bikeFallen) {
          this.mountState = 'lifting';
          this.liftProgress = 0;
        } else {
          this.mountStartX = this.x;
          this.mountStartZ = this.z;
          this.mountStartYaw = this.yaw;
          this.mountState = 'mounting';
          this.mountProgress = 0;
        }
      }
      return;
    }

    if (this.mountState === 'mounting') {
      this.mountProgress = Math.min(1, this.mountProgress + dt / 0.76);
      const t = THREE.MathUtils.smoothstep(this.mountProgress, 0.0, 0.9);
      this.x = THREE.MathUtils.lerp(this.mountStartX, this.bikeX, t);
      this.z = THREE.MathUtils.lerp(this.mountStartZ, this.bikeZ, t);
      this.y = THREE.MathUtils.lerp(this.y, this.bikeY, t);
      let yawDiff = this.bikeYaw - this.mountStartYaw;
      while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
      while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;
      this.yaw = this.mountStartYaw + yawDiff * t;
      r.lean = 0;
      r.steerAngle = 0.12 * Math.sin(this.mountProgress * Math.PI);
      if (this.mountProgress >= 1) {
        this.x = this.bikeX;
        this.y = this.bikeY;
        this.z = this.bikeZ;
        this.yaw = this.bikeYaw;
        this.onFlyover = this.bikeOnFlyover;
        r.speed = 0;
        r.lean = 0;
        r.steerAngle = 0;
        r.hopY = 0;
        r.hopVel = 0;
        this.onFoot = false;
        this.mountState = 'none';
        this.mountProgress = 0;
        callbacks.onMount();
      }
      return;
    }

    if (this.activeBoat !== null) {
      if (this.activeBoat === 'banana' || this.activeBoat === 'kapal') {
        // Banana Boat & Perahu Wisata run autonomously (NPC-driven); player rides as passenger
        const isKapal = this.activeBoat === 'kapal';
        r.sprinting = false;
        r.stamina = Math.min(1, r.stamina + 0.25 * dt);
        this.bananaAutoPhase += dt;

        const turnLimitX = isKapal ? 285 : 270;
        if (this.bananaAutoDir === -1 && this.x < -turnLimitX) this.bananaAutoDir = 1;
        else if (this.bananaAutoDir === 1 && this.x > turnLimitX) this.bananaAutoDir = -1;

        const laneZ = isKapal
          ? this.bananaAutoDir === -1
            ? 303.5
            : 312.5
          : this.bananaAutoDir === -1
            ? 301.5
            : 310.5;
        const targetZ =
          laneZ +
          (isKapal
            ? Math.sin(this.bananaAutoPhase * 0.35) * 1.4
            : Math.sin(this.bananaAutoPhase * 0.85) * 4.8);
        const lookAheadX = this.x + this.bananaAutoDir * (isKapal ? 32 : 28);
        const desiredYaw = Math.atan2(lookAheadX - this.x, targetZ - this.z);
        let yawDiff = desiredYaw - this.yaw;
        while (yawDiff > Math.PI) yawDiff -= Math.PI * 2;
        while (yawDiff < -Math.PI) yawDiff += Math.PI * 2;

        const maxTurn = (isKapal ? 0.85 : 1.55) * dt;
        const turnStep = THREE.MathUtils.clamp(yawDiff, -maxTurn, maxTurn);
        this.yaw += turnStep;

        const autoTargetSpd = isKapal
          ? Math.abs(yawDiff) > 0.45
            ? 4.2
            : 6.8 + Math.sin(this.bananaAutoPhase * 0.4) * 0.4
          : Math.abs(yawDiff) > 0.45
            ? 9.5
            : 14.5 + Math.sin(this.bananaAutoPhase * 0.9) * 1.6;
        r.speed += (autoTargetSpd - r.speed) * Math.min(1, (isKapal ? 1.8 : 2.6) * dt);

        const targetRoll = isKapal
          ? THREE.MathUtils.clamp(-yawDiff * 0.16, -0.08, 0.08) +
            Math.sin(this.bananaAutoPhase * 1.4) * 0.025
          : THREE.MathUtils.clamp(-yawDiff * 0.55, -0.26, 0.26) +
            Math.sin(this.bananaAutoPhase * 2.5) * 0.08;
        this.boatRoll += (targetRoll - this.boatRoll) * Math.min(1, (isKapal ? 4.5 : 6.5) * dt);

        const fwdX = Math.sin(this.yaw);
        const fwdZ = Math.cos(this.yaw);
        this.x = THREE.MathUtils.clamp(this.x + fwdX * r.speed * dt, -350, 350);
        this.z = THREE.MathUtils.clamp(this.z + fwdZ * r.speed * dt, 289.5, 320.5);
        this.y = isKapal
          ? -0.14 + Math.sin(this.bananaAutoPhase * 2.2) * 0.04
          : -0.14 + Math.abs(Math.sin(this.bananaAutoPhase * 3.8)) * 0.075;
        this.pitchSlope = 0;
        this.currentZone = '06 / WISATA AIR KALIMALANG';

        const kmh = Math.abs(r.speed) * 3.6;
        this.stats.distanceKm += (Math.abs(r.speed) * dt) / 1000;
        this.speedSum += kmh;
        this.speedSamples++;
        this.stats.avgSpeedKmh = this.speedSum / this.speedSamples;
        if (kmh > this.stats.maxSpeedKmh) this.stats.maxSpeedKmh = kmh;
        return;
      }

      const topBoat = 20.0;
      const sprintBoat = 27.0;
      const accel = 14.5;
      const steerRate = 1.85;

      r.sprinting = input.sprint && input.pedal && r.stamina > 0.05;
      if (r.sprinting) r.stamina = Math.max(0, r.stamina - 0.06 * dt);
      else r.stamina = Math.min(1, r.stamina + 0.25 * dt);

      const targetSpd = input.pedal
        ? r.sprinting
          ? sprintBoat
          : topBoat
        : input.brake
          ? -4.5
          : 0;
      r.speed += (targetSpd - r.speed) * Math.min(1, (input.pedal || input.brake ? accel * 0.14 : 1.4) * dt);
      if (Math.abs(r.speed) < 0.05 && !input.pedal && !input.brake) r.speed = 0;

      const steerFactor = THREE.MathUtils.clamp(Math.abs(r.speed) / 4.0, 0.25, 1.0);
      this.yaw -= input.steer * steerRate * steerFactor * dt;
      const targetRoll = input.steer * 0.18 * steerFactor;
      this.boatRoll += (targetRoll - this.boatRoll) * Math.min(1, 8 * dt);

      const fwdX = Math.sin(this.yaw);
      const fwdZ = Math.cos(this.yaw);
      this.x = THREE.MathUtils.clamp(this.x + fwdX * r.speed * dt, -360, 360);
      this.z = THREE.MathUtils.clamp(this.z + fwdZ * r.speed * dt, 288.5, 321.5);
      // Collide Speed Boat with 12 canal bridge piers, 4 AI watercrafts, and wooden jetty edge
      const boatR = 1.4;
      for (const bx of BRIDGE_XS) {
        for (const pz of [290, 320]) {
          for (const side of [-1, 1]) {
            const px = bx + side * 4.2;
            const dx = this.x - px;
            const dz = this.z - pz;
            const dist = Math.hypot(dx, dz);
            const minR = boatR + 1.6;
            if (dist < minR && dist > 1e-4) {
              this.x = px + (dx / dist) * minR;
              this.z = pz + (dz / dist) * minR;
              r.speed *= 0.45;
            }
          }
        }
      }
      for (const wc of world.watercrafts) {
        if (!wc.group.visible) continue;
        const wcZ = wc.group.position.z;
        const dx = this.x - wc.x;
        const dz = this.z - wcZ;
        const dist = Math.hypot(dx, dz);
        const minR = boatR + 2.4;
        if (dist < minR && dist > 1e-4) {
          this.x = wc.x + (dx / dist) * minR;
          this.z = wcZ + (dz / dist) * minR;
          r.speed *= 0.55;
        }
      }
      if (Math.abs(this.x - 55) < 5.5 && this.z > 320.6) {
        this.z = 320.6;
        r.speed *= 0.5;
      }
      this.y = -0.14 + Math.sin(this.elapsedTime * 3.2) * 0.05;
      this.pitchSlope = 0;
      this.currentZone = '06 / WISATA AIR KALIMALANG';

      const kmh = Math.abs(r.speed) * 3.6;
      this.stats.distanceKm += (Math.abs(r.speed) * dt) / 1000;
      this.speedSum += kmh;
      this.speedSamples++;
      this.stats.avgSpeedKmh = this.speedSum / this.speedSamples;
      if (kmh > this.stats.maxSpeedKmh) this.stats.maxSpeedKmh = kmh;
      return;
    }

    const bikeSteerMult =
      (r.bikeType === 'seli'
        ? 1.24
        : r.bikeType === 'mtb'
          ? 1.18
          : r.bikeType === 'commuter'
            ? 1.16
            : r.bikeType === 'kopling'
              ? 1.10
              : r.bikeType === 'fixie'
                ? 1.12
                : r.bikeType === 'gravel'
                  ? 1.12
                  : 1.0) * (this.courierMode && r.bikeType === 'seli' ? 1.15 : 1.0);
    const bikeHopVel =
      r.bikeType === 'seli'
        ? 8.2
        : r.bikeType === 'mtb'
          ? 7.8
          : r.bikeType === 'gravel'
            ? 7.4
            : r.bikeType === 'commuter'
              ? 7.3
              : r.bikeType === 'fixie'
                ? 6.9
                : r.bikeType === 'kopling'
                  ? 6.2
                  : 6.7;

    if (input.bell && r.bellCooldown <= 0) {
      r.bellCooldown = 0.6;
      const { reacted, telolet } = world.ringBell(this.x, this.z, this.onFlyover);
      callbacks.onBell(reacted);
      if (telolet) {
        callbacks.onTelolet?.();
      }

      if (this.coffeeCooldown <= 0) {
        for (const cz of world.coffeeZones) {
          if (Math.hypot(this.x - cz.x, this.z - cz.z) < cz.radius) {
            this.coffeeCooldown = 14.0;
            r.stamina = Math.min(1, r.stamina + 0.4);
            r.boostTimer = Math.max(r.boostTimer, 1.8);
            callbacks.onCoffeeBoost(cz.name);
            break;
          }
        }
      }
    }

    if (this.onFoot) {
      // On-foot walking / jogging / jumping physics
      if (input.hop && r.hopY <= 0.01 && r.hopCooldown <= 0) {
        r.hopVel = 6.2;
        r.hopY = 0.02;
        this.stats.bunnyhops++;
        callbacks.onHop();
      }
      if (r.hopY > 0 || r.hopVel !== 0) {
        r.hopVel -= 19.0 * dt;
        r.hopY += r.hopVel * dt;
        if (r.hopY <= 0) {
          r.hopY = 0;
          r.hopVel = 0;
          r.hopCooldown = 0.22;
          callbacks.onLand();
        }
      }

      if (this.secretTurbo) {
        r.stamina = 1.0;
        r.sprinting = input.pedal;
      } else {
        r.sprinting = input.sprint && input.pedal && r.stamina > 0.05;
        if (r.sprinting) {
          r.stamina = Math.max(0, r.stamina - 0.08 * dt);
        } else {
          r.stamina = Math.min(1, r.stamina + 0.22 * dt);
        }
      }

      const targetSpeed = this.secretTurbo
        ? input.pedal
          ? 16.0
          : input.brake
            ? -3.0
            : 0
        : input.pedal
          ? r.sprinting
            ? 7.0
            : 3.8
          : input.brake
            ? -2.2
            : 0;
      r.speed += (targetSpeed - r.speed) * Math.min(1, 10 * dt);
      if (Math.abs(r.speed) < 0.05 && targetSpeed === 0) r.speed = 0;
      r.coasting = false;
      r.lean = 0;
      r.steerAngle = 0;
      r.wheelieAngle = 0;
      r.skidding = false;
      r.skidAngle = 0;
      r.drafting = false;
      this.currentSurface = getFreeRoamSurface(this.x, this.z, this.onFlyover);

      this.yaw -= input.steer * 2.6 * dt;
      if (Math.abs(r.speed) > 0.15) {
        this.walkPhase += Math.abs(r.speed) * 2.6 * dt;
      }
    } else {
      if (input.hop && r.hopY <= 0.01 && r.hopCooldown <= 0 && r.speed > 2.5 && r.stamina > 0.08) {
        r.hopVel = bikeHopVel;
        r.hopY = 0.02;
        r.stamina = Math.max(0, r.stamina - 0.07);
        this.stats.bunnyhops++;
        callbacks.onHop();
      }

      if (r.hopY > 0 || r.hopVel !== 0) {
        r.hopVel -= 19.0 * dt;
        r.hopY += r.hopVel * dt;
        r.hopPitch += (-THREE.MathUtils.clamp(r.hopVel * 0.055, -0.14, 0.34) - r.hopPitch) * 14 * dt;
        if (r.hopY <= 0) {
          r.hopY = 0;
          r.hopVel = 0;
          r.hopCooldown = 0.25;
          callbacks.onLand();
        }
      } else {
        r.hopPitch += (0 - r.hopPitch) * 14 * dt;
      }

      const canWheelie = input.wheelie && r.hopY <= 0.02 && r.speed > 4.5 && r.stamina > 0.1;
      if (canWheelie) {
        r.wheelieAngle += (0.42 - r.wheelieAngle) * 10 * dt;
        r.stamina = Math.max(0, r.stamina - 0.1 * dt);
        r.wheelieHoldTimer += dt;
        this.stats.wheelieSeconds += dt;
        this.wheelieBonusTimer += dt;
        if (this.wheelieBonusTimer >= 1.15) {
          this.wheelieBonusTimer = 0;
          this.addCombo(t('combo_wheelie'), 0.12, 0, callbacks);
          callbacks.onWheelieBonus();
        }
      } else {
        r.wheelieAngle += (0 - r.wheelieAngle) * 12 * dt;
        r.wheelieHoldTimer = 0;
        this.wheelieBonusTimer = 0;
      }

      const slope = THREE.MathUtils.clamp(this.pitchSlope, -0.22, 0.22);
      const wantsSprint = input.sprint && input.pedal && r.stamina > 0.05;
      r.sprinting = wantsSprint || this.secretTurbo;
      r.coasting =
        r.bikeType === 'fixie'
          ? false
          : !this.secretTurbo && !input.pedal && !input.brake && r.speed > 1.0;

      if (this.secretTurbo) {
        r.stamina = 1.0;
      } else if (wantsSprint) {
        const climbDrain = 1 + THREE.MathUtils.clamp(slope, 0, 0.18) * 2.5;
        r.stamina = Math.max(0, r.stamina - 0.22 * climbDrain * dt);
      } else {
        const regen = r.coasting && slope < -0.02 ? 0.26 : r.coasting ? 0.21 : 0.16;
        r.stamina = Math.min(1, r.stamina + regen * dt);
      }
      const fatigueMult = !this.secretTurbo && !wantsSprint && r.stamina < 0.14 ? 0.9 : 1.0;

      // Slipstream Drafting behind Roaming Peloton Anomali on Jl. Ahmad Yani
      r.drafting = false;
      if (!this.onFlyover && r.speed > 6) {
        const myFwdX = Math.sin(this.yaw);
        const myFwdZ = Math.cos(this.yaw);
        for (const rp of world.roamingPleton) {
          const dx = rp.x - this.x;
          const dz = rp.z - this.z;
          const dist = Math.hypot(dx, dz);
          if (dist > 1.8 && dist < 13.5) {
            const align = (dx * myFwdX + dz * myFwdZ) / dist;
            const headingDot = Math.sin(rp.yaw) * myFwdX + Math.cos(rp.yaw) * myFwdZ;
            if (align > 0.72 && headingDot > 0.7) {
              r.drafting = true;
              r.stamina = Math.min(1, r.stamina + 0.08 * dt);
              break;
            }
          }
        }
      }

      this.currentSurface = getFreeRoamSurface(this.x, this.z, this.onFlyover);
      const onSidewalk =
        !this.onFlyover && this.currentSurface === 'asphalt' && world.isOnSidewalk(this.x, this.z);
      if (
        (this.currentSurface === 'river' || this.currentSurface === 'mud') &&
        Math.abs(r.speed) > 4.2 &&
        this.splashCooldown <= 0
      ) {
        this.splashCooldown = 1.6;
        callbacks.onWaterSplash(this.currentSurface === 'mud');
      }

      const bikeProf =
        r.bikeType === 'roadbike'
          ? { pMult: 1.0, cdaMult: 0.86, climbMult: 3.3, rollAsph: 0.28, topFlat: 26.8 }
          : r.bikeType === 'gravel'
            ? { pMult: 1.04, cdaMult: 0.96, climbMult: 3.5, rollAsph: 0.34, topFlat: 25.8 }
            : r.bikeType === 'mtb'
              ? { pMult: 1.08, cdaMult: 1.04, climbMult: 3.1, rollAsph: 0.36, topFlat: 25.2 }
              : r.bikeType === 'commuter'
                ? { pMult: 1.03, cdaMult: 1.02, climbMult: 3.4, rollAsph: 0.33, topFlat: 25.1 }
                : r.bikeType === 'kopling'
                  ? { pMult: 0.98, cdaMult: 1.14, climbMult: 3.1, rollAsph: 0.36, topFlat: 22.8 }
                  : r.bikeType === 'fixie'
                  ? { pMult: 1.06, cdaMult: 1.0, climbMult: 4.4, rollAsph: 0.32, topFlat: 25.4 }
                  : { pMult: 0.96, cdaMult: 1.12, climbMult: 3.8, rollAsph: 0.36, topFlat: 24.0 };

      let driveEff = 1.0;
      let roll = bikeProf.rollAsph + (isWet ? 0.09 : 0);
      let linDrag = 0;
      let quadDrag = 0;

      if (this.currentSurface === 'gravel') {
        if (r.bikeType === 'mtb') {
          driveEff = 1.05;
          roll = 0.36;
        } else if (r.bikeType === 'gravel') {
          driveEff = 1.02;
          roll = 0.4;
        } else if (r.bikeType === 'roadbike') {
          driveEff = 0.72;
          roll = 1.45;
          linDrag = 0.08;
        } else {
          driveEff = 0.78;
          roll = 1.15;
          linDrag = 0.05;
        }
      } else if (this.currentSurface === 'mud') {
        if (r.bikeType === 'mtb') {
          driveEff = 1.0;
          roll = 0.45;
          linDrag = 0.015;
        } else if (r.bikeType === 'gravel') {
          driveEff = 0.96;
          roll = 0.55;
          linDrag = 0.03;
        } else if (r.bikeType === 'roadbike') {
          driveEff = 0.46;
          roll = 2.6;
          linDrag = isWet ? 0.44 : 0.36;
          if (input.pedal && r.speed > 3.0) r.wobbleTimer = Math.max(r.wobbleTimer, 0.14);
        } else {
          driveEff = 0.52;
          roll = 2.2;
          linDrag = isWet ? 0.34 : 0.28;
          if (input.pedal && r.speed > 3.0) r.wobbleTimer = Math.max(r.wobbleTimer, 0.14);
        }
      } else if (this.currentSurface === 'river') {
        if (r.bikeType === 'mtb') {
          driveEff = 0.9;
          roll = 0.68;
          linDrag = 0.04;
          quadDrag = 0.01;
        } else if (r.bikeType === 'gravel') {
          driveEff = 0.84;
          roll = 0.8;
          linDrag = 0.06;
          quadDrag = 0.014;
        } else {
          driveEff = 0.44;
          roll = 2.0;
          linDrag = 0.18;
          quadDrag = 0.045;
        }
      } else if (this.currentSurface === 'bridge') {
        driveEff = r.bikeType === 'gravel' || r.bikeType === 'mtb' ? 1.0 : 0.95;
        roll = r.bikeType === 'gravel' || r.bikeType === 'mtb' ? 0.38 : 0.52;
      } else if (onSidewalk) {
        driveEff = r.bikeType === 'gravel' || r.bikeType === 'mtb' ? 1.0 : 0.94;
        roll = r.bikeType === 'gravel' || r.bikeType === 'mtb' ? 0.36 : 0.56;
      }

      if (input.brake) {
        if (r.speed > 0.35) {
          const brakeDecel = (isWet ? 13.5 : 19.0) + (r.skidding ? 3.2 : 0);
          r.speed = Math.max(0, r.speed - brakeDecel * dt);
        } else {
          r.speed = Math.max(-3.5, r.speed - 7.5 * dt);
        }
      } else {
        const basePower = this.secretTurbo
          ? input.pedal || input.sprint
            ? 560
            : 300
          : (wantsSprint ? 248 : input.pedal ? 112 : 0) * bikeProf.pMult * fatigueMult * driveEff;
        const pickupFloor = r.bikeType === 'fixie' ? 2.8 : 3.2;
        const fixieCourierBoost = this.courierMode && r.bikeType === 'fixie' && Math.abs(r.speed) < 10.5 ? 1.18 : 1.0;
        const driveForce = basePower > 0 ? (basePower * fixieCourierBoost) / Math.max(Math.abs(r.speed), pickupFloor) : 0;
        const boostForce = (r.boostTimer > 0 ? 4.8 : 0) + (this.coffeeBuffTimer > 0 ? 1.8 : 0);
        const gradeForce = -9.81 * slope * (slope > 0 ? bikeProf.climbMult : 3.1);
        const cda =
          0.0155 *
          bikeProf.cdaMult *
          (r.drafting ? 0.66 : 1.0) *
          (r.wheelieAngle > 0.12 ? 1.22 : 1.0);
        const aeroForce = (cda + quadDrag) * r.speed * Math.abs(r.speed);
        const rollingForce = Math.abs(r.speed) > 0.1 ? Math.sign(r.speed) * roll : 0;
        const mudForce = linDrag * r.speed;
        const cornerDrag =
          Math.abs(r.lean) *
          Math.abs(r.lean) *
          Math.abs(r.speed) *
          (isWet || this.currentSurface === 'mud' ? 1.15 : 0.72);

        r.speed +=
          (driveForce +
            boostForce +
            gradeForce -
            aeroForce -
            rollingForce -
            mudForce -
            cornerDrag * Math.sign(r.speed)) *
          dt;

        if (!input.pedal && !wantsSprint && !this.secretTurbo && Math.abs(r.speed) < 0.12 && Math.abs(slope) < 0.015) {
          r.speed = 0;
        }
      }

      const downhillBonus = slope < -0.01 ? Math.min(6.5, -slope * 55) : 0;
      const maxCap = this.secretTurbo
        ? 45.0
        : bikeProf.topFlat +
          downhillBonus +
          (r.boostTimer > 0 ? 3.5 : 0) +
          (this.coffeeBuffTimer > 0 ? 1.6 : 0) +
          (r.drafting ? 2.0 : 0);
      r.speed = THREE.MathUtils.clamp(r.speed, -3.2, maxCap);

      if (r.bikeType === 'fixie' && input.brake && Math.abs(input.steer) > 0.25 && r.speed > 7 && r.hopY <= 0.02) {
        r.skidding = true;
        r.skidAngle += (-input.steer * 0.34 - r.skidAngle) * 14 * dt;
        callbacks.onSkid(new THREE.Vector3(this.x, this.y, this.z));
      } else {
        r.skidding = false;
        r.skidAngle += (0 - r.skidAngle) * 10 * dt;
      }

      const speedFactor = THREE.MathUtils.clamp(Math.abs(r.speed) / 7.5, 0.28, 1.0);
      const turnDir = r.speed < -0.2 ? -1 : 1;
      const turnRate = 1.95 * bikeSteerMult * speedFactor * (r.skidding ? 1.25 : 1.0);
      this.yaw -= input.steer * turnRate * turnDir * dt;
      r.lean += (input.steer * 0.36 * speedFactor - r.lean) * 8 * dt;
      r.steerAngle += (input.steer * 0.26 - r.steerAngle) * 10 * dt;
    }

    const prevX = this.x;
    const prevZ = this.z;
    const fwdX = Math.sin(this.yaw);
    const fwdZ = Math.cos(this.yaw);
    const moveDist = Math.abs(r.speed) * dt;
    const substeps = Math.min(6, Math.max(1, Math.ceil(moveDist / 0.45)));
    const subDx = (fwdX * r.speed * dt) / substeps;
    const subDz = (fwdZ * r.speed * dt) / substeps;
    const preSpeed = Math.abs(r.speed);
    let worldCol = { hit: false, normalX: 0, normalZ: 0, maxPen: 0 };

    for (let sStep = 0; sStep < substeps; sStep++) {
      const stepPrevX = this.x;
      const stepPrevZ = this.z;
      this.x += subDx;
      this.z += subDz;

      if (!this.onFlyover) {
        if (
          Math.abs(this.x - FLYOVER_X) < 6.4 &&
          ((this.z >= FLYOVER_Z_MIN - 2 && this.z <= FLYOVER_Z_MIN + 6) ||
            (this.z >= FLYOVER_Z_MAX - 6 && this.z <= FLYOVER_Z_MAX + 2))
        ) {
          this.onFlyover = true;
        }
      } else {
        this.x = THREE.MathUtils.clamp(this.x, FLYOVER_X - 6.1, FLYOVER_X + 6.1);
        if (this.z < FLYOVER_Z_MIN - 2 || this.z > FLYOVER_Z_MAX + 2) {
          this.onFlyover = false;
        }
      }

      this.x = THREE.MathUtils.clamp(this.x, -468, 375);
      this.z = THREE.MathUtils.clamp(this.z, -345, 355);

      const prevBridgeX =
        !this.onFlyover && stepPrevZ >= 272 && stepPrevZ <= 338
          ? BRIDGE_XS.find((bx) => Math.abs(stepPrevX - bx) < 6.5)
          : undefined;
      if (prevBridgeX !== undefined && this.z >= 272 && this.z <= 338) {
        this.x = THREE.MathUtils.clamp(this.x, prevBridgeX - 6.1, prevBridgeX + 6.1);
      }
      const prevOnPier =
        !this.onFlyover && Math.abs(stepPrevX - 55) < 4.8 && stepPrevZ >= 322.5 && stepPrevZ <= 338.0;
      if (prevOnPier && this.z < 328) {
        this.x = THREE.MathUtils.clamp(this.x, 50.6, 59.4);
        this.z = Math.max(322.8, this.z);
      }

      const onBridge = BRIDGE_XS.some((bx) => Math.abs(this.x - bx) < 6.5);
      const onPier = !this.onFlyover && Math.abs(this.x - 55) < 4.8 && this.z >= 322.5 && this.z <= 338.0;
      if (!this.onFlyover && !onBridge && !onPier && this.z > 282 && this.z < 328) {
        if (this.z < 305) this.z = 282;
        else this.z = 328;
      }

      if (!this.onFlyover && !isOnForestBridge(stepPrevX, stepPrevZ) && isOnForestBridge(this.x, this.z)) {
        const bz = this.z < 0 ? -215 : 205;
        if (Math.abs(stepPrevZ - bz) > 2.85) {
          this.z = bz + Math.sign(stepPrevZ - bz) * 3.25;
          r.speed *= 0.6;
        }
      }

      if (!this.onFlyover) {
        const col = this.resolveWorldCollisions(world, this.onFoot ? 0.55 : 0.85);
        if (col.hit) {
          worldCol = col;
        }
      }
      if (this.activeClubRace?.kind === 'gravel_loop') {
        this.x = THREE.MathUtils.clamp(this.x, -467, -297.2);
        this.z = THREE.MathUtils.clamp(this.z, -260, 240);
      }
    }

    const onBridge = BRIDGE_XS.some((bx) => Math.abs(this.x - bx) < 6.5);
    const onPier = !this.onFlyover && Math.abs(this.x - 55) < 4.8 && this.z >= 322.5 && this.z <= 338.0;

    if (onPier) {
      this.y = 0.24;
      this.pitchSlope = 0;
    } else if (this.onFlyover) {
      this.y = getFlyoverHeight(this.z);
      const dz = 0.5;
      const dh = getFlyoverHeight(this.z + fwdZ * dz) - getFlyoverHeight(this.z - fwdZ * dz);
      this.pitchSlope = dh / (2 * dz);
    } else if (onBridge && this.z >= 272 && this.z <= 338) {
      this.y = getBridgeHeight(this.z);
      const dz = 0.5;
      const dh = getBridgeHeight(this.z + fwdZ * dz) - getBridgeHeight(this.z - fwdZ * dz);
      this.pitchSlope = dh / (2 * dz);
    } else if (isOnForestBridge(this.x, this.z)) {
      const bz = this.z < 0 ? -215 : 205;
      this.z = THREE.MathUtils.clamp(this.z, bz - 2.75, bz + 2.75);
      this.y = getForestBridgeY(this.x, this.z);
      const d = 0.5;
      const dh =
        getForestBridgeY(this.x + fwdX * d, this.z + fwdZ * d) -
        getForestBridgeY(this.x - fwdX * d, this.z - fwdZ * d);
      this.pitchSlope = dh / (2 * d);
    } else if (isInForest(this.x, this.z)) {
      this.y = getForestTerrainY(this.x, this.z);
      const d = 0.5;
      const dh =
        getForestTerrainY(this.x + fwdX * d, this.z + fwdZ * d) -
        getForestTerrainY(this.x - fwdX * d, this.z - fwdZ * d);
      this.pitchSlope = dh / (2 * d);
    } else {
      const targetY = world.isOnSidewalk(this.x, this.z) ? 0.22 : 0.05;
      this.y += (targetY - this.y) * Math.min(1, 18 * dt);
      this.pitchSlope = 0;
    }

    if (
      !this.onFoot &&
      !this.onFlyover &&
      worldCol.hit &&
      worldCol.maxPen >= 0.04 &&
      preSpeed >= 11.2 &&
      -(fwdX * worldCol.normalX + fwdZ * worldCol.normalZ) >= 0.58
    ) {
      this.triggerCrash(callbacks, preSpeed);
      return;
    }

    if (!this.onFlyover) {
      for (const ramp of world.ramps) {
        const cosR = Math.cos(ramp.rotY);
        const sinR = Math.sin(ramp.rotY);
        const dx = this.x - ramp.x;
        const dz = this.z - ramp.z;
        const lx = dx * cosR - dz * sinR;
        const lz = dx * sinR + dz * cosR;
        const pDx = prevX - ramp.x;
        const pDz = prevZ - ramp.z;
        const prevLz = pDx * sinR + pDz * cosR;

        if (Math.abs(lx) < ramp.halfW && lz >= -ramp.halfL && lz <= ramp.halfL) {
          if (prevLz >= ramp.halfL - 0.15 && lz > ramp.halfL - 0.45 && r.hopY < ramp.height * 0.7) {
            const pushDist = ramp.halfL + 0.55;
            this.x = ramp.x + lx * cosR + pushDist * sinR;
            this.z = ramp.z - lx * sinR + pushDist * cosR;
            r.speed *= 0.45;
            continue;
          }
          const u = THREE.MathUtils.clamp((lz + ramp.halfL) / (2 * ramp.halfL), 0, 1);
          const rampSurfY = (isInForest(this.x, this.z) ? getForestTerrainY(this.x, this.z) : 0.05) + u * ramp.height;
          this.y = Math.max(this.y, rampSurfY);

          const align = fwdX * sinR + fwdZ * cosR;
          if (!this.onFoot && ramp.cooldown <= 0 && lz > ramp.halfL - 1.1 && align > 0.5 && r.speed > 5.0) {
            ramp.cooldown = 1.6;
            r.hopVel = Math.max(r.hopVel, 9.6);
            r.hopY = Math.max(r.hopY, ramp.height * 0.9);
            this.stats.bunnyhops++;
            this.addCombo(t('combo_ramp'), 0.14, 1.2, callbacks);
            if (this.activeMission && this.activeMission.kind === 'ramps') {
              this.missionProgress++;
              if (this.missionProgress >= this.activeMission.targetCount) {
                const done = this.activeMission;
                this.activeMission = null;
                this.stats.missionsDone = (this.stats.missionsDone ?? 0) + 1;
                r.stamina = 1.0;
                r.boostTimer = Math.max(r.boostTimer, 2.2);
                callbacks.onMissionComplete(done);
              }
            }
            callbacks.onRampLaunch();
          }
        }
      }
    }

    for (const v of world.vehicles) {
      if (v.loopS !== undefined) {
        if (this.onFlyover) continue;
        const vx = v.worldX ?? 0;
        const vz = v.worldZ ?? 0;
        const vyaw = v.yaw ?? 0;
        const dx = this.x - vx;
        const dz = this.z - vz;
        const sinV = Math.sin(vyaw);
        const cosV = Math.cos(vyaw);
        const localFwd = dx * sinV + dz * cosV;
        const localSide = dx * cosV - dz * sinV;
        const playerRad = this.onFoot ? 0.45 : 0.55;
        const vClearH = v.kind === 'car' ? 2.4 : 1.35;
        const adSide = Math.abs(localSide);
        const adFwd = Math.abs(localFwd);
        if (adSide < v.halfW + playerRad && adFwd < v.halfL + playerRad && r.hopY < vClearH) {
          const penSide = v.halfW + playerRad - adSide;
          const penFwd = v.halfL + playerRad - adFwd;
          if (penSide < penFwd) {
            const push = (localSide >= 0 ? 1 : -1) * (penSide + 0.06);
            this.x += cosV * push;
            this.z -= sinV * push;
          } else {
            const push = (localFwd >= 0 ? 1 : -1) * (penFwd + 0.06);
            this.x += sinV * push;
            this.z += cosV * push;
          }
          if (v.hitCooldown <= 0) {
            v.hitCooldown = 1.2;
            if (!this.onFoot && preSpeed >= 10.5) {
              this.triggerCrash(callbacks, preSpeed);
              return;
            }
            r.speed *= 0.65;
            r.wobbleTimer = 0.45;
            this.comboCount = 0;
            this.comboTimer = 0;
            callbacks.onTrafficBump(v.kind);
          }
        } else if (
          !this.onFoot &&
          r.speed > 9 &&
          v.closeCallCooldown <= 0 &&
          v.hitCooldown <= 0 &&
          adSide < v.halfW + 1.45 &&
          adFwd < v.halfL + 1.45
        ) {
          v.closeCallCooldown = 2.6;
          this.stats.nearMisses++;
          if (this.activeMission?.kind === 'nearmiss') {
            this.missionProgress++;
          }
          const missKind = v.variant === 'emak' ? 'emak' : v.kind;
          this.addCombo(missKind === 'emak' ? t('combo_emak') : t('combo_near_miss'), 0.14, 0.85, callbacks);
          callbacks.onNearMiss(missKind, this.comboCount);
        }
        continue;
      }
      const vOnFly = Math.abs(v.fixedCoord - FLYOVER_X) < 10 && v.axis === 'z';
      if (vOnFly !== this.onFlyover) continue;
      const vx = v.axis === 'x' ? v.pos : v.fixedCoord + v.latShift;
      const vz = v.axis === 'z' ? v.pos : v.fixedCoord + v.latShift;
      const halfX = v.axis === 'x' ? v.halfL : v.halfW;
      const halfZ = v.axis === 'z' ? v.halfL : v.halfW;
      const playerRad = this.onFoot ? 0.45 : 0.55;
      const adx = Math.abs(this.x - vx);
      const adz = Math.abs(this.z - vz);
      const vClearH = v.kind === 'car' ? 2.4 : 1.35;
      if (adx < halfX + playerRad && adz < halfZ + playerRad && r.hopY < vClearH) {
        const penX = halfX + playerRad - adx;
        const penZ = halfZ + playerRad - adz;
        if (penX < penZ) {
          this.x = vx + (this.x >= vx ? 1 : -1) * (halfX + playerRad + 0.05);
        } else {
          this.z = vz + (this.z >= vz ? 1 : -1) * (halfZ + playerRad + 0.05);
        }
        if (v.hitCooldown <= 0) {
          v.hitCooldown = 1.2;
          if (!this.onFoot && preSpeed >= 10.5) {
            this.triggerCrash(callbacks, preSpeed);
            return;
          }
          r.speed *= 0.65;
          r.wobbleTimer = 0.45;
          this.comboCount = 0;
          this.comboTimer = 0;
          callbacks.onTrafficBump(v.kind);
        }
      } else if (
        !this.onFoot &&
        r.speed > 9 &&
        v.closeCallCooldown <= 0 &&
        v.hitCooldown <= 0 &&
        adx < halfX + 1.45 &&
        adz < halfZ + 1.45
      ) {
        v.closeCallCooldown = 2.6;
        this.stats.nearMisses++;
        if (this.activeMission?.kind === 'nearmiss') {
          this.missionProgress++;
        }
        const missKind = v.variant === 'emak' ? 'emak' : v.kind;
        this.addCombo(missKind === 'emak' ? t('combo_emak') : t('combo_near_miss'), 0.14, 0.85, callbacks);
        callbacks.onNearMiss(missKind, this.comboCount);
      }
    }

    for (const bus of world.cityBuses) {
      if (this.onFlyover) continue;
      const dx = this.x - bus.x;
      const dz = this.z - bus.z;
      const sinB = Math.sin(bus.yaw);
      const cosB = Math.cos(bus.yaw);
      const fwd = dx * sinB + dz * cosB;
      const side = dx * cosB - dz * sinB;
      const adSide = Math.abs(side);
      const adFwd = Math.abs(fwd);
      const playerRad = this.onFoot ? 0.45 : 0.55;
      if (adSide < bus.halfW + playerRad && adFwd < bus.halfL + playerRad && r.hopY < 3.2) {
        const penSide = bus.halfW + playerRad - adSide;
        const penFwd = bus.halfL + playerRad - adFwd;
        let newSide = side;
        let newFwd = fwd;
        if (penSide < penFwd) {
          newSide = (side >= 0 ? 1 : -1) * (bus.halfW + playerRad + 0.05);
        } else {
          newFwd = (fwd >= 0 ? 1 : -1) * (bus.halfL + playerRad + 0.05);
        }
        this.x = bus.x + newFwd * sinB + newSide * cosB;
        this.z = bus.z + newFwd * cosB - newSide * sinB;
        if (bus.hitCooldown <= 0) {
          bus.hitCooldown = 1.2;
          if (!this.onFoot && preSpeed >= 10.5) {
            this.triggerCrash(callbacks, preSpeed);
            return;
          }
          r.speed *= 0.65;
          r.wobbleTimer = 0.45;
          this.comboCount = 0;
          this.comboTimer = 0;
          callbacks.onTrafficBump('car');
        }
      } else if (
        !this.onFoot &&
        r.speed > 9 &&
        bus.closeCallCooldown <= 0 &&
        bus.hitCooldown <= 0 &&
        adSide < bus.halfW + 1.45 &&
        adFwd < bus.halfL + 1.45
      ) {
        bus.closeCallCooldown = 2.6;
        this.stats.nearMisses++;
        if (this.activeMission?.kind === 'nearmiss') {
          this.missionProgress++;
        }
        this.addCombo(t('combo_near_miss'), 0.14, 0.85, callbacks);
        callbacks.onNearMiss('car', this.comboCount);
      }
    }

    // Gang Harapan Polisi Tidur & Kucing Oren
    if (!this.onFlyover && !this.onFoot) {
      for (const gb of world.gangBumps) {
        if (gb.cooldown <= 0 && Math.abs(this.x - gb.x) < 0.7 && Math.abs(this.z - gb.z) < 2.4 && r.speed > 4) {
          gb.cooldown = 1.5;
          if (r.hopY > 0.2) {
            this.addCombo(t('combo_bump'), 0.12, 0.9, callbacks);
            callbacks.onSpeedBumpClear();
          } else {
            r.speed *= 0.78;
            r.wobbleTimer = 0.3;
            callbacks.onSpeedBumpHit();
          }
        }
      }
      for (const cat of world.gangCats) {
        if (cat.cooldown <= 0 && Math.hypot(this.x - cat.x, this.z - cat.z) < 1.15 && r.speed > 4) {
          cat.cooldown = 2.0;
          if (r.hopY > 0.25) {
            this.addCombo(t('combo_cat'), 0.16, 1.1, callbacks);
            callbacks.onCatClear();
          } else {
            if (preSpeed >= 11.8) {
              this.triggerCrash(callbacks, preSpeed);
              return;
            }
            r.speed *= 0.65;
            r.wobbleTimer = 0.45;
            callbacks.onCatHit();
          }
        }
      }
    }

    // Forest Fallen Logs
    if (isInForest(this.x, this.z) && !this.onFoot && r.speed > 4) {
      for (const fl of world.forestLogs) {
        if (
          fl.cooldown <= 0 &&
          obbIntersectsCircle(this.x, this.z, 0.35, {
            x: fl.x,
            z: fl.z,
            halfW: 2.2,
            halfL: 0.28,
            rotY: fl.yaw,
          })
        ) {
          fl.cooldown = 1.6;
          if (r.hopY > 0.22) {
            this.addCombo(t('combo_log'), 0.14, 1.0, callbacks);
            callbacks.onLogClear();
          } else {
            if (preSpeed >= 11.8) {
              this.triggerCrash(callbacks, preSpeed);
              return;
            }
            r.speed *= r.bikeType === 'mtb' ? 0.88 : r.bikeType === 'gravel' ? 0.84 : 0.68;
            r.wobbleTimer = 0.35;
            callbacks.onLogHit();
          }
        }
      }
    }

    // Crossing Wildlife (Hutan Kota, Kampung & Alun-Alun)
    if (!this.onFlyover && !this.onFoot && r.speed > 4) {
      for (const w of world.wildlife) {
        if (w.cooldown <= 0 && Math.hypot(this.x - w.x, this.z - w.z) < 1.35) {
          w.cooldown = 2.4;
          const animalLabel = localizeWildlifeLabel(w.kind);
          if (r.hopY > 0.22) {
            this.addCombo(t('combo_wild', { animal: animalLabel }), 0.16, 1.1, callbacks);
            callbacks.onWildlifeClear(animalLabel);
          } else {
            if (preSpeed >= 11.8) {
              this.triggerCrash(callbacks, preSpeed);
              return;
            }
            r.speed *= 0.68;
            r.wobbleTimer = 0.45;
            callbacks.onWildlifeHit(animalLabel);
          }
        }
      }
    }

    // Forest Easter Eggs (Bigfoot, Pocong, Kuntilanak)
    if (isInForest(this.x, this.z)) {
      const eggDetectDist = world.isNightMode ? 28 : 20;
      for (const eg of world.easterEggs) {
        const dist = Math.hypot(this.x - eg.x, this.z - eg.z);
        if (eg.cooldown <= 0 && dist < eggDetectDist) {
          eg.cooldown = 16.0;
          eg.alertTimer = 4.5;
          const firstTime = !eg.discovered;
          eg.discovered = true;
          r.stamina = Math.min(1, r.stamina + 0.35);
          r.boostTimer = Math.max(r.boostTimer, 2.4);
          const foundCount = world.easterEggs.filter((item) => item.discovered).length;
          callbacks.onEasterEggSpot?.(eg.kind, localizeEasterEggLabel(eg.kind), foundCount, world.easterEggs.length, firstTime);
        }
        if (
          eg.kind === 'kuntilanak' &&
          this.kuntilanakScareCooldown <= 0 &&
          dist < 3.4
        ) {
          this.kuntilanakScareCooldown = 8.0;
          eg.alertTimer = 5.0;
          r.wobbleTimer = Math.max(r.wobbleTimer, 0.55);
          callbacks.onKuntilanakHit?.();
        }
      }
    }

    // CFD Photographers
    for (const ph of world.photographers) {
      if (ph.cooldown <= 0 && Math.hypot(this.x - ph.x, this.z - ph.z) < 14 && (r.speed > 13.5 || r.hopY > 0.2 || r.wheelieAngle > 0.15)) {
        ph.cooldown = 12.0;
        ph.flashTimer = 0.18;
        ph.flashMesh.visible = true;
        this.stats.photosTaken++;
        this.addCombo(t('combo_photo'), 0.18, 0.9, callbacks);
        callbacks.onPhotoSnap('cfd', 'Fotografer CFD');
      }
    }

    // Strava-style Sprint / KOM Segments
    if (this.onFoot && this.activeSegment) {
      this.activeSegment = null;
      this.segmentTimer = 0;
    }
    if (!this.courierMode && !this.onFoot) {
      if (this.activeSegment) {
        this.segmentTimer += dt;
        const dFin = Math.hypot(this.x - this.activeSegment.finishX, this.z - this.activeSegment.finishZ);
        if (dFin < 12.5 && (!this.activeSegment.onFlyover || this.onFlyover)) {
          const seg = this.activeSegment;
          const timeSec = this.segmentTimer;
          this.activeSegment = null;
          this.segmentTimer = 0;
          this.segmentCooldown = 3.0;
          const medal =
            timeSec <= seg.goldSec
              ? 'GOLD'
              : timeSec <= seg.silverSec
                ? 'SILVER'
                : timeSec <= seg.bronzeSec
                  ? 'BRONZE'
                  : null;
          const prevPb = this.segmentPbs[seg.id];
          const isPb = prevPb === undefined || timeSec < prevPb;
          if (isPb) {
            this.segmentPbs[seg.id] = timeSec;
            this.saveSegmentPbs();
          }
          this.stats.segmentsCleared = (this.stats.segmentsCleared ?? 0) + 1;
          r.stamina = 1.0;
          r.boostTimer = Math.max(r.boostTimer, 2.0);
          callbacks.onSegmentFinish(seg, timeSec, medal, isPb);
        } else if (this.segmentTimer > 90) {
          this.activeSegment = null;
          this.segmentTimer = 0;
        }
      } else if (this.segmentCooldown <= 0 && r.speed > 5) {
        for (const seg of world.segments) {
          if (seg.onFlyover && !this.onFlyover) continue;
          if (Math.hypot(this.x - seg.startX, this.z - seg.startZ) < 11.5) {
            this.activeSegment = seg;
            this.segmentTimer = 0;
            callbacks.onSegmentStart(seg);
            break;
          }
        }
      }
    }

    // Active Mini-Mission Timer & Completion
    if (!this.courierMode && this.activeMission) {
      this.missionTimer -= dt;
      if (this.activeMission.kind === 'nearmiss') {
        if (this.missionProgress >= this.activeMission.targetCount) {
          const done = this.activeMission;
          this.activeMission = null;
          this.stats.missionsDone = (this.stats.missionsDone ?? 0) + 1;
          r.stamina = 1.0;
          r.boostTimer = Math.max(r.boostTimer, 2.2);
          callbacks.onMissionComplete(done);
        } else if (this.missionTimer <= 0) {
          const failed = this.activeMission;
          this.activeMission = null;
          callbacks.onMissionFail(failed);
        }
      } else if (this.activeMission.kind === 'goto') {
        const useWp2 = this.activeMission.waypoint2 && this.missionStage === 1;
        const tx = useWp2 ? this.activeMission.waypoint2!.x : this.activeMission.targetX;
        const tz = useWp2 ? this.activeMission.waypoint2!.z : this.activeMission.targetZ;
        if (Math.hypot(this.x - tx, this.z - tz) < 15.0) {
          if (this.activeMission.waypoint2 && this.missionStage === 0) {
            this.missionStage = 1;
            this.missionProgress = 1;
          } else {
            const done = this.activeMission;
            this.activeMission = null;
            this.stats.missionsDone = (this.stats.missionsDone ?? 0) + 1;
            r.stamina = 1.0;
            r.boostTimer = Math.max(r.boostTimer, 2.2);
            callbacks.onMissionComplete(done);
          }
        } else if (this.missionTimer <= 0) {
          const failed = this.activeMission;
          this.activeMission = null;
          callbacks.onMissionFail(failed);
        }
      } else if (this.missionTimer <= 0) {
        const failed = this.activeMission;
        this.activeMission = null;
        callbacks.onMissionFail(failed);
      }
    }

    const newZone = getFreeRoamZone(this.x, this.z, this.onFlyover);
    if (newZone !== this.currentZone) {
      this.currentZone = newZone;
      callbacks.onZoneChange(newZone);
    }

    const kmh = Math.abs(r.speed) * 3.6;
    this.stats.distanceKm += (Math.abs(r.speed) * dt) / 1000;
    if (kmh > this.stats.maxSpeedKmh) this.stats.maxSpeedKmh = kmh;
    this.speedSum += kmh;
    this.speedSamples++;
    this.stats.avgSpeedKmh = this.speedSum / Math.max(1, this.speedSamples);

    r.wheelAngle += (r.speed / (r.bikeType === 'seli' ? 0.27 : 0.42)) * dt;
    if (!r.coasting && Math.abs(r.speed) > 0.3) {
      const cadenceMult = r.sprinting ? 1.2 : 0.95;
      const climbCadence = 1 - THREE.MathUtils.clamp(this.pitchSlope, 0, 0.16) * 2.2;
      const pedalRate = Math.min(11.5, Math.max(2.0, Math.abs(r.speed) * 0.52 * cadenceMult * climbCadence));
      r.pedalPhase += pedalRate * dt;
    }
  }

  startClubRace(kind: ClubRaceKind, world: FreeRoamWorld, callbacks: FreeRoamCallbacks): void {
    if (this.isOnline || this.activeClubRace) return;
    const rawPts = kind === 'bekasi_loop' ? world.bekasiLoopPoints : world.gravelLoopPoints;
    if (rawPts.length < 6) return;

    const wasOnFoot = this.onFoot;
    this.activeMission = null;
    this.activeSegment = null;
    this.activeBoat = null;
    this.ownedBoatTicket = null;
    this.onFoot = false;
    this.bikeFallen = false;
    this.bikeFallAngle = 0;
    this.mountState = 'none';
    this.onFlyover = false;
    if (wasOnFoot) {
      callbacks.onMount();
    }

    const totalLaps: 1 = 1;
    const curve = new THREE.CatmullRomCurve3(rawPts, true, 'catmullrom', 0.45);
    const curveLen = curve.getLength();
    const cpCount = kind === 'bekasi_loop' ? 20 : 16;
    const waypoints: THREE.Vector3[] = [];
    for (let i = 0; i < cpCount; i++) {
      const p = curve.getPointAt(i / cpCount);
      const y = kind === 'gravel_loop' ? (isOnForestBridge(p.x, p.z) ? getForestBridgeY(p.x, p.z) : getForestTerrainY(p.x, p.z)) : 0.05;
      waypoints.push(new THREE.Vector3(p.x, y, p.z));
    }

    const startPt = waypoints[0];
    const nextPt = waypoints[1];
    const startYaw = Math.atan2(nextPt.x - startPt.x, nextPt.z - startPt.z);
    this.x = startPt.x;
    this.z = startPt.z;
    this.y = startPt.y;
    this.yaw = startYaw;
    this.player.speed = 0;
    this.player.stamina = 1.0;

    world.setOfflineClubHubsVisible(false);
    world.setGravelRaceBarriersVisible(kind === 'gravel_loop');

    const rivalSpecs: Array<{ name: string; isLeader: boolean; bike: BikeType; cyclist: CyclistId; pace: number }> =
      kind === 'bekasi_loop'
        ? [
            { name: 'Bang Rey', isLeader: true, bike: 'roadbike', cyclist: 'cyclist-1', pace: 16.4 },
            { name: 'Vino', isLeader: false, bike: 'fixie', cyclist: 'cyclist-2', pace: 15.6 },
            { name: 'Nadia', isLeader: false, bike: 'roadbike', cyclist: 'cyclist-female-1', pace: 15.1 },
            { name: 'Bima', isLeader: false, bike: 'fixie', cyclist: 'cyclist-3', pace: 14.5 },
            { name: 'Sinta', isLeader: false, bike: 'seli', cyclist: 'cyclist-female-2', pace: 13.8 },
          ]
        : [
            { name: 'Mbak Nisa', isLeader: true, bike: 'gravel', cyclist: 'cyclist-female-2', pace: 13.6 },
            { name: 'Dimas', isLeader: false, bike: 'mtb', cyclist: 'cyclist-3', pace: 13.0 },
            { name: 'Clara', isLeader: false, bike: 'mtb', cyclist: 'cyclist-female-3', pace: 12.4 },
            { name: 'Fajar', isLeader: false, bike: 'gravel', cyclist: 'cyclist-4', pace: 11.8 },
          ];

    const aiRacers = rivalSpecs.map((sp, idx) => {
      const state: RacerState = {
        id: 400 + idx,
        name: sp.name,
        isPlayer: false,
        bikeType: sp.bike,
        cyclistId: sp.cyclist,
        jerseyColor: sp.isLeader ? '#f59e0b' : '#2563eb',
        accentColor: '#ffffff',
        totalS: 0,
        lat: 0,
        latVel: 0,
        steerAngle: 0,
        speed: 0,
        stamina: 1,
        lean: 0,
        sprinting: false,
        coasting: false,
        drafting: false,
        draftTargetId: -1,
        boostTimer: 0,
        wobbleTimer: 0,
        pedalPhase: idx * 0.7,
        wheelAngle: 0,
        hopY: 0,
        hopVel: 0,
        hopPitch: 0,
        hopCooldown: 0,
        shortcutId: -1,
        shortcutS: 0,
        shortcutLat: 0,
        surfaceY: 0,
        bellCooldown: 0,
        wheelieAngle: 0,
        wheelieHoldTimer: 0,
        skidAngle: 0,
        skidding: false,
        celebrating: false,
        finished: false,
        finishTime: 0,
        targetLat: 0,
        aiBasePace: sp.pace,
        aiLaneTimer: 0,
        aiSkill: sp.isLeader ? 0.96 : 0.82,
        rank: idx + 1,
      };
      const mesh = new CyclistMesh(world.group, state);
      const latOff = (idx % 2 === 0 ? -1 : 1) * (1.2 + Math.floor(idx / 2) * 0.8);
      const s = Math.max(0.5, curveLen - (idx + 1) * 2.2);
      const pos = curve.getPointAt((s % curveLen) / curveLen);
      const tan = curve.getTangentAt((s % curveLen) / curveLen);
      const py = kind === 'gravel_loop' ? (isOnForestBridge(pos.x, pos.z) ? getForestBridgeY(pos.x, pos.z) : getForestTerrainY(pos.x, pos.z)) : 0.05;
      mesh.updateWorld(state, new THREE.Vector3(pos.x - tan.z * latOff, py, pos.z + tan.x * latOff), Math.atan2(tan.x, tan.z), 0);
      return {
        name: sp.name,
        isLeader: sp.isLeader,
        bikeType: sp.bike,
        cyclistId: sp.cyclist,
        mesh,
        state,
        s: -(idx + 1) * 2.2,
        latOff,
        baseSpeed: sp.pace,
        lap: 1,
        finished: false,
        finishTime: 0,
      };
    });

    this.activeClubRace = {
      kind,
      totalLaps,
      lap: 1,
      checkpointIdx: 1,
      waypoints,
      curve,
      curveLen,
      aiRacers,
      elapsedSec: 0,
      countdownSec: 3.0,
      lastCountdownNum: 4,
      playerRank: 1,
      totalRacers: aiRacers.length + 1,
      playerProgress: 0,
    };

    const cp = waypoints[1];
    const cpNext = waypoints[2];
    world.updateClubCheckpointVisuals(cp, cpNext, cpNext);
    callbacks.onClubRaceStart?.(kind, totalLaps, aiRacers.length);
  }

  cancelClubRace(world: FreeRoamWorld, callbacks: FreeRoamCallbacks): void {
    if (!this.activeClubRace) return;
    if (this.clubCountdownClearTimer !== null) {
      window.clearTimeout(this.clubCountdownClearTimer);
      this.clubCountdownClearTimer = null;
    }
    for (const ai of this.activeClubRace.aiRacers) {
      ai.mesh.dispose();
    }
    this.activeClubRace = null;
    world.setOfflineClubHubsVisible(!this.isOnline);
    world.setGravelRaceBarriersVisible(false);
    world.updateClubCheckpointVisuals(null, null, null);
    callbacks.onClubRaceCountdown?.(null);
    callbacks.onClubRaceCancel?.();
  }

  private stepClubRace(dt: number, world: FreeRoamWorld, callbacks: FreeRoamCallbacks): void {
    const race = this.activeClubRace;
    if (!race) return;

    if (race.countdownSec > 0) {
      race.countdownSec = Math.max(0, race.countdownSec - dt);
      const ceilNum = Math.ceil(race.countdownSec);
      if (ceilNum !== race.lastCountdownNum) {
        race.lastCountdownNum = ceilNum;
        callbacks.onClubRaceCountdown?.(ceilNum > 0 ? String(ceilNum) : 'GO!');
      }
      if (race.countdownSec <= 0) {
        if (this.clubCountdownClearTimer !== null) {
          window.clearTimeout(this.clubCountdownClearTimer);
        }
        this.clubCountdownClearTimer = window.setTimeout(() => {
          this.clubCountdownClearTimer = null;
          callbacks.onClubRaceCountdown?.(null);
        }, 650);
      }
      return;
    }

    race.elapsedSec += dt;

    // Advance AI racers along loop curve
    for (const ai of race.aiRacers) {
      if (!ai.finished) {
        const targetSpd = ai.baseSpeed + Math.sin(race.elapsedSec * 0.7 + ai.state.id) * 0.9;
        ai.state.speed += (targetSpd - ai.state.speed) * Math.min(1, 2.5 * dt);
        ai.s += ai.state.speed * dt;
        if (ai.s >= race.curveLen * race.totalLaps) {
          ai.finished = true;
          ai.finishTime = race.elapsedSec;
        }
      } else {
        ai.state.speed *= Math.exp(-2 * dt);
      }
      const wrappedS = ((ai.s % race.curveLen) + race.curveLen) % race.curveLen;
      const u = wrappedS / race.curveLen;
      const pos = race.curve.getPointAt(u);
      const tan = race.curve.getTangentAt(u);
      const wx = pos.x - tan.z * ai.latOff;
      const wz = pos.z + tan.x * ai.latOff;
      const wy =
        race.kind === 'gravel_loop'
          ? isOnForestBridge(wx, wz)
            ? getForestBridgeY(wx, wz)
            : getForestTerrainY(wx, wz)
          : 0.05;
      ai.state.wheelAngle += (ai.state.speed / 0.42) * dt;
      ai.state.pedalPhase += Math.min(10, Math.max(2, ai.state.speed * 0.5)) * dt;
      ai.mesh.updateWorld(ai.state, new THREE.Vector3(wx, wy, wz), Math.atan2(tan.x, tan.z), 0);
    }

    // Check player checkpoint crossing
    const cp = race.waypoints[race.checkpointIdx];
    const hitRadius = race.kind === 'bekasi_loop' ? 12.5 : 9.5;
    if (Math.hypot(this.x - cp.x, this.z - cp.z) <= hitRadius) {
      if (race.checkpointIdx === 0) {
        // Crossed start/finish line after completing full lap
        race.lap++;
        if (race.lap > race.totalLaps) {
          const finishTime = race.elapsedSec;
          const rank = 1 + race.aiRacers.filter((a) => a.finished).length;
          const total = race.totalRacers;
          const pbKey = race.kind === 'bekasi_loop' ? 'tibatiba_club_bekasi_pb' : 'tibatiba_club_gravel_pb';
          let isPb = false;
          try {
            const prev = Number(localStorage.getItem(pbKey) || '0');
            if (!prev || finishTime < prev) {
              localStorage.setItem(pbKey, finishTime.toFixed(2));
              isPb = true;
            }
          } catch {
            // ignore
          }
          for (const ai of race.aiRacers) {
            ai.mesh.dispose();
          }
          this.activeClubRace = null;
          world.setOfflineClubHubsVisible(!this.isOnline);
          world.setGravelRaceBarriersVisible(false);
          world.updateClubCheckpointVisuals(null, null, null);
          this.player.boostTimer = Math.max(this.player.boostTimer, 2.0);
          callbacks.onClubRaceFinish?.(race.kind, rank, total, finishTime, isPb);
          return;
        }
        race.checkpointIdx = 1;
        callbacks.onClubRaceLap?.(race.lap, race.totalLaps);
      } else {
        race.checkpointIdx = (race.checkpointIdx + 1) % race.waypoints.length;
      }
      const nextCp = race.waypoints[race.checkpointIdx];
      const lookCp = race.waypoints[(race.checkpointIdx + 1) % race.waypoints.length];
      world.updateClubCheckpointVisuals(nextCp, lookCp, lookCp);
    }

    const activeCp = race.waypoints[race.checkpointIdx];
    const prevCp = race.waypoints[(race.checkpointIdx - 1 + race.waypoints.length) % race.waypoints.length];
    const segLen = Math.max(1, Math.hypot(activeCp.x - prevCp.x, activeCp.z - prevCp.z));
    const distToCp = Math.hypot(activeCp.x - this.x, activeCp.z - this.z);
    const segFrac = THREE.MathUtils.clamp(1 - distToCp / segLen, 0, 0.99);
    const completedCps = race.checkpointIdx === 0 ? race.waypoints.length - 1 : race.checkpointIdx - 1;
    race.playerProgress =
      ((race.lap - 1) + (completedCps + segFrac) / race.waypoints.length) * race.curveLen;
    let rank = 1;
    for (const ai of race.aiRacers) {
      if (ai.finished || ai.s > race.playerProgress) rank++;
    }
    race.playerRank = rank;
  }
}
