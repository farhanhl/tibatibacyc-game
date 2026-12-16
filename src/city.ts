import * as THREE from 'three';
import { buildCoffeeShops } from './coffeeshops';
import { buildIndonesianProps } from './indonesia';
import { createCitySkyMaterial } from './shaders';
import { createContactShadowMaterial } from './shadows';
import { CityTrack, ROAD_HALF_WIDTH } from './track';
import { TrackSample } from './types';

function createDaylightFacadeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;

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
      if (frac > 0.65) ctx.fillStyle = '#7bb8e0';
      else if (frac > 0.3) ctx.fillStyle = '#5389b5';
      else ctx.fillStyle = '#3b6487';
      ctx.fillRect(c * cw + 2, r * rh + 3, cw - 4, rh - 6);
    }
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function createRukoFacadeTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 128;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = '#efe5d6';
  ctx.fillRect(0, 0, 128, 128);

  // Ground-floor rolling door & colorful shop awning
  ctx.fillStyle = '#64748b';
  ctx.fillRect(10, 78, 108, 48);
  ctx.fillStyle = '#475569';
  for (let y = 84; y < 124; y += 6) {
    ctx.fillRect(12, y, 104, 2);
  }
  ctx.fillStyle = '#c83e37';
  ctx.fillRect(4, 68, 120, 12);

  // Upper 2nd-story windows + AC boxes
  ctx.fillStyle = '#3b6487';
  for (const wx of [16, 50, 84]) {
    ctx.fillRect(wx, 20, 26, 32);
    ctx.fillStyle = '#7bb8e0';
    ctx.fillRect(wx + 3, 23, 20, 14);
    ctx.fillStyle = '#3b6487';
  }
  ctx.fillStyle = '#cbd5e1';
  ctx.fillRect(22, 56, 14, 8);
  ctx.fillRect(90, 56, 14, 8);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export interface CityEnvironment {
  skyMat: THREE.ShaderMaterial;
  skyDome: THREE.Mesh;
  update: (dt: number, elapsed: number) => void;
}

