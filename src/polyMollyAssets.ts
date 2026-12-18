import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { clone as cloneSkeleton } from 'three/examples/jsm/utils/SkeletonUtils.js';
import { fetchCachedArrayBuffer } from './assetCache';

export interface PolyAssetTemplate {
  scene: THREE.Group;
  animations: THREE.AnimationClip[];
  size: THREE.Vector3;
  isSkinned: boolean;
}

export interface PolyCharacterInstance {
  group: THREE.Group;
  mixer: THREE.AnimationMixer;
  play: (clipName: string, speed?: number, startAtZero?: boolean) => void;
}

export const POLY_BUILDINGS = {
  apartment: 'buildings/apartment.glb',
  cornerApartment: 'buildings/corner-apartement.glb',
  convenienceStore: 'buildings/convenience-store.glb',
  factory: 'buildings/factory.glb',
  hospital: 'buildings/hospital.glb',
  house: 'buildings/house.glb',
  largeBuilding: 'buildings/large-building.glb',
  pitGarage: 'buildings/pit-garage.glb',
  pitGarage2: 'buildings/pit-garage-2.glb',
  reedMarketStall: 'buildings/reed-market-stall.glb',
  streetKiosk: 'buildings/street-kiosk.glb',
  ticketBooth: 'buildings/ticket-booth.glb',
  capeCod: 'buildings/cape-cod-house.glb',
  cottage: 'buildings/cottage.glb',
  craftsman: 'buildings/craftsman-house.glb',
  splitLevel: 'buildings/split-level-house.glb',
  mountainHut: 'buildings/mountain-hut.glb',
  mountainRestaurant: 'buildings/mountain-restaurant.glb',
} as const;

export const POLY_CHARACTERS = {
  arcadeTeen: 'characters/female-arcadeteen.glb',
  jogger: 'characters/female-jogger.glb',
  studentF: 'characters/female-studentf.glb',
  suburbanMom: 'characters/female-suburbanmom.glb',
  femaleTraveller: 'characters/female-traveller.glb',
  constructionWorker: 'characters/male-constructionworker.glb',
  deckhand: 'characters/male-deckhand.glb',
  deliveryMan: 'characters/delivery-man.glb',
  gymMember: 'characters/male-gymmember.glb',
  policeOfficer: 'characters/police-officer.glb',
  referee: 'characters/male-referee.glb',
  maleTraveller: 'characters/male-traveller.glb',
} as const;

export const ALL_POLY_CHARACTER_PATHS: readonly string[] = Object.values(POLY_CHARACTERS);

export const POLY_MOUNTAIN_CHARACTERS = {
  camperMan1: 'mountain_characters/camper_man-1.glb',
  camperMan2: 'mountain_characters/camper-man-2.glb',
  camperMan3: 'mountain_characters/camper-man-3.glb',
  camperWoman1: 'mountain_characters/camper-woman-1.glb',
  camperWoman2: 'mountain_characters/camper-woman-2.glb',
} as const;

export const ALL_POLY_MOUNTAIN_CHARACTER_PATHS: readonly string[] =
  Object.values(POLY_MOUNTAIN_CHARACTERS);

export const POLY_TREES = {
  deadTree: 'tree/dead-tree.glb',
  coconutPalm: 'tree/palm-tree-coconut-palm.glb',
  palm: 'tree/palm-tree.glb',
  stonePine: 'tree/stone-pine.glb',
  tree: 'tree/tree.glb',
  bush: 'tree/tropical-bush.glb',
} as const;

export const POLY_UTILITIES = {
  amberRock: 'utilities/amber-rock.glb',
  bikeRack: 'utilities/bike-rack.glb',
  busShelter: 'utilities/bus-shelter.glb',
  carriage: 'utilities/carriage.glb',
  crosswalk: 'utilities/crosswalk.glb',
  curbCorner: 'utilities/curb-corner.glb',
  drainCover: 'utilities/drain-cover.glb',
  groundMarkingArrow: 'utilities/ground-marking-arrow.glb',
  groundMarkingLine: 'utilities/ground-marking-line.glb',
  groundTileDirt: 'utilities/ground-tile-dirt.glb',
  groundTileGrass: 'utilities/ground-tile-grass.glb',
  groundTileGravel: 'utilities/ground-tile-gravel.glb',
  groundTileSand: 'utilities/ground-tile-sand.glb',
  groundTileWater: 'utilities/ground-tile-water.glb',
  hamburger: 'utilities/hamburger.glb',
  helmet: 'utilities/helmet.glb',
  pavingTile: 'utilities/paving-tile.glb',
  rock: 'utilities/rock.glb',
  rockArch: 'utilities/rock-arch.glb',
  sodaBottle: 'utilities/soda-bottle.glb',
  sodaCup: 'utilities/soda-cup.glb',
  speedBump: 'utilities/speed-bump.glb',
  streetBench: 'utilities/street-bench.glb',
  trafficCone: 'utilities/traffic-cone.glb',
  trafficLight: 'utilities/traffic-light.glb',
  triangleSignBoardWarning: 'utilities/triangle-sign-board-warning.glb',
  windSock: 'utilities/wind-sock.glb',
} as const;

export const POLY_ANIMALS = {
  cat: 'animals/cat.glb',
  chicken: 'animals/chicken.glb',
  crocodile: 'animals/crocodile.glb',
  dog: 'animals/dog.glb',
  pig: 'animals/pig.glb',
} as const;

