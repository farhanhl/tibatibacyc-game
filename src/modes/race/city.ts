import * as THREE from 'three';
import { buildCoffeeShops } from './coffeeshops';
import { buildIndonesianProps } from './indonesia';
import {
  ALL_POLY_CHARACTER_PATHS,
  buildInstancedPolyModel,
  instantiatePolyCharacter,
  instantiatePolyStatic,
  loadPolyAsset,
  POLY_BUILDINGS,
  POLY_TREES,
  POLY_UTILITIES,
  PolyInstanceTransform,
} from '../../assets/polyMollyAssets';
import { createCitySkyMaterial } from '../../assets/shaders';
import { createTreeCanopyShadowMaterial } from '../../assets/shadows';
import { CityTrack, ROAD_HALF_WIDTH } from './track';
import { TimeOfDay } from '../../core/types';

function makeLampPoolTexture(): THREE.CanvasTexture {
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
  const tex = new THREE.CanvasTexture(cv);
  tex.needsUpdate = true;
  return tex;
}
import { TrackSample } from '../../core/types';

export function buildHorizonHillsRing(
  parent: THREE.Object3D,
  centerX = 0,
  centerZ = 0,
  innerR = 740,
  outerR = 980
): void {
  const segs = 128;
  const midR = innerR + (outerR - innerR) * 0.48;
  const radii = [innerR, midR, outerR];

  const verts: number[] = [];
  const colors: number[] = [];
  const idx: number[] = [];
  const cBase = new THREE.Color('#4a6447');
  const cMid = new THREE.Color('#5a7268');
  const cPeak = new THREE.Color('#738998');
  const tmpCol = new THREE.Color();

  for (let s = 0; s <= segs; s++) {
    const ang = (s / segs) * Math.PI * 2;
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);

    // Southern horizon (z > 0 -> sin > 0) rises into Gunung Salak / Gede-Pangrango / Jonggol ridges
    const southBias = Math.max(0, sin);
    const southRidge =
      Math.pow(southBias, 1.35) *
      (42 + 22 * Math.sin(ang * 3 - 0.7) + 14 * Math.cos(ang * 7 + 1.2));
    const lowland =
      22 +
      9 * Math.sin(ang * 4 + 0.4) +
      6 * Math.cos(ang * 9 - 0.9) +
      4 * Math.sin(ang * 15 + 0.3);
    const peakH = THREE.MathUtils.clamp(lowland + southRidge, 16, 106);

    for (let r = 0; r < 3; r++) {
      const rad = radii[r];
      const y = r === 1 ? peakH : -2.0;
      verts.push(centerX + cos * rad, y, centerZ + sin * rad);

      if (r === 1) {
        const t = THREE.MathUtils.clamp((peakH - 20) / 80, 0, 1);
        tmpCol.copy(cMid).lerp(cPeak, t);
      } else {
        tmpCol.copy(cBase);
      }
      colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
    }

    if (s < segs) {
      const a = s * 3;
      const b = (s + 1) * 3;
      idx.push(a + 0, a + 1, b + 0, a + 1, b + 1, b + 0);
      idx.push(a + 1, a + 2, b + 1, a + 2, b + 2, b + 1);
    }
  }

  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
  geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geo.setIndex(idx);
  geo.computeVertexNormals();

  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.96,
    metalness: 0.0,
    fog: true,
  });
  const mesh = new THREE.Mesh(geo, mat);
  mesh.frustumCulled = false;
  parent.add(mesh);
}

const RACE_LRT_Z = -150;
const RACE_LRT_HALF_WIDTH = 3.6;
const RACE_LRT_MIN_X = -690;
const RACE_LRT_MAX_X = 1110;

function isClearOfRaceLRT(x: number, z: number, extraRadius: number): boolean {
  if (x < RACE_LRT_MIN_X - extraRadius || x > RACE_LRT_MAX_X + extraRadius) return true;
  return Math.abs(z - RACE_LRT_Z) >= RACE_LRT_HALF_WIDTH + extraRadius;
}

export interface CityEnvironment {
  skyMat: THREE.ShaderMaterial;
  skyDome: THREE.Mesh;
  setTimeOfDay: (tod: TimeOfDay) => void;
  setAtmosphereLevels: (nightLevel: number, eveningLevel: number) => void;
  update: (dt: number, elapsed: number, viewX?: number, viewZ?: number, cullDist?: number) => void;
}