export function buildCity(scene: THREE.Object3D, track: CityTrack): CityEnvironment {
  // 1. Crisp Indonesian Morning Sky Dome
  const skyMat = createCitySkyMaterial();
  const skyDome = new THREE.Mesh(new THREE.SphereGeometry(2000, 32, 18), skyMat);
  skyDome.frustumCulled = false;
  scene.add(skyDome);

  // 2. Sunlit Urban Ground Plane
  const groundGeo = new THREE.PlaneGeometry(3400, 3400);
  groundGeo.rotateX(-Math.PI / 2);
  const groundMat = new THREE.MeshStandardMaterial({
    color: 0x5d7357,
    roughness: 0.95,
    metalness: 0.02,
  });
  const ground = new THREE.Mesh(groundGeo, groundMat);
  ground.position.y = -0.35;
  scene.add(ground);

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

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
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

  // 3. Sudirman & Flyover Office Towers (Daylight Glass)
  const facadeTex = createDaylightFacadeTexture();
  const bldgGeo = new THREE.BoxGeometry(1, 1, 1);
  const bldgMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: facadeTex,
    roughness: 0.35,
    metalness: 0.25,
  });

  const maxBuildings = 180;
  const bldgInst = new THREE.InstancedMesh(bldgGeo, bldgMat, maxBuildings);
  bldgInst.frustumCulled = false;

  const roofCapMat = new THREE.MeshStandardMaterial({ color: 0x3b475a, roughness: 0.6 });
  const roofCapInst = new THREE.InstancedMesh(bldgGeo, roofCapMat, maxBuildings);
  roofCapInst.frustumCulled = false;

  // Indonesian Ruko (shophouses with terracotta genteng roofs & Bekasi rolling-door facade on street faces)
  const maxRuko = 80;
  const rukoFrontMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: createRukoFacadeTexture(),
    roughness: 0.78,
  });
  const rukoSideMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
  const rukoBodyMats = [rukoFrontMat, rukoSideMat, rukoSideMat, rukoSideMat, rukoSideMat, rukoSideMat];
  const rukoRoofGeo = new THREE.ConeGeometry(0.75, 0.45, 4);
  rukoRoofGeo.rotateY(Math.PI * 0.25);
  const rukoRoofMat = new THREE.MeshStandardMaterial({ color: 0xb85335, roughness: 0.8 });

  const rukoInst = new THREE.InstancedMesh(bldgGeo, rukoBodyMats, maxRuko);
  const roofInst = new THREE.InstancedMesh(rukoRoofGeo, rukoRoofMat, maxRuko);
  rukoInst.frustumCulled = false;
  roofInst.frustumCulled = false;

  let bCount = 0;
  let rCount = 0;

  for (let i = 0; i < 160; i++) {
    const s = (i / 160) * track.length;
    track.sampleTrack(s, sample);
    const district = track.getDistrict(s);

    for (const side of [-1, 1]) {
      if (district.id === 2 && rCount < maxRuko) {
        // Indonesian Ruko row in Kota Tua - Menteng
        const w = 9 + rand() * 5;
        const d = 10 + rand() * 4;
        const h = 8 + rand() * 6;
        const offset = ROAD_HALF_WIDTH + 10.5 + rand() * 8;
        const bx = sample.pos.x + sample.right.x * side * offset;
        const bz = sample.pos.z + sample.right.z * side * offset;
        if (!isClearOfRoad(bx, bz, ROAD_HALF_WIDTH + 9.5)) continue;
        if (!isClearOfShops(bx, bz, 6.0) || !track.isClearOfShortcuts(bx, bz, 8.0)) continue;

        const yaw = Math.atan2(sample.tangent.x, sample.tangent.z) + (side > 0 ? 0 : Math.PI);
        dummy.position.set(bx, h * 0.5 - 0.35, bz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(w, h, d);
        dummy.updateMatrix();
        rukoInst.setMatrixAt(rCount, dummy.matrix);

        dummy.position.set(bx, h - 0.35 + 0.45 * 5.2 * 0.5, bz);
        dummy.scale.set(w * 1.12, 5.2, d * 1.12);
        dummy.updateMatrix();
        roofInst.setMatrixAt(rCount, dummy.matrix);

        const rukoColors = ['#f2e5d0', '#e6ccb2', '#d7e3d4', '#f4d3b8', '#dce6f2'];
        tint.set(rukoColors[rCount % rukoColors.length]);
        rukoInst.setColorAt(rCount, tint);
        rCount++;
      } else if (bCount < maxBuildings) {
        const w = 15 + rand() * 18;
        const d = 15 + rand() * 18;
        const h = 28 + rand() * 88;
        const offset = ROAD_HALF_WIDTH + 18 + rand() * 38;
        const bx = sample.pos.x + sample.right.x * side * offset;
        const bz = sample.pos.z + sample.right.z * side * offset;
        if (!isClearOfRoad(bx, bz, ROAD_HALF_WIDTH + Math.max(w, d) * 0.65 + 5)) continue;
        if (!isClearOfShops(bx, bz, 9.0) || !track.isClearOfShortcuts(bx, bz, 9.0)) continue;

        dummy.position.set(bx, h * 0.5 - 0.35, bz);
        dummy.rotation.set(0, Math.atan2(sample.tangent.x, sample.tangent.z), 0);
        dummy.scale.set(w, h, d);
        dummy.updateMatrix();
        bldgInst.setMatrixAt(bCount, dummy.matrix);

        const capH = 2.5 + rand() * 5.0;
        dummy.position.set(bx, h - 0.35 + capH * 0.5, bz);
        dummy.scale.set(w * 0.62, capH, d * 0.62);
        dummy.updateMatrix();
        roofCapInst.setMatrixAt(bCount, dummy.matrix);

        tint.set(district.id === 0 ? '#dce8f2' : '#d2dce8');
        tint.offsetHSL(0, 0, (rand() - 0.5) * 0.1);
        bldgInst.setColorAt(bCount, tint);
        bCount++;
      }
    }
  }
  bldgInst.count = bCount;
  bldgInst.instanceMatrix.needsUpdate = true;
  if (bldgInst.instanceColor) bldgInst.instanceColor.needsUpdate = true;
  roofCapInst.count = bCount;
  roofCapInst.instanceMatrix.needsUpdate = true;
  scene.add(bldgInst, roofCapInst);

  rukoInst.count = rCount;
  roofInst.count = rCount;
  rukoInst.instanceMatrix.needsUpdate = true;
  roofInst.instanceMatrix.needsUpdate = true;
  if (rukoInst.instanceColor) rukoInst.instanceColor.needsUpdate = true;
  scene.add(rukoInst, roofInst);

  // 4. Streetlamps (Daytime metallic poles along curb)
  const lampCount = 96;
  const poleGeo = new THREE.CylinderGeometry(0.11, 0.15, 7.0, 6);
  const headGeo = new THREE.BoxGeometry(0.85, 0.22, 0.4);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x647080, roughness: 0.45, metalness: 0.4 });
  const headMat = new THREE.MeshStandardMaterial({ color: 0xdfe6ee, roughness: 0.3 });

  const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, lampCount);
  const headInst = new THREE.InstancedMesh(headGeo, headMat, lampCount);
  poleInst.frustumCulled = false;
  headInst.frustumCulled = false;

  let lIdx = 0;
  for (let i = 0; i < 48 && lIdx < lampCount; i++) {
    const s = (i / 48) * track.length;
    track.sampleTrack(s, sample);
    for (const side of [-1, 1]) {
      const onFlyover = sample.pos.y >= 1.4;
      const lampOffset = onFlyover ? ROAD_HALF_WIDTH + 0.35 : ROAD_HALF_WIDTH + 0.8;
      const lx = sample.pos.x + sample.right.x * side * lampOffset;
      const lz = sample.pos.z + sample.right.z * side * lampOffset;
      if (side === 1 && !track.isClearOfShortcuts(lx, lz, 4.5)) continue;
      const ly = sample.pos.y;
      const baseLift = onFlyover ? 0.9 : -0.1;

      dummy.position.set(lx, ly + 3.5 + baseLift, lz);
      dummy.rotation.set(0, Math.atan2(sample.tangent.x, sample.tangent.z), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(lIdx, dummy.matrix);

      dummy.position.set(
        lx - sample.right.x * side * 0.42,
        ly + 7.0 + baseLift,
        lz - sample.right.z * side * 0.42
      );
      dummy.updateMatrix();
      headInst.setMatrixAt(lIdx, dummy.matrix);
      lIdx++;
    }
  }
  poleInst.count = lIdx;
  headInst.count = lIdx;
  poleInst.instanceMatrix.needsUpdate = true;
  headInst.instanceMatrix.needsUpdate = true;
  scene.add(poleInst, headInst);

  // 5. Lush Multi-Cluster Tropical Boulevard Trees + Tree Contact Shadows
  const treeCount = 86;
  const trunkGeo = new THREE.CylinderGeometry(0.24, 0.36, 3.8, 6);
  const crownGeo = new THREE.DodecahedronGeometry(2.1, 0);
  const treeShadowGeo = new THREE.PlaneGeometry(5.6, 5.6);
  treeShadowGeo.rotateX(-Math.PI / 2);

  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.9 });
  const crownMatA = new THREE.MeshStandardMaterial({ color: 0x2f7e3d, roughness: 0.78 });
  const crownMatB = new THREE.MeshStandardMaterial({ color: 0x3f9446, roughness: 0.76 });
  const crownMatC = new THREE.MeshStandardMaterial({ color: 0x256632, roughness: 0.8 });

  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, treeCount);
  const crownAInst = new THREE.InstancedMesh(crownGeo, crownMatA, treeCount);
  const crownBInst = new THREE.InstancedMesh(crownGeo, crownMatB, treeCount);
  const crownCInst = new THREE.InstancedMesh(crownGeo, crownMatC, treeCount);
  const treeShadowInst = new THREE.InstancedMesh(
    treeShadowGeo,
    createContactShadowMaterial(0.38),
    treeCount
  );
  trunkInst.frustumCulled = false;
  crownAInst.frustumCulled = false;
  crownBInst.frustumCulled = false;
  crownCInst.frustumCulled = false;
  treeShadowInst.frustumCulled = false;

  let tIdx = 0;
  for (let i = 0; i < 86 && tIdx < treeCount; i++) {
    const s = (i / 86) * track.length;
    track.sampleTrack(s, sample);
    if (sample.pos.y > 1.6) continue;

    const side = i % 2 === 0 ? -1 : 1;
    const tx = sample.pos.x + sample.right.x * side * (ROAD_HALF_WIDTH + 5.1);
    const tz = sample.pos.z + sample.right.z * side * (ROAD_HALF_WIDTH + 5.1);
    if (!isClearOfRoad(tx, tz, ROAD_HALF_WIDTH + 4.2)) continue;
    if (!isClearOfShops(tx, tz, 3.0) || !track.isClearOfShortcuts(tx, tz, 3.5)) continue;

    const rot = rand() * Math.PI * 2;
    const sc = 0.85 + rand() * 0.4;

    dummy.position.set(tx, 1.55, tz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(1, 1, 1);
    dummy.updateMatrix();
    trunkInst.setMatrixAt(tIdx, dummy.matrix);

    dummy.position.set(tx, -0.32, tz);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.setScalar(sc);
    dummy.updateMatrix();
    treeShadowInst.setMatrixAt(tIdx, dummy.matrix);

    dummy.position.set(tx, 4.1, tz);
    dummy.rotation.set(0, rot, 0);
    dummy.scale.set(sc, sc * 0.92, sc);
    dummy.updateMatrix();
    crownAInst.setMatrixAt(tIdx, dummy.matrix);

    dummy.position.set(tx + Math.cos(rot) * 0.9, 5.2, tz + Math.sin(rot) * 0.9);
    dummy.scale.setScalar(sc * 0.78);
    dummy.updateMatrix();
    crownBInst.setMatrixAt(tIdx, dummy.matrix);

    dummy.position.set(tx - Math.cos(rot) * 0.95, 3.8, tz - Math.sin(rot) * 0.95);
    dummy.scale.setScalar(sc * 0.74);
    dummy.updateMatrix();
    crownCInst.setMatrixAt(tIdx, dummy.matrix);
    tIdx++;
  }
  trunkInst.count = tIdx;
  crownAInst.count = tIdx;
  crownBInst.count = tIdx;
  crownCInst.count = tIdx;
  treeShadowInst.count = tIdx;
  trunkInst.instanceMatrix.needsUpdate = true;
  crownAInst.instanceMatrix.needsUpdate = true;
  crownBInst.instanceMatrix.needsUpdate = true;
  crownCInst.instanceMatrix.needsUpdate = true;
  treeShadowInst.instanceMatrix.needsUpdate = true;
  scene.add(trunkInst, crownAInst, crownBInst, crownCInst, treeShadowInst);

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
      if (!isClearOfShops(hx, hz, 3.2) || !track.isClearOfShortcuts(hx, hz, 3.5)) continue;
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
  scene.add(hedgeInst);

  // 5c. Kampung Houses & Trees along Jalan Tikus + Bekasi Billboards, Traffic Lights & Halte
  buildShortcutKampung(scene, track, isClearOfRoad, isClearOfShops);
  buildBillboards(scene, track, isClearOfShops);
  const trafficLights = buildTrafficLights(scene, track);
  buildHalteShelters(scene, track, isClearOfShops);
  buildRaceBekasiLandmarks(scene);
  buildCafeAndHalteCrowds(
    scene,
    shopZones,
    isClearOfRoad,
    (x, z, extra) => track.isClearOfShortcuts(x, z, extra)
  );
  const lrtTrain = buildRaceLRT(scene);
  const birds = buildMorningBirds(scene);

  // 6. Merah-Putih Indonesian Street Flags along Sudirman Ave
  const flagCount = 24;
  const fPoleGeo = new THREE.CylinderGeometry(0.05, 0.06, 4.6, 5);
  const fHalfGeo = new THREE.BoxGeometry(0.06, 0.48, 1.15);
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
  scene.add(fPoleInst, fRedInst, fWhiteInst);

  return {
    skyMat,
    skyDome,
    update: (dt: number, elapsed: number) => {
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

      // Circling morning birds
      birds.update(elapsed);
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
  const houseGeo = new THREE.BoxGeometry(1, 1, 1);
  const roofGeo = new THREE.ConeGeometry(0.75, 0.45, 4);
  roofGeo.rotateY(Math.PI * 0.25);

  const houseMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.82 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
  const trunkGeo = new THREE.CylinderGeometry(0.18, 0.28, 3.2, 6);
  const crownGeo = new THREE.DodecahedronGeometry(1.75, 0);
  const trunkMat = new THREE.MeshStandardMaterial({ color: 0x5c4636, roughness: 0.9 });
  const crownMat = new THREE.MeshStandardMaterial({ color: 0x358242, roughness: 0.78 });

  const houseInst = new THREE.InstancedMesh(houseGeo, houseMat, maxHouses);
  const roofInst = new THREE.InstancedMesh(roofGeo, roofMat, maxHouses);
  const trunkInst = new THREE.InstancedMesh(trunkGeo, trunkMat, maxTrees);
  const crownInst = new THREE.InstancedMesh(crownGeo, crownMat, maxTrees);
  houseInst.frustumCulled = false;
  roofInst.frustumCulled = false;
  trunkInst.frustumCulled = false;
  crownInst.frustumCulled = false;

  let seed = 427193;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  const wallPalette = ['#f3e8d2', '#e7d3b7', '#d9e6d5', '#f2d5c4', '#dde6f0', '#efe3b8'];
  const roofPalette = ['#b85335', '#9e442c', '#4b5d67', '#3a6b54'];
  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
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
      const yaw = Math.atan2(tan.x, tan.z);

      const candidateOffsets = [
        sc.halfWidth + 5.8 + rand() * 3.5,
        sc.halfWidth + 15.5 + rand() * 8.5,
        -(sc.halfWidth + 6.5 + rand() * 2.5),
      ];

      for (const offset of candidateOffsets) {
        if (hIdx >= maxHouses) break;
        const hx = pos.x + right.x * offset;
        const hz = pos.z + right.z * offset;
        const w = 5.4 + rand() * 3.0;
        const d = 5.8 + rand() * 2.4;
        const h = 3.4 + rand() * 2.0;

        if (!isClearOfRoad(hx, hz, ROAD_HALF_WIDTH + 9.0)) continue;
        if (!track.isClearOfShortcuts(hx, hz, 3.8)) continue;
        if (!isClearOfShops(hx, hz, 5.0)) continue;
        if (!isClearOfHouses(hx, hz, 4.2)) continue;

        dummy.position.set(hx, h * 0.5 - 0.35, hz);
        dummy.rotation.set(0, yaw + (rand() - 0.5) * 0.14, 0);
        dummy.scale.set(w, h, d);
        dummy.updateMatrix();
        houseInst.setMatrixAt(hIdx, dummy.matrix);

        const roofScaleY = 2.4 + rand() * 1.1;
        dummy.position.set(hx, h - 0.35 + 0.45 * roofScaleY * 0.5, hz);
        dummy.scale.set(w * 1.14, roofScaleY, d * 1.14);
        dummy.updateMatrix();
        roofInst.setMatrixAt(hIdx, dummy.matrix);

        tint.set(wallPalette[(hIdx + i) % wallPalette.length]);
        houseInst.setColorAt(hIdx, tint);
        tint.set(roofPalette[(hIdx + Math.floor(rand() * 4)) % roofPalette.length]);
        roofInst.setColorAt(hIdx, tint);

        placedHouses.push({ x: hx, z: hz, r: Math.max(w, d) * 0.55 });
        hIdx++;
      }

      // Flanking tropical trees along alley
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
          dummy.position.set(tx, 1.25, tz);
          dummy.rotation.set(0, rand() * Math.PI * 2, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          trunkInst.setMatrixAt(tIdx, dummy.matrix);

          dummy.position.set(tx, 3.3, tz);
          dummy.scale.set(scTree, scTree * 0.9, scTree);
          dummy.updateMatrix();
          crownInst.setMatrixAt(tIdx, dummy.matrix);
          tIdx++;
        }
      }
    }
  }

  houseInst.count = hIdx;
  roofInst.count = hIdx;
  houseInst.instanceMatrix.needsUpdate = true;
  roofInst.instanceMatrix.needsUpdate = true;
  if (houseInst.instanceColor) houseInst.instanceColor.needsUpdate = true;
  if (roofInst.instanceColor) roofInst.instanceColor.needsUpdate = true;

  trunkInst.count = tIdx;
  crownInst.count = tIdx;
  trunkInst.instanceMatrix.needsUpdate = true;
  crownInst.instanceMatrix.needsUpdate = true;

  scene.add(houseInst, roofInst, trunkInst, crownInst);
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
    return new THREE.MeshBasicMaterial({ map: tex });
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

    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 6), steelMat);
    legL.position.set(-2.8, 3.1, 0);
    const legR = new THREE.Mesh(new THREE.CylinderGeometry(0.18, 0.22, 6.2, 6), steelMat);
    legR.position.set(2.8, 3.1, 0);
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
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2c3440, roughness: 0.4, metalness: 0.5 });
  const rigs: TrafficLightRig[] = [];

  for (let i = 0; i < 5; i++) {
    const s = ((i * 360 + 344) % track.length);
    track.sampleTrack(s, sample);
    if (sample.pos.y > 1.2) continue;

    const px = sample.pos.x + sample.right.x * (ROAD_HALF_WIDTH + 0.7);
    const pz = sample.pos.z + sample.right.z * (ROAD_HALF_WIDTH + 0.7);
    if (!track.isClearOfShortcuts(px, pz, 4.0)) continue;

    const rMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
    const yMat = new THREE.MeshBasicMaterial({ color: 0x332908 });
    const gMat = new THREE.MeshBasicMaterial({ color: 0x112a1a });

    const grp = new THREE.Group();
    grp.position.set(px, sample.pos.y, pz);
    grp.lookAt(
      px - sample.tangent.x * 10,
      sample.pos.y,
      pz - sample.tangent.z * 10
    );

    const vPole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 6.7, 6), poleMat);
    vPole.position.set(0, 3.1, 0);
    const hArm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.4, 6), poleMat);
    hArm.rotation.z = Math.PI / 2;
    hArm.position.set(-2.1, 6.1, 0);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.35, 0.42), poleMat);
    box.position.set(-3.2, 5.7, 0);

    const rLens = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), rMat);
    rLens.position.set(-3.2, 6.1, 0.22);
    const yLens = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), yMat);
    yLens.position.set(-3.2, 5.7, 0.22);
    const gLens = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), gMat);
    gLens.position.set(-3.2, 5.3, 0.22);

    grp.add(vPole, hArm, box, rLens, yLens, gLens);
    scene.add(grp);
    rigs.push({ rMat, yMat, gMat, phase: i * 2.7 });
  }
  return rigs;
}

