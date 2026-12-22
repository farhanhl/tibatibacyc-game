import * as THREE from 'three';
import { ShopFootprint } from './coffeeshops';
import {
  buildInstancedPolyModel,
  instantiatePolyStatic,
  loadPolyAsset,
  POLY_BUILDINGS,
  POLY_UTILITIES,
  PolyInstanceTransform,
} from '../../assets/polyMollyAssets';
import { CityTrack, ROAD_HALF_WIDTH } from './track';
import { TimeOfDay, TrackSample, WeatherMode } from '../../core/types';

function makeLocalSignTexture(
  title: string,
  sub: string,
  bg: string,
  fg: string,
  stripe1: string,
  stripe2: string
): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 144;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 144);
  ctx.fillStyle = stripe1;
  ctx.fillRect(0, 0, 512, 16);
  ctx.fillStyle = stripe2;
  ctx.fillRect(0, 128, 512, 16);

  ctx.fillStyle = fg;
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 58);

  ctx.font = 'bold 20px sans-serif';
  ctx.fillStyle = stripe2;
  ctx.fillText(sub, 256, 102);

  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildIndonesianProps(
  scene: THREE.Object3D,
  track: CityTrack,
  isClearOfShops: (x: number, z: number, extra: number) => boolean,
  isClearOfShortcuts: (x: number, z: number, extra: number) => boolean
): ShopFootprint[] {
  const localFootprints: ShopFootprint[] = [];
  const sample: TrackSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };

  // 1. Local Ruko: Bekasi Mart, Warmindo 24 Jam, Tambal Ban
  const localShops: Array<{
    ratio: number;
    side: -1 | 1;
    kind: 'mart' | 'warmindo' | 'tambal';
  }> = [
    { ratio: 0.075, side: 1, kind: 'mart' },
    { ratio: 0.165, side: -1, kind: 'warmindo' },
    { ratio: 0.255, side: 1, kind: 'tambal' },
    { ratio: 0.695, side: -1, kind: 'mart' },
    { ratio: 0.775, side: -1, kind: 'warmindo' },
    { ratio: 0.915, side: -1, kind: 'tambal' },
  ];

  const signMats = {
    mart: new THREE.MeshStandardMaterial({
      roughness: 0.78,
      metalness: 0.04,
      map: makeLocalSignTexture(
        'BEKASI MART',
        'MINIMARKET • ATM • KOPI DINGIN',
        '#ffffff',
        '#1d4ed8',
        '#dc2626',
        '#facc15'
      ),
    }),
    warmindo: new THREE.MeshStandardMaterial({
      roughness: 0.78,
      metalness: 0.04,
      map: makeLocalSignTexture(
        'WARMINDO 24 JAM',
        'INDOMIE • GORENGAN • ES TEH',
        '#14532d',
        '#ffffff',
        '#facc15',
        '#ef4444'
      ),
    }),
    tambal: new THREE.MeshStandardMaterial({
      roughness: 0.78,
      metalness: 0.04,
      map: makeLocalSignTexture(
        'TAMBAL BAN',
        'ISI ANGIN • TUBELESS • 24 JAM',
        '#111827',
        '#facc15',
        '#facc15',
        '#ef4444'
      ),
    }),
  };

  const tireMat = new THREE.MeshStandardMaterial({ color: 0x181b22, roughness: 0.85 });
  const redTankMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, metalness: 0.3 });

  for (let idx = 0; idx < localShops.length; idx++) {
    const ls = localShops[idx];
    track.sampleTrack(ls.ratio * track.length, sample);
    if (sample.pos.y > 1.0) continue;

    const sx = sample.pos.x + sample.right.x * ls.side * (ROAD_HALF_WIDTH + 8.6);
    const sz = sample.pos.z + sample.right.z * ls.side * (ROAD_HALF_WIDTH + 8.6);
    if (!isClearOfShops(sx, sz, 6.0) || !isClearOfShortcuts(sx, sz, 7.0)) continue;

    const grp = new THREE.Group();
    grp.position.set(sx, -0.35, sz);
    grp.lookAt(sample.pos.x, -0.35, sample.pos.z);

    const isMart = ls.kind === 'mart';
    const useAltStore = isMart && idx % 2 === 1;
    const relPath = isMart
      ? useAltStore
        ? POLY_BUILDINGS.store
        : POLY_BUILDINGS.convenienceStore
      : POLY_BUILDINGS.streetKiosk;
    const modelScale = isMart ? (useAltStore ? 0.0175 : 0.85) : 1.45;
    void loadPolyAsset(relPath)
      .then((tpl) => {
        const inst = instantiatePolyStatic(tpl, modelScale);
        grp.add(inst.group);
      })
      .catch(() => {});

    if (useAltStore) {
      const signPostMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.45, metalness: 0.45 });
      const signBack = new THREE.Mesh(new THREE.BoxGeometry(3.7, 1.02, 0.14), signPostMat);
      signBack.position.set(3.5, 2.66, 4.47);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 0.95), signMats[ls.kind]);
      sign.position.set(3.5, 2.66, 4.55);
      const postGeo = new THREE.CylinderGeometry(0.06, 0.07, 2.15, 6);
      for (const pxOff of [-1.4, 1.4]) {
        const post = new THREE.Mesh(postGeo, signPostMat);
        post.position.set(3.5 + pxOff, 1.075, 4.47);
        grp.add(post);
      }
      grp.add(signBack, sign);
    } else {
      const sign = new THREE.Mesh(
        new THREE.PlaneGeometry(isMart ? 6.8 : 4.2, isMart ? 1.5 : 1.05),
        signMats[ls.kind]
      );
      sign.position.set(0, isMart ? 4.55 : 4.35, isMart ? 3.65 : 1.95);
      grp.add(sign);
    }

    if (ls.kind === 'tambal') {
      for (let t = 0; t < 3; t++) {
        const tire = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.11, 8, 14), tireMat);
        tire.rotation.x = Math.PI / 2;
        tire.position.set(-3.1, 0.25 + t * 0.24, 2.8);
        grp.add(tire);
      }
      const comp = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.85, 10), redTankMat);
      comp.rotation.z = Math.PI / 2;
      comp.position.set(3.0, 0.45, 2.8);
      grp.add(comp);
    }

    scene.add(grp);
    localFootprints.push({ x: sx, z: sz, radius: 12.5 });
  }

  // 2. PKL Gerobak (PolyMolly carriage.glb)
  const pklRatios = [0.03, 0.135, 0.19, 0.275, 0.675, 0.75, 0.82, 0.90, 0.97];
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.82 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 });

  const pklCarriages: PolyInstanceTransform[] = [];
  pklRatios.forEach((r, idx) => {
    track.sampleTrack(r * track.length, sample);
    if (sample.pos.y > 0.9) return;
    const side = idx % 2 === 0 ? -1 : 1;
    const px = sample.pos.x + sample.right.x * side * (ROAD_HALF_WIDTH + 4.3);
    const pz = sample.pos.z + sample.right.z * side * (ROAD_HALF_WIDTH + 4.3);
    if (!isClearOfShops(px, pz, 2.5) || !isClearOfShortcuts(px, pz, 3.0)) return;

    pklCarriages.push({
      x: px,
      y: -0.35,
      z: pz,
      rotY: Math.atan2(sample.pos.x - px, sample.pos.z - pz),
      scale: 0.96,
    });
  });
  buildInstancedPolyModel(POLY_UTILITIES.carriage, pklCarriages, scene);

  // 3. Starling (Sepeda Kopi Keliling) along curb edge
  const starlingRatios = [0.055, 0.23, 0.71, 0.875];
  const thermosMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.35 });
  starlingRatios.forEach((r, idx) => {
    track.sampleTrack(r * track.length, sample);
    if (sample.pos.y > 0.9) return;
    const side = idx % 2 === 0 ? -1 : 1;
    const sx = sample.pos.x + sample.right.x * side * (ROAD_HALF_WIDTH + 1.1);
    const sz = sample.pos.z + sample.right.z * side * (ROAD_HALF_WIDTH + 1.1);
    if (!isClearOfShortcuts(sx, sz, 2.5)) return;

    const starling = new THREE.Group();
    starling.position.set(sx, sample.pos.y + 0.30, sz);
    starling.lookAt(
      sample.pos.x + sample.tangent.x * 10,
      sample.pos.y + 0.30,
      sample.pos.z + sample.tangent.z * 10
    );

    const w1 = new THREE.Mesh(new THREE.TorusGeometry(0.3, 0.04, 6, 12), tireMat);
    w1.rotation.y = Math.PI / 2;
    w1.position.set(0, 0.3, 0.55);
    const w2 = w1.clone();
    w2.position.set(0, 0.3, -0.55);
    const frameBar = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.08, 1.15), steelMat);
    frameBar.position.set(0, 0.48, 0);
    const stemPost = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.72, 0.06), steelMat);
    stemPost.position.set(0, 0.72, 0.42);
    const rearRack = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.35, 0.06), steelMat);
    rearRack.position.set(0, 0.45, -0.45);
    const box = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.42, 0.55), woodMat);
    box.position.set(0, 0.72, -0.42);
    const thermos = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.36, 8), thermosMat);
    thermos.position.set(0.12, 1.09, -0.4);
    const sachet = new THREE.Mesh(
      new THREE.BoxGeometry(0.38, 0.26, 0.08),
      new THREE.MeshBasicMaterial({ color: 0xfacc15 })
    );
    sachet.position.set(0, 1.05, 0.42);

    starling.add(w1, w2, frameBar, stemPost, rearRack, box, thermos, sachet);
    scene.add(starling);
  });

  // 4. Tiang Listrik PLN & Kabel Melintang
  const poleEntries: Array<{ pos: THREE.Vector3; yaw: number }> = [];
  const wireVerts: number[] = [];
  const stepM = 46;
  const count = Math.floor(track.length / stepM);
  const poleGeo = new THREE.CylinderGeometry(0.13, 0.19, 8.9, 6);
  const poleMat = new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.85 });
  const armGeo = new THREE.BoxGeometry(1.5, 0.12, 0.12);

  let prevLeftTop: THREE.Vector3 | null = null;
  let prevRightTop: THREE.Vector3 | null = null;

  for (let i = 0; i < count; i++) {
    const s = i * stepM;
    track.sampleTrack(s, sample);
    if (sample.pos.y > 1.2) {
      prevLeftTop = null;
      prevRightTop = null;
      continue;
    }

    const yaw = Math.atan2(sample.tangent.x, sample.tangent.z);
    const leftBase = sample.pos.clone().addScaledVector(sample.right, -(ROAD_HALF_WIDTH + 3.8));
    const rightBase = sample.pos.clone().addScaledVector(sample.right, ROAD_HALF_WIDTH + 3.8);
    const rightClear = isClearOfShortcuts(rightBase.x, rightBase.z, 5.5);

    poleEntries.push({ pos: leftBase, yaw });
    const leftTop = new THREE.Vector3(leftBase.x, leftBase.y + 8.3, leftBase.z);
    if (prevLeftTop) {
      for (const hOff of [0, -0.45]) {
        const a = prevLeftTop.clone().setY(prevLeftTop.y + hOff);
        const b = leftTop.clone().setY(leftTop.y + hOff);
        const mid = a.clone().lerp(b, 0.5);
        mid.y -= 0.75;
        wireVerts.push(a.x, a.y, a.z, mid.x, mid.y, mid.z);
        wireVerts.push(mid.x, mid.y, mid.z, b.x, b.y, b.z);
      }
    }
    prevLeftTop = leftTop;

    if (rightClear) {
      poleEntries.push({ pos: rightBase, yaw });
      const rightTop = new THREE.Vector3(rightBase.x, rightBase.y + 8.3, rightBase.z);
      if (prevRightTop) {
        const a = prevRightTop;
        const b = rightTop;
        const mid = a.clone().lerp(b, 0.5);
        mid.y -= 0.75;
        wireVerts.push(a.x, a.y, a.z, mid.x, mid.y, mid.z);
        wireVerts.push(mid.x, mid.y, mid.z, b.x, b.y, b.z);
      }
      // Cross-street cable every 3rd pole
      if (i % 3 === 0) {
        const midCross = leftTop.clone().lerp(rightTop, 0.5);
        midCross.y -= 0.55;
        wireVerts.push(leftTop.x, leftTop.y, leftTop.z, midCross.x, midCross.y, midCross.z);
        wireVerts.push(midCross.x, midCross.y, midCross.z, rightTop.x, rightTop.y, rightTop.z);
      }
      prevRightTop = rightTop;
    } else {
      prevRightTop = null;
    }
  }

  if (poleEntries.length > 0) {
    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, poleEntries.length);
    const armInst = new THREE.InstancedMesh(armGeo, steelMat, poleEntries.length);
    const dummy = new THREE.Object3D();
    poleEntries.forEach(({ pos: p, yaw }, idx) => {
      dummy.position.set(p.x, p.y + 3.95, p.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      poleInst.setMatrixAt(idx, dummy.matrix);

      dummy.position.set(p.x, p.y + 8.3, p.z);
      dummy.rotation.set(0, yaw, 0);
      dummy.updateMatrix();
      armInst.setMatrixAt(idx, dummy.matrix);
    });
    poleInst.instanceMatrix.needsUpdate = true;
    armInst.instanceMatrix.needsUpdate = true;
    scene.add(poleInst, armInst);
  }

  if (wireVerts.length > 0) {
    const wireGeo = new THREE.BufferGeometry();
    wireGeo.setAttribute('position', new THREE.Float32BufferAttribute(wireVerts, 3));
    const wireMat = new THREE.LineBasicMaterial({ color: 0x1e242c });
    scene.add(new THREE.LineSegments(wireGeo, wireMat));
  }

  // 5. Landmark Bekasi di Kejauhan: Piramida Terbalik Summarecon & Tugu Patriot
  const invPyramidGrp = new THREE.Group();
  invPyramidGrp.position.set(225, -0.35, -95);
  const plaza = new THREE.Mesh(
    new THREE.BoxGeometry(28, 2.4, 28),
    new THREE.MeshStandardMaterial({ color: 0x9ca3af, roughness: 0.7 })
  );
  plaza.position.y = 1.2;
  const invPyr = new THREE.Mesh(
    new THREE.ConeGeometry(18, 36, 4),
    new THREE.MeshStandardMaterial({
      color: 0xd9463e,
      roughness: 0.25,
      metalness: 0.45,
    })
  );
  invPyr.rotation.x = Math.PI;
  invPyr.rotation.y = Math.PI * 0.25;
  invPyr.position.y = 20.0;
  const pyrCap = new THREE.Mesh(
    new THREE.BoxGeometry(26, 1.6, 26),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.35 })
  );
  pyrCap.position.y = 38.6;
  invPyramidGrp.add(plaza, invPyr, pyrCap);
  scene.add(invPyramidGrp);

  const tuguGrp = new THREE.Group();
  tuguGrp.position.set(-105, -0.35, -35);
  const tuguBase = new THREE.Mesh(
    new THREE.CylinderGeometry(7, 9, 4, 8),
    new THREE.MeshStandardMaterial({ color: 0xc83e37, roughness: 0.6 })
  );
  tuguBase.position.y = 2;
  const tuguSpire = new THREE.Mesh(
    new THREE.CylinderGeometry(1.2, 3.6, 48, 8),
    new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.45 })
  );
  tuguSpire.position.y = 28;
  const tuguFlame = new THREE.Mesh(
    new THREE.ConeGeometry(2.1, 6.5, 8),
    new THREE.MeshStandardMaterial({
      color: 0xfacc15,
      emissive: 0x854d0e,
      emissiveIntensity: 0.4,
      roughness: 0.25,
      metalness: 0.7,
    })
  );
  tuguFlame.position.y = 55;
  tuguGrp.add(tuguBase, tuguSpire, tuguFlame);
  scene.add(tuguGrp);

  return localFootprints;
}

