import * as THREE from 'three';
import { CyclistMesh } from './cyclist';
import { RaceInput } from './race';
import { createContactShadowMaterial } from './shadows';
import { BikeType, RaceStats, RacerState, TimeOfDay, WeatherMode } from './types';
import { buildVehicleMesh, VehicleVariant } from './vehicles';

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
  kind: 'goto' | 'ramps';
  targetX: number;
  targetZ: number;
  targetCount: number;
  timeLimitSec: number;
}

export interface InteractPrompt {
  kind: 'rack' | 'shop' | 'mission' | 'photo';
  text: string;
  targetName: string;
}

export interface CompassTarget {
  x: number;
  z: number;
  label: string;
  dist: number;
  deg: number;
  kind: 'mission' | 'segment' | 'spot' | 'bike';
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
  onShopOrder: (shopName: string, item: string) => void;
  onLogHit: () => void;
  onLogClear: () => void;
  onWildlifeHit: (animalName: string) => void;
  onWildlifeClear: (animalName: string) => void;
  onWaterSplash: (isMud: boolean) => void;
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
  leg: 0 | 1;
}

interface ForestLog {
  x: number;
  z: number;
  yaw: number;
  cooldown: number;
}

interface ForestWildlife {
  kind: 'rusa' | 'biawak' | 'babi' | 'monyet';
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
  legs: THREE.Object3D[];
}

interface FreeRoamPed {
  axis: 'x' | 'z';
  dir: 1 | -1;
  pos: number;
  minPos: number;
  maxPos: number;
  fixedCoord: number;
  baseCoord: number;
  dodgeOffset: number;
  dodgeTimer: number;
  speed: number;
  phase: number;
}

interface TrafficLightRig {
  rMat: THREE.MeshBasicMaterial;
  yMat: THREE.MeshBasicMaterial;
  gMat: THREE.MeshBasicMaterial;
  phase: number;
}

interface BirdSeed {
  cx: number;
  cz: number;
  radius: number;
  y: number;
  speed: number;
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
  wake: THREE.Mesh;
  banana?: THREE.Group;
  bananaWake?: THREE.Mesh;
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

export function isOnForestBridge(x: number, z: number): boolean {
  if (z >= -218.2 && z <= -211.8 && Math.abs(x - getForestRiverX(-215)) < 13.5) return true;
  if (z >= 201.8 && z <= 208.2 && Math.abs(x - getForestRiverX(205)) < 13.5) return true;
  return false;
}

export function getForestBridgeY(x: number, z: number): number {
  const rx = z < 0 ? getForestRiverX(-215) : getForestRiverX(205);
  const u = THREE.MathUtils.clamp(Math.abs(x - rx) / 13.5, 0, 1);
  return 0.75 + Math.cos(u * Math.PI * 0.5) * 0.55;
}

export function getForestTerrainY(x: number, z: number): number {
  if (!isInForest(x, z)) return 0;
  const edgeEast = THREE.MathUtils.clamp((FOREST_X_MAX - x) / 16, 0, 1);
  const edgeN = THREE.MathUtils.clamp((z - FOREST_Z_MIN) / 16, 0, 1);
  const edgeS = THREE.MathUtils.clamp((FOREST_Z_MAX - z) / 16, 0, 1);
  const edgeFade = Math.min(edgeEast, edgeN, edgeS);

  const dRiv = Math.abs(x - getForestRiverX(z));
  const riverT = 1 - THREE.MathUtils.clamp(dRiv / 12.5, 0, 1);
  const fordDepth = Math.abs(z) < 14 ? -0.18 : -0.46;
  const riverDip = riverT * riverT * fordDepth;

  const bankFactor = THREE.MathUtils.clamp((dRiv - 10) / 10, 0, 1);
  const dx1 = x + 435;
  const dz1 = z + 125;
  const hill1 = 2.3 * Math.exp(-(dx1 * dx1 + dz1 * dz1) / 1450);
  const dx2 = x + 435;
  const dz2 = z - 115;
  const hill2 = 2.0 * Math.exp(-(dx2 * dx2 + dz2 * dz2) / 1450);
  const rollers = Math.sin(z * 0.055) * 0.42 + Math.cos(x * 0.06) * 0.32;

  return edgeFade * (bankFactor * (hill1 + hill2 + rollers)) + riverDip;
}

export type FreeRoamSurface = 'asphalt' | 'gravel' | 'mud' | 'river' | 'bridge';

export function getFreeRoamSurface(x: number, z: number, onFlyover: boolean): FreeRoamSurface {
  if (onFlyover || !isInForest(x, z)) return 'asphalt';
  if (isOnForestBridge(x, z)) return 'bridge';
  if (Math.abs(x - getForestRiverX(z)) < 8.8) return 'river';
  if (Math.hypot(x + 440, z - 88) < 9.0 || Math.hypot(x + 328, z + 90) < 9.0) return 'mud';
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

  ctx.fillStyle = '#f1f5f9';
  for (let y = 12; y < 256; y += 64) {
    ctx.fillRect(81, y, 3, 34);
    ctx.fillRect(172, y, 3, 34);
  }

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
  ctx.fillStyle = '#e2e8f0';
  for (let i = 28; i < 228; i += 24) {
    ctx.fillRect(i, 8, 12, 20);
    ctx.fillRect(i, 228, 12, 20);
    ctx.fillRect(8, i, 20, 12);
    ctx.fillRect(228, i, 20, 12);
  }
  const tex = new THREE.CanvasTexture(cv);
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

  // Continuous straight green bike lane along the top (-Z) edge
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 4, 256, 2);
  ctx.fillStyle = '#198448';
  ctx.fillRect(0, 6, 256, 32);
  ctx.fillStyle = '#e2e8f0';
  ctx.fillRect(0, 38, 256, 3);

  // Zebra crosswalks on West, East, and South Flyover mouth
  for (let i = 48; i < 240; i += 24) {
    ctx.fillRect(8, i, 20, 12);
    ctx.fillRect(228, i, 20, 12);
  }
  for (let i = 36; i < 220; i += 24) {
    ctx.fillRect(i, 228, 12, 20);
  }

