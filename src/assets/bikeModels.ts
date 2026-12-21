import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { DRACOLoader } from 'three/examples/jsm/loaders/DRACOLoader.js';
import { BikeType } from '../core/types';
import { fetchCachedArrayBuffer } from './assetCache';

export interface BikeRigSpec {
  rearWheelPos: THREE.Vector3;
  frontWheelLocalPos: THREE.Vector3;
  crankPos: THREE.Vector3;
  crankR: number;
  pedalROffset: THREE.Vector3;
  pedalLOffset: THREE.Vector3;
  hipX: number;
  hipY: number;
  hipZ: number;
  pelvisOffsetY: number;
  torsoExtraTuck: number;
  grips: [THREE.Vector3, THREE.Vector3];
  blurRadius: number;
}

export interface BakedPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
  isSpoke?: boolean;
  isFixieFrame?: boolean;
}

export interface BikeModelTemplate {
  spec: BikeRigSpec;
  frameParts: BakedPart[];
  forkParts: BakedPart[];
  frontWheelParts: BakedPart[];
  rearWheelParts: BakedPart[];
  crankParts: BakedPart[];
  pedalRParts: BakedPart[];
  pedalLParts: BakedPart[];
  jockeyUpperParts?: BakedPart[];
  jockeyLowerParts?: BakedPart[];
  jockeyUpperPos?: THREE.Vector3;
  jockeyLowerPos?: THREE.Vector3;
}

export type AllBikeTemplates = Record<BikeType, BikeModelTemplate>;

export interface BikeModelInstance {
  spec: BikeRigSpec;
  frameGroup: THREE.Group;
  forkGroup: THREE.Group;
  frontWheelGroup: THREE.Group;
  rearWheelGroup: THREE.Group;
  crankGroup: THREE.Group;
  pedalRGroup: THREE.Group;
  pedalLGroup: THREE.Group;
  jockeyUpper: THREE.Group | null;
  jockeyLower: THREE.Group | null;
  spokeMeshes: THREE.Mesh[];
}

const FORK_PIVOT_WORLD = new THREE.Vector3(0, 0, 0.44);
const ZERO_PIVOT = new THREE.Vector3(0, 0, 0);

let cachedTemplates: AllBikeTemplates | null = null;
let loadPromise: Promise<AllBikeTemplates> | null = null;

export function getBikeTemplatesSync(): AllBikeTemplates | null {
  return cachedTemplates;
}

export function loadBikeTemplates(): Promise<AllBikeTemplates> {
  if (cachedTemplates) return Promise.resolve(cachedTemplates);
  if (loadPromise) return loadPromise;

  loadPromise = fetchCachedArrayBuffer('./models/bike-model.glb')
    .then(
      (buffer) =>
        new Promise<AllBikeTemplates>((resolve, reject) => {
          const dracoLoader = new DRACOLoader();
          dracoLoader.setDecoderPath('./draco/gltf/');
          const gltfLoader = new GLTFLoader();
          gltfLoader.setDRACOLoader(dracoLoader);

          gltfLoader.parse(
            buffer,
            './models/',
            (gltf) => {
              try {
                const tpls = buildAllBikeTemplates(gltf.scene);
                cachedTemplates = tpls;
                resolve(tpls);
              } catch (err) {
                loadPromise = null;
                reject(err);
              } finally {
                dracoLoader.dispose();
              }
            },
            (err) => {
              dracoLoader.dispose();
              loadPromise = null;
              reject(err);
            }
          );
        })
    )
    .catch((err) => {
      loadPromise = null;
      throw err;
    });

  return loadPromise;
}

// Maps GLB (+X forward, +Y up, +Z right/drive-side) -> CyclistMesh (+Z forward, +Y up, -X right/drive-side)
function makeGlbToBikeMatrix(sXY: number, sLat: number, yOff: number, zOff: number): THREE.Matrix4 {
  return new THREE.Matrix4()
    .makeTranslation(0, yOff, zOff)
    .multiply(new THREE.Matrix4().makeRotationY(-Math.PI / 2))
    .multiply(new THREE.Matrix4().makeScale(sXY, sXY, sLat));
}

function bakeGlbToPivot(
  geo: THREE.BufferGeometry,
  pivotBikeSpace: THREE.Vector3,
  glbToBike: THREE.Matrix4
): THREE.BufferGeometry {
  const mat = new THREE.Matrix4()
    .makeTranslation(-pivotBikeSpace.x, -pivotBikeSpace.y, -pivotBikeSpace.z)
    .multiply(glbToBike);
  geo.applyMatrix4(mat);
  geo.computeBoundingSphere();
  return geo;
}

function bakeBikeSpaceToPivot(geo: THREE.BufferGeometry, pivotBikeSpace: THREE.Vector3): THREE.BufferGeometry {
  if (pivotBikeSpace.lengthSq() > 0) {
    geo.translate(-pivotBikeSpace.x, -pivotBikeSpace.y, -pivotBikeSpace.z);
  }
  geo.computeBoundingSphere();
  return geo;
}

function createToothedDiscGeometry(
  outerR: number,
  innerR: number,
  teeth: number,
  thickness: number
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  const rootR = outerR * 0.90;
  const step = (Math.PI * 2) / teeth;

  for (let i = 0; i < teeth; i++) {
    const a0 = i * step;
    const a1 = a0 + step * 0.18;
    const a2 = a0 + step * 0.34;
    const a3 = a0 + step * 0.56;
    const a4 = a0 + step * 0.72;
    const x0 = Math.cos(a0) * rootR;
    const y0 = Math.sin(a0) * rootR;
    if (i === 0) shape.moveTo(x0, y0);
    else shape.lineTo(x0, y0);
    shape.lineTo(Math.cos(a1) * rootR, Math.sin(a1) * rootR);
    shape.lineTo(Math.cos(a2) * outerR, Math.sin(a2) * outerR);
    shape.lineTo(Math.cos(a3) * outerR, Math.sin(a3) * outerR);
    shape.lineTo(Math.cos(a4) * rootR, Math.sin(a4) * rootR);
  }
  shape.closePath();

  if (innerR > 0.002) {
    const hole = new THREE.Path();
    hole.absarc(0, 0, innerR, 0, Math.PI * 2, true);
    shape.holes.push(hole);
  }

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth: thickness,
    bevelEnabled: false,
    curveSegments: 2,
  });
  geo.translate(0, 0, -thickness * 0.5);
  return geo;
}

function createTubePart(
  pts: [number, number, number][],
  radius: number,
  tubularSegments = 18,
  radialSegments = 6
): THREE.BufferGeometry {
  const curve = new THREE.CatmullRomCurve3(pts.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
  return new THREE.TubeGeometry(curve, tubularSegments, radius, radialSegments, false);
}

function createCylBetween(
  p1: [number, number, number],
  p2: [number, number, number],
  rTop: number,
  rBottom = rTop,
  radialSegments = 8
): THREE.BufferGeometry {
  const a = new THREE.Vector3(...p1);
  const b = new THREE.Vector3(...p2);
  const len = Math.max(a.distanceTo(b), 1e-4);
  const geo = new THREE.CylinderGeometry(rTop, rBottom, len, radialSegments);
  const dir = b.clone().sub(a).normalize();
  const quat = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
  const mat = new THREE.Matrix4().compose(a.clone().lerp(b, 0.5), quat, new THREE.Vector3(1, 1, 1));
  geo.applyMatrix4(mat);
  return geo;
}

function splitFrameAndFork(
  frameWorldGeo: THREE.BufferGeometry
): { mainFrameGeo: THREE.BufferGeometry; forkGeo: THREE.BufferGeometry } {
  const pos = frameWorldGeo.getAttribute('position');
  const norm = frameWorldGeo.getAttribute('normal');
  const idx = frameWorldGeo.getIndex();

  const frameIndices: number[] = [];
  const forkIndices: number[] = [];

  const triCount = idx ? idx.count / 3 : pos.count / 3;
  for (let t = 0; t < triCount; t++) {
    const i0 = idx ? idx.getX(t * 3) : t * 3;
    const i1 = idx ? idx.getX(t * 3 + 1) : t * 3 + 1;
    const i2 = idx ? idx.getX(t * 3 + 2) : t * 3 + 2;

    const cx = (pos.getX(i0) + pos.getX(i1) + pos.getX(i2)) / 3;
    const cy = (pos.getY(i0) + pos.getY(i1) + pos.getY(i2)) / 3;

    const isFork = cy < 1.88 && cx > 1.05 + (1.88 - cy) * 0.15;
    if (isFork) {
      forkIndices.push(i0, i1, i2);
    } else {
      frameIndices.push(i0, i1, i2);
    }
  }

  const makeSubGeo = (indices: number[]): THREE.BufferGeometry => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', pos.clone());
    if (norm) g.setAttribute('normal', norm.clone());
    g.setIndex(indices);
    if (!norm) g.computeVertexNormals();
    return g;
  };

  return {
    mainFrameGeo: makeSubGeo(frameIndices),
    forkGeo: makeSubGeo(forkIndices),
  };
}

interface Palette {
  frameSilver: THREE.Material;
  metalSilver: THREE.Material;
  darkMetal: THREE.Material;
  rubber: THREE.Material;
  orangeAccent: THREE.Material;
  gsDark: THREE.Material;
  gsChrome: THREE.Material;
  gsCable: THREE.Material;
  gsPulley: THREE.Material;
  fixiePlayerFrame: THREE.Material;
  fixieNpcFrame: THREE.Material;
  fixieWhiteRim: THREE.Material;
  fixieCarbonBlade: THREE.Material;
  fixieStrap: THREE.Material;
  seliTeal: THREE.Material;
  seliGumWall: THREE.Material;
  seliBrass: THREE.Material;
  gravelOlive: THREE.Material;
  gravelTerracotta: THREE.Material;
  gravelSlateRim: THREE.Material;
  gravelTanWall: THREE.Material;
  gravelLeather: THREE.Material;
  gravelBag: THREE.Material;
  mtbCarbon: THREE.Material;
  mtbKashima: THREE.Material;
  mtbAccent: THREE.Material;
  mtbRim: THREE.Material;
  commuterSilver: THREE.Material;
  commuterTan: THREE.Material;
  commuterWood: THREE.Material;
  koplingBlue: THREE.Material;
  koplingWood: THREE.Material;
  koplingGallon: THREE.Material;
  koplingThermosMint: THREE.Material;
  koplingThermosNavy: THREE.Material;
  koplingBagRed: THREE.Material;
  koplingSachetGreen: THREE.Material;
  koplingSachetYellow: THREE.Material;
  koplingSachetRed: THREE.Material;
  koplingSachetBlue: THREE.Material;
  koplingPlastic: THREE.Material;
}

function createPalette(): Palette {
  return {
    frameSilver: new THREE.MeshStandardMaterial({ color: 0xd7d8d9, metalness: 0.55, roughness: 0.28 }),
    metalSilver: new THREE.MeshStandardMaterial({ color: 0xdbe2ea, metalness: 0.62, roughness: 0.25 }),
    darkMetal: new THREE.MeshStandardMaterial({ color: 0x22262e, metalness: 0.45, roughness: 0.36 }),
    rubber: new THREE.MeshStandardMaterial({ color: 0x181b22, metalness: 0.08, roughness: 0.82 }),
    orangeAccent: new THREE.MeshStandardMaterial({ color: 0xff8c00, metalness: 0.2, roughness: 0.32 }),
    gsDark: new THREE.MeshStandardMaterial({ color: 0x1e232c, metalness: 0.48, roughness: 0.34 }),
    gsChrome: new THREE.MeshStandardMaterial({ color: 0xdbe4ee, metalness: 0.65, roughness: 0.22 }),
    gsCable: new THREE.MeshStandardMaterial({ color: 0x383e4a, metalness: 0.35, roughness: 0.45 }),
    gsPulley: new THREE.MeshStandardMaterial({ color: 0x151820, metalness: 0.25, roughness: 0.55 }),
    fixiePlayerFrame: new THREE.MeshStandardMaterial({ color: 0xf59e0b, metalness: 0.52, roughness: 0.26 }),
    fixieNpcFrame: new THREE.MeshStandardMaterial({ color: 0x06b6d4, metalness: 0.52, roughness: 0.26 }),
    fixieWhiteRim: new THREE.MeshStandardMaterial({ color: 0xf4f6f9, metalness: 0.22, roughness: 0.26 }),
    fixieCarbonBlade: new THREE.MeshStandardMaterial({ color: 0x1b2029, metalness: 0.42, roughness: 0.32 }),
    fixieStrap: new THREE.MeshStandardMaterial({ color: 0x262a33, metalness: 0.1, roughness: 0.85 }),
    seliTeal: new THREE.MeshStandardMaterial({ color: 0x0f766e, metalness: 0.38, roughness: 0.34 }),
    seliGumWall: new THREE.MeshStandardMaterial({ color: 0xd4a373, metalness: 0.05, roughness: 0.7 }),
    seliBrass: new THREE.MeshStandardMaterial({ color: 0xeab308, metalness: 0.6, roughness: 0.25 }),
    gravelOlive: new THREE.MeshStandardMaterial({ color: 0x4a6b4e, metalness: 0.28, roughness: 0.45 }),
    gravelTerracotta: new THREE.MeshStandardMaterial({ color: 0xd96b38, metalness: 0.25, roughness: 0.42 }),
    gravelSlateRim: new THREE.MeshStandardMaterial({ color: 0x2d3748, metalness: 0.52, roughness: 0.35 }),
    gravelTanWall: new THREE.MeshStandardMaterial({ color: 0xc89b6e, metalness: 0.05, roughness: 0.72 }),
    gravelLeather: new THREE.MeshStandardMaterial({ color: 0x3b2a20, metalness: 0.08, roughness: 0.68 }),
    gravelBag: new THREE.MeshStandardMaterial({ color: 0x1f2630, metalness: 0.1, roughness: 0.78 }),
    mtbCarbon: new THREE.MeshStandardMaterial({ color: 0x272b33, metalness: 0.34, roughness: 0.42 }),
    mtbKashima: new THREE.MeshStandardMaterial({ color: 0xd4a029, metalness: 0.72, roughness: 0.22 }),
    mtbAccent: new THREE.MeshStandardMaterial({ color: 0xdc2626, metalness: 0.42, roughness: 0.3 }),
    mtbRim: new THREE.MeshStandardMaterial({ color: 0x1e242d, metalness: 0.48, roughness: 0.34 }),
    commuterSilver: new THREE.MeshStandardMaterial({ color: 0xd8dce2, metalness: 0.58, roughness: 0.28 }),
    commuterTan: new THREE.MeshStandardMaterial({ color: 0xb87344, metalness: 0.06, roughness: 0.72 }),
    commuterWood: new THREE.MeshStandardMaterial({ color: 0xc69358, metalness: 0.05, roughness: 0.76 }),
    koplingBlue: new THREE.MeshStandardMaterial({ color: 0x1d4ed8, metalness: 0.42, roughness: 0.34 }),
    koplingWood: new THREE.MeshStandardMaterial({ color: 0x8b5a2b, metalness: 0.04, roughness: 0.84 }),
    koplingGallon: new THREE.MeshStandardMaterial({
      color: 0x38bdf8,
      metalness: 0.12,
      roughness: 0.18,
      transparent: true,
      opacity: 0.78,
    }),
    koplingThermosMint: new THREE.MeshStandardMaterial({ color: 0x2dd4bf, metalness: 0.15, roughness: 0.38 }),
    koplingThermosNavy: new THREE.MeshStandardMaterial({ color: 0x1e3a8a, metalness: 0.15, roughness: 0.40 }),
    koplingBagRed: new THREE.MeshStandardMaterial({ color: 0xe11d48, metalness: 0.04, roughness: 0.62 }),
    koplingSachetGreen: new THREE.MeshStandardMaterial({ color: 0x16a34a, metalness: 0.05, roughness: 0.45 }),
    koplingSachetYellow: new THREE.MeshStandardMaterial({ color: 0xfacc15, metalness: 0.05, roughness: 0.45 }),
    koplingSachetRed: new THREE.MeshStandardMaterial({ color: 0xef4444, metalness: 0.05, roughness: 0.45 }),
    koplingSachetBlue: new THREE.MeshStandardMaterial({ color: 0x2563eb, metalness: 0.05, roughness: 0.45 }),
    koplingPlastic: new THREE.MeshStandardMaterial({
      color: 0xe2e8f0,
      metalness: 0.05,
      roughness: 0.25,
      transparent: true,
      opacity: 0.65,
    }),
  };
}

let activeFixiePlayerMat: THREE.Material;
let activeFixieNpcMat: THREE.Material;