interface AtmosphereValues {
  zenith: THREE.Color;
  mid: THREE.Color;
  horizon: THREE.Color;
  sunColor: THREE.Color;
  roadSunColor: THREE.Color;
  sunDir: THREE.Vector3;
  cloudCover: number;
  skyNight: number;
  nightLevel: number;
  eveningLevel: number;
  wetness: number;
  hemiColor: THREE.Color;
  hemiGround: THREE.Color;
  hemiIntensity: number;
  lightSunColor: THREE.Color;
  lightSunIntensity: number;
  fogColor: THREE.Color;
  fogDensity: number;
  bloomStrength: number;
}

export interface AtmosphereTargets {
  scene: THREE.Scene;
  skyMats: THREE.ShaderMaterial[];
  roadMat: THREE.ShaderMaterial;
  sidewalkMat?: THREE.ShaderMaterial;
  hemi: THREE.HemisphereLight;
  sun: THREE.DirectionalLight;
  bloomPass?: { strength: number };
}

function createAtmosphereValues(): AtmosphereValues {
  return {
    zenith: new THREE.Color('#2c74c2'),
    mid: new THREE.Color('#7ec4ea'),
    horizon: new THREE.Color('#ffe1ad'),
    sunColor: new THREE.Color('#fff6d6'),
    roadSunColor: new THREE.Color('#fff4d6'),
    sunDir: new THREE.Vector3(-0.58, 0.28, -0.76).normalize(),
    cloudCover: 0.45,
    skyNight: 0,
    nightLevel: 0,
    eveningLevel: 0,
    wetness: 0,
    hemiColor: new THREE.Color('#bfe6ff'),
    hemiGround: new THREE.Color('#6c7a6e'),
    hemiIntensity: 1.25,
    lightSunColor: new THREE.Color('#fff2cc'),
    lightSunIntensity: 2.2,
    fogColor: new THREE.Color('#cfe3f0'),
    fogDensity: 0.00072,
    bloomStrength: 0.2,
  };
}