export const POLY_CYCLISTS = {
  'cyclist-1': 'cyclists/cyclist-1.glb',
  'cyclist-2': 'cyclists/cyclist-2.glb',
  'cyclist-3': 'cyclists/cyclist-3.glb',
  'cyclist-4': 'cyclists/cyclist-4.glb',
  'cyclist-female-1': 'cyclists/cyclist-female-1.glb',
  'cyclist-female-2': 'cyclists/cyclist-female-2.glb',
  'cyclist-female-3': 'cyclists/cyclist-female-3.glb',
  'cyclist-female-4': 'cyclists/cyclist-female-4.glb',
} as const;

export const ALL_CYCLIST_IDS = [
  'cyclist-1',
  'cyclist-2',
  'cyclist-3',
  'cyclist-4',
  'cyclist-female-1',
  'cyclist-female-2',
  'cyclist-female-3',
  'cyclist-female-4',
] as const;

export const CYCLIST_CATALOG = [
  { id: 'cyclist-1', name: 'Raka', relPath: 'cyclists/cyclist-1.glb' },
  { id: 'cyclist-2', name: 'Bima', relPath: 'cyclists/cyclist-2.glb' },
  { id: 'cyclist-3', name: 'Dimas', relPath: 'cyclists/cyclist-3.glb' },
  { id: 'cyclist-4', name: 'Fajar', relPath: 'cyclists/cyclist-4.glb' },
  { id: 'cyclist-female-1', name: 'Nadia', relPath: 'cyclists/cyclist-female-1.glb' },
  { id: 'cyclist-female-2', name: 'Sinta', relPath: 'cyclists/cyclist-female-2.glb' },
  { id: 'cyclist-female-3', name: 'Clara', relPath: 'cyclists/cyclist-female-3.glb' },
  { id: 'cyclist-female-4', name: 'Putri', relPath: 'cyclists/cyclist-female-4.glb' },
] as const;

export const POLY_VEHICLES = {
  carBody: 'vehicles/car-body.glb',
  chopper: 'vehicles/chopper-motorcycle.glb',
  companyCar: 'vehicles/company-car.glb',
  courierScooter: 'vehicles/courier-scooter.glb',
  gtCar: 'vehicles/gt-car.glb',
  passengerCar: 'vehicles/passenger-car.glb',
  patrolCar: 'vehicles/patrol-car.glb',
  policeMoto: 'vehicles/police-motorcycle.glb',
  superbike: 'vehicles/superbike.glb',
  truck: 'vehicles/truck.glb',
  plane: 'vehicles/plane.glb',
} as const;

export const POLY_WATERCRAFT = {
  bananaBoat: 'buildings/banana-boat.glb',
  speedboat: 'buildings/speedboat.glb',
  boat: 'buildings/boat.glb',
} as const;

// Normalize static GLB models whose native front entrance/porch faces -Z instead of +Z
const POLY_FRONT_YAW_OFFSET: Partial<Record<string, number>> = {
  [POLY_BUILDINGS.largeBuilding]: Math.PI,
  [POLY_BUILDINGS.house]: Math.PI,
  [POLY_UTILITIES.speedBump]: Math.PI * 0.5,
};

const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);
const templateCache = new Map<string, Promise<PolyAssetTemplate>>();

function normalizeMaterialForNoEnvMap(mat: THREE.Material): void {
  if (mat instanceof THREE.MeshStandardMaterial) {
    mat.metalness = Math.min(mat.metalness, 0.42);
    mat.roughness = Math.max(mat.roughness, 0.36);
  }
}

export function loadPolyAsset(relPath: string): Promise<PolyAssetTemplate> {
  const existing = templateCache.get(relPath);
  if (existing) return existing;

  const url = `./assets/object/${relPath}`;
  const promise = fetchCachedArrayBuffer(url)
    .then(
      (buffer) =>
        new Promise<PolyAssetTemplate>((resolve, reject) => {
          loader.parse(
            buffer,
            '',
            (gltf) => {
              const root = gltf.scene;
              let isSkinned = false;
              const skinnedMeshes: THREE.SkinnedMesh[] = [];

              root.traverse((obj) => {
                if (obj instanceof THREE.SkinnedMesh) {
                  isSkinned = true;
                  if (obj.visible) skinnedMeshes.push(obj);
                }
                if (obj instanceof THREE.Mesh) {
                  if (/^col_/i.test(obj.name)) {
                    obj.visible = false;
                  }
                  if (Array.isArray(obj.material)) {
                    obj.material.forEach(normalizeMaterialForNoEnvMap);
                  } else if (obj.material) {
                    normalizeMaterialForNoEnvMap(obj.material);
                  }
                }
              });

              // Collapse multi-part SkinnedMeshes (20 draw calls -> 1 draw call per character)
              if (skinnedMeshes.length > 1) {
                try {
                  const base = skinnedMeshes[0];
                  const baseMat = base.material;
                  const baseSkel = base.skeleton;
                  const allCompatible =
                    !Array.isArray(baseMat) &&
                    skinnedMeshes.every((sm) => sm.material === baseMat && sm.skeleton === baseSkel);
                  if (allCompatible) {
                    const geos = skinnedMeshes.map((sm) => sm.geometry.clone());
                    const merged = mergeGeometries(geos, false);
                    for (const g of geos) g.dispose();
                    if (merged) {
                      merged.computeBoundingSphere();
                      base.geometry = merged;
                      for (let i = 1; i < skinnedMeshes.length; i++) {
                        skinnedMeshes[i].removeFromParent();
                      }
                    }
                  }
                } catch {
                  // Keep unmerged sub-meshes on unexpected attribute mismatch
                }
              }

              const wrapper = new THREE.Group();
              wrapper.add(root);

              if (!isSkinned) {
                const yawFix = POLY_FRONT_YAW_OFFSET[relPath];
                if (yawFix) {
                  root.rotation.y += yawFix;
                  root.updateMatrixWorld(true);
                }
              }

              const box = new THREE.Box3().setFromObject(root);
              const size = new THREE.Vector3();
              box.getSize(size);

              if (!isSkinned && isFinite(box.min.y)) {
                const center = new THREE.Vector3();
                box.getCenter(center);
                root.position.x -= center.x;
                root.position.z -= center.z;
                root.position.y -= box.min.y;
              }

              resolve({
                scene: wrapper,
                animations: gltf.animations || [],
                size,
                isSkinned,
              });
            },
            (err) => {
              reject(err);
            }
          );
        })
    )
    .catch((err) => {
      templateCache.delete(relPath);
      throw err;
    });

  templateCache.set(relPath, promise);
  return promise;
}