function buildHalteShelters(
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
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x3b4454, roughness: 0.45, metalness: 0.4 });
  const roofMat = new THREE.MeshStandardMaterial({ color: 0xc83e37, roughness: 0.5 });
  const glassMat = new THREE.MeshStandardMaterial({ color: 0x88b4cc, transparent: true, opacity: 0.45 });
  const benchMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.6 });

  const ratios = [0.065, 0.25, 0.75, 0.925];
  ratios.forEach((r) => {
    const s = r * track.length;
    track.sampleTrack(s, sample);
    if (sample.pos.y > 1.0) return;

    const hx = sample.pos.x + sample.right.x * (ROAD_HALF_WIDTH + 5.3);
    const hz = sample.pos.z + sample.right.z * (ROAD_HALF_WIDTH + 5.3);
    if (!isClearOfShops(hx, hz, 5.0) || !track.isClearOfShortcuts(hx, hz, 4.5)) return;

    const grp = new THREE.Group();
    grp.position.set(hx, -0.35, hz);
    grp.lookAt(sample.pos.x, -0.35, sample.pos.z);

    const pad = new THREE.Mesh(new THREE.BoxGeometry(6.4, 0.55, 2.3), benchMat);
    pad.position.set(0, 0.27, 0);
    const roof = new THREE.Mesh(new THREE.BoxGeometry(6.2, 0.22, 2.2), roofMat);
    roof.position.set(0, 3.35, 0);
    const backGlass = new THREE.Mesh(new THREE.BoxGeometry(5.8, 2.4, 0.08), glassMat);
    backGlass.position.set(0, 1.75, -0.85);
    const bench = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.14, 0.55), benchMat);
    bench.position.set(0, 0.95, -0.45);
    for (const px of [-2.8, 2.8]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.14, 2.9, 0.14), steelMat);
      post.position.set(px, 1.9, -0.85);
      grp.add(post);
    }
    grp.add(pad, roof, backGlass, bench);
    scene.add(grp);
  });
}