function copyAtmosphereValues(src: AtmosphereValues, dst: AtmosphereValues): void {
  dst.zenith.copy(src.zenith);
  dst.mid.copy(src.mid);
  dst.horizon.copy(src.horizon);
  dst.sunColor.copy(src.sunColor);
  dst.roadSunColor.copy(src.roadSunColor);
  dst.sunDir.copy(src.sunDir);
  dst.cloudCover = src.cloudCover;
  dst.skyNight = src.skyNight;
  dst.nightLevel = src.nightLevel;
  dst.eveningLevel = src.eveningLevel;
  dst.wetness = src.wetness;
  dst.hemiColor.copy(src.hemiColor);
  dst.hemiGround.copy(src.hemiGround);
  dst.hemiIntensity = src.hemiIntensity;
  dst.lightSunColor.copy(src.lightSunColor);
  dst.lightSunIntensity = src.lightSunIntensity;
  dst.fogColor.copy(src.fogColor);
  dst.fogDensity = src.fogDensity;
  dst.bloomStrength = src.bloomStrength;
}

function lerpAtmosphereValues(
  a: AtmosphereValues,
  b: AtmosphereValues,
  t: number,
  out: AtmosphereValues
): void {
  const c = THREE.MathUtils.clamp(t, 0, 1);
  const u = c * c * (3 - 2 * c);
  out.zenith.lerpColors(a.zenith, b.zenith, u);
  out.mid.lerpColors(a.mid, b.mid, u);
  out.horizon.lerpColors(a.horizon, b.horizon, u);
  out.sunColor.lerpColors(a.sunColor, b.sunColor, u);
  out.roadSunColor.lerpColors(a.roadSunColor, b.roadSunColor, u);
  out.sunDir.lerpVectors(a.sunDir, b.sunDir, u).normalize();
  out.cloudCover = THREE.MathUtils.lerp(a.cloudCover, b.cloudCover, u);
  out.skyNight = THREE.MathUtils.lerp(a.skyNight, b.skyNight, u);
  out.nightLevel = THREE.MathUtils.lerp(a.nightLevel, b.nightLevel, u);
  out.eveningLevel = THREE.MathUtils.lerp(a.eveningLevel, b.eveningLevel, u);
  out.wetness = THREE.MathUtils.lerp(a.wetness, b.wetness, u);
  out.hemiColor.lerpColors(a.hemiColor, b.hemiColor, u);
  out.hemiGround.lerpColors(a.hemiGround, b.hemiGround, u);
  out.hemiIntensity = THREE.MathUtils.lerp(a.hemiIntensity, b.hemiIntensity, u);
  out.lightSunColor.lerpColors(a.lightSunColor, b.lightSunColor, u);
  out.lightSunIntensity = THREE.MathUtils.lerp(a.lightSunIntensity, b.lightSunIntensity, u);
  out.fogColor.lerpColors(a.fogColor, b.fogColor, u);
  out.fogDensity = THREE.MathUtils.lerp(a.fogDensity, b.fogDensity, u);
  out.bloomStrength = THREE.MathUtils.lerp(a.bloomStrength, b.bloomStrength, u);
}