export function buildCity(scene: THREE.Object3D, track: CityTrack): CityEnvironment {
  // 1. Crisp Indonesian Morning Sky Dome
  const skyMat = createCitySkyMaterial();
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(1400, 28, 16), skyMat);
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  // 2. Sunlit Urban Ground Plane (10x10 tiled ground-tile-grass.glb)
  const grassTransforms: PolyInstanceTransform[] = [];
  for (let gx = 0; gx < 10; gx++) {
    for (let gz = 0; gz < 10; gz++) {
      grassTransforms.push({
        x: -1530 + gx * 340,
        y: -0.35,
        z: -1530 + gz * 340,
        rotY: 0,
        scale: 1,
        scaleX: 170,
        scaleY: 1,
        scaleZ: 170,
      });
    }
  }
  buildInstancedPolyModel(POLY_UTILITIES.groundTileGrass, grassTransforms, scene);

  // Dirt & gravel shoulder tiles at Jalan Tikus shortcut mouths
  const dirtShoulders: PolyInstanceTransform[] = [];
  const gravelShoulders: PolyInstanceTransform[] = [];
  const scSample: TrackSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };
  for (const sc of track.shortcuts) {
    for (const endS of [sc.entryS, sc.exitS]) {
      track.sampleTrack(endS, scSample);
      if (scSample.pos.y >= 1.2) continue;
      const yaw = Math.atan2(scSample.tangent.x, scSample.tangent.z);
      dirtShoulders.push({
        x: scSample.pos.x + scSample.right.x * 13.5,
        y: scSample.pos.y + 0.04,
        z: scSample.pos.z + scSample.right.z * 13.5,
        rotY: yaw,
        scale: 1,
        scaleX: 2.8,
        scaleY: 4,
        scaleZ: 3.4,
      });
      gravelShoulders.push({
        x: scSample.pos.x + scSample.right.x * 11.2,
        y: scSample.pos.y + 0.05,
        z: scSample.pos.z + scSample.right.z * 11.2,
        rotY: yaw,
        scale: 1,
        scaleX: 2.2,
        scaleY: 4,
        scaleZ: 3.0,
      });
    }
  }
  buildInstancedPolyModel(POLY_UTILITIES.groundTileDirt, dirtShoulders, scene);
  buildInstancedPolyModel(POLY_UTILITIES.groundTileGravel, gravelShoulders, scene);

  const centerCheckPts: THREE.Vector3[] = [];
  for (let i = 0; i < 160; i++) {
    centerCheckPts.push(track.curve.getPointAt(i / 160));
  }

  // Build Kopi Tuku, Mattea Coffee & Kopitagram pitstops first so towers/trees stay clear
  const shopZones = buildCoffeeShops(scene, track);

  const isClearOfRoad = (x: number, z: number, minClearance: number): boolean => {
    const minSq = minClearance * minClearance;
    for (const p of centerCheckPts) {
      const dx = x - p.x;
      const dz = z - p.z;
      if (dx * dx + dz * dz < minSq) return false;
    }
    return true;
  };

  const isClearOfShops = (x: number, z: number, extraRadius: number): boolean => {
    for (const sz of shopZones) {
      const dx = x - sz.x;
      const dz = z - sz.z;
      const minR = sz.radius + extraRadius;
      if (dx * dx + dz * dz < minR * minR) return false;
    }
    return true;
  };

  const localZones = buildIndonesianProps(
    scene,
    track,
    isClearOfShops,
    (x, z, extra) => track.isClearOfShortcuts(x, z, extra)
  );
  shopZones.push(...localZones);

  const placedBuildings: Array<{ x: number; z: number; r: number }> = [
    { x: 255, z: -210, r: 44 }, // Summarecon Mall Bekasi
    { x: 225, z: -95, r: 22 },  // Piramida Terbalik Summarecon
    { x: -105, z: -35, r: 16 }, // Tugu Patriot
    { x: -72, z: 165, r: 44 },  // Grand Metropolitan
    { x: -68, z: -80, r: 24 },  // Masjid Agung Al-Barkah
  ];
  const isClearOfBuildings = (x: number, z: number, extraRadius: number): boolean => {
    if (!isClearOfShops(x, z, extraRadius)) return false;
    for (const pb of placedBuildings) {
      const minR = pb.r + extraRadius;
      const dx = x - pb.x;
      const dz = z - pb.z;
      if (dx * dx + dz * dz < minR * minR) return false;
    }
    return true;
  };

  const dummy = new THREE.Object3D();
  const sample: TrackSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };

  let seed = 918273;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // 2b. Roadside SPBU / Gas Station (PolyMolly gas-station.glb) on first clear flat straight
  for (const ratio of [0.135, 0.235, 0.745, 0.845]) {
    let placed = false;
    track.sampleTrack(ratio * track.length, sample);
    if (sample.pos.y <= 0.6) {
      for (const side of [1, -1] as const) {
        const offset = ROAD_HALF_WIDTH + 17.0;
        const bx = sample.pos.x + sample.right.x * side * offset;
        const bz = sample.pos.z + sample.right.z * side * offset;
        if (!isClearOfRoad(bx, bz, ROAD_HALF_WIDTH + 14.5)) continue;
        if (!isClearOfRaceLRT(bx, bz, 18.0)) continue;
        if (!isClearOfBuildings(bx, bz, 17.5) || !track.isClearOfShortcuts(bx, bz, 14.0)) continue;
        const yaw = Math.atan2(sample.pos.x - bx, sample.pos.z - bz);
        buildInstancedPolyModel(POLY_BUILDINGS.gasStation, [{ x: bx, y: -0.35, z: bz, rotY: yaw, scale: 0.84 }], scene);
        placedBuildings.push({ x: bx, z: bz, r: 17.5 });
        placed = true;
        break;
      }
    }
    if (placed) break;
  }

  // 3. Sudirman & Flyover Office Towers (PolyMolly large-building.glb) & Ruko / Stores (pit-garage / store / store-2)
  const raceTowers: PolyInstanceTransform[] = [];
  const racePitGarage2: PolyInstanceTransform[] = [];
  const racePitGarage1: PolyInstanceTransform[] = [];
  const raceStore1: PolyInstanceTransform[] = [];
  const raceStore2: PolyInstanceTransform[] = [];
  const maxRuko = 80;
  let rCount = 0;

  for (let i = 0; i < 160; i++) {
    const s = (i / 160) * track.length;
    track.sampleTrack(s, sample);
    const district = track.getDistrict(s);

    for (const side of [-1, 1]) {
      if (district.id === 2 && rCount < maxRuko) {
        // Indonesian Ruko & Stores row in Kota Tua - Menteng (pit-garage / pit-garage-2 / store / store-2)
        const rRoll = rand();
        let sc = 0.76 + rand() * 0.12;
        let rw = 12.42 * sc;
        let rd = 15.04 * sc;
        let targetList = racePitGarage1;
        if (rRoll < 0.25) {
          sc = 0.0164 + rand() * 0.0018;
          rw = 718.55 * sc;
          rd = 392.05 * sc;
          targetList = raceStore1;
        } else if (rRoll < 0.5) {
          sc = 0.138 + rand() * 0.014;
          rw = 81.32 * sc;
          rd = 61.46 * sc;
          targetList = raceStore2;
        } else if (rRoll < 0.75) {
          targetList = racePitGarage2;
        }
        const offset = ROAD_HALF_WIDTH + 11.5 + rand() * 7.5;
        const bx = sample.pos.x + sample.right.x * side * offset;
        const bz = sample.pos.z + sample.right.z * side * offset;
        if (!isClearOfRoad(bx, bz, ROAD_HALF_WIDTH + rd * 0.5 + 3.5)) continue;
        if (!isClearOfRaceLRT(bx, bz, Math.hypot(rw, rd) * 0.5 + 3.0)) continue;
        if (!isClearOfBuildings(bx, bz, Math.max(rw, rd) * 0.58) || !track.isClearOfShortcuts(bx, bz, 8.5)) continue;

        const yaw = Math.atan2(sample.pos.x - bx, sample.pos.z - bz);
        targetList.push({ x: bx, y: -0.35, z: bz, rotY: yaw, scale: sc });
        placedBuildings.push({ x: bx, z: bz, r: Math.max(rw, rd) * 0.56 });
        rCount++;
      } else if (raceTowers.length < 180) {
        const w = 15 + rand() * 18;
        const d = 15 + rand() * 18;
        const h = 28 + rand() * 88;
        const offset = ROAD_HALF_WIDTH + 18 + rand() * 38;
        const bx = sample.pos.x + sample.right.x * side * offset;
        const bz = sample.pos.z + sample.right.z * side * offset;
        if (!isClearOfRoad(bx, bz, ROAD_HALF_WIDTH + Math.max(w, d) * 0.65 + 5)) continue;
        if (!isClearOfRaceLRT(bx, bz, Math.hypot(w, d) * 0.5 + 4.0)) continue;
        if (!isClearOfBuildings(bx, bz, Math.max(w, d) * 0.58) || !track.isClearOfShortcuts(bx, bz, 9.0)) continue;

        placedBuildings.push({ x: bx, z: bz, r: Math.max(w, d) * 0.55 });
        raceTowers.push({
          x: bx,
          y: -0.35,
          z: bz,
          rotY: Math.atan2(sample.pos.x - bx, sample.pos.z - bz),
          scale: 1,
          scaleX: w / 1.24,
          scaleY: h / 4.48,
          scaleZ: d / 1.24,
        });
      }
    }
  }
  buildInstancedPolyModel(POLY_BUILDINGS.largeBuilding, raceTowers, scene);
  buildInstancedPolyModel(POLY_BUILDINGS.pitGarage2, racePitGarage2, scene);
  buildInstancedPolyModel(POLY_BUILDINGS.pitGarage, racePitGarage1, scene);
  buildInstancedPolyModel(POLY_BUILDINGS.store, raceStore1, scene);
  buildInstancedPolyModel(POLY_BUILDINGS.store2, raceStore2, scene);

  // 4. Streetlamps (PolyMolly street-lamp.glb along curb + night lens & light pools)
  const lampCount = 96;
  const lampLensGeo = new THREE.BoxGeometry(0.26, 0.06, 0.54);
  const lampLensMat = new THREE.MeshBasicMaterial({ color: 0xfff0be });
  const lampPoolGeo = new THREE.PlaneGeometry(11, 11);
  lampPoolGeo.rotateX(-Math.PI / 2);
  const lampPoolMat = new THREE.MeshBasicMaterial({
    color: 0xffdf9e,
    map: makeLampPoolTexture(),
    transparent: true,
    opacity: 0.30,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
  });

  const lampTransforms: PolyInstanceTransform[] = [];
  const lampLensInst = new THREE.InstancedMesh(lampLensGeo, lampLensMat, lampCount);
  const lampPoolInst = new THREE.InstancedMesh(lampPoolGeo, lampPoolMat, lampCount);
  lampLensInst.frustumCulled = false;
  lampPoolInst.frustumCulled = false;
  lampLensInst.visible = false;
  lampPoolInst.visible = false;

  const lampScale = 0.92;
  let lIdx = 0;
  for (let i = 0; i < 48 && lIdx < lampCount; i++) {
    const s = (i / 48) * track.length;
    track.sampleTrack(s, sample);
    for (const side of [-1, 1]) {
      const onFlyover = sample.pos.y >= 1.5;
      const lampOffset = onFlyover ? ROAD_HALF_WIDTH + 0.35 : ROAD_HALF_WIDTH + 0.8;
      const lx = sample.pos.x + sample.right.x * side * lampOffset;
      const lz = sample.pos.z + sample.right.z * side * lampOffset;
      if (side === 1 && !track.isClearOfShortcuts(lx, lz, 4.5)) continue;
      if (!onFlyover) {
        track.sidewalkObstacles.push({
          s,
          lat: side * lampOffset,
          halfS: 0.45,
          halfLat: 0.45,
          cooldown: 0,
        });
      }
      const ly = sample.pos.y;
      const baseLift = onFlyover ? 0.9 : -0.1;
      const baseY = ly + baseLift;
      const inX = -sample.right.x * side;
      const inZ = -sample.right.z * side;
      const rotY = Math.atan2(inX, inZ);

      lampTransforms.push({
        x: lx + inX * 0.915 * lampScale,
        y: baseY,
        z: lz + inZ * 0.915 * lampScale,
        rotY,
        scale: lampScale,
      });

      dummy.position.set(
        lx + inX * 1.70 * lampScale,
        baseY + 7.82 * lampScale,
        lz + inZ * 1.70 * lampScale
      );
      dummy.rotation.set(0, rotY, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      lampLensInst.setMatrixAt(lIdx, dummy.matrix);

      dummy.position.set(
        lx + inX * 2.15 * lampScale,
        ly + (onFlyover ? 0.96 : 0.06),
        lz + inZ * 2.15 * lampScale
      );
      dummy.rotation.set(0, 0, 0);
      dummy.updateMatrix();
      lampPoolInst.setMatrixAt(lIdx, dummy.matrix);
      lIdx++;
    }
  }
  lampLensInst.count = lIdx;
  lampPoolInst.count = lIdx;
  lampLensInst.instanceMatrix.needsUpdate = true;
  lampPoolInst.instanceMatrix.needsUpdate = true;
  lampLensInst.computeBoundingSphere();
  if (lampLensInst.boundingSphere) { lampLensInst.boundingSphere.radius += 1.5; lampLensInst.frustumCulled = true; }
  lampPoolInst.computeBoundingSphere();
  if (lampPoolInst.boundingSphere) { lampPoolInst.boundingSphere.radius += 1.5; lampPoolInst.frustumCulled = true; }
  lampLensInst.updateMatrix(); lampLensInst.matrixAutoUpdate = false;
  lampPoolInst.updateMatrix(); lampPoolInst.matrixAutoUpdate = false;
  buildInstancedPolyModel(POLY_UTILITIES.streetLamp, lampTransforms, scene);
  scene.add(lampLensInst, lampPoolInst);

  // 5. Lush PolyMolly Tropical Boulevard Trees + Tree Contact Shadows
  const treeCount = 86;
  const treeShadowGeo = new THREE.PlaneGeometry(5.6, 5.6);
  treeShadowGeo.rotateX(-Math.PI / 2);

  const treeShadowMat = createTreeCanopyShadowMaterial(0.34);
  const treeShadowInst = new THREE.InstancedMesh(
    treeShadowGeo,
    treeShadowMat,
    treeCount
  );
  treeShadowInst.frustumCulled = false;

  const blvdTrees: PolyInstanceTransform[] = [];
  const blvdPalms: PolyInstanceTransform[] = [];
  const blvdCoconuts: PolyInstanceTransform[] = [];

  let tIdx = 0;
  for (let i = 0; i < 86 && tIdx < treeCount; i++) {
    const s = (i / 86) * track.length;
    track.sampleTrack(s, sample);
    if (sample.pos.y > 1.6) continue;

    const side = i % 2 === 0 ? -1 : 1;
    const tx = sample.pos.x + sample.right.x * side * (ROAD_HALF_WIDTH + 5.1);
    const tz = sample.pos.z + sample.right.z * side * (ROAD_HALF_WIDTH + 5.1);
    if (!isClearOfRoad(tx, tz, ROAD_HALF_WIDTH + 4.2)) continue;
    if (!isClearOfBuildings(tx, tz, 3.0) || !track.isClearOfShortcuts(tx, tz, 3.5)) continue;

    const rot = rand() * Math.PI * 2;
    const sc = 0.85 + rand() * 0.4;

    dummy.position.set(tx, -0.32, tz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    treeShadowInst.setMatrixAt(tIdx, dummy.matrix);

    if (tIdx % 10 < 7) {
      blvdTrees.push({ x: tx, y: -0.35, z: tz, rotY: rot, scale: 1.25 * sc });
    } else if (tIdx % 2 === 0) {
      blvdPalms.push({ x: tx, y: -0.35, z: tz, rotY: rot, scale: 0.95 * sc });
    } else {
      blvdCoconuts.push({ x: tx, y: -0.35, z: tz, rotY: rot, scale: 0.95 * sc });
    }
    tIdx++;
  }
  treeShadowInst.count = tIdx;
  treeShadowInst.instanceMatrix.needsUpdate = true;
  treeShadowInst.computeBoundingSphere();
  if (treeShadowInst.boundingSphere) { treeShadowInst.boundingSphere.radius += 1.5; treeShadowInst.frustumCulled = true; }
  treeShadowInst.updateMatrix(); treeShadowInst.matrixAutoUpdate = false;
  scene.add(treeShadowInst);
  buildInstancedPolyModel(POLY_TREES.tree, blvdTrees, scene);
  buildInstancedPolyModel(POLY_TREES.palm, blvdPalms, scene);
  buildInstancedPolyModel(POLY_TREES.coconutPalm, blvdCoconuts, scene);

  buildHalteShelters(scene, track, isClearOfBuildings, placedBuildings);

  // 5b. Landscaped Roadside Hedges behind outer sidewalk edge
  const hedgeCount = 160;
  const hedgeGeo = new THREE.BoxGeometry(0.9, 0.85, 8.5);
  const hedgeMat = new THREE.MeshStandardMaterial({ color: 0x2d6d3b, roughness: 0.85 });
  const hedgeInst = new THREE.InstancedMesh(hedgeGeo, hedgeMat, hedgeCount);
  hedgeInst.frustumCulled = false;

  let hIdx = 0;
  for (let i = 0; i < 120 && hIdx < hedgeCount; i++) {
    const s = (i / 120) * track.length;
    track.sampleTrack(s, sample);
    if (sample.pos.y > 1.4) continue;
    const yaw = Math.atan2(sample.tangent.x, sample.tangent.z);
    for (const side of [-1, 1]) {
      if (hIdx >= hedgeCount) break;
      const hx = sample.pos.x + sample.right.x * side * (ROAD_HALF_WIDTH + 4.35);
      const hz = sample.pos.z + sample.right.z * side * (ROAD_HALF_WIDTH + 4.35);
      if (!isClearOfBuildings(hx, hz, 2.4) || !track.isClearOfShortcuts(hx, hz, 3.5)) continue;
      dummy.position.set(hx, 0.05, hz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      hedgeInst.setMatrixAt(hIdx, dummy.matrix);
      hIdx++;
    }
  }
  hedgeInst.count = hIdx;
  hedgeInst.instanceMatrix.needsUpdate = true;
  hedgeInst.computeBoundingSphere();
  if (hedgeInst.boundingSphere) { hedgeInst.boundingSphere.radius += 1.5; hedgeInst.frustumCulled = true; }
  hedgeInst.updateMatrix(); hedgeInst.matrixAutoUpdate = false;
  scene.add(hedgeInst);

  // 5c. Kampung Houses & Trees along Jalan Tikus + Bekasi Billboards, Traffic Lights & Halte
  buildShortcutKampung(scene, track, isClearOfRoad, isClearOfBuildings);
  buildBillboards(scene, track, isClearOfBuildings);
  const trafficLights = buildTrafficLights(scene, track);
  buildRaceBekasiLandmarks(scene);
  const polyActors: Array<{
    group: THREE.Object3D;
    mixer: THREE.AnimationMixer;
    x: number;
    z: number;
    accum: number;
  }> = [];
  buildCafeAndHalteCrowds(
    scene,
    shopZones,
    isClearOfRoad,
    (x, z, extra) => track.isClearOfShortcuts(x, z, extra),
    polyActors
  );
  const lrtTrain = buildRaceLRT(scene, track, isClearOfRoad, isClearOfBuildings, placedBuildings);
  buildRaceOutskirts(
    scene,
    track,
    isClearOfRoad,
    isClearOfBuildings,
    placedBuildings
  );
  buildHorizonHillsRing(scene, 210, 60, 740, 980);

  // 6. Merah-Putih Indonesian Street Flags along Sudirman Ave
  const flagCount = 24;
  const fPoleGeo = new THREE.CylinderGeometry(0.05, 0.06, 4.6, 5);
  const fHalfGeo = new THREE.BoxGeometry(0.06, 0.48, 1.15);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x647080, roughness: 0.45, metalness: 0.4 });
  const fPoleInst = new THREE.InstancedMesh(fPoleGeo, poleMat, flagCount);
  const fRedInst = new THREE.InstancedMesh(
    fHalfGeo,
    new THREE.MeshStandardMaterial({ color: 0xd92626, roughness: 0.6 }),
    flagCount
  );
  const fWhiteInst = new THREE.InstancedMesh(
    fHalfGeo,
    new THREE.MeshStandardMaterial({ color: 0xfafafa, roughness: 0.6 }),
    flagCount
  );
  fPoleInst.frustumCulled = false;
  fRedInst.frustumCulled = false;
  fWhiteInst.frustumCulled = false;

  let fIdx = 0;
  for (let i = 0; i < 12 && fIdx < flagCount; i++) {
    const s = (0.02 + i * 0.024) * track.length;
    track.sampleTrack(s, sample);
    if (sample.pos.y > 1.2) continue;
    const yaw = Math.atan2(sample.tangent.x, sample.tangent.z);
    for (const side of [-1, 1]) {
      const fx = sample.pos.x + sample.right.x * side * (ROAD_HALF_WIDTH + 3.9);
      const fz = sample.pos.z + sample.right.z * side * (ROAD_HALF_WIDTH + 3.9);
      if (side === 1 && !track.isClearOfShortcuts(fx, fz, 3.5)) continue;

      dummy.position.set(fx, sample.pos.y + 2.05, fz);
      dummy.rotation.set(0, yaw, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      fPoleInst.setMatrixAt(fIdx, dummy.matrix);

      const flx = fx + sample.tangent.x * 0.56;
      const flz = fz + sample.tangent.z * 0.56;
      dummy.position.set(flx, sample.pos.y + 4.05, flz);
      dummy.updateMatrix();
      fRedInst.setMatrixAt(fIdx, dummy.matrix);

      dummy.position.set(flx, sample.pos.y + 3.57, flz);
      dummy.updateMatrix();
      fWhiteInst.setMatrixAt(fIdx, dummy.matrix);
      fIdx++;
    }
  }
  fPoleInst.count = fIdx;
  fRedInst.count = fIdx;
  fWhiteInst.count = fIdx;
  fPoleInst.instanceMatrix.needsUpdate = true;
  fRedInst.instanceMatrix.needsUpdate = true;
  fWhiteInst.instanceMatrix.needsUpdate = true;
  for (const fInst of [fPoleInst, fRedInst, fWhiteInst]) {
    fInst.computeBoundingSphere();
    if (fInst.boundingSphere) { fInst.boundingSphere.radius += 1.5; fInst.frustumCulled = true; }
    fInst.updateMatrix();
    fInst.matrixAutoUpdate = false;
  }
  scene.add(fPoleInst, fRedInst, fWhiteInst);

  const setAtmosphereLevels = (nightLevel: number, eveningLevel: number): void => {
    const nl = THREE.MathUtils.clamp(nightLevel, 0, 1);
    const el = THREE.MathUtils.clamp(eveningLevel, 0, 1);
    const glow = Math.max(nl, el * 0.35);
    lampLensInst.visible = glow > 0.02;
    const denom = Math.max(0.001, nl + el);
    lampLensMat.color.setHex(0xffd199).lerp(new THREE.Color(0xfff0be), nl / denom);
    lampPoolInst.visible = glow > 0.02;
    lampPoolMat.opacity = THREE.MathUtils.clamp(nl * 0.3 + el * 0.1, 0, 0.3);
    treeShadowMat.opacity = 0.34 * (1 - nl * 0.88) * (1 - el * 0.25);
    treeShadowInst.visible = nl < 0.92;
  };

  return {
    skyMat,
    skyDome,
    setAtmosphereLevels,
    setTimeOfDay: (tod: TimeOfDay) => {
      setAtmosphereLevels(tod === 'malam' ? 1 : 0, tod === 'sore' ? 1 : 0);
    },
    update: (dt: number, elapsed: number, viewX = 0, viewZ = 0, cullDist = 120) => {
      // Animate traffic lights (Green 6s -> Yellow 1.5s -> Red 5s)
      for (const tl of trafficLights) {
        const cycle = (elapsed + tl.phase) % 12.5;
        const isGreen = cycle < 6.0;
        const isYellow = cycle >= 6.0 && cycle < 7.5;
        const isRed = cycle >= 7.5;
        tl.gMat.color.setHex(isGreen ? 0x22c55e : 0x112a1a);
        tl.yMat.color.setHex(isYellow ? 0xfacc15 : 0x332908);
        tl.rMat.color.setHex(isRed ? 0xef4444 : 0x381010);
      }

      // Move LRT Jabodebek 4-car train across elevated viaduct
      lrtTrain.pos += lrtTrain.dir * 26 * dt;
      if (lrtTrain.pos > 580) lrtTrain.dir = -1;
      if (lrtTrain.pos < -280) lrtTrain.dir = 1;
      lrtTrain.group.position.x = lrtTrain.pos;

      const cullSq = cullDist * cullDist;
      const midSq = 45 * 45;
      for (const a of polyActors) {
        const dx = a.x - viewX;
        const dz = a.z - viewZ;
        const dSq = dx * dx + dz * dz;
        if (dSq > cullSq) {
          a.group.visible = false;
          continue;
        }
        a.group.visible = true;
        if (dSq > midSq) {
          a.accum += dt;
          if (a.accum >= 0.05) {
            a.mixer.update(a.accum);
            a.accum = 0;
          }
        } else {
          a.mixer.update(dt);
        }
      }
    },
  };
}

function buildShortcutKampung(
  scene: THREE.Object3D,
  track: CityTrack,
  isClearOfRoad: (x: number, z: number, minClearance: number) => boolean,
  isClearOfShops: (x: number, z: number, extraRadius: number) => boolean
): void {
  const maxHouses = 96;
  const maxTrees = 64;
  const kampungHouses: PolyInstanceTransform[] = [];
  const kampungTrees: PolyInstanceTransform[] = [];
  const kampungPalms: PolyInstanceTransform[] = [];

  let seed = 427193;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const worldUp = new THREE.Vector3(0, 1, 0);
  const pos = new THREE.Vector3();
  const tan = new THREE.Vector3();
  const right = new THREE.Vector3();

  const placedHouses: Array<{ x: number; z: number; r: number }> = [];
  const isClearOfHouses = (x: number, z: number, extra: number): boolean => {
    for (const h of placedHouses) {
      const dx = x - h.x;
      const dz = z - h.z;
      const minR = h.r + extra;
      if (dx * dx + dz * dz < minR * minR) return false;
    }
    return true;
  };

  let hIdx = 0;
  let tIdx = 0;

  for (const sc of track.shortcuts) {
    const steps = 18;
    for (let i = 0; i < steps && hIdx < maxHouses; i++) {
      const u = 0.08 + (i / (steps - 1)) * 0.84;
      sc.curve.getPointAt(u, pos);
      sc.curve.getTangentAt(u, tan).normalize();
      right.crossVectors(tan, worldUp).normalize();

      const candidateOffsets = [
        sc.halfWidth + 5.8 + rand() * 3.5,
        sc.halfWidth + 15.5 + rand() * 8.5,
        -(sc.halfWidth + 6.5 + rand() * 2.5),
      ];

      for (const offset of candidateOffsets) {
        if (hIdx >= maxHouses) break;
        const hx = pos.x + right.x * offset;
        const hz = pos.z + right.z * offset;

        if (!isClearOfRoad(hx, hz, ROAD_HALF_WIDTH + 9.0)) continue;
        if (!track.isClearOfShortcuts(hx, hz, 3.8)) continue;
        if (!isClearOfShops(hx, hz, 5.0)) continue;
        if (!isClearOfHouses(hx, hz, 4.2)) continue;

        kampungHouses.push({
          x: hx,
          y: -0.35,
          z: hz,
          rotY: Math.atan2(pos.x - hx, pos.z - hz) + (rand() - 0.5) * 0.1,
          scale: 0.056 + rand() * 0.014,
        });
        placedHouses.push({ x: hx, z: hz, r: 4.5 });
        hIdx++;
      }

      // Flanking tropical PolyMolly trees along alley
      if (tIdx < maxTrees && i % 2 === 0) {
        const tSide = i % 4 === 0 ? 1 : -1;
        const tOff = tSide * (sc.halfWidth + 3.8 + rand() * 1.4);
        const tx = pos.x + right.x * tOff;
        const tz = pos.z + right.z * tOff;
        if (
          isClearOfRoad(tx, tz, ROAD_HALF_WIDTH + 6.5) &&
          track.isClearOfShortcuts(tx, tz, 2.8) &&
          isClearOfShops(tx, tz, 3.0) &&
          isClearOfHouses(tx, tz, 2.5)
        ) {
          const scTree = 0.8 + rand() * 0.4;
          const rotY = rand() * Math.PI * 2;
          if (tIdx % 4 === 0) {
            kampungPalms.push({ x: tx, y: -0.35, z: tz, rotY, scale: 0.85 * scTree });
          } else {
            kampungTrees.push({ x: tx, y: -0.35, z: tz, rotY, scale: 1.15 * scTree });
          }
          tIdx++;
        }
      }
    }
  }

  buildInstancedPolyModel(POLY_BUILDINGS.house, kampungHouses, scene);
  buildInstancedPolyModel(POLY_TREES.tree, kampungTrees, scene);
  buildInstancedPolyModel(POLY_TREES.palm, kampungPalms, scene);
}

function buildBillboards(
  scene: THREE.Object3D,
  track: CityTrack,
  isClearOfShops: (x: number, z: number, extra: number) => boolean
): void {
  const sample: TrackSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x323a46, roughness: 0.5, metalness: 0.5 });
  const copyList = [
    { title: 'TIBA-TIBA CYCLING', sub: 'TIBA-TIBA GOWES, TIBA-TIBA NGOPI', bg: '#14161c', fg: '#ffffff', acc: '#c83e37' },
    { title: 'UTAMAKAN PESEPEDA', sub: 'JALUR SEPEDA KOTA BEKASI', bg: '#134e2a', fg: '#ffffff', acc: '#ffd23f' },
    { title: 'SUMMARECON BEKASI', sub: 'CAR FREE MORNING VIBES', bg: '#1e293b', fg: '#ffffff', acc: '#38bdf8' },
    { title: 'KOPI PAGI BARENG', sub: 'ALL BIKES WELCOME • EST. 2026', bg: '#261c18', fg: '#f6efe6', acc: '#e04d45' },
  ];

  const signMats = copyList.map((c) => {
    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 192;
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = c.bg;
    ctx.fillRect(0, 0, 512, 192);
    ctx.fillStyle = c.acc;
    ctx.fillRect(0, 0, 512, 16);
    ctx.fillStyle = c.fg;
    ctx.font = 'bold 42px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(c.title, 256, 84);
    ctx.fillStyle = c.acc;
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText(c.sub, 256, 138);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78, metalness: 0.04 });
  });

  const ratios = [0.08, 0.17, 0.28, 0.69, 0.77, 0.86, 0.95];
  ratios.forEach((r, idx) => {
    const s = r * track.length;
    track.sampleTrack(s, sample);
    if (sample.pos.y > 1.2) return;

    const side = idx % 2 === 0 ? 1 : -1;
    const bx = sample.pos.x + sample.right.x * side * (ROAD_HALF_WIDTH + 6.4);
    const bz = sample.pos.z + sample.right.z * side * (ROAD_HALF_WIDTH + 6.4);
    if (!isClearOfShops(bx, bz, 4.5) || !track.isClearOfShortcuts(bx, bz, 4.5)) return;

    const grp = new THREE.Group();
    grp.position.set(bx, -0.35, bz);
    grp.lookAt(
      sample.pos.x - sample.tangent.x * 12,
      -0.35,
      sample.pos.z - sample.tangent.z * 12
    );

    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.92, 6), steelMat);
    legL.position.set(-2.8, 2.46, 0);
    const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 4.92, 6), steelMat);
    legR.position.set(2.8, 2.46, 0);
    const frame = new THREE.Mesh(new THREE.BoxGeometry(7.6, 3.0, 0.25), steelMat);
    frame.position.set(0, 6.4, 0);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(7.2, 2.7), signMats[idx % signMats.length]);
    face.position.set(0, 6.4, 0.14);

    grp.add(legL, legR, frame, face);
    scene.add(grp);
  });
}