export const ALL_POLY_ASSET_PATHS: readonly string[] = Array.from(
  new Set<string>([
    ...Object.values(POLY_BUILDINGS),
    ...Object.values(POLY_CHARACTERS),
    ...Object.values(POLY_MOUNTAIN_CHARACTERS),
    ...Object.values(POLY_CYCLISTS),
    ...Object.values(POLY_TREES),
    ...Object.values(POLY_ANIMALS),
    ...Object.values(POLY_UTILITIES),
    ...Object.values(POLY_VEHICLES),
    ...Object.values(POLY_WATERCRAFT),
  ])
);

export const DOWNHILL_POLY_ASSET_PATHS: readonly string[] = Array.from(
  new Set<string>([
    POLY_BUILDINGS.mountainHut,
    POLY_BUILDINGS.mountainRestaurant,
    ...ALL_POLY_MOUNTAIN_CHARACTER_PATHS,
    POLY_TREES.stonePine,
    POLY_TREES.deadTree,
    POLY_TREES.bush,
    POLY_UTILITIES.amberRock,
    POLY_UTILITIES.groundTileDirt,
    POLY_UTILITIES.groundTileGrass,
    POLY_UTILITIES.groundTileGravel,
    POLY_UTILITIES.rock,
    POLY_UTILITIES.rockArch,
    POLY_UTILITIES.windSock,
    POLY_UTILITIES.bikeRack,
    POLY_UTILITIES.streetBench,
    POLY_VEHICLES.plane,
    POLY_ANIMALS.pig,
    POLY_ANIMALS.dog,
    POLY_ANIMALS.chicken,
  ])
);

const ROAD_VEHICLE_PATHS: readonly string[] = Object.values(POLY_VEHICLES).filter(
  (p) => p !== POLY_VEHICLES.plane
);

export const BOOT_POLY_ASSET_PATHS: readonly string[] = Array.from(
  new Set<string>([
    ...Object.values(POLY_CYCLISTS),
    POLY_CHARACTERS.deliveryMan,
    POLY_UTILITIES.helmet,
    POLY_UTILITIES.hamburger,
    POLY_UTILITIES.sodaCup,
    POLY_UTILITIES.sodaBottle,
  ])
);

export const RACE_POLY_ASSET_PATHS: readonly string[] = Array.from(
  new Set<string>([
    POLY_BUILDINGS.apartment,
    POLY_BUILDINGS.cornerApartment,
    POLY_BUILDINGS.convenienceStore,
    POLY_BUILDINGS.factory,
    POLY_BUILDINGS.house,
    POLY_BUILDINGS.largeBuilding,
    POLY_BUILDINGS.pitGarage,
    POLY_BUILDINGS.pitGarage2,
    POLY_BUILDINGS.reedMarketStall,
    POLY_BUILDINGS.streetKiosk,
    POLY_BUILDINGS.capeCod,
    POLY_BUILDINGS.cottage,
    POLY_BUILDINGS.craftsman,
    POLY_BUILDINGS.splitLevel,
    ...ALL_POLY_CHARACTER_PATHS,
    POLY_TREES.tree,
    POLY_TREES.palm,
    POLY_TREES.coconutPalm,
    POLY_TREES.bush,
    POLY_UTILITIES.busShelter,
    POLY_UTILITIES.carriage,
    POLY_UTILITIES.crosswalk,
    POLY_UTILITIES.drainCover,
    POLY_UTILITIES.groundMarkingArrow,
    POLY_UTILITIES.groundMarkingLine,
    POLY_UTILITIES.groundTileDirt,
    POLY_UTILITIES.groundTileGrass,
    POLY_UTILITIES.groundTileGravel,
    POLY_UTILITIES.pavingTile,
    POLY_UTILITIES.speedBump,
    POLY_UTILITIES.streetBench,
    POLY_UTILITIES.trafficCone,
    POLY_UTILITIES.trafficLight,
    POLY_UTILITIES.triangleSignBoardWarning,
    POLY_ANIMALS.cat,
    ...ROAD_VEHICLE_PATHS,
  ])
);