  const tex = new THREE.CanvasTexture(cv);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeConblockTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#635b52';
  ctx.fillRect(0, 0, 128, 128);
  const shades = ['#8c8277', '#7d746a', '#998e82', '#857b70'];
  const rows = 8;
  const cols = 4;
  const bw = 128 / cols;
  const bh = 128 / rows;
  for (let r = 0; r < rows; r++) {
    const shift = (r % 2) * (bw * 0.5);
    for (let c = -1; c <= cols; c++) {
      ctx.fillStyle = shades[(r * 3 + c + 8) % shades.length];
      ctx.fillRect(c * bw + shift + 1.5, r * bh + 1.5, bw - 3, bh - 3);
    }
  }
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeGravelTrailTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#8b6844';
  ctx.fillRect(0, 0, 128, 128);
  const tones = ['#735334', '#a17c55', '#684c30', '#b38e66', '#5e462e'];
  for (let i = 0; i < 420; i++) {
    const x = (i * 53) % 128;
    const y = (i * 97) % 128;
    const sz = 1.5 + (i % 3);
    ctx.fillStyle = tones[i % tones.length];
    ctx.fillRect(x, y, sz, sz);
  }
  // Dual tire track ruts
  ctx.fillStyle = 'rgba(65, 45, 25, 0.28)';
  ctx.fillRect(32, 0, 14, 128);
  ctx.fillRect(82, 0, 14, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeWorldSidewalkMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    uniforms: {},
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

        if (n.y > 0.65) {
          vec2 tile = abs(fract(vWorldPos.xz / 0.65) - 0.5);
          float mortar = smoothstep(0.45, 0.49, max(tile.x, tile.y));
          vec3 col = mix(vec3(0.76, 0.74, 0.69), vec3(0.64, 0.62, 0.58), mortar * 0.68);

          float inGuide = step(9.45, dRoad) * step(dRoad, 10.05);
          float guideDots = 0.88 + 0.12 * sin(coord * 18.0);
          col = mix(col, vec3(0.88, 0.69, 0.18) * guideDots, inGuide);

          if (dRoad < 8.45) {
            float kanstin = step(0.5, fract(coord * 0.45));
            col = mix(vec3(0.14, 0.16, 0.20), vec3(0.92, 0.94, 0.96), kanstin);
          }
          gl_FragColor = vec4(col, 1.0);
        } else {
          float stripe = step(0.5, fract(coord * 0.45));
          vec3 curb = mix(vec3(0.14, 0.16, 0.20), vec3(0.92, 0.94, 0.96), stripe);
          gl_FragColor = vec4(curb * 0.88, 1.0);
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

function makeRukoBekasiTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 128;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = '#efe5d6';
  ctx.fillRect(0, 0, 128, 128);

  // Rolling door ground floor
  ctx.fillStyle = '#64748b';
  ctx.fillRect(10, 76, 108, 50);
  ctx.fillStyle = '#475569';
  for (let y = 82; y < 124; y += 6) ctx.fillRect(12, y, 104, 2);

  // Shop canopy awning
  ctx.fillStyle = '#c83e37';
  ctx.fillRect(4, 66, 120, 12);

  // Upper floor windows & AC units
  for (const wx of [16, 50, 84]) {
    ctx.fillStyle = '#3b6487';
    ctx.fillRect(wx, 18, 26, 32);
    ctx.fillStyle = '#7bb8e0';
    ctx.fillRect(wx + 3, 21, 20, 14);
  }
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(22, 54, 14, 8);
  ctx.fillRect(90, 54, 14, 8);

  const tex = new THREE.CanvasTexture(cv);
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
  readonly interactShops: Array<{ name: string; item: string; x: number; z: number; radius: number }> = [];
  readonly bikeRacks: Array<{ name: string; x: number; z: number }> = [];
  readonly missionBoards: Array<{ name: string; x: number; z: number }> = [];
  readonly segments: StravaSegment[] = [];
  readonly gangBumps: GangSpeedBump[] = [];
  readonly gangCats: GangCat[] = [];
  readonly photographers: RoamPhotographer[] = [];
  readonly roamingPleton: RoamAnomalyRider[] = [];
  readonly forestLogs: ForestLog[] = [];
  readonly wildlife: ForestWildlife[] = [];
  readonly gravelMinimapPoints: Array<[number, number]> = [];
  readonly forestRiverMinimapPoints: Array<[number, number]> = [];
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
  readonly ramps: Array<{ x: number; z: number; halfW: number; halfL: number; cooldown: number }> = [];
  readonly aabbs: AABBCollider[] = [];
  readonly circles: CircleCollider[] = [];
  readonly vehicles: FreeRoamVehicle[] = [];
  private readonly peds: FreeRoamPed[] = [];
  private readonly shopFronts: Array<{ x: number; z: number; fx: number; fz: number }> = [];
  private readonly sidewalkBoxes: Array<{ minX: number; maxX: number; minZ: number; maxZ: number }> = [];
  private readonly shopGlassMats: THREE.MeshStandardMaterial[] = [];
  private lampHeadMat: THREE.MeshBasicMaterial | null = null;
  private lampPoolMat: THREE.MeshBasicMaterial | null = null;
  private lampPoolsInst: THREE.InstancedMesh | null = null;

  private readonly roadMat: THREE.MeshStandardMaterial;
  private readonly roadMats: THREE.MeshStandardMaterial[] = [];
  private readonly waterMat: THREE.ShaderMaterial;
  private readonly pyramidLedMats: THREE.MeshBasicMaterial[] = [];
  private readonly trafficLights: TrafficLightRig[] = [];
  private readonly lrtTrains: Array<{ group: THREE.Group; x: number; dir: 1 | -1; speed: number }> = [];
  private readonly birdLeftInst: THREE.InstancedMesh;
  private readonly birdRightInst: THREE.InstancedMesh;
  private readonly birdSeeds: BirdSeed[] = [];
  private readonly anglers: AnglerAnim[] = [];
  private readonly watercrafts: WatercraftAnim[] = [];

  private readonly pedTorsoInst: THREE.InstancedMesh;
  private readonly pedHeadInst: THREE.InstancedMesh;
  private readonly pedLegLInst: THREE.InstancedMesh;
  private readonly pedLegRInst: THREE.InstancedMesh;
  private readonly pedArmLInst: THREE.InstancedMesh;
  private readonly pedArmRInst: THREE.InstancedMesh;
  private readonly pedShoeLInst: THREE.InstancedMesh;
  private readonly pedShoeRInst: THREE.InstancedMesh;
  private readonly pedShadowInst: THREE.InstancedMesh;
  private readonly dummy = new THREE.Object3D();

  constructor() {
    this.dummy.rotation.order = 'YXZ';

    const groundGeo = new THREE.PlaneGeometry(2800, 2800);
    groundGeo.rotateX(-Math.PI / 2);
    const groundMat = new THREE.MeshStandardMaterial({
      color: 0x5d7357,
      roughness: 0.95,
      metalness: 0.02,
    });
    const ground = new THREE.Mesh(groundGeo, groundMat);
    ground.position.y = -0.35;
    this.group.add(ground);

    const baseRoadTex = makeAsphaltRoadTexture();
    this.roadMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: baseRoadTex,
      roughness: 0.86,
      metalness: 0.08,
    });

    const plazaMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makePlazaIntersectionTexture(),
      roughness: 0.86,
    });
    this.roadMats.push(this.roadMat, plazaMat);

    const conblockTex = makeConblockTexture();
    const conblockMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: conblockTex,
      roughness: 0.92,
    });

    const sidewalkMat = makeWorldSidewalkMaterial();

    this.waterMat = new THREE.ShaderMaterial({
      uniforms: { uTime: { value: 0 } },
      vertexShader: /* glsl */ `
        varying vec3 vWorldPos;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorldPos = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp;
        }
      `,
      fragmentShader: /* glsl */ `
        uniform float uTime;
        varying vec3 vWorldPos;
        void main() {
          float w1 = sin(vWorldPos.x * 0.28 - uTime * 2.1 + sin(vWorldPos.z * 0.35) * 1.4) * 0.5 + 0.5;
          float w2 = cos(vWorldPos.z * 0.52 + uTime * 1.4 + vWorldPos.x * 0.11) * 0.5 + 0.5;
          float ripple = sin(vWorldPos.x * 1.15 - uTime * 3.0 + vWorldPos.z * 0.9) * 0.5 + 0.5;

          vec3 deep = vec3(0.06, 0.27, 0.36);
          vec3 crest = vec3(0.16, 0.50, 0.64);
          vec3 col = mix(deep, crest, w1 * w2 * 0.58 + ripple * 0.14);

          vec3 V = normalize(cameraPosition - vWorldPos);
          float fres = pow(1.0 - max(V.y, 0.0), 3.2);
          col = mix(col, vec3(0.56, 0.78, 0.90), fres * 0.34);

          float glint = pow(w1 * ripple, 5.0) * (0.28 + 0.45 * fres);
          col += vec3(0.95, 0.96, 0.88) * glint;

          if (vWorldPos.z > 283.0 && vWorldPos.z < 327.0) {
            float wallDist = min(abs(vWorldPos.z - 285.2), abs(vWorldPos.z - 324.8));
            float foam = smoothstep(0.95, 0.0, wallDist) * (0.45 + 0.55 * ripple);
            col = mix(col, vec3(0.74, 0.86, 0.90), foam * 0.45);
          }

          gl_FragColor = vec4(col, 1.0);
        }
      `,
    });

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
    this.buildDenseBekasiStreetscape();
    this.buildHutanKotaGravel();
    this.buildRppjGantries();
    this.buildTrafficLights();
    this.buildPolesAndWires();

    // 6 Discovery Spots, Segments, Racks, Drama & Roaming Peloton
    this.buildSpots();
    this.buildSegments();
    this.buildRacksAndMissionBoards();
    this.buildGangHarapanDrama();
    this.buildPhotographers();
    this.buildRoamingPleton();

    // Bustling Traffic, Pedestrians, Crowds & Morning Birds
    this.buildAmbientTraffic();
    this.buildStaticCrowds();

    const pedCount = 84;
    const torsoGeo = new THREE.BoxGeometry(0.42, 0.54, 0.24);
    const headGeo = new THREE.SphereGeometry(0.15, 8, 8);
    const legGeo = new THREE.CylinderGeometry(0.072, 0.056, 0.74, 6);
    legGeo.translate(0, -0.37, 0);
    const armGeo = new THREE.CylinderGeometry(0.052, 0.042, 0.50, 6);
    armGeo.translate(0, -0.23, 0);
    const shoeGeo = new THREE.BoxGeometry(0.11, 0.08, 0.22);
    shoeGeo.translate(0, -0.71, 0.05);
    const shadowGeo = new THREE.PlaneGeometry(0.68, 0.68);
    shadowGeo.rotateX(-Math.PI / 2);

    this.pedTorsoInst = new THREE.InstancedMesh(
      torsoGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 }),
      pedCount
    );
    this.pedHeadInst = new THREE.InstancedMesh(
      headGeo,
      new THREE.MeshStandardMaterial({ color: 0xd19c7c, roughness: 0.7 }),
      pedCount
    );
    const pedLegMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.8 });
    this.pedLegLInst = new THREE.InstancedMesh(legGeo, pedLegMat, pedCount);
    this.pedLegRInst = new THREE.InstancedMesh(legGeo, pedLegMat, pedCount);
    const pedArmMat = new THREE.MeshStandardMaterial({ color: 0xd19c7c, roughness: 0.75 });
    this.pedArmLInst = new THREE.InstancedMesh(armGeo, pedArmMat, pedCount);
    this.pedArmRInst = new THREE.InstancedMesh(armGeo, pedArmMat, pedCount);
    const pedShoeMat = new THREE.MeshStandardMaterial({ color: 0x181b22, roughness: 0.7 });
    this.pedShoeLInst = new THREE.InstancedMesh(shoeGeo, pedShoeMat, pedCount);
    this.pedShoeRInst = new THREE.InstancedMesh(shoeGeo, pedShoeMat, pedCount);
    this.pedShadowInst = new THREE.InstancedMesh(
      shadowGeo,
      createContactShadowMaterial(0.35),
      pedCount
    );
    for (const m of [
      this.pedTorsoInst,
      this.pedHeadInst,
      this.pedLegLInst,
      this.pedLegRInst,
      this.pedArmLInst,
      this.pedArmRInst,
      this.pedShoeLInst,
      this.pedShoeRInst,
      this.pedShadowInst,
    ]) {
      m.frustumCulled = false;
      this.group.add(m);
    }
    this.initPedestrians(pedCount);

    // Morning birds
    const birdCount = 24;
    const wingGeo = new THREE.BoxGeometry(0.5, 0.04, 0.18);
    wingGeo.translate(0.25, 0, 0);
    const birdMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
    this.birdLeftInst = new THREE.InstancedMesh(wingGeo, birdMat, birdCount);
    this.birdRightInst = new THREE.InstancedMesh(wingGeo, birdMat, birdCount);
    this.birdLeftInst.frustumCulled = false;
    this.birdRightInst.frustumCulled = false;
    this.group.add(this.birdLeftInst, this.birdRightInst);
    for (let i = 0; i < birdCount; i++) {
      this.birdSeeds.push({
        cx: ((i % 4) - 1.5) * 160,
        cz: (Math.floor(i / 4) - 2.5) * 130,
        radius: 42 + (i % 5) * 14,
        y: 28 + (i % 6) * 4,
        speed: 0.25 + (i % 4) * 0.05,
        phase: i * 1.15,
      });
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

    // Gang Harapan
    if (!allowGangHarapan && z > -152 - pad && z < -128 + pad && x > 10 && x < 270) return false;

    // Stadion Patriot & Tugu Patriot
    if (Math.hypot(x + 140, z + 140) < 68 + pad) return false;
    if (Math.hypot(x + 44, z + 44) < 15 + pad) return false;

    // Alun-Alun M. Hasibuan & Masjid Agung Al-Barkah
    if (x > -256 - pad && x < -28 + pad && z > 24 - pad && z < 236 + pad) return false;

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
    this.roadMats.push(mat);
    const geo = new THREE.PlaneGeometry(width, length);
    geo.rotateX(-Math.PI / 2);
    if (axis === 'x') geo.rotateY(Math.PI / 2);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(x, y, z);
    this.group.add(mesh);
  }

  private buildRoadGrid(
    baseRoadTex: THREE.CanvasTexture,
    plazaMat: THREE.MeshStandardMaterial,
    sidewalkMat: THREE.ShaderMaterial,
    conblockMat: THREE.MeshStandardMaterial
  ): void {
    this.addRoadStrip(-217, 0.04, -280, 16, 346, 'x', baseRoadTex);
    this.addRoadStrip(217, 0.04, -280, 16, 346, 'x', baseRoadTex);
    this.addRoadStrip(49, 0.04, 0, 16, 682, 'x', baseRoadTex);
    this.addRoadStrip(0, 0.04, 260, 16, 780, 'x', baseRoadTex);

    this.addRoadStrip(-280, 0.045, -44, 16, 632, 'z', baseRoadTex);
    this.addRoadStrip(280, 0.045, -44, 16, 632, 'z', baseRoadTex);
    this.addRoadStrip(0, 0.045, 18, 16, 512, 'z', baseRoadTex);
    this.addRoadStrip(0, 0.045, -342, 16, 40, 'z', baseRoadTex);

    const plazaGeo = new THREE.PlaneGeometry(20, 20);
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
            // Split around Bundaran & Flyover north connector (x = 140 +/- 8)
            addSpan((bundSeam + 132.0) * 0.5, sz, 132.0 - bundSeam, 4.2);
            addSpan(207.9, sz, 119.8, 4.2);
          }
        } else if (zRoad === 260 && sSide === -1) {
          // Split around Flyover south connector (x = 140 +/- 8)
          addSpan(72.1, sz, 119.8, 4.2);
          addSpan(207.9, sz, 119.8, 4.2);
        } else {
          addSpan(140, sz, 255.6, 4.2);
        }

        // Outer ends (west of -280 only outside Hutan Kota, and east of +280)
        if (zRoad !== 0) {
          addSpan(-341.1, sz, 97.8, 4.2);
        }
        addSpan(341.1, sz, 97.8, 4.2);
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
          addSpan(sx, (-362.0 + zBot) * 0.5, 4.2, zBot + 362.0);
        } else if (xRoad === 280 && sSide === -1) {
          // Gang Harapan entrance on West side of Jl. Harapan Indah
          addSpan(sx, -205.9, 4.2, 123.8);
          addSpan(sx, -74.1, 4.2, 123.8);
          addSpan(sx, -326.1, 4.2, 67.8);
        } else if (xRoad === -280 && sSide === -1) {
          // Leave opening for Hutan Kota North connector at z = -140 (+/- 7m)
          addSpan(sx, -207.4, 4.2, 120.8);
          addSpan(sx, -72.6, 4.2, 120.8);
          addSpan(sx, -326.1, 4.2, 67.8);
        } else {
          addSpan(sx, -140, 4.2, 255.6);
          addSpan(sx, -326.1, 4.2, 67.8);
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

    // 32 Intersection Corner Pads (4.2m x 4.2m) so corners connect seamlessly
    for (const [cx, cz] of crossings) {
      for (const sx of [-1, 1]) {
        for (const sz of [-1, 1]) {
          addSpan(cx + sx * 10.1, cz + sz * 10.1, 4.2, 4.2);
        }
      }
    }

    const swGeo = new THREE.BoxGeometry(1, 0.6, 1);
    const swInst = new THREE.InstancedMesh(swGeo, sidewalkMat, spans.length);
    swInst.frustumCulled = false;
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
    }

    // South Kalimalang Waterfront Bike Path (z = +342)
    const wfTex = conblockMat.map!.clone();
    wfTex.needsUpdate = true;
    wfTex.repeat.set(3, 180);
    const wfMat = conblockMat.clone();
    wfMat.map = wfTex;
    const wfGeo = new THREE.PlaneGeometry(10, 680);
    wfGeo.rotateX(-Math.PI / 2);
    wfGeo.rotateY(Math.PI / 2);
    const wf = new THREE.Mesh(wfGeo, wfMat);
    wf.position.set(0, 0.06, 342);
    this.group.add(wf);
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
    const waterGeo = new THREE.PlaneGeometry(880, 40.4);
    waterGeo.rotateX(-Math.PI / 2);
    const water = new THREE.Mesh(waterGeo, this.waterMat);
    water.position.set(0, -0.16, 305);
    this.group.add(water);

    const bankMat = new THREE.MeshStandardMaterial({ color: 0x9aa3ae, roughness: 0.85 });
    const railMat = new THREE.MeshStandardMaterial({ color: 0xc83e37, roughness: 0.6 });
    const spans: Array<[number, number]> = [
      [-430, -289],
      [-271, -9],
      [9, 271],
      [289, 430],
    ];
    for (const [x1, x2] of spans) {
      const len = x2 - x1;
      const cx = (x1 + x2) * 0.5;
      for (const bz of [284, 326]) {
        const wall = new THREE.Mesh(new THREE.BoxGeometry(len, 2.2, 2.4), bankMat);
        wall.position.set(cx, -0.7, bz);
        const rail = new THREE.Mesh(new THREE.BoxGeometry(len, 0.55, 0.3), railMat);
        rail.position.set(cx, 0.65, bz);
        this.group.add(wall, rail);
      }
    }

    const segs = 24;
    const halfW = 7.0;
    const bTex = baseRoadTex.clone();
    bTex.needsUpdate = true;
    bTex.repeat.set(1, 1);
    bTex.anisotropy = 4;
    const bMat = this.roadMat.clone();
    bMat.map = bTex;
    bMat.side = THREE.DoubleSide;
    this.roadMats.push(bMat);

    const connTex = conblockMat.map!.clone();
    connTex.needsUpdate = true;
    connTex.repeat.set(2.5, 2.5);
    const connMat = conblockMat.clone();
    connMat.map = connTex;

    const topY = getBridgeHeight(290) - 0.16;
    const botY = -0.45;
    const pierH = topY - botY;
    const pierY = (topY + botY) * 0.5;
    const pierGeo = new THREE.CylinderGeometry(0.95, 1.15, pierH, 8);

    for (const bx of BRIDGE_XS) {
      const verts: number[] = [];
      const uvs: number[] = [];
      const idx: number[] = [];
      const railVerts: number[] = [];
      const railIdx: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const z = THREE.MathUtils.lerp(272, 338, i / segs);
        const y = getBridgeHeight(z);
        verts.push(bx - halfW, y, z, bx + halfW, y, z);
        uvs.push(0, (i / segs) * 3.6, 1, (i / segs) * 3.6);

        const rTop = y + 0.92;
        const rBot = y - 0.35;
        railVerts.push(
          bx - halfW, rBot, z,
          bx - halfW, rTop, z,
          bx + halfW, rBot, z,
          bx + halfW, rTop, z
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
      }
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      geo.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      geo.setIndex(idx);
      geo.computeVertexNormals();
      this.group.add(new THREE.Mesh(geo, bMat));

      const railGeo = new THREE.BufferGeometry();
      railGeo.setAttribute('position', new THREE.Float32BufferAttribute(railVerts, 3));
      railGeo.setIndex(railIdx);
      railGeo.computeVertexNormals();
      this.group.add(new THREE.Mesh(railGeo, bankMat));

      // Grounded bridge piers into canal bed
      for (const pz of [290, 320]) {
        for (const pxOff of [-4.2, 4.2]) {
          const pier = new THREE.Mesh(pierGeo, bankMat);
          pier.position.set(bx + pxOff, pierY, pz);
          this.group.add(pier);
        }
      }

      const conn = new THREE.Mesh(new THREE.PlaneGeometry(14, 12), connMat);
      conn.rotation.x = -Math.PI / 2;
      conn.position.set(bx, 0.055, 340);
      this.group.add(conn);
    }
  }

  private buildKalimalangLife(): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5338, roughness: 0.82 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x4a3525, roughness: 0.88 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.55 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd69e7e, roughness: 0.7 });
    const capingMat = new THREE.MeshStandardMaterial({ color: 0xc29b61, roughness: 0.85 });
    const orangeVestMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.55 });
    const yellowMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.32 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.42 });
    const blueMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.38 });
    const tealMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.42 });
    const navyMat = new THREE.MeshStandardMaterial({ color: 0x1e3a8a, roughness: 0.42 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      roughness: 0.15,
      metalness: 0.45,
      transparent: true,
      opacity: 0.78,
    });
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
    const signPost = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6), darkMat);
    signPost.position.set(-3.6, 1.3, 1.3);
    const jSign = new THREE.Mesh(
      new THREE.PlaneGeometry(3.2, 0.9),
      new THREE.MeshBasicMaterial({
        map: makeSignTexture(
          'DERMAGA WISATA KALIMALANG',
          'SPEED BOAT · BANANA BOAT · KAPAL',
          '#0c4a6e',
          '#ffffff',
          '#facc15'
        ),
        side: THREE.DoubleSide,
      })
    );
    jSign.position.set(-3.6, 2.15, 1.34);
    const buoy = new THREE.Mesh(new THREE.TorusGeometry(0.26, 0.08, 8, 14), orangeVestMat);
    buoy.position.set(3.8, 1.15, 1.3);
    const buoyPost = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 1.2, 6), darkMat);
    buoyPost.position.set(3.8, 0.75, 1.3);
    jetty.add(signPost, jSign, buoy, buoyPost);
    this.group.add(jetty);

    // 2. 10 Animated Anglers (Orang Mancing) along Kalimalang Embankments
    const shirtPalette = [0x2563eb, 0x16a34a, 0xdc2626, 0xeab308, 0x9333ea, 0x0d9488];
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

    const torsoGeo = new THREE.BoxGeometry(0.38, 0.48, 0.24);
    const headGeo = new THREE.SphereGeometry(0.14, 8, 8);
    const hatGeo = new THREE.ConeGeometry(0.24, 0.14, 10);
    const legGeo = new THREE.CylinderGeometry(0.06, 0.05, 0.42, 6);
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

      const shirtMat = new THREE.MeshStandardMaterial({
        color: shirtPalette[idx % shirtPalette.length],
        roughness: 0.72,
      });
      const torso = new THREE.Mesh(torsoGeo, shirtMat);
      torso.position.set(0, 0.32, -0.05);
      torso.rotation.x = 0.12;
      const head = new THREE.Mesh(headGeo, skinMat);
      head.position.set(0, 0.68, -0.02);
      const hat = new THREE.Mesh(hatGeo, capingMat);
      hat.position.set(0, 0.80, -0.02);
      for (const lx of [-0.11, 0.11]) {
        const leg = new THREE.Mesh(legGeo, darkMat);
        leg.position.set(lx, 0.04, 0.16);
        leg.rotation.x = -0.85;
        grp.add(leg);
      }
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

      grp.add(torso, head, hat, bucket, rodPivot, bobber, ripple);
      this.group.add(grp);
      this.anglers.push({ rodPivot, bobber, ripple, phase: idx * 1.15 });
    });

    // 3. Moving Wisata Air (Speed Boat + Banana Boat, Solo Speed Boat, 2 Kapal Wisata)
    const riderColors = [0xfacc15, 0x38bdf8, 0x22c55e, 0xf43f5e, 0xa855f7, 0xf97316];
    const buildSeatedRider = (shirtColor: number, vestMat: THREE.Material): THREE.Group => {
      const r = new THREE.Group();
      const sMat = new THREE.MeshStandardMaterial({ color: shirtColor, roughness: 0.7 });
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.30, 0.42, 0.24), sMat);
      body.position.y = 0.22;
      const vest = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.34, 0.28), vestMat);
      vest.position.y = 0.24;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), skinMat);
      head.position.y = 0.54;
      r.add(body, vest, head);
      return r;
    };

    const buildWakePlane = (len: number, wid: number): THREE.Mesh => {
      const wg = new THREE.PlaneGeometry(len, wid);
      wg.rotateX(-Math.PI / 2);
      const wm = new THREE.Mesh(wg, wakeMat);
      wm.position.set(-len * 0.5 - 1.8, 0.03, 0);
      return wm;
    };

    const buildSpeedBoatMesh = (accentMat: THREE.Material, hasArch: boolean): { group: THREE.Group; wake: THREE.Mesh } => {
      const g = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.72, 1.95), whiteMat);
      hull.position.set(-0.4, 0.34, 0);
      const bow = new THREE.Mesh(new THREE.ConeGeometry(1.12, 2.1, 4), whiteMat);
      bow.rotation.z = -Math.PI / 2;
      bow.rotation.x = Math.PI * 0.25;
      bow.scale.set(0.65, 1, 1.25);
      bow.position.set(2.6, 0.38, 0);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(4.3, 0.16, 2.0), accentMat);
      stripe.position.set(-0.35, 0.54, 0);
      const deckFloor = new THREE.Mesh(new THREE.BoxGeometry(3.3, 0.1, 1.5), darkMat);
      deckFloor.position.set(-0.5, 0.68, 0);
      const windshield = new THREE.Mesh(new THREE.BoxGeometry(0.85, 0.45, 1.55), glassMat);
      windshield.position.set(0.95, 0.92, 0);
      windshield.rotation.z = 0.45;
      const motor = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.75, 0.48), darkMat);
      motor.position.set(-2.65, 0.42, 0);
      const driver = buildSeatedRider(0x2563eb, orangeVestMat);
      driver.position.set(-0.1, 0.65, -0.35);
      driver.rotation.y = Math.PI * 0.5;
      g.add(hull, bow, stripe, deckFloor, windshield, motor, driver);
      if (hasArch) {
        const pax = buildSeatedRider(0x16a34a, orangeVestMat);
        pax.position.set(-0.1, 0.65, 0.35);
        pax.rotation.y = Math.PI * 0.5;
        const arch = new THREE.Mesh(new THREE.TorusGeometry(0.85, 0.055, 6, 12, Math.PI), whiteMat);
        arch.rotation.y = Math.PI / 2;
        arch.position.set(-1.65, 0.70, 0);
        g.add(pax, arch);
      }
      const wake = buildWakePlane(6.5, 1.6);
      g.add(wake);
      return { group: g, wake };
    };

    // A. Speed Boat + Towed Banana Boat Combo
    const sbCombo = buildSpeedBoatMesh(redMat, false);
    const towRope = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 4.2, 5), whiteMat);
    towRope.rotation.z = Math.PI / 2;
    towRope.position.set(-4.6, 0.42, 0);
    sbCombo.group.add(towRope);

    const banana = new THREE.Group();
    banana.position.set(-8.6, 0, 0);
    const mainTube = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 4.2, 10), yellowMat);
    mainTube.rotation.z = Math.PI / 2;
    mainTube.position.set(0, 0.28, 0);
    const nose = new THREE.Mesh(new THREE.ConeGeometry(0.32, 0.85, 10), yellowMat);
    nose.rotation.z = -Math.PI / 2.6;
    nose.position.set(2.35, 0.44, 0);
    const tailCap = new THREE.Mesh(new THREE.SphereGeometry(0.32, 8, 8), yellowMat);
    tailCap.position.set(-2.1, 0.28, 0);
    banana.add(mainTube, nose, tailCap);
    for (const pz of [-0.36, 0.36]) {
      const pontoon = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.16, 3.6, 8), yellowMat);
      pontoon.rotation.z = Math.PI / 2;
      pontoon.position.set(-0.1, 0.14, pz);
      banana.add(pontoon);
    }
    for (let i = 0; i < 4; i++) {
      const br = buildSeatedRider(riderColors[i], orangeVestMat);
      br.position.set(1.2 - i * 0.85, 0.48, 0);
      br.rotation.y = Math.PI * 0.5;
      banana.add(br);
    }
    const bananaWake = buildWakePlane(4.8, 1.3);
    banana.add(bananaWake);
    sbCombo.group.add(banana);
    this.group.add(sbCombo.group);
    this.watercrafts.push({
      group: sbCombo.group,
      wake: sbCombo.wake,
      banana,
      bananaWake,
      x: -180,
      baseZ: 301.0,
      dir: 1,
      speed: 11.5,
      phase: 0.4,
      isFast: true,
    });

    // B. Solo Sport Speed Boat
    const sbSolo = buildSpeedBoatMesh(blueMat, true);
    this.group.add(sbSolo.group);
    this.watercrafts.push({
      group: sbSolo.group,
      wake: sbSolo.wake,
      x: 210,
      baseZ: 310.5,
      dir: -1,
      speed: 13.5,
      phase: 2.1,
      isFast: true,
    });

    // C. 2 Canopy Tourist Boats (Kapal Wisata Kalimalang)
    const wisataSignMat = new THREE.MeshBasicMaterial({
      map: makeSignTexture('WISATA KALIMALANG', 'BEKASI WATERFRONT', '#065f46', '#ffffff', '#facc15'),
      side: THREE.DoubleSide,
    });
    const buildKapalWisata = (hullAccentMat: THREE.Material, roofMat: THREE.Material): { group: THREE.Group; wake: THREE.Mesh } => {
      const g = new THREE.Group();
      const hull = new THREE.Mesh(new THREE.BoxGeometry(6.8, 0.85, 2.7), whiteMat);
      hull.position.set(-0.4, 0.34, 0);
      const bow = new THREE.Mesh(new THREE.ConeGeometry(1.45, 2.2, 4), whiteMat);
      bow.rotation.z = -Math.PI / 2;
      bow.rotation.x = Math.PI * 0.25;
      bow.scale.set(0.65, 1, 1.32);
      bow.position.set(3.9, 0.38, 0);
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(6.9, 0.2, 2.74), hullAccentMat);
      stripe.position.set(-0.4, 0.56, 0);
      const deckFloor = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.1, 2.3), woodMat);
      deckFloor.position.set(-0.4, 0.76, 0);

      const roof = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.12, 2.65), roofMat);
      roof.position.set(-0.5, 1.98, 0);
      g.add(hull, bow, stripe, deckFloor, roof);

      for (const px of [-3.0, 2.0]) {
        for (const pz of [-1.18, 1.18]) {
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.045, 1.25, 6), darkMat);
          post.position.set(px, 1.38, pz);
          g.add(post);
        }
      }
      for (const pz of [-1.25, 1.25]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.06, 0.06), darkMat);
        rail.position.set(-0.4, 1.05, pz);
        const sign = new THREE.Mesh(new THREE.PlaneGeometry(2.8, 0.36), wisataSignMat);
        sign.position.set(-0.5, 1.98, pz > 0 ? 1.35 : -1.35);
        if (pz < 0) sign.rotation.y = Math.PI;
        g.add(rail, sign);
      }
      for (const fx of [-2.4, -0.4, 1.6]) {
        for (const fz of [-1.42, 1.42]) {
          const fender = new THREE.Mesh(new THREE.TorusGeometry(0.16, 0.06, 6, 10), darkMat);
          fender.position.set(fx, 0.45, fz);
          g.add(fender);
        }
      }

      const captain = buildSeatedRider(0xf8fafc, navyMat);
      captain.position.set(1.7, 0.72, 0);
      captain.rotation.y = Math.PI * 0.5;
      g.add(captain);

      for (let row = 0; row < 3; row++) {
        for (const side of [-0.62, 0.62]) {
          const p = buildSeatedRider(riderColors[(row * 2 + (side > 0 ? 1 : 0)) % riderColors.length], orangeVestMat);
          p.position.set(0.6 - row * 1.25, 0.72, side);
          p.rotation.y = Math.PI * 0.5;
          g.add(p);
        }
      }

      const flagPole = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.7, 5), darkMat);
      flagPole.position.set(4.5, 0.85, 0);
      const flagRed = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.02), redMat);
      flagRed.position.set(4.34, 1.12, 0);
      const flagWhite = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.02), whiteMat);
      flagWhite.position.set(4.34, 0.98, 0);
      g.add(flagPole, flagRed, flagWhite);

      const wake = buildWakePlane(5.2, 2.1);
      g.add(wake);
      return { group: g, wake };
    };

    const kapal1 = buildKapalWisata(tealMat, tealMat);
    this.group.add(kapal1.group);
    this.watercrafts.push({
      group: kapal1.group,
      wake: kapal1.wake,
      x: 35,
      baseZ: 308.0,
      dir: 1,
      speed: 5.0,
      phase: 1.2,
      isFast: false,
    });

    const kapal2 = buildKapalWisata(navyMat, yellowMat);
    this.group.add(kapal2.group);
    this.watercrafts.push({
      group: kapal2.group,
      wake: kapal2.wake,
      x: -85,
      baseZ: 298.0,
      dir: -1,
      speed: 4.6,
      phase: 3.7,
      isFast: false,
    });
  }

  private buildLRTJabodebek(): void {
    // Elevated LRT Jabodebek Viaduct along z = +234, y = 14.5m (clears 8.5m Flyover at x = +140)
    const viaductMat = new THREE.MeshStandardMaterial({ color: 0xb6bec8, roughness: 0.7 });
    const deck = new THREE.Mesh(new THREE.BoxGeometry(880, 1.4, 7.6), viaductMat);
    deck.position.set(0, 14.5, 234);
    this.group.add(deck);

    // Support pillars skipping road crossings (-280, 0, +140, +280)
    for (const px of [-360, -210, -70, 70, 210, 360]) {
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
    const stSignMat = new THREE.MeshBasicMaterial({
      map: makeSignTexture('STASIUN LRT BEKASI BARAT', 'LRT JABODEBEK', '#111827', '#ffffff', '#c83e37'),
    });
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
    this.circles.push({ x: sx, z: sz, r: 58 });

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
    this.circles.push({ x: tx, z: tz, r: 8.2 });
  }

  private buildAlunAlun(conblockMat: THREE.MeshStandardMaterial): void {
    const ax = -140;
    const az = 130;

    const lawn = new THREE.Mesh(
      new THREE.BoxGeometry(214, 0.4, 194),
      new THREE.MeshStandardMaterial({ color: 0x4b7f47, roughness: 0.92 })
    );
    lawn.position.set(ax, -0.18, az);
    this.group.add(lawn);

    const ewTex = conblockMat.map!.clone();
    ewTex.needsUpdate = true;
    ewTex.repeat.set(62, 2.8);
    const ewMat = conblockMat.clone();
    ewMat.map = ewTex;

    const nsTex = conblockMat.map!.clone();
    nsTex.needsUpdate = true;
    nsTex.repeat.set(2.8, 60);
    const nsMat = conblockMat.clone();
    nsMat.map = nsTex;

    const plazaTex = conblockMat.map!.clone();
    plazaTex.needsUpdate = true;
    plazaTex.repeat.set(14, 14);
    const plazaConMat = conblockMat.clone();
    plazaConMat.map = plazaTex;

    const ewPath = new THREE.Mesh(new THREE.PlaneGeometry(250, 11), ewMat);
    ewPath.rotation.x = -Math.PI / 2;
    ewPath.position.set(ax, 0.05, az);
    const nsPath = new THREE.Mesh(new THREE.PlaneGeometry(11, 238), nsMat);
    nsPath.rotation.x = -Math.PI / 2;
    nsPath.position.set(ax, 0.052, az);
    const plaza = new THREE.Mesh(new THREE.CircleGeometry(26, 28), plazaConMat);
    plaza.rotation.x = -Math.PI / 2;
    plaza.position.set(ax, 0.056, az);
    this.group.add(ewPath, nsPath, plaza);

    // Fountain centerpiece
    const rim = new THREE.Mesh(
      new THREE.CylinderGeometry(5.5, 6.0, 0.85, 16),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.6 })
    );
    rim.position.set(ax, 0.4, az);
    const water = new THREE.Mesh(new THREE.CircleGeometry(5.1, 16), this.waterMat);
    water.rotation.x = -Math.PI / 2;
    water.position.set(ax, 0.84, az);
    this.group.add(rim, water);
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
      this.ramps.push({ x: rx, z: az, halfW: 3.0, halfL: 3.4, cooldown: 0 });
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
        new THREE.MeshBasicMaterial({ map: makeSignTexture(title, sub, signBg, signFg, signAcc) })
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
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const domeMat = new THREE.MeshStandardMaterial({ color: 0x0b6e4f, roughness: 0.35, metalness: 0.25 });
    const goldMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.25, metalness: 0.7 });
    const hall = new THREE.Mesh(new THREE.BoxGeometry(34, 11, 34), whiteMat);
    hall.position.y = 5.5;
    const dome = new THREE.Mesh(
      new THREE.SphereGeometry(11.5, 18, 12, 0, Math.PI * 2, 0, Math.PI * 0.55),
      domeMat
    );
    dome.position.y = 11;
    const finial = new THREE.Mesh(new THREE.ConeGeometry(0.9, 3.5, 8), goldMat);
    finial.position.y = 23.2;
    msq.add(hall, dome, finial);
    for (const [rx, rz] of [
      [-18, -18],
      [18, -18],
    ]) {
      const min = new THREE.Mesh(new THREE.CylinderGeometry(1.2, 1.6, 26, 8), whiteMat);
      min.position.set(rx, 13, rz);
      const cap = new THREE.Mesh(new THREE.ConeGeometry(1.6, 3.4, 8), domeMat);
      cap.position.set(rx, 27.5, rz);
      msq.add(min, cap);
    }
    this.group.add(msq);
    this.aabbs.push({ minX: mx - 18, maxX: mx + 18, minZ: mz - 18, maxZ: mz + 18 });
    void glassMallMat;
  }

  private buildGangHarapanAndBusiness(conblockMat: THREE.MeshStandardMaterial): void {
    const gTex = conblockMat.map!.clone();
    gTex.needsUpdate = true;
    gTex.repeat.set(64, 1.8);
    const gMat = conblockMat.clone();
    gMat.map = gTex;

    const alley = new THREE.Mesh(new THREE.PlaneGeometry(256, 5.2), gMat);
    alley.rotation.x = -Math.PI / 2;
    alley.position.set(140, 0.06, -140);
    this.group.add(alley);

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
    const signMat = new THREE.MeshBasicMaterial({
      map: makeSignTexture('GANG HARAPAN', 'JALAN TIKUS BEKASI', '#0b6e4f', '#ffffff', '#facc15'),
    });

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
      Math.PI * 0.5
    );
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
    registerCoffee = true
  ): void {
    const grp = new THREE.Group();
    grp.position.set(x, -0.35, z);
    grp.rotation.y = rotY;
    const body = new THREE.Mesh(
      new THREE.BoxGeometry(11.0, 5.2, 7.6),
      new THREE.MeshStandardMaterial({ color: 0xf3ebe0, roughness: 0.78 })
    );
    body.position.set(0, 2.6, 0);
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(11.4, 0.55, 8.0),
      new THREE.MeshStandardMaterial({ color: bg, roughness: 0.55 })
    );
    roof.position.set(0, 5.35, 0);
    const shopGlassMat = new THREE.MeshStandardMaterial({
      color: 0x3b536b,
      emissive: 0xffd7a3,
      emissiveIntensity: 0.32,
      roughness: 0.15,
      metalness: 0.5,
    });
    this.shopGlassMats.push(shopGlassMat);
    const glassWin = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 2.6, 0.2),
      shopGlassMat
    );
    glassWin.position.set(0, 1.85, 3.82);
    const awning = new THREE.Mesh(
      new THREE.BoxGeometry(10.4, 0.22, 2.4),
      new THREE.MeshStandardMaterial({ color: acc, roughness: 0.6 })
    );
    awning.position.set(0, 3.45, 4.9);
    awning.rotation.x = 0.14;
    const patio = new THREE.Mesh(
      new THREE.BoxGeometry(11.0, 0.54, 2.2),
      new THREE.MeshStandardMaterial({ color: 0xb9b0a2, roughness: 0.88 })
    );
    patio.position.set(0, 0.27, 4.8);
    const sign = new THREE.Mesh(
      new THREE.PlaneGeometry(7.8, 1.42),
      new THREE.MeshBasicMaterial({ map: makeSignTexture(title, sub, bg, fg, acc) })
    );
    sign.position.set(0, 4.35, 4.04);
    grp.add(body, roof, glassWin, awning, patio, sign);

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5338, roughness: 0.72 });
    const trimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.55 });
    const tableTopGeo = new THREE.CylinderGeometry(0.55, 0.55, 0.08, 10);
    const tableLegGeo = new THREE.CylinderGeometry(0.06, 0.08, 0.72, 6);
    const stoolGeo = new THREE.CylinderGeometry(0.2, 0.2, 0.44, 8);
    for (const tx of [-2.4, 2.4]) {
      const top = new THREE.Mesh(tableTopGeo, woodMat);
      top.position.set(tx, 1.22, 5.05);
      const leg = new THREE.Mesh(tableLegGeo, trimMat);
      leg.position.set(tx, 0.84, 5.05);
      grp.add(top, leg);
      for (const sx of [-0.62, 0.62]) {
        const stool = new THREE.Mesh(stoolGeo, woodMat);
        stool.position.set(tx + sx, 0.74, 5.05);
        grp.add(stool);
      }
    }

    const potMat = new THREE.MeshStandardMaterial({ color: 0xb85c38, roughness: 0.8 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2e7d32, roughness: 0.75 });
    const potGeo = new THREE.CylinderGeometry(0.32, 0.24, 0.5, 8);
    const bushGeo = new THREE.DodecahedronGeometry(0.52, 0);
    for (const px of [-4.6, 4.6]) {
      const pot = new THREE.Mesh(potGeo, potMat);
      pot.position.set(px, 0.75, 4.8);
      const bush = new THREE.Mesh(bushGeo, leafMat);
      bush.position.set(px, 1.35, 4.8);
      grp.add(pot, bush);
    }

    this.group.add(grp);
    this.circles.push({ x, z, r: 7.5 });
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
      this.interactShops.push({ name: title, item, x: x + fx * 5.2, z: z + fz * 5.2, radius: 13 });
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
      Math.PI * 0.5
    );
    this.buildShopBox(
      'KOPITAGRAM',
      'NGGAK HARUS RIBET',
      '#14161c',
      '#ffffff',
      '#e04d45',
      65,
      232,
      0
    );

    // Authentic local Bekasi shops: Bekasi Mart, Warmindo 24 Jam, Tambal Ban
    this.buildShopBox(
      'BEKASI MART',
      'MINIMARKET · ATM · KOPI DINGIN',
      '#ffffff',
      '#1d4ed8',
      '#dc2626',
      -250,
      -210,
      -Math.PI * 0.5,
      false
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
      false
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
      false
    );

    // PKL Gerobak + Tenda Biru/Oranye + 4 Poles + Wheels + Glass Case + Stools
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.82 });
    const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x181b22, roughness: 0.85 });
    const chairMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 });
    const pklGlassMat = new THREE.MeshStandardMaterial({
      color: 0x3b536b,
      emissive: 0xffe4b5,
      emissiveIntensity: 0.25,
      roughness: 0.2,
    });
    const tarpMats = [
      new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.72 }),
      new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.72 }),
    ];
    const poleGeo = new THREE.CylinderGeometry(0.035, 0.035, 2.4, 6);
    const wheelGeo = new THREE.CylinderGeometry(0.24, 0.24, 0.08, 10);
    wheelGeo.rotateX(Math.PI / 2);
    const stoolGeo = new THREE.BoxGeometry(0.36, 0.44, 0.36);

    const pklCoords: Array<[number, number, number]> = [
      [-180, 352, Math.PI],
      [-70, 352, Math.PI],
      [70, 352, Math.PI],
      [190, 352, Math.PI],
      [18, -75, -Math.PI * 0.5],
      [-18, 170, Math.PI * 0.5],
    ];
    pklCoords.forEach(([px, pz, rotY], idx) => {
      const pkl = new THREE.Group();
      pkl.position.set(px, -0.35, pz);
      pkl.rotation.y = rotY;
      const cart = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.95, 0.9), woodMat);
      cart.position.set(0, 0.72, 0);
      const glassCase = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.55, 0.68), pklGlassMat);
      glassCase.position.set(-0.2, 1.42, 0);
      const tarp = new THREE.Mesh(new THREE.BoxGeometry(3.2, 0.08, 2.2), tarpMats[idx % 2]);
      tarp.position.set(0.1, 2.4, 0);
      pkl.add(cart, glassCase, tarp);
      for (const tx of [-1.35, 1.55]) {
        for (const tz of [-0.95, 0.95]) {
          const pole = new THREE.Mesh(poleGeo, steelMat);
          pole.position.set(tx, 1.2, tz);
          pkl.add(pole);
        }
      }
      for (const wx of [-0.65, 0.65]) {
        for (const wz of [-0.44, 0.44]) {
          const w = new THREE.Mesh(wheelGeo, tireMat);
          w.position.set(wx, 0.24, wz);
          pkl.add(w);
        }
      }
      for (const cx of [1.1, 1.7]) {
        const stool = new THREE.Mesh(stoolGeo, chairMat);
        stool.position.set(cx, 0.22, 0.55);
        pkl.add(stool);
      }
      this.group.add(pkl);
      this.circles.push({ x: px, z: pz, r: 2.0 });
    });
  }

  private buildDenseBekasiStreetscape(): void {
    // 1. Dense 2-3 Story Ruko Bekasi rows along main boulevards
    const rukoGeo = new THREE.BoxGeometry(1, 1, 1);
    const rukoFrontMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makeRukoBekasiTexture(),
      roughness: 0.78,
    });
    const rukoSideMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
    const rukoMats = [rukoSideMat, rukoSideMat, rukoSideMat, rukoSideMat, rukoFrontMat, rukoSideMat];
    const roofGeo = new THREE.ConeGeometry(0.75, 0.45, 4);
    roofGeo.rotateY(Math.PI * 0.25);
    const roofMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.8 });

    const maxRukos = 160;
    const rukoInst = new THREE.InstancedMesh(rukoGeo, rukoMats, maxRukos);
    const roofInst = new THREE.InstancedMesh(roofGeo, roofMat, maxRukos);
    rukoInst.frustumCulled = false;
    roofInst.frustumCulled = false;

    const rukoColors = ['#f5ebe0', '#e6ccb2', '#d7e3d4', '#f4d3b8', '#dce6f2', '#fef3c7'];
    const roofColors = ['#b85335', '#9e442c', '#3b5266', '#3a6b54'];
    const tint = new THREE.Color();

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

    let rIdx = 0;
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
          const w = isGangHarapan ? 7.2 + rand() * 2.2 : 9 + rand() * 3.5;
          const d = isGangHarapan ? 6.8 + rand() * 2.0 : 9 + rand() * 3.0;
          const h = isGangHarapan ? 4.2 + rand() * 1.8 : 7.5 + rand() * 4.5;

          if (!this.isClearOfLayout(rx, rz, isGangHarapan ? 4.0 : 6.2, isGangHarapan)) continue;
          if (!isClearOfRukos(rx, rz, isGangHarapan ? 4.8 : 6.0)) continue;

          const yaw = cor.axis === 'x' ? (side > 0 ? Math.PI : 0) : side > 0 ? -Math.PI * 0.5 : Math.PI * 0.5;
          this.dummy.position.set(rx, h * 0.5 - 0.35, rz);
          this.dummy.rotation.set(0, yaw, 0);
          this.dummy.scale.set(w, h, d);
          this.dummy.updateMatrix();
          rukoInst.setMatrixAt(rIdx, this.dummy.matrix);

          const roofH = 5.0 + rand() * 1.8;
          this.dummy.position.set(rx, h - 0.35 + 0.45 * roofH * 0.5, rz);
          this.dummy.scale.set(w * 1.12, roofH, d * 1.12);
          this.dummy.updateMatrix();
          roofInst.setMatrixAt(rIdx, this.dummy.matrix);

          tint.set(rukoColors[rIdx % rukoColors.length]);
          rukoInst.setColorAt(rIdx, tint);
          tint.set(roofColors[(rIdx + 1) % roofColors.length]);
          roofInst.setColorAt(rIdx, tint);

          placedRukos.push({ x: rx, z: rz, r: 6.2 });
          const halfX = (cor.axis === 'z' ? d : w) * 0.5;
          const halfZ = (cor.axis === 'z' ? w : d) * 0.5;
          this.aabbs.push({ minX: rx - halfX, maxX: rx + halfX, minZ: rz - halfZ, maxZ: rz + halfZ });
          rIdx++;
        }
      }
    }
    rukoInst.count = rIdx;
    roofInst.count = rIdx;
    rukoInst.instanceMatrix.needsUpdate = true;
    roofInst.instanceMatrix.needsUpdate = true;
    if (rukoInst.instanceColor) rukoInst.instanceColor.needsUpdate = true;
    if (roofInst.instanceColor) roofInst.instanceColor.needsUpdate = true;
    this.group.add(rukoInst, roofInst);

    // 2. Textured Apartment & Office Skyline (Summarecon & Outer Bekasi)
    const bMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: makeGlassTowerTexture(),
      roughness: 0.35,
      metalness: 0.25,
    });
    const capMat = new THREE.MeshStandardMaterial({ color: 0x3b475a, roughness: 0.6 });
    const maxBldgs = 110;
    const bInst = new THREE.InstancedMesh(rukoGeo, bMat, maxBldgs);
    const capInst = new THREE.InstancedMesh(rukoGeo, capMat, maxBldgs);
    bInst.frustumCulled = false;
    capInst.frustumCulled = false;

    let bIdx = 0;
    // Inner block towers + outer skyline ring
    for (let i = 0; i < 140 && bIdx < maxBldgs; i++) {
      let bx: number;
      let bz: number;
      if (i < 40) {
        bx = -310 + (i % 8) * 88 + (rand() - 0.5) * 16;
        bz = -310 + Math.floor(i / 8) * 145 + (rand() - 0.5) * 16;
      } else {
        const ang = ((i - 40) / 100) * Math.PI * 2;
        const dist = 335 + rand() * 85;
        bx = Math.cos(ang) * dist;
        bz = Math.sin(ang) * dist;
      }
      if (!this.isClearOfLayout(bx, bz, 14)) continue;
      if (!isClearOfRukos(bx, bz, 13)) continue;

      const w = 16 + rand() * 16;
      const d = 16 + rand() * 16;
      const h = 28 + rand() * 72;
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
      this.dummy.position.set(bx, h * 0.5 - 0.35, bz);
      this.dummy.rotation.set(0, towerYaw, 0);
      this.dummy.scale.set(w, h, d);
      this.dummy.updateMatrix();
      bInst.setMatrixAt(bIdx, this.dummy.matrix);

      const capH = 2.5 + rand() * 4.0;
      this.dummy.position.set(bx, h - 0.35 + capH * 0.5, bz);
      this.dummy.scale.set(w * 0.65, capH, d * 0.65);
      this.dummy.updateMatrix();
      capInst.setMatrixAt(bIdx, this.dummy.matrix);

      tint.set(bz < -120 ? '#dce8f2' : '#d2dce8');
      bInst.setColorAt(bIdx, tint);
      placedRukos.push({ x: bx, z: bz, r: Math.max(w, d) * 0.55 });
      if (Math.abs(bx) < 375 && Math.abs(bz) < 355) {
        const swapped = Math.abs(Math.sin(towerYaw)) > 0.5;
        const halfX = (swapped ? d : w) * 0.5;
        const halfZ = (swapped ? w : d) * 0.5;
        this.aabbs.push({ minX: bx - halfX, maxX: bx + halfX, minZ: bz - halfZ, maxZ: bz + halfZ });
      }
      bIdx++;
    }
    bInst.count = bIdx;
    capInst.count = bIdx;
    bInst.instanceMatrix.needsUpdate = true;
    capInst.instanceMatrix.needsUpdate = true;
    if (bInst.instanceColor) bInst.instanceColor.needsUpdate = true;
    this.group.add(bInst, capInst);

    // 3. Lush Boulevard & Riverside Trees (180+ trees)
    const trunkGeo = new THREE.CylinderGeometry(0.22, 0.34, 3.6, 6);
    const crownGeo = new THREE.DodecahedronGeometry(2.1, 0);
    const maxTrees = 180;
    const tInst = new THREE.InstancedMesh(
      trunkGeo,
      new THREE.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.9 }),
      maxTrees
    );
    const cInst = new THREE.InstancedMesh(
      crownGeo,
      new THREE.MeshStandardMaterial({ color: 0x2f7e3d, roughness: 0.78 }),
      maxTrees
    );
    tInst.frustumCulled = false;
    cInst.frustumCulled = false;

    let tIdx = 0;
    for (let i = 0; i < 240 && tIdx < maxTrees; i++) {
      let tx: number;
      let tz: number;
      if (i < 48) {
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

      const sc = 0.85 + rand() * 0.4;
      this.dummy.position.set(tx, 1.45, tz);
      this.dummy.rotation.set(0, rand() * Math.PI * 2, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      tInst.setMatrixAt(tIdx, this.dummy.matrix);

      this.dummy.position.set(tx, 3.8, tz);
      this.dummy.scale.set(sc, sc, sc);
      this.dummy.updateMatrix();
      cInst.setMatrixAt(tIdx, this.dummy.matrix);
      tIdx++;
    }
    tInst.count = tIdx;
    cInst.count = tIdx;
    tInst.instanceMatrix.needsUpdate = true;
    cInst.instanceMatrix.needsUpdate = true;
    this.group.add(tInst, cInst);
  }

  private buildHutanKotaGravel(): void {
    // 1. Undulating Forest Terrain Mesh (x in [-472..-296], z in [-266..+246])
    const tGeo = new THREE.PlaneGeometry(176, 512, 44, 96);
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

    // 2. Sungai Hutan Kota Water Ribbon
    const rSegs = 72;
    const rHalfW = 9.0;
    const rVerts: number[] = [];
    const rUvs: number[] = [];
    const rIdx: number[] = [];
    for (let i = 0; i <= rSegs; i++) {
      const z = THREE.MathUtils.lerp(-258, 238, i / rSegs);
      const rx = getForestRiverX(z);
      rVerts.push(rx - rHalfW, -0.16, z, rx + rHalfW, -0.16, z);
      rUvs.push(0, (i / rSegs) * 20, 1, (i / rSegs) * 20);
      if (i % 2 === 0) {
        this.forestRiverMinimapPoints.push(worldToMinimapFreeRoam(rx, z));
      }
      if (i < rSegs) {
        const a = i * 2;
        rIdx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
    const rGeo = new THREE.BufferGeometry();
    rGeo.setAttribute('position', new THREE.Float32BufferAttribute(rVerts, 3));
    rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(rUvs, 2));
    rGeo.setIndex(rIdx);
    rGeo.computeVertexNormals();
    this.group.add(new THREE.Mesh(rGeo, this.waterMat));

    // 3. Winding Gravel Trail Loop + River Ford Spur + Connectors
    const gravelTex = makeGravelTrailTexture();
    const gravelMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: gravelTex,
      roughness: 0.94,
    });

    const mainPts = [
      new THREE.Vector3(-304, 0, 0),
      new THREE.Vector3(-326, 0, -65),
      new THREE.Vector3(-318, 0, -145),
      new THREE.Vector3(-345, 0, -212),
      new THREE.Vector3(-372, 0, -215),
      new THREE.Vector3(-428, 0, -205),
      new THREE.Vector3(-448, 0, -135),
      new THREE.Vector3(-425, 0, -55),
      new THREE.Vector3(-448, 0, 25),
      new THREE.Vector3(-428, 0, 110),
      new THREE.Vector3(-442, 0, 190),
      new THREE.Vector3(-395, 0, 208),
      new THREE.Vector3(-338, 0, 195),
      new THREE.Vector3(-318, 0, 130),
      new THREE.Vector3(-336, 0, 65),
    ];
    const loopCurve = new THREE.CatmullRomCurve3(mainPts, true);
    const loopSamples = loopCurve.getSpacedPoints(120);
    for (let i = 0; i < loopSamples.length; i += 2) {
      this.gravelMinimapPoints.push(worldToMinimapFreeRoam(loopSamples[i].x, loopSamples[i].z));
    }

    const addTrailRibbon = (pts: THREE.Vector3[], closed: boolean, halfW: number): void => {
      const verts: number[] = [];
      const uvs: number[] = [];
      const idx: number[] = [];
      let dist = 0;
      for (let i = 0; i < pts.length; i++) {
        const p = pts[i];
        const prev = pts[i > 0 ? i - 1 : closed ? pts.length - 1 : 0];
        const next = pts[i < pts.length - 1 ? i + 1 : closed ? 0 : pts.length - 1];
        if (i > 0) dist += Math.hypot(p.x - prev.x, p.z - prev.z);

        let tx = next.x - prev.x;
        let tz = next.z - prev.z;
        const len = Math.hypot(tx, tz) || 1;
        tx /= len;
        tz /= len;
        const rx = -tz;
        const rz = tx;

        const lx = p.x + rx * halfW;
        const lz = p.z + rz * halfW;
        const rrx = p.x - rx * halfW;
        const rrz = p.z - rz * halfW;
        const ly = isOnForestBridge(lx, lz)
          ? getForestBridgeY(lx, lz) + 0.06
          : getForestTerrainY(lx, lz) + 0.09;
        const ry = isOnForestBridge(rrx, rrz)
          ? getForestBridgeY(rrx, rrz) + 0.06
          : getForestTerrainY(rrx, rrz) + 0.09;

        verts.push(lx, ly, lz, rrx, ry, rrz);
        uvs.push(0, dist / 6, 1, dist / 6);

        if (i < pts.length - 1) {
          const a = i * 2;
          idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
        }
      }
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
      g.setIndex(idx);
      g.computeVertexNormals();
      this.group.add(new THREE.Mesh(g, gravelMat));
    };

    addTrailRibbon(loopSamples, true, 2.8);
    // Central River Ford Spur & East Entry Connectors
    const fordCurve = new THREE.CatmullRomCurve3([
      new THREE.Vector3(-290, 0, 0),
      new THREE.Vector3(-336, 0, 0),
      new THREE.Vector3(getForestRiverX(0), 0, 0),
      new THREE.Vector3(-442, 0, 0),
    ]);
    addTrailRibbon(fordCurve.getSpacedPoints(28), false, 2.8);
    addTrailRibbon(
      [new THREE.Vector3(-288, 0, -140), new THREE.Vector3(-318, 0, -145)],
      false,
      2.6
    );
    addTrailRibbon(
      [new THREE.Vector3(-288, 0, 130), new THREE.Vector3(-318, 0, 130)],
      false,
      2.6
    );

    // 4. Two Rustic Wooden Log Bridges at z = -215 & z = +205
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x784f2a, roughness: 0.85 });
    const logMat = new THREE.MeshStandardMaterial({ color: 0x5c3a1e, roughness: 0.9 });
    for (const bz of [-215, 205]) {
      const rx = getForestRiverX(bz);
      const segs = 12;
      const bVerts: number[] = [];
      const bIdx: number[] = [];
      for (let i = 0; i <= segs; i++) {
        const bx = THREE.MathUtils.lerp(rx - 13.5, rx + 13.5, i / segs);
        const by = getForestBridgeY(bx, bz);
        bVerts.push(bx, by, bz - 3.2, bx, by, bz + 3.2);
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

      for (const side of [-3.1, 3.1]) {
        for (let i = 0; i <= 6; i++) {
          const px = THREE.MathUtils.lerp(rx - 12, rx + 12, i / 6);
          const py = getForestBridgeY(px, bz);
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 1.15, 6), logMat);
          post.position.set(px, py + 0.55, bz + side);
          this.group.add(post);
        }
        const rail = new THREE.Mesh(new THREE.BoxGeometry(26, 0.14, 0.14), woodMat);
        rail.position.set(rx, getForestBridgeY(rx, bz) + 0.88, bz + side);
        this.group.add(rail);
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
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.28, 4.6, 8), logMat);
      post.position.set(sx, 2.1, 0);
      gap.add(post);
    }
    const gBar = new THREE.Mesh(new THREE.BoxGeometry(7.6, 0.55, 0.45), woodMat);
    gBar.position.set(0, 4.3, 0);
    const gSign = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 1.25),
      new THREE.MeshBasicMaterial({
        map: makeSignTexture('HUTAN KOTA BEKASI', 'GRAVEL PARK · SUNGAI · SATWA', '#14532d', '#ffffff', '#facc15'),
      })
    );
    gSign.position.set(0, 4.3, 0.25);
    gap.add(gBar, gSign);
    this.group.add(gap);

    // 6. Two Dirt Jump Ramps, 4 Fallen Logs & 2 Mud Patches
    const dirtRampMat = new THREE.MeshStandardMaterial({ color: 0x7c5836, roughness: 0.92 });
    const rampGeo = new THREE.BoxGeometry(3.8, 0.75, 4.4);
    for (const [rx, rz] of [
      [-444, -85],
      [-435, 135],
    ]) {
      const ry = getForestTerrainY(rx, rz);
      const ramp = new THREE.Mesh(rampGeo, dirtRampMat);
      ramp.position.set(rx, ry + 0.2, rz);
      ramp.rotation.x = 0.22;
      this.group.add(ramp);
      this.ramps.push({ x: rx, z: rz, halfW: 2.2, halfL: 2.5, cooldown: 0 });
    }

    const logGeo = new THREE.CylinderGeometry(0.22, 0.25, 4.4, 8);
    logGeo.rotateZ(Math.PI * 0.5);
    const logCoords: Array<[number, number, number]> = [
      [-325, -95, 0.15],
      [-442, -20, -0.1],
      [-436, 65, 0.12],
      [-332, 165, -0.18],
    ];
    for (const [lx, lz, yaw] of logCoords) {
      const ly = getForestTerrainY(lx, lz);
      const logMesh = new THREE.Mesh(logGeo, logMat);
      logMesh.position.set(lx, ly + 0.2, lz);
      logMesh.rotation.y = yaw;
      this.group.add(logMesh);
      this.forestLogs.push({ x: lx, z: lz, yaw, cooldown: 0 });
    }

    const mudGeo = new THREE.CircleGeometry(6.8, 16);
    mudGeo.rotateX(-Math.PI / 2);
    const mudMat = new THREE.MeshStandardMaterial({ color: 0x453222, roughness: 0.28, metalness: 0.12 });
    for (const [mx, mz] of [
      [-440, 88],
      [-328, -90],
    ]) {
      const my = getForestTerrainY(mx, mz);
      const mud = new THREE.Mesh(mudGeo, mudMat);
      mud.position.set(mx, my + 0.1, mz);
      this.group.add(mud);
    }

    // 7. Dense Instanced Tropical Trees, Ferns & River Boulders
    const treeCount = 220;
    const fTrunkGeo = new THREE.CylinderGeometry(0.24, 0.42, 6.2, 6);
    const fCrown1Geo = new THREE.DodecahedronGeometry(2.6, 0);
    const fCrown2Geo = new THREE.DodecahedronGeometry(1.9, 0);
    const fTrunkInst = new THREE.InstancedMesh(
      fTrunkGeo,
      new THREE.MeshStandardMaterial({ color: 0x4e3928, roughness: 0.92 }),
      treeCount
    );
    const fCrown1Inst = new THREE.InstancedMesh(
      fCrown1Geo,
      new THREE.MeshStandardMaterial({ color: 0x246b35, roughness: 0.8 }),
      treeCount
    );
    const fCrown2Inst = new THREE.InstancedMesh(
      fCrown2Geo,
      new THREE.MeshStandardMaterial({ color: 0x2f8543, roughness: 0.78 }),
      treeCount
    );
    fTrunkInst.frustumCulled = false;
    fCrown1Inst.frustumCulled = false;
    fCrown2Inst.frustumCulled = false;

    const isClearOfTrail = (px: number, pz: number, minD: number): boolean => {
      if (Math.abs(px - getForestRiverX(pz)) < minD + 8.5) return false;
      if (Math.abs(pz) < minD + 3.2) return false;
      for (const sp of loopSamples) {
        if (Math.hypot(px - sp.x, pz - sp.z) < minD + 3.8) return false;
      }
      return true;
    };

    let fSeed = 918273;
    const fRand = (): number => {
      fSeed = (fSeed * 1664525 + 1013904223) >>> 0;
      return fSeed / 4294967296;
    };

    let tCount = 0;
    for (let i = 0; i < 420 && tCount < treeCount; i++) {
      const tx = -464 + fRand() * 162;
      const tz = -254 + fRand() * 488;
      if (!isClearOfTrail(tx, tz, 1.5)) continue;
      const ty = getForestTerrainY(tx, tz);
      const sc = 0.85 + fRand() * 0.55;

      this.dummy.position.set(tx, ty + 2.9 * sc, tz);
      this.dummy.rotation.set(0, fRand() * Math.PI * 2, 0);
      this.dummy.scale.set(sc, sc, sc);
      this.dummy.updateMatrix();
      fTrunkInst.setMatrixAt(tCount, this.dummy.matrix);

      this.dummy.position.set(tx, ty + 5.8 * sc, tz);
      this.dummy.updateMatrix();
      fCrown1Inst.setMatrixAt(tCount, this.dummy.matrix);

      this.dummy.position.set(tx + 0.5, ty + 7.2 * sc, tz - 0.3);
      this.dummy.updateMatrix();
      fCrown2Inst.setMatrixAt(tCount, this.dummy.matrix);
      tCount++;
    }
    fTrunkInst.count = tCount;
    fCrown1Inst.count = tCount;
    fCrown2Inst.count = tCount;
    fTrunkInst.instanceMatrix.needsUpdate = true;
    fCrown1Inst.instanceMatrix.needsUpdate = true;
    fCrown2Inst.instanceMatrix.needsUpdate = true;
    this.group.add(fTrunkInst, fCrown1Inst, fCrown2Inst);

    const fernCount = 140;
    const fernGeo = new THREE.DodecahedronGeometry(0.85, 0);
    const fernInst = new THREE.InstancedMesh(
      fernGeo,
      new THREE.MeshStandardMaterial({ color: 0x3b8c47, roughness: 0.85 }),
      fernCount
    );
    fernInst.frustumCulled = false;
    let fnIdx = 0;
    for (let i = 0; i < 240 && fnIdx < fernCount; i++) {
      const fx = -464 + fRand() * 162;
      const fz = -254 + fRand() * 488;
      if (!isClearOfTrail(fx, fz, 0.4)) continue;
      const fy = getForestTerrainY(fx, fz);
      const sc = 0.7 + fRand() * 0.7;
      this.dummy.position.set(fx, fy + 0.4 * sc, fz);
      this.dummy.rotation.set(0, fRand() * Math.PI * 2, 0);
      this.dummy.scale.set(sc * 1.2, sc * 0.75, sc * 1.2);
      this.dummy.updateMatrix();
      fernInst.setMatrixAt(fnIdx++, this.dummy.matrix);
    }
    fernInst.count = fnIdx;
    fernInst.instanceMatrix.needsUpdate = true;
    this.group.add(fernInst);

    const rockCount = 60;
    const rockGeo = new THREE.DodecahedronGeometry(0.75, 0);
    const rockInst = new THREE.InstancedMesh(
      rockGeo,
      new THREE.MeshStandardMaterial({ color: 0x6b7280, roughness: 0.92 }),
      rockCount
    );
    rockInst.frustumCulled = false;
    for (let i = 0; i < rockCount; i++) {
      const rz = -250 + (i / rockCount) * 485;
      const side = i % 2 === 0 ? -1 : 1;
      const rx = getForestRiverX(rz) + side * (8.8 + fRand() * 3.0);
      const ry = getForestTerrainY(rx, rz);
      const sc = 0.65 + fRand() * 0.85;
      this.dummy.position.set(rx, ry + 0.2 * sc, rz);
      this.dummy.rotation.set(fRand(), fRand(), fRand());
      this.dummy.scale.set(sc * 1.2, sc * 0.75, sc);
      this.dummy.updateMatrix();
      rockInst.setMatrixAt(i, this.dummy.matrix);
    }
    rockInst.instanceMatrix.needsUpdate = true;
    this.group.add(rockInst);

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

    // 9. Animated Wildlife (Rusa, Biawak, Babi Hutan, Monyet)
    const deerMat = new THREE.MeshStandardMaterial({ color: 0xb47b44, roughness: 0.72 });
    const whiteTailMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });
    const antlerMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.8 });
    const biawakMat = new THREE.MeshStandardMaterial({ color: 0x4d5d42, roughness: 0.82 });
    const boarMat = new THREE.MeshStandardMaterial({ color: 0x443227, roughness: 0.85 });
    const monkeyMat = new THREE.MeshStandardMaterial({ color: 0x7c5338, roughness: 0.78 });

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
      const legs: THREE.Object3D[] = [];

      if (kind === 'rusa') {
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.44, 1.05), deerMat);
        torso.position.set(0, 0.82, 0);
        const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.14, 0.48, 6), deerMat);
        neck.position.set(0, 1.12, 0.46);
        neck.rotation.x = 0.32;
        const head = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.22, 0.34), deerMat);
        head.position.set(0, 1.35, 0.62);
        const tail = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, 0.12), whiteTailMat);
        tail.position.set(0, 0.94, -0.54);
        grp.add(torso, neck, head, tail);
        for (const ax of [-0.09, 0.09]) {
          const ant = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.03, 0.34, 5), antlerMat);
          ant.position.set(ax, 1.56, 0.56);
          ant.rotation.z = -ax * 2.2;
          grp.add(ant);
        }
        const legGeo = new THREE.CylinderGeometry(0.05, 0.04, 0.66, 6);
        legGeo.translate(0, -0.33, 0);
        for (const [lx, lz] of [
          [-0.16, 0.38],
          [0.16, 0.38],
          [-0.16, -0.38],
          [0.16, -0.38],
        ]) {
          const leg = new THREE.Mesh(legGeo, deerMat);
          leg.position.set(lx, 0.68, lz);
          legs.push(leg);
          grp.add(leg);
        }
      } else if (kind === 'biawak') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.95), biawakMat);
        body.position.set(0, 0.18, 0);
        const head = new THREE.Mesh(new THREE.ConeGeometry(0.14, 0.34, 6), biawakMat);
        head.rotation.x = Math.PI * 0.5;
        head.position.set(0, 0.2, 0.6);
        const tail = new THREE.Mesh(new THREE.ConeGeometry(0.09, 0.85, 6), biawakMat);
        tail.rotation.x = -Math.PI * 0.5;
        tail.position.set(0, 0.15, -0.82);
        grp.add(body, head, tail);
        for (const [lx, lz] of [
          [-0.18, 0.28],
          [0.18, 0.28],
          [-0.18, -0.28],
          [0.18, -0.28],
        ]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.14, 0.1), biawakMat);
          leg.position.set(lx, 0.08, lz);
          legs.push(leg);
          grp.add(leg);
        }
      } else if (kind === 'babi') {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.42, 0.86), boarMat);
        body.position.set(0, 0.46, 0);
        const snout = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.24, 6), boarMat);
        snout.rotation.x = Math.PI * 0.5;
        snout.position.set(0, 0.42, 0.52);
        grp.add(body, snout);
        const legGeo = new THREE.CylinderGeometry(0.055, 0.045, 0.32, 6);
        legGeo.translate(0, -0.16, 0);
        for (const [lx, lz] of [
          [-0.17, 0.28],
          [0.17, 0.28],
          [-0.17, -0.28],
          [0.17, -0.28],
        ]) {
          const leg = new THREE.Mesh(legGeo, boarMat);
          leg.position.set(lx, 0.32, lz);
          legs.push(leg);
          grp.add(leg);
        }
      } else {
        const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.36, 0.22), monkeyMat);
        body.position.set(0, 0.32, 0);
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.12, 8, 8), monkeyMat);
        head.position.set(0, 0.58, 0.04);
        const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.48, 6), monkeyMat);
        tail.position.set(0, 0.44, -0.18);
        tail.rotation.x = -0.6;
        grp.add(body, head, tail);
      }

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
        legs,
      });
    };

    // 4 Rusa, 3 Biawak, 2 Babi Hutan, 3 Monyet
    spawnWildlife('rusa', 'Rusa Hutan Kota', -415, -165, 11, 0.45, 0.2);
    spawnWildlife('rusa', 'Rusa Hutan Kota', -410, -45, 10, 0.42, 1.4);
    spawnWildlife('rusa', 'Rusa Hutan Kota', -352, 85, 11, 0.4, 2.5);
    spawnWildlife('rusa', 'Rusa Hutan Kota', -418, 160, 10, 0.44, 3.8);

    spawnWildlife('biawak', 'Biawak Sungai', getForestRiverX(4), 4, 8, 0.65, 0.6);
    spawnWildlife('biawak', 'Biawak Sungai', getForestRiverX(-80), -80, 9, 0.6, 2.1);
    spawnWildlife('biawak', 'Biawak Sungai', getForestRiverX(110), 110, 9, 0.58, 4.2);

    spawnWildlife('babi', 'Babi Hutan', -435, -180, 7, 0.72, 1.0);
    spawnWildlife('babi', 'Babi Hutan', -348, -175, 7, 0.68, 3.1);

    spawnWildlife('monyet', 'Monyet Ekor Panjang', getForestRiverX(-215) - 10, -206, 3.5, 0.9, 0.4);
    spawnWildlife('monyet', 'Monyet Ekor Panjang', getForestRiverX(205) + 10, 196, 3.5, 0.95, 1.9);
    spawnWildlife('monyet', 'Monyet Ekor Panjang', getForestRiverX(0) + 11, 8, 3.2, 0.85, 3.4);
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
        new THREE.MeshBasicMaterial({ map: makeRppjTexture(sp.badge, sp.main, sp.next) })
      );
      signFace.position.set(0, 9.6, -0.1);
      signFace.rotation.y = Math.PI;

      grp.add(pL, pR, bar, signBack, signFace);
      this.group.add(grp);
    }
  }

  private buildTrafficLights(): void {
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x2c3440, roughness: 0.4, metalness: 0.5 });
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.75 });
    const plinthGeo = new THREE.BoxGeometry(0.62, 0.75, 0.62);
    const vPoleGeo = new THREE.CylinderGeometry(0.14, 0.18, 6.7, 6);
    const hArmGeo = new THREE.CylinderGeometry(0.1, 0.12, 4.4, 6);
    const boxGeo = new THREE.BoxGeometry(0.5, 1.35, 0.42);
    const lensGeo = new THREE.SphereGeometry(0.14, 8, 8);
    const visorGeo = new THREE.BoxGeometry(0.32, 0.06, 0.16);
    const coords: Array<[number, number, number]> = [
      [10, 10, 0],
      [-270, 10, 0],
      [290, 10, 0],
      [10, 270, 0],
      [290, 270, 0],
    ];

    coords.forEach(([px, pz, rotY], idx) => {
      const rMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
      const yMat = new THREE.MeshBasicMaterial({ color: 0x332908 });
      const gMat = new THREE.MeshBasicMaterial({ color: 0x112a1a });

      const grp = new THREE.Group();
      grp.position.set(px, 0, pz);
      grp.rotation.y = rotY;
      const plinth = new THREE.Mesh(plinthGeo, plinthMat);
      plinth.position.set(0, -0.02, 0);
      const vPole = new THREE.Mesh(vPoleGeo, poleMat);
      vPole.position.set(0, 2.95, 0);
      const hArm = new THREE.Mesh(hArmGeo, poleMat);
      hArm.rotation.z = Math.PI / 2;
      hArm.position.set(-2.1, 6.1, 0);
      const box = new THREE.Mesh(boxGeo, poleMat);
      box.position.set(-3.2, 5.7, 0);

      const rLens = new THREE.Mesh(lensGeo, rMat);
      rLens.position.set(-3.2, 6.1, 0.22);
      const yLens = new THREE.Mesh(lensGeo, yMat);
      yLens.position.set(-3.2, 5.7, 0.22);
      const gLens = new THREE.Mesh(lensGeo, gMat);
      gLens.position.set(-3.2, 5.3, 0.22);
      for (const vy of [6.22, 5.82, 5.42]) {
        const visor = new THREE.Mesh(visorGeo, poleMat);
        visor.position.set(-3.2, vy, 0.26);
        grp.add(visor);
      }

      grp.add(plinth, vPole, hArm, box, rLens, yLens, gLens);
      this.group.add(grp);
      this.trafficLights.push({ rMat, yMat, gMat, phase: idx * 2.4 });
    });
  }

  private buildPolesAndWires(): void {
    const poleGeo = new THREE.CylinderGeometry(0.13, 0.19, 8.6, 6);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85 });
    const headGeo = new THREE.BoxGeometry(0.95, 0.24, 0.45);
    this.lampHeadMat = new THREE.MeshBasicMaterial({ color: 0xdbeafe });
    const poolGeo = new THREE.CircleGeometry(6.8, 12);
    poolGeo.rotateX(-Math.PI / 2);
    this.lampPoolMat = new THREE.MeshBasicMaterial({
      color: 0xffd28a,
      transparent: true,
      opacity: 0.2,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const positions: Array<[number, number]> = [];
    for (let p = -240; p <= 240; p += 60) {
      if (Math.abs(p) < 20) continue;
      positions.push([p, 11.5], [p, -11.5], [11.5, p], [-11.5, p], [p, 271.5]);
    }

    const inst = new THREE.InstancedMesh(poleGeo, poleMat, positions.length);
    const headsInst = new THREE.InstancedMesh(headGeo, this.lampHeadMat, positions.length);
    this.lampPoolsInst = new THREE.InstancedMesh(poolGeo, this.lampPoolMat, positions.length);
    inst.frustumCulled = false;
    headsInst.frustumCulled = false;
    this.lampPoolsInst.frustumCulled = false;
    this.lampPoolsInst.visible = false;

    positions.forEach(([x, z], idx) => {
      this.dummy.position.set(x, 4.0, z);
      this.dummy.rotation.set(0, 0, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      inst.setMatrixAt(idx, this.dummy.matrix);

      this.dummy.position.set(x, 8.25, z);
      this.dummy.updateMatrix();
      headsInst.setMatrixAt(idx, this.dummy.matrix);

      this.dummy.position.set(x, 0.08, z);
      this.dummy.updateMatrix();
      this.lampPoolsInst!.setMatrixAt(idx, this.dummy.matrix);
    });
    inst.instanceMatrix.needsUpdate = true;
    headsInst.instanceMatrix.needsUpdate = true;
    this.lampPoolsInst.instanceMatrix.needsUpdate = true;
    this.group.add(inst, headsInst, this.lampPoolsInst);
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
        startX: -444,
        startZ: -145,
        finishX: -436,
        finishZ: 180,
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
    const rackSignMat = new THREE.MeshBasicMaterial({
      map: makeSignTexture('RAK SEPEDA', 'TEKAN [E] TUKAR SEPEDA', '#0f172a', '#ffffff', '#38bdf8'),
    });

    const rackSpecs: Array<{ name: string; x: number; z: number; rotY: number }> = [
      { name: 'Rak Sepeda Alun-Alun', x: -126, z: 146, rotY: Math.PI },
      { name: 'Rak Sepeda Grand Galaxy', x: 262, z: 106, rotY: Math.PI * 0.5 },
      { name: 'Rak Sepeda Gravel Hutan Kota', x: -302, z: 12, rotY: Math.PI },
    ];
    for (const rk of rackSpecs) {
      const grp = new THREE.Group();
      grp.position.set(rk.x, 0, rk.z);
      grp.rotation.y = rk.rotY;
      const base = new THREE.Mesh(new THREE.BoxGeometry(3.6, 0.1, 1.2), steelMat);
      base.position.y = 0.05;
      grp.add(base);
      for (const sx of [-1.4, -0.45, 0.45, 1.4]) {
        const hoop = new THREE.Mesh(new THREE.TorusGeometry(0.32, 0.035, 6, 12, Math.PI), rackRedMat);
        hoop.position.set(sx, 0.08, 0);
        grp.add(hoop);
      }
      // 2 parked display wheel silhouettes
      for (const bx of [-0.92, 0.92]) {
        const w = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 6, 12), tireMat);
        w.rotation.y = Math.PI * 0.5;
        w.position.set(bx, 0.35, 0.28);
        grp.add(w);
      }
      const post = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 2.2, 6), steelMat);
      post.position.set(0, 1.1, -0.45);
      const board = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.55), rackSignMat);
      board.position.set(0, 2.15, -0.42);
      grp.add(post, board);
      this.group.add(grp);
      this.bikeRacks.push({ name: rk.name, x: rk.x, z: rk.z });
      this.circles.push({ x: rk.x, z: rk.z, r: 1.5 });
    }

    const missionSignMat = new THREE.MeshBasicMaterial({
      map: makeSignTexture('MISI GOWES', 'TEKAN [E] MULAI TANTANGAN', '#7f1d1d', '#ffffff', '#facc15'),
    });
    const boardSpecs: Array<{ name: string; x: number; z: number; rotY: number }> = [
      { name: 'Pos Tantangan Alun-Alun', x: -140, z: 108, rotY: 0 },
      { name: 'Pos Tantangan Tuku', x: 262, z: 128, rotY: Math.PI * 0.5 },
    ];
    for (const mb of boardSpecs) {
      const grp = new THREE.Group();
      grp.position.set(mb.x, 0, mb.z);
      grp.rotation.y = mb.rotY;
      const p1 = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 2.4, 6), steelMat);
      p1.position.set(-0.9, 1.2, 0);
      const p2 = p1.clone();
      p2.position.x = 0.9;
      const panel = new THREE.Mesh(new THREE.BoxGeometry(2.2, 0.78, 0.1), steelMat);
      panel.position.set(0, 2.05, 0);
      const face = new THREE.Mesh(new THREE.PlaneGeometry(2.05, 0.66), missionSignMat);
      face.position.set(0, 2.05, 0.06);
      grp.add(p1, p2, panel, face);
      this.group.add(grp);
      this.missionBoards.push({ name: mb.name, x: mb.x, z: mb.z });
      this.circles.push({ x: mb.x, z: mb.z, r: 1.2 });
    }
  }

  private buildGangHarapanDrama(): void {
    // 3 Polisi Tidur in Gang Harapan (z = -140)
    const bumpMat = new THREE.MeshStandardMaterial({ color: 0xfacc15, roughness: 0.7 });
    const stripeMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.75 });
    for (const bx of [60, 175, 225]) {
      const grp = new THREE.Group();
      grp.position.set(bx, 0.08, -140);
      const base = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.14, 4.6), bumpMat);
      grp.add(base);
      for (const sz of [-1.6, -0.5, 0.6, 1.7]) {
        const st = new THREE.Mesh(new THREE.BoxGeometry(0.57, 0.15, 0.42), stripeMat);
        st.position.z = sz;
        grp.add(st);
      }
      this.group.add(grp);
      this.gangBumps.push({ x: bx, z: -140, cooldown: 0 });
    }

    // 2 Kucing Oren crossing Gang Harapan
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65 });
    const whitePawMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });
    for (const [idx, cx] of [
      [0, 95],
      [1, 205],
    ] as const) {
      const cat = new THREE.Group();
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.46), orangeMat);
      body.position.set(0, 0.18, 0);
      const chest = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.14), whitePawMat);
      chest.position.set(0, 0.14, 0.2);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), orangeMat);
      head.position.set(0, 0.32, 0.24);
      for (const ex of [-0.07, 0.07]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.09, 4), orangeMat);
        ear.position.set(ex, 0.43, 0.24);
        cat.add(ear);
      }
      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.32, 6), orangeMat);
      tail.position.set(0, 0.33, -0.25);
      tail.rotation.x = -0.5;
      cat.add(body, chest, head, tail);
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
    const vestMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd4a081, roughness: 0.65 });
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

      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.36), darkMat);
      legs.position.set(0, 0.22, 0);
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.5, 0.28), vestMat);
      torso.position.set(0, 0.6, 0.08);
      torso.rotation.x = 0.25;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), skinMat);
      head.position.set(0, 0.98, 0.16);
      const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.14), darkMat);
      camBody.position.set(0, 0.86, 0.34);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.26, 8), darkMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, 0.86, 0.48);
      const flashMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), flashMat);
      flashMesh.position.set(0, 1.02, 0.45);
      flashMesh.visible = false;

      grp.add(legs, torso, head, camBody, lens, flashMesh);
      this.group.add(grp);
      this.photographers.push({ x: sp.x, z: sp.z, cooldown: 0, flashTimer: 0, flashMesh });
    }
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

  private buildRoamingPleton(): void {
    const specs = [
      { id: 91, name: 'CAPTAIN ANOMALI', z: 120, isAnomalyVest: true, jerseyColor: '#111927', accentColor: '#c83e37' },
      { id: 92, name: 'DOMESTIQUE BEKASI', z: 124, isAnomaly: true, jerseyColor: '#c83e37', accentColor: '#ffffff' },
    ];
    for (const sp of specs) {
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
        speed: 14.5,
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
        aiBasePace: 14.5,
        aiLaneTimer: 0,
        aiSkill: 1,
        rank: 1,
      };
      const mesh = new CyclistMesh(this.group, state);
      this.roamingPleton.push({
        state,
        mesh,
        x: -6.4,
        z: sp.z,
        yaw: Math.PI,
        leg: 0,
      });
    }
  }

  setTimeOfDay(tod: TimeOfDay): void {
    const isNight = tod === 'malam';
    const isEvening = tod === 'sore';
    if (this.lampPoolsInst) {
      this.lampPoolsInst.visible = isNight || isEvening;
    }
    if (this.lampPoolMat) {
      this.lampPoolMat.opacity = isNight ? 0.24 : 0.08;
    }
    if (this.lampHeadMat) {
      this.lampHeadMat.color.setHex(isNight ? 0xffe4a0 : isEvening ? 0xffd199 : 0xdbeafe);
    }
    for (const gm of this.shopGlassMats) {
      gm.emissiveIntensity = isNight ? 1.05 : isEvening ? 0.65 : 0.32;
    }
    if (this.fireflies) {
      this.fireflies.visible = isNight || isEvening;
    }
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
      { name: 'Hutan Kota Gravel Bekasi', zone: 'Hutan Kota Gravel', x: -425, z: -55 },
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
      const beamMesh = new THREE.Mesh(beamGeo, beamMat);
      beamMesh.position.set(sp.x, baseY + 13, sp.z);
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
    }> = [
      { axis: 'x', dir: 1, fixedCoord: -2.6, minPos: -340, maxPos: 340, variant: 'ojol' },
      { axis: 'x', dir: -1, fixedCoord: 2.6, minPos: -340, maxPos: 340, variant: 'angkot' },
      { axis: 'x', dir: 1, fixedCoord: -3.5, minPos: -340, maxPos: 340, variant: 'transpatriot' },
      { axis: 'x', dir: -1, fixedCoord: 3.5, minPos: -340, maxPos: 340, variant: 'mpv' },
      { axis: 'x', dir: 1, fixedCoord: 257.4, minPos: -340, maxPos: 340, variant: 'angkot' },
      { axis: 'x', dir: -1, fixedCoord: 262.6, minPos: -340, maxPos: 340, variant: 'emak' },
      { axis: 'x', dir: 1, fixedCoord: 256.5, minPos: -340, maxPos: 340, variant: 'taxi' },
      { axis: 'x', dir: -1, fixedCoord: 263.5, minPos: -340, maxPos: 340, variant: 'matic' },
      { axis: 'z', dir: 1, fixedCoord: 2.6, minPos: -220, maxPos: 245, variant: 'taxi' },
      { axis: 'z', dir: -1, fixedCoord: -2.6, minPos: -220, maxPos: 245, variant: 'emak' },
      { axis: 'z', dir: 1, fixedCoord: 3.5, minPos: -220, maxPos: 245, variant: 'ojol' },
      { axis: 'z', dir: -1, fixedCoord: -3.5, minPos: -220, maxPos: 245, variant: 'angkot' },
      { axis: 'z', dir: 1, fixedCoord: 282.6, minPos: -320, maxPos: 250, variant: 'mpv' },
      { axis: 'z', dir: -1, fixedCoord: 277.4, minPos: -320, maxPos: 250, variant: 'emak' },
      { axis: 'z', dir: 1, fixedCoord: 283.5, minPos: -320, maxPos: 250, variant: 'angkot' },
      { axis: 'z', dir: -1, fixedCoord: 276.5, minPos: -320, maxPos: 250, variant: 'cfd_bike' },
      { axis: 'z', dir: 1, fixedCoord: -277.4, minPos: -320, maxPos: 250, variant: 'angkot' },
      { axis: 'z', dir: -1, fixedCoord: -282.6, minPos: -320, maxPos: 250, variant: 'cfd_bike' },
      { axis: 'z', dir: 1, fixedCoord: -276.5, minPos: -320, maxPos: 250, variant: 'transpatriot' },
      { axis: 'z', dir: -1, fixedCoord: -283.5, minPos: -320, maxPos: 250, variant: 'ojol' },
      { axis: 'x', dir: 1, fixedCoord: -282.6, minPos: -340, maxPos: -60, variant: 'ojol' },
      { axis: 'x', dir: -1, fixedCoord: -277.4, minPos: 60, maxPos: 340, variant: 'mpv' },
      { axis: 'x', dir: 1, fixedCoord: -283.5, minPos: 60, maxPos: 340, variant: 'angkot' },
      { axis: 'x', dir: -1, fixedCoord: -276.5, minPos: -340, maxPos: -60, variant: 'taxi' },
      { axis: 'z', dir: 1, fixedCoord: FLYOVER_X + 3.2, minPos: -250, maxPos: 230, variant: 'ojol' },
      { axis: 'z', dir: -1, fixedCoord: FLYOVER_X - 3.2, minPos: -250, maxPos: 230, variant: 'taxi' },
      { axis: 'z', dir: 1, fixedCoord: FLYOVER_X + 3.0, minPos: -250, maxPos: 230, variant: 'mpv' },
      { axis: 'z', dir: -1, fixedCoord: FLYOVER_X - 3.0, minPos: -250, maxPos: 230, variant: 'ojol' },
    ];

    const mpvPalette = ['#e6eaf0', '#9aa5b4', '#1e293b', '#0f766e'];
    const maticPalette = ['#dc2626', '#2563eb', '#1e293b', '#f59e0b'];

    routes.forEach((rt, idx) => {
      const isMoto =
        rt.variant === 'ojol' ||
        rt.variant === 'matic' ||
        rt.variant === 'emak' ||
        rt.variant === 'cfd_bike';
      const isBus = rt.variant === 'transpatriot';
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
      const baseSpeed = rt.variant === 'cfd_bike' ? 6.5 : isBus ? 8.8 : isMoto ? 11.2 : 9.6;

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
        halfW: isBus ? 1.25 : isMoto ? 0.45 : 1.05,
        halfL: isBus ? 3.85 : isMoto ? 1.0 : 2.2,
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
      });
    });
  }

  private buildStaticCrowds(): void {
    const count = 48;
    const torsoGeo = new THREE.BoxGeometry(0.42, 0.54, 0.24);
    const headGeo = new THREE.SphereGeometry(0.15, 8, 8);
    const hairGeo = new THREE.SphereGeometry(0.16, 8, 6, 0, Math.PI * 2, 0, Math.PI * 0.55);
    const legGeo = new THREE.CylinderGeometry(0.072, 0.056, 0.72, 6);
    const armGeo = new THREE.CylinderGeometry(0.05, 0.042, 0.48, 6);
    const shoeGeo = new THREE.BoxGeometry(0.11, 0.08, 0.22);
    const shadowGeo = new THREE.PlaneGeometry(0.68, 0.68);
    shadowGeo.rotateX(-Math.PI / 2);

    const torsoInst = new THREE.InstancedMesh(
      torsoGeo,
      new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 }),
      count
    );
    const headInst = new THREE.InstancedMesh(
      headGeo,
      new THREE.MeshStandardMaterial({ color: 0xd19c7c, roughness: 0.7 }),
      count
    );
    const hairInst = new THREE.InstancedMesh(
      hairGeo,
      new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.8 }),
      count
    );
    const legMat = new THREE.MeshStandardMaterial({ color: 0x243044, roughness: 0.8 });
    const legLInst = new THREE.InstancedMesh(legGeo, legMat, count);
    const legRInst = new THREE.InstancedMesh(legGeo, legMat, count);
    const armMat = new THREE.MeshStandardMaterial({ color: 0xd19c7c, roughness: 0.75 });
    const armLInst = new THREE.InstancedMesh(armGeo, armMat, count);
    const armRInst = new THREE.InstancedMesh(armGeo, armMat, count);
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x181b22, roughness: 0.7 });
    const shoeLInst = new THREE.InstancedMesh(shoeGeo, shoeMat, count);
    const shoeRInst = new THREE.InstancedMesh(shoeGeo, shoeMat, count);
    const shadowInst = new THREE.InstancedMesh(shadowGeo, createContactShadowMaterial(0.35), count);

    for (const m of [
      torsoInst,
      headInst,
      hairInst,
      legLInst,
      legRInst,
      armLInst,
      armRInst,
      shoeLInst,
      shoeRInst,
      shadowInst,
    ]) {
      m.frustumCulled = false;
      this.group.add(m);
    }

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
    const palette = ['#f97316', '#0ea5e9', '#10b981', '#e11d48', '#facc15', '#ffffff'];
    const tint = new THREE.Color();

    let idx = 0;
    // Visitors standing cleanly in front of each shop patio (never inside the building!)
    for (let s = 0; s < this.shopFronts.length && idx < count; s++) {
      const sf = this.shopFronts[s];
      const sideX = -sf.fz;
      const sideZ = sf.fx;
      for (let k = 0; k < 4 && idx < count; k++) {
        const fwdDist = 6.5 + (k % 2) * 1.4;
        const latOff = (k - 1.5) * 2.1;
        const cx = sf.x + sf.fx * fwdDist + sideX * latOff;
        const cz = sf.z + sf.fz * fwdDist + sideZ * latOff;
        const yaw = Math.atan2(-sf.fx, -sf.fz);
        const baseY = -0.35;

        this.dummy.position.set(cx, baseY + 0.02, cz);
        this.dummy.rotation.set(0, yaw, 0);
        this.dummy.scale.set(1, 1, 1);
        this.dummy.updateMatrix();
        shadowInst.setMatrixAt(idx, this.dummy.matrix);

        this.dummy.position.set(cx, baseY + 0.98, cz);
        this.dummy.updateMatrix();
        torsoInst.setMatrixAt(idx, this.dummy.matrix);
        this.dummy.position.set(cx, baseY + 1.42, cz);
        this.dummy.updateMatrix();
        headInst.setMatrixAt(idx, this.dummy.matrix);
        this.dummy.position.set(cx, baseY + 1.45, cz);
        this.dummy.updateMatrix();
        hairInst.setMatrixAt(idx, this.dummy.matrix);

        const rx = Math.cos(yaw) * 0.11;
        const rz = -Math.sin(yaw) * 0.11;
        this.dummy.position.set(cx - rx, baseY + 0.37, cz - rz);
        this.dummy.updateMatrix();
        legLInst.setMatrixAt(idx, this.dummy.matrix);
        this.dummy.position.set(cx + rx, baseY + 0.37, cz + rz);
        this.dummy.updateMatrix();
        legRInst.setMatrixAt(idx, this.dummy.matrix);
        this.dummy.position.set(cx - rx, baseY + 0.04, cz - rz);
        this.dummy.updateMatrix();
        shoeLInst.setMatrixAt(idx, this.dummy.matrix);
        this.dummy.position.set(cx + rx, baseY + 0.04, cz + rz);
        this.dummy.updateMatrix();
        shoeRInst.setMatrixAt(idx, this.dummy.matrix);

        const ax = Math.cos(yaw) * 0.25;
        const az = -Math.sin(yaw) * 0.25;
        this.dummy.position.set(cx - ax, baseY + 0.96, cz - az);
        this.dummy.updateMatrix();
        armLInst.setMatrixAt(idx, this.dummy.matrix);
        this.dummy.position.set(cx + ax, baseY + 0.96, cz + az);
        this.dummy.updateMatrix();
        armRInst.setMatrixAt(idx, this.dummy.matrix);

        tint.set(palette[(idx + s) % palette.length]);
        torsoInst.setColorAt(idx, tint);
        idx++;
      }
    }

    // Remaining crowd at Alun-Alun canopies, Kalimalang & Masjid plaza
    for (let j = 0; idx < count; j++) {
      const [hx, hz] = openHubs[j % openHubs.length];
      const ang = (j * 1.9) % (Math.PI * 2);
      const r = 2.6 + (j % 3) * 1.0;
      const cx = hx + Math.cos(ang) * r;
      const cz = hz + Math.sin(ang) * r;
      const yaw = ang + Math.PI;
      const baseY = -0.35;

      this.dummy.position.set(cx, baseY + 0.02, cz);
      this.dummy.rotation.set(0, yaw, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      shadowInst.setMatrixAt(idx, this.dummy.matrix);

      this.dummy.position.set(cx, baseY + 0.98, cz);
      this.dummy.updateMatrix();
      torsoInst.setMatrixAt(idx, this.dummy.matrix);
      this.dummy.position.set(cx, baseY + 1.42, cz);
      this.dummy.updateMatrix();
      headInst.setMatrixAt(idx, this.dummy.matrix);
      this.dummy.position.set(cx, baseY + 1.45, cz);
      this.dummy.updateMatrix();
      hairInst.setMatrixAt(idx, this.dummy.matrix);

      const rx = Math.cos(yaw) * 0.11;
      const rz = -Math.sin(yaw) * 0.11;
      this.dummy.position.set(cx - rx, baseY + 0.37, cz - rz);
      this.dummy.updateMatrix();
      legLInst.setMatrixAt(idx, this.dummy.matrix);
      this.dummy.position.set(cx + rx, baseY + 0.37, cz + rz);
      this.dummy.updateMatrix();
      legRInst.setMatrixAt(idx, this.dummy.matrix);
      this.dummy.position.set(cx - rx, baseY + 0.04, cz - rz);
      this.dummy.updateMatrix();
      shoeLInst.setMatrixAt(idx, this.dummy.matrix);
      this.dummy.position.set(cx + rx, baseY + 0.04, cz + rz);
      this.dummy.updateMatrix();
      shoeRInst.setMatrixAt(idx, this.dummy.matrix);

      const ax = Math.cos(yaw) * 0.25;
      const az = -Math.sin(yaw) * 0.25;
      this.dummy.position.set(cx - ax, baseY + 0.96, cz - az);
      this.dummy.updateMatrix();
      armLInst.setMatrixAt(idx, this.dummy.matrix);
      this.dummy.position.set(cx + ax, baseY + 0.96, cz + az);
      this.dummy.updateMatrix();
      armRInst.setMatrixAt(idx, this.dummy.matrix);

      tint.set(palette[idx % palette.length]);
      torsoInst.setColorAt(idx, tint);
      idx++;
    }

    for (const m of [
      torsoInst,
      headInst,
      hairInst,
      legLInst,
      legRInst,
      armLInst,
      armRInst,
      shoeLInst,
      shoeRInst,
      shadowInst,
    ]) {
      m.count = idx;
      m.instanceMatrix.needsUpdate = true;
    }
    if (torsoInst.instanceColor) torsoInst.instanceColor.needsUpdate = true;
  }

  private initPedestrians(count: number): void {
    const colors = ['#ffffff', '#f97316', '#0ea5e9', '#10b981', '#eab308', '#e11d48'];
    const c = new THREE.Color();
    for (let i = 0; i < count; i++) {
      const zone = i % 4;
      const axis: 'x' | 'z' = zone === 0 || zone === 2 || zone === 3 ? 'x' : 'z';
      const fixedCoord =
        zone === 0
          ? i % 8 === 0
            ? 10
            : -10
          : zone === 1
            ? i % 8 === 1
              ? 290
              : -290
            : zone === 2
              ? 342 + ((i % 3) - 1) * 2.2
              : 130 + ((i % 3) - 1) * 2.4;
      const minPos = zone === 3 ? -245 : -240;
      const maxPos = zone === 3 ? -35 : 240;
      this.peds.push({
        axis,
        dir: i % 3 === 0 ? -1 : 1,
        pos: minPos + (i / count) * (maxPos - minPos),
        minPos,
        maxPos,
        fixedCoord,
        baseCoord: fixedCoord,
        dodgeOffset: 0,
        dodgeTimer: 0,
        speed: zone === 3 ? 2.6 + (i % 3) * 0.35 : 1.4 + (i % 4) * 0.35,
        phase: i * 1.1,
      });
      c.set(colors[i % colors.length]);
      this.pedTorsoInst.setColorAt(i, c);
    }
    if (this.pedTorsoInst.instanceColor) this.pedTorsoInst.instanceColor.needsUpdate = true;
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
  }

  ringBell(px: number, pz: number, playerOnFlyover = false): number {
    let reacted = 0;
    for (const v of this.vehicles) {
      const vOnFly = Math.abs(v.fixedCoord - FLYOVER_X) < 10 && v.axis === 'z';
      if (vOnFly !== playerOnFlyover) continue;
      const vLat = v.fixedCoord + v.latShift;
      const vx = v.axis === 'x' ? v.pos : vLat;
      const vz = v.axis === 'z' ? v.pos : vLat;
      if (Math.hypot(vx - px, vz - pz) < 34) {
        const pLat = v.axis === 'z' ? px : pz;
        const away = vLat >= pLat ? 1 : -1;
        v.dodgeOffset = away * 2.2;
        v.dodgeTimer = 2.4;
        if (v.ngetem) v.ngetemTimer = 0;
        reacted++;
      }
    }
    for (const p of this.peds) {
      const wx = p.axis === 'x' ? p.pos : p.fixedCoord;
      const wz = p.axis === 'z' ? p.pos : p.fixedCoord;
      if (Math.hypot(wx - px, wz - pz) < 28) {
        const pLat = p.axis === 'z' ? px : pz;
        const away = p.fixedCoord >= pLat ? 1 : -1;
        p.dodgeOffset = away * 1.4;
        p.dodgeTimer = 2.2;
        reacted++;
      }
    }
    for (const w of this.wildlife) {
      if (Math.hypot(w.x - px, w.z - pz) < 26) {
        w.scatterTimer = 2.5;
        reacted++;
      }
    }
    return reacted;
  }

  update(dt: number, elapsed: number): void {
    this.waterMat.uniforms.uTime.value = elapsed;

    // Color-Kinetic Pyramid LEDs
    for (let k = 0; k < this.pyramidLedMats.length; k++) {
      const hue = (elapsed * 0.12 + k * 0.08) % 1;
      this.pyramidLedMats[k].color.setHSL(hue, 0.85, 0.58);
    }

    // Animated Traffic Lights
    for (const tl of this.trafficLights) {
      const cycle = (elapsed + tl.phase) % 12.5;
      tl.gMat.color.setHex(cycle < 6.0 ? 0x22c55e : 0x112a1a);
      tl.yMat.color.setHex(cycle >= 6.0 && cycle < 7.5 ? 0xfacc15 : 0x332908);
      tl.rMat.color.setHex(cycle >= 7.5 ? 0xef4444 : 0x381010);
    }

    // Elevated LRT Jabodebek trains
    for (const tr of this.lrtTrains) {
      tr.x += tr.dir * tr.speed * dt;
      if (tr.x > 410) tr.x = -410;
      if (tr.x < -410) tr.x = 410;
      tr.group.position.x = tr.x;
    }

    // Circling morning birds
    for (let i = 0; i < this.birdSeeds.length; i++) {
      const b = this.birdSeeds[i];
      const ang = elapsed * b.speed + b.phase;
      const bx = b.cx + Math.cos(ang) * b.radius;
      const bz = b.cz + Math.sin(ang) * b.radius;
      const by = b.y + Math.sin(elapsed * 1.4 + b.phase) * 1.2;
      const flap = Math.sin(elapsed * 9.5 + b.phase) * 0.55;
      const yaw = -ang;

      this.dummy.position.set(bx, by, bz);
      this.dummy.rotation.set(0, yaw, flap);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.birdRightInst.setMatrixAt(i, this.dummy.matrix);

      this.dummy.rotation.set(0, yaw + Math.PI, flap);
      this.dummy.updateMatrix();
      this.birdLeftInst.setMatrixAt(i, this.dummy.matrix);
    }
    this.birdLeftInst.instanceMatrix.needsUpdate = true;
    this.birdRightInst.instanceMatrix.needsUpdate = true;

    // Kalimalang Anglers (bobber, ripple, subtle rod tug)
    for (const a of this.anglers) {
      const nibble = Math.max(0, Math.sin(elapsed * 0.7 + a.phase) - 0.82) * 5.5;
      a.rodPivot.rotation.x = Math.sin(elapsed * 2.4 + a.phase) * 0.04 + nibble * 0.08 * Math.sin(elapsed * 16);
      a.bobber.position.y = -0.55 + Math.sin(elapsed * 2.8 + a.phase) * 0.035 - nibble * 0.05;
      const rScale = 0.7 + 0.6 * ((elapsed * 0.75 + a.phase) % 1);
      a.ripple.scale.set(rScale, 1, rScale);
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
      wc.group.rotation.y = wc.dir > 0 ? 0 : Math.PI;
      wc.group.rotation.z = (wc.isFast ? 0.055 : 0.015) + Math.sin(elapsed * 3.4 + wc.phase) * 0.02;
      wc.group.rotation.x = Math.cos(elapsed * 2.5 + wc.phase) * 0.035;

      const wakePulse = 0.92 + 0.14 * Math.sin(elapsed * 6.5 + wc.phase);
      wc.wake.scale.set(wakePulse, 1, 0.94 + 0.1 * Math.cos(elapsed * 5.0 + wc.phase));

      if (wc.banana) {
        wc.banana.position.z = Math.sin(elapsed * 2.1 + wc.phase) * 1.15;
        wc.banana.position.y = Math.abs(Math.sin(elapsed * 4.6 + wc.phase)) * 0.09;
        wc.banana.rotation.x = Math.cos(elapsed * 2.1 + wc.phase) * 0.16;
        if (wc.bananaWake) {
          wc.bananaWake.scale.set(wakePulse, 1, 1);
        }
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

      v.speed += (desiredSpeed - v.speed) * Math.min(1, 3.0 * dt);
      v.pos += v.dir * v.speed * dt;
      if (v.pos > v.maxPos) v.pos = v.minPos;
      if (v.pos < v.minPos) v.pos = v.maxPos;
      v.wheelAngle += (v.speed / 0.3) * dt;

      const onFly = Math.abs(v.fixedCoord - FLYOVER_X) < 10 && v.axis === 'z';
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
      if (rp.leg === 0) {
        rp.x = -6.4;
        rp.z -= rp.state.speed * dt;
        rp.yaw = Math.PI;
        if (rp.z <= -215) rp.leg = 1;
      } else {
        rp.x = 6.4;
        rp.z += rp.state.speed * dt;
        rp.yaw = 0;
        if (rp.z >= 225) rp.leg = 0;
      }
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
      w.z = w.baseZ + Math.sin(ang) * (w.kind === 'biawak' ? 2.5 : w.radius * 0.72);
      const wy = getForestTerrainY(w.x, w.z);
      const yaw = Math.atan2(-Math.sin(ang) * w.radius, Math.cos(ang) * (w.kind === 'biawak' ? 2.5 : w.radius * 0.72));
      const hop = w.kind === 'monyet' ? Math.abs(Math.sin(w.phase * 3.5)) * 0.35 : 0;
      w.group.position.set(w.x, wy + hop, w.z);
      w.group.rotation.y = yaw;

      const legSwing = Math.sin(w.phase * 4.5) * 0.48;
      for (let li = 0; li < w.legs.length; li++) {
        w.legs[li].rotation.x = li % 2 === 0 ? legSwing : -legSwing;
      }
    }

    for (let i = 0; i < this.peds.length; i++) {
      const p = this.peds[i];
      if (p.dodgeTimer > 0) {
        p.dodgeTimer = Math.max(0, p.dodgeTimer - dt);
        if (p.dodgeTimer === 0) p.dodgeOffset = 0;
      }
      p.fixedCoord += (p.baseCoord + p.dodgeOffset - p.fixedCoord) * Math.min(1, 5 * dt);
      p.pos += p.dir * p.speed * dt;
      if (p.pos > p.maxPos) p.pos = p.minPos;
      if (p.pos < p.minPos) p.pos = p.maxPos;
      p.phase += p.speed * 4.2 * dt;

      const wx = p.axis === 'x' ? p.pos : p.fixedCoord;
      const wz = p.axis === 'z' ? p.pos : p.fixedCoord;
      const inCrossing =
        Math.abs(wx) < 9 ||
        Math.abs(wx + 280) < 9 ||
        Math.abs(wx - 280) < 9 ||
        Math.abs(wz) < 9 ||
        Math.abs(wz + 280) < 9 ||
        Math.abs(wz - 260) < 9;
      const pedBaseY = inCrossing ? 0.05 : 0.22;
      const yaw = p.axis === 'x' ? (p.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) : p.dir > 0 ? 0 : Math.PI;
      const bob = Math.abs(Math.sin(p.phase)) * 0.03;
      const swing = Math.sin(p.phase) * 0.42;

      this.dummy.position.set(wx, pedBaseY + 0.02, wz);
      this.dummy.rotation.set(0, yaw, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.pedShadowInst.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(wx, pedBaseY + 1.0 + bob, wz);
      this.dummy.updateMatrix();
      this.pedTorsoInst.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(wx, pedBaseY + 1.44 + bob, wz);
      this.dummy.updateMatrix();
      this.pedHeadInst.setMatrixAt(i, this.dummy.matrix);

      const rx = Math.cos(yaw) * 0.11;
      const rz = -Math.sin(yaw) * 0.11;
      this.dummy.position.set(wx - rx, pedBaseY + 0.72 + bob, wz - rz);
      this.dummy.rotation.set(swing, yaw, 0);
      this.dummy.updateMatrix();
      this.pedLegLInst.setMatrixAt(i, this.dummy.matrix);
      this.pedShoeLInst.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(wx + rx, pedBaseY + 0.72 + bob, wz + rz);
      this.dummy.rotation.set(-swing, yaw, 0);
      this.dummy.updateMatrix();
      this.pedLegRInst.setMatrixAt(i, this.dummy.matrix);
      this.pedShoeRInst.setMatrixAt(i, this.dummy.matrix);

      const ax = Math.cos(yaw) * 0.25;
      const az = -Math.sin(yaw) * 0.25;
      this.dummy.position.set(wx - ax, pedBaseY + 1.2 + bob, wz - az);
      this.dummy.rotation.set(-swing * 0.75, yaw, 0);
      this.dummy.updateMatrix();
      this.pedArmLInst.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(wx + ax, pedBaseY + 1.2 + bob, wz + az);
      this.dummy.rotation.set(swing * 0.75, yaw, 0);
      this.dummy.updateMatrix();
      this.pedArmRInst.setMatrixAt(i, this.dummy.matrix);
    }

    this.pedTorsoInst.instanceMatrix.needsUpdate = true;
    this.pedHeadInst.instanceMatrix.needsUpdate = true;
    this.pedLegLInst.instanceMatrix.needsUpdate = true;
    this.pedLegRInst.instanceMatrix.needsUpdate = true;
    this.pedArmLInst.instanceMatrix.needsUpdate = true;
    this.pedArmRInst.instanceMatrix.needsUpdate = true;
    this.pedShoeLInst.instanceMatrix.needsUpdate = true;
    this.pedShoeRInst.instanceMatrix.needsUpdate = true;
    this.pedShadowInst.instanceMatrix.needsUpdate = true;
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
];

export class FreeRoamSimulation {
  readonly player: RacerState;
  x = 0;
  z = 36;
  y = 0;
  yaw = Math.PI;
  pitchSlope = 0;
  onFlyover = false;
  onFoot = false;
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
  secretTurbo = false;

  private speedSum = 0;
  private speedSamples = 0;
  private wheelieBonusTimer = 0;
  private coffeeCooldown = 0;
  private splashCooldown = 0;
  private segmentCooldown = 0;
  private missionIndex = 0;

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
    this.missionIndex = 0;
    this.secretTurbo = false;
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

  getActivePrompt(world: FreeRoamWorld): InteractPrompt | null {
    if (!this.onFoot && Math.abs(this.player.speed) > 4.5) return null;

    for (const rk of world.bikeRacks) {
      if (Math.hypot(this.x - rk.x, this.z - rk.z) < 7.5) {
        return {
          kind: 'rack',
          text: '[E] Tukar Sepeda (Roadbike / Fixie / Seli / Gravel)',
          targetName: rk.name,
        };
      }
    }
    for (const sh of world.interactShops) {
      if (Math.hypot(this.x - sh.x, this.z - sh.z) < sh.radius) {
        return { kind: 'shop', text: `[E] Pesan ${sh.item} · ${sh.name}`, targetName: sh.name };
      }
    }
    if (!this.activeMission) {
      for (const mb of world.missionBoards) {
        if (Math.hypot(this.x - mb.x, this.z - mb.z) < 12) {
          const next = MINI_MISSIONS[this.missionIndex % MINI_MISSIONS.length];
          return { kind: 'mission', text: `[E] Misi: ${next.title}`, targetName: next.title };
        }
      }
    }
    if (this.onFoot) {
      for (const lm of world.photoLandmarks) {
        if (Math.hypot(this.x - lm.x, this.z - lm.z) < lm.radius) {
          return { kind: 'photo', text: `[E] Pose & Foto Gowes · ${lm.name}`, targetName: lm.name };
        }
      }
    }
    return null;
  }

  tryInteract(world: FreeRoamWorld, callbacks: FreeRoamCallbacks): boolean {
    const prompt = this.getActivePrompt(world);
    if (!prompt) return false;

    if (prompt.kind === 'rack') {
      const order: BikeType[] = ['roadbike', 'fixie', 'seli', 'gravel'];
      const next = order[(order.indexOf(this.player.bikeType) + 1) % order.length];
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
        callbacks.onShopOrder(sh.name, sh.item);
        return true;
      }
    }

    if (prompt.kind === 'mission') {
      const m = MINI_MISSIONS[this.missionIndex % MINI_MISSIONS.length];
      this.missionIndex++;
      this.activeMission = m;
      this.missionTimer = m.timeLimitSec;
      this.missionProgress = 0;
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

    if (this.activeMission) {
      tx = this.activeMission.targetX;
      tz = this.activeMission.targetZ;
      label = this.activeMission.title;
      kind = 'mission';
    } else if (this.activeSegment) {
      tx = this.activeSegment.finishX;
      tz = this.activeSegment.finishZ;
      label = `Finis ${this.activeSegment.name}`;
      kind = 'segment';
    } else if (this.onFoot && this.getDistanceToBike() > 14) {
      tx = this.bikeX;
      tz = this.bikeZ;
      label = 'Sepeda Kamu';
      kind = 'bike';
    } else {
      let best = Infinity;
      for (const sp of world.spots) {
        if (sp.discovered) continue;
        const d = Math.hypot(sp.x - this.x, sp.z - this.z);
        if (d < best) {
          best = d;
          tx = sp.x;
          tz = sp.z;
          label = sp.name;
          kind = 'spot';
        }
      }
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

  toggleDismount(world: FreeRoamWorld, callbacks: FreeRoamCallbacks): void {
    const r = this.player;
    if (!this.onFoot) {
      this.bikeX = this.x;
      this.bikeY = this.y;
      this.bikeZ = this.z;
      this.bikeYaw = this.yaw;
      this.bikeOnFlyover = this.onFlyover;

      r.speed = 0;
      r.lean = 0;
      r.wheelieAngle = 0;
      r.skidding = false;
      r.skidAngle = 0;
      r.hopY = 0;
      r.hopVel = 0;
      r.hopPitch = 0;
      r.drafting = false;

      // Step rider 1.15m to the left of the parked bike
      this.x += Math.cos(this.yaw) * 1.15;
      this.z += -Math.sin(this.yaw) * 1.15;
      if (this.onFlyover) {
        this.x = THREE.MathUtils.clamp(this.x, FLYOVER_X - 6.1, FLYOVER_X + 6.1);
      } else {
        const bridgeX =
          this.z > 282 && this.z < 328
            ? BRIDGE_XS.find((bx) => Math.abs(this.bikeX - bx) < 6.5)
            : undefined;
        if (bridgeX !== undefined) {
          this.x = THREE.MathUtils.clamp(this.x, bridgeX - 6.1, bridgeX + 6.1);
        }
        this.x = THREE.MathUtils.clamp(this.x, -468, 375);
        this.z = THREE.MathUtils.clamp(this.z, -345, 355);
        this.resolveWorldCollisions(world, 0.55);
      }

      this.onFoot = true;
      this.walkPhase = 0;
      callbacks.onDismount();
    } else {
      const dist = this.getDistanceToBike();
      if (dist <= 4.4 && this.onFlyover === this.bikeOnFlyover) {
        this.x = this.bikeX;
        this.y = this.bikeY;
        this.z = this.bikeZ;
        this.yaw = this.bikeYaw;
        this.onFlyover = this.bikeOnFlyover;
        this.onFoot = false;
        r.speed = 0;
        r.hopY = 0;
        r.hopVel = 0;
        callbacks.onMount();
      } else {
        callbacks.onTooFarFromBike(Math.round(dist));
      }
    }
  }

  private resolveWorldCollisions(world: FreeRoamWorld, playerR: number): void {
    const r = this.player;
    for (const c of world.circles) {
      const dx = this.x - c.x;
      const dz = this.z - c.z;
      const dist = Math.hypot(dx, dz);
      const minR = c.r + playerR;
      if (dist < minR && dist > 1e-4) {
        this.x = c.x + (dx / dist) * minR;
        this.z = c.z + (dz / dist) * minR;
        r.speed *= 0.92;
      }
    }
    for (const box of world.aabbs) {
      const cx = THREE.MathUtils.clamp(this.x, box.minX, box.maxX);
      const cz = THREE.MathUtils.clamp(this.z, box.minZ, box.maxZ);
      const dx = this.x - cx;
      const dz = this.z - cz;
      const dist = Math.hypot(dx, dz);
      if (dist < playerR) {
        if (dist > 1e-4) {
          this.x = cx + (dx / dist) * playerR;
          this.z = cz + (dz / dist) * playerR;
        } else {
          const left = this.x - box.minX;
          const right = box.maxX - this.x;
          const top = this.z - box.minZ;
          const bottom = box.maxZ - this.z;
          const minPen = Math.min(left, right, top, bottom);
          if (minPen === left) this.x = box.minX - playerR;
          else if (minPen === right) this.x = box.maxX + playerR;
          else if (minPen === top) this.z = box.minZ - playerR;
          else this.z = box.maxZ + playerR;
        }
        r.speed *= 0.92;
      }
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
    dt: number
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
    if (this.comboTimer > 0) {
      this.comboTimer = Math.max(0, this.comboTimer - dt);
      if (this.comboTimer === 0) {
        this.comboCount = 0;
        this.comboLabel = '';
      }
    }

    const bikeTopMult =
      r.bikeType === 'roadbike'
        ? 1.07
        : r.bikeType === 'gravel'
          ? 1.02
          : r.bikeType === 'fixie'
            ? 0.99
            : 0.94;
    const bikeAccelMult =
      r.bikeType === 'fixie'
        ? 1.2
        : r.bikeType === 'seli'
          ? 1.12
          : r.bikeType === 'gravel'
            ? 1.08
            : 1.0;
    const bikeSteerMult =
      r.bikeType === 'seli'
        ? 1.24
        : r.bikeType === 'fixie'
          ? 1.12
          : r.bikeType === 'gravel'
            ? 1.12
            : 1.0;
    const bikeHopVel =
      r.bikeType === 'seli'
        ? 8.2
        : r.bikeType === 'gravel'
          ? 7.4
          : r.bikeType === 'fixie'
            ? 6.9
            : 6.7;

    if (input.bell && r.bellCooldown <= 0) {
      r.bellCooldown = 0.6;
      const reacted = world.ringBell(this.x, this.z, this.onFlyover);
      callbacks.onBell(reacted);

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
          this.addCombo('Wheelie', 0.12, 0, callbacks);
          callbacks.onWheelieBonus();
        }
      } else {
        r.wheelieAngle += (0 - r.wheelieAngle) * 12 * dt;
        r.wheelieHoldTimer = 0;
        this.wheelieBonusTimer = 0;
      }

      const wantsSprint = input.sprint && input.pedal && r.stamina > 0.05;
      r.sprinting = wantsSprint || this.secretTurbo;
      if (this.secretTurbo) {
        r.stamina = 1.0;
      } else if (wantsSprint) {
        r.stamina = Math.max(0, r.stamina - 0.22 * dt);
      } else {
        r.stamina = Math.min(1, r.stamina + 0.16 * dt);
      }

      r.coasting = !this.secretTurbo && !input.pedal && !input.brake && r.speed > 1.0;
      if (input.brake) {
        if (r.speed > 0.5) {
          r.speed = Math.max(0, r.speed - 22.0 * dt);
        } else {
          r.speed = Math.max(-3.5, r.speed - 7.5 * dt);
        }
      } else if (this.secretTurbo) {
        const accel = (input.pedal || input.sprint ? 34.0 : 18.0) * bikeAccelMult;
        r.speed += accel * dt;
      } else if (input.pedal) {
        const accel = (r.sprinting ? 14.5 : 10.2) * bikeAccelMult;
        r.speed += accel * dt;
      } else {
        r.speed -= Math.sign(r.speed) * Math.min(Math.abs(r.speed), (1.35 + Math.abs(r.speed) * 0.09) * dt);
      }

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
      const surfaceMult =
        this.currentSurface === 'gravel'
          ? r.bikeType === 'gravel'
            ? 1.08
            : 0.82
          : this.currentSurface === 'mud'
            ? r.bikeType === 'gravel'
              ? 0.96
              : 0.65
            : this.currentSurface === 'river'
              ? r.bikeType === 'gravel'
                ? 0.82
                : 0.54
              : 1.0;
      if (
        (this.currentSurface === 'river' || this.currentSurface === 'mud') &&
        Math.abs(r.speed) > 4.2 &&
        this.splashCooldown <= 0
      ) {
        this.splashCooldown = 1.6;
        callbacks.onWaterSplash(this.currentSurface === 'mud');
      }

      const baseCruiseMax = 19.0 * bikeTopMult * surfaceMult;
      const sprintMax = 25.0 * bikeTopMult * surfaceMult;
      const buffExtra =
        (r.boostTimer > 0 ? 4.5 : 0) +
        (this.coffeeBuffTimer > 0 ? 2.2 : 0) +
        (r.drafting ? 2.4 : 0);
      const maxCap = this.secretTurbo ? 45.0 : (r.sprinting ? sprintMax : baseCruiseMax) + buffExtra;
      if (r.speed > maxCap) {
        r.speed = Math.max(maxCap, r.speed - 14.0 * dt);
      }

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
    this.x += fwdX * r.speed * dt;
    this.z += fwdZ * r.speed * dt;

    if (!this.onFlyover) {
      if (
        Math.abs(this.x - FLYOVER_X) < 6.8 &&
        ((this.z >= FLYOVER_Z_MIN - 2 && this.z <= FLYOVER_Z_MIN + 24) ||
          (this.z >= FLYOVER_Z_MAX - 24 && this.z <= FLYOVER_Z_MAX + 2))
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
      !this.onFlyover && prevZ > 282 && prevZ < 328
        ? BRIDGE_XS.find((bx) => Math.abs(prevX - bx) < 6.5)
        : undefined;
    if (prevBridgeX !== undefined && this.z > 282 && this.z < 328) {
      this.x = THREE.MathUtils.clamp(this.x, prevBridgeX - 6.1, prevBridgeX + 6.1);
    }
    const onBridge = BRIDGE_XS.some((bx) => Math.abs(this.x - bx) < 6.5);
    if (!this.onFlyover && !onBridge && this.z > 282 && this.z < 328) {
      if (this.z < 305) this.z = 282;
      else this.z = 328;
    }

    if (!this.onFlyover) {
      this.resolveWorldCollisions(world, this.onFoot ? 0.55 : 0.85);
    }

    if (this.onFlyover) {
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

    if (!this.onFoot && !this.onFlyover) {
      for (const ramp of world.ramps) {
        if (
          ramp.cooldown <= 0 &&
          Math.abs(this.x - ramp.x) < ramp.halfW &&
          Math.abs(this.z - ramp.z) < ramp.halfL &&
          r.speed > 5.0
        ) {
          ramp.cooldown = 1.6;
          r.hopVel = Math.max(r.hopVel, 9.6);
          r.hopY = Math.max(r.hopY, 0.1);
          this.stats.bunnyhops++;
          this.addCombo('Ramp Launch', 0.14, 1.2, callbacks);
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

    for (const v of world.vehicles) {
      const vOnFly = Math.abs(v.fixedCoord - FLYOVER_X) < 10 && v.axis === 'z';
      if (vOnFly !== this.onFlyover) continue;
      const vx = v.axis === 'x' ? v.pos : v.fixedCoord + v.latShift;
      const vz = v.axis === 'z' ? v.pos : v.fixedCoord + v.latShift;
      const halfX = v.axis === 'x' ? v.halfL : v.halfW;
      const halfZ = v.axis === 'z' ? v.halfL : v.halfW;
      const adx = Math.abs(this.x - vx);
      const adz = Math.abs(this.z - vz);
      if (v.hitCooldown <= 0 && adx < halfX + 0.55 && adz < halfZ + 0.55 && r.hopY < 0.7) {
        v.hitCooldown = 1.2;
        r.speed *= 0.65;
        r.wobbleTimer = 0.45;
        this.comboCount = 0;
        this.comboTimer = 0;
        callbacks.onTrafficBump(v.kind);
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
        const missKind = v.variant === 'emak' ? 'emak' : v.kind;
        this.addCombo(missKind === 'emak' ? 'Sein Kanan!' : 'Near Miss', 0.14, 0.85, callbacks);
        callbacks.onNearMiss(missKind, this.comboCount);
      }
    }

    // Gang Harapan Polisi Tidur & Kucing Oren
    if (!this.onFlyover && !this.onFoot) {
      for (const gb of world.gangBumps) {
        if (gb.cooldown <= 0 && Math.abs(this.x - gb.x) < 0.7 && Math.abs(this.z - gb.z) < 2.4 && r.speed > 4) {
          gb.cooldown = 1.5;
          if (r.hopY > 0.2) {
            this.addCombo('Lompati Polisi Tidur', 0.12, 0.9, callbacks);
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
            this.addCombo('Lompati Kucing Oren', 0.16, 1.1, callbacks);
            callbacks.onCatClear();
          } else {
            r.speed *= 0.65;
            r.wobbleTimer = 0.45;
            callbacks.onCatHit();
          }
        }
      }
    }

    // Forest Fallen Logs & Crossing Wildlife
    if (isInForest(this.x, this.z) && !this.onFoot && r.speed > 4) {
      for (const fl of world.forestLogs) {
        if (fl.cooldown <= 0 && Math.hypot(this.x - fl.x, this.z - fl.z) < 2.1) {
          fl.cooldown = 1.6;
          if (r.hopY > 0.22) {
            this.addCombo('Lompati Batang Kayu', 0.14, 1.0, callbacks);
            callbacks.onLogClear();
          } else {
            r.speed *= r.bikeType === 'gravel' ? 0.84 : 0.68;
            r.wobbleTimer = 0.35;
            callbacks.onLogHit();
          }
        }
      }
      for (const w of world.wildlife) {
        if (w.cooldown <= 0 && Math.hypot(this.x - w.x, this.z - w.z) < 1.35) {
          w.cooldown = 2.4;
          if (r.hopY > 0.22) {
            this.addCombo(`Lompati ${w.label}`, 0.16, 1.1, callbacks);
            callbacks.onWildlifeClear(w.label);
          } else {
            r.speed *= 0.68;
            r.wobbleTimer = 0.45;
            callbacks.onWildlifeHit(w.label);
          }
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
        this.addCombo('Foto CFD', 0.18, 0.9, callbacks);
        callbacks.onPhotoSnap('cfd', 'Fotografer CFD');
      }
    }

    // Strava-style Sprint / KOM Segments
    if (this.onFoot && this.activeSegment) {
      this.activeSegment = null;
      this.segmentTimer = 0;
    }
    if (!this.onFoot) {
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
    if (this.activeMission) {
      this.missionTimer -= dt;
      if (
        this.activeMission.kind === 'goto' &&
        Math.hypot(this.x - this.activeMission.targetX, this.z - this.activeMission.targetZ) < 15.0
      ) {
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
    }

    for (const sp of world.spots) {
      if (sp.discovered) continue;
      if (sp.minY && this.y < sp.minY) continue;
      if (Math.hypot(this.x - sp.x, this.z - sp.z) < 14.0) {
        world.markSpotDiscovered(sp);
        const foundCount = world.spots.filter((s) => s.discovered).length;
        this.stats.spotsFound = foundCount;
        r.stamina = Math.min(1, r.stamina + 0.35);
        r.boostTimer = Math.max(r.boostTimer, 1.5);
        callbacks.onSpotFound(sp, foundCount, world.spots.length);
        if (foundCount === world.spots.length) {
          callbacks.onAllSpotsFound();
        }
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

    r.wheelAngle += (r.speed / 0.42) * dt;
    if (!r.coasting && Math.abs(r.speed) > 0.3) {
      const cadenceMult = r.sprinting ? 1.2 : 0.95;
      const pedalRate = Math.min(11.5, Math.max(2.0, Math.abs(r.speed) * 0.52 * cadenceMult));
      r.pedalPhase += pedalRate * dt;
    }
  }
}