interface TrafficLightRig {
  rMat: THREE.MeshBasicMaterial;
  yMat: THREE.MeshBasicMaterial;
  gMat: THREE.MeshBasicMaterial;
  phase: number;
}

function buildTrafficLights(scene: THREE.Object3D, track: CityTrack): TrafficLightRig[] {
  const sample: TrackSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };
  const lensGeo = new THREE.SphereGeometry(0.11, 8, 8);
  const rigs: TrafficLightRig[] = [];
  const tlTransforms: PolyInstanceTransform[] = [];

  for (let i = 0; i < 5; i++) {
    const s = ((i * 360 + 344) % track.length);
    track.sampleTrack(s, sample);
    if (sample.pos.y > 1.2) continue;

    const px = sample.pos.x + sample.right.x * (ROAD_HALF_WIDTH + 1.2);
    const pz = sample.pos.z + sample.right.z * (ROAD_HALF_WIDTH + 1.2);
    if (!track.isClearOfShortcuts(px, pz, 4.0)) continue;

    const rotY = Math.atan2(-sample.tangent.x, -sample.tangent.z);
    tlTransforms.push({ x: px, y: sample.pos.y, z: pz, rotY, scale: 1.45 });
    track.sidewalkObstacles.push({
      s,
      lat: ROAD_HALF_WIDTH + 1.2,
      halfS: 0.5,
      halfLat: 0.5,
      cooldown: 0,
    });

    const rMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const yMat = new THREE.MeshBasicMaterial({ color: 0x332908 });
    const gMat = new THREE.MeshBasicMaterial({ color: 0x112a1a });

    const grp = new THREE.Group();
    grp.position.set(px, sample.pos.y, pz);
    grp.rotation.y = rotY;

    const rLens = new THREE.Mesh(lensGeo, rMat);
    rLens.position.set(0, 4.52, 0.50);
    const yLens = new THREE.Mesh(lensGeo, yMat);
    yLens.position.set(0, 4.06, 0.50);
    const gLens = new THREE.Mesh(lensGeo, gMat);
    gLens.position.set(0, 3.60, 0.50);

    grp.add(rLens, yLens, gLens);
    scene.add(grp);
    rigs.push({ rMat, yMat, gMat, phase: i * 2.7 });
  }
  buildInstancedPolyModel(POLY_UTILITIES.trafficLight, tlTransforms, scene);
  return rigs;
}