export const FREEROAM_POLY_ASSET_PATHS: readonly string[] = Array.from(
  new Set<string>([
    POLY_BUILDINGS.apartment,
    POLY_BUILDINGS.cornerApartment,
    POLY_BUILDINGS.convenienceStore,
    POLY_BUILDINGS.factory,
    POLY_BUILDINGS.hospital,
    POLY_BUILDINGS.house,
    POLY_BUILDINGS.largeBuilding,
    POLY_BUILDINGS.pitGarage,
    POLY_BUILDINGS.pitGarage2,
    POLY_BUILDINGS.reedMarketStall,
    POLY_BUILDINGS.streetKiosk,
    POLY_BUILDINGS.ticketBooth,
    POLY_BUILDINGS.capeCod,
    POLY_BUILDINGS.cottage,
    POLY_BUILDINGS.craftsman,
    POLY_BUILDINGS.splitLevel,
    ...ALL_POLY_CHARACTER_PATHS,
    POLY_TREES.tree,
    POLY_TREES.palm,
    POLY_TREES.coconutPalm,
    POLY_TREES.bush,
    POLY_TREES.deadTree,
    POLY_UTILITIES.bikeRack,
    POLY_UTILITIES.busShelter,
    POLY_UTILITIES.carriage,
    POLY_UTILITIES.crosswalk,
    POLY_UTILITIES.curbCorner,
    POLY_UTILITIES.drainCover,
    POLY_UTILITIES.groundMarkingArrow,
    POLY_UTILITIES.groundMarkingLine,
    POLY_UTILITIES.groundTileDirt,
    POLY_UTILITIES.groundTileGrass,
    POLY_UTILITIES.groundTileGravel,
    POLY_UTILITIES.groundTileSand,
    POLY_UTILITIES.groundTileWater,
    POLY_UTILITIES.pavingTile,
    POLY_UTILITIES.rock,
    POLY_UTILITIES.speedBump,
    POLY_UTILITIES.streetBench,
    POLY_UTILITIES.trafficCone,
    POLY_UTILITIES.trafficLight,
    POLY_UTILITIES.triangleSignBoardWarning,
    ...Object.values(POLY_ANIMALS),
    ...ROAD_VEHICLE_PATHS,
    ...Object.values(POLY_WATERCRAFT),
  ])
);

export async function preloadPolyAssets(
  relPaths: readonly string[],
  onProgress?: (loaded: number, total: number) => void,
  concurrency = 6
): Promise<void> {
  const unique = Array.from(new Set(relPaths));
  const total = unique.length;
  if (total === 0) {
    onProgress?.(0, 0);
    return;
  }

  let nextIdx = 0;
  let done = 0;

  const worker = async (): Promise<void> => {
    while (nextIdx < total) {
      const p = unique[nextIdx++];
      try {
        await loadPolyAsset(p);
      } catch {
        // Don't block boot if a single optional asset fails
      }
      done++;
      onProgress?.(done, total);
    }
  };

  const workers = Array.from({ length: Math.min(concurrency, total) }, () => worker());
  await Promise.all(workers);
}

export function instantiatePolyStatic(
  tpl: PolyAssetTemplate,
  scale = 1
): { group: THREE.Group; wheels: THREE.Object3D[] } {
  const cloned = tpl.scene.clone(true);
  cloned.scale.setScalar(scale);
  const wheels: THREE.Object3D[] = [];
  cloned.traverse((obj) => {
    if (/^wheel_/i.test(obj.name)) {
      wheels.push(obj);
    }
  });
  return { group: cloned, wheels };
}

let sharedCyclistExtraClipsPromise: Promise<THREE.AnimationClip[]> | null = null;

export function loadSharedCyclistExtraClips(): Promise<THREE.AnimationClip[]> {
  if (sharedCyclistExtraClipsPromise) return sharedCyclistExtraClipsPromise;
  sharedCyclistExtraClipsPromise = loadPolyAsset(POLY_CHARACTERS.deliveryMan)
    .then((tpl) => {
      const wanted = new Set(['relaxed', 'drink', 'eat', 'jog']);
      return tpl.animations
        .filter((c) => wanted.has(c.name.toLowerCase()))
        .map((clip) => {
          const cloned = clip.clone();
          cloned.tracks = cloned.tracks.filter(
            (t) => !(t.name.endsWith('.position') && /hips/i.test(t.name))
          );
          return cloned;
        });
    })
    .catch(() => []);
  return sharedCyclistExtraClipsPromise;
}

export function instantiatePolyCharacter(
  tpl: PolyAssetTemplate,
  defaultClip = 'idle',
  scale = 1,
  timeScale = 1,
  extraClips: readonly THREE.AnimationClip[] = []
): PolyCharacterInstance {
  const cloned = cloneSkeleton(tpl.scene) as THREE.Group;
  cloned.scale.setScalar(scale);

  const mixer = new THREE.AnimationMixer(cloned);
  let activeAction: THREE.AnimationAction | null = null;

  const findClip = (name: string): THREE.AnimationClip | undefined => {
    const lower = name.toLowerCase();
    return (
      tpl.animations.find((c) => c.name.toLowerCase() === lower) ||
      extraClips.find((c) => c.name.toLowerCase() === lower) ||
      tpl.animations.find((c) => c.name.toLowerCase().includes(lower)) ||
      extraClips.find((c) => c.name.toLowerCase().includes(lower)) ||
      tpl.animations.find((c) => c.name.toLowerCase() === 'idle') ||
      tpl.animations[0]
    );
  };

  const play = (clipName: string, speed = timeScale, startAtZero = false): void => {
    const clip = findClip(clipName);
    if (!clip) return;
    const next = mixer.clipAction(clip);
    next.setEffectiveTimeScale(speed);
    if (activeAction && activeAction !== next) {
      activeAction.fadeOut(0.2);
      next.reset().fadeIn(0.2).play();
    } else if (!activeAction) {
      next.reset().setEffectiveWeight(1).play();
    }
    next.time = startAtZero ? 0 : Math.random() * Math.max(0.1, clip.duration);
    activeAction = next;
  };

  play(defaultClip, timeScale, defaultClip === 'drink' || defaultClip === 'wave');
  return { group: cloned, mixer, play };
}

export interface PolyInstanceTransform {
  x: number;
  y: number;
  z: number;
  rotY: number;
  rotX?: number;
  rotZ?: number;
  scale: number;
  scaleX?: number;
  scaleY?: number;
  scaleZ?: number;
}

