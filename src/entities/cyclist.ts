import * as THREE from 'three';
import { createContactShadowMaterial } from '../assets/shadows';
import {
  AllBikeTemplates,
  applyBikeLivery,
  BikeModelInstance,
  BikeRigSpec,
  getBikeTemplatesSync,
  instantiateBikeModel,
  loadBikeTemplates,
} from '../assets/bikeModels';
import { getHelmetColorHex, getLiveryTint, HELMET_COLOR_CATALOG } from '../core/progression';
import {
  ALL_CYCLIST_IDS,
  extractPolyMixamoRig,
  instantiatePolyCharacter,
  instantiatePolyStatic,
  loadPolyAsset,
  loadSharedCyclistExtraClips,
  POLY_CYCLISTS,
  POLY_UTILITIES,
  PolyCharacterInstance,
  PolyMixamoRig,
  posePolyRiderOnTwoWheeler,
} from '../assets/polyMollyAssets';
import { BikeLiveryId, BikeType, CyclistId, HelmetColorId, HelmetId, RacerState, TrackSample } from '../core/types';

// Shared geometries across all 8 cyclists
const WHEEL_GEO = new THREE.TorusGeometry(0.42, 0.048, 8, 22);
WHEEL_GEO.rotateY(Math.PI / 2);
const SPOKE_GEO = new THREE.BoxGeometry(0.02, 0.78, 0.025);
const TUBE_GEO = new THREE.CylinderGeometry(0.032, 0.032, 1, 6);
const TORSO_GEO = new THREE.CylinderGeometry(0.22, 0.175, 0.54, 10);
TORSO_GEO.scale(1.12, 1, 0.62);
const CRANK_DISC_GEO = new THREE.CylinderGeometry(0.11, 0.11, 0.02, 12);
CRANK_DISC_GEO.rotateZ(Math.PI / 2);
const CRANK_ARM_GEO = new THREE.BoxGeometry(0.022, 0.17, 0.03);
const BIDON_GEO = new THREE.CylinderGeometry(0.038, 0.035, 0.19, 8);
const BIDON_CAP_GEO = new THREE.CylinderGeometry(0.032, 0.036, 0.04, 8);
const DROP_END_GEO = new THREE.BoxGeometry(0.038, 0.14, 0.11);
const PEDAL_GEO = new THREE.BoxGeometry(0.11, 0.025, 0.09);
const CRANK_R = 0.165;
const THIGH_LEN = 0.42;
const SHIN_LEN = 0.43;
const CYCLIST_SHADOW_GEO = new THREE.PlaneGeometry(1.05, 2.25);
CYCLIST_SHADOW_GEO.rotateX(-Math.PI / 2);
const HEAD_GEO = new THREE.SphereGeometry(0.16, 12, 10);
const HELMET_GEO = new THREE.SphereGeometry(0.185, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.58);
const THIGH_GEO = new THREE.CylinderGeometry(0.068, 0.055, 0.42, 7);
const CALF_GEO = new THREE.CylinderGeometry(0.052, 0.04, 0.34, 7);
const SOCK_GEO = new THREE.CylinderGeometry(0.048, 0.043, 0.13, 7);
const SHOE_UPPER_GEO = new THREE.BoxGeometry(0.095, 0.08, 0.24);
const SHOE_SOLE_GEO = new THREE.BoxGeometry(0.10, 0.03, 0.25);
const PELVIS_GEO = new THREE.BoxGeometry(0.36, 0.17, 0.26);
const SADDLE_GEO = new THREE.BoxGeometry(0.14, 0.05, 0.26);
const LOWER_BACK_GEO = new THREE.BoxGeometry(0.39, 0.14, 0.22);
const HIP_CAP_GEO = new THREE.SphereGeometry(0.070, 8, 8);
const KNEE_CAP_GEO = new THREE.SphereGeometry(0.056, 8, 8);
const SHOULDER_GEO = new THREE.SphereGeometry(0.068, 8, 8);
const ELBOW_GEO = new THREE.SphereGeometry(0.048, 8, 8);
const GLOVE_GEO = new THREE.SphereGeometry(0.052, 8, 8);
const LIMB_UNIT_GEO = new THREE.CylinderGeometry(1, 1, 1, 7);

// Extra shared geometry (hoisted out of constructors: every cyclist reuses one copy)
const BLUR_DISC_GEO = new THREE.CircleGeometry(1, 20);
BLUR_DISC_GEO.rotateY(Math.PI / 2);
const WHEEL_MARK_GEO = new THREE.BoxGeometry(0.03, 0.05, 0.03);
const COG_GEO = new THREE.CylinderGeometry(0.045, 0.045, 0.016, 10);
COG_GEO.rotateZ(Math.PI / 2);
const GLASSES_GEO = new THREE.BoxGeometry(0.22, 0.045, 0.05);
const LIGHT_GEO = new THREE.BoxGeometry(0.1, 0.08, 0.06);
const HEEL_GEO = new THREE.BoxGeometry(0.102, 0.05, 0.055);
const HORN_GEO = new THREE.BoxGeometry(0.036, 0.04, 0.19);
const HINGE_GEO = new THREE.BoxGeometry(0.11, 0.13, 0.14);
const RACK_GEO = new THREE.BoxGeometry(0.18, 0.03, 0.44);
const FRAME_BAG_GEO = new THREE.BoxGeometry(0.08, 0.22, 0.42);
const ROLL_BAG_GEO = new THREE.CylinderGeometry(0.075, 0.075, 0.34, 8);
function makeBeamAlphaTexture(): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 64;
  cv.height = 128;
  const ctx = cv.getContext('2d')!;
  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0.0, 'rgba(255,255,255,0.95)');
  grad.addColorStop(0.25, 'rgba(255,255,255,0.55)');
  grad.addColorStop(0.7, 'rgba(255,255,255,0.16)');
  grad.addColorStop(1.0, 'rgba(255,255,255,0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 128);
  const tex = new THREE.CanvasTexture(cv);
  tex.needsUpdate = true;
  return tex;
}
const BEAM_ALPHA_TEX = makeBeamAlphaTexture();
const BEAM_GEO = new THREE.ConeGeometry(0.38, 3.0, 10, 1, true);
BEAM_GEO.translate(0, -1.5, 0);
BEAM_GEO.rotateX(-Math.PI / 2);
const DEEP_RIM_GEO = new THREE.TorusGeometry(0.34, 0.052, 8, 22);
DEEP_RIM_GEO.rotateY(Math.PI / 2);
const AERO_BLADE_GEO = new THREE.BoxGeometry(0.028, 0.68, 0.065);
const SELI_TIRE_GEO = new THREE.TorusGeometry(0.27, 0.044, 8, 18);
SELI_TIRE_GEO.rotateY(Math.PI / 2);
const SELI_WALL_GEO = new THREE.TorusGeometry(0.23, 0.018, 6, 18);
SELI_WALL_GEO.rotateY(Math.PI / 2);
const SELI_SPOKE_GEO = new THREE.BoxGeometry(0.018, 0.48, 0.02);
const GRAVEL_TIRE_GEO = new THREE.TorusGeometry(0.42, 0.068, 8, 22);
GRAVEL_TIRE_GEO.rotateY(Math.PI / 2);
const GRAVEL_WALL_GEO = new THREE.TorusGeometry(0.365, 0.022, 6, 22);
GRAVEL_WALL_GEO.rotateY(Math.PI / 2);

// Shared (non racer-specific) materials
const ROAD_RIM_MAT = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.7 });
const FIXIE_DEEP_MAT = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.25 });
const SELI_RIM_MAT = new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.65 });
const GRAVEL_TAN_MAT = new THREE.MeshStandardMaterial({ color: 0xc89b6e, roughness: 0.68 });
const GRAVEL_RIM_MAT = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.65 });
const ROAD_MAT = new THREE.MeshStandardMaterial({ color: 0x202632, roughness: 0.3, metalness: 0.55 });
const ROAD_ACCENT_MAT = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 });
const SELI_MAT = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.38, metalness: 0.35 });
const SILVER_MAT = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.3, metalness: 0.7 });
const GRAVEL_MAT = new THREE.MeshStandardMaterial({ color: 0x4a6b4e, roughness: 0.38, metalness: 0.35 });
const GRAVEL_ACCENT_MAT = new THREE.MeshStandardMaterial({ color: 0xd96b38, roughness: 0.42 });
const BAG_MAT = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.8 });
const REFLECTOR_MAT = new THREE.MeshBasicMaterial({ color: 0xfbbf24 });
const GLASSES_MAT = new THREE.MeshStandardMaterial({ color: 0x0b0f16, roughness: 0.15, metalness: 0.4 });
const CHAIN_MAT = new THREE.MeshStandardMaterial({ color: 0x2b2f38, roughness: 0.45, metalness: 0.8 });

// Rider rig constants
const HIP_X = 0.115;
const HIP_Y = 1.01;
const HIP_Z = -0.21;
const UPPER_ARM = 0.33;
const FORE_ARM = 0.34;

// Hand targets in front-fork-pivot space, [left, right], indexed like the bike variants (road, fixie, seli, gravel)
function makeGrips(x: number, y: number, z: number): [THREE.Vector3, THREE.Vector3] {
  return [new THREE.Vector3(-x, y, z), new THREE.Vector3(x, y, z)];
}
const GRIPS_BY_BIKE = [
  makeGrips(0.21, 1.07, 0.04),
  makeGrips(0.21, 1.06, 0.05),
  makeGrips(0.24, 1.11, 0.04),
  makeGrips(0.27, 1.08, 0.04),
];

const CYCLIST_HELMET_FIT: Record<CyclistId, { width: number; y: number; z: number; pitch: number }> = {
  'cyclist-1': { width: 0.425, y: 0.056, z: 0.028, pitch: -0.05 },
  'cyclist-2': { width: 0.436, y: 0.055, z: 0.028, pitch: -0.05 },
  'cyclist-3': { width: 0.405, y: 0.058, z: 0.030, pitch: -0.05 },
  'cyclist-4': { width: 0.442, y: 0.045, z: 0.024, pitch: -0.05 },
  'cyclist-female-1': { width: 0.418, y: 0.054, z: 0.022, pitch: -0.05 },
  'cyclist-female-2': { width: 0.372, y: 0.026, z: 0.022, pitch: -0.05 },
  'cyclist-female-3': { width: 0.364, y: 0.024, z: 0.022, pitch: -0.05 },
  'cyclist-female-4': { width: 0.386, y: 0.038, z: 0.022, pitch: -0.05 },
};

type HelmetColorMode = 'solid' | 'tint' | 'bright_tint' | 'none';

const ALL_HELMET_IDS: readonly HelmetId[] = ['standard', 'chill', 'aero', 'supreme'];

const HELMET_ASSET_FIT: Record<
  HelmetId,
  { relPath: string; widthMul: number; yOffRatio: number; zOffRatio: number; pitchOff: number; colorMode: HelmetColorMode }
> = {
  standard: { relPath: POLY_UTILITIES.helmet, widthMul: 1.0, yOffRatio: 0, zOffRatio: 0, pitchOff: 0, colorMode: 'solid' },
  chill: { relPath: POLY_UTILITIES.chillHelmet, widthMul: 1.06, yOffRatio: -0.7, zOffRatio: 0, pitchOff: 0, colorMode: 'bright_tint' },
  aero: { relPath: POLY_UTILITIES.aeroHelmet, widthMul: 1.1, yOffRatio: -0.44, zOffRatio: 0.05, pitchOff: 0, colorMode: 'tint' },
  supreme: { relPath: POLY_UTILITIES.supremeHelmet, widthMul: 1.22, yOffRatio: -0.37, zOffRatio: 0, pitchOff: 0, colorMode: 'none' },
};

const helmetMatCache = new Map<number, THREE.MeshStandardMaterial>();
const tintedHelmetMatCache = new Map<string, THREE.MeshStandardMaterial>();
let chillBrightTex: THREE.CanvasTexture | null = null;

function getHelmetMaterial(hex: number): THREE.MeshStandardMaterial {
  let mat = helmetMatCache.get(hex);
  if (!mat) {
    mat = new THREE.MeshStandardMaterial({
      color: hex,
      roughness: 0.48,
      metalness: 0.1,
      side: THREE.DoubleSide,
    });
    helmetMatCache.set(hex, mat);
  }
  return mat;
}

function getBrightenedChillTexture(srcTex: THREE.Texture | null): THREE.Texture | null {
  if (chillBrightTex) return chillBrightTex;
  const img = srcTex?.image as CanvasImageSource | { width?: number; height?: number } | undefined;
  const w = img && typeof (img as { width?: number }).width === 'number' ? (img as { width: number }).width : 0;
  const h = img && typeof (img as { height?: number }).height === 'number' ? (img as { height: number }).height : 0;
  if (!img || w <= 0 || h <= 0) return srcTex;
  try {
    const cv = document.createElement('canvas');
    cv.width = w;
    cv.height = h;
    const ctx = cv.getContext('2d');
    if (!ctx) return srcTex;
    ctx.drawImage(img as CanvasImageSource, 0, 0, w, h);
    const imgData = ctx.getImageData(0, 0, w, h);
    const d = imgData.data;
    for (let i = 0; i < d.length; i += 4) {
      const luma = d[i] * 0.299 + d[i + 1] * 0.587 + d[i + 2] * 0.114;
      const g =
        luma > 85
          ? Math.min(250, Math.round(168 + ((luma - 85) / 170) * 82))
          : Math.min(90, Math.round(luma * 0.85));
      d[i] = g;
      d[i + 1] = g;
      d[i + 2] = g;
    }
    ctx.putImageData(imgData, 0, 0);
    const tex = new THREE.CanvasTexture(cv);
    tex.flipY = srcTex?.flipY ?? false;
    tex.colorSpace = THREE.SRGBColorSpace;
    tex.needsUpdate = true;
    chillBrightTex = tex;
    return tex;
  } catch {
    return srcTex;
  }
}

function getTintedHelmetMaterial(
  helmetId: HelmetId,
  colorId: HelmetColorId,
  baseMat: THREE.Material,
  mode: 'tint' | 'bright_tint'
): THREE.Material {
  if (!(baseMat instanceof THREE.MeshStandardMaterial)) return baseMat;
  const key = `${helmetId}:${colorId}`;
  let cached = tintedHelmetMatCache.get(key);
  if (!cached) {
    cached = baseMat.clone();
    cached.color.setHex(getHelmetColorHex(colorId));
    if (mode === 'bright_tint' && cached.map) {
      cached.map = getBrightenedChillTexture(cached.map);
    }
    tintedHelmetMatCache.set(key, cached);
  }
  return cached;
}