function buildHalteShelters(
  scene: THREE.Object3D,
  track: CityTrack,
  isClearOfShops: (x: number, z: number, extra: number) => boolean,
  placedBuildings: Array<{ x: number; z: number; r: number }>
): void {
  const sample: TrackSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };

  const halteTransforms: PolyInstanceTransform[] = [];
  const ratios = [0.065, 0.25, 0.75, 0.925];
  ratios.forEach((r) => {
    const s = r * track.length;
    track.sampleTrack(s, sample);
    if (sample.pos.y > 1.0) return;

    const hx = sample.pos.x + sample.right.x * (ROAD_HALF_WIDTH + 5.3);
    const hz = sample.pos.z + sample.right.z * (ROAD_HALF_WIDTH + 5.3);
    if (!isClearOfShops(hx, hz, 5.0) || !track.isClearOfShortcuts(hx, hz, 4.5)) return;

    placedBuildings.push({ x: hx, z: hz, r: 6.0 });
    halteTransforms.push({
      x: hx,
      y: -0.35,
      z: hz,
      rotY: Math.atan2(sample.pos.x - hx, sample.pos.z - hz),
      scale: 1.25,
    });
  });
  buildInstancedPolyModel(POLY_UTILITIES.busShelter, halteTransforms, scene);

  const raceBenches: PolyInstanceTransform[] = [];
  for (let i = 0; i < 12; i++) {
    const s = ((i / 12) + 0.025) * track.length;
    track.sampleTrack(s % track.length, sample);
    if (sample.pos.y > 0.9) continue;
    const side = i % 2 === 0 ? -1 : 1;
    const bx = sample.pos.x + sample.right.x * side * (ROAD_HALF_WIDTH + 3.6);
    const bz = sample.pos.z + sample.right.z * side * (ROAD_HALF_WIDTH + 3.6);
    if (!isClearOfShops(bx, bz, 2.5) || !track.isClearOfShortcuts(bx, bz, 3.5)) continue;
    raceBenches.push({
      x: bx,
      y: sample.pos.y + 0.30,
      z: bz,
      rotY: Math.atan2(sample.pos.x - bx, sample.pos.z - bz),
      scale: 1.15,
    });
  }
  buildInstancedPolyModel(POLY_UTILITIES.streetBench, raceBenches, scene);
}

