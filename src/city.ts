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

export interface CityEnvironment {
  skyMat: THREE.ShaderMaterial;
  skyDome: THREE.Mesh;
}

export function buildCity(scene: THREE.Scene, track: CityTrack): CityEnvironment {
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

  // Indonesian Ruko (shophouses with terracotta genteng roofs)
  const maxRuko = 80;
  const rukoBodyMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.78 });
  const rukoRoofGeo = new THREE.ConeGeometry(0.75, 0.45, 4);
  rukoRoofGeo.rotateY(Math.PI * 0.25);
  const rukoRoofMat = new THREE.MeshStandardMaterial({ color: 0xb85335, roughness: 0.8 });

  const rukoInst = new THREE.InstancedMesh(bldgGeo, rukoBodyMat, maxRuko);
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

        const yaw = Math.atan2(sample.tangent.x, sample.tangent.z);
        dummy.position.set(bx, h * 0.5 - 0.35, bz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(w, h, d);
        dummy.updateMatrix();
        rukoInst.setMatrixAt(rCount, dummy.matrix);

        dummy.position.set(bx, h + 0.41, bz);
        dummy.scale.set(w * 1.08, 3.6, d * 1.08);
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

  // 5c. Bekasi Billboards / Baliho, Traffic Lights & Halte TransPatriot
  buildBillboards(scene, track, isClearOfShops);
  buildTrafficLights(scene, track);
  buildHalteShelters(scene, track, isClearOfShops);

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

  return { skyMat, skyDome };
}

function buildBillboards(
  scene: THREE.Scene,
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

function buildTrafficLights(scene: THREE.Scene, track: CityTrack): void {
  const sample: TrackSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x2c3440, roughness: 0.4, metalness: 0.5 });
  const redMat = new THREE.MeshBasicMaterial({ color: 0xef4444 });
  const yelMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
  const grnMat = new THREE.MeshBasicMaterial({ color: 0x22c55e });

  for (let i = 0; i < 5; i++) {
    const s = ((i * 360 + 344) % track.length);
    track.sampleTrack(s, sample);
    if (sample.pos.y > 1.2) continue;

    const grp = new THREE.Group();
    grp.position.set(
      sample.pos.x + sample.right.x * (ROAD_HALF_WIDTH + 0.7),
      sample.pos.y,
      sample.pos.z + sample.right.z * (ROAD_HALF_WIDTH + 0.7)
    );
    grp.lookAt(
      sample.pos.x - sample.tangent.x * 10,
      sample.pos.y,
      sample.pos.z - sample.tangent.z * 10
    );

    const vPole = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.18, 6.7, 6), poleMat);
    vPole.position.set(0, 3.1, 0);
    const hArm = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.12, 4.4, 6), poleMat);
    hArm.rotation.z = Math.PI / 2;
    hArm.position.set(2.1, 6.1, 0);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.5, 1.35, 0.42), poleMat);
    box.position.set(3.2, 5.7, 0);

    const rLens = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), redMat);
    rLens.position.set(3.2, 6.1, 0.22);
    const yLens = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), yelMat);
    yLens.position.set(3.2, 5.7, 0.22);
    const gLens = new THREE.Mesh(new THREE.SphereGeometry(0.14, 8, 8), grnMat);
    gLens.position.set(3.2, 5.3, 0.22);

    grp.add(vPole, hArm, box, rLens, yLens, gLens);
    scene.add(grp);
  }
}

function buildHalteShelters(
  scene: THREE.Scene,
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