function addInstancedBucket(
  geo: THREE.BufferGeometry,
  material: THREE.Material | THREE.Material[],
  transforms: PolyInstanceTransform[],
  dummy: THREE.Object3D,
  parent: THREE.Object3D
): void {
  const inst = new THREE.InstancedMesh(geo, material, transforms.length);
  for (let i = 0; i < transforms.length; i++) {
    const t = transforms[i];
    dummy.position.set(t.x, t.y, t.z);
    dummy.rotation.order = 'YXZ';
    dummy.rotation.set(t.rotX ?? 0, t.rotY, t.rotZ ?? 0);
    dummy.scale.set(t.scaleX ?? t.scale, t.scaleY ?? t.scale, t.scaleZ ?? t.scale);
    dummy.updateMatrix();
    inst.setMatrixAt(i, dummy.matrix);
  }
  inst.instanceMatrix.needsUpdate = true;
  inst.computeBoundingBox();
  inst.computeBoundingSphere();
  inst.frustumCulled = true;
  inst.matrixAutoUpdate = false;
  inst.updateMatrix();
  parent.add(inst);
}

function buildStaticInstancedMesh(
  geo: THREE.BufferGeometry,
  material: THREE.Material | THREE.Material[],
  transforms: PolyInstanceTransform[],
  dummy: THREE.Object3D,
  parent: THREE.Object3D
): void {
  if (transforms.length >= 24) {
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    for (let i = 0; i < transforms.length; i++) {
      const t = transforms[i];
      if (t.x < minX) minX = t.x;
      if (t.x > maxX) maxX = t.x;
      if (t.z < minZ) minZ = t.z;
      if (t.z > maxZ) maxZ = t.z;
    }
    if (Math.max(maxX - minX, maxZ - minZ) > 220) {
      const buckets = new Map<string, PolyInstanceTransform[]>();
      for (let i = 0; i < transforms.length; i++) {
        const t = transforms[i];
        const key = `${Math.floor(t.x / 180)}_${Math.floor(t.z / 180)}`;
        let list = buckets.get(key);
        if (!list) {
          list = [];
          buckets.set(key, list);
        }
        list.push(t);
      }
      for (const bucket of buckets.values()) {
        addInstancedBucket(geo, material, bucket, dummy, parent);
      }
      return;
    }
  }
  addInstancedBucket(geo, material, transforms, dummy, parent);
}

function dequantizeAttribute(
  attr: THREE.BufferAttribute | THREE.InterleavedBufferAttribute
): THREE.BufferAttribute {
  const itemSize = attr.itemSize;
  const count = attr.count;
  const out = new Float32Array(count * itemSize);
  for (let i = 0; i < count; i++) {
    const base = i * itemSize;
    if (itemSize >= 1) out[base] = attr.getX(i);
    if (itemSize >= 2) out[base + 1] = attr.getY(i);
    if (itemSize >= 3) out[base + 2] = attr.getZ(i);
    if (itemSize >= 4) out[base + 3] = attr.getW(i);
  }
  return new THREE.BufferAttribute(out, itemSize, false);
}

function cloneBakedGeometry(mesh: THREE.Mesh): THREE.BufferGeometry {
  const geo = mesh.geometry.clone();
  for (const name of ['position', 'normal', 'uv'] as const) {
    const attr = geo.getAttribute(name);
    if (
      attr &&
      (attr.normalized ||
        !(attr.array instanceof Float32Array) ||
        (attr as THREE.InterleavedBufferAttribute).isInterleavedBufferAttribute)
    ) {
      geo.setAttribute(name, dequantizeAttribute(attr));
    }
  }
  geo.applyMatrix4(mesh.matrixWorld);
  geo.computeBoundingBox();
  geo.computeBoundingSphere();
  return geo;
}

export function buildInstancedPolyModel(
  relPath: string,
  transforms: PolyInstanceTransform[],
  parent: THREE.Object3D
): void {
  if (transforms.length === 0) return;
  void loadPolyAsset(relPath)
    .then((tpl) => {
      tpl.scene.updateMatrixWorld(true);
      const meshes: THREE.Mesh[] = [];
      tpl.scene.traverse((obj) => {
        if (obj instanceof THREE.Mesh && obj.visible && !(obj instanceof THREE.SkinnedMesh)) {
          meshes.push(obj);
        }
      });

      const dummy = new THREE.Object3D();
      const singleMatBuckets = new Map<THREE.Material, THREE.Mesh[]>();
      const multiMatMeshes: THREE.Mesh[] = [];

      for (const mesh of meshes) {
        if (Array.isArray(mesh.material)) {
          multiMatMeshes.push(mesh);
        } else if (mesh.material) {
          let list = singleMatBuckets.get(mesh.material);
          if (!list) {
            list = [];
            singleMatBuckets.set(mesh.material, list);
          }
          list.push(mesh);
        }
      }

      for (const [mat, group] of singleMatBuckets) {
        if (group.length === 1) {
          const geo = cloneBakedGeometry(group[0]);
          buildStaticInstancedMesh(geo, mat, transforms, dummy, parent);
          continue;
        }

        const bakedGeos = group.map((m) => {
          const cloned = cloneBakedGeometry(m);
          return cloned.index ? cloned.toNonIndexed() : cloned;
        });

        const allHaveUv = bakedGeos.every((g) => Boolean(g.getAttribute('uv')));
        const normalizedGeos = bakedGeos.map((g) => {
          for (const attr of Object.keys(g.attributes)) {
            if (attr !== 'position' && attr !== 'normal' && !(allHaveUv && attr === 'uv')) {
              g.deleteAttribute(attr);
            }
          }
          if (!g.getAttribute('normal')) g.computeVertexNormals();
          return g;
        });

        let merged: THREE.BufferGeometry | null = null;
        try {
          merged = mergeGeometries(normalizedGeos, false);
        } catch {
          merged = null;
        }
        for (const g of normalizedGeos) g.dispose();

        if (merged) {
          merged.computeBoundingBox();
          merged.computeBoundingSphere();
          buildStaticInstancedMesh(merged, mat, transforms, dummy, parent);
        } else {
          for (const m of group) {
            const geo = cloneBakedGeometry(m);
            buildStaticInstancedMesh(geo, mat, transforms, dummy, parent);
          }
        }
      }

      for (const mesh of multiMatMeshes) {
        const geo = cloneBakedGeometry(mesh);
        buildStaticInstancedMesh(geo, mesh.material, transforms, dummy, parent);
      }
    })
    .catch(() => { });
}