function makeLandmarkSignMat(
  title: string,
  bg: string,
  fg: string,
  acc: string
): THREE.MeshStandardMaterial {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 112;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 112);
  ctx.strokeStyle = acc;
  ctx.lineWidth = 6;
  ctx.strokeRect(6, 6, 500, 100);
  ctx.fillStyle = fg;
  ctx.font = 'bold 34px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 56);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78, metalness: 0.04 });
}

function buildRaceBekasiLandmarks(scene: THREE.Object3D): void {
  // 1. Summarecon Mall Bekasi (midground near Flyover)
  const smb = new THREE.Group();
  smb.position.set(255, -0.35, -210);
  smb.lookAt(395, -0.35, -235);
  const smbBody = new THREE.Mesh(
    new THREE.BoxGeometry(72, 22, 36),
    new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.45 })
  );
  smbBody.position.y = 11;
  const smbSign = new THREE.Mesh(
    new THREE.PlaneGeometry(42, 7.5),
    makeLandmarkSignMat('SUMMARECON MALL BEKASI', '#111827', '#ffffff', '#c83e37')
  );
  smbSign.position.set(0, 17, 18.2);
  smb.add(smbBody, smbSign);
  scene.add(smb);

  // 2. Grand Metropolitan Mall (midground along Ahmad Yani return)
  const gm = new THREE.Group();
  gm.position.set(-72, -0.35, 165);
  gm.rotation.y = Math.PI * 0.5;
  const gmBody = new THREE.Mesh(
    new THREE.BoxGeometry(76, 26, 36),
    new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.35, metalness: 0.3 })
  );
  gmBody.position.y = 13;
  const gmSign = new THREE.Mesh(
    new THREE.PlaneGeometry(44, 7.5),
    makeLandmarkSignMat('GRAND METROPOLITAN', '#0f172a', '#facc15', '#d4b46a')
  );
  gmSign.position.set(0, 20, 18.2);
  gm.add(gmBody, gmSign);
  scene.add(gm);

  // 3. Masjid Agung Al-Barkah (mosque.glb beside boulevard)
  const msq = new THREE.Group();
  msq.position.set(-68, -0.35, -80);
  msq.rotation.y = Math.PI * 0.5;
  void loadPolyAsset(POLY_BUILDINGS.mosque)
    .then((tpl) => {
      const inst = instantiatePolyStatic(tpl, 2.4);
      msq.add(inst.group);
    })
    .catch(() => {});
  scene.add(msq);
}