function mountHelmetOnHeadBone(
  headBone: THREE.Object3D,
  cyclistId: CyclistId,
  helmetId: HelmetId,
  helmetColorId: HelmetColorId,
  shouldKeep: () => boolean,
  onMounted: (node: THREE.Object3D) => void
): void {
  const fit = CYCLIST_HELMET_FIT[cyclistId];
  const spec = HELMET_ASSET_FIT[helmetId] ?? HELMET_ASSET_FIT.standard;
  const solidMat = spec.colorMode === 'solid' ? getHelmetMaterial(getHelmetColorHex(helmetColorId)) : null;

  void loadPolyAsset(spec.relPath)
    .then((helmetTpl) => {
      if (!shouldKeep()) return;
      const helmetNode = helmetTpl.scene.clone(true);
      if (solidMat) {
        helmetNode.traverse((obj) => {
          if (obj instanceof THREE.Mesh) {
            obj.material = solidMat;
          }
        });
      } else if (spec.colorMode === 'tint' || spec.colorMode === 'bright_tint') {
        const mode = spec.colorMode;
        helmetNode.traverse((obj) => {
          if (obj instanceof THREE.Mesh && !Array.isArray(obj.material) && obj.material) {
            obj.material = getTintedHelmetMaterial(helmetId, helmetColorId, obj.material, mode);
          }
        });
      }
      const s = (fit.width * spec.widthMul) / Math.max(0.05, helmetTpl.size.x);
      helmetNode.scale.setScalar(s);
      helmetNode.position.set(0, fit.y + spec.yOffRatio * fit.width, fit.z + spec.zOffRatio * fit.width);
      helmetNode.rotation.set(fit.pitch + spec.pitchOff, 0, 0);
      headBone.add(helmetNode);
      onMounted(helmetNode);
    })
    .catch(() => {});
}

interface ArmRig {
  side: number;
  shoulder: THREE.Vector3; // torsoPivot-local
  sleeve: THREE.Mesh;
  upperSkin: THREE.Mesh;
  fore: THREE.Mesh;
  elbow: THREE.Mesh;
  glove: THREE.Mesh;
}

// Scratch objects (module-level: no per-frame allocations)
const Y_AXIS = new THREE.Vector3(0, 1, 0);
const _grip = new THREE.Vector3();
const _dir = new THREE.Vector3();
const _pole = new THREE.Vector3();
const _elbow = new THREE.Vector3();
const _hand = new THREE.Vector3();
const _mid = new THREE.Vector3();
const _seg = new THREE.Vector3();
const _invTorso = new THREE.Matrix4();
const _ikSeat = new THREE.Vector3();
const _ikGripL = new THREE.Vector3();
const _ikGripR = new THREE.Vector3();
const _ikFootL = new THREE.Vector3();
const _ikFootR = new THREE.Vector3();

function placeSegment(mesh: THREE.Mesh, p1: THREE.Vector3, p2: THREE.Vector3, radius: number): void {
  _seg.subVectors(p2, p1);
  const len = Math.max(_seg.length(), 1e-4);
  mesh.position.copy(p1).addScaledVector(_seg, 0.5);
  mesh.scale.set(radius, len, radius);
  mesh.quaternion.setFromUnitVectors(Y_AXIS, _seg.multiplyScalar(1 / len));
}

const FRAME_MAT = new THREE.MeshStandardMaterial({
  color: 0xe6edf5,
  roughness: 0.25,
  metalness: 0.6,
});
const TIRE_MAT = new THREE.MeshStandardMaterial({
  color: 0x161920,
  roughness: 0.85,
});
const SKIN_MAT = new THREE.MeshStandardMaterial({
  color: 0xd9a88a,
  roughness: 0.65,
});
const SHORT_MAT = new THREE.MeshStandardMaterial({
  color: 0x181c24,
  roughness: 0.75,
});
const SOCK_MAT = new THREE.MeshStandardMaterial({
  color: 0xf4f6f8,
  roughness: 0.65,
});
const SHOE_MAT = new THREE.MeshStandardMaterial({
  color: 0x181b22,
  roughness: 0.42,
  metalness: 0.12,
});
const SOLE_MAT = new THREE.MeshStandardMaterial({
  color: 0xf4f6f8,
  roughness: 0.55,
});
const TAILLIGHT_MAT = new THREE.MeshBasicMaterial({ color: 0xff2a40 });
const HEADLIGHT_MAT = new THREE.MeshBasicMaterial({ color: 0xfff3c4 });

// Baked form-shading so a flat canvas jersey reads as fabric wrapped around a body (zero runtime cost).
// Texture u: 0.5 = back, 0 / 1 = front, 0.25 / 0.75 = sides.
function shadeJersey(ctx: CanvasRenderingContext2D, vest: boolean): void {
  const side = ctx.createLinearGradient(0, 0, 256, 0);
  side.addColorStop(0, 'rgba(0,0,0,0.10)');
  side.addColorStop(0.25, 'rgba(0,0,0,0.26)');
  side.addColorStop(0.5, 'rgba(255,255,255,0.05)');
  side.addColorStop(0.75, 'rgba(0,0,0,0.26)');
  side.addColorStop(1, 'rgba(0,0,0,0.10)');
  ctx.fillStyle = side;
  ctx.fillRect(0, 0, 256, 128);

  const vert = ctx.createLinearGradient(0, 0, 0, 128);
  vert.addColorStop(0, 'rgba(255,255,255,0.10)');
  vert.addColorStop(1, 'rgba(0,0,0,0.20)');
  ctx.fillStyle = vert;
  ctx.fillRect(0, 0, 256, 128);

  // Deterministic fabric wrinkles around the waist
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 16; i++) {
    const x = 8 + ((i * 53) % 240);
    const y = 82 + ((i * 29) % 40);
    const len = 12 + ((i * 7) % 14);
    ctx.strokeStyle = 'rgba(0,0,0,0.11)';
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.quadraticCurveTo(x + len * 0.5, y + 2.5, x + len, y - 1);
    ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.moveTo(x, y + 2);
    ctx.quadraticCurveTo(x + len * 0.5, y + 4.5, x + len, y + 1);
    ctx.stroke();
  }

  // Collar band
  ctx.fillStyle = 'rgba(0,0,0,0.28)';
  ctx.fillRect(0, 0, 256, 7);

  if (!vest) {
    // Front zipper seam + 3 rear pockets
    ctx.fillStyle = 'rgba(0,0,0,0.38)';
    ctx.fillRect(0, 0, 2, 128);
    ctx.fillRect(254, 0, 2, 128);
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = 'rgba(0,0,0,0.22)';
      ctx.fillRect(74 + i * 38, 112, 34, 16);
      ctx.fillStyle = 'rgba(255,255,255,0.12)';
      ctx.fillRect(74 + i * 38, 112, 34, 1.5);
    }
  }
}

function createJerseyTexture(racer: RacerState): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  if (racer.isAnomalyVest) {
    // Rompi TIBA-TIBA CYCLING: Navy utility vest, reflective shoulder tabs, red/green/yellow pockets
    ctx.fillStyle = '#111927';
    ctx.fillRect(0, 0, 256, 128);

    // Reflective silver shoulder strips
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(42, 6, 28, 10);
    ctx.fillRect(186, 6, 28, 10);

    // Back (u ~ 0.5, x = 128): Bold TIBA-TIBA (red) + CYCLING (white)
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#dc2626';
    ctx.font = 'bold 21px sans-serif';
    ctx.fillText('TIBA-TIBA', 128, 36);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('CYCLING', 128, 58);

    // Front (u ~ 0 & 1, x = 0..56 and 200..256): zipper + colorful cargo pockets + chest badge
    ctx.fillStyle = '#cbd5e1';
    ctx.fillRect(0, 12, 3, 112);
    ctx.fillRect(253, 12, 3, 112);
    // Green mid pockets
    ctx.fillStyle = '#056839';
    ctx.fillRect(12, 46, 28, 22);
    ctx.fillRect(216, 46, 28, 22);
    // Yellow & Red lower cargo pockets
    ctx.fillStyle = '#eab308';
    ctx.fillRect(212, 76, 32, 34);
    ctx.fillStyle = '#dc2626';
    ctx.fillRect(10, 76, 32, 34);
    ctx.fillRect(12, 22, 18, 16);
    // Circular chest patch
    ctx.fillStyle = '#f8fafc';
    ctx.beginPath();
    ctx.arc(228, 28, 11, 0, Math.PI * 2);
    ctx.fill();

    shadeJersey(ctx, true);
    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    tex.colorSpace = THREE.SRGBColorSpace;
    return tex;
  }

  ctx.fillStyle = racer.jerseyColor;
  ctx.fillRect(0, 0, 256, 128);

  // Crisp racing stripe band
  ctx.fillStyle = racer.accentColor;
  ctx.fillRect(0, 46, 256, 14);

  // Back of cylinder maps around u ~ 0.5 (x=128)
  ctx.fillStyle = racer.isAnomaly ? '#c83e37' : '#ffffff';
  ctx.fillRect(102, 66, 52, 42);
  ctx.fillStyle = racer.isAnomaly ? '#ffffff' : '#14171f';
  ctx.font = 'bold 28px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(
    racer.isAnomaly ? '⚡' : String(racer.id + 1).padStart(2, '0'),
    128,
    88
  );

  if (racer.isPlayer || racer.isAnomaly) {
    ctx.fillStyle = racer.isAnomaly ? '#e04d45' : '#ffffff';
    ctx.font = 'bold 13px sans-serif';
    ctx.fillText(racer.isAnomaly ? 'TIBA-TIBA.CYC' : 'tibatiba.cyc', 128, 30);
  }

  shadeJersey(ctx, false);
  const tex = new THREE.CanvasTexture(canvas);
  tex.anisotropy = 4;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function solveLegIK(
  hip: THREE.Group,
  knee: THREE.Group,
  ankle: THREE.Group,
  pedalAngle: number,
  hipY = 1.01,
  hipZ = -0.21,
  crankY = 0.42,
  crankZ = -0.05,
  crankR = CRANK_R,
  l1 = THIGH_LEN,
  l2 = SHIN_LEN
): void {
  const py = crankY + crankR * Math.cos(pedalAngle);
  const pz = crankZ + crankR * Math.sin(pedalAngle);
  const ay = py + 0.065;
  const az = pz - 0.035;

  const dy = ay - hipY;
  const dz = az - hipZ;
  const dist = THREE.MathUtils.clamp(Math.hypot(dy, dz), 0.16, l1 + l2 - 0.012);
  const phi = Math.atan2(dz, -dy);
  const cosHipOff = THREE.MathUtils.clamp((l1 * l1 + dist * dist - l2 * l2) / (2 * l1 * dist), -1, 1);
  const theta1 = phi + Math.acos(cosHipOff);
  const cosKnee = THREE.MathUtils.clamp((l1 * l1 + l2 * l2 - dist * dist) / (2 * l1 * l2), -1, 1);
  const kneeBend = Math.PI - Math.acos(cosKnee);

  hip.rotation.x = -theta1;
  knee.rotation.x = kneeBend;
  ankle.rotation.x = -(hip.rotation.x + knee.rotation.x) + 0.05 + Math.sin(pedalAngle) * 0.09;
}

function enableShadowOnObject(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (obj instanceof THREE.Mesh) {
      const mat = Array.isArray(obj.material) ? obj.material[0] : obj.material;
      if (mat && mat.transparent && !mat.depthWrite) return;
      obj.castShadow = true;
      obj.receiveShadow = true;
    }
  });
}