export interface PolyDriverSpec {
  charPath: string;
  clip: 'drive_low' | 'sit' | 'sit_low';
  pos: [number, number, number];
  scale: number;
  rotY?: number;
}

export function attachSeatedPolyCharacter(
  parent: THREE.Object3D,
  spec: PolyDriverSpec
): void {
  void loadPolyAsset(spec.charPath)
    .then((tpl) => {
      const char = instantiatePolyCharacter(tpl, spec.clip, spec.scale, 1.0);
      char.group.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
      char.group.rotation.y = spec.rotY ?? 0;
      char.mixer.update(0.25);
      parent.add(char.group);
    })
    .catch(() => { });
}

export interface PolyMixamoRig {
  hips?: THREE.Bone;
  spine?: THREE.Bone;
  spine1?: THREE.Bone;
  spine2?: THREE.Bone;
  neck?: THREE.Bone;
  head?: THREE.Bone;
  leftShoulder?: THREE.Bone;
  leftArm?: THREE.Bone;
  leftForeArm?: THREE.Bone;
  leftHand?: THREE.Bone;
  rightShoulder?: THREE.Bone;
  rightArm?: THREE.Bone;
  rightForeArm?: THREE.Bone;
  rightHand?: THREE.Bone;
  leftUpLeg?: THREE.Bone;
  leftLeg?: THREE.Bone;
  leftFoot?: THREE.Bone;
  rightUpLeg?: THREE.Bone;
  rightLeg?: THREE.Bone;
  rightFoot?: THREE.Bone;
  restHipsPos: THREE.Vector3;
  upperArmLen: number;
  foreArmLen: number;
  thighLen: number;
  shinLen: number;
}

export function extractPolyMixamoRig(group: THREE.Object3D): PolyMixamoRig {
  const rig: PolyMixamoRig = {
    restHipsPos: new THREE.Vector3(0, 0.93, 0),
    upperArmLen: 0.258,
    foreArmLen: 0.187,
    thighLen: 0.268,
    shinLen: 0.374,
  };

  group.traverse((obj) => {
    if (!(obj as THREE.Bone).isBone) return;
    const bone = obj as THREE.Bone;
    const key = bone.name.replace(/^mixamorig:?/i, '').toLowerCase();
    switch (key) {
      case 'hips':
        rig.hips = bone;
        rig.restHipsPos.copy(bone.position);
        break;
      case 'spine':
        rig.spine = bone;
        break;
      case 'spine1':
        rig.spine1 = bone;
        break;
      case 'spine2':
        rig.spine2 = bone;
        break;
      case 'neck':
        rig.neck = bone;
        break;
      case 'head':
        rig.head = bone;
        break;
      case 'leftshoulder':
        rig.leftShoulder = bone;
        break;
      case 'leftarm':
        rig.leftArm = bone;
        break;
      case 'leftforearm':
        rig.leftForeArm = bone;
        rig.upperArmLen = Math.max(0.15, bone.position.length());
        break;
      case 'lefthand':
        rig.leftHand = bone;
        rig.foreArmLen = Math.max(0.12, bone.position.length());
        break;
      case 'rightshoulder':
        rig.rightShoulder = bone;
        break;
      case 'rightarm':
        rig.rightArm = bone;
        break;
      case 'rightforearm':
        rig.rightForeArm = bone;
        break;
      case 'righthand':
        rig.rightHand = bone;
        break;
      case 'leftupleg':
        rig.leftUpLeg = bone;
        break;
      case 'leftleg':
        rig.leftLeg = bone;
        rig.thighLen = Math.max(0.18, bone.position.length());
        break;
      case 'leftfoot':
        rig.leftFoot = bone;
        rig.shinLen = Math.max(0.22, bone.position.length());
        break;
      case 'rightupleg':
        rig.rightUpLeg = bone;
        break;
      case 'rightleg':
        rig.rightLeg = bone;
        break;
      case 'rightfoot':
        rig.rightFoot = bone;
        break;
    }
  });

  return rig;
}

export interface TwoWheelerPoseInput {
  seatPos: THREE.Vector3;
  leftGrip: THREE.Vector3;
  rightGrip: THREE.Vector3;
  leftFoot: THREE.Vector3;
  rightFoot: THREE.Vector3;
  torsoLean: number;
  hipsRoll?: number;
  steerYaw?: number;
  headYaw?: number;
  headRoll?: number;
  legStretch?: number;
  armStretch?: number;
  hipsYaw?: number;
  uprightBlend?: number;
  rightLegPole?: THREE.Vector3;
}

const _ikRoot = new THREE.Vector3();
const _ikToTarget = new THREE.Vector3();
const _ikDir = new THREE.Vector3();
const _ikPole = new THREE.Vector3();
const _ikJoint = new THREE.Vector3();
const _ikUDir = new THREE.Vector3();
const _ikLDir = new THREE.Vector3();
const _ikLocalDir = new THREE.Vector3();
const _ikPosTmp = new THREE.Vector3();
const _ikScaleTmp = new THREE.Vector3();
const _ikQParent = new THREE.Quaternion();
const _ikQParentInv = new THREE.Quaternion();
const _ikQUpper = new THREE.Quaternion();
const _ikQUpperInv = new THREE.Quaternion();