function buildCafeAndHalteCrowds(
  scene: THREE.Object3D,
  shopZones: Array<{ x: number; z: number; radius: number }>,
  isClearOfRoad: (x: number, z: number, minClearance: number) => boolean,
  isClearOfShortcuts: (x: number, z: number, extra: number) => boolean,
  polyActors: Array<{
    group: THREE.Object3D;
    mixer: THREE.AnimationMixer;
    x: number;
    z: number;
    accum: number;
  }>
): void {
  if (shopZones.length === 0) return;

  const clips = ['talk', 'drink', 'relaxed', 'idle'];
  let idx = 0;

  shopZones.forEach((sz, sIdx) => {
    for (let k = 0; k < 3; k++) {
      let cx = 0;
      let cz = 0;
      let yaw = 0;
      let placed = false;
      for (let attempt = 0; attempt < 6; attempt++) {
        const ang = ((k + attempt * 0.35) / 3) * Math.PI * 2 + sIdx * 0.7;
        const dist = 7.4 + (k % 2) * 1.4;
        const tx = sz.x + Math.cos(ang) * dist;
        const tz = sz.z + Math.sin(ang) * dist;
        if (isClearOfRoad(tx, tz, ROAD_HALF_WIDTH + 1.2) && isClearOfShortcuts(tx, tz, 2.0)) {
          cx = tx;
          cz = tz;
          yaw = ang + Math.PI;
          placed = true;
          break;
        }
      }
      if (!placed) continue;

      const charPath = ALL_POLY_CHARACTER_PATHS[idx % ALL_POLY_CHARACTER_PATHS.length];
      const clip = clips[idx % clips.length];
      idx++;

      const npcY = isClearOfRoad(cx, cz, ROAD_HALF_WIDTH + 4.0) ? -0.34 : 0.28;
      void loadPolyAsset(charPath)
        .then((tpl) => {
          const ch = instantiatePolyCharacter(tpl, clip, 0.96, 1.0);
          ch.group.position.set(cx, npcY, cz);
          ch.group.rotation.y = yaw;
          scene.add(ch.group);
          polyActors.push({
            group: ch.group,
            mixer: ch.mixer,
            x: cx,
            z: cz,
            accum: Math.random() * 0.05,
          });
        })
        .catch(() => {});
    }
  });
}