export class CyclistMesh {
  readonly root = new THREE.Group();
  private readonly shadowMesh: THREE.Mesh;
  private readonly leanGroup = new THREE.Group();
  private readonly frontForkPivot = new THREE.Group();
  private readonly frontWheel = new THREE.Group();
  private readonly rearWheel = new THREE.Group();
  private readonly crankGroup = new THREE.Group();
  private readonly torsoPivot = new THREE.Group();
  private readonly leftHip = new THREE.Group();
  private readonly leftKnee = new THREE.Group();
  private readonly leftAnkle = new THREE.Group();
  private readonly rightHip = new THREE.Group();
  private readonly rightKnee = new THREE.Group();
  private readonly rightAnkle = new THREE.Group();
  private readonly rideArmsGroup = new THREE.Group();
  private readonly celebrateArmsGroup = new THREE.Group();
  private readonly roadFrameGroup = new THREE.Group();
  private readonly fixieFrameGroup = new THREE.Group();
  private readonly seliFrameGroup = new THREE.Group();
  private readonly gravelFrameGroup = new THREE.Group();
  private readonly roadBarGroup = new THREE.Group();
  private readonly fixieBarGroup = new THREE.Group();
  private readonly seliBarGroup = new THREE.Group();
  private readonly gravelBarGroup = new THREE.Group();
  private readonly frontWheelVariants: THREE.Group[] = [];
  private readonly rearWheelVariants: THREE.Group[] = [];
  private readonly pelvisMesh: THREE.Mesh;
  private readonly saddleMesh: THREE.Mesh;
  private readonly headlightBeam: THREE.Mesh;
  private readonly isPlayerRacer: boolean;
  private mountBlend = 0;
  private bikeFallAngle = 0;
  private crashProgress = 0;
  private liftProgress = 0;
  private readonly tmpRightLegPole = new THREE.Vector3(-0.14, 0.08, 1.0);
  private readonly tmpLegPoleApex = new THREE.Vector3(0.0, 0.92, -0.4);
  private readonly glbBikes: Partial<Record<BikeType, BikeModelInstance>> = {};
  private activeGlb: BikeModelInstance | null = null;
  private activeSpec: BikeRigSpec | null = null;
  private glbTemplates: AllBikeTemplates | null = null;
  private riderVisible = true;
  private currentBikeType: BikeType = 'roadbike';
  private currentLiveryId: BikeLiveryId = 'default';
  private currentHelmetId: HelmetId | null = 'standard';
  private currentHelmetColorId: HelmetColorId = 'white';
  private activeHelmetNode: THREE.Object3D | null = null;
  private helmetLoadToken = 0;
  private ghostMode = false;
  private chatSprite: THREE.Sprite | null = null;
  private chatTimer = 0;
  private leaderSprite: THREE.Sprite | null = null;
  private visualPedalPhase = 0;
  private readonly torsoMesh: THREE.Mesh;
  private readonly headPivot = new THREE.Group();
  private readonly arms: ArmRig[] = [];
  private grips = GRIPS_BY_BIKE[0];
  private readonly chainStd = new THREE.Group();
  private readonly chainSeli = new THREE.Group();
  private readonly blurMat = new THREE.MeshBasicMaterial({
    color: 0xaab2bf,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  private readonly blurDiscs: THREE.Mesh[] = [];
  private readonly wheelDetail: THREE.Mesh[] = []; // spokes + reflector: hidden at speed / far away
  private readonly smallDetail: THREE.Object3D[] = []; // joint caps, glasses...: hidden at far LOD
  private readonly ownedMaterials: THREE.Material[] = [];
  private spokesShown = true;
  private discsShown = false;
  private standBlend = 0;
  private prevSpeed = 0;
  private accel = 0;
  private lodFar = false;
  private disposed = false;
  private frame = 0;
  private readonly timeOffset = Math.random() * 100;
  private readonly tmpTarget = new THREE.Vector3();
  private currentCyclistId: CyclistId;
  private cyclistLoadToken = 0;
  private polyRiderGroup: THREE.Group | null = null;
  private polyRiderInst: PolyCharacterInstance | null = null;
  private polyRiderScale = 1.02;
  private polyCelebrating = false;
  private polyActionClip: 'eat' | 'drink' | null = null;
  private polyActionTimer = 0;
  private polyActionPlaying = false;
  private riderDrinkMount: THREE.Group | null = null;
  private riderDrinkCup: THREE.Group | null = null;
  private riderDrinkBottle: THREE.Group | null = null;
  private riderFoodBurger: THREE.Group | null = null;
  private riderDrinkKind: 'cup' | 'bottle' = 'cup';
  private polyLastTimeMs = performance.now();
  private polyRig: PolyMixamoRig | null = null;
  private lastRacerRef: RacerState | null = null;

  constructor(scene: THREE.Object3D, racer: RacerState) {
    this.isPlayerRacer = racer.isPlayer;
    if (!racer.isPlayer) {
      this.currentHelmetId = ALL_HELMET_IDS[Math.floor(Math.random() * ALL_HELMET_IDS.length)];
      this.currentHelmetColorId =
        this.currentHelmetId === 'supreme'
          ? 'white'
          : HELMET_COLOR_CATALOG[Math.floor(Math.random() * HELMET_COLOR_CATALOG.length)].id;
    }
    this.currentCyclistId = racer.cyclistId ?? ALL_CYCLIST_IDS[Math.abs(racer.id) % ALL_CYCLIST_IDS.length];
    // Soft ground contact shadow anchored flat under root
    this.shadowMesh = new THREE.Mesh(CYCLIST_SHADOW_GEO, createContactShadowMaterial(0.45));
    this.shadowMesh.position.y = -0.04;
    this.root.add(this.shadowMesh);

    const jerseyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: createJerseyTexture(racer),
      emissive: racer.isPlayer ? racer.jerseyColor : '#000000',
      emissiveIntensity: racer.isPlayer ? 0.16 : 0,
      roughness: 0.5,
    });
    const solidJerseyMat = new THREE.MeshStandardMaterial({
      color: racer.jerseyColor,
      roughness: 0.48,
    });
    const helmetMat = new THREE.MeshStandardMaterial({
      color: racer.accentColor,
      emissive: racer.accentColor,
      emissiveIntensity: 0.22,
      roughness: 0.25,
    });


    const buildWheel = (
      grp: THREE.Group,
      parent: THREE.Group,
      variantsOut: THREE.Group[],
      x: number,
      y: number,
      z: number
    ): void => {
      // Every variant gets a rim reflector (rotation cue) and a translucent blur disc.
      // At speed the spokes + reflector hide and the disc fades in = cheap motion blur.
      const finish = (w: THREE.Group, rimRadius: number, spokes: THREE.Mesh[]): void => {
        const disc = new THREE.Mesh(BLUR_DISC_GEO, this.blurMat);
        disc.scale.set(1, rimRadius, rimRadius);
        disc.visible = false;
        const mark = new THREE.Mesh(WHEEL_MARK_GEO, REFLECTOR_MAT);
        mark.position.set(0, rimRadius, 0);
        w.add(disc, mark);
        this.blurDiscs.push(disc);
        this.wheelDetail.push(mark, ...spokes);
      };

      // 0: Roadbike 700c slim spoked wheel
      const roadW = new THREE.Group();
      roadW.add(new THREE.Mesh(WHEEL_GEO, TIRE_MAT));
      const rs1 = new THREE.Mesh(SPOKE_GEO, ROAD_RIM_MAT);
      const rs2 = new THREE.Mesh(SPOKE_GEO, ROAD_RIM_MAT);
      rs2.rotation.x = Math.PI * 0.5;
      roadW.add(rs1, rs2);
      finish(roadW, 0.37, [rs1, rs2]);

      // 1: Fixie 700c deep-dish aero wheel + 3-blade aerospoke
      const fixieW = new THREE.Group();
      fixieW.add(new THREE.Mesh(WHEEL_GEO, TIRE_MAT));
      fixieW.add(new THREE.Mesh(DEEP_RIM_GEO, FIXIE_DEEP_MAT));
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(AERO_BLADE_GEO, FIXIE_DEEP_MAT);
        blade.rotation.x = (b * Math.PI) / 3;
        fixieW.add(blade);
      }
      finish(fixieW, 0.33, []);

      // 2: Seli 20" compact gum-wall wheel
      const seliW = new THREE.Group();
      seliW.add(new THREE.Mesh(SELI_TIRE_GEO, TIRE_MAT));
      seliW.add(new THREE.Mesh(SELI_WALL_GEO, SELI_RIM_MAT));
      const ss1 = new THREE.Mesh(SELI_SPOKE_GEO, ROAD_RIM_MAT);
      const ss2 = new THREE.Mesh(SELI_SPOKE_GEO, ROAD_RIM_MAT);
      ss2.rotation.x = Math.PI * 0.5;
      seliW.add(ss1, ss2);
      finish(seliW, 0.23, [ss1, ss2]);

      // 3: Gravel 700x45c knobby tanwall wheel
      const gravelW = new THREE.Group();
      gravelW.add(new THREE.Mesh(GRAVEL_TIRE_GEO, TIRE_MAT));
      gravelW.add(new THREE.Mesh(GRAVEL_WALL_GEO, GRAVEL_TAN_MAT));
      const gSpokes: THREE.Mesh[] = [];
      for (let k = 0; k < 4; k++) {
        const gs = new THREE.Mesh(SPOKE_GEO, GRAVEL_RIM_MAT);
        gs.rotation.x = (k * Math.PI) / 4;
        gravelW.add(gs);
        gSpokes.push(gs);
      }
      finish(gravelW, 0.37, gSpokes);

      variantsOut.push(roadW, fixieW, seliW, gravelW);
      grp.add(roadW, fixieW, seliW, gravelW);
      grp.position.set(x, y, z);
      parent.add(grp);
    };

    buildWheel(this.rearWheel, this.leanGroup, this.rearWheelVariants, 0, 0.42, -0.68);

    // Steerable Front Fork Pivot
    this.frontForkPivot.position.set(0, 0, 0.44);
    buildWheel(this.frontWheel, this.frontForkPivot, this.frontWheelVariants, 0, 0.42, 0.24);
    this.leanGroup.add(this.frontForkPivot);

    // Frame tube helper
    const addTube = (
      p1: [number, number, number],
      p2: [number, number, number],
      parent: THREE.Group,
      mat: THREE.Material,
      radiusScale = 1.0
    ): void => {
      const a = new THREE.Vector3(...p1);
      const b = new THREE.Vector3(...p2);
      const len = a.distanceTo(b);
      const m = new THREE.Mesh(TUBE_GEO, mat);
      m.scale.set(radiusScale, len, radiusScale);
      m.position.copy(a).lerp(b, 0.5);
      m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
      parent.add(m);
    };

    const fixieMat = new THREE.MeshStandardMaterial({
      color: racer.isPlayer ? 0xf59e0b : 0x06b6d4,
      roughness: 0.25,
      metalness: 0.55,
    });

    this.ownedMaterials.push(jerseyMat, solidJerseyMat, helmetMat, fixieMat, this.blurMat);

    // 1. ROADBIKE FRAME & DROP BAR + BIDON
    addTube([0, 0.42, -0.68], [0, 0.96, -0.25], this.roadFrameGroup, ROAD_MAT);
    addTube([0, 0.42, -0.68], [0, 0.42, -0.05], this.roadFrameGroup, ROAD_MAT);
    addTube([0, 0.42, -0.05], [0, 0.96, -0.25], this.roadFrameGroup, ROAD_MAT);
    addTube([0, 0.96, -0.25], [0, 0.96, 0.44], this.roadFrameGroup, ROAD_ACCENT_MAT, 1.15);
    addTube([0, 0.42, -0.05], [0, 0.96, 0.44], this.roadFrameGroup, ROAD_MAT, 1.15);
    const bidon = new THREE.Mesh(BIDON_GEO, helmetMat);
    bidon.position.set(0, 0.68, 0.16);
    bidon.rotation.x = -0.68;
    const bidonCap = new THREE.Mesh(BIDON_CAP_GEO, SHOE_MAT);
    bidonCap.position.set(0, 0.77, 0.23);
    bidonCap.rotation.x = -0.68;
    this.roadFrameGroup.add(bidon, bidonCap);

    addTube([0, 0.42, 0.24], [0, 1.04, 0], this.roadBarGroup, ROAD_MAT);
    const roadBar = new THREE.Mesh(TUBE_GEO, ROAD_MAT);
    roadBar.scale.set(0.9, 0.54, 0.9);
    roadBar.rotation.z = Math.PI * 0.5;
    roadBar.position.set(0, 1.04, 0.04);
    this.roadBarGroup.add(roadBar);
    for (const side of [-1, 1]) {
      const drop = new THREE.Mesh(DROP_END_GEO, SHOE_MAT);
      drop.position.set(side * 0.25, 0.97, 0.05);
      this.roadBarGroup.add(drop);
    }

    // 2. FIXIE FRAME & BULLHORN BAR
    addTube([0, 0.42, -0.68], [0, 0.96, -0.25], this.fixieFrameGroup, fixieMat, 1.1);
    addTube([0, 0.42, -0.68], [0, 0.42, -0.05], this.fixieFrameGroup, fixieMat, 1.1);
    addTube([0, 0.42, -0.05], [0, 0.96, -0.25], this.fixieFrameGroup, fixieMat, 1.15);
    addTube([0, 0.96, -0.25], [0, 0.97, 0.44], this.fixieFrameGroup, fixieMat, 1.35);
    addTube([0, 0.42, -0.05], [0, 0.97, 0.44], this.fixieFrameGroup, fixieMat, 1.45);

    addTube([0, 0.42, 0.24], [0, 1.03, 0], this.fixieBarGroup, fixieMat, 1.15);
    const fixieBar = new THREE.Mesh(TUBE_GEO, SHOE_MAT);
    fixieBar.scale.set(0.85, 0.52, 0.85);
    fixieBar.rotation.z = Math.PI * 0.5;
    fixieBar.position.set(0, 1.03, 0.04);
    this.fixieBarGroup.add(fixieBar);
    for (const side of [-1, 1]) {
      const horn = new THREE.Mesh(HORN_GEO, fixieMat);
      horn.position.set(side * 0.24, 1.04, 0.12);
      horn.rotation.x = -0.18;
      this.fixieBarGroup.add(horn);
    }

    // 3. SELI (FOLDING BIKE) STEP-THROUGH LOW BEAM + HINGE + TALL POST + RACK
    addTube([0, 0.27, -0.68], [0, 0.54, -0.21], this.seliFrameGroup, SELI_MAT, 1.05);
    addTube([0, 0.27, -0.68], [0, 0.36, -0.05], this.seliFrameGroup, SELI_MAT, 1.05);
    addTube([0, 0.36, -0.05], [0, 0.96, -0.24], this.seliFrameGroup, SILVER_MAT, 1.0); // tall folding seatpost
    addTube([0, 0.40, -0.10], [0, 0.62, 0.42], this.seliFrameGroup, SELI_MAT, 1.75); // thick low folding main beam
    const hingeClasp = new THREE.Mesh(HINGE_GEO, SILVER_MAT);
    hingeClasp.position.set(0, 0.51, 0.16);
    const rearRack = new THREE.Mesh(RACK_GEO, SILVER_MAT);
    rearRack.position.set(0, 0.58, -0.58);
    this.seliFrameGroup.add(hingeClasp, rearRack);

    addTube([0, 0.27, 0.24], [0, 0.62, 0], this.seliBarGroup, SELI_MAT, 1.15); // short 20" fork
    addTube([0, 0.62, 0], [0, 1.08, 0.03], this.seliBarGroup, SILVER_MAT, 1.05); // tall folding stem
    const seliBar = new THREE.Mesh(TUBE_GEO, SHOE_MAT);
    seliBar.scale.set(0.85, 0.58, 0.85);
    seliBar.rotation.z = Math.PI * 0.5;
    seliBar.position.set(0, 1.08, 0.04);
    this.seliBarGroup.add(seliBar);

    // 4. GRAVEL FRAME, BIKEPACKING FRAME BAG & FLARED DROP BAR + ROLL BAG
    addTube([0, 0.43, -0.68], [0, 0.96, -0.25], this.gravelFrameGroup, GRAVEL_ACCENT_MAT, 1.1);
    addTube([0, 0.43, -0.68], [0, 0.42, -0.05], this.gravelFrameGroup, GRAVEL_MAT, 1.15);
    addTube([0, 0.42, -0.05], [0, 0.96, -0.25], this.gravelFrameGroup, GRAVEL_MAT, 1.2);
    addTube([0, 0.96, -0.25], [0, 0.98, 0.44], this.gravelFrameGroup, GRAVEL_MAT, 1.25);
    addTube([0, 0.42, -0.05], [0, 0.98, 0.44], this.gravelFrameGroup, GRAVEL_MAT, 1.3);
    const frameBag = new THREE.Mesh(FRAME_BAG_GEO, BAG_MAT);
    frameBag.position.set(0, 0.78, 0.08);
    const gBidon = new THREE.Mesh(BIDON_GEO, GRAVEL_ACCENT_MAT);
    gBidon.position.set(0, 0.64, 0.16);
    gBidon.rotation.x = -0.68;
    this.gravelFrameGroup.add(frameBag, gBidon);

    addTube([0, 0.43, 0.24], [0, 1.05, 0], this.gravelBarGroup, GRAVEL_ACCENT_MAT, 1.2);
    const gravelBar = new THREE.Mesh(TUBE_GEO, SHOE_MAT);
    gravelBar.scale.set(0.95, 0.60, 0.95);
    gravelBar.rotation.z = Math.PI * 0.5;
    gravelBar.position.set(0, 1.05, 0.04);
    this.gravelBarGroup.add(gravelBar);
    for (const side of [-1, 1]) {
      const flaredDrop = new THREE.Mesh(DROP_END_GEO, SHOE_MAT);
      flaredDrop.position.set(side * 0.29, 0.98, 0.05);
      flaredDrop.rotation.z = side * 0.18;
      this.gravelBarGroup.add(flaredDrop);
    }
    const barRollBag = new THREE.Mesh(ROLL_BAG_GEO, BAG_MAT);
    barRollBag.rotation.z = Math.PI * 0.5;
    barRollBag.position.set(0, 0.96, 0.14);
    this.gravelBarGroup.add(barRollBag);

    this.leanGroup.add(this.roadFrameGroup, this.fixieFrameGroup, this.seliFrameGroup, this.gravelFrameGroup);
    this.frontForkPivot.add(this.roadBarGroup, this.fixieBarGroup, this.seliBarGroup, this.gravelBarGroup);

    // Crankset, Chainring & Pedals (radius = CRANK_R = 0.165)
    this.crankGroup.position.set(0, 0.42, -0.05);
    const chainring = new THREE.Mesh(CRANK_DISC_GEO, FRAME_MAT);
    chainring.position.x = 0.065;
    const crankL = new THREE.Mesh(CRANK_ARM_GEO, FRAME_MAT);
    crankL.position.set(-0.085, -CRANK_R * 0.5, 0);
    const pedalL = new THREE.Mesh(PEDAL_GEO, SHOE_MAT);
    pedalL.position.set(-0.115, -CRANK_R, 0);
    const crankR = new THREE.Mesh(CRANK_ARM_GEO, FRAME_MAT);
    crankR.position.set(0.085, CRANK_R * 0.5, 0);
    const pedalR = new THREE.Mesh(PEDAL_GEO, SHOE_MAT);
    pedalR.position.set(0.115, CRANK_R, 0);
    this.crankGroup.add(chainring, crankL, pedalL, crankR, pedalR);
    this.leanGroup.add(this.crankGroup);