const REST_ARM_L = new THREE.Vector3(1, 0, 0);
const REST_ARM_R = new THREE.Vector3(-1, 0, 0);
const REST_LEG = new THREE.Vector3(0, -1, 0);
const POLE_ARM_L = new THREE.Vector3(0.55, -0.82, -0.15);
const POLE_ARM_R = new THREE.Vector3(-0.55, -0.82, -0.15);
const POLE_LEG_L = new THREE.Vector3(0.14, 0.08, 1.0);
const POLE_LEG_R = new THREE.Vector3(-0.14, 0.08, 1.0);

function syncLocalMatrices(node: THREE.Object3D, isRoot = false): void {
  node.updateMatrix();
  if (isRoot) {
    node.matrixWorld.copy(node.matrix);
  } else if (node.parent) {
    node.matrixWorld.multiplyMatrices(node.parent.matrixWorld, node.matrix);
  }
  const ch = node.children;
  for (let i = 0; i < ch.length; i++) {
    syncLocalMatrices(ch[i], false);
  }
}

function solveChain2Bone(
  upperBone: THREE.Bone | undefined,
  lowerBone: THREE.Bone | undefined,
  endBone: THREE.Bone | undefined,
  targetPos: THREE.Vector3,
  restDir: THREE.Vector3,
  L1: number,
  L2: number,
  poleDir: THREE.Vector3,
  keepEndLevel: boolean
): void {
  if (!upperBone || !lowerBone || !upperBone.parent) return;

  _ikRoot.setFromMatrixPosition(upperBone.matrixWorld);
  _ikToTarget.subVectors(targetPos, _ikRoot);
  const rawDist = _ikToTarget.length();
  if (rawDist < 1e-4) return;

  const dist = THREE.MathUtils.clamp(rawDist, Math.abs(L1 - L2) + 0.015, L1 + L2 - 0.008);
  _ikDir.copy(_ikToTarget).multiplyScalar(1 / rawDist);

  _ikPole.copy(poleDir).addScaledVector(_ikDir, -poleDir.dot(_ikDir));
  if (_ikPole.lengthSq() < 1e-6) {
    _ikPole.set(0, 1, 0).addScaledVector(_ikDir, -_ikDir.y);
  }
  _ikPole.normalize();

  const a = (L1 * L1 - L2 * L2 + dist * dist) / (2 * dist);
  const h = Math.sqrt(Math.max(0, L1 * L1 - a * a));
  _ikJoint.copy(_ikRoot).addScaledVector(_ikDir, a).addScaledVector(_ikPole, h);

  _ikUDir.subVectors(_ikJoint, _ikRoot).normalize();
  _ikLDir.subVectors(targetPos, _ikJoint);
  if (_ikLDir.lengthSq() < 1e-6) {
    _ikLDir.copy(_ikDir);
  } else {
    _ikLDir.normalize();
  }

  upperBone.parent.matrixWorld.decompose(_ikPosTmp, _ikQParent, _ikScaleTmp);
  _ikQParentInv.copy(_ikQParent).invert();
  _ikLocalDir.copy(_ikUDir).applyQuaternion(_ikQParentInv).normalize();
  upperBone.quaternion.setFromUnitVectors(restDir, _ikLocalDir);

  upperBone.updateMatrix();
  upperBone.matrixWorld.multiplyMatrices(upperBone.parent.matrixWorld, upperBone.matrix);

  upperBone.matrixWorld.decompose(_ikPosTmp, _ikQUpper, _ikScaleTmp);
  _ikQUpperInv.copy(_ikQUpper).invert();
  _ikLocalDir.copy(_ikLDir).applyQuaternion(_ikQUpperInv);
  _ikLocalDir.x /= Math.max(0.1, upperBone.scale.x);
  _ikLocalDir.y /= Math.max(0.1, upperBone.scale.y);
  _ikLocalDir.z /= Math.max(0.1, upperBone.scale.z);
  _ikLocalDir.normalize();
  lowerBone.quaternion.setFromUnitVectors(restDir, _ikLocalDir);

  lowerBone.updateMatrix();
  lowerBone.matrixWorld.multiplyMatrices(upperBone.matrixWorld, lowerBone.matrix);

  if (keepEndLevel && endBone) {
    lowerBone.matrixWorld.decompose(_ikPosTmp, _ikQUpper, _ikScaleTmp);
    endBone.quaternion.copy(_ikQUpper).invert();
    endBone.updateMatrix();
  }
}