function buildAllBikeTemplates(scene: THREE.Object3D): AllBikeTemplates {
  scene.updateMatrixWorld(true);
  const pal = createPalette();
  activeFixiePlayerMat = pal.fixiePlayerFrame;
  activeFixieNpcMat = pal.fixieNpcFrame;

  const rawMeshes = new Map<string, THREE.BufferGeometry>();
  scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    if (child.name.startsWith('BoxFace')) return;
    const g = child.geometry.clone();
    g.applyMatrix4(child.matrixWorld);
    rawMeshes.set(child.name, g);
  });

  const frameRaw = rawMeshes.get('Frame');
  if (!frameRaw) throw new Error('GLB missing Frame mesh');
  const { mainFrameGeo: rawMainFrame, forkGeo: rawFork } = splitFrameAndFork(frameRaw);

  const templates: AllBikeTemplates = {
    roadbike: buildRoadbike(rawMeshes, rawMainFrame, rawFork, pal),
    fixie: buildFixie(rawMeshes, rawMainFrame, rawFork, pal),
    seli: buildSeli(rawMeshes, pal),
    gravel: buildGravel(rawMeshes, rawMainFrame, rawFork, pal),
    mtb: buildMtb(rawMeshes, rawMainFrame, pal),
    commuter: buildCommuter(rawMeshes, rawMainFrame, rawFork, pal),
    kopling: buildKopling(rawMeshes, rawMainFrame, rawFork, pal),
  };

  for (const g of rawMeshes.values()) g.dispose();
  rawMainFrame.dispose();
  rawFork.dispose();
  scene.traverse((child) => {
    if (!(child instanceof THREE.Mesh)) return;
    child.geometry?.dispose();
    if (Array.isArray(child.material)) {
      for (const m of child.material) m?.dispose();
    } else {
      child.material?.dispose();
    }
  });

  return templates;
}