function buildRaceLRT(
  scene: THREE.Object3D,
  track: CityTrack,
  isClearOfRoad: (x: number, z: number, minClearance: number) => boolean,
  isClearOfBuildings: (x: number, z: number, extraRadius: number) => boolean,
  placedBuildings: Array<{ x: number; z: number; r: number }>
): { group: THREE.Group; pos: number; dir: 1 | -1 } {
  const viaductMat = new THREE.MeshStandardMaterial({ color: 0xb6bec8, roughness: 0.7 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1800, 1.4, 7.2), viaductMat);
  deck.position.set(210, 22.0, RACE_LRT_Z);
  scene.add(deck);

  for (let px = -660; px <= 1060; px += 90) {
    if (
      !isClearOfRoad(px, RACE_LRT_Z, ROAD_HALF_WIDTH + 6.0) ||
      !isClearOfBuildings(px, RACE_LRT_Z, 3.5) ||
      !track.isClearOfShortcuts(px, RACE_LRT_Z, 4.0)
    ) {
      continue;
    }
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 22, 2.2), viaductMat);
    pillar.position.set(px, 11, RACE_LRT_Z);
    scene.add(pillar);
    placedBuildings.push({ x: px, z: RACE_LRT_Z, r: 3.5 });
  }

  const train = new THREE.Group();
  train.position.set(0, 23.6, RACE_LRT_Z);
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xc83e37, roughness: 0.4 });
  const winMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });

  for (let c = 0; c < 4; c++) {
    const cx = (c - 1.5) * 14.5;
    const car = new THREE.Mesh(new THREE.BoxGeometry(13.2, 2.8, 2.8), whiteMat);
    car.position.x = cx;
    const stripe = new THREE.Mesh(new THREE.BoxGeometry(13.3, 0.55, 2.85), redMat);
    stripe.position.set(cx, -0.5, 0);
    const win = new THREE.Mesh(new THREE.BoxGeometry(11.0, 0.95, 2.88), winMat);
    win.position.set(cx, 0.35, 0);
    train.add(car, stripe, win);
  }
  scene.add(train);
  return { group: train, pos: -200, dir: 1 };
}