export function posePolyRiderOnTwoWheeler(
  riderGroup: THREE.Object3D,
  rig: PolyMixamoRig,
  scale: number,
  pose: TwoWheelerPoseInput
): void {
  riderGroup.position.set(
    pose.seatPos.x - rig.restHipsPos.x * scale,
    pose.seatPos.y - rig.restHipsPos.y * scale,
    pose.seatPos.z - rig.restHipsPos.z * scale
  );

  const steerYaw = pose.steerYaw ?? 0;
  const headYaw = pose.headYaw ?? 0;
  const upright = pose.uprightBlend ?? 0;
  const hipsPitch = 0.18 * (1 - upright) + pose.torsoLean * 0.35;
  const totalPitch = 0.18 * (1 - upright) + pose.torsoLean;
  const protract = THREE.MathUtils.clamp(0.18 + pose.torsoLean * 0.16, 0.18, 0.36);
  const legS = pose.legStretch ?? 1;
  const armS = pose.armStretch ?? 1;

  if (rig.hips) {
    rig.hips.position.copy(rig.restHipsPos);
    rig.hips.rotation.set(hipsPitch, -steerYaw * 0.2 + (pose.hipsYaw ?? 0), pose.hipsRoll ?? 0);
  }
  if (rig.spine) rig.spine.rotation.set(pose.torsoLean * 0.26, -steerYaw * 0.2, 0);
  if (rig.spine1) rig.spine1.rotation.set(pose.torsoLean * 0.24, 0, 0);
  if (rig.spine2) rig.spine2.rotation.set(pose.torsoLean * 0.15, 0, 0);
  if (rig.neck) rig.neck.rotation.set(-totalPitch * 0.46, headYaw * 0.4, 0);
  if (rig.head) rig.head.rotation.set(-totalPitch * 0.54, headYaw * 0.6, pose.headRoll ?? 0);
  if (rig.leftShoulder) rig.leftShoulder.rotation.set(0, -protract, 0);
  if (rig.rightShoulder) rig.rightShoulder.rotation.set(0, protract, 0);
  if (rig.leftUpLeg) rig.leftUpLeg.scale.set(1, legS, 1);
  if (rig.rightUpLeg) rig.rightUpLeg.scale.set(1, legS, 1);
  if (rig.leftArm) rig.leftArm.scale.set(armS, 1, 1);
  if (rig.rightArm) rig.rightArm.scale.set(armS, 1, 1);

  syncLocalMatrices(riderGroup, true);

  solveChain2Bone(
    rig.leftArm,
    rig.leftForeArm,
    rig.leftHand,
    pose.leftGrip,
    REST_ARM_L,
    rig.upperArmLen * scale * armS,
    rig.foreArmLen * scale * armS,
    POLE_ARM_L,
    false
  );
  solveChain2Bone(
    rig.rightArm,
    rig.rightForeArm,
    rig.rightHand,
    pose.rightGrip,
    REST_ARM_R,
    rig.upperArmLen * scale * armS,
    rig.foreArmLen * scale * armS,
    POLE_ARM_R,
    false
  );
  solveChain2Bone(
    rig.leftUpLeg,
    rig.leftLeg,
    rig.leftFoot,
    pose.leftFoot,
    REST_LEG,
    rig.thighLen * scale * legS,
    rig.shinLen * scale * legS,
    POLE_LEG_L,
    true
  );
  solveChain2Bone(
    rig.rightUpLeg,
    rig.rightLeg,
    rig.rightFoot,
    pose.rightFoot,
    REST_LEG,
    rig.thighLen * scale * legS,
    rig.shinLen * scale * legS,
    pose.rightLegPole ?? POLE_LEG_R,
    true
  );
}

export interface TwoWheelerRiderSpec {
  charPath: string;
  scale: number;
  seatPos: [number, number, number];
  leftGrip: [number, number, number];
  rightGrip: [number, number, number];
  leftFoot: [number, number, number];
  rightFoot: [number, number, number];
  torsoLean: number;
}

export function attachPolyTwoWheelerRider(
  parent: THREE.Object3D,
  spec: TwoWheelerRiderSpec
): void {
  void loadPolyAsset(spec.charPath)
    .then((tpl) => {
      const group = cloneSkeleton(tpl.scene) as THREE.Group;
      const scale = spec.scale * (1.76 / Math.max(1.4, tpl.size.y));
      group.scale.setScalar(scale);
      const rig = extractPolyMixamoRig(group);
      parent.add(group);
      posePolyRiderOnTwoWheeler(group, rig, scale, {
        seatPos: new THREE.Vector3(...spec.seatPos),
        leftGrip: new THREE.Vector3(...spec.leftGrip),
        rightGrip: new THREE.Vector3(...spec.rightGrip),
        leftFoot: new THREE.Vector3(...spec.leftFoot),
        rightFoot: new THREE.Vector3(...spec.rightFoot),
        torsoLean: spec.torsoLean,
      });
    })
    .catch(() => { });
}

export function attachPolyPhotographer(
  parent: THREE.Object3D,
  charPath: string,
  scale = 0.96,
  leftGrip: [number, number, number] = [0.035, 1.37, 0.37],
  rightGrip: [number, number, number] = [-0.095, 1.41, 0.26]
): void {
  void loadPolyAsset(charPath)
    .then((tpl) => {
      const group = cloneSkeleton(tpl.scene) as THREE.Group;
      group.scale.setScalar(scale);
      const rig = extractPolyMixamoRig(group);

      if (rig.spine) rig.spine.rotation.set(0.06, 0, 0);
      if (rig.spine1) rig.spine1.rotation.set(0.05, 0, 0);
      if (rig.neck) rig.neck.rotation.set(-0.04, 0, 0);
      if (rig.head) rig.head.rotation.set(-0.04, 0, 0);
      if (rig.leftShoulder) rig.leftShoulder.rotation.set(0, -0.22, 0);
      if (rig.rightShoulder) rig.rightShoulder.rotation.set(0, 0.22, 0);

      parent.add(group);
      syncLocalMatrices(group, true);

      solveChain2Bone(
        rig.leftArm,
        rig.leftForeArm,
        rig.leftHand,
        new THREE.Vector3(...leftGrip),
        REST_ARM_L,
        rig.upperArmLen * scale,
        rig.foreArmLen * scale,
        POLE_ARM_L,
        false
      );
      solveChain2Bone(
        rig.rightArm,
        rig.rightForeArm,
        rig.rightHand,
        new THREE.Vector3(...rightGrip),
        REST_ARM_R,
        rig.upperArmLen * scale,
        rig.foreArmLen * scale,
        POLE_ARM_R,
        false
      );
    })
    .catch(() => { });
}