function makeLandmarkSignMat(
  title: string,
  bg: string,
  fg: string,
  acc: string
): THREE.MeshBasicMaterial {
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
  return new THREE.MeshBasicMaterial({ map: tex });
}

function buildRaceBekasiLandmarks(scene: THREE.Object3D): void {
  // 1. Summarecon Mall Bekasi (midground near Flyover)
  const smb = new THREE.Group();
  smb.position.set(250, -0.35, -145);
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

  // 3. Masjid Agung Al-Barkah (iconic white & emerald dome beside boulevard)
  const msq = new THREE.Group();
  msq.position.set(-68, -0.35, -80);
  const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
  const domeMat = new THREE.MeshStandardMaterial({ color: 0x0b6e4f, roughness: 0.35, metalness: 0.2 });
  const hall = new THREE.Mesh(new THREE.BoxGeometry(30, 11, 30), whiteMat);
  hall.position.y = 5.5;
  const dome = new THREE.Mesh(new THREE.SphereGeometry(10.5, 16, 12, 0, Math.PI * 2, 0, Math.PI * 0.55), domeMat);
  dome.position.y = 11;
  msq.add(hall, dome);
  for (const [mx, mz] of [
    [-16, -16],
    [16, -16],
  ]) {
    const min = new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.5, 25, 8), whiteMat);
    min.position.set(mx, 12.5, mz);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(1.5, 3.2, 8), domeMat);
    cap.position.set(mx, 26.5, mz);
    msq.add(min, cap);
  }
  scene.add(msq);
}