function sampleAtmospherePreset(
  mode: WeatherMode,
  timeOfDay: TimeOfDay,
  out: AtmosphereValues
): void {
  const isRain = mode === 'gerimis';
  out.wetness = isRain ? 1.0 : 0.0;

  if (timeOfDay === 'malam') {
    out.zenith.set('#091226');
    out.mid.set('#14223d');
    out.horizon.set('#253b61');
    out.sunColor.set('#9dc4ff');
    out.roadSunColor.set('#9dc4ff');
    out.sunDir.set(-0.34, 0.62, 0.71).normalize();
    out.cloudCover = isRain ? 0.65 : 0.12;
    out.skyNight = 1.0;
    out.nightLevel = 1.0;
    out.eveningLevel = 0.0;
    out.hemiColor.set('#637fb0');
    out.hemiGround.set('#2a3750');
    out.hemiIntensity = isRain ? 0.62 : 0.78;
    out.lightSunColor.set('#a8c7fa');
    out.lightSunIntensity = isRain ? 0.68 : 0.88;
    out.fogColor.set('#121c33');
    out.fogDensity = isRain ? 0.0009 : 0.0007;
    out.bloomStrength = 0.36;
    return;
  }

  if (timeOfDay === 'sore') {
    out.zenith.set(isRain ? '#39465c' : '#2b3564');
    out.mid.set(isRain ? '#787e91' : '#d97757');
    out.horizon.set(isRain ? '#a99d99' : '#ffb36b');
    out.sunColor.set(isRain ? '#d6c7b8' : '#ffba66');
    out.roadSunColor.set('#ffba66');
    out.sunDir.set(0.64, 0.22, -0.74).normalize();
    out.cloudCover = isRain ? 0.82 : 0.66;
    out.skyNight = 0.08;
    out.nightLevel = 0.0;
    out.eveningLevel = 1.0;
    out.hemiColor.set(isRain ? '#a8b0bf' : '#b5c8f0');
    out.hemiGround.set('#4a5568');
    out.hemiIntensity = isRain ? 0.82 : 0.92;
    out.lightSunColor.set(isRain ? '#d6c7b8' : '#ffad52');
    out.lightSunIntensity = isRain ? 1.15 : 2.05;
    out.fogColor.set(isRain ? '#999ea6' : '#d99f7e');
    out.fogDensity = isRain ? 0.0011 : 0.00085;
    out.bloomStrength = 0.28;
    return;
  }

  if (timeOfDay === 'siang') {
    out.zenith.set(isRain ? '#455b75' : '#1d68c4');
    out.mid.set(isRain ? '#7e97b0' : '#60b4e8');
    out.horizon.set(isRain ? '#c5d1dc' : '#dceeff');
    out.sunColor.set(isRain ? '#dde8f2' : '#ffffff');
    out.roadSunColor.set('#ffffff');
    out.sunDir.set(-0.18, 0.88, -0.44).normalize();
    out.cloudCover = isRain ? 0.82 : 0.62;
    out.skyNight = 0.0;
    out.nightLevel = 0.0;
    out.eveningLevel = 0.0;
    out.hemiColor.set(isRain ? '#b5cce0' : '#b8e4ff');
    out.hemiGround.set('#587264');
    out.hemiIntensity = isRain ? 1.1 : 1.26;
    out.lightSunColor.set(isRain ? '#e2ecf5' : '#fff6dc');
    out.lightSunIntensity = isRain ? 1.45 : 2.65;
    out.fogColor.set(isRain ? '#b4c4d2' : '#d8ecf8');
    out.fogDensity = isRain ? 0.00098 : 0.00056;
    out.bloomStrength = 0.16;
    return;
  }

  // Pagi (06:45 WIB)
  out.skyNight = 0.0;
  out.nightLevel = 0.0;
  out.eveningLevel = 0.0;
  out.sunDir.set(-0.58, 0.28, -0.76).normalize();
  out.hemiGround.set('#526b68');
  out.bloomStrength = 0.2;
  if (isRain) {
    out.zenith.set('#4e6278');
    out.mid.set('#8ba0b5');
    out.horizon.set('#cbd5df');
    out.sunColor.set('#e2ecf5');
    out.roadSunColor.set('#dbeafe');
    out.cloudCover = 0.82;
    out.hemiColor.set('#b8cde0');
    out.hemiIntensity = 1.05;
    out.lightSunColor.set('#e2ecf5');
    out.lightSunIntensity = 1.35;
    out.fogColor.set('#b8c7d4');
    out.fogDensity = 0.00105;
  } else {
    out.zenith.set('#2c74c2');
    out.mid.set('#7ec4ea');
    out.horizon.set('#ffe1ad');
    out.sunColor.set('#fff6d6');
    out.roadSunColor.set('#fff4d6');
    out.cloudCover = 0.20;
    out.hemiColor.set('#b3e0ff');
    out.hemiIntensity = 1.18;
    out.lightSunColor.set('#ffefc2');
    out.lightSunIntensity = 2.35;
    out.fogColor.set('#cfe3f0');
    out.fogDensity = 0.00072;
  }
}