// ============================================================================
// 1. ROADBIKE (Aero 2x11-Speed Groupset + Rim Brakes)
// ============================================================================
function buildRoadbike(
  rawMeshes: Map<string, THREE.BufferGeometry>,
  rawMainFrame: THREE.BufferGeometry,
  rawFork: THREE.BufferGeometry,
  pal: Palette
): BikeModelTemplate {
  const glbToBike = makeGlbToBikeMatrix(0.46, 0.36, -0.04, -0.01);
  const rearWheelPos = new THREE.Vector3(0, 0.366, -0.666);
  const frontWheelLocalPos = new THREE.Vector3(0, 0.366, 0.252);
  const frontWheelWorld = new THREE.Vector3(0, 0.366, 0.692);
  const crankPos = new THREE.Vector3(0, 0.369, -0.058);
  const pedalROffset = new THREE.Vector3(-0.188, 0.1646, 0);
  const pedalLOffset = new THREE.Vector3(0.176, -0.1634, 0);
  const pedalRWorld = crankPos.clone().add(pedalROffset);
  const pedalLWorld = crankPos.clone().add(pedalLOffset);

  const spec: BikeRigSpec = {
    rearWheelPos,
    frontWheelLocalPos,
    crankPos,
    crankR: 0.164,
    pedalROffset,
    pedalLOffset,
    hipX: 0.155,
    hipY: 1.08,
    hipZ: -0.21,
    pelvisOffsetY: 0.02,
    torsoExtraTuck: 0.18,
    grips: [new THREE.Vector3(-0.23, 1.07, 0.10), new THREE.Vector3(0.23, 1.07, 0.10)],
    blurRadius: 0.35,
  };

  const frameParts: BakedPart[] = [
    { geometry: bakeGlbToPivot(rawMainFrame.clone(), ZERO_PIVOT, glbToBike), material: pal.frameSilver },
  ];
  const forkParts: BakedPart[] = [
    { geometry: bakeGlbToPivot(rawFork.clone(), FORK_PIVOT_WORLD, glbToBike), material: pal.frameSilver },
  ];
  const frontWheelParts: BakedPart[] = [];
  const rearWheelParts: BakedPart[] = [];
  const crankParts: BakedPart[] = [];
  const pedalRParts: BakedPart[] = [];
  const pedalLParts: BakedPart[] = [];

  const matFor = (name: string): THREE.Material => {
    switch (name) {
      case 'RimF':
      case 'RimB':
      case 'SpokesF':
      case 'SpokesB':
      case 'CrankArm':
        return pal.metalSilver;
      case 'RimInnerF':
      case 'RimInnerB':
      case 'BrakeCableF':
      case 'BrakeCableB':
      case 'BrakeDetailF':
      case 'BrakeDetailB':
        return pal.orangeAccent;
      case 'TireF':
      case 'TireB':
      case 'CockpitHandlebar':
      case 'Seat':
      case 'PedalL':
      case 'PedalR':
      case 'PedalGripL':
      case 'PedalGripR':
        return pal.rubber;
      default:
        return pal.darkMetal;
    }
  };

  for (const [name, raw] of rawMeshes) {
    if (name === 'Frame' || name === 'Cassette') continue;
    const g = raw.clone();
    const mat = matFor(name);
    if (
      name === 'CockpitStem' ||
      name === 'CockpitHandlebar' ||
      name === 'BrakeF' ||
      name === 'BrakePadsF' ||
      name === 'BrakeDetailF' ||
      name === 'BrakeCableF' ||
      name === 'FasteningF'
    ) {
      forkParts.push({ geometry: bakeGlbToPivot(g, FORK_PIVOT_WORLD, glbToBike), material: mat });
    } else if (name === 'TireF' || name === 'RimF' || name === 'RimInnerF' || name === 'SpokesF' || name === 'HubF') {
      frontWheelParts.push({
        geometry: bakeGlbToPivot(g, frontWheelWorld, glbToBike),
        material: mat,
        isSpoke: name === 'SpokesF',
      });
    } else if (name === 'TireB' || name === 'RimB' || name === 'RimInnerB' || name === 'SpokesB' || name === 'HubB') {
      rearWheelParts.push({
        geometry: bakeGlbToPivot(g, rearWheelPos, glbToBike),
        material: mat,
        isSpoke: name === 'SpokesB',
      });
    } else if (name === 'CrankArm' || name === 'ChainringsCover') {
      crankParts.push({ geometry: bakeGlbToPivot(g, crankPos, glbToBike), material: mat });
    } else if (name === 'PedalR' || name === 'PedalGripR') {
      pedalRParts.push({ geometry: bakeGlbToPivot(g, pedalRWorld, glbToBike), material: mat });
    } else if (name === 'PedalL' || name === 'PedalGripL') {
      pedalLParts.push({ geometry: bakeGlbToPivot(g, pedalLWorld, glbToBike), material: mat });
    } else {
      frameParts.push({ geometry: bakeGlbToPivot(g, ZERO_PIVOT, glbToBike), material: mat });
    }
  }

  // 11-Speed Rear Cassette
  const hubX = -1.425;
  const hubY = 0.882;
  const cogRadii = [0.23, 0.214, 0.198, 0.183, 0.168, 0.154, 0.140, 0.127, 0.114, 0.101, 0.088];
  const cogTeeth = [34, 30, 27, 24, 21, 19, 17, 15, 13, 12, 11];
  for (let i = 0; i < cogRadii.length; i++) {
    const z = 0.110 + i * 0.0096;
    const cog = createToothedDiscGeometry(cogRadii[i], Math.max(0.042, cogRadii[i] * 0.56), cogTeeth[i], 0.005);
    cog.translate(hubX, hubY, z);
    rearWheelParts.push({ geometry: bakeGlbToPivot(cog, rearWheelPos, glbToBike), material: pal.gsChrome });
    if (i < cogRadii.length - 1) {
      const spacer = new THREE.CylinderGeometry(0.056, 0.056, 0.005, 10);
      spacer.rotateX(Math.PI / 2);
      spacer.translate(hubX, hubY, z + 0.0048);
      rearWheelParts.push({ geometry: bakeGlbToPivot(spacer, rearWheelPos, glbToBike), material: pal.gsDark });
    }
  }
  const lockring = new THREE.CylinderGeometry(0.064, 0.064, 0.009, 14);
  lockring.rotateX(Math.PI / 2);
  lockring.translate(hubX, hubY, 0.214);
  rearWheelParts.push({ geometry: bakeGlbToPivot(lockring, rearWheelPos, glbToBike), material: pal.gsDark });

  // 2x Double Chainring + 4-Arm Spider
  const bbX = -0.104;
  const bbY = 0.890;
  const bigRing = createToothedDiscGeometry(0.278, 0.215, 52, 0.009);
  bigRing.translate(bbX, bbY, 0.172);
  const bigRingTeeth = createToothedDiscGeometry(0.281, 0.264, 52, 0.006);
  bigRingTeeth.translate(bbX, bbY, 0.172);
  const smallRing = createToothedDiscGeometry(0.202, 0.156, 36, 0.008);
  smallRing.translate(bbX, bbY, 0.128);
  crankParts.push(
    { geometry: bakeGlbToPivot(bigRing, crankPos, glbToBike), material: pal.gsDark },
    { geometry: bakeGlbToPivot(bigRingTeeth, crankPos, glbToBike), material: pal.gsChrome },
    { geometry: bakeGlbToPivot(smallRing, crankPos, glbToBike), material: pal.gsChrome }
  );
  for (const ang of [0.25, 1.82, 3.39, 4.96]) {
    const arm = new THREE.BoxGeometry(0.22, 0.056, 0.016);
    arm.translate(0.11, 0, 0);
    arm.rotateZ(ang);
    arm.translate(bbX, bbY, 0.194);
    const bolt = new THREE.CylinderGeometry(0.016, 0.016, 0.022, 8);
    bolt.rotateX(Math.PI / 2);
    bolt.translate(bbX + Math.cos(ang) * 0.205, bbY + Math.sin(ang) * 0.205, 0.190);
    crankParts.push(
      { geometry: bakeGlbToPivot(arm, crankPos, glbToBike), material: pal.gsDark },
      { geometry: bakeGlbToPivot(bolt, crankPos, glbToBike), material: pal.gsChrome }
    );
  }
  const bbCap = new THREE.CylinderGeometry(0.058, 0.058, 0.024, 14);
  bbCap.rotateX(Math.PI / 2);
  bbCap.translate(bbX, bbY, 0.205);
  crankParts.push({ geometry: bakeGlbToPivot(bbCap, crankPos, glbToBike), material: pal.gsDark });

  // Front Derailleur
  const fdClamp = new THREE.CylinderGeometry(0.068, 0.068, 0.045, 12);
  fdClamp.translate(-0.165, 1.26, 0.01);
  const fdBody = createCylBetween([-0.155, 1.26, 0.05], [-0.13, 1.24, 0.13], 0.034, 0.034, 8);
  const fdAccent = new THREE.BoxGeometry(0.075, 0.048, 0.024);
  fdAccent.translate(-0.13, 1.24, 0.145);
  const fdOuterPlate = new THREE.BoxGeometry(0.21, 0.072, 0.010);
  fdOuterPlate.rotateZ(-0.10);
  fdOuterPlate.translate(-0.105, 1.175, 0.184);
  const fdInnerPlate = new THREE.BoxGeometry(0.19, 0.066, 0.010);
  fdInnerPlate.rotateZ(-0.10);
  fdInnerPlate.translate(-0.105, 1.175, 0.122);
  const fdBridge = new THREE.BoxGeometry(0.016, 0.064, 0.072);
  fdBridge.translate(-0.008, 1.165, 0.153);
  frameParts.push(
    { geometry: bakeGlbToPivot(fdClamp, ZERO_PIVOT, glbToBike), material: pal.gsDark },
    { geometry: bakeGlbToPivot(fdBody, ZERO_PIVOT, glbToBike), material: pal.gsDark },
    { geometry: bakeGlbToPivot(fdAccent, ZERO_PIVOT, glbToBike), material: pal.gsChrome },
    { geometry: bakeGlbToPivot(fdOuterPlate, ZERO_PIVOT, glbToBike), material: pal.gsChrome },
    { geometry: bakeGlbToPivot(fdInnerPlate, ZERO_PIVOT, glbToBike), material: pal.gsChrome },
    { geometry: bakeGlbToPivot(fdBridge, ZERO_PIVOT, glbToBike), material: pal.gsDark }
  );

  // Rear Derailleur + Shift Cable + Lower Chain Bridge + Jockey Pulleys
  const { upperPos, lowerPos, upperParts, lowerParts } = addRearDerailleurAssembly(
    frameParts,
    pal,
    glbToBike,
    false
  );

  // STI Dual-Control Brifters & Cockpit Shift Cables
  for (const side of [-1, 1]) {
    const zHood = side * 0.645;
    const hood = new THREE.BoxGeometry(0.145, 0.095, 0.068);
    hood.rotateZ(-0.22);
    hood.translate(1.49, 2.34, zHood);
    const hoodHorn = new THREE.CylinderGeometry(0.032, 0.042, 0.085, 8);
    hoodHorn.rotateZ(-0.35);
    hoodHorn.translate(1.53, 2.39, zHood);
    const blade = new THREE.BoxGeometry(0.032, 0.165, 0.024);
    blade.rotateZ(-0.18);
    blade.translate(1.545, 2.24, zHood);
    const paddle = new THREE.BoxGeometry(0.024, 0.105, 0.018);
    paddle.rotateZ(-0.22);
    paddle.translate(1.525, 2.25, zHood - side * 0.018);
    const shiftCable = createTubePart(
      [
        [1.44, 2.31, side * 0.58],
        [1.30, 2.28, side * 0.40],
        [1.16, 2.18, side * 0.22],
        [1.06, 2.04, side * 0.08],
      ],
      0.011,
      14,
      6
    );
    forkParts.push(
      { geometry: bakeGlbToPivot(hood, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark },
      { geometry: bakeGlbToPivot(hoodHorn, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark },
      { geometry: bakeGlbToPivot(blade, FORK_PIVOT_WORLD, glbToBike), material: pal.gsChrome },
      { geometry: bakeGlbToPivot(paddle, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark },
      { geometry: bakeGlbToPivot(shiftCable, FORK_PIVOT_WORLD, glbToBike), material: pal.gsCable }
    );
  }

  return {
    spec,
    frameParts,
    forkParts,
    frontWheelParts,
    rearWheelParts,
    crankParts,
    pedalRParts,
    pedalLParts,
    jockeyUpperParts: upperParts,
    jockeyLowerParts: lowerParts,
    jockeyUpperPos: upperPos,
    jockeyLowerPos: lowerPos,
  };
}

function addRearDerailleurAssembly(
  frameParts: BakedPart[],
  pal: Palette,
  glbToBike: THREE.Matrix4,
  longCage: boolean
): {
  upperPos: THREE.Vector3;
  lowerPos: THREE.Vector3;
  upperParts: BakedPart[];
  lowerParts: BakedPart[];
} {
  const lowerX = longCage ? -1.29 : -1.33;
  const lowerY = longCage ? 0.38 : 0.47;

  const rdHanger = createCylBetween([-1.425, 0.882, 0.235], [-1.455, 0.77, 0.245], 0.026, 0.024, 8);
  const rdMountBolt = new THREE.CylinderGeometry(0.022, 0.022, 0.028, 10);
  rdMountBolt.rotateX(Math.PI / 2);
  rdMountBolt.translate(-1.455, 0.77, 0.252);
  const rdBody = createCylBetween([-1.455, 0.77, 0.245], [-1.485, 0.66, 0.205], longCage ? 0.046 : 0.040, 0.036, 8);
  const rdFaceplate = new THREE.BoxGeometry(0.072, 0.088, 0.016);
  rdFaceplate.rotateZ(0.28);
  rdFaceplate.translate(-1.475, 0.715, 0.238);
  const rdBarrel = new THREE.CylinderGeometry(0.016, 0.016, 0.055, 8);
  rdBarrel.rotateZ(Math.PI * 0.42);
  rdBarrel.translate(-1.535, 0.74, 0.235);
  const rdCageOuter = createCylBetween([-1.46, 0.64, 0.205], [lowerX, lowerY, 0.205], 0.024, 0.022, 8);
  const rdCageInner = createCylBetween([-1.46, 0.64, 0.145], [lowerX, lowerY, 0.145], 0.022, 0.020, 8);
  frameParts.push(
    { geometry: bakeGlbToPivot(rdHanger, ZERO_PIVOT, glbToBike), material: pal.gsDark },
    { geometry: bakeGlbToPivot(rdMountBolt, ZERO_PIVOT, glbToBike), material: pal.gsChrome },
    { geometry: bakeGlbToPivot(rdBody, ZERO_PIVOT, glbToBike), material: pal.gsDark },
    { geometry: bakeGlbToPivot(rdFaceplate, ZERO_PIVOT, glbToBike), material: pal.gsChrome },
    { geometry: bakeGlbToPivot(rdBarrel, ZERO_PIVOT, glbToBike), material: pal.gsDark },
    { geometry: bakeGlbToPivot(rdCageOuter, ZERO_PIVOT, glbToBike), material: pal.gsDark },
    { geometry: bakeGlbToPivot(rdCageInner, ZERO_PIVOT, glbToBike), material: pal.gsDark }
  );

  const rearShiftCable = createTubePart(
    [
      [-1.54, 0.74, 0.235],
      [-1.59, 0.83, 0.235],
      [-1.45, 0.90, 0.215],
      [-1.15, 0.89, 0.165],
      [-0.65, 0.87, 0.12],
      [-0.22, 0.86, 0.09],
    ],
    0.011,
    18,
    6
  );
  frameParts.push({ geometry: bakeGlbToPivot(rearShiftCable, ZERO_PIVOT, glbToBike), material: pal.gsCable });

  const rdChainTension = createTubePart(
    [
      [-1.10, 0.67, 0.175],
      [-1.22, 0.52, 0.175],
      [lowerX, lowerY - 0.04, 0.175],
      [-1.39, 0.51, 0.175],
      [-1.46, 0.64, 0.175],
      [-1.425, 0.72, 0.175],
    ],
    0.016,
    16,
    6
  );
  frameParts.push({ geometry: bakeGlbToPivot(rdChainTension, ZERO_PIVOT, glbToBike), material: pal.darkMetal });

  const upperPos = new THREE.Vector3(-1.46, 0.64, 0.175).applyMatrix4(glbToBike);
  const lowerPos = new THREE.Vector3(lowerX, lowerY, 0.175).applyMatrix4(glbToBike);

  const upperPulleyGeo = createToothedDiscGeometry(longCage ? 0.072 : 0.066, 0.018, 12, 0.014);
  upperPulleyGeo.translate(-1.46, 0.64, 0.175);
  const upperBoltGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.065, 8);
  upperBoltGeo.rotateX(Math.PI / 2);
  upperBoltGeo.translate(-1.46, 0.64, 0.175);

  const lowerPulleyGeo = createToothedDiscGeometry(longCage ? 0.084 : 0.076, 0.020, 14, 0.014);
  lowerPulleyGeo.translate(lowerX, lowerY, 0.175);
  const lowerBoltGeo = new THREE.CylinderGeometry(0.018, 0.018, 0.065, 8);
  lowerBoltGeo.rotateX(Math.PI / 2);
  lowerBoltGeo.translate(lowerX, lowerY, 0.175);

  return {
    upperPos,
    lowerPos,
    upperParts: [
      { geometry: bakeGlbToPivot(upperPulleyGeo, upperPos, glbToBike), material: pal.gsPulley },
      { geometry: bakeGlbToPivot(upperBoltGeo, upperPos, glbToBike), material: pal.gsChrome },
    ],
    lowerParts: [
      { geometry: bakeGlbToPivot(lowerPulleyGeo, lowerPos, glbToBike), material: pal.gsPulley },
      { geometry: bakeGlbToPivot(lowerBoltGeo, lowerPos, glbToBike), material: pal.gsChrome },
    ],
  };
}

// ============================================================================
// 2. FIXIE (Brakeless Track / Deep-Dish 80mm Aero + 3-Blade Tri-Spoke + Bullhorn)
// ============================================================================
function buildFixie(
  rawMeshes: Map<string, THREE.BufferGeometry>,
  rawMainFrame: THREE.BufferGeometry,
  rawFork: THREE.BufferGeometry,
  pal: Palette
): BikeModelTemplate {
  const glbToBike = makeGlbToBikeMatrix(0.46, 0.36, -0.04, -0.01);
  const rearWheelPos = new THREE.Vector3(0, 0.366, -0.666);
  const frontWheelLocalPos = new THREE.Vector3(0, 0.366, 0.252);
  const frontWheelWorld = new THREE.Vector3(0, 0.366, 0.692);
  const crankPos = new THREE.Vector3(0, 0.369, -0.058);
  const pedalROffset = new THREE.Vector3(-0.188, 0.1646, 0);
  const pedalLOffset = new THREE.Vector3(0.176, -0.1634, 0);
  const pedalRWorld = crankPos.clone().add(pedalROffset);
  const pedalLWorld = crankPos.clone().add(pedalLOffset);

  const spec: BikeRigSpec = {
    rearWheelPos,
    frontWheelLocalPos,
    crankPos,
    crankR: 0.164,
    pedalROffset,
    pedalLOffset,
    hipX: 0.155,
    hipY: 1.08,
    hipZ: -0.21,
    pelvisOffsetY: 0.02,
    torsoExtraTuck: 0.18,
    grips: [new THREE.Vector3(-0.22, 1.08, 0.10), new THREE.Vector3(0.22, 1.08, 0.10)],
    blurRadius: 0.32,
  };

  const frameParts: BakedPart[] = [
    {
      geometry: bakeGlbToPivot(rawMainFrame.clone(), ZERO_PIVOT, glbToBike),
      material: pal.fixiePlayerFrame,
      isFixieFrame: true,
    },
  ];
  const forkParts: BakedPart[] = [
    {
      geometry: bakeGlbToPivot(rawFork.clone(), FORK_PIVOT_WORLD, glbToBike),
      material: pal.fixiePlayerFrame,
      isFixieFrame: true,
    },
  ];
  const frontWheelParts: BakedPart[] = [];
  const rearWheelParts: BakedPart[] = [];
  const crankParts: BakedPart[] = [];
  const pedalRParts: BakedPart[] = [];
  const pedalLParts: BakedPart[] = [];

  const skip = new Set([
    'Frame',
    'BrakeF',
    'BrakeB',
    'BrakePadsF',
    'BrakePadsB',
    'BrakeDetailF',
    'BrakeDetailB',
    'BrakeCableF',
    'BrakeCableB',
    'CockpitStem',
    'CockpitHandlebar',
    'RimInnerF',
    'RimInnerB',
    'SpokesF',
    'SpokesB',
  ]);

  for (const [name, raw] of rawMeshes) {
    if (skip.has(name)) continue;
    const g = raw.clone();
    const isDark = name === 'Chain1' || name === 'Chain2' || name === 'ChainringsCover' || name === 'HubF' || name === 'HubB' || name === 'FasteningF' || name === 'FasteningB' || name === 'RimF' || name === 'RimB';
    const mat =
      name === 'CrankArm' || name === 'Cassette'
        ? pal.gsChrome
        : isDark
          ? pal.darkMetal
          : pal.rubber;

    if (name === 'FasteningF') {
      forkParts.push({ geometry: bakeGlbToPivot(g, FORK_PIVOT_WORLD, glbToBike), material: mat });
    } else if (name === 'TireF' || name === 'HubF' || name === 'RimF') {
      frontWheelParts.push({ geometry: bakeGlbToPivot(g, frontWheelWorld, glbToBike), material: mat });
    } else if (name === 'TireB' || name === 'HubB' || name === 'Cassette' || name === 'RimB') {
      rearWheelParts.push({ geometry: bakeGlbToPivot(g, rearWheelPos, glbToBike), material: mat });
    } else if (name === 'CrankArm' || name === 'ChainringsCover') {
      crankParts.push({ geometry: bakeGlbToPivot(g, crankPos, glbToBike), material: mat });
    } else if (name === 'PedalR' || name === 'PedalGripR') {
      pedalRParts.push({ geometry: bakeGlbToPivot(g, pedalRWorld, glbToBike), material: mat });
    } else if (name === 'PedalL' || name === 'PedalGripL') {
      pedalLParts.push({ geometry: bakeGlbToPivot(g, pedalLWorld, glbToBike), material: mat });
    } else {
      frameParts.push({ geometry: bakeGlbToPivot(g, ZERO_PIVOT, glbToBike), material: mat });
    }
  }

  // Deep-dish 80mm White Aero Rims + Carbon 3-Spoke Front & Bladed Rear Spokes
  const addDeepDishWheel = (parts: BakedPart[], cx: number, cy: number, pivot: THREE.Vector3, isFront: boolean): void => {
    const rimShape = new THREE.Shape();
    rimShape.absarc(0, 0, 0.818, 0, Math.PI * 2, false);
    const rimHole = new THREE.Path();
    rimHole.absarc(0, 0, 0.615, 0, Math.PI * 2, true);
    rimShape.holes.push(rimHole);
    const deepRim = new THREE.ExtrudeGeometry(rimShape, {
      depth: 0.134,
      bevelEnabled: false,
      curveSegments: 28,
    });
    deepRim.translate(cx, cy, 0.005 - 0.134 * 0.5);
    parts.push({ geometry: bakeGlbToPivot(deepRim, pivot, glbToBike), material: pal.fixieWhiteRim });

    if (isFront) {
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.BoxGeometry(0.145, 0.66, 0.045);
        blade.translate(0, 0.33, 0);
        blade.rotateZ((b * Math.PI * 2) / 3);
        blade.translate(cx, cy, 0.005);
        parts.push({ geometry: bakeGlbToPivot(blade, pivot, glbToBike), material: pal.fixieCarbonBlade });
      }
    } else {
      for (let s = 0; s < 6; s++) {
        const spoke = new THREE.BoxGeometry(0.022, 1.32, 0.018);
        spoke.rotateZ((s * Math.PI) / 6);
        spoke.translate(cx, cy, 0.005);
        parts.push({ geometry: bakeGlbToPivot(spoke, pivot, glbToBike), material: pal.metalSilver, isSpoke: true });
      }
      const lockring = new THREE.CylinderGeometry(0.068, 0.068, 0.014, 12);
      lockring.rotateX(Math.PI / 2);
      lockring.translate(-1.405, 0.882, 0.195);
      parts.push({ geometry: bakeGlbToPivot(lockring, pivot, glbToBike), material: pal.gsDark });
    }
  };
  addDeepDishWheel(frontWheelParts, 1.529, 0.88, frontWheelWorld, true);
  addDeepDishWheel(rearWheelParts, -1.423, 0.88, rearWheelPos, false);

  // Track Ahead Stem + Pursuit Bullhorn Handlebar
  const spacers = new THREE.CylinderGeometry(0.052, 0.052, 0.09, 10);
  spacers.rotateZ(0.28);
  spacers.translate(1.045, 2.34, 0.005);
  const stem = createCylBetween([1.03, 2.38, 0.005], [1.24, 2.43, 0.005], 0.046, 0.046, 10);
  const clamp = new THREE.CylinderGeometry(0.052, 0.052, 0.13, 10);
  clamp.rotateX(Math.PI / 2);
  clamp.translate(1.24, 2.43, 0.005);
  forkParts.push(
    { geometry: bakeGlbToPivot(spacers, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark },
    { geometry: bakeGlbToPivot(stem, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark },
    { geometry: bakeGlbToPivot(clamp, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark }
  );

  for (const side of [-1, 1]) {
    const bullhorn = createTubePart(
      [
        [1.24, 2.43, 0.005],
        [1.24, 2.43, side * 0.44],
        [1.27, 2.42, side * 0.59],
        [1.46, 2.41, side * 0.61],
        [1.56, 2.47, side * 0.61],
      ],
      0.036,
      16,
      8
    );
    const gripSleeve = createTubePart(
      [
        [1.36, 2.41, side * 0.605],
        [1.48, 2.42, side * 0.61],
        [1.56, 2.47, side * 0.61],
      ],
      0.043,
      8,
      8
    );
    const barEnd = new THREE.CylinderGeometry(0.045, 0.045, 0.025, 8);
    barEnd.rotateZ(-0.45);
    barEnd.translate(1.57, 2.48, side * 0.61);
    forkParts.push(
      { geometry: bakeGlbToPivot(bullhorn, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark },
      { geometry: bakeGlbToPivot(gripSleeve, FORK_PIVOT_WORLD, glbToBike), material: pal.rubber },
      { geometry: bakeGlbToPivot(barEnd, FORK_PIVOT_WORLD, glbToBike), material: pal.gsChrome }
    );
  }

  // Solid Track Aero 49T Chainring
  const bbX = -0.104;
  const bbY = 0.890;
  const trackRing = createToothedDiscGeometry(0.270, 0.085, 49, 0.011);
  trackRing.translate(bbX, bbY, 0.168);
  crankParts.push({ geometry: bakeGlbToPivot(trackRing, crankPos, glbToBike), material: pal.gsDark });
  for (let b = 0; b < 5; b++) {
    const ang = (b * Math.PI * 2) / 5;
    const bolt = new THREE.CylinderGeometry(0.018, 0.018, 0.024, 8);
    bolt.rotateX(Math.PI / 2);
    bolt.translate(bbX + Math.cos(ang) * 0.175, bbY + Math.sin(ang) * 0.175, 0.172);
    crankParts.push({ geometry: bakeGlbToPivot(bolt, crankPos, glbToBike), material: pal.gsChrome });
  }

  // Fixed-Gear Canvas Foot-Retention Straps on Pedals
  const addFootStrap = (parts: BakedPart[], px: number, py: number, pz: number, pivot: THREE.Vector3): void => {
    const strapArch = new THREE.BoxGeometry(0.18, 0.095, 0.23);
    strapArch.translate(px, py + 0.045, pz);
    const buckle = new THREE.BoxGeometry(0.06, 0.022, 0.24);
    buckle.translate(px, py + 0.092, pz);
    parts.push(
      { geometry: bakeGlbToPivot(strapArch, pivot, glbToBike), material: pal.fixieStrap },
      { geometry: bakeGlbToPivot(buckle, pivot, glbToBike), material: pal.gsChrome }
    );
  };
  addFootStrap(pedalRParts, -0.104, 1.247, 0.522, pedalRWorld);
  addFootStrap(pedalLParts, -0.104, 0.534, -0.490, pedalLWorld);

  return {
    spec,
    frameParts,
    forkParts,
    frontWheelParts,
    rearWheelParts,
    crankParts,
    pedalRParts,
    pedalLParts,
  };
}

// ============================================================================
// 3. SELI (Realistic 20" Folding Bike: CNC Hinge, Mudguards, Rack, 9-Speed)
// ============================================================================
function buildSeli(rawMeshes: Map<string, THREE.BufferGeometry>, pal: Palette): BikeModelTemplate {
  const rearWheelPos = new THREE.Vector3(0, 0.27, -0.65);
  const frontWheelLocalPos = new THREE.Vector3(0, 0.27, 0.23);
  const crankPos = new THREE.Vector3(0, 0.355, -0.058);
  const pedalROffset = new THREE.Vector3(-0.176, 0.160, 0);
  const pedalLOffset = new THREE.Vector3(0.173, -0.159, 0);

  const spec: BikeRigSpec = {
    rearWheelPos,
    frontWheelLocalPos,
    crankPos,
    crankR: 0.160,
    pedalROffset,
    pedalLOffset,
    hipX: 0.150,
    hipY: 1.03,
    hipZ: -0.21,
    pelvisOffsetY: 0.02,
    torsoExtraTuck: 0.04,
    grips: [new THREE.Vector3(-0.24, 1.10, 0.05), new THREE.Vector3(0.24, 1.10, 0.05)],
    blurRadius: 0.22,
  };

  const frameParts: BakedPart[] = [];
  const forkParts: BakedPart[] = [];
  const frontWheelParts: BakedPart[] = [];
  const rearWheelParts: BakedPart[] = [];
  const crankParts: BakedPart[] = [];
  const pedalRParts: BakedPart[] = [];
  const pedalLParts: BakedPart[] = [];

  // Reuse GLB 20" wheels (0.65x roadbike)
  const wheelMat = new THREE.Matrix4()
    .makeRotationY(-Math.PI / 2)
    .multiply(new THREE.Matrix4().makeScale(0.299, 0.299, 0.26));

  const addScaledGlbWheelPart = (
    name: string,
    cx: number,
    cy: number,
    cz: number,
    target: BakedPart[],
    mat: THREE.Material,
    isSpoke = false
  ): void => {
    const raw = rawMeshes.get(name);
    if (!raw) return;
    const g = raw.clone();
    g.translate(-cx, -cy, -cz);
    g.applyMatrix4(wheelMat);
    g.computeBoundingSphere();
    target.push({ geometry: g, material: mat, isSpoke });
  };

  for (const [nm, m, spk] of [
    ['TireF', pal.rubber, false],
    ['RimF', pal.metalSilver, false],
    ['RimInnerF', pal.seliGumWall, false],
    ['SpokesF', pal.metalSilver, true],
    ['HubF', pal.darkMetal, false],
  ] as [string, THREE.Material, boolean][]) {
    addScaledGlbWheelPart(nm, 1.529, 0.88, 0.005, frontWheelParts, m, spk);
  }
  for (const [nm, m, spk] of [
    ['TireB', pal.rubber, false],
    ['RimB', pal.metalSilver, false],
    ['RimInnerB', pal.seliGumWall, false],
    ['SpokesB', pal.metalSilver, true],
    ['HubB', pal.darkMetal, false],
  ] as [string, THREE.Material, boolean][]) {
    addScaledGlbWheelPart(nm, -1.423, 0.88, 0.005, rearWheelParts, m, spk);
  }

  // Reuse GLB Seat
  const rawSeat = rawMeshes.get('Seat');
  if (rawSeat) {
    const sg = rawSeat.clone();
    sg.translate(0.406, -2.381, 0);
    sg.applyMatrix4(new THREE.Matrix4().makeRotationY(-Math.PI / 2).multiply(new THREE.Matrix4().makeScale(0.44, 0.44, 0.35)));
    sg.translate(0, 0.99, -0.22);
    sg.computeBoundingSphere();
    frameParts.push({ geometry: sg, material: pal.rubber });
  }

  // Reuse GLB CrankArm, ChainringsCover, PedalL/R
  const crankScale = new THREE.Matrix4().makeRotationY(-Math.PI / 2).multiply(new THREE.Matrix4().makeScale(0.448, 0.448, 0.345));
  for (const [nm, mat] of [['CrankArm', pal.metalSilver], ['ChainringsCover', pal.darkMetal]] as [string, THREE.Material][]) {
    const raw = rawMeshes.get(nm);
    if (!raw) continue;
    const g = raw.clone();
    g.translate(0.104, -0.890, -0.013);
    g.applyMatrix4(crankScale);
    g.computeBoundingSphere();
    crankParts.push({ geometry: g, material: mat });
  }
  for (const [nm, off, target] of [
    ['PedalR', pedalROffset, pedalRParts],
    ['PedalGripR', pedalROffset, pedalRParts],
    ['PedalL', pedalLOffset, pedalLParts],
    ['PedalGripL', pedalLOffset, pedalLParts],
  ] as [string, THREE.Vector3, BakedPart[]][]) {
    const raw = rawMeshes.get(nm);
    if (!raw) continue;
    const g = raw.clone();
    g.translate(0.104, -0.890, -0.013);
    g.applyMatrix4(crankScale);
    bakeBikeSpaceToPivot(g, off);
    target.push({ geometry: g, material: pal.rubber });
  }

  // Reuse GLB BrakeF & BrakeB at 20" wheel crowns
  const brakeScale = new THREE.Matrix4().makeRotationY(-Math.PI / 2).multiply(new THREE.Matrix4().makeScale(0.36, 0.36, 0.30));
  const rawBrakeF = rawMeshes.get('BrakeF');
  if (rawBrakeF) {
    const bf = rawBrakeF.clone();
    bf.translate(-1.31, -1.70, 0);
    bf.applyMatrix4(brakeScale);
    bf.translate(0, 0.52, 0.20);
    forkParts.push({ geometry: bakeBikeSpaceToPivot(bf, ZERO_PIVOT), material: pal.darkMetal });
  }
  const rawBrakeB = rawMeshes.get('BrakeB');
  if (rawBrakeB) {
    const bb = rawBrakeB.clone();
    bb.translate(0.88, -1.66, 0);
    bb.applyMatrix4(brakeScale);
    bb.translate(0, 0.47, -0.57);
    frameParts.push({ geometry: bakeBikeSpaceToPivot(bb, ZERO_PIVOT), material: pal.darkMetal });
  }

  // Sculpted Folding Main Beam + CNC Folding Hinge + Rear Triangle + Seatpost
  const mainBeam = createTubePart(
    [
      [0, 0.36, -0.06],
      [0, 0.44, 0.08],
      [0, 0.50, 0.24],
      [0, 0.58, 0.43],
    ],
    0.042,
    14,
    10
  );
  const hingeBlock = new THREE.BoxGeometry(0.095, 0.095, 0.09);
  hingeBlock.translate(0, 0.48, 0.18);
  const hingeLever = new THREE.BoxGeometry(0.025, 0.085, 0.025);
  hingeLever.rotateZ(-0.2);
  hingeLever.translate(0.055, 0.50, 0.18);
  const headTube = createCylBetween([0, 0.48, 0.45], [0, 0.65, 0.41], 0.034, 0.034, 10);
  const seatTube = createCylBetween([0, 0.355, -0.058], [0, 0.66, -0.14], 0.032, 0.032, 10);
  const seatCollar = new THREE.CylinderGeometry(0.038, 0.038, 0.032, 10);
  seatCollar.rotateX(0.25);
  seatCollar.translate(0, 0.66, -0.14);
  const seatpost = createCylBetween([0, 0.65, -0.14], [0, 0.98, -0.22], 0.024, 0.024, 10);

  frameParts.push(
    { geometry: mainBeam, material: pal.seliTeal },
    { geometry: hingeBlock, material: pal.metalSilver },
    { geometry: hingeLever, material: pal.darkMetal },
    { geometry: headTube, material: pal.seliTeal },
    { geometry: seatTube, material: pal.seliTeal },
    { geometry: seatCollar, material: pal.darkMetal },
    { geometry: seatpost, material: pal.metalSilver }
  );

  // Paired Chainstays & Seatstays
  for (const s of [-1, 1]) {
    const cs = createCylBetween([s * 0.058, 0.27, -0.65], [s * 0.036, 0.355, -0.058], 0.018, 0.022, 8);
    const ss = createCylBetween([s * 0.058, 0.27, -0.65], [s * 0.024, 0.56, -0.12], 0.015, 0.017, 8);
    frameParts.push({ geometry: cs, material: pal.seliTeal }, { geometry: ss, material: pal.seliTeal });
  }

  // Mudguards & Tubular Rear Cargo Rack + EZ-Roller Wheels
  const rearFender = new THREE.TorusGeometry(0.282, 0.016, 6, 22, Math.PI * 0.82);
  rearFender.rotateY(Math.PI / 2);
  rearFender.rotateX(-0.08);
  rearFender.scale(1.65, 1, 1);
  rearFender.translate(0, 0.27, -0.65);
  const frontFender = new THREE.TorusGeometry(0.282, 0.016, 6, 22, Math.PI * 0.72);
  frontFender.rotateY(Math.PI / 2);
  frontFender.rotateX(-0.18);
  frontFender.scale(1.65, 1, 1);
  frontFender.translate(0, 0.27, 0.23);
  frameParts.push({ geometry: rearFender, material: pal.darkMetal });
  forkParts.push({ geometry: frontFender, material: pal.darkMetal });

  for (const s of [-1, 1]) {
    const rackTop = createCylBetween([s * 0.065, 0.57, -0.82], [s * 0.065, 0.57, -0.38], 0.012, 0.012, 6);
    const rackStay = createCylBetween([s * 0.065, 0.57, -0.78], [s * 0.060, 0.28, -0.65], 0.010, 0.010, 6);
    const ezWheel = new THREE.CylinderGeometry(0.028, 0.028, 0.016, 10);
    ezWheel.rotateZ(Math.PI / 2);
    ezWheel.translate(s * 0.078, 0.56, -0.80);
    frameParts.push(
      { geometry: rackTop, material: pal.metalSilver },
      { geometry: rackStay, material: pal.metalSilver },
      { geometry: ezWheel, material: pal.rubber }
    );
  }
  const rackCross1 = createCylBetween([-0.065, 0.57, -0.82], [0.065, 0.57, -0.82], 0.012, 0.012, 6);
  const rackCross2 = createCylBetween([-0.065, 0.57, -0.42], [0.065, 0.57, -0.42], 0.012, 0.012, 6);
  frameParts.push({ geometry: rackCross1, material: pal.metalSilver }, { geometry: rackCross2, material: pal.metalSilver });

  // 20" Fork Blades + Tall Folding Handlepost + Commuter Bar + Brake Levers + Shifter + Bell
  for (const s of [-1, 1]) {
    const blade = createCylBetween([s * 0.055, 0.27, 0.23], [s * 0.026, 0.53, 0.03], 0.018, 0.022, 8);
    forkParts.push({ geometry: blade, material: pal.seliTeal });
  }
  const handlepost = createCylBetween([0, 0.55, 0.01], [0, 1.09, 0.04], 0.024, 0.026, 10);
  const stemHinge = new THREE.BoxGeometry(0.072, 0.065, 0.072);
  stemHinge.translate(0, 0.67, 0.018);
  const riserBar = createTubePart(
    [
      [-0.27, 1.10, 0.05],
      [-0.12, 1.09, 0.04],
      [0, 1.09, 0.04],
      [0.12, 1.09, 0.04],
      [0.27, 1.10, 0.05],
    ],
    0.018,
    12,
    8
  );
  const bell = new THREE.SphereGeometry(0.024, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6);
  bell.translate(-0.14, 1.12, 0.04);
  const triggerShifter = new THREE.BoxGeometry(0.032, 0.028, 0.038);
  triggerShifter.translate(-0.17, 1.08, 0.06);
  forkParts.push(
    { geometry: handlepost, material: pal.metalSilver },
    { geometry: stemHinge, material: pal.darkMetal },
    { geometry: riserBar, material: pal.darkMetal },
    { geometry: bell, material: pal.seliBrass },
    { geometry: triggerShifter, material: pal.gsDark }
  );
  for (const s of [-1, 1]) {
    const grip = new THREE.CylinderGeometry(0.023, 0.023, 0.11, 8);
    grip.rotateZ(Math.PI / 2);
    grip.translate(s * 0.22, 1.10, 0.05);
    const lever = new THREE.BoxGeometry(0.075, 0.014, 0.026);
    lever.rotateY(s * 0.25);
    lever.translate(s * 0.17, 1.085, 0.085);
    const cable = createTubePart(
      [
        [s * 0.14, 1.08, 0.08],
        [s * 0.06, 0.95, 0.07],
        [s * 0.03, 0.68, 0.05],
      ],
      0.006,
      8,
      6
    );
    forkParts.push(
      { geometry: grip, material: pal.rubber },
      { geometry: lever, material: pal.metalSilver },
      { geometry: cable, material: pal.gsCable }
    );
  }

  // Seli Compact 9-Speed Drivetrain (53T Chainring + Chainguard + 9s Cassette + Short-Cage RD + Chain)
  const seliRing = createToothedDiscGeometry(0.118, 0.088, 53, 0.005);
  seliRing.rotateY(Math.PI / 2);
  seliRing.translate(-0.062, 0, 0);
  const chainguard = new THREE.CylinderGeometry(0.125, 0.125, 0.004, 20, 1, true);
  chainguard.rotateZ(Math.PI / 2);
  chainguard.translate(-0.070, 0, 0);
  crankParts.push({ geometry: seliRing, material: pal.gsDark }, { geometry: chainguard, material: pal.metalSilver });

  for (let i = 0; i < 9; i++) {
    const cogR = 0.068 - i * 0.0042;
    const cog = createToothedDiscGeometry(cogR, Math.max(0.020, cogR * 0.55), 32 - i * 2, 0.003);
    cog.rotateY(Math.PI / 2);
    cog.translate(-0.044 - i * 0.004, 0, 0);
    rearWheelParts.push({ geometry: cog, material: pal.gsChrome });
  }

  // Short-Cage RD & Chain
  const seliUpperPos = new THREE.Vector3(-0.064, 0.19, -0.665);
  const seliLowerPos = new THREE.Vector3(-0.064, 0.125, -0.625);
  const rdBody = createCylBetween([-0.076, 0.27, -0.65], [-0.072, 0.20, -0.67], 0.015, 0.014, 8);
  const rdCage = createCylBetween([-0.074, 0.19, -0.665], [-0.074, 0.125, -0.625], 0.011, 0.010, 6);
  const chainUpper = createTubePart(
    [
      [-0.064, 0.47, -0.058],
      [-0.064, 0.32, -0.65],
    ],
    0.007,
    6,
    5
  );
  const chainLower = createTubePart(
    [
      [-0.064, 0.24, -0.058],
      [-0.064, 0.12, -0.625],
      [-0.064, 0.19, -0.665],
      [-0.064, 0.23, -0.65],
    ],
    0.007,
    10,
    5
  );
  frameParts.push(
    { geometry: rdBody, material: pal.gsDark },
    { geometry: rdCage, material: pal.gsDark },
    { geometry: chainUpper, material: pal.darkMetal },
    { geometry: chainLower, material: pal.darkMetal }
  );

  const uPulley = createToothedDiscGeometry(0.024, 0.007, 11, 0.006);
  uPulley.rotateY(Math.PI / 2);
  const lPulley = createToothedDiscGeometry(0.026, 0.007, 12, 0.006);
  lPulley.rotateY(Math.PI / 2);

  return {
    spec,
    frameParts,
    forkParts,
    frontWheelParts,
    rearWheelParts,
    crankParts,
    pedalRParts,
    pedalLParts,
    jockeyUpperParts: [{ geometry: uPulley, material: pal.gsPulley }],
    jockeyLowerParts: [{ geometry: lPulley, material: pal.gsPulley }],
    jockeyUpperPos: seliUpperPos,
    jockeyLowerPos: seliLowerPos,
  };
}

// ============================================================================
// 4. GRAVEL (1x12 Mullet + Hydraulic Disc Brakes + Tanwall + Flared Bar + Bags)
// ============================================================================
function buildGravel(
  rawMeshes: Map<string, THREE.BufferGeometry>,
  rawMainFrame: THREE.BufferGeometry,
  rawFork: THREE.BufferGeometry,
  pal: Palette
): BikeModelTemplate {
  const glbToBike = makeGlbToBikeMatrix(0.465, 0.40, -0.035, -0.01);
  const rearWheelPos = new THREE.Vector3(0, 0.375, -0.673);
  const frontWheelLocalPos = new THREE.Vector3(0, 0.375, 0.260);
  const frontWheelWorld = new THREE.Vector3(0, 0.375, 0.700);
  const crankPos = new THREE.Vector3(0, 0.379, -0.058);
  const pedalROffset = new THREE.Vector3(-0.209, 0.1664, 0);
  const pedalLOffset = new THREE.Vector3(0.196, -0.1652, 0);
  const pedalRWorld = crankPos.clone().add(pedalROffset);
  const pedalLWorld = crankPos.clone().add(pedalLOffset);

  const spec: BikeRigSpec = {
    rearWheelPos,
    frontWheelLocalPos,
    crankPos,
    crankR: 0.166,
    pedalROffset,
    pedalLOffset,
    hipX: 0.165,
    hipY: 1.09,
    hipZ: -0.21,
    pelvisOffsetY: 0.02,
    torsoExtraTuck: 0.15,
    grips: [new THREE.Vector3(-0.26, 1.08, 0.09), new THREE.Vector3(0.26, 1.08, 0.09)],
    blurRadius: 0.36,
  };

  const frameParts: BakedPart[] = [
    { geometry: bakeGlbToPivot(rawMainFrame.clone(), ZERO_PIVOT, glbToBike), material: pal.gravelOlive },
  ];
  const forkParts: BakedPart[] = [
    { geometry: bakeGlbToPivot(rawFork.clone(), FORK_PIVOT_WORLD, glbToBike), material: pal.gravelTerracotta },
  ];
  const frontWheelParts: BakedPart[] = [];
  const rearWheelParts: BakedPart[] = [];
  const crankParts: BakedPart[] = [];
  const pedalRParts: BakedPart[] = [];
  const pedalLParts: BakedPart[] = [];

  const skip = new Set([
    'Frame',
    'BrakeF',
    'BrakeB',
    'BrakePadsF',
    'BrakePadsB',
    'BrakeDetailF',
    'BrakeDetailB',
    'BrakeCableF',
    'BrakeCableB',
    'Cassette',
    'CockpitStem',
    'CockpitHandlebar',
  ]);

  const widenWheelRing = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    g.translate(0, 0, -0.005);
    g.scale(1, 1, 1.15);
    g.translate(0, 0, 0.005);
    return g;
  };

  for (const [name, raw] of rawMeshes) {
    if (skip.has(name)) continue;
    const g = raw.clone();
    if (name === 'TireF' || name === 'RimF' || name === 'RimInnerF') {
      const mat =
        name === 'TireF'
          ? pal.rubber
          : name === 'RimF'
            ? pal.gravelTanWall
            : pal.gravelSlateRim;
      frontWheelParts.push({ geometry: bakeGlbToPivot(widenWheelRing(g), frontWheelWorld, glbToBike), material: mat });
    } else if (name === 'TireB' || name === 'RimB' || name === 'RimInnerB') {
      const mat =
        name === 'TireB'
          ? pal.rubber
          : name === 'RimB'
            ? pal.gravelTanWall
            : pal.gravelSlateRim;
      rearWheelParts.push({ geometry: bakeGlbToPivot(widenWheelRing(g), rearWheelPos, glbToBike), material: mat });
    } else if (name === 'SpokesF' || name === 'HubF') {
      const mat = name === 'SpokesF' ? pal.gravelSlateRim : pal.darkMetal;
      frontWheelParts.push({
        geometry: bakeGlbToPivot(g, frontWheelWorld, glbToBike),
        material: mat,
        isSpoke: name === 'SpokesF',
      });
    } else if (name === 'SpokesB' || name === 'HubB') {
      const mat = name === 'SpokesB' ? pal.gravelSlateRim : pal.darkMetal;
      rearWheelParts.push({
        geometry: bakeGlbToPivot(g, rearWheelPos, glbToBike),
        material: mat,
        isSpoke: name === 'SpokesB',
      });
    } else if (name === 'FasteningF') {
      forkParts.push({ geometry: bakeGlbToPivot(g, FORK_PIVOT_WORLD, glbToBike), material: pal.darkMetal });
    } else if (name === 'CrankArm' || name === 'ChainringsCover') {
      crankParts.push({
        geometry: bakeGlbToPivot(g, crankPos, glbToBike),
        material: name === 'CrankArm' ? pal.gsDark : pal.darkMetal,
      });
    } else if (name === 'PedalR' || name === 'PedalGripR') {
      pedalRParts.push({ geometry: bakeGlbToPivot(g, pedalRWorld, glbToBike), material: pal.rubber });
    } else if (name === 'PedalL' || name === 'PedalGripL') {
      pedalLParts.push({ geometry: bakeGlbToPivot(g, pedalLWorld, glbToBike), material: pal.rubber });
    } else {
      const mat = name === 'Seat' ? pal.gravelLeather : pal.darkMetal;
      frameParts.push({ geometry: bakeGlbToPivot(g, ZERO_PIVOT, glbToBike), material: mat });
    }
  }

  // 160mm Hydraulic Disc Rotors (left/non-drive side z = -0.175 in GLB)
  const addGravelWheelExtras = (parts: BakedPart[], cx: number, cy: number, pivot: THREE.Vector3): void => {
    const rotor = createToothedDiscGeometry(0.228, 0.135, 24, 0.010);
    rotor.translate(cx, cy, -0.175);
    const rotorSpider = new THREE.CylinderGeometry(0.145, 0.145, 0.012, 6);
    rotorSpider.rotateX(Math.PI / 2);
    rotorSpider.translate(cx, cy, -0.175);
    parts.push(
      { geometry: bakeGlbToPivot(rotor, pivot, glbToBike), material: pal.gsChrome },
      { geometry: bakeGlbToPivot(rotorSpider, pivot, glbToBike), material: pal.gsDark }
    );
  };
  addGravelWheelExtras(frontWheelParts, 1.529, 0.88, frontWheelWorld);
  addGravelWheelExtras(rearWheelParts, -1.423, 0.88, rearWheelPos);

  // Flat-Mount Hydraulic Disc Brake Calipers
  const frontCaliper = new THREE.BoxGeometry(0.13, 0.16, 0.07);
  frontCaliper.rotateZ(0.3);
  frontCaliper.translate(1.37, 1.07, -0.175);
  forkParts.push({ geometry: bakeGlbToPivot(frontCaliper, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark });

  const rearCaliper = new THREE.BoxGeometry(0.14, 0.11, 0.07);
  rearCaliper.translate(-1.26, 0.99, -0.175);
  frameParts.push({ geometry: bakeGlbToPivot(rearCaliper, ZERO_PIVOT, glbToBike), material: pal.gsDark });

  // 1x12 Wide-Range Climbing Cassette (10-50T)
  const hubX = -1.425;
  const hubY = 0.882;
  const gCogs = [0.285, 0.255, 0.230, 0.208, 0.188, 0.170, 0.153, 0.137, 0.122, 0.109, 0.097, 0.085];
  const gTeeth = [50, 42, 36, 32, 28, 24, 21, 18, 16, 14, 12, 10];
  for (let i = 0; i < gCogs.length; i++) {
    const z = 0.105 + i * 0.0088;
    const cog = createToothedDiscGeometry(gCogs[i], Math.max(0.040, gCogs[i] * 0.56), gTeeth[i], 0.005);
    cog.translate(hubX, hubY, z);
    rearWheelParts.push({
      geometry: bakeGlbToPivot(cog, rearWheelPos, glbToBike),
      material: i === 0 ? pal.gsDark : pal.gsChrome,
    });
  }
  const gLock = new THREE.CylinderGeometry(0.062, 0.062, 0.009, 12);
  gLock.rotateX(Math.PI / 2);
  gLock.translate(hubX, hubY, 0.212);
  rearWheelParts.push({ geometry: bakeGlbToPivot(gLock, rearWheelPos, glbToBike), material: pal.gravelTerracotta });

  // 1x 42T Narrow-Wide Chainring + 4-Arm Spider
  const bbX = -0.104;
  const bbY = 0.890;
  const ring1x = createToothedDiscGeometry(0.242, 0.178, 42, 0.010);
  ring1x.translate(bbX, bbY, 0.165);
  crankParts.push({ geometry: bakeGlbToPivot(ring1x, crankPos, glbToBike), material: pal.gsDark });
  for (const ang of [0.25, 1.82, 3.39, 4.96]) {
    const arm = new THREE.BoxGeometry(0.19, 0.056, 0.016);
    arm.translate(0.095, 0, 0);
    arm.rotateZ(ang);
    arm.translate(bbX, bbY, 0.188);
    crankParts.push({ geometry: bakeGlbToPivot(arm, crankPos, glbToBike), material: pal.gsDark });
  }

  // Long-Cage Clutch RD
  const { upperPos, lowerPos, upperParts, lowerParts } = addRearDerailleurAssembly(
    frameParts,
    pal,
    glbToBike,
    true
  );

  // Flared 18deg Gravel Dropbar + Stem + GRX Hoods + Handlebar Roll Bag
  const gStem = createCylBetween([1.03, 2.38, 0.005], [1.24, 2.43, 0.005], 0.048, 0.048, 10);
  forkParts.push({ geometry: bakeGlbToPivot(gStem, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark });

  for (const side of [-1, 1]) {
    const flaredBar = createTubePart(
      [
        [1.24, 2.43, 0.005],
        [1.25, 2.42, side * 0.56],
        [1.46, 2.38, side * 0.65],
        [1.54, 2.22, side * 0.72],
        [1.46, 2.04, side * 0.76],
        [1.22, 2.02, side * 0.78],
      ],
      0.038,
      20,
      8
    );
    const hood = new THREE.BoxGeometry(0.15, 0.10, 0.072);
    hood.rotateZ(-0.22);
    hood.translate(1.48, 2.38, side * 0.65);
    const blade = new THREE.BoxGeometry(0.034, 0.17, 0.026);
    blade.rotateZ(-0.18);
    blade.translate(1.54, 2.27, side * 0.68);
    const hose = createTubePart(
      [
        [1.43, 2.34, side * 0.58],
        [1.28, 2.30, side * 0.38],
        [1.14, 2.18, side * 0.20],
        [1.06, 2.04, side * 0.08],
      ],
      0.012,
      12,
      6
    );
    forkParts.push(
      { geometry: bakeGlbToPivot(flaredBar, FORK_PIVOT_WORLD, glbToBike), material: pal.rubber },
      { geometry: bakeGlbToPivot(hood, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark },
      { geometry: bakeGlbToPivot(blade, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark },
      { geometry: bakeGlbToPivot(hose, FORK_PIVOT_WORLD, glbToBike), material: pal.gsCable }
    );
  }

  const rollBag = new THREE.CylinderGeometry(0.165, 0.165, 0.92, 12);
  rollBag.rotateX(Math.PI / 2);
  rollBag.translate(1.42, 2.22, 0.005);
  forkParts.push({ geometry: bakeGlbToPivot(rollBag, FORK_PIVOT_WORLD, glbToBike), material: pal.gravelBag });

  // Bikepacking Half-Frame Triangle Bag + Terracotta Bidon + Saddle Bag
  const frameBag = new THREE.BoxGeometry(0.96, 0.36, 0.14);
  frameBag.rotateZ(0.08);
  frameBag.translate(0.24, 1.94, 0.005);
  const bidon = new THREE.CylinderGeometry(0.082, 0.076, 0.38, 10);
  bidon.rotateZ(-0.72);
  bidon.translate(0.32, 1.44, 0.005);
  const saddleBag = new THREE.BoxGeometry(0.36, 0.16, 0.22);
  saddleBag.rotateZ(0.22);
  saddleBag.translate(-0.78, 2.18, 0.005);
  frameParts.push(
    { geometry: bakeGlbToPivot(frameBag, ZERO_PIVOT, glbToBike), material: pal.gravelBag },
    { geometry: bakeGlbToPivot(bidon, ZERO_PIVOT, glbToBike), material: pal.gravelTerracotta },
    { geometry: bakeGlbToPivot(saddleBag, ZERO_PIVOT, glbToBike), material: pal.gravelBag }
  );

  return {
    spec,
    frameParts,
    forkParts,
    frontWheelParts,
    rearWheelParts,
    crankParts,
    pedalRParts,
    pedalLParts,
    jockeyUpperParts: upperParts,
    jockeyLowerParts: lowerParts,
    jockeyUpperPos: upperPos,
    jockeyLowerPos: lowerPos,
  };
}

// ============================================================================
// 5. MTB (29" Full-Suspension: Kashima Fork, Coil Shock, 203mm Discs, 1x12 Eagle)
// ============================================================================
function buildMtb(
  rawMeshes: Map<string, THREE.BufferGeometry>,
  rawMainFrame: THREE.BufferGeometry,
  pal: Palette
): BikeModelTemplate {
  const glbToBike = makeGlbToBikeMatrix(0.475, 0.44, -0.041, -0.01);
  const rearWheelPos = new THREE.Vector3(0, 0.377, -0.686);
  const frontWheelLocalPos = new THREE.Vector3(0, 0.377, 0.276);
  const frontWheelWorld = new THREE.Vector3(0, 0.377, 0.716);
  const crankPos = new THREE.Vector3(0, 0.382, -0.059);
  const pedalROffset = new THREE.Vector3(-0.230, 0.170, 0);
  const pedalLOffset = new THREE.Vector3(0.216, -0.169, 0);
  const pedalRWorld = crankPos.clone().add(pedalROffset);
  const pedalLWorld = crankPos.clone().add(pedalLOffset);

  const spec: BikeRigSpec = {
    rearWheelPos,
    frontWheelLocalPos,
    crankPos,
    crankR: 0.170,
    pedalROffset,
    pedalLOffset,
    hipX: 0.165,
    hipY: 1.08,
    hipZ: -0.22,
    pelvisOffsetY: 0.02,
    torsoExtraTuck: 0.08,
    grips: [new THREE.Vector3(-0.34, 1.12, 0.05), new THREE.Vector3(0.34, 1.12, 0.05)],
    blurRadius: 0.37,
  };

  const frameParts: BakedPart[] = [
    { geometry: bakeGlbToPivot(rawMainFrame.clone(), ZERO_PIVOT, glbToBike), material: pal.mtbCarbon },
  ];
  const forkParts: BakedPart[] = [];
  const frontWheelParts: BakedPart[] = [];
  const rearWheelParts: BakedPart[] = [];
  const crankParts: BakedPart[] = [];
  const pedalRParts: BakedPart[] = [];
  const pedalLParts: BakedPart[] = [];

  const skip = new Set([
    'Frame',
    'BrakeF',
    'BrakeB',
    'BrakePadsF',
    'BrakePadsB',
    'BrakeDetailF',
    'BrakeDetailB',
    'BrakeCableF',
    'BrakeCableB',
    'Cassette',
    'CockpitStem',
    'CockpitHandlebar',
    'FasteningF',
  ]);

  const widenMtbWheel = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    g.translate(0, 0, -0.005);
    g.scale(1, 1, 1.32);
    g.translate(0, 0, 0.005);
    return g;
  };

  for (const [name, raw] of rawMeshes) {
    if (skip.has(name)) continue;
    const g = raw.clone();
    if (name === 'TireF' || name === 'RimF' || name === 'RimInnerF') {
      const mat =
        name === 'TireF' ? pal.rubber : name === 'RimF' ? pal.mtbRim : pal.mtbAccent;
      frontWheelParts.push({ geometry: bakeGlbToPivot(widenMtbWheel(g), frontWheelWorld, glbToBike), material: mat });
    } else if (name === 'TireB' || name === 'RimB' || name === 'RimInnerB') {
      const mat =
        name === 'TireB' ? pal.rubber : name === 'RimB' ? pal.mtbRim : pal.mtbAccent;
      rearWheelParts.push({ geometry: bakeGlbToPivot(widenMtbWheel(g), rearWheelPos, glbToBike), material: mat });
    } else if (name === 'SpokesF' || name === 'HubF') {
      frontWheelParts.push({
        geometry: bakeGlbToPivot(g, frontWheelWorld, glbToBike),
        material: name === 'SpokesF' ? pal.darkMetal : pal.mtbAccent,
        isSpoke: name === 'SpokesF',
      });
    } else if (name === 'SpokesB' || name === 'HubB') {
      rearWheelParts.push({
        geometry: bakeGlbToPivot(g, rearWheelPos, glbToBike),
        material: name === 'SpokesB' ? pal.darkMetal : pal.mtbAccent,
        isSpoke: name === 'SpokesB',
      });
    } else if (name === 'CrankArm' || name === 'ChainringsCover') {
      crankParts.push({
        geometry: bakeGlbToPivot(g, crankPos, glbToBike),
        material: name === 'CrankArm' ? pal.gsDark : pal.darkMetal,
      });
    } else if (name === 'PedalR' || name === 'PedalGripR') {
      pedalRParts.push({ geometry: bakeGlbToPivot(g, pedalRWorld, glbToBike), material: pal.darkMetal });
    } else if (name === 'PedalL' || name === 'PedalGripL') {
      pedalLParts.push({ geometry: bakeGlbToPivot(g, pedalLWorld, glbToBike), material: pal.darkMetal });
    } else {
      frameParts.push({ geometry: bakeGlbToPivot(g, ZERO_PIVOT, glbToBike), material: pal.darkMetal });
    }
  }

  // Aggressive Knobby 29" Tread Lugs + 203mm Hydraulic Disc Rotors
  const addMtbWheelExtras = (parts: BakedPart[], cx: number, cy: number, pivot: THREE.Vector3): void => {
    const knobCount = 24;
    for (let k = 0; k < knobCount; k++) {
      const ang = (k * Math.PI * 2) / knobCount;
      const zOff = (k % 2 === 0 ? 1 : -1) * 0.042;
      const lug = new THREE.BoxGeometry(0.056, 0.036, 0.095);
      lug.rotateZ(ang);
      lug.translate(cx + Math.cos(ang) * 0.818, cy + Math.sin(ang) * 0.818, zOff);
      parts.push({ geometry: bakeGlbToPivot(lug, pivot, glbToBike), material: pal.rubber });
    }

    const rotor = createToothedDiscGeometry(0.265, 0.155, 28, 0.011);
    rotor.translate(cx, cy, -0.195);
    const spider = new THREE.CylinderGeometry(0.165, 0.165, 0.013, 6);
    spider.rotateX(Math.PI / 2);
    spider.translate(cx, cy, -0.195);
    parts.push(
      { geometry: bakeGlbToPivot(rotor, pivot, glbToBike), material: pal.gsChrome },
      { geometry: bakeGlbToPivot(spider, pivot, glbToBike), material: pal.mtbAccent }
    );
  };
  addMtbWheelExtras(frontWheelParts, 1.529, 0.88, frontWheelWorld);
  addMtbWheelExtras(rearWheelParts, -1.423, 0.88, rearWheelPos);

  // Rear Coil-Over Suspension Shock + CNC Rocker Link + Dropper Post + Bashguard
  const shockShaft = createCylBetween([0.46, 2.02, 0.005], [-0.18, 1.44, 0.005], 0.030, 0.030, 10);
  const shockBody = createCylBetween([0.46, 2.02, 0.005], [0.22, 1.80, 0.005], 0.052, 0.052, 10);
  const piggyback = new THREE.CylinderGeometry(0.036, 0.036, 0.22, 8);
  piggyback.rotateZ(0.75);
  piggyback.translate(0.32, 2.00, 0.055);
  frameParts.push(
    { geometry: bakeGlbToPivot(shockShaft, ZERO_PIVOT, glbToBike), material: pal.mtbKashima },
    { geometry: bakeGlbToPivot(shockBody, ZERO_PIVOT, glbToBike), material: pal.gsDark },
    { geometry: bakeGlbToPivot(piggyback, ZERO_PIVOT, glbToBike), material: pal.gsDark }
  );
  for (let c = 0; c < 6; c++) {
    const t = 0.25 + c * 0.11;
    const cx = THREE.MathUtils.lerp(0.46, -0.18, t);
    const cy = THREE.MathUtils.lerp(2.02, 1.44, t);
    const ring = new THREE.TorusGeometry(0.055, 0.015, 6, 12);
    ring.rotateY(Math.PI / 2);
    ring.rotateZ(0.72);
    ring.translate(cx, cy, 0.005);
    frameParts.push({ geometry: bakeGlbToPivot(ring, ZERO_PIVOT, glbToBike), material: pal.mtbAccent });
  }
  const rockerL = createCylBetween([-0.24, 1.56, 0.06], [-0.52, 1.44, 0.06], 0.032, 0.028, 6);
  const rockerR = createCylBetween([-0.24, 1.56, -0.05], [-0.52, 1.44, -0.05], 0.032, 0.028, 6);
  const dropperStanchion = createCylBetween([-0.36, 2.02, 0.005], [-0.42, 2.34, 0.005], 0.034, 0.034, 10);
  const dropperCollar = new THREE.CylinderGeometry(0.054, 0.054, 0.045, 10);
  dropperCollar.rotateZ(0.24);
  dropperCollar.translate(-0.37, 2.06, 0.005);
  const downtubeArmor = createCylBetween([0.08, 0.94, 0.005], [0.68, 1.58, 0.005], 0.068, 0.062, 8);
  const rearCaliper = new THREE.BoxGeometry(0.15, 0.12, 0.08);
  rearCaliper.translate(-1.24, 1.01, -0.195);
  frameParts.push(
    { geometry: bakeGlbToPivot(rockerL, ZERO_PIVOT, glbToBike), material: pal.metalSilver },
    { geometry: bakeGlbToPivot(rockerR, ZERO_PIVOT, glbToBike), material: pal.metalSilver },
    { geometry: bakeGlbToPivot(dropperStanchion, ZERO_PIVOT, glbToBike), material: pal.mtbKashima },
    { geometry: bakeGlbToPivot(dropperCollar, ZERO_PIVOT, glbToBike), material: pal.mtbAccent },
    { geometry: bakeGlbToPivot(downtubeArmor, ZERO_PIVOT, glbToBike), material: pal.rubber },
    { geometry: bakeGlbToPivot(rearCaliper, ZERO_PIVOT, glbToBike), material: pal.gsDark }
  );

  // 1x12 Wide-Range 10-52T Eagle Cassette + 32T Chainring + Bashguard + Long-Cage RD
  const hubX = -1.425;
  const hubY = 0.882;
  const mCogs = [0.305, 0.270, 0.240, 0.214, 0.192, 0.172, 0.154, 0.138, 0.123, 0.110, 0.097, 0.085];
  const mTeeth = [52, 42, 36, 32, 28, 24, 21, 18, 16, 14, 12, 10];
  for (let i = 0; i < mCogs.length; i++) {
    const z = 0.105 + i * 0.0088;
    const cog = createToothedDiscGeometry(mCogs[i], Math.max(0.040, mCogs[i] * 0.56), mTeeth[i], 0.005);
    cog.translate(hubX, hubY, z);
    rearWheelParts.push({
      geometry: bakeGlbToPivot(cog, rearWheelPos, glbToBike),
      material: i === 0 ? pal.gsDark : pal.gsChrome,
    });
  }
  const mLock = new THREE.CylinderGeometry(0.064, 0.064, 0.010, 12);
  mLock.rotateX(Math.PI / 2);
  mLock.translate(hubX, hubY, 0.214);
  rearWheelParts.push({ geometry: bakeGlbToPivot(mLock, rearWheelPos, glbToBike), material: pal.mtbAccent });

  const bbX = -0.104;
  const bbY = 0.890;
  const ring32 = createToothedDiscGeometry(0.198, 0.135, 32, 0.010);
  ring32.translate(bbX, bbY, 0.165);
  const bashPlate = new THREE.CylinderGeometry(0.215, 0.215, 0.014, 14, 1, false, -0.4, Math.PI * 0.85);
  bashPlate.rotateX(Math.PI / 2);
  bashPlate.translate(bbX, bbY, 0.195);
  crankParts.push(
    { geometry: bakeGlbToPivot(ring32, crankPos, glbToBike), material: pal.gsDark },
    { geometry: bakeGlbToPivot(bashPlate, crankPos, glbToBike), material: pal.mtbAccent }
  );
  for (const ang of [0.25, 1.82, 3.39, 4.96]) {
    const arm = new THREE.BoxGeometry(0.16, 0.056, 0.016);
    arm.translate(0.08, 0, 0);
    arm.rotateZ(ang);
    arm.translate(bbX, bbY, 0.188);
    crankParts.push({ geometry: bakeGlbToPivot(arm, crankPos, glbToBike), material: pal.gsDark });
  }

  // Wider Alloy Flat Platform Pedals
  const platR = new THREE.BoxGeometry(0.22, 0.036, 0.26);
  platR.translate(-0.104, 1.247, 0.522);
  pedalRParts.push({ geometry: bakeGlbToPivot(platR, pedalRWorld, glbToBike), material: pal.mtbAccent });
  const platL = new THREE.BoxGeometry(0.22, 0.036, 0.26);
  platL.translate(-0.104, 0.534, -0.490);
  pedalLParts.push({ geometry: bakeGlbToPivot(platL, pedalLWorld, glbToBike), material: pal.mtbAccent });

  const { upperPos, lowerPos, upperParts, lowerParts } = addRearDerailleurAssembly(
    frameParts,
    pal,
    glbToBike,
    true
  );

  // Telescopic Kashima Front Suspension Fork + Arch + Fender + 780mm Wide Riser Cockpit
  const steerer = createCylBetween([1.03, 2.38, 0.005], [1.12, 1.86, 0.005], 0.044, 0.044, 10);
  const crownBridge = createCylBetween([1.12, 1.86, -0.19], [1.12, 1.86, 0.20], 0.048, 0.048, 10);
  const forkArch = createTubePart(
    [
      [1.30, 1.45, -0.19],
      [1.34, 1.72, -0.12],
      [1.36, 1.76, 0.005],
      [1.34, 1.72, 0.13],
      [1.30, 1.45, 0.20],
    ],
    0.032,
    12,
    8
  );
  const frontFender = new THREE.BoxGeometry(0.42, 0.022, 0.24);
  frontFender.rotateZ(-0.18);
  frontFender.translate(1.37, 1.71, 0.005);
  const thruAxle = createCylBetween([1.529, 0.88, -0.22], [1.529, 0.88, 0.23], 0.028, 0.028, 8);
  const frontCaliper = new THREE.BoxGeometry(0.14, 0.17, 0.08);
  frontCaliper.rotateZ(0.32);
  frontCaliper.translate(1.36, 1.11, -0.195);
  forkParts.push(
    { geometry: bakeGlbToPivot(steerer, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark },
    { geometry: bakeGlbToPivot(crownBridge, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark },
    { geometry: bakeGlbToPivot(forkArch, FORK_PIVOT_WORLD, glbToBike), material: pal.mtbAccent },
    { geometry: bakeGlbToPivot(frontFender, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark },
    { geometry: bakeGlbToPivot(thruAxle, FORK_PIVOT_WORLD, glbToBike), material: pal.metalSilver },
    { geometry: bakeGlbToPivot(frontCaliper, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark }
  );

  for (const s of [-1, 1]) {
    const zLeg = s * 0.19 + 0.005;
    const stanchion = createCylBetween([1.12, 1.86, zLeg], [1.30, 1.42, zLeg], 0.044, 0.044, 10);
    const seal = new THREE.CylinderGeometry(0.056, 0.056, 0.036, 10);
    seal.rotateZ(0.39);
    seal.translate(1.30, 1.42, zLeg);
    const lowerLeg = createCylBetween([1.30, 1.42, zLeg], [1.529, 0.88, zLeg], 0.056, 0.050, 10);
    forkParts.push(
      { geometry: bakeGlbToPivot(stanchion, FORK_PIVOT_WORLD, glbToBike), material: pal.mtbKashima },
      { geometry: bakeGlbToPivot(seal, FORK_PIVOT_WORLD, glbToBike), material: pal.rubber },
      { geometry: bakeGlbToPivot(lowerLeg, FORK_PIVOT_WORLD, glbToBike), material: pal.mtbAccent }
    );
  }

  // Short Enduro CNC Stem + Wide 780mm Riser Bar + Lock-On Grips + Hydraulic Levers
  const stemBody = createCylBetween([1.03, 2.38, 0.005], [1.15, 2.43, 0.005], 0.054, 0.054, 10);
  const faceplate = new THREE.BoxGeometry(0.036, 0.10, 0.12);
  faceplate.translate(1.17, 2.43, 0.005);
  const shifter = new THREE.BoxGeometry(0.08, 0.06, 0.09);
  shifter.translate(1.17, 2.43, 0.60);
  forkParts.push(
    { geometry: bakeGlbToPivot(stemBody, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark },
    { geometry: bakeGlbToPivot(faceplate, FORK_PIVOT_WORLD, glbToBike), material: pal.mtbAccent },
    { geometry: bakeGlbToPivot(shifter, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark }
  );

  for (const s of [-1, 1]) {
    const riser = createTubePart(
      [
        [1.15, 2.43, 0.005],
        [1.15, 2.46, s * 0.25],
        [1.14, 2.52, s * 0.54],
        [1.10, 2.53, s * 0.88],
      ],
      0.036,
      12,
      8
    );
    const grip = createCylBetween([1.12, 2.525, s * 0.66], [1.10, 2.53, s * 0.88], 0.048, 0.048, 10);
    const collar = new THREE.CylinderGeometry(0.052, 0.052, 0.028, 10);
    collar.rotateX(Math.PI / 2);
    collar.translate(1.12, 2.525, s * 0.66);
    const lever = new THREE.BoxGeometry(0.045, 0.028, 0.16);
    lever.rotateY(s * 0.35);
    lever.translate(1.20, 2.48, s * 0.60);
    const hose = createTubePart(
      [
        [1.18, 2.48, s * 0.56],
        [1.15, 2.40, s * 0.34],
        [1.08, 2.24, s * 0.14],
        [1.04, 2.04, s * 0.06],
      ],
      0.011,
      10,
      6
    );
    forkParts.push(
      { geometry: bakeGlbToPivot(riser, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark },
      { geometry: bakeGlbToPivot(grip, FORK_PIVOT_WORLD, glbToBike), material: pal.rubber },
      { geometry: bakeGlbToPivot(collar, FORK_PIVOT_WORLD, glbToBike), material: pal.mtbAccent },
      { geometry: bakeGlbToPivot(lever, FORK_PIVOT_WORLD, glbToBike), material: pal.metalSilver },
      { geometry: bakeGlbToPivot(hose, FORK_PIVOT_WORLD, glbToBike), material: pal.gsCable }
    );
  }

  return {
    spec,
    frameParts,
    forkParts,
    frontWheelParts,
    rearWheelParts,
    crankParts,
    pedalRParts,
    pedalLParts,
    jockeyUpperParts: upperParts,
    jockeyLowerParts: lowerParts,
    jockeyUpperPos: upperPos,
    jockeyLowerPos: lowerPos,
  };
}

// ============================================================================
// 6. COMMUTER (Silver Steel Federal + Tan Saddle/Grips + Front Porteur Rack)
// ============================================================================
function buildCommuter(
  rawMeshes: Map<string, THREE.BufferGeometry>,
  rawMainFrame: THREE.BufferGeometry,
  rawFork: THREE.BufferGeometry,
  pal: Palette
): BikeModelTemplate {
  const glbToBike = makeGlbToBikeMatrix(0.455, 0.38, -0.04, -0.01);
  const rearWheelPos = new THREE.Vector3(0, 0.365, -0.659);
  const frontWheelLocalPos = new THREE.Vector3(0, 0.365, 0.245);
  const frontWheelWorld = new THREE.Vector3(0, 0.365, 0.685);
  const crankPos = new THREE.Vector3(0, 0.369, -0.057);
  const pedalROffset = new THREE.Vector3(-0.198, 0.163, 0);
  const pedalLOffset = new THREE.Vector3(0.186, -0.1618, 0);
  const pedalRWorld = crankPos.clone().add(pedalROffset);
  const pedalLWorld = crankPos.clone().add(pedalLOffset);

  const spec: BikeRigSpec = {
    rearWheelPos,
    frontWheelLocalPos,
    crankPos,
    crankR: 0.162,
    pedalROffset,
    pedalLOffset,
    hipX: 0.16,
    hipY: 1.07,
    hipZ: -0.21,
    pelvisOffsetY: 0.02,
    torsoExtraTuck: 0.08,
    grips: [new THREE.Vector3(-0.29, 1.11, 0.06), new THREE.Vector3(0.29, 1.11, 0.06)],
    blurRadius: 0.34,
  };

  const frameParts: BakedPart[] = [
    { geometry: bakeGlbToPivot(rawMainFrame.clone(), ZERO_PIVOT, glbToBike), material: pal.commuterSilver },
  ];
  const forkParts: BakedPart[] = [
    { geometry: bakeGlbToPivot(rawFork.clone(), FORK_PIVOT_WORLD, glbToBike), material: pal.commuterSilver },
  ];
  const frontWheelParts: BakedPart[] = [];
  const rearWheelParts: BakedPart[] = [];
  const crankParts: BakedPart[] = [];
  const pedalRParts: BakedPart[] = [];
  const pedalLParts: BakedPart[] = [];

  const skip = new Set([
    'Frame',
    'BrakeF',
    'BrakeB',
    'BrakePadsF',
    'BrakePadsB',
    'BrakeDetailF',
    'BrakeDetailB',
    'BrakeCableF',
    'BrakeCableB',
    'Cassette',
    'CockpitStem',
    'CockpitHandlebar',
  ]);

  const widenCommuterTire = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    g.translate(0, 0, -0.005);
    g.scale(1, 1, 1.12);
    g.translate(0, 0, 0.005);
    return g;
  };

  for (const [name, raw] of rawMeshes) {
    if (skip.has(name)) continue;
    const g = raw.clone();
    if (name === 'TireF' || name === 'RimF' || name === 'RimInnerF') {
      const mat = name === 'TireF' ? pal.rubber : pal.mtbRim;
      frontWheelParts.push({ geometry: bakeGlbToPivot(widenCommuterTire(g), frontWheelWorld, glbToBike), material: mat });
    } else if (name === 'TireB' || name === 'RimB' || name === 'RimInnerB') {
      const mat = name === 'TireB' ? pal.rubber : pal.mtbRim;
      rearWheelParts.push({ geometry: bakeGlbToPivot(widenCommuterTire(g), rearWheelPos, glbToBike), material: mat });
    } else if (name === 'SpokesF' || name === 'HubF') {
      frontWheelParts.push({
        geometry: bakeGlbToPivot(g, frontWheelWorld, glbToBike),
        material: name === 'SpokesF' ? pal.metalSilver : pal.darkMetal,
        isSpoke: name === 'SpokesF',
      });
    } else if (name === 'SpokesB' || name === 'HubB') {
      rearWheelParts.push({
        geometry: bakeGlbToPivot(g, rearWheelPos, glbToBike),
        material: name === 'SpokesB' ? pal.metalSilver : pal.darkMetal,
        isSpoke: name === 'SpokesB',
      });
    } else if (name === 'FasteningF') {
      forkParts.push({ geometry: bakeGlbToPivot(g, FORK_PIVOT_WORLD, glbToBike), material: pal.darkMetal });
    } else if (name === 'CrankArm' || name === 'ChainringsCover') {
      crankParts.push({
        geometry: bakeGlbToPivot(g, crankPos, glbToBike),
        material: pal.gsDark,
      });
    } else if (name === 'PedalR' || name === 'PedalGripR') {
      pedalRParts.push({ geometry: bakeGlbToPivot(g, pedalRWorld, glbToBike), material: pal.rubber });
    } else if (name === 'PedalL' || name === 'PedalGripL') {
      pedalLParts.push({ geometry: bakeGlbToPivot(g, pedalLWorld, glbToBike), material: pal.rubber });
    } else {
      const mat = name === 'Seat' ? pal.commuterTan : pal.darkMetal;
      frameParts.push({ geometry: bakeGlbToPivot(g, ZERO_PIVOT, glbToBike), material: mat });
    }
  }

  // Classic 7-speed rear cassette + bashguard crankset + rear derailleur
  const hubX = -1.425;
  const hubY = 0.882;
  const cCogs = [0.24, 0.21, 0.185, 0.16, 0.138, 0.118, 0.098];
  const cTeeth = [32, 28, 24, 21, 18, 15, 13];
  for (let i = 0; i < cCogs.length; i++) {
    const z = 0.11 + i * 0.011;
    const cog = createToothedDiscGeometry(cCogs[i], Math.max(0.04, cCogs[i] * 0.56), cTeeth[i], 0.005);
    cog.translate(hubX, hubY, z);
    rearWheelParts.push({
      geometry: bakeGlbToPivot(cog, rearWheelPos, glbToBike),
      material: i === 0 ? pal.gsDark : pal.gsChrome,
    });
  }
  const bbX = -0.104;
  const bbY = 0.89;
  const bashguard = createToothedDiscGeometry(0.248, 0.19, 36, 0.012);
  bashguard.translate(bbX, bbY, 0.175);
  crankParts.push({ geometry: bakeGlbToPivot(bashguard, crankPos, glbToBike), material: pal.gsDark });

  const { upperPos, lowerPos, upperParts, lowerParts } = addRearDerailleurAssembly(
    frameParts,
    pal,
    glbToBike,
    true
  );

  // Quill stem + swept-back commuter flat bar + tan leather grips + brake levers
  const quill = createCylBetween([0.99, 2.26, 0.005], [1.06, 2.52, 0.005], 0.044, 0.042, 10);
  const stemExt = createCylBetween([1.06, 2.52, 0.005], [1.18, 2.53, 0.005], 0.042, 0.042, 10);
  forkParts.push(
    { geometry: bakeGlbToPivot(quill, FORK_PIVOT_WORLD, glbToBike), material: pal.metalSilver },
    { geometry: bakeGlbToPivot(stemExt, FORK_PIVOT_WORLD, glbToBike), material: pal.darkMetal }
  );

  for (const side of [-1, 1]) {
    const sweepBar = createTubePart(
      [
        [1.18, 2.53, 0.005],
        [1.16, 2.54, side * 0.28],
        [1.06, 2.56, side * 0.58],
        [0.95, 2.56, side * 0.82],
      ],
      0.036,
      14,
      8
    );
    const tanGrip = createCylBetween(
      [1.06, 2.56, side * 0.58],
      [0.95, 2.56, side * 0.82],
      0.046,
      0.046,
      10
    );
    const lever = new THREE.BoxGeometry(0.14, 0.036, 0.06);
    lever.rotateY(side * -0.25);
    lever.translate(1.13, 2.52, side * 0.50);
    const cable = createTubePart(
      [
        [1.17, 2.50, side * 0.45],
        [1.22, 2.34, side * 0.22],
        [1.12, 2.12, side * 0.07],
      ],
      0.011,
      10,
      6
    );
    forkParts.push(
      { geometry: bakeGlbToPivot(sweepBar, FORK_PIVOT_WORLD, glbToBike), material: pal.darkMetal },
      { geometry: bakeGlbToPivot(tanGrip, FORK_PIVOT_WORLD, glbToBike), material: pal.commuterTan },
      { geometry: bakeGlbToPivot(lever, FORK_PIVOT_WORLD, glbToBike), material: pal.gsDark },
      { geometry: bakeGlbToPivot(cable, FORK_PIVOT_WORLD, glbToBike), material: pal.gsCable }
    );
  }

  // Signature Front Porteur Cargo Rack (black tubular basket + wooden slats + fork struts)
  // Built directly in fork-pivot-local bike space so it steers cleanly with the front wheel
  const bakeRackLocal = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    g.computeBoundingSphere();
    return g;
  };
  const rY0 = 0.745;
  const rY1 = 0.815;
  const rZ0 = 0.11; // behind front axle in fork-pivot space (front wheel is at z = +0.245)
  const rZ1 = 0.40;
  const rW = 0.15;
  const railR = 0.0085;
  const rackLoop = (y: number): void => {
    const segs: Array<[[number, number, number], [number, number, number]]> = [
      [[-rW, y, rZ0], [rW, y, rZ0]],
      [[rW, y, rZ0], [rW, y, rZ1]],
      [[rW, y, rZ1], [-rW, y, rZ1]],
      [[-rW, y, rZ1], [-rW, y, rZ0]],
    ];
    for (const [a, b] of segs) {
      forkParts.push({
        geometry: bakeRackLocal(createCylBetween(a, b, railR, railR, 6)),
        material: pal.darkMetal,
      });
    }
  };
  rackLoop(rY0);
  rackLoop(rY1);
  for (const sx of [-rW, rW]) {
    for (const sz of [rZ0, rZ1]) {
      forkParts.push({
        geometry: bakeRackLocal(createCylBetween([sx, rY0, sz], [sx, rY1, sz], railR, railR, 6)),
        material: pal.darkMetal,
      });
    }
    // Fork axle diagonal support struts & fork crown bracket
    forkParts.push({
      geometry: bakeRackLocal(createCylBetween([sx * 0.92, rY0, (rZ0 + rZ1) * 0.5], [sx * 0.36, 0.37, 0.245], 0.007, 0.007, 6)),
      material: pal.darkMetal,
    });
  }
  forkParts.push({
    geometry: bakeRackLocal(createCylBetween([0, rY0, rZ0], [0, 0.69, 0.04], 0.009, 0.009, 6)),
    material: pal.darkMetal,
  });

  // Wooden deck slats inside the front porteur rack
  for (const sx of [-0.095, -0.032, 0.032, 0.095]) {
    const slat = new THREE.BoxGeometry(0.048, 0.012, rZ1 - rZ0 - 0.025);
    slat.translate(sx, rY0 + 0.006, (rZ0 + rZ1) * 0.5);
    forkParts.push({ geometry: bakeRackLocal(slat), material: pal.commuterWood });
  }

  // Downtube bottle cage accent
  const cage = new THREE.BoxGeometry(0.065, 0.14, 0.065);
  cage.rotateX(-0.72);
  cage.translate(0, 0.60, 0.11);
  frameParts.push({ geometry: bakeRackLocal(cage), material: pal.darkMetal });
  const cageClip = new THREE.BoxGeometry(0.072, 0.025, 0.03);
  cageClip.rotateX(-0.72);
  cageClip.translate(0, 0.61, 0.12);
  frameParts.push({ geometry: bakeRackLocal(cageClip), material: pal.mtbAccent });

  return {
    spec,
    frameParts,
    forkParts,
    frontWheelParts,
    rearWheelParts,
    crankParts,
    pedalRParts,
    pedalLParts,
    jockeyUpperParts: upperParts,
    jockeyLowerParts: lowerParts,
    jockeyUpperPos: upperPos,
    jockeyLowerPos: lowerPos,
  };
}

// ============================================================================
// 7. KOPLING (Indonesian Street-Coffee Vendor Step-Through + Basket + Crate)
// ============================================================================
function buildKopling(
  rawMeshes: Map<string, THREE.BufferGeometry>,
  _rawMainFrame: THREE.BufferGeometry,
  _rawFork: THREE.BufferGeometry,
  pal: Palette
): BikeModelTemplate {
  const glbToBike = makeGlbToBikeMatrix(0.455, 0.38, -0.04, -0.01);
  const rearWheelPos = new THREE.Vector3(0, 0.365, -0.659);
  const frontWheelLocalPos = new THREE.Vector3(0, 0.365, 0.245);
  const frontWheelWorld = new THREE.Vector3(0, 0.365, 0.685);
  const crankPos = new THREE.Vector3(0, 0.369, -0.057);
  const pedalROffset = new THREE.Vector3(-0.198, 0.163, 0);
  const pedalLOffset = new THREE.Vector3(0.186, -0.1618, 0);
  const pedalRWorld = crankPos.clone().add(pedalROffset);
  const pedalLWorld = crankPos.clone().add(pedalLOffset);

  const spec: BikeRigSpec = {
    rearWheelPos,
    frontWheelLocalPos,
    crankPos,
    crankR: 0.162,
    pedalROffset,
    pedalLOffset,
    hipX: 0.16,
    hipY: 1.07,
    hipZ: -0.21,
    pelvisOffsetY: 0.02,
    torsoExtraTuck: 0.05,
    grips: [new THREE.Vector3(-0.265, 1.109, 0.007), new THREE.Vector3(0.265, 1.109, 0.007)],
    blurRadius: 0.34,
  };

  const frameParts: BakedPart[] = [];
  const forkParts: BakedPart[] = [];
  const frontWheelParts: BakedPart[] = [];
  const rearWheelParts: BakedPart[] = [];
  const crankParts: BakedPart[] = [];
  const pedalRParts: BakedPart[] = [];
  const pedalLParts: BakedPart[] = [];

  const skip = new Set([
    'Frame',
    'BrakeF',
    'BrakeB',
    'BrakePadsF',
    'BrakePadsB',
    'BrakeDetailF',
    'BrakeDetailB',
    'BrakeCableF',
    'BrakeCableB',
    'Cassette',
    'Chain1',
    'Chain2',
    'CockpitStem',
    'CockpitHandlebar',
  ]);

  const widenKoplingTire = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    g.translate(0, 0, -0.005);
    g.scale(1, 1, 1.12);
    g.translate(0, 0, 0.005);
    return g;
  };

  for (const [name, raw] of rawMeshes) {
    if (skip.has(name)) continue;
    const g = raw.clone();
    if (name === 'TireF' || name === 'RimF' || name === 'RimInnerF') {
      const mat = name === 'TireF' ? pal.rubber : pal.metalSilver;
      frontWheelParts.push({ geometry: bakeGlbToPivot(widenKoplingTire(g), frontWheelWorld, glbToBike), material: mat });
    } else if (name === 'TireB' || name === 'RimB' || name === 'RimInnerB') {
      const mat = name === 'TireB' ? pal.rubber : pal.metalSilver;
      rearWheelParts.push({ geometry: bakeGlbToPivot(widenKoplingTire(g), rearWheelPos, glbToBike), material: mat });
    } else if (name === 'SpokesF' || name === 'HubF') {
      frontWheelParts.push({
        geometry: bakeGlbToPivot(g, frontWheelWorld, glbToBike),
        material: name === 'SpokesF' ? pal.metalSilver : pal.darkMetal,
        isSpoke: name === 'SpokesF',
      });
    } else if (name === 'SpokesB' || name === 'HubB') {
      rearWheelParts.push({
        geometry: bakeGlbToPivot(g, rearWheelPos, glbToBike),
        material: name === 'SpokesB' ? pal.metalSilver : pal.darkMetal,
        isSpoke: name === 'SpokesB',
      });
    } else if (name === 'FasteningF') {
      forkParts.push({ geometry: bakeGlbToPivot(g, FORK_PIVOT_WORLD, glbToBike), material: pal.darkMetal });
    } else if (name === 'CrankArm' || name === 'ChainringsCover') {
      crankParts.push({
        geometry: bakeGlbToPivot(g, crankPos, glbToBike),
        material: pal.gsDark,
      });
    } else if (name === 'PedalR' || name === 'PedalGripR') {
      pedalRParts.push({ geometry: bakeGlbToPivot(g, pedalRWorld, glbToBike), material: pal.rubber });
    } else if (name === 'PedalL' || name === 'PedalGripL') {
      pedalLParts.push({ geometry: bakeGlbToPivot(g, pedalLWorld, glbToBike), material: pal.rubber });
    } else {
      const mat = name === 'Seat' ? pal.rubber : pal.darkMetal;
      frameParts.push({ geometry: bakeGlbToPivot(g, ZERO_PIVOT, glbToBike), material: mat });
    }
  }

  const bakeLocal = (g: THREE.BufferGeometry): THREE.BufferGeometry => {
    g.computeBoundingSphere();
    return g;
  };

  // 1. Collinear Head Tube, Seat Tube, Seatpost & Double Curved Step-Through Frame
  const headBot: [number, number, number] = [0, 0.775, 0.505];
  const headTop: [number, number, number] = [0, 0.975, 0.440];
  const headTilt = Math.atan2(0.065, 0.200);
  const bbPos: [number, number, number] = [0, 0.369, -0.057];
  const seatTop: [number, number, number] = [0, 0.875, -0.165];
  const saddleClamp: [number, number, number] = [0, 1.020, -0.196];

  const cupTop = new THREE.CylinderGeometry(0.026, 0.026, 0.020, 12);
  cupTop.rotateX(headTilt);
  cupTop.translate(headTop[0], headTop[1], headTop[2]);
  const cupBot = new THREE.CylinderGeometry(0.026, 0.026, 0.020, 12);
  cupBot.rotateX(headTilt);
  cupBot.translate(headBot[0], headBot[1], headBot[2]);

  const seatCollar = new THREE.CylinderGeometry(0.022, 0.022, 0.024, 12);
  seatCollar.rotateX(-0.21);
  seatCollar.translate(seatTop[0], seatTop[1], seatTop[2]);

  const bbShell = new THREE.CylinderGeometry(0.026, 0.026, 0.078, 12);
  bbShell.rotateZ(Math.PI / 2);
  bbShell.translate(bbPos[0], bbPos[1], bbPos[2]);

  frameParts.push(
    { geometry: bakeLocal(createCylBetween(headBot, headTop, 0.022, 0.022, 12)), material: pal.koplingBlue },
    { geometry: bakeLocal(cupTop), material: pal.metalSilver },
    { geometry: bakeLocal(cupBot), material: pal.metalSilver },
    { geometry: bakeLocal(createCylBetween(bbPos, seatTop, 0.017, 0.017, 10)), material: pal.koplingBlue },
    { geometry: bakeLocal(seatCollar), material: pal.darkMetal },
    { geometry: bakeLocal(createCylBetween(seatTop, saddleClamp, 0.0125, 0.0125, 10)), material: pal.metalSilver },
    { geometry: bakeLocal(bbShell), material: pal.koplingBlue },
    {
      geometry: bakeLocal(
        createTubePart(
          [
            [0, 0.935, 0.453],
            [0, 0.740, 0.310],
            [0, 0.550, 0.130],
            [0, 0.470, -0.079],
          ],
          0.0155,
          20,
          8
        )
      ),
      material: pal.koplingBlue,
    },
    {
      geometry: bakeLocal(
        createTubePart(
          [
            [0, 0.812, 0.493],
            [0, 0.620, 0.340],
            [0, 0.445, 0.155],
            bbPos,
          ],
          0.0165,
          20,
          8
        )
      ),
      material: pal.koplingBlue,
    },
    {
      geometry: bakeLocal(createCylBetween([0, 0.505, 0.215], [0, 0.635, 0.200], 0.010, 0.010, 8)),
      material: pal.koplingBlue,
    }
  );

  for (const side of [-1, 1]) {
    const spring = new THREE.CylinderGeometry(0.016, 0.018, 0.042, 8);
    spring.translate(side * 0.038, 1.005, -0.255);
    frameParts.push(
      { geometry: bakeLocal(spring), material: pal.metalSilver },
      {
        geometry: bakeLocal(createCylBetween([side * 0.028, 0.369, -0.057], [side * 0.062, 0.365, -0.659], 0.011, 0.010, 8)),
        material: pal.koplingBlue,
      },
      {
        geometry: bakeLocal(createCylBetween([side * 0.016, 0.804, -0.150], [side * 0.062, 0.365, -0.659], 0.010, 0.009, 8)),
        material: pal.koplingBlue,
      }
    );
  }

  // 2. Enclosed Curved Chaincase (Ketengkas) + Folded Double Kickstand + Rear Fender
  const ccShape = new THREE.Shape();
  const frontR = 0.108;
  const rearR = 0.056;
  const fz = -0.057;
  const fy = 0.369;
  const rz = -0.659;
  const ry = 0.365;
  ccShape.absarc(fz, fy, frontR, -Math.PI * 0.5, Math.PI * 0.5, false);
  ccShape.lineTo(rz, ry + rearR);
  ccShape.absarc(rz, ry, rearR, Math.PI * 0.5, Math.PI * 1.5, false);
  ccShape.lineTo(fz, fy - frontR);
  const ccGeo = new THREE.ExtrudeGeometry(ccShape, { depth: 0.034, bevelEnabled: false, curveSegments: 14 });
  ccGeo.translate(0, 0, -0.017);
  ccGeo.rotateY(-Math.PI / 2);
  ccGeo.translate(-0.056, 0, 0);
  frameParts.push({ geometry: bakeLocal(ccGeo), material: pal.koplingBlue });

  // Folded rear double kickstand
  for (const side of [-1, 1]) {
    frameParts.push({
      geometry: bakeLocal(createCylBetween([side * 0.072, 0.365, -0.659], [side * 0.095, 0.220, -0.920], 0.0075, 0.0075, 6)),
      material: pal.metalSilver,
    });
  }
  frameParts.push({
    geometry: bakeLocal(createCylBetween([-0.095, 0.220, -0.920], [0.095, 0.220, -0.920], 0.007, 0.007, 6)),
    material: pal.metalSilver,
  });

  // Curved rear fender + slender silver stays
  const rearFender = new THREE.TorusGeometry(0.382, 0.016, 6, 24, Math.PI * 0.86);
  rearFender.rotateY(Math.PI / 2);
  rearFender.rotateX(-0.12);
  rearFender.scale(1.65, 1, 1);
  rearFender.translate(0, 0.365, -0.659);
  frameParts.push({ geometry: bakeLocal(rearFender), material: pal.koplingBlue });
  for (const side of [-1, 1]) {
    frameParts.push({
      geometry: bakeLocal(createCylBetween([side * 0.025, 0.415, -1.035], [side * 0.060, 0.365, -0.659], 0.004, 0.004, 5)),
      material: pal.metalSilver,
    });
  }

  // Single-speed crank cog & bashguard
  const bbX = -0.104;
  const bbY = 0.89;
  const bashguard = createToothedDiscGeometry(0.24, 0.18, 34, 0.012);
  bashguard.translate(bbX, bbY, 0.175);
  crankParts.push({ geometry: bakeGlbToPivot(bashguard, crankPos, glbToBike), material: pal.gsDark });

  // 3. Seamless Custom Steel Fork + Collinear Quill Stem + Swept-Back Handlebar (fork-local space)
  forkParts.push(
    { geometry: bakeLocal(createCylBetween([0, 0.760, 0.070], [0, 0.975, 0.000], 0.014, 0.014, 10)), material: pal.metalSilver },
    { geometry: bakeLocal(createCylBetween([-0.054, 0.760, 0.070], [0.054, 0.760, 0.070], 0.018, 0.018, 10)), material: pal.koplingBlue },
    { geometry: bakeLocal(createCylBetween([0, 0.760, 0.070], [0, 0.785, 0.062], 0.020, 0.020, 10)), material: pal.koplingBlue }
  );

  for (const s of [-1, 1]) {
    const blade = createTubePart(
      [
        [s * 0.052, 0.760, 0.070],
        [s * 0.054, 0.610, 0.118],
        [s * 0.056, 0.470, 0.175],
        [s * 0.056, 0.365, 0.245],
      ],
      0.013,
      14,
      8
    );
    const axleNut = new THREE.CylinderGeometry(0.014, 0.014, 0.014, 6);
    axleNut.rotateZ(Math.PI / 2);
    axleNut.translate(s * 0.062, 0.365, 0.245);
    forkParts.push(
      { geometry: bakeLocal(blade), material: pal.koplingBlue },
      { geometry: bakeLocal(axleNut), material: pal.metalSilver }
    );
  }

  // Front fender + stays
  const frontFender = new THREE.TorusGeometry(0.380, 0.016, 6, 22, Math.PI * 0.74);
  frontFender.rotateY(Math.PI / 2);
  frontFender.rotateX(-0.22);
  frontFender.scale(1.65, 1, 1);
  frontFender.translate(0, 0.365, 0.245);
  forkParts.push({ geometry: bakeLocal(frontFender), material: pal.koplingBlue });
  for (const side of [-1, 1]) {
    forkParts.push({
      geometry: bakeLocal(createCylBetween([side * 0.025, 0.440, 0.615], [side * 0.058, 0.365, 0.245], 0.004, 0.004, 5)),
      material: pal.metalSilver,
    });
  }

  // Collinear quill stem + swept-back handlebar + grips + brake levers
  const stemClamp = new THREE.CylinderGeometry(0.021, 0.021, 0.046, 10);
  stemClamp.rotateZ(Math.PI / 2);
  stemClamp.translate(0, 1.105, 0.025);
  forkParts.push(
    { geometry: bakeLocal(createCylBetween([0, 0.970, 0.002], [0, 1.095, -0.039], 0.015, 0.015, 10)), material: pal.metalSilver },
    { geometry: bakeLocal(createCylBetween([0, 1.095, -0.039], [0, 1.105, 0.025], 0.0155, 0.0155, 10)), material: pal.metalSilver },
    { geometry: bakeLocal(stemClamp), material: pal.metalSilver }
  );

  for (const s of [-1, 1]) {
    const sweepBar = createTubePart(
      [
        [0, 1.105, 0.025],
        [s * 0.11, 1.120, 0.055],
        [s * 0.22, 1.115, 0.045],
        [s * 0.30, 1.105, -0.025],
      ],
      0.0115,
      16,
      8
    );
    const grip = createCylBetween([s * 0.225, 1.114, 0.042], [s * 0.305, 1.104, -0.028], 0.0175, 0.0175, 10);
    const lever = new THREE.BoxGeometry(0.055, 0.014, 0.024);
    lever.rotateY(s * -0.55);
    lever.translate(s * 0.22, 1.092, 0.068);
    const cable = createTubePart(
      [
        [s * 0.21, 1.088, 0.072],
        [s * 0.11, 1.020, 0.060],
        [s * 0.03, 0.900, 0.025],
      ],
      0.0045,
      10,
      6
    );
    forkParts.push(
      { geometry: bakeLocal(sweepBar), material: pal.metalSilver },
      { geometry: bakeLocal(grip), material: pal.rubber },
      { geometry: bakeLocal(lever), material: pal.gsDark },
      { geometry: bakeLocal(cable), material: pal.gsCable }
    );
  }

  // 4. Firmly Mounted Front Wire-Mesh Basket (steers with front fork)
  const bY0 = 0.785;
  const bY1 = 1.035;
  const bZ0Bot = 0.105;
  const bZ1Bot = 0.305;
  const bWBot = 0.125;
  const bZ0Top = 0.075;
  const bZ1Top = 0.345;
  const bWTop = 0.165;
  const wireR = 0.006;

  const addWireLoop = (y: number, w: number, z0: number, z1: number): void => {
    const pts: Array<[[number, number, number], [number, number, number]]> = [
      [[-w, y, z0], [w, y, z0]],
      [[w, y, z0], [w, y, z1]],
      [[w, y, z1], [-w, y, z1]],
      [[-w, y, z1], [-w, y, z0]],
    ];
    for (const [a, b] of pts) {
      forkParts.push({ geometry: bakeLocal(createCylBetween(a, b, wireR, wireR, 6)), material: pal.darkMetal });
    }
  };
  for (const frac of [0, 0.33, 0.66, 1]) {
    addWireLoop(
      THREE.MathUtils.lerp(bY0, bY1, frac),
      THREE.MathUtils.lerp(bWBot, bWTop, frac),
      THREE.MathUtils.lerp(bZ0Bot, bZ0Top, frac),
      THREE.MathUtils.lerp(bZ1Bot, bZ1Top, frac)
    );
  }
  for (const sx of [-1, 1]) {
    for (const sz of [0, 1]) {
      const zBot = sz === 0 ? bZ0Bot : bZ1Bot;
      const zTop = sz === 0 ? bZ0Top : bZ1Top;
      forkParts.push({
        geometry: bakeLocal(createCylBetween([sx * bWBot, bY0, zBot], [sx * bWTop, bY1, zTop], wireR, wireR, 6)),
        material: pal.darkMetal,
      });
    }
    for (const frac of [0.33, 0.67]) {
      const zB = THREE.MathUtils.lerp(bZ0Bot, bZ1Bot, frac);
      const zT = THREE.MathUtils.lerp(bZ0Top, bZ1Top, frac);
      forkParts.push({
        geometry: bakeLocal(createCylBetween([sx * bWBot, bY0, zB], [sx * bWTop, bY1, zT], 0.0045, 0.0045, 5)),
        material: pal.darkMetal,
      });
    }
  }
  for (const frac of [-0.5, 0, 0.5]) {
    forkParts.push(
      {
        geometry: bakeLocal(createCylBetween([frac * bWBot, bY0, bZ1Bot], [frac * bWTop, bY1, bZ1Top], 0.0045, 0.0045, 5)),
        material: pal.darkMetal,
      },
      {
        geometry: bakeLocal(createCylBetween([frac * bWBot, bY0, bZ0Bot], [frac * bWTop, bY1, bZ0Top], 0.0045, 0.0045, 5)),
        material: pal.darkMetal,
      }
    );
  }

  // 3 real mounting attachments (head-tube clamp, fork-crown bracket, twin axle struts)
  for (const sx of [-1, 1]) {
    forkParts.push(
      {
        geometry: bakeLocal(createCylBetween([sx * 0.035, 0.990, 0.082], [0, 0.990, -0.005], 0.006, 0.006, 6)),
        material: pal.darkMetal,
      },
      {
        geometry: bakeLocal(createCylBetween([sx * 0.095, bY0, 0.210], [sx * 0.060, 0.365, 0.245], 0.0065, 0.0065, 6)),
        material: pal.darkMetal,
      }
    );
  }
  forkParts.push({
    geometry: bakeLocal(createCylBetween([0, bY0, 0.125], [0, 0.760, 0.070], 0.008, 0.008, 6)),
    material: pal.darkMetal,
  });

  const basketBase = new THREE.BoxGeometry(bWBot * 1.9, 0.012, bZ1Bot - bZ0Bot);
  basketBase.translate(0, bY0, (bZ0Bot + bZ1Bot) * 0.5);
  forkParts.push({ geometry: bakeLocal(basketBase), material: pal.darkMetal });

  // Plastic bag, stacked cups, and small red pack inside basket
  const frontBag = new THREE.BoxGeometry(0.17, 0.16, 0.14);
  frontBag.translate(-0.02, bY0 + 0.10, (bZ0Bot + bZ1Bot) * 0.5);
  const cupStack = new THREE.CylinderGeometry(0.040, 0.030, 0.17, 8);
  cupStack.rotateZ(-0.20);
  cupStack.translate(0.06, bY0 + 0.14, (bZ0Bot + bZ1Bot) * 0.5 + 0.02);
  const basketPack = new THREE.BoxGeometry(0.09, 0.11, 0.07);
  basketPack.rotateY(0.25);
  basketPack.translate(-0.04, bY0 + 0.09, bZ1Bot - 0.05);
  forkParts.push(
    { geometry: bakeLocal(frontBag), material: pal.koplingPlastic },
    { geometry: bakeLocal(cupStack), material: pal.gsChrome },
    { geometry: bakeLocal(basketPack), material: pal.koplingBagRed }
  );

  // 5. Sturdy Rear Steel Rack + Wooden Coffee Crate + Cargo + Thin Hanging Sachets + Red Bag
  const cX = 0.205;
  const cZ0 = -0.37;
  const cZ1 = -0.96;
  const cY0 = 0.765;
  const cY1 = 0.985;

  for (const side of [-1, 1]) {
    frameParts.push(
      {
        geometry: bakeLocal(createCylBetween([side * 0.09, cY0 - 0.015, -0.39], [side * 0.018, 0.804, -0.150], 0.0085, 0.0085, 6)),
        material: pal.darkMetal,
      },
      {
        geometry: bakeLocal(createCylBetween([side * 0.12, cY0 - 0.018, -0.52], [side * 0.064, 0.365, -0.659], 0.009, 0.009, 6)),
        material: pal.darkMetal,
      },
      {
        geometry: bakeLocal(createCylBetween([side * 0.12, cY0 - 0.018, -0.84], [side * 0.064, 0.365, -0.659], 0.009, 0.009, 6)),
        material: pal.darkMetal,
      },
      {
        geometry: bakeLocal(createCylBetween([side * 0.11, cY0 - 0.018, cZ0], [side * 0.11, cY0 - 0.018, cZ1], 0.009, 0.009, 6)),
        material: pal.darkMetal,
      }
    );
  }

  for (const sx of [-0.15, -0.05, 0.05, 0.15]) {
    const floorSlat = new THREE.BoxGeometry(0.075, 0.018, cZ0 - cZ1);
    floorSlat.translate(sx, cY0, (cZ0 + cZ1) * 0.5);
    frameParts.push({ geometry: bakeLocal(floorSlat), material: pal.koplingWood });
  }

  for (const sy of [cY0 + 0.06, cY0 + 0.135, cY1]) {
    for (const side of [-1, 1]) {
      const sideSlat = new THREE.BoxGeometry(0.016, 0.036, cZ0 - cZ1);
      sideSlat.translate(side * cX, sy, (cZ0 + cZ1) * 0.5);
      frameParts.push({ geometry: bakeLocal(sideSlat), material: pal.koplingWood });
    }
    const backSlat = new THREE.BoxGeometry(cX * 2 + 0.016, 0.036, 0.016);
    backSlat.translate(0, sy, cZ1);
    frameParts.push({ geometry: bakeLocal(backSlat), material: pal.koplingWood });
  }
  const frontSlat = new THREE.BoxGeometry(cX * 2 + 0.016, 0.042, 0.016);
  frontSlat.translate(0, cY0 + 0.08, cZ0);
  frameParts.push({ geometry: bakeLocal(frontSlat), material: pal.koplingWood });

  for (const side of [-1, 1]) {
    for (const sz of [cZ0, cZ1]) {
      const cornerPost = new THREE.BoxGeometry(0.022, cY1 - cY0 + 0.025, 0.022);
      cornerPost.translate(side * cX, (cY0 + cY1) * 0.5, sz);
      frameParts.push({ geometry: bakeLocal(cornerPost), material: pal.koplingWood });
    }
  }

  // Blue Water Gallon + Manual Pump seated in front half of crate
  const gallonBody = new THREE.CylinderGeometry(0.105, 0.105, 0.22, 12);
  gallonBody.translate(0, cY0 + 0.12, -0.52);
  const gallonShoulder = new THREE.CylinderGeometry(0.035, 0.105, 0.075, 12);
  gallonShoulder.translate(0, cY0 + 0.265, -0.52);
  const pumpHead = new THREE.CylinderGeometry(0.032, 0.035, 0.10, 8);
  pumpHead.translate(0, cY0 + 0.345, -0.52);
  const pumpSpout = new THREE.BoxGeometry(0.018, 0.018, 0.085);
  pumpSpout.translate(0, cY0 + 0.365, -0.57);
  frameParts.push(
    { geometry: bakeLocal(gallonBody), material: pal.koplingGallon },
    { geometry: bakeLocal(gallonShoulder), material: pal.koplingGallon },
    { geometry: bakeLocal(pumpHead), material: pal.darkMetal },
    { geometry: bakeLocal(pumpSpout), material: pal.gsChrome }
  );

  // Two Thermos Flasks (Mint Green & Navy Blue) + Ice Jug in rear of crate
  const mintBody = new THREE.CylinderGeometry(0.068, 0.074, 0.31, 10);
  mintBody.translate(-0.095, cY0 + 0.165, -0.74);
  const mintCap = new THREE.CylinderGeometry(0.052, 0.068, 0.065, 10);
  mintCap.translate(-0.095, cY0 + 0.35, -0.74);
  const navyBody = new THREE.CylinderGeometry(0.065, 0.070, 0.28, 10);
  navyBody.translate(0.095, cY0 + 0.15, -0.71);
  const navyCap = new THREE.CylinderGeometry(0.048, 0.065, 0.055, 10);
  navyCap.translate(0.095, cY0 + 0.315, -0.71);
  const iceJug = new THREE.CylinderGeometry(0.068, 0.064, 0.19, 10);
  iceJug.translate(0, cY0 + 0.105, -0.86);
  frameParts.push(
    { geometry: bakeLocal(mintBody), material: pal.koplingThermosMint },
    { geometry: bakeLocal(mintCap), material: pal.koplingThermosMint },
    { geometry: bakeLocal(navyBody), material: pal.koplingThermosNavy },
    { geometry: bakeLocal(navyCap), material: pal.darkMetal },
    { geometry: bakeLocal(iceJug), material: pal.koplingGallon }
  );

  // Thin Hanging Coffee Sachet Strips (Rentengan Kopi Saset) outside crate rails
  const sachetMats = [
    pal.koplingSachetGreen,
    pal.koplingSachetYellow,
    pal.koplingSachetRed,
    pal.koplingSachetBlue,
  ];
  for (let row = 0; row < 2; row++) {
    const py = cY1 - 0.03 - row * 0.095;
    for (let i = 0; i < 6; i++) {
      const pz = -0.43 - i * 0.095;
      for (const side of [-1, 1]) {
        const pkt = new THREE.BoxGeometry(0.008, 0.085, 0.056);
        pkt.rotateZ(side * 0.06);
        pkt.translate(side * (cX + 0.016), py, pz);
        frameParts.push({ geometry: bakeLocal(pkt), material: sachetMats[(i + row) % sachetMats.length] });
      }
    }
    for (let j = 0; j < 4; j++) {
      const px = -0.125 + j * 0.083;
      const backPkt = new THREE.BoxGeometry(0.056, 0.085, 0.008);
      backPkt.rotateX(-0.06);
      backPkt.translate(px, py, cZ1 - 0.016);
      frameParts.push({ geometry: bakeLocal(backPkt), material: sachetMats[(j + row + 1) % sachetMats.length] });
    }
  }

  // Hanging Red Plastic Bag (Kresek Merah) attached to outer-right rear rail
  const redBag = new THREE.BoxGeometry(0.07, 0.21, 0.14);
  redBag.rotateZ(0.10);
  redBag.translate(-(cX + 0.032), 0.65, -0.80);
  frameParts.push(
    { geometry: bakeLocal(redBag), material: pal.koplingBagRed },
    {
      geometry: bakeLocal(createCylBetween([-(cX + 0.02), 0.74, -0.76], [-cX, cY0 + 0.03, -0.76], 0.006, 0.006, 5)),
      material: pal.koplingBagRed,
    },
    {
      geometry: bakeLocal(createCylBetween([-(cX + 0.02), 0.74, -0.84], [-cX, cY0 + 0.03, -0.84], 0.006, 0.006, 5)),
      material: pal.koplingBagRed,
    }
  );

  return {
    spec,
    frameParts,
    forkParts,
    frontWheelParts,
    rearWheelParts,
    crankParts,
    pedalRParts,
    pedalLParts,
  };
}

function buildGroupFromParts(
  parts: BakedPart[],
  isPlayer: boolean,
  spokesOut?: THREE.Mesh[]
): THREE.Group {
  const g = new THREE.Group();
  for (const p of parts) {
    const mat = p.isFixieFrame ? (isPlayer ? activeFixiePlayerMat : activeFixieNpcMat) : p.material;
    const mesh = new THREE.Mesh(p.geometry, mat);
    if (p.isSpoke && spokesOut) {
      spokesOut.push(mesh);
    }
    g.add(mesh);
  }
  return g;
}

export function instantiateBikeModel(
  template: BikeModelTemplate,
  isPlayer: boolean
): BikeModelInstance {
  const spokeMeshes: THREE.Mesh[] = [];
  const frameGroup = buildGroupFromParts(template.frameParts, isPlayer);
  const forkGroup = buildGroupFromParts(template.forkParts, isPlayer);
  const frontWheelGroup = buildGroupFromParts(template.frontWheelParts, isPlayer, spokeMeshes);
  const rearWheelGroup = buildGroupFromParts(template.rearWheelParts, isPlayer, spokeMeshes);
  const crankGroup = buildGroupFromParts(template.crankParts, isPlayer);
  const pedalRGroup = buildGroupFromParts(template.pedalRParts, isPlayer);
  const pedalLGroup = buildGroupFromParts(template.pedalLParts, isPlayer);

  pedalRGroup.position.copy(template.spec.pedalROffset);
  pedalLGroup.position.copy(template.spec.pedalLOffset);
  crankGroup.add(pedalRGroup, pedalLGroup);

  let jockeyUpper: THREE.Group | null = null;
  let jockeyLower: THREE.Group | null = null;
  if (template.jockeyUpperParts && template.jockeyLowerParts && template.jockeyUpperPos && template.jockeyLowerPos) {
    jockeyUpper = buildGroupFromParts(template.jockeyUpperParts, isPlayer);
    jockeyLower = buildGroupFromParts(template.jockeyLowerParts, isPlayer);
    jockeyUpper.position.copy(template.jockeyUpperPos);
    jockeyLower.position.copy(template.jockeyLowerPos);
    frameGroup.add(jockeyUpper, jockeyLower);
  }

  return {
    spec: template.spec,
    frameGroup,
    forkGroup,
    frontWheelGroup,
    rearWheelGroup,
    crankGroup,
    pedalRGroup,
    pedalLGroup,
    jockeyUpper,
    jockeyLower,
    spokeMeshes,
  };
}

const SKIP_LIVERY_HEX = new Set([
  0x181b22,
  0x151820,
  0x262a33,
  0x383e4a,
  0x3b2a20,
  0x1f2630,
  0xb87344,
  0xc69358,
  0x8b5a2b,
  0x38bdf8,
  0x2dd4bf,
  0x1e3a8a,
  0xe11d48,
  0x16a34a,
  0xfacc15,
  0xef4444,
  0x2563eb,
  0xe2e8f0,
  0x22262e, // pal.darkMetal (baskets, racks, calipers, hardware)
  0x1e232c, // pal.gsDark (stems, hoods, derailleurs, MTB bar)
  0xdbe2ea, // pal.metalSilver (handlebars, seatposts, kickstands, stays)
  0xdbe4ee, // pal.gsChrome (cups, pump spout, chrome derailleur plates)
  0xd4a029, // pal.mtbKashima (gold Kashima stanchions & dropper)
]);

export function applyBikeLivery(
  inst: BikeModelInstance | null,
  livery: { frameHex: number; accentHex: number } | null
): void {
  if (!inst) return;
  for (const grp of [inst.frameGroup, inst.forkGroup]) {
    grp.traverse((obj) => {
      if (!(obj instanceof THREE.Mesh)) return;
      if (!obj.userData.__origMat) {
        obj.userData.__origMat = obj.material;
      }
      const origMat = obj.userData.__origMat as THREE.Material;
      const prevMat = obj.material;
      if (!livery) {
        if (prevMat !== origMat && prevMat instanceof THREE.Material) prevMat.dispose();
        obj.material = origMat;
        return;
      }
      if (origMat instanceof THREE.MeshStandardMaterial) {
        const hex = origMat.color.getHex();
        if (SKIP_LIVERY_HEX.has(hex)) {
          if (prevMat !== origMat && prevMat instanceof THREE.Material) prevMat.dispose();
          obj.material = origMat;
          return;
        }
        const tinted = origMat.clone();
        tinted.color.setHex(
          hex === 0xdc2626 || hex === 0xff8c00 || hex === 0xd96b38 || hex === 0xeab308
            ? livery.accentHex
            : livery.frameHex
        );
        if (prevMat !== origMat && prevMat instanceof THREE.Material) prevMat.dispose();
        obj.material = tinted;
      }
    });
  }
}