    // Chain (two straight runs, drive side) + rear cog. Seli has a lower rear hub.
    addTube([0.065, 0.53, -0.05], [0.065, 0.465, -0.68], this.chainStd, CHAIN_MAT, 0.2);
    addTube([0.065, 0.31, -0.05], [0.065, 0.375, -0.68], this.chainStd, CHAIN_MAT, 0.2);
    const cogStd = new THREE.Mesh(COG_GEO, CHAIN_MAT);
    cogStd.position.set(0.065, 0.42, -0.68);
    this.chainStd.add(cogStd);
    addTube([0.065, 0.53, -0.05], [0.065, 0.315, -0.68], this.chainSeli, CHAIN_MAT, 0.2);
    addTube([0.065, 0.31, -0.05], [0.065, 0.225, -0.68], this.chainSeli, CHAIN_MAT, 0.2);
    const cogSeli = new THREE.Mesh(COG_GEO, CHAIN_MAT);
    cogSeli.position.set(0.065, 0.27, -0.68);
    this.chainSeli.add(cogSeli);
    this.leanGroup.add(this.chainStd, this.chainSeli);

    // Lights
    const tail = new THREE.Mesh(LIGHT_GEO, TAILLIGHT_MAT);
    tail.position.set(0, 0.94, -0.32);
    const headL = new THREE.Mesh(LIGHT_GEO, HEADLIGHT_MAT);
    headL.position.set(0, 1.02, 0.08);
    this.headlightBeam = new THREE.Mesh(
      BEAM_GEO,
      new THREE.MeshBasicMaterial({
        color: 0xfff3c4,
        alphaMap: BEAM_ALPHA_TEX,
        transparent: true,
        opacity: 0.07,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.FrontSide,
      })
    );
    this.headlightBeam.position.set(0, 0.88, 0.28);
    this.headlightBeam.rotation.x = 0.26;
    this.headlightBeam.visible = false;
    this.ownedMaterials.push(this.headlightBeam.material as THREE.Material);
    this.frontForkPivot.add(headL, this.headlightBeam);
    this.leanGroup.add(tail);

    // Bicycle saddle & Pelvis / Cycling Shorts Seat Block
    this.saddleMesh = new THREE.Mesh(SADDLE_GEO, SHOE_MAT);
    this.saddleMesh.position.set(0, 0.96, -0.23);
    this.pelvisMesh = new THREE.Mesh(PELVIS_GEO, SHORT_MAT);
    this.pelvisMesh.position.set(0, 1.02, -0.21);
    this.leanGroup.add(this.saddleMesh, this.pelvisMesh);

    // Rider Torso & Helmet
    this.torsoPivot.position.set(0, 1.04, -0.22);
    const torso = new THREE.Mesh(TORSO_GEO, jerseyMat);
    this.torsoMesh = torso;
    torso.position.set(0, 0.28, 0.14);
    torso.rotation.x = 0.52;
    const lowerBack = new THREE.Mesh(LOWER_BACK_GEO, solidJerseyMat);
    lowerBack.position.set(0, 0.02, 0.02);
    lowerBack.rotation.x = 0.35;
    this.torsoPivot.add(torso, lowerBack);

    this.headPivot.position.set(0, 0.58, 0.34);
    const head = new THREE.Mesh(HEAD_GEO, SKIN_MAT);
    const helmet = new THREE.Mesh(HELMET_GEO, helmetMat);
    helmet.position.set(0, 0.03, 0);
    helmet.rotation.x = 0.18;
    const glasses = new THREE.Mesh(GLASSES_GEO, GLASSES_MAT);
    glasses.position.set(0, 0.015, 0.14);
    this.smallDetail.push(glasses);
    this.headPivot.add(head, helmet, glasses);
    this.torsoPivot.add(this.headPivot);

    // Connected 2-segment arms from shoulders -> elbows -> handlebar grips (plus celebration V-pose)
    const addLimbSegment = (
      p1: THREE.Vector3,
      p2: THREE.Vector3,
      radius: number,
      mat: THREE.Material,
      parent: THREE.Group = this.rideArmsGroup
    ): void => {
      const len = p1.distanceTo(p2);
      const seg = new THREE.Mesh(LIMB_UNIT_GEO, mat);
      seg.scale.set(radius, len, radius);
      seg.position.copy(p1).lerp(p2, 0.5);
      seg.quaternion.setFromUnitVectors(
        new THREE.Vector3(0, 1, 0),
        p2.clone().sub(p1).normalize()
      );
      parent.add(seg);
    };

    for (const side of [-1, 1]) {
      const shoulder = new THREE.Vector3(side * 0.23, 0.46, 0.23);

      // Riding arms: posed every frame by solveArms() (2-bone IK onto the handlebar grips)
      const shoulderCap = new THREE.Mesh(SHOULDER_GEO, solidJerseyMat);
      shoulderCap.position.copy(shoulder);
      const sleeve = new THREE.Mesh(LIMB_UNIT_GEO, solidJerseyMat);
      const upperSkin = new THREE.Mesh(LIMB_UNIT_GEO, SKIN_MAT);
      const fore = new THREE.Mesh(LIMB_UNIT_GEO, SKIN_MAT);
      const elbowJoint = new THREE.Mesh(ELBOW_GEO, SKIN_MAT);
      const glove = new THREE.Mesh(GLOVE_GEO, SHOE_MAT);
      this.rideArmsGroup.add(shoulderCap, sleeve, upperSkin, fore, elbowJoint, glove);
      this.arms.push({ side, shoulder, sleeve, upperSkin, fore, elbow: elbowJoint, glove });
      this.smallDetail.push(elbowJoint);

      // Raised V-pose arms for Podium Celebration
      const cElbow = new THREE.Vector3(side * 0.42, 0.72, 0.22);
      const cHand = new THREE.Vector3(side * 0.50, 1.02, 0.20);
      const cShCap = new THREE.Mesh(SHOULDER_GEO, solidJerseyMat);
      cShCap.position.copy(shoulder);
      const cElCap = new THREE.Mesh(ELBOW_GEO, SKIN_MAT);
      cElCap.position.copy(cElbow);
      const cGlove = new THREE.Mesh(GLOVE_GEO, SHOE_MAT);
      cGlove.position.copy(cHand);
      this.celebrateArmsGroup.add(cShCap, cElCap, cGlove);
      addLimbSegment(shoulder, cElbow, 0.054, solidJerseyMat, this.celebrateArmsGroup);
      addLimbSegment(cElbow, cHand, 0.042, SKIN_MAT, this.celebrateArmsGroup);
    }
    this.celebrateArmsGroup.visible = false;
    this.torsoPivot.add(this.rideArmsGroup, this.celebrateArmsGroup);
    this.leanGroup.add(this.torsoPivot);
    this.setBikeType(racer.bikeType);
    this.solveArms();

    // Animated Legs with Seamless Hip/Knee Caps, Socks & Cycling Shoes
    const setupLeg = (
      hip: THREE.Group,
      knee: THREE.Group,
      ankle: THREE.Group,
      xOff: number
    ): void => {
      hip.position.set(xOff, 1.01, -0.21);
      const hipCap = new THREE.Mesh(HIP_CAP_GEO, SHORT_MAT);
      const thigh = new THREE.Mesh(THIGH_GEO, SHORT_MAT);
      thigh.position.set(0, -0.21, 0);
      hip.add(hipCap, thigh);
      this.smallDetail.push(hipCap);

      knee.position.set(0, -0.42, 0);
      const kneeCap = new THREE.Mesh(KNEE_CAP_GEO, SKIN_MAT);
      const calf = new THREE.Mesh(CALF_GEO, SKIN_MAT);
      calf.position.set(0, -0.17, 0);
      const sock = new THREE.Mesh(SOCK_GEO, SOCK_MAT);
      sock.position.set(0, -0.36, 0);
      knee.add(kneeCap, calf, sock);
      this.smallDetail.push(kneeCap);

      ankle.position.set(0, -0.43, 0);
      const shoeUpper = new THREE.Mesh(SHOE_UPPER_GEO, SHOE_MAT);
      shoeUpper.position.set(0, -0.02, 0.05);
      const shoeSole = new THREE.Mesh(SHOE_SOLE_GEO, SOLE_MAT);
      shoeSole.position.set(0, -0.065, 0.05);
      const heelAccent = new THREE.Mesh(HEEL_GEO, solidJerseyMat);
      heelAccent.position.set(0, -0.03, -0.05);
      ankle.add(shoeUpper, shoeSole, heelAccent);

      knee.add(ankle);
      hip.add(knee);
      this.leanGroup.add(hip);
    };
    setupLeg(this.leftHip, this.leftKnee, this.leftAnkle, -0.115);
    setupLeg(this.rightHip, this.rightKnee, this.rightAnkle, 0.115);

    this.root.add(this.leanGroup);
    enableShadowOnObject(this.leanGroup);
    scene.add(this.root);
    this.setCyclistId(this.currentCyclistId);