export class WeatherController {
  mode: WeatherMode = 'cerah';
  timeOfDay: TimeOfDay = 'pagi';
  private readonly rainLines: THREE.LineSegments;
  private readonly rainPositions: Float32Array;
  private readonly streakCount = 380;
  private readonly currentVals = createAtmosphereValues();
  private readonly fromVals = createAtmosphereValues();
  private readonly toVals = createAtmosphereValues();
  private readonly blendA = createAtmosphereValues();
  private readonly blendB = createAtmosphereValues();
  private transitionElapsed = 0;
  private transitionDuration = 0;
  private initialized = false;

  constructor(scene: THREE.Object3D) {
    this.rainPositions = new Float32Array(this.streakCount * 6);
    for (let i = 0; i < this.streakCount; i++) {
      const x = (Math.random() - 0.5) * 56;
      const y = Math.random() * 24;
      const z = (Math.random() - 0.5) * 56;
      const idx = i * 6;
      this.rainPositions[idx] = x;
      this.rainPositions[idx + 1] = y;
      this.rainPositions[idx + 2] = z;
      this.rainPositions[idx + 3] = x - 0.14;
      this.rainPositions[idx + 4] = y - 0.95;
      this.rainPositions[idx + 5] = z - 0.08;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(this.rainPositions, 3));
    const mat = new THREE.LineBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.42,
    });
    this.rainLines = new THREE.LineSegments(geo, mat);
    this.rainLines.visible = false;
    this.rainLines.frustumCulled = false;
    scene.add(this.rainLines);
  }

  setMode(
    mode: WeatherMode,
    scene: THREE.Scene,
    skyMat: THREE.ShaderMaterial,
    roadMat: THREE.ShaderMaterial,
    hemi: THREE.HemisphereLight,
    sun: THREE.DirectionalLight
  ): void {
    this.applyAtmosphere(mode, this.timeOfDay, scene, skyMat, roadMat, hemi, sun);
  }

  get currentNightLevel(): number {
    return this.currentVals.nightLevel;
  }

  get currentEveningLevel(): number {
    return this.currentVals.eveningLevel;
  }

  get currentBaseFogDensity(): number {
    return this.currentVals.fogDensity;
  }

  get currentSunDir(): THREE.Vector3 {
    return this.currentVals.sunDir;
  }

  get currentWetness(): number {
    return this.currentVals.wetness;
  }

  get currentCloudCover(): number {
    return this.currentVals.cloudCover;
  }

  get currentHemiColor(): THREE.Color {
    return this.currentVals.hemiColor;
  }

  get isTransitioning(): boolean {
    return this.transitionDuration > 0 && this.transitionElapsed < this.transitionDuration;
  }

  private writeValuesToTargets(
    vals: AtmosphereValues,
    scene: THREE.Scene,
    skyMats: THREE.ShaderMaterial[],
    roadMat: THREE.ShaderMaterial,
    hemi: THREE.HemisphereLight,
    sun: THREE.DirectionalLight,
    bloomPass?: { strength: number },
    sidewalkMat?: THREE.ShaderMaterial
  ): void {
    this.rainLines.visible = vals.wetness > 0.15;
    const rainMat = this.rainLines.material as THREE.LineBasicMaterial;
    rainMat.opacity = 0.42 * vals.wetness;

    for (const skyMat of skyMats) {
      const u = skyMat?.uniforms;
      if (!u) continue;
      if (u.uZenith) u.uZenith.value.copy(vals.zenith);
      if (u.uMid) u.uMid.value.copy(vals.mid);
      if (u.uHorizon) u.uHorizon.value.copy(vals.horizon);
      if (u.uSunColor) u.uSunColor.value.copy(vals.sunColor);
      if (u.uSunDir) u.uSunDir.value.copy(vals.sunDir);
      if (u.uCloudCover) u.uCloudCover.value = vals.cloudCover;
      if (u.uNight) u.uNight.value = vals.skyNight;
      if (u.uEvening) u.uEvening.value = vals.eveningLevel;
    }

    const ru = roadMat?.uniforms;
    if (ru) {
      if (ru.uWetness) ru.uWetness.value = vals.wetness;
      if (ru.uSunColor) ru.uSunColor.value.copy(vals.roadSunColor);
      if (ru.uSunDir) ru.uSunDir.value.copy(vals.sunDir);
      if (ru.uNight) ru.uNight.value = vals.nightLevel;
    }

    const su = sidewalkMat?.uniforms;
    if (su) {
      if (su.uNight) su.uNight.value = vals.nightLevel;
      if (su.uEvening) su.uEvening.value = vals.eveningLevel;
    }

    hemi.color.copy(vals.hemiColor);
    hemi.groundColor.copy(vals.hemiGround);
    hemi.intensity = vals.hemiIntensity;
    sun.color.copy(vals.lightSunColor);
    sun.intensity = vals.lightSunIntensity;
    if (!sun.castShadow) {
      sun.position.copy(vals.sunDir).multiplyScalar(400);
    }

    if (scene.environment) {
      scene.environmentIntensity = THREE.MathUtils.clamp(
        0.56 - vals.nightLevel * 0.40 - vals.eveningLevel * 0.14 - vals.wetness * 0.08,
        0.14,
        0.62
      );
    }

    if (scene.fog instanceof THREE.FogExp2) {
      scene.fog.color.copy(vals.fogColor);
      scene.fog.density = vals.fogDensity;
    }
    if (bloomPass) {
      bloomPass.strength = vals.bloomStrength;
    }
  }

  applyAtmosphere(
    mode: WeatherMode,
    timeOfDay: TimeOfDay,
    scene: THREE.Scene,
    skyMat: THREE.ShaderMaterial,
    roadMat: THREE.ShaderMaterial,
    hemi: THREE.HemisphereLight,
    sun: THREE.DirectionalLight,
    bloomPass?: { strength: number },
    sidewalkMat?: THREE.ShaderMaterial
  ): void {
    this.mode = mode;
    this.timeOfDay = timeOfDay;
    this.transitionDuration = 0;
    this.transitionElapsed = 0;
    sampleAtmospherePreset(mode, timeOfDay, this.currentVals);
    copyAtmosphereValues(this.currentVals, this.toVals);
    this.initialized = true;
    this.writeValuesToTargets(
      this.currentVals,
      scene,
      skyMat ? [skyMat] : [],
      roadMat,
      hemi,
      sun,
      bloomPass,
      sidewalkMat
    );
  }

  startTransition(mode: WeatherMode, timeOfDay: TimeOfDay, durationSec = 2.4): void {
    if (!this.initialized) {
      sampleAtmospherePreset(this.mode, this.timeOfDay, this.currentVals);
      this.initialized = true;
    }
    this.mode = mode;
    this.timeOfDay = timeOfDay;
    copyAtmosphereValues(this.currentVals, this.fromVals);
    sampleAtmospherePreset(mode, timeOfDay, this.toVals);
    this.transitionElapsed = 0;
    this.transitionDuration = Math.max(0.05, durationSec);
  }

  stepAtmosphere(dt: number, targets: AtmosphereTargets): boolean {
    if (!this.isTransitioning) return false;
    this.transitionElapsed = Math.min(this.transitionDuration, this.transitionElapsed + dt);
    const t = this.transitionElapsed / this.transitionDuration;
    lerpAtmosphereValues(this.fromVals, this.toVals, t, this.currentVals);
    this.writeValuesToTargets(
      this.currentVals,
      targets.scene,
      targets.skyMats,
      targets.roadMat,
      targets.hemi,
      targets.sun,
      targets.bloomPass,
      targets.sidewalkMat
    );
    if (this.transitionElapsed >= this.transitionDuration) {
      this.transitionDuration = 0;
    }
    return true;
  }

  applyContinuousBlend(
    mode: WeatherMode,
    fromTod: TimeOfDay,
    toTod: TimeOfDay,
    t: number,
    targets: AtmosphereTargets
  ): void {
    if (this.isTransitioning) return;
    this.mode = mode;
    this.timeOfDay = fromTod;
    this.initialized = true;
    sampleAtmospherePreset(mode, fromTod, this.blendA);
    sampleAtmospherePreset(mode, toTod, this.blendB);
    lerpAtmosphereValues(this.blendA, this.blendB, t, this.currentVals);
    this.writeValuesToTargets(
      this.currentVals,
      targets.scene,
      targets.skyMats,
      targets.roadMat,
      targets.hemi,
      targets.sun,
      targets.bloomPass,
      targets.sidewalkMat
    );
  }

  update(dt: number, camPos: THREE.Vector3): void {
    if (!this.rainLines.visible) return;
    this.rainLines.position.set(camPos.x, Math.max(0, camPos.y - 6), camPos.z);

    const drop = 24 * dt;
    for (let i = 0; i < this.streakCount; i++) {
      const idx = i * 6;
      this.rainPositions[idx + 1] -= drop;
      this.rainPositions[idx + 4] -= drop;
      if (this.rainPositions[idx + 1] < 0) {
        const y = 22 + Math.random() * 4;
        this.rainPositions[idx + 1] = y;
        this.rainPositions[idx + 4] = y - 0.95;
      }
    }
    (this.rainLines.geometry.attributes.position as THREE.BufferAttribute).needsUpdate = true;
  }
}