function buildCafeAndHalteCrowds(
  scene: THREE.Object3D,
  shopZones: Array<{ x: number; z: number; radius: number }>,
  isClearOfRoad: (x: number, z: number, minClearance: number) => boolean,
  isClearOfShortcuts: (x: number, z: number, extra: number) => boolean
): void {
  const maxCrowd = Math.min(48, shopZones.length * 4);
  if (maxCrowd === 0) return;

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
    maxCrowd
  );
  const headInst = new THREE.InstancedMesh(
    headGeo,
    new THREE.MeshStandardMaterial({ color: 0xd19c7c, roughness: 0.7 }),
    maxCrowd
  );
  const hairInst = new THREE.InstancedMesh(
    hairGeo,
    new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.8 }),
    maxCrowd
  );
  const legMat = new THREE.MeshStandardMaterial({ color: 0x243044, roughness: 0.8 });
  const legLInst = new THREE.InstancedMesh(legGeo, legMat, maxCrowd);
  const legRInst = new THREE.InstancedMesh(legGeo, legMat, maxCrowd);
  const armMat = new THREE.MeshStandardMaterial({ color: 0xd19c7c, roughness: 0.75 });
  const armLInst = new THREE.InstancedMesh(armGeo, armMat, maxCrowd);
  const armRInst = new THREE.InstancedMesh(armGeo, armMat, maxCrowd);
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x181b22, roughness: 0.7 });
  const shoeLInst = new THREE.InstancedMesh(shoeGeo, shoeMat, maxCrowd);
  const shoeRInst = new THREE.InstancedMesh(shoeGeo, shoeMat, maxCrowd);
  const shadowInst = new THREE.InstancedMesh(shadowGeo, createContactShadowMaterial(0.35), maxCrowd);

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
    scene.add(m);
  }

  const dummy = new THREE.Object3D();
  const tint = new THREE.Color();
  const palette = ['#f97316', '#0ea5e9', '#10b981', '#e11d48', '#facc15', '#ffffff'];
  let idx = 0;

  shopZones.forEach((sz, sIdx) => {
    for (let k = 0; k < 4 && idx < maxCrowd; k++) {
      let cx = 0;
      let cz = 0;
      let yaw = 0;
      let placed = false;
      for (let attempt = 0; attempt < 6; attempt++) {
        const ang = ((k + attempt * 0.35) / 4) * Math.PI * 2 + sIdx * 0.7;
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
      const baseY = 0.02;

      dummy.position.set(cx, baseY + 0.02, cz);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      shadowInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(cx, baseY + 0.98, cz);
      dummy.updateMatrix();
      torsoInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(cx, baseY + 1.42, cz);
      dummy.updateMatrix();
      headInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(cx, baseY + 1.45, cz);
      dummy.updateMatrix();
      hairInst.setMatrixAt(idx, dummy.matrix);

      const rx = Math.cos(yaw) * 0.11;
      const rz = -Math.sin(yaw) * 0.11;
      dummy.position.set(cx - rx, baseY + 0.37, cz - rz);
      dummy.updateMatrix();
      legLInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(cx + rx, baseY + 0.37, cz + rz);
      dummy.updateMatrix();
      legRInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(cx - rx, baseY + 0.04, cz - rz);
      dummy.updateMatrix();
      shoeLInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(cx + rx, baseY + 0.04, cz + rz);
      dummy.updateMatrix();
      shoeRInst.setMatrixAt(idx, dummy.matrix);

      const ax = Math.cos(yaw) * 0.25;
      const az = -Math.sin(yaw) * 0.25;
      dummy.position.set(cx - ax, baseY + 0.96, cz - az);
      dummy.updateMatrix();
      armLInst.setMatrixAt(idx, dummy.matrix);
      dummy.position.set(cx + ax, baseY + 0.96, cz + az);
      dummy.updateMatrix();
      armRInst.setMatrixAt(idx, dummy.matrix);

      tint.set(palette[(idx + sIdx) % palette.length]);
      torsoInst.setColorAt(idx, tint);
      idx++;
    }
  });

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

function buildRaceLRT(scene: THREE.Object3D): { group: THREE.Group; pos: number; dir: 1 | -1 } {
  const viaductMat = new THREE.MeshStandardMaterial({ color: 0xb6bec8, roughness: 0.7 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1000, 1.4, 7.2), viaductMat);
  deck.position.set(150, 22.0, -150);
  scene.add(deck);

  for (let px = -300; px <= 600; px += 90) {
    if (Math.abs(px) < 40) continue;
    const pillar = new THREE.Mesh(new THREE.BoxGeometry(2.2, 22, 2.2), viaductMat);
    pillar.position.set(px, 11, -150);
    scene.add(pillar);
  }

  const train = new THREE.Group();
  train.position.set(0, 23.6, -150);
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

function buildMorningBirds(scene: THREE.Object3D): { update: (elapsed: number) => void } {
  const count = 24;
  const wingGeo = new THREE.BoxGeometry(0.45, 0.04, 0.18);
  wingGeo.translate(0.22, 0, 0);
  const birdMat = new THREE.MeshBasicMaterial({ color: 0x1e293b });
  const leftInst = new THREE.InstancedMesh(wingGeo, birdMat, count);
  const rightInst = new THREE.InstancedMesh(wingGeo, birdMat, count);
  leftInst.frustumCulled = false;
  rightInst.frustumCulled = false;
  scene.add(leftInst, rightInst);

  const dummy = new THREE.Object3D();
  const seeds = Array.from({ length: count }, (_, i) => ({
    cx: ((i % 4) - 1.5) * 130 + 120,
    cz: (Math.floor(i / 4) - 2.5) * 120,
    radius: 36 + (i % 5) * 12,
    y: 26 + (i % 6) * 4,
    speed: 0.28 + (i % 4) * 0.06,
    phase: i * 1.3,
  }));

  return {
    update: (elapsed: number) => {
      for (let i = 0; i < count; i++) {
        const b = seeds[i];
        const ang = elapsed * b.speed + b.phase;
        const bx = b.cx + Math.cos(ang) * b.radius;
        const bz = b.cz + Math.sin(ang) * b.radius;
        const by = b.y + Math.sin(elapsed * 1.4 + b.phase) * 1.2;
        const flap = Math.sin(elapsed * 9.5 + b.phase) * 0.55;
        const yaw = -ang;

        dummy.position.set(bx, by, bz);
        dummy.rotation.set(0, yaw, flap);
        dummy.updateMatrix();
        rightInst.setMatrixAt(i, dummy.matrix);

        dummy.rotation.set(0, yaw + Math.PI, flap);
        dummy.updateMatrix();
        leftInst.setMatrixAt(i, dummy.matrix);
      }
      leftInst.instanceMatrix.needsUpdate = true;
      rightInst.instanceMatrix.needsUpdate = true;
    },
  };
}