function buildRaceOutskirts(
  scene: THREE.Object3D,
  track: CityTrack,
  isClearOfRoad: (x: number, z: number, minClearance: number) => boolean,
  isClearOfShops: (x: number, z: number, extraRadius: number) => boolean,
  placedBuildings: Array<{ x: number; z: number; r: number }> = []
): void {
  const houseModels = [
    POLY_BUILDINGS.capeCod,
    POLY_BUILDINGS.cottage,
    POLY_BUILDINGS.craftsman,
    POLY_BUILDINGS.splitLevel,
  ];
  const houseBuckets: PolyInstanceTransform[][] = [[], [], [], []];
  const outerTrees: PolyInstanceTransform[] = [];
  const outerPalms: PolyInstanceTransform[] = [];
  const outerCoconuts: PolyInstanceTransform[] = [];

  let seed = 442917;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const cx = 210;
  const cz = 60;

  // 1. Outer suburban housing ring (380-480m from circuit center)
  for (let i = 0; i < 64; i++) {
    const ang = (i / 64) * Math.PI * 2 + (rand() - 0.5) * 0.04;
    const dist = 385 + (i % 3) * 32 + rand() * 14;
    const hx = cx + Math.cos(ang) * dist;
    const hz = cz + Math.sin(ang) * dist;
    if (!isClearOfRaceLRT(hx, hz, 14.5)) continue;
    if (!isClearOfRoad(hx, hz, 36) || !isClearOfShops(hx, hz, 16) || !track.isClearOfShortcuts(hx, hz, 18)) continue;

    const bucket = i % houseModels.length;
    const scale = bucket === 1 ? 1.15 : 1.0;
    placedBuildings.push({ x: hx, z: hz, r: 8.0 });
    houseBuckets[bucket].push({
      x: hx,
      y: -0.35,
      z: hz,
      rotY: Math.atan2(cx - hx, cz - hz),
      scale,
    });
  }

  for (let b = 0; b < houseModels.length; b++) {
    buildInstancedPolyModel(houseModels[b], houseBuckets[b], scene);
  }

  // 1b. Urban Corridor Apartments & Corner Apartments along Race Circuit
  const midApts: PolyInstanceTransform[] = [];
  const cornerApts: PolyInstanceTransform[] = [];
  const aptRatios = [0.05, 0.11, 0.18, 0.26, 0.62, 0.70, 0.78, 0.86, 0.94];
  const sample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };
  aptRatios.forEach((ratio, idx) => {
    track.sampleTrack(ratio * track.length, sample);
    if (sample.pos.y > 1.0) return;
    const side = idx % 2 === 0 ? -1 : 1;
    const ax = sample.pos.x + sample.right.x * side * (ROAD_HALF_WIDTH + 13.5);
    const az = sample.pos.z + sample.right.z * side * (ROAD_HALF_WIDTH + 13.5);
    if (!isClearOfRaceLRT(ax, az, 14.5)) return;
    if (!isClearOfRoad(ax, az, ROAD_HALF_WIDTH + 10.5)) return;
    if (!isClearOfShops(ax, az, 9.0) || !track.isClearOfShortcuts(ax, az, 10.0)) return;
    const rotY = Math.atan2(sample.pos.x - ax, sample.pos.z - az);
    placedBuildings.push({ x: ax, z: az, r: 9.5 });
    if (idx % 3 === 0) {
      cornerApts.push({ x: ax, y: -0.35, z: az, rotY, scale: 1.55 });
    } else {
      midApts.push({ x: ax, y: -0.35, z: az, rotY, scale: 1.55 });
    }
  });
  buildInstancedPolyModel(POLY_BUILDINGS.apartment, midApts, scene);
  buildInstancedPolyModel(POLY_BUILDINGS.cornerApartment, cornerApts, scene);

  // 2. Perimeter greenbelt treeline (450-620m from circuit center)
  for (let i = 0; i < 150; i++) {
    const ang = (i / 150) * Math.PI * 2 + (rand() - 0.5) * 0.06;
    const dist = 450 + rand() * 170;
    const tx = cx + Math.cos(ang) * dist;
    const tz = cz + Math.sin(ang) * dist;
    if (!isClearOfRaceLRT(tx, tz, 14.5)) continue;
    if (!isClearOfRoad(tx, tz, 28) || !isClearOfShops(tx, tz, 12) || !track.isClearOfShortcuts(tx, tz, 14)) continue;

    const rotY = rand() * Math.PI * 2;
    const roll = rand();
    if (roll < 0.68) {
      outerTrees.push({ x: tx, y: -0.35, z: tz, rotY, scale: 1.35 + rand() * 0.6 });
    } else if (roll < 0.84) {
      outerPalms.push({ x: tx, y: -0.35, z: tz, rotY, scale: 1.0 + rand() * 0.35 });
    } else {
      outerCoconuts.push({ x: tx, y: -0.35, z: tz, rotY, scale: 1.0 + rand() * 0.35 });
    }
  }

  buildInstancedPolyModel(POLY_TREES.tree, outerTrees, scene);
  buildInstancedPolyModel(POLY_TREES.palm, outerPalms, scene);
  buildInstancedPolyModel(POLY_TREES.coconutPalm, outerCoconuts, scene);
}