    const existingTpls = getBikeTemplatesSync();
    if (existingTpls) {
      this.glbTemplates = existingTpls;
      this.setBikeType(this.currentBikeType);
      this.solveArms();
    } else {
      loadBikeTemplates()
        .then((tpls) => {
          if (this.disposed) return;
          this.glbTemplates = tpls;
          this.setBikeType(this.currentBikeType);
          this.solveArms();
        })
        .catch((err) => console.warn('Bike GLB load failed, using procedural fallback:', err));
    }
  }

  private ensureGlbBike(bikeType: BikeType): BikeModelInstance | null {
    const existing = this.glbBikes[bikeType];
    if (existing) return existing;
    if (!this.glbTemplates) return null;

    const inst = instantiateBikeModel(this.glbTemplates[bikeType], this.isPlayerRacer);
    inst.crankGroup.position.copy(inst.spec.crankPos);
    this.leanGroup.add(inst.frameGroup, inst.crankGroup);
    this.frontForkPivot.add(inst.forkGroup);
    this.frontWheel.add(inst.frontWheelGroup);
    this.rearWheel.add(inst.rearWheelGroup);

    const fDisc = new THREE.Mesh(BLUR_DISC_GEO, this.blurMat);
    fDisc.scale.set(1, inst.spec.blurRadius, inst.spec.blurRadius);
    fDisc.visible = this.discsShown;
    inst.frontWheelGroup.add(fDisc);

    const rDisc = new THREE.Mesh(BLUR_DISC_GEO, this.blurMat);
    rDisc.scale.set(1, inst.spec.blurRadius, inst.spec.blurRadius);
    rDisc.visible = this.discsShown;
    inst.rearWheelGroup.add(rDisc);

    this.blurDiscs.push(fDisc, rDisc);
    for (const spk of inst.spokeMeshes) {
      spk.visible = this.spokesShown;
      this.wheelDetail.push(spk);
    }

    this.glbBikes[bikeType] = inst;
    if (this.ghostMode) {
      this.applyGhostToSubtree(inst.frameGroup);
      this.applyGhostToSubtree(inst.forkGroup);
      this.applyGhostToSubtree(inst.frontWheelGroup);
      this.applyGhostToSubtree(inst.rearWheelGroup);
      this.applyGhostToSubtree(inst.crankGroup);
    }
    return inst;
  }

  setBikeType(bikeType: BikeType): void {
    this.currentBikeType = bikeType;
    const inst = this.ensureGlbBike(bikeType);
    this.activeGlb = inst;
    this.activeSpec = inst ? inst.spec : null;

    for (const key of Object.keys(this.glbBikes) as BikeType[]) {
      const b = this.glbBikes[key];
      if (!b) continue;
      const vis = key === bikeType;
      b.frameGroup.visible = vis;
      b.forkGroup.visible = vis;
      b.frontWheelGroup.visible = vis;
      b.rearWheelGroup.visible = vis;
      b.crankGroup.visible = vis;
    }

    const idx =
      bikeType === 'roadbike' ? 0 : bikeType === 'fixie' ? 1 : bikeType === 'seli' ? 2 : 3;

    if (inst) {
      this.frontWheel.position.copy(inst.spec.frontWheelLocalPos);
      this.rearWheel.position.copy(inst.spec.rearWheelPos);
      this.grips = inst.spec.grips;
      for (let i = 0; i < 4; i++) {
        if (this.frontWheelVariants[i]) this.frontWheelVariants[i].visible = false;
        if (this.rearWheelVariants[i]) this.rearWheelVariants[i].visible = false;
      }
      this.roadFrameGroup.visible = false;
      this.fixieFrameGroup.visible = false;
      this.seliFrameGroup.visible = false;
      this.gravelFrameGroup.visible = false;
      this.roadBarGroup.visible = false;
      this.fixieBarGroup.visible = false;
      this.seliBarGroup.visible = false;
      this.gravelBarGroup.visible = false;
      this.chainStd.visible = false;
      this.chainSeli.visible = false;
      this.crankGroup.visible = false;
      applyBikeLivery(inst, getLiveryTint(this.currentLiveryId));
      this.saddleMesh.visible = false;
    } else {
      const wY = bikeType === 'seli' ? 0.27 : bikeType === 'gravel' || bikeType === 'mtb' ? 0.43 : 0.42;
      this.grips = GRIPS_BY_BIKE[idx];
      this.chainStd.visible = bikeType !== 'seli';
      this.chainSeli.visible = bikeType === 'seli';
      this.frontWheel.position.set(0, wY, 0.24);
      this.rearWheel.position.set(0, wY, -0.68);
      for (let i = 0; i < 4; i++) {
        if (this.frontWheelVariants[i]) this.frontWheelVariants[i].visible = i === idx;
        if (this.rearWheelVariants[i]) this.rearWheelVariants[i].visible = i === idx;
      }
      this.roadFrameGroup.visible = bikeType === 'roadbike';
      this.fixieFrameGroup.visible = bikeType === 'fixie';
      this.seliFrameGroup.visible = bikeType === 'seli';
      this.gravelFrameGroup.visible = idx === 3;
      this.roadBarGroup.visible = bikeType === 'roadbike';
      this.fixieBarGroup.visible = bikeType === 'fixie';
      this.seliBarGroup.visible = bikeType === 'seli';
      this.gravelBarGroup.visible = idx === 3;
      this.crankGroup.visible = true;
      this.saddleMesh.visible = true;
    }
  }

  private syncRiderDrinkProp(clip: string | null): void {
    const isDrinking = clip === 'drink';
    const isEating = clip === 'eat';
    if (this.riderDrinkMount) this.riderDrinkMount.visible = isDrinking || isEating;
    if (this.riderDrinkCup) this.riderDrinkCup.visible = isDrinking && this.riderDrinkKind === 'cup';
    if (this.riderDrinkBottle) this.riderDrinkBottle.visible = isDrinking && this.riderDrinkKind === 'bottle';
    if (this.riderFoodBurger) this.riderFoodBurger.visible = isEating;
  }

  triggerShopAction(clip: 'eat' | 'drink', duration = 2.8): void {
    if (clip === 'drink') {
      this.riderDrinkKind = this.riderDrinkKind === 'cup' ? 'bottle' : 'cup';
    }
    this.polyActionClip = clip;
    this.polyActionTimer = duration;
    this.polyActionPlaying = false;
  }

  setCyclistId(cyclistId: CyclistId): void {
    const token = ++this.cyclistLoadToken;
    this.currentCyclistId = cyclistId;
    void Promise.all([
      loadPolyAsset(POLY_CYCLISTS[cyclistId]),
      loadSharedCyclistExtraClips().catch(() => [] as THREE.AnimationClip[]),
    ])
      .then(([tpl, extraClips]) => {
        if (this.disposed || token !== this.cyclistLoadToken) return;
        if (this.polyRiderGroup) {
          this.polyRiderGroup.removeFromParent();
        }
        this.riderDrinkMount = null;
        this.riderDrinkCup = null;
        this.riderDrinkBottle = null;
        this.riderFoodBurger = null;
        const scale = 1.10 * (1.76 / Math.max(1.4, tpl.size.y));
        const inst = instantiatePolyCharacter(tpl, 'tpose', scale, 1.0, extraClips);
        inst.mixer.stopAllAction();

        this.pelvisMesh.visible = false;
        this.torsoPivot.visible = false;
        this.leftHip.visible = false;
        this.rightHip.visible = false;

        inst.group.visible = this.riderVisible;
        enableShadowOnObject(inst.group);
        this.leanGroup.add(inst.group);
        this.polyRiderGroup = inst.group;
        this.polyRiderInst = inst;
        this.polyRiderScale = scale;
        this.polyRig = extractPolyMixamoRig(inst.group);
        this.polyCelebrating = false;
        this.polyActionPlaying = false;

        if (this.polyRig.rightHand) {
          const mount = new THREE.Group();
          mount.position.set(-0.06, -0.07, 0.03);
          mount.visible = false;
          this.polyRig.rightHand.add(mount);
          this.riderDrinkMount = mount;

          void Promise.all([
            loadPolyAsset(POLY_UTILITIES.sodaCup),
            loadPolyAsset(POLY_UTILITIES.sodaBottle),
            loadPolyAsset(POLY_UTILITIES.hamburger),
          ])
            .then(([cupTpl, bottleTpl, burgerTpl]) => {
              if (this.disposed || token !== this.cyclistLoadToken || this.riderDrinkMount !== mount) return;
              const cupScale = 0.18 / Math.max(0.004, cupTpl.size.y);
              const cup = instantiatePolyStatic(cupTpl, cupScale).group;
              mount.add(cup);
              this.riderDrinkCup = cup;

              const bottleScale = 0.24 / Math.max(0.05, bottleTpl.size.y);
              const bottle = instantiatePolyStatic(bottleTpl, bottleScale).group;
              mount.add(bottle);
              this.riderDrinkBottle = bottle;

              const burgerScale = 0.13 / Math.max(0.05, burgerTpl.size.y);
              const burger = instantiatePolyStatic(burgerTpl, burgerScale).group;
              burger.position.set(0, -0.02, 0.02);
              mount.add(burger);
              this.riderFoodBurger = burger;

              this.syncRiderDrinkProp(this.polyActionPlaying ? this.polyActionClip : null);
            })
            .catch(() => {});
        }
        if (this.ghostMode) {
          this.applyGhostToSubtree(inst.group);
        }
        this.refreshHelmet();
        if (this.lastRacerRef) {
          this.applyPose(this.lastRacerRef);
        }
      })
      .catch(() => {});
  }

  private refreshHelmet(): void {
    const hToken = ++this.helmetLoadToken;
    if (this.activeHelmetNode) {
      this.activeHelmetNode.removeFromParent();
      this.activeHelmetNode = null;
    }
    const headBone = this.polyRig?.head;
    if (!this.currentHelmetId || !headBone) return;
    const cToken = this.cyclistLoadToken;
    mountHelmetOnHeadBone(
      headBone,
      this.currentCyclistId,
      this.currentHelmetId,
      this.currentHelmetColorId,
      () => !this.disposed && cToken === this.cyclistLoadToken && hToken === this.helmetLoadToken,
      (node) => {
        this.activeHelmetNode = node;
        enableShadowOnObject(node);
        if (this.ghostMode) {
          this.applyGhostToSubtree(node);
        }
      }
    );
  }

  setHelmet(id: HelmetId | null, colorId?: HelmetColorId): void {
    const nextColor = colorId ?? this.currentHelmetColorId;
    if (
      this.currentHelmetId === id &&
      this.currentHelmetColorId === nextColor &&
      (id === null ? !this.activeHelmetNode : Boolean(this.activeHelmetNode))
    ) {
      return;
    }
    this.currentHelmetId = id;
    this.currentHelmetColorId = nextColor;
    this.refreshHelmet();
  }

  setMountBlend(blend: number): void {
    this.mountBlend = THREE.MathUtils.clamp(blend, 0, 1);
  }

  setBikeFallAngle(angle: number): void {
    this.bikeFallAngle = angle;
  }

  setCrashProgress(p: number): void {
    this.crashProgress = THREE.MathUtils.clamp(p, 0, 1);
  }

  setLiftProgress(p: number): void {
    this.liftProgress = THREE.MathUtils.clamp(p, 0, 1);
  }

  update(racer: RacerState, sample: TrackSample): void {
    if (racer.bikeType !== this.currentBikeType) {
      this.setBikeType(racer.bikeType);
    }
    if (racer.cyclistId && racer.cyclistId !== this.currentCyclistId) {
      this.setCyclistId(racer.cyclistId);
    }
    // Position on track, sidewalk, or Jalan Tikus (offset +0.13m so tires sit cleanly on surface)
    const lat = racer.shortcutId >= 0 ? racer.shortcutLat : racer.lat;
    this.root.position
      .copy(sample.pos)
      .addScaledVector(sample.right, lat)
      .addScaledVector(sample.up, 0.13 + racer.surfaceY);

    this.tmpTarget.copy(this.root.position).add(sample.tangent);
    this.root.lookAt(this.tmpTarget);

    this.applyPose(racer);
  }

  updateWorld(racer: RacerState, pos: THREE.Vector3, headingYaw: number, pitchSlope = 0): void {
    if (racer.bikeType !== this.currentBikeType) {
      this.setBikeType(racer.bikeType);
    }
    if (racer.cyclistId && racer.cyclistId !== this.currentCyclistId) {
      this.setCyclistId(racer.cyclistId);
    }
    const baseLift = this.currentBikeType === 'seli' ? 0.0 : 0.04;
    const y = pos.y + baseLift + racer.surfaceY;
    this.root.position.set(pos.x, y, pos.z);
    this.tmpTarget.set(
      pos.x + Math.sin(headingYaw),
      y + pitchSlope,
      pos.z + Math.cos(headingYaw)
    );
    this.root.lookAt(this.tmpTarget);
    this.applyPose(racer);
  }

  setHeadlightActive(on: boolean): void {
    this.headlightBeam.visible = on && !this.ghostMode;
  }

  setLivery(id: BikeLiveryId): void {
    this.currentLiveryId = id;
    if (this.activeGlb && !this.ghostMode) {
      applyBikeLivery(this.activeGlb, getLiveryTint(id));
    }
  }

  private applyGhostToSubtree(subtree: THREE.Object3D): void {
    subtree.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj !== this.shadowMesh && obj !== this.headlightBeam) {
        if (obj.userData.__ghostApplied) return;
        obj.userData.__ghostApplied = true;
        const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
        const cloned = mats.map((m) => {
          const c = m.clone();
          if (c instanceof THREE.MeshStandardMaterial || c instanceof THREE.MeshBasicMaterial) {
            c.transparent = true;
            c.opacity = 0.34;
            c.depthWrite = false;
            c.color.setHex(0x38bdf8);
          }
          this.ownedMaterials.push(c);
          return c;
        });
        obj.material = Array.isArray(obj.material) ? cloned : cloned[0];
      }
    });
  }

  setGhostMode(enabled: boolean): void {
    this.ghostMode = enabled;
    this.shadowMesh.visible = !enabled;
    if (enabled) {
      this.headlightBeam.visible = false;
      this.applyGhostToSubtree(this.root);
    }
  }

  private makeBadgeSprite(text: string, bg: string, border: string): THREE.Sprite {
    const cv = document.createElement('canvas');
    cv.width = 384;
    cv.height = 84;
    const ctx = cv.getContext('2d')!;
    ctx.clearRect(0, 0, cv.width, cv.height);
    ctx.fillStyle = bg;
    ctx.strokeStyle = border;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.roundRect(10, 10, cv.width - 20, cv.height - 20, 20);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 30px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(text.slice(0, 24), cv.width / 2, cv.height / 2 + 1);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const mat = new THREE.SpriteMaterial({ map: tex, transparent: true, depthTest: false });
    const sp = new THREE.Sprite(mat);
    sp.scale.set(2.3, 0.5, 1);
    return sp;
  }

  setLeaderBadge(label: string | null): void {
    if (this.leaderSprite) {
      this.leaderSprite.removeFromParent();
      (this.leaderSprite.material as THREE.SpriteMaterial).map?.dispose();
      this.leaderSprite.material.dispose();
      this.leaderSprite = null;
    }
    if (!label) return;
    const sp = this.makeBadgeSprite(label, 'rgba(15, 23, 42, 0.88)', '#f59e0b');
    sp.position.set(0, 2.38, 0);
    this.root.add(sp);
    this.leaderSprite = sp;
  }

  setChatBubble(text: string | null, durationSec = 3.5): void {
    if (this.chatSprite) {
      this.chatSprite.removeFromParent();
      (this.chatSprite.material as THREE.SpriteMaterial).map?.dispose();
      this.chatSprite.material.dispose();
      this.chatSprite = null;
    }
    if (!text) {
      this.chatTimer = 0;
      return;
    }
    const sp = this.makeBadgeSprite(text, 'rgba(12, 74, 110, 0.92)', '#38bdf8');
    sp.position.set(0, 2.42, 0);
    this.root.add(sp);
    this.chatSprite = sp;
    this.chatTimer = durationSec;
  }

  setRiderVisible(visible: boolean): void {
    this.riderVisible = visible;
    if (this.polyRiderGroup) {
      this.polyRiderGroup.visible = visible;
      this.pelvisMesh.visible = false;
      this.torsoPivot.visible = false;
      this.leftHip.visible = false;
      this.rightHip.visible = false;
    } else {
      this.pelvisMesh.visible = visible;
      this.torsoPivot.visible = visible;
      this.leftHip.visible = visible;
      this.rightHip.visible = visible;
    }
  }

  /** Call with `distanceToCamera > ~35` to drop small details and throttle arm IK for distant riders. */
  setLOD(far: boolean): void {
    if (far === this.lodFar) return;
    this.lodFar = far;
    for (const o of this.smallDetail) o.visible = !far;
    this.spokesShown = !far;
    for (const m of this.wheelDetail) m.visible = !far;
  }

  /** Free per-instance GPU resources (shared geometry/materials are left alone). */
  dispose(): void {
    this.disposed = true;
    if (this.polyRiderGroup) {
      this.polyRiderGroup.removeFromParent();
      this.polyRiderGroup = null;
    }
    this.root.removeFromParent();
    (this.shadowMesh.material as THREE.Material).dispose();
    for (const m of this.ownedMaterials) {
      (m as THREE.MeshStandardMaterial).map?.dispose();
      m.dispose();
    }
  }

  // 2-bone IK for both arms: shoulder -> elbow -> hand locked onto the (steering) handlebar grips.
  private solveArms(): void {
    this.torsoPivot.updateMatrix();
    _invTorso.copy(this.torsoPivot.matrix).invert();
    const yaw = this.frontForkPivot.rotation.y;
    const c = Math.cos(yaw);
    const s = Math.sin(yaw);
    const pivot = this.frontForkPivot.position;
    const maxReach = (UPPER_ARM + FORE_ARM) * 0.995;

    for (const arm of this.arms) {
      const g = this.grips[arm.side < 0 ? 0 : 1];
      // grip: fork space -> bike space (steer rotation + pivot offset) -> torso space
      _grip
        .set(g.x * c + g.z * s + pivot.x, g.y + pivot.y, -g.x * s + g.z * c + pivot.z)
        .applyMatrix4(_invTorso);

      const sh = arm.shoulder;
      _dir.subVectors(_grip, sh);
      const rawReach = Math.max(_dir.length(), 1e-4);
      _dir.multiplyScalar(1 / rawReach);
      const d = THREE.MathUtils.clamp(rawReach, 0.2, maxReach);

      // Elbow bends outward and slightly down (pole vector), perpendicular to the shoulder->hand line
      _pole.set(arm.side * 0.8, -0.6, -0.1);
      _pole.addScaledVector(_dir, -_pole.dot(_dir)).normalize();
      const a = (UPPER_ARM * UPPER_ARM - FORE_ARM * FORE_ARM + d * d) / (2 * d);
      const h = Math.sqrt(Math.max(0, UPPER_ARM * UPPER_ARM - a * a));
      _elbow.copy(sh).addScaledVector(_dir, a).addScaledVector(_pole, h);
      _hand.copy(sh).addScaledVector(_dir, d);

      _mid.copy(sh).lerp(_elbow, 0.55); // sleeve ends ~55% down the upper arm
      placeSegment(arm.sleeve, sh, _mid, 0.058);
      placeSegment(arm.upperSkin, _mid, _elbow, 0.046);
      placeSegment(arm.fore, _elbow, _hand, 0.04);
      arm.elbow.position.copy(_elbow);
      arm.glove.position.copy(_hand);
    }
  }

  private updateWheelBlur(blur: number): void {
    const showSpokes = blur < 0.45 && !this.lodFar;
    if (showSpokes !== this.spokesShown) {
      this.spokesShown = showSpokes;
      for (const m of this.wheelDetail) m.visible = showSpokes;
    }
    const opacity = this.lodFar ? Math.max(0.2, blur * 0.3) : blur * 0.3;
    this.blurMat.opacity = opacity;
    const showDisc = opacity > 0.02;
    if (showDisc !== this.discsShown) {
      this.discsShown = showDisc;
      for (const d of this.blurDiscs) d.visible = showDisc;
    }
  }

  private applyPose(racer: RacerState): void {
    this.lastRacerRef = racer;
    const detached = this.crashProgress > 0.001 || this.liftProgress > 0.001;
    if (this.polyRiderGroup) {
      const desiredParent = detached ? this.root : this.leanGroup;
      if (this.polyRiderGroup.parent !== desiredParent) {
        desiredParent.add(this.polyRiderGroup);
      }
    }

    if (!this.riderVisible) {
      if (Math.abs(this.bikeFallAngle) > 0.05) {
        const fallRatio = Math.min(1, Math.abs(this.bikeFallAngle) / 1.43);
        this.leanGroup.position.y = -0.055 * fallRatio;
        this.leanGroup.rotation.set(0, 0, this.bikeFallAngle);
        this.frontForkPivot.rotation.y = 0.52 * fallRatio;
        this.shadowMesh.position.x = 0.42 * fallRatio;
        this.shadowMesh.scale.set(1 + 0.55 * fallRatio, 1, 1);
        (this.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.42;
      } else {
        this.leanGroup.position.y = 0;
        this.leanGroup.rotation.x = 0;
        this.leanGroup.rotation.y = 0;
        this.leanGroup.rotation.z = 0.14;
        this.frontForkPivot.rotation.y = 0.25;
        this.shadowMesh.position.x = 0;
        this.shadowMesh.scale.setScalar(1);
        (this.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.45;
      }
      return;
    }

    if (detached && this.polyRiderGroup && this.polyRig) {
      const fallRatio = Math.min(1, Math.abs(this.bikeFallAngle) / 1.43);
      const leanY = -0.055 * fallRatio;
      this.leanGroup.position.y = leanY;
      this.leanGroup.rotation.set(0, 0, this.bikeFallAngle);
      this.frontForkPivot.rotation.y = 0.52 * fallRatio;
      this.shadowMesh.position.x = 0.42 * fallRatio;
      this.shadowMesh.scale.set(1 + 0.55 * fallRatio, 1, 1);
      (this.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.42;

      if (this.polyCelebrating || this.polyActionPlaying) {
        this.polyCelebrating = false;
        this.polyActionPlaying = false;
        this.polyActionClip = null;
        this.syncRiderDrinkProp(null);
        this.polyRiderInst?.mixer.stopAllAction();
      }
      if (this.polyRig.leftUpLeg) this.polyRig.leftUpLeg.scale.set(1, 1, 1);
      if (this.polyRig.rightUpLeg) this.polyRig.rightUpLeg.scale.set(1, 1, 1);
      if (this.polyRig.leftArm) this.polyRig.leftArm.scale.set(1, 1, 1);
      if (this.polyRig.rightArm) this.polyRig.rightArm.scale.set(1, 1, 1);

      if (this.crashProgress > 0.001) {
        const p = this.crashProgress;
        if (p < 0.34) {
          const t1 = THREE.MathUtils.smoothstep(p, 0.0, 0.34);
          _ikSeat.set(
            THREE.MathUtils.lerp(0, 1.38, t1),
            THREE.MathUtils.lerp(1.0, 0.24, t1) + Math.sin(t1 * Math.PI) * 0.34,
            THREE.MathUtils.lerp(0, -0.05, t1)
          );
          _ikGripL.set(
            THREE.MathUtils.lerp(0.28, 1.72, t1),
            THREE.MathUtils.lerp(0.95, 0.14, t1) + Math.sin(t1 * Math.PI) * 0.24,
            THREE.MathUtils.lerp(0.32, 0.28, t1)
          );
          _ikGripR.set(
            THREE.MathUtils.lerp(-0.28, 1.10, t1),
            THREE.MathUtils.lerp(0.95, 0.18, t1) + Math.sin(t1 * Math.PI) * 0.22,
            THREE.MathUtils.lerp(0.32, 0.24, t1)
          );
          _ikFootL.set(
            THREE.MathUtils.lerp(0.16, 1.28, t1),
            THREE.MathUtils.lerp(0.35, 0.16, t1) + Math.sin(t1 * Math.PI) * 0.30,
            THREE.MathUtils.lerp(0.05, -0.22, t1)
          );
          _ikFootR.set(
            THREE.MathUtils.lerp(-0.16, 0.95, t1),
            THREE.MathUtils.lerp(0.35, 0.22, t1) + Math.sin(t1 * Math.PI) * 0.42,
            THREE.MathUtils.lerp(-0.05, -0.26, t1)
          );
          posePolyRiderOnTwoWheeler(this.polyRiderGroup, this.polyRig, this.polyRiderScale, {
            seatPos: _ikSeat,
            leftGrip: _ikGripL,
            rightGrip: _ikGripR,
            leftFoot: _ikFootL,
            rightFoot: _ikFootR,
            torsoLean: THREE.MathUtils.lerp(0.95, 1.38, t1),
            hipsRoll: THREE.MathUtils.lerp(0, -1.42, t1),
            hipsYaw: THREE.MathUtils.lerp(0, -0.22, t1),
            uprightBlend: 0,
            legStretch: 1.05,
            armStretch: 1.05,
          });
        } else if (p < 0.56) {
          const t2 = THREE.MathUtils.smoothstep(p, 0.34, 0.56);
          _ikSeat.set(
            THREE.MathUtils.lerp(1.38, 1.65, t2),
            THREE.MathUtils.lerp(0.24, 0.20, t2),
            -0.05
          );
          _ikGripL.set(THREE.MathUtils.lerp(1.72, 1.92, t2), THREE.MathUtils.lerp(0.14, 0.10, t2), THREE.MathUtils.lerp(0.28, 0.25, t2));
          _ikGripR.set(THREE.MathUtils.lerp(1.10, 1.38, t2), THREE.MathUtils.lerp(0.18, 0.10, t2), THREE.MathUtils.lerp(0.24, 0.22, t2));
          _ikFootL.set(THREE.MathUtils.lerp(1.28, 1.60, t2), THREE.MathUtils.lerp(0.16, 0.08, t2), THREE.MathUtils.lerp(-0.22, -0.28, t2));
          _ikFootR.set(THREE.MathUtils.lerp(0.95, 1.32, t2), THREE.MathUtils.lerp(0.22, 0.12, t2), THREE.MathUtils.lerp(-0.26, -0.24, t2));
          posePolyRiderOnTwoWheeler(this.polyRiderGroup, this.polyRig, this.polyRiderScale, {
            seatPos: _ikSeat,
            leftGrip: _ikGripL,
            rightGrip: _ikGripR,
            leftFoot: _ikFootL,
            rightFoot: _ikFootR,
            torsoLean: 1.38,
            hipsRoll: -1.42,
            hipsYaw: -0.22,
            uprightBlend: 0,
            legStretch: 1.02,
            armStretch: 1.02,
          });
        } else if (p < 0.78) {
          const t3a = THREE.MathUtils.smoothstep(p, 0.56, 0.78);
          _ikSeat.set(1.65, THREE.MathUtils.lerp(0.20, 0.54, t3a), -0.05);
          _ikGripL.set(THREE.MathUtils.lerp(1.92, 1.85, t3a), THREE.MathUtils.lerp(0.10, 0.06, t3a), 0.25);
          _ikGripR.set(THREE.MathUtils.lerp(1.38, 1.45, t3a), THREE.MathUtils.lerp(0.10, 0.06, t3a), THREE.MathUtils.lerp(0.22, 0.25, t3a));
          _ikFootL.set(THREE.MathUtils.lerp(1.60, 1.82, t3a), 0.06, THREE.MathUtils.lerp(-0.28, -0.25, t3a));
          _ikFootR.set(THREE.MathUtils.lerp(1.32, 1.48, t3a), THREE.MathUtils.lerp(0.12, 0.06, t3a), THREE.MathUtils.lerp(-0.24, -0.25, t3a));
          posePolyRiderOnTwoWheeler(this.polyRiderGroup, this.polyRig, this.polyRiderScale, {
            seatPos: _ikSeat,
            leftGrip: _ikGripL,
            rightGrip: _ikGripR,
            leftFoot: _ikFootL,
            rightFoot: _ikFootR,
            torsoLean: THREE.MathUtils.lerp(1.38, 1.08, t3a),
            hipsRoll: THREE.MathUtils.lerp(-1.42, 0, t3a),
            hipsYaw: THREE.MathUtils.lerp(-0.22, 0, t3a),
            uprightBlend: 0,
            legStretch: 1.0,
            armStretch: 1.02,
          });
        } else {
          const t3b = THREE.MathUtils.smoothstep(p, 0.78, 1.0);
          _ikSeat.set(1.65, THREE.MathUtils.lerp(0.54, 0.96, t3b), -0.05);
          _ikGripL.set(THREE.MathUtils.lerp(1.85, 1.90, t3b), THREE.MathUtils.lerp(0.06, 0.86, t3b), THREE.MathUtils.lerp(0.25, -0.05, t3b));
          _ikGripR.set(THREE.MathUtils.lerp(1.45, 1.40, t3b), THREE.MathUtils.lerp(0.06, 0.86, t3b), THREE.MathUtils.lerp(0.25, -0.05, t3b));
          _ikFootL.set(THREE.MathUtils.lerp(1.82, 1.78, t3b), 0.06, THREE.MathUtils.lerp(-0.25, -0.05, t3b));
          _ikFootR.set(THREE.MathUtils.lerp(1.48, 1.52, t3b), 0.06, THREE.MathUtils.lerp(-0.25, -0.05, t3b));
          posePolyRiderOnTwoWheeler(this.polyRiderGroup, this.polyRig, this.polyRiderScale, {
            seatPos: _ikSeat,
            leftGrip: _ikGripL,
            rightGrip: _ikGripR,
            leftFoot: _ikFootL,
            rightFoot: _ikFootR,
            torsoLean: THREE.MathUtils.lerp(1.08, 0, t3b),
            hipsRoll: 0,
            hipsYaw: 0,
            uprightBlend: t3b,
            legStretch: 1.0,
            armStretch: 1.0,
          });
        }
      } else {
        const p = this.liftProgress;
        const crouch = THREE.MathUtils.smoothstep(p, 0.0, 0.26) * (1 - THREE.MathUtils.smoothstep(p, 0.34, 0.84));
        const grab = THREE.MathUtils.smoothstep(p, 0.14, 0.28);
        const release = THREE.MathUtils.smoothstep(p, 0.84, 1.0);
        const standX = THREE.MathUtils.lerp(1.14, 0.95, THREE.MathUtils.smoothstep(p, 0.28, 0.86));

        const ang = this.bikeFallAngle;
        const hx = -0.96 * Math.sin(ang);
        const hy = 0.96 * Math.cos(ang) + leanY;
        const hz = 0.30;
        const sx = -0.92 * Math.sin(ang);
        const sy = 0.92 * Math.cos(ang) + leanY;
        const sz = -0.34;

        _ikSeat.set(standX, THREE.MathUtils.lerp(0.96, 0.56, crouch), -0.06);
        _ikFootL.set(
          THREE.MathUtils.lerp(standX + 0.14, 1.08, release),
          0.06,
          THREE.MathUtils.lerp(0.08, -0.1, release)
        );
        _ikFootR.set(
          THREE.MathUtils.lerp(standX - 0.14, 0.82, release),
          0.06,
          THREE.MathUtils.lerp(-0.18, -0.1, release)
        );
        _ikGripL.set(
          THREE.MathUtils.lerp(standX + 0.16, hx, grab),
          THREE.MathUtils.lerp(0.86, hy, grab),
          THREE.MathUtils.lerp(0.06, hz, grab)
        );
        const rgx = THREE.MathUtils.lerp(standX - 0.16, sx, grab);
        const rgy = THREE.MathUtils.lerp(0.86, sy, grab);
        const rgz = THREE.MathUtils.lerp(-0.14, sz, grab);
        _ikGripR.set(
          THREE.MathUtils.lerp(rgx, 0.70, release),
          THREE.MathUtils.lerp(rgy, 0.88, release),
          THREE.MathUtils.lerp(rgz, -0.06, release)
        );

        posePolyRiderOnTwoWheeler(this.polyRiderGroup, this.polyRig, this.polyRiderScale, {
          seatPos: _ikSeat,
          leftGrip: _ikGripL,
          rightGrip: _ikGripR,
          leftFoot: _ikFootL,
          rightFoot: _ikFootR,
          torsoLean: 0.92 * crouch,
          hipsRoll: 0,
          hipsYaw: -1.42 * (1 - release),
          uprightBlend: 1 - crouch,
          legStretch: 1.0,
          armStretch: 1.06,
        });
      }
      return;
    }

    this.shadowMesh.position.x = 0;

    this.frame++;
    const t = performance.now() * 0.001 + this.timeOffset;
    if (this.chatSprite && this.chatTimer > 0) {
      this.chatTimer -= 1 / 60;
      if (this.chatTimer <= 0) {
        this.setChatBubble(null);
      }
    }
    const airborne = racer.hopY > 0.01;
    const speedNorm = Math.min(1, racer.speed / 12);
    const drive = racer.coasting ? 0.25 : 1;

    // --- Bike body dynamics -------------------------------------------------------------------
    // Smoothed acceleration: nose lifts when pushing, dips when braking. Fine road buzz at speed.
    this.accel += (THREE.MathUtils.clamp(racer.speed - this.prevSpeed, -0.4, 0.4) - this.accel) * 0.08;
    this.prevSpeed = racer.speed;
    const accelPitch = airborne ? 0 : THREE.MathUtils.clamp(-this.accel * 0.7, -0.035, 0.035);
    const roadVibe = airborne ? 0 : (Math.sin(t * 61) + Math.sin(t * 37 + 1.3)) * 0.0011 * speedNorm;

    const sprintRock =
      racer.sprinting && racer.speed > 4 && !airborne ? Math.sin(racer.pedalPhase) * 0.025 : 0;
    const wobble =
      racer.wobbleTimer > 0
        ? Math.sin(racer.wobbleTimer * 12) * 0.10 * (racer.wobbleTimer / 0.55)
        : 0;
    const whip = airborne ? (racer.whipAngle ?? 0) : 0;
    this.leanGroup.position.y = racer.hopY + Math.sin(racer.wheelieAngle) * 0.38 + roadVibe;
    this.leanGroup.rotation.x = racer.hopPitch - racer.wheelieAngle + accelPitch;
    this.leanGroup.rotation.y = racer.skidAngle + whip;
    this.leanGroup.rotation.z = racer.lean + sprintRock + wobble + whip * 0.25;
    this.frontForkPivot.rotation.y = -racer.steerAngle;

    // Shadow shrinks & softens while airborne
    const airFactor = Math.min(1, racer.hopY / 1.1);
    this.shadowMesh.scale.setScalar(1 - airFactor * 0.28);
    (this.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - airFactor * 0.42);

    // --- Wheels, crank, pedal phase -------------------------------------------------------------
    this.frontWheel.rotation.x = racer.wheelAngle;
    this.rearWheel.rotation.x = racer.wheelAngle;
    this.updateWheelBlur(THREE.MathUtils.clamp((racer.speed - 9) / 7, 0, 1));

    if (racer.coasting) {
      const targetCoast =
        Math.round((this.visualPedalPhase - Math.PI * 0.5) / Math.PI) * Math.PI + Math.PI * 0.5;
      this.visualPedalPhase += (targetCoast - this.visualPedalPhase) * 0.16;
    } else {
      this.visualPedalPhase = racer.pedalPhase;
    }
    const phase = this.visualPedalPhase;
    const spec = this.activeSpec;
    const hipX = spec ? spec.hipX : HIP_X;
    const baseHipY = spec ? spec.hipY : HIP_Y;
    const hipZ = spec ? spec.hipZ : HIP_Z;
    const pelvisOff = spec ? spec.pelvisOffsetY : 0.01;
    const crankY = spec ? spec.crankPos.y : 0.42;
    const crankZ = spec ? spec.crankPos.z : -0.05;
    const crankR = spec ? spec.crankR : CRANK_R;

    if (this.activeGlb) {
      const crankRot = phase + Math.PI;
      this.activeGlb.crankGroup.rotation.x = crankRot;
      this.activeGlb.pedalRGroup.rotation.x = -crankRot;
      this.activeGlb.pedalLGroup.rotation.x = -crankRot;
      if (this.activeGlb.jockeyUpper && this.activeGlb.jockeyLower) {
        this.activeGlb.jockeyUpper.rotation.x = -phase * 3.6;
        this.activeGlb.jockeyLower.rotation.x = phase * 3.2;
      }
    } else {
      this.crankGroup.rotation.x = phase;
    }

    // --- Rider: seated <-> out-of-the-saddle blend, hips follow the pedal stroke ---------------
    this.standBlend += ((racer.sprinting && !racer.celebrating ? 1 : 0) - this.standBlend) * 0.12;
    const stand = this.standBlend;
    const hipY = baseHipY + stand * 0.075 + Math.cos(phase * 2) * 0.005 * (1 - stand * 0.4) * drive;
    const sway = Math.sin(phase) * 0.032 * stand * drive; // hips shift over the loaded pedal
    const roll = Math.sin(phase) * 0.04 * (0.4 + 0.6 * stand) * drive; // pelvis rocks with each stroke

    this.pelvisMesh.position.set(sway, hipY + pelvisOff, hipZ);
    this.pelvisMesh.rotation.z = roll;
    this.leftHip.position.set(-hipX + sway, hipY - roll * 0.12, hipZ);
    this.rightHip.position.set(hipX + sway, hipY + roll * 0.12, hipZ);
    solveLegIK(this.leftHip, this.leftKnee, this.leftAnkle, phase + Math.PI, this.leftHip.position.y, hipZ, crankY, crankZ, crankR);
    solveLegIK(this.rightHip, this.rightKnee, this.rightAnkle, phase, this.rightHip.position.y, hipZ, crankY, crankZ, crankR);

    // Torso: aero tuck / sprint lean / celebration, counter-lean in corners, rock + twist, breathing
    this.rideArmsGroup.visible = !racer.celebrating;
    this.celebrateArmsGroup.visible = racer.celebrating;
    const extraTuck = spec ? spec.torsoExtraTuck : 0;
    const targetTuck = racer.celebrating
      ? -0.28
      : (racer.sprinting || racer.boostTimer > 0 ? 0.12 : 0) + extraTuck;
    this.torsoPivot.rotation.x += (targetTuck - this.torsoPivot.rotation.x) * 0.18;
    this.torsoPivot.position.x = sway * 0.6;
    this.torsoPivot.position.y = hipY + 0.03;
    this.torsoPivot.rotation.z = -racer.lean * 0.35 + Math.sin(phase + 0.5) * 0.03 * (0.35 + 0.65 * stand) * drive;
    // shoulders follow the bars into a turn (keeps the far hand within reach) + sprint twist
    this.torsoPivot.rotation.y = -racer.steerAngle * 0.5 + Math.cos(phase) * 0.03 * stand * drive;
    const breath = Math.sin(t * (2.4 + speedNorm * 3.2)) * 0.012;
    this.torsoMesh.scale.set(1 + breath * 0.3, 1 + breath * 0.5, 1 + breath);

    // Head: looks into the turn, stays level with the horizon, lifts up in the tuck
    const lookYaw = THREE.MathUtils.clamp(-racer.steerAngle * 1.3, -0.5, 0.5);
    const lookPitch = racer.celebrating ? -0.38 : -this.torsoPivot.rotation.x - 0.1;
    const levelRoll = -(racer.lean + this.torsoPivot.rotation.z) * 0.6;
    this.headPivot.rotation.x += (lookPitch - this.headPivot.rotation.x) * 0.2;
    this.headPivot.rotation.y += (lookYaw - this.headPivot.rotation.y) * 0.2;
    this.headPivot.rotation.z += (levelRoll - this.headPivot.rotation.z) * 0.2;

    // Hands stay glued to the bars while the body moves (distant riders update every 3rd frame)
    if (!racer.celebrating && (!this.lodFar || this.frame % 3 === 0)) this.solveArms();

    if (this.polyRiderGroup && this.polyRiderInst && this.polyRig) {
      const nowMs = performance.now();
      const dt = Math.min(0.1, Math.max(0.001, (nowMs - this.polyLastTimeMs) / 1000));
      this.polyLastTimeMs = nowMs;

      if (this.polyActionTimer > 0) {
        this.polyActionTimer = Math.max(0, this.polyActionTimer - dt);
        if (Math.abs(racer.speed) > 2.2 || this.mountBlend > 0.01) {
          this.polyActionTimer = 0;
        }
      }

      if (racer.celebrating) {
        if (this.polyActionPlaying) {
          this.polyActionPlaying = false;
          this.polyActionClip = null;
          this.polyActionTimer = 0;
          this.syncRiderDrinkProp(null);
        }
        if (!this.polyCelebrating) {
          this.polyCelebrating = true;
          if (this.polyRig.leftUpLeg) this.polyRig.leftUpLeg.scale.set(1, 1, 1);
          if (this.polyRig.rightUpLeg) this.polyRig.rightUpLeg.scale.set(1, 1, 1);
          if (this.polyRig.leftArm) this.polyRig.leftArm.scale.set(1, 1, 1);
          if (this.polyRig.rightArm) this.polyRig.rightArm.scale.set(1, 1, 1);
          this.polyRiderInst.play('wave', 1.15);
        }
        this.polyRiderInst.mixer.update(dt);
        this.polyRiderGroup.position.set(sway, hipY - 0.80 * this.polyRiderScale, hipZ);
      } else if (this.polyActionTimer > 0 && this.polyActionClip) {
        if (!this.polyActionPlaying) {
          this.polyActionPlaying = true;
          if (this.polyRig.leftUpLeg) this.polyRig.leftUpLeg.scale.set(1, 1, 1);
          if (this.polyRig.rightUpLeg) this.polyRig.rightUpLeg.scale.set(1, 1, 1);
          if (this.polyRig.leftArm) this.polyRig.leftArm.scale.set(1, 1, 1);
          if (this.polyRig.rightArm) this.polyRig.rightArm.scale.set(1, 1, 1);
          this.polyRiderInst.play(this.polyActionClip, 1.0, true);
        }
        this.syncRiderDrinkProp(this.polyActionClip);
        this.polyRiderInst.mixer.update(dt);
        this.polyRiderGroup.position.set(sway, hipY - 0.80 * this.polyRiderScale, hipZ);
      } else {
        if (this.polyCelebrating || this.polyActionPlaying) {
          this.polyCelebrating = false;
          this.polyActionPlaying = false;
          this.polyActionClip = null;
          this.syncRiderDrinkProp(null);
          this.polyRiderInst.mixer.stopAllAction();
        }

        const yaw = this.frontForkPivot.rotation.y;
        const cosY = Math.cos(yaw);
        const sinY = Math.sin(yaw);
        const pivot = this.frontForkPivot.position;
        const gR = this.grips[0]; // -X right grip
        const gL = this.grips[1]; // +X left grip
        const gRz = gR.z - 0.035;
        const gLz = gL.z - 0.035;
        const gRy = gR.y + 0.015;
        const gLy = gL.y + 0.015;

        _ikGripR.set(
          gR.x * cosY + gRz * sinY + pivot.x,
          gRy + pivot.y,
          -gR.x * sinY + gRz * cosY + pivot.z
        );
        _ikGripL.set(
          gL.x * cosY + gLz * sinY + pivot.x,
          gLy + pivot.y,
          -gL.x * sinY + gLz * cosY + pivot.z
        );

        const phaseR = this.activeGlb ? phase + Math.PI : phase;
        const phaseL = this.activeGlb ? phase : phase + Math.PI;
        const footX = this.activeGlb ? 0.17 : 0.14;

        _ikFootR.set(
          -footX,
          crankY + crankR * Math.cos(phaseR) + 0.095,
          crankZ + crankR * Math.sin(phaseR) - 0.02
        );
        _ikFootL.set(
          footX,
          crankY + crankR * Math.cos(phaseL) + 0.095,
          crankZ + crankR * Math.sin(phaseL) - 0.02
        );

        _ikSeat.set(sway, hipY + 0.19, hipZ + 0.07 + stand * 0.04);
        const baseLean =
          this.currentBikeType === 'seli' ? 0.72 : this.currentBikeType === 'mtb' ? 0.84 : 1.02;
        let torsoLean = baseLean + (racer.sprinting || racer.boostTimer > 0 ? 0.12 : 0);
        let hipsYaw = 0;
        let uprightBlend = 0;
        let legStretch = 1.18;
        let armStretch = 1.12;
        this.tmpRightLegPole.set(-0.14, 0.08, 1.0);

        if (this.mountBlend > 0.001) {
          const p = this.mountBlend;
          const s1 = THREE.MathUtils.smoothstep(p, 0.0, 0.24);
          const s2 = THREE.MathUtils.smoothstep(p, 0.22, 0.72);
          const s2Late = THREE.MathUtils.smoothstep(s2, 0.45, 1.0);
          const s3 = THREE.MathUtils.smoothstep(p, 0.72, 1.0);

          // Delay shifting hips far left until right leg clears over the saddle
          _ikSeat.x = THREE.MathUtils.lerp(
            THREE.MathUtils.lerp(
              THREE.MathUtils.lerp(_ikSeat.x, 0.24, s1),
              0.72,
              s2Late
            ),
            0.95,
            s3
          );
          _ikSeat.y = THREE.MathUtils.lerp(
            THREE.MathUtils.lerp(
              THREE.MathUtils.lerp(_ikSeat.y, 1.18, s1),
              1.0,
              s2Late
            ),
            0.96,
            s3
          );
          _ikSeat.z = THREE.MathUtils.lerp(
            THREE.MathUtils.lerp(_ikSeat.z, -0.2, s1),
            -0.1,
            s3
          );

          // Left foot (outer, +X): plants on sidewalk and widens ahead of right foot landing
          const lfX = THREE.MathUtils.lerp(
            THREE.MathUtils.lerp(
              THREE.MathUtils.lerp(_ikFootL.x, 0.56, s1),
              0.86,
              s2Late
            ),
            1.08,
            s3
          );
          const lfY =
            THREE.MathUtils.lerp(THREE.MathUtils.lerp(_ikFootL.y, 0.06, s1), 0.06, s3) +
            Math.sin(s1 * Math.PI) * 0.1 +
            Math.sin(s3 * Math.PI) * 0.08;
          const lfZ = THREE.MathUtils.lerp(
            THREE.MathUtils.lerp(_ikFootL.z, -0.06, s1),
            -0.1,
            s3
          );
          _ikFootL.set(lfX, lfY, lfZ);

          // Right foot: high-clearance piecewise arc behind & above saddle (never clips frame)
          const u0 = THREE.MathUtils.smoothstep(p, 0.0, 0.24);
          const u1 = THREE.MathUtils.smoothstep(p, 0.22, 0.44);
          const u2 = THREE.MathUtils.smoothstep(p, 0.42, 0.6);
          const u3 = THREE.MathUtils.smoothstep(p, 0.58, 0.76);
          const u4 = THREE.MathUtils.smoothstep(p, 0.76, 1.0);

          let rfX = THREE.MathUtils.lerp(_ikFootR.x, -0.34, u0);
          let rfY = THREE.MathUtils.lerp(_ikFootR.y, 0.78, u0);
          let rfZ = THREE.MathUtils.lerp(_ikFootR.z, -0.38, u0);

          rfX = THREE.MathUtils.lerp(rfX, -0.18, u1);
          rfY = THREE.MathUtils.lerp(rfY, 1.22, u1);
          rfZ = THREE.MathUtils.lerp(rfZ, -0.78, u1);

          rfX = THREE.MathUtils.lerp(rfX, 0.48, u2);
          rfY = THREE.MathUtils.lerp(rfY, 1.18, u2) + Math.sin(u2 * Math.PI) * 0.06;
          rfZ = THREE.MathUtils.lerp(rfZ, -0.68, u2);

          rfX = THREE.MathUtils.lerp(rfX, 0.6, u3);
          rfY = THREE.MathUtils.lerp(rfY, 0.06, u3);
          rfZ = THREE.MathUtils.lerp(rfZ, -0.12, u3);

          rfX = THREE.MathUtils.lerp(rfX, 0.82, u4);
          rfY = THREE.MathUtils.lerp(rfY, 0.06, u4) + Math.sin(u4 * Math.PI) * 0.06;
          rfZ = THREE.MathUtils.lerp(rfZ, -0.1, u4);
          _ikFootR.set(rfX, rfY, rfZ);

          // Hands steady the handlebars, then release smoothly to sides
          const relR = THREE.MathUtils.smoothstep(p, 0.45, 0.92);
          const relL = THREE.MathUtils.smoothstep(p, 0.68, 0.98);
          _ikGripR.set(
            THREE.MathUtils.lerp(_ikGripR.x, 0.7, relR),
            THREE.MathUtils.lerp(_ikGripR.y, 0.88, relR),
            THREE.MathUtils.lerp(_ikGripR.z, -0.06, relR)
          );
          _ikGripL.set(
            THREE.MathUtils.lerp(_ikGripL.x, 1.2, relL),
            THREE.MathUtils.lerp(_ikGripL.y, 0.88, relL),
            THREE.MathUtils.lerp(_ikGripL.z, -0.06, relL)
          );

          torsoLean = THREE.MathUtils.lerp(baseLean, 0, THREE.MathUtils.smoothstep(p, 0.05, 0.88));
          hipsYaw = -0.32 * Math.sin(s2 * Math.PI);
          uprightBlend = s3;
          legStretch = THREE.MathUtils.lerp(1.18, 1.0, THREE.MathUtils.smoothstep(p, 0.6, 0.92));
          armStretch = THREE.MathUtils.lerp(1.12, 1.0, THREE.MathUtils.smoothstep(p, 0.55, 0.95));
          const poleWeight =
            THREE.MathUtils.smoothstep(p, 0.16, 0.34) *
            (1 - THREE.MathUtils.smoothstep(p, 0.62, 0.8));
          this.tmpRightLegPole.lerp(this.tmpLegPoleApex, poleWeight).normalize();
        } else if (racer.slipTimer && racer.slipTimer > 0) {
          const sNorm = THREE.MathUtils.clamp(racer.slipTimer / 0.95, 0, 1);
          const slipAmt = Math.sin(sNorm * Math.PI);
          const dir = racer.slipDir ?? 1;
          _ikSeat.y += 0.10 * slipAmt;
          _ikSeat.x -= dir * 0.14 * slipAmt;
          hipsYaw += dir * 0.24 * slipAmt;
          if (dir > 0) {
            _ikFootR.set(
              THREE.MathUtils.lerp(_ikFootR.x, -0.48, slipAmt),
              THREE.MathUtils.lerp(_ikFootR.y, 0.22, slipAmt),
              THREE.MathUtils.lerp(_ikFootR.z, 0.08, slipAmt)
            );
          } else {
            _ikFootL.set(
              THREE.MathUtils.lerp(_ikFootL.x, 0.48, slipAmt),
              THREE.MathUtils.lerp(_ikFootL.y, 0.22, slipAmt),
              THREE.MathUtils.lerp(_ikFootL.z, 0.08, slipAmt)
            );
          }
        }

        posePolyRiderOnTwoWheeler(this.polyRiderGroup, this.polyRig, this.polyRiderScale, {
          seatPos: _ikSeat,
          leftGrip: _ikGripL,
          rightGrip: _ikGripR,
          leftFoot: _ikFootL,
          rightFoot: _ikFootR,
          torsoLean,
          hipsRoll: roll * (1 - this.mountBlend),
          steerYaw: racer.steerAngle,
          headYaw: lookYaw,
          headRoll: levelRoll,
          legStretch,
          armStretch,
          hipsYaw,
          uprightBlend,
          rightLegPole: this.tmpRightLegPole,
        });
      }
    }
  }
}

export type WalkerEmote = 'wave' | 'dance' | 'drink' | 'eat' | 'relaxed';

const WALKER_EMOTE_CYCLE: readonly WalkerEmote[] = ['wave', 'drink', 'dance', 'relaxed'];

export class WalkingRiderMesh {
  readonly root = new THREE.Group();
  private readonly bodyGroup = new THREE.Group();
  private readonly shadowMesh: THREE.Mesh;
  private readonly leftHip = new THREE.Group();
  private readonly rightHip = new THREE.Group();
  private readonly leftShoulder = new THREE.Group();
  private readonly rightShoulder = new THREE.Group();
  private readonly tmpTarget = new THREE.Vector3();
  private readonly ownedMaterials: THREE.Material[] = [];
  private readonly ownedGeometries: THREE.BufferGeometry[] = [];
  private readonly ownedTextures: THREE.Texture[] = [];
  private currentCyclistId: CyclistId;
  private cyclistLoadToken = 0;
  private polyInst: PolyCharacterInstance | null = null;
  private currentClip: 'idle' | 'walk' | 'run' | 'jog' | 'wave' | 'dance' | 'drink' | 'eat' | 'relaxed' = 'idle';
  private emoteClip: WalkerEmote | null = null;
  private emoteTimer = 0;
  private emoteCycleIdx = 0;
  private idleRelaxTimer = 0;
  private previewHelmetId: HelmetId | null = null;
  private previewHelmetColorId: HelmetColorId = 'white';
  private headBone: THREE.Object3D | null = null;
  private activeHelmetNode: THREE.Object3D | null = null;
  private helmetLoadToken = 0;
  private drinkMount: THREE.Group | null = null;
  private drinkCupProp: THREE.Group | null = null;
  private drinkBottleProp: THREE.Group | null = null;
  private foodBurgerProp: THREE.Group | null = null;
  private activeDrinkKind: 'cup' | 'bottle' = 'cup';
  private lastUpdateMs = performance.now();
  private disposed = false;

  constructor(scene: THREE.Object3D, racer: RacerState) {
    this.currentCyclistId = racer.cyclistId ?? ALL_CYCLIST_IDS[Math.abs(racer.id) % ALL_CYCLIST_IDS.length];
    const shadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
    shadowGeo.rotateX(-Math.PI / 2);
    this.shadowMesh = new THREE.Mesh(shadowGeo, createContactShadowMaterial(0.42));
    this.shadowMesh.position.y = 0.02;
    this.root.add(this.shadowMesh, this.bodyGroup);
    this.ownedGeometries.push(shadowGeo);
    this.ownedMaterials.push(this.shadowMesh.material as THREE.Material);

    const jerseyTex = createJerseyTexture(racer);
    const jerseyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: jerseyTex,
      emissive: racer.isPlayer ? racer.jerseyColor : '#000000',
      emissiveIntensity: racer.isPlayer ? 0.16 : 0,
      roughness: 0.5,
    });
    const solidJerseyMat = new THREE.MeshStandardMaterial({
      color: racer.jerseyColor,
      roughness: 0.48,
    });
    const helmetMat = new THREE.MeshStandardMaterial({
      color: racer.accentColor,
      emissive: racer.accentColor,
      emissiveIntensity: 0.22,
      roughness: 0.25,
    });
    this.ownedTextures.push(jerseyTex);
    this.ownedMaterials.push(jerseyMat, solidJerseyMat, helmetMat);

    // Pelvis, Upright Torso, Head & Helmet
    const pelvis = new THREE.Mesh(PELVIS_GEO, SHORT_MAT);
    pelvis.position.set(0, 0.88, 0);
    const torso = new THREE.Mesh(TORSO_GEO, jerseyMat);
    torso.position.set(0, 1.21, 0);
    const head = new THREE.Mesh(HEAD_GEO, SKIN_MAT);
    head.position.set(0, 1.63, 0.02);
    const helmet = new THREE.Mesh(HELMET_GEO, helmetMat);
    helmet.position.set(0, 1.66, 0.02);
    this.bodyGroup.add(pelvis, torso, head, helmet);

    // Legs (hip-pivoted at y = 0.85)
    const buildLeg = (hip: THREE.Group, xOff: number): void => {
      hip.position.set(xOff, 0.85, 0);
      const thigh = new THREE.Mesh(THIGH_GEO, SHORT_MAT);
      thigh.position.set(0, -0.21, 0);
      const calf = new THREE.Mesh(CALF_GEO, SKIN_MAT);
      calf.position.set(0, -0.55, 0);
      const sock = new THREE.Mesh(SOCK_GEO, SOCK_MAT);
      sock.position.set(0, -0.73, 0);
      const shoe = new THREE.Mesh(SHOE_UPPER_GEO, SHOE_MAT);
      shoe.position.set(0, -0.8, 0.05);
      const sole = new THREE.Mesh(SHOE_SOLE_GEO, SOLE_MAT);
      sole.position.set(0, -0.84, 0.05);
      hip.add(thigh, calf, sock, shoe, sole);
      this.bodyGroup.add(hip);
    };
    buildLeg(this.leftHip, -0.115);
    buildLeg(this.rightHip, 0.115);

    // Arms (shoulder-pivoted at y = 1.42)
    const sleeveGeo = new THREE.CylinderGeometry(0.058, 0.052, 0.22, 7);
    const forearmGeo = new THREE.CylinderGeometry(0.044, 0.038, 0.32, 7);
    this.ownedGeometries.push(sleeveGeo, forearmGeo);
    const buildArm = (shoulder: THREE.Group, xOff: number): void => {
      shoulder.position.set(xOff, 1.42, 0);
      const shCap = new THREE.Mesh(SHOULDER_GEO, solidJerseyMat);
      const sleeve = new THREE.Mesh(sleeveGeo, solidJerseyMat);
      sleeve.position.set(0, -0.11, 0);
      const forearm = new THREE.Mesh(forearmGeo, SKIN_MAT);
      forearm.position.set(0, -0.36, 0);
      const glove = new THREE.Mesh(GLOVE_GEO, SHOE_MAT);
      glove.position.set(0, -0.54, 0);
      shoulder.add(shCap, sleeve, forearm, glove);
      this.bodyGroup.add(shoulder);
    };
    buildArm(this.leftShoulder, -0.26);
    buildArm(this.rightShoulder, 0.26);

    scene.add(this.root);
    this.setCyclistId(this.currentCyclistId);
  }

  private syncDrinkPropVisibility(clipName: string): void {
    const isDrinking = clipName === 'drink';
    const isEating = clipName === 'eat';
    if (this.drinkMount) this.drinkMount.visible = isDrinking || isEating;
    if (this.drinkCupProp) this.drinkCupProp.visible = isDrinking && this.activeDrinkKind === 'cup';
    if (this.drinkBottleProp) this.drinkBottleProp.visible = isDrinking && this.activeDrinkKind === 'bottle';
    if (this.foodBurgerProp) this.foodBurgerProp.visible = isEating;
  }

  triggerEmote(preferred?: WalkerEmote, duration?: number): void {
    const clip = preferred ?? WALKER_EMOTE_CYCLE[this.emoteCycleIdx % WALKER_EMOTE_CYCLE.length];
    if (!preferred) this.emoteCycleIdx++;
    if (clip === 'drink') {
      this.activeDrinkKind = this.activeDrinkKind === 'cup' ? 'bottle' : 'cup';
    }
    const defaultDur = clip === 'drink' || clip === 'eat' ? 2.8 : clip === 'relaxed' ? 2.5 : 2.35;
    this.emoteClip = clip;
    this.emoteTimer = duration ?? defaultDur;
    this.idleRelaxTimer = 0;
    if (this.polyInst) {
      const startAtZero = clip === 'drink' || clip === 'eat' || clip === 'wave' || clip === 'dance';
      if (this.currentClip !== clip || startAtZero) {
        this.currentClip = clip;
        this.polyInst.play(clip, 1.0, startAtZero);
      }
      this.syncDrinkPropVisibility(clip);
    }
  }

  setCyclistId(cyclistId: CyclistId): void {
    const token = ++this.cyclistLoadToken;
    this.currentCyclistId = cyclistId;
    void Promise.all([
      loadPolyAsset(POLY_CYCLISTS[cyclistId]),
      loadSharedCyclistExtraClips().catch(() => [] as THREE.AnimationClip[]),
    ])
      .then(([tpl, extraClips]) => {
        if (this.disposed || token !== this.cyclistLoadToken) return;
        if (this.polyInst) {
          this.root.remove(this.polyInst.group);
        }
        this.drinkMount = null;
        this.drinkCupProp = null;
        this.drinkBottleProp = null;
        this.foodBurgerProp = null;

        const scale = 0.96 * (1.76 / Math.max(1.4, tpl.size.y));
        const initialClip = this.emoteTimer > 0 && this.emoteClip ? this.emoteClip : this.currentClip;
        const inst = instantiatePolyCharacter(
          tpl,
          initialClip,
          scale,
          initialClip === 'jog' || initialClip === 'run' ? 1.18 : 1.0,
          extraClips
        );
        this.currentClip = initialClip;
        this.bodyGroup.visible = false;
        this.root.add(inst.group);
        this.polyInst = inst;

        this.headBone = null;
        if (this.activeHelmetNode) {
          this.activeHelmetNode.removeFromParent();
          this.activeHelmetNode = null;
        }
        const rig = extractPolyMixamoRig(inst.group);
        this.headBone = rig.head ?? null;
        let rightHandBone: THREE.Object3D | null = rig.rightHand ?? null;
        if (!rightHandBone) {
          inst.group.traverse((obj) => {
            if (!rightHandBone && (obj.name === 'mixamorig:RightHand' || /righthand/i.test(obj.name))) {
              rightHandBone = obj;
            }
          });
        }
        this.refreshPreviewHelmet();

        if (rightHandBone) {
          const mount = new THREE.Group();
          mount.position.set(-0.06, -0.07, 0.03);
          mount.visible = this.currentClip === 'drink' || this.currentClip === 'eat';
          (rightHandBone as THREE.Object3D).add(mount);
          this.drinkMount = mount;

          void Promise.all([
            loadPolyAsset(POLY_UTILITIES.sodaCup),
            loadPolyAsset(POLY_UTILITIES.sodaBottle),
            loadPolyAsset(POLY_UTILITIES.hamburger),
          ])
            .then(([cupTpl, bottleTpl, burgerTpl]) => {
              if (this.disposed || token !== this.cyclistLoadToken || this.drinkMount !== mount) return;
              const cupScale = 0.18 / Math.max(0.004, cupTpl.size.y);
              const cup = instantiatePolyStatic(cupTpl, cupScale).group;
              mount.add(cup);
              this.drinkCupProp = cup;

              const bottleScale = 0.24 / Math.max(0.05, bottleTpl.size.y);
              const bottle = instantiatePolyStatic(bottleTpl, bottleScale).group;
              mount.add(bottle);
              this.drinkBottleProp = bottle;

              const burgerScale = 0.13 / Math.max(0.05, burgerTpl.size.y);
              const burger = instantiatePolyStatic(burgerTpl, burgerScale).group;
              burger.position.set(0, -0.02, 0.02);
              mount.add(burger);
              this.foodBurgerProp = burger;

              this.syncDrinkPropVisibility(this.currentClip);
            })
            .catch(() => {});
        }
      })
      .catch(() => {});
  }

  private refreshPreviewHelmet(): void {
    const hToken = ++this.helmetLoadToken;
    if (this.activeHelmetNode) {
      this.activeHelmetNode.removeFromParent();
      this.activeHelmetNode = null;
    }
    if (!this.previewHelmetId || !this.headBone) return;
    const cToken = this.cyclistLoadToken;
    mountHelmetOnHeadBone(
      this.headBone,
      this.currentCyclistId,
      this.previewHelmetId,
      this.previewHelmetColorId,
      () => !this.disposed && cToken === this.cyclistLoadToken && hToken === this.helmetLoadToken,
      (node) => {
        this.activeHelmetNode = node;
      }
    );
  }

  setPreviewHelmet(id: HelmetId | null, colorId?: HelmetColorId): void {
    const nextColor = colorId ?? this.previewHelmetColorId;
    if (
      this.previewHelmetId === id &&
      this.previewHelmetColorId === nextColor &&
      (id === null ? !this.activeHelmetNode : Boolean(this.activeHelmetNode))
    ) {
      return;
    }
    this.previewHelmetId = id;
    this.previewHelmetColorId = nextColor;
    this.refreshPreviewHelmet();
  }

  update(
    pos: THREE.Vector3,
    headingYaw: number,
    walkPhase: number,
    moveSpeed: number,
    hopY: number,
    celebrating = false,
    sprinting = false
  ): void {
    const baseY = pos.y + 0.015 + hopY;
    this.root.position.set(pos.x, baseY, pos.z);
    this.tmpTarget.set(pos.x + Math.sin(headingYaw), baseY, pos.z + Math.cos(headingYaw));
    this.root.lookAt(this.tmpTarget);

    const nowMs = performance.now();
    const dt = Math.min(0.1, Math.max(0.001, (nowMs - this.lastUpdateMs) / 1000));
    this.lastUpdateMs = nowMs;
    if (this.emoteTimer > 0) {
      this.emoteTimer = Math.max(0, this.emoteTimer - dt);
      if (this.emoteTimer === 0) {
        this.emoteClip = null;
      }
    }

    if (Math.abs(moveSpeed) <= 0.2 && !celebrating && this.emoteTimer <= 0) {
      this.idleRelaxTimer += dt;
    } else {
      this.idleRelaxTimer = 0;
    }

    if (this.polyInst) {
      const wanted: 'idle' | 'walk' | 'run' | 'jog' | 'wave' | 'dance' | 'drink' | 'eat' | 'relaxed' = celebrating
        ? 'dance'
        : moveSpeed > 0.2 && (sprinting || moveSpeed > 4.6)
          ? 'jog'
          : Math.abs(moveSpeed) > 0.2
            ? 'walk'
            : this.emoteTimer > 0 && this.emoteClip
              ? this.emoteClip
              : this.idleRelaxTimer > 3.5
                ? 'relaxed'
                : 'idle';
      if (wanted !== this.currentClip) {
        this.currentClip = wanted;
        const startAtZero =
          wanted === 'drink' || wanted === 'eat' || wanted === 'wave' || wanted === 'dance';
        const clipSpeed = wanted === 'jog' ? (Math.abs(moveSpeed) > 10 ? 1.55 : 1.18) : 1.0;
        this.polyInst.play(wanted, clipSpeed, startAtZero);
      }
      this.syncDrinkPropVisibility(this.currentClip);
      this.polyInst.mixer.update(dt);
    } else {
      const amp = Math.min(1, Math.abs(moveSpeed) / 3.5) * 0.62;
      const swing = Math.sin(walkPhase) * amp;
      this.leftHip.rotation.x = swing;
      this.rightHip.rotation.x = -swing;
      if (celebrating) {
        this.leftShoulder.rotation.x = -2.65;
        this.rightShoulder.rotation.x = -2.65;
        this.leftShoulder.rotation.z = -0.28;
        this.rightShoulder.rotation.z = 0.28;
      } else if (this.emoteTimer > 0 && Math.abs(moveSpeed) <= 0.2) {
        const waveT = performance.now() * 0.008;
        this.rightShoulder.rotation.x = -2.4;
        this.rightShoulder.rotation.z = 0.35 + Math.sin(waveT) * 0.32;
        this.leftShoulder.rotation.x = 0;
        this.leftShoulder.rotation.z = 0;
      } else {
        this.leftShoulder.rotation.x = -swing * 0.8;
        this.rightShoulder.rotation.x = swing * 0.8;
        this.leftShoulder.rotation.z = 0;
        this.rightShoulder.rotation.z = 0;
      }
      this.bodyGroup.position.y = Math.abs(Math.sin(walkPhase)) * 0.045 * Math.min(1, Math.abs(moveSpeed) / 2.0);
    }

    const airFactor = Math.min(1, hopY / 1.1);
    this.shadowMesh.scale.setScalar(1 - airFactor * 0.28);
    (this.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.42 * (1 - airFactor * 0.42);
  }

  /** Free per-instance GPU resources (shared geometry/materials are left alone). */
  dispose(): void {
    this.disposed = true;
    this.root.removeFromParent();
    for (const g of this.ownedGeometries) {
      g.dispose();
    }
    for (const t of this.ownedTextures) {
      t.dispose();
    }
    for (const m of this.ownedMaterials) {
      m.dispose();
    }
  }
}