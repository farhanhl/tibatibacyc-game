import * as THREE from 'three';
import { ShopFootprint } from './coffeeshops';
import { CityTrack, ROAD_HALF_WIDTH } from './track';
import { TimeOfDay, TrackSample, WeatherMode } from './types';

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
    mart: new THREE.MeshBasicMaterial({
      map: makeLocalSignTexture(
        'BEKASI MART',
        'MINIMARKET • ATM • KOPI DINGIN',
        '#ffffff',
        '#1d4ed8',
        '#dc2626',
        '#facc15'
      ),
    }),
    warmindo: new THREE.MeshBasicMaterial({
      map: makeLocalSignTexture(
        'WARMINDO 24 JAM',
        'INDOMIE • GORENGAN • ES TEH',
        '#14532d',
        '#ffffff',
        '#facc15',
        '#ef4444'
      ),
    }),
    tambal: new THREE.MeshBasicMaterial({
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

  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x3b536b,
    emissive: 0xffe4b5,
    emissiveIntensity: 0.25,
    roughness: 0.2,
    metalness: 0.4,
  });
  const tireMat = new THREE.MeshStandardMaterial({ color: 0x181b22, roughness: 0.85 });
  const redTankMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.4, metalness: 0.3 });

  for (const ls of localShops) {
    track.sampleTrack(ls.ratio * track.length, sample);
    if (sample.pos.y > 1.0) continue;

    const sx = sample.pos.x + sample.right.x * ls.side * (ROAD_HALF_WIDTH + 8.6);
    const sz = sample.pos.z + sample.right.z * ls.side * (ROAD_HALF_WIDTH + 8.6);
    if (!isClearOfShops(sx, sz, 6.0) || !isClearOfShortcuts(sx, sz, 7.0)) continue;

    const grp = new THREE.Group();
    grp.position.set(sx, -0.35, sz);
    grp.lookAt(sample.pos.x, -0.35, sample.pos.z);

    const wallColor =
      ls.kind === 'mart' ? '#f8fafc' : ls.kind === 'warmindo' ? '#fef3c7' : '#d1d5db';
    const trimColor =
      ls.kind === 'mart' ? '#1d4ed8' : ls.kind === 'warmindo' ? '#15803d' : '#1f2937';

    const body = new THREE.Mesh(
      new THREE.BoxGeometry(10.2, 4.8, 7.0),
      new THREE.MeshStandardMaterial({ color: wallColor, roughness: 0.78 })
    );
    body.position.set(0, 2.4, 0);
    const roof = new THREE.Mesh(
      new THREE.BoxGeometry(10.6, 0.5, 7.4),
      new THREE.MeshStandardMaterial({ color: trimColor, roughness: 0.55 })
    );
    roof.position.set(0, 4.95, 0);
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(7.6, 2.0), signMats[ls.kind]);
    sign.position.set(0, 4.15, 3.62);
    const win = new THREE.Mesh(new THREE.BoxGeometry(7.2, 2.4, 0.18), glassMat);
    win.position.set(0, 1.5, 3.55);
    grp.add(body, roof, sign, win);

    if (ls.kind === 'tambal') {
      for (let t = 0; t < 3; t++) {
        const tire = new THREE.Mesh(new THREE.TorusGeometry(0.36, 0.11, 8, 14), tireMat);
        tire.rotation.x = Math.PI / 2;
        tire.position.set(-3.4, 0.25 + t * 0.24, 4.4);
        grp.add(tire);
      }
      const comp = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.85, 10), redTankMat);
      comp.rotation.z = Math.PI / 2;
      comp.position.set(3.2, 0.45, 4.35);
      grp.add(comp);
    }

    scene.add(grp);
    localFootprints.push({ x: sx, z: sz, radius: 12.5 });
  }

  // 2. PKL Gerobak + Tenda Biru/Oranye + Payung Pelangi + Kursi Plastik Merah
  const pklRatios = [0.03, 0.135, 0.19, 0.275, 0.675, 0.75, 0.82, 0.90, 0.97];
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.82 });
  const blueTarpMat = new THREE.MeshStandardMaterial({ color: 0x1d4ed8, roughness: 0.72 });
  const orangeTarpMat = new THREE.MeshStandardMaterial({ color: 0xea580c, roughness: 0.72 });
  const redChairMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.65 });
  const steelMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.5 });

  const umbrellaColors = ['#ef4444', '#facc15', '#22c55e', '#3b82f6'];
  const umbrellaMats = umbrellaColors.map(
    (c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.65, side: THREE.DoubleSide })
  );

  pklRatios.forEach((r, idx) => {
    track.sampleTrack(r * track.length, sample);
    if (sample.pos.y > 0.9) return;
    const side = idx % 2 === 0 ? -1 : 1;
    const px = sample.pos.x + sample.right.x * side * (ROAD_HALF_WIDTH + 4.3);
    const pz = sample.pos.z + sample.right.z * side * (ROAD_HALF_WIDTH + 4.3);
    if (!isClearOfShops(px, pz, 2.5) || !isClearOfShortcuts(px, pz, 3.0)) return;

    const stall = new THREE.Group();
    stall.position.set(px, -0.35, pz);
    stall.lookAt(sample.pos.x, -0.35, sample.pos.z);

    // Gerobak body + glass case + all 4 wheels
    const cart = new THREE.Mesh(new THREE.BoxGeometry(1.75, 0.95, 0.88), woodMat);
    cart.position.set(0, 0.72, 0);
    const caseGlass = new THREE.Mesh(new THREE.BoxGeometry(1.15, 0.55, 0.68), glassMat);
    caseGlass.position.set(-0.2, 1.42, 0);
    for (const wx of [-0.65, 0.65]) {
      for (const wz of [-0.44, 0.44]) {
        const w = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.24, 0.08, 10), tireMat);
        w.rotation.x = Math.PI / 2;
        w.position.set(wx, 0.24, wz);
        stall.add(w);
      }
    }

    // Tenda Terpal Biru / Oranye overhead + all 4 corner poles
    const tarp = new THREE.Mesh(
      new THREE.BoxGeometry(3.2, 0.08, 2.2),
      idx % 2 === 0 ? blueTarpMat : orangeTarpMat
    );
    tarp.position.set(0.2, 2.35, -0.2);
    tarp.rotation.x = -0.1;
    for (const tx of [-1.25, 1.55]) {
      const poleBack = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.26, 6), steelMat);
      poleBack.position.set(tx, 1.13, -1.1);
      const poleFront = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 2.45, 6), steelMat);
      poleFront.position.set(tx, 1.22, 0.75);
      stall.add(poleBack, poleFront);
    }

    // Payung Pelangi beside stall
    const umbPole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 2.2, 6), steelMat);
    umbPole.position.set(1.5, 1.1, 0.3);
    const umbCone = new THREE.Mesh(
      new THREE.ConeGeometry(1.05, 0.42, 8),
      umbrellaMats[idx % umbrellaMats.length]
    );
    umbCone.position.set(1.5, 2.2, 0.3);
    stall.add(umbPole, umbCone);

    // 2 Kursi Plastik Merah
    for (const cx of [1.1, 1.8]) {
      const chair = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.44, 0.36), redChairMat);
      chair.position.set(cx, 0.22, 0.45);
      stall.add(chair);
    }

    stall.add(cart, caseGlass, tarp);
    scene.add(stall);
  });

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

export class WeatherController {
  mode: WeatherMode = 'cerah';
  timeOfDay: TimeOfDay = 'pagi';
  private readonly rainLines: THREE.LineSegments;
  private readonly rainPositions: Float32Array;
  private readonly streakCount = 380;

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

  applyAtmosphere(
    mode: WeatherMode,
    timeOfDay: TimeOfDay,
    scene: THREE.Scene,
    skyMat: THREE.ShaderMaterial,
    roadMat: THREE.ShaderMaterial,
    hemi: THREE.HemisphereLight,
    sun: THREE.DirectionalLight,
    bloomPass?: { strength: number }
  ): void {
    this.mode = mode;
    this.timeOfDay = timeOfDay;
    const isRain = mode === 'gerimis';
    this.rainLines.visible = isRain;
    roadMat.uniforms.uWetness.value = isRain ? 1.0 : 0.0;

    if (timeOfDay === 'malam') {
      skyMat.uniforms.uZenith.value.set('#060a18');
      skyMat.uniforms.uMid.value.set('#0f172a');
      skyMat.uniforms.uHorizon.value.set('#1d2b44');
      skyMat.uniforms.uSunColor.value.set('#8ab4f8');
      skyMat.uniforms.uCloudCover.value = isRain ? 0.65 : 0.28;
      skyMat.uniforms.uNight.value = 1.0;
      roadMat.uniforms.uSunColor.value.set('#8ab4f8');
      hemi.color.set('#475569');
      hemi.groundColor.set('#1e293b');
      hemi.intensity = isRain ? 0.38 : 0.45;
      sun.color.set('#93c5fd');
      sun.intensity = isRain ? 0.4 : 0.55;
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.set('#0b1222');
        scene.fog.density = isRain ? 0.0012 : 0.00095;
      }
      if (bloomPass) bloomPass.strength = 0.46;
      return;
    }

    if (timeOfDay === 'sore') {
      skyMat.uniforms.uZenith.value.set(isRain ? '#39465c' : '#2b3564');
      skyMat.uniforms.uMid.value.set(isRain ? '#787e91' : '#d97757');
      skyMat.uniforms.uHorizon.value.set(isRain ? '#a99d99' : '#ffb36b');
      skyMat.uniforms.uSunColor.value.set(isRain ? '#d6c7b8' : '#ffba66');
      skyMat.uniforms.uCloudCover.value = isRain ? 0.78 : 0.48;
      skyMat.uniforms.uNight.value = 0.15;
      roadMat.uniforms.uSunColor.value.set('#ffba66');
      hemi.color.set(isRain ? '#a8b0bf' : '#ffd0a8');
      hemi.groundColor.set('#5a5e5c');
      hemi.intensity = isRain ? 0.82 : 0.95;
      sun.color.set(isRain ? '#d6c7b8' : '#ffae5c');
      sun.intensity = isRain ? 1.15 : 1.85;
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.set(isRain ? '#999ea6' : '#d99f7e');
        scene.fog.density = isRain ? 0.0011 : 0.00085;
      }
      if (bloomPass) bloomPass.strength = 0.28;
      return;
    }

    // Pagi (06:45 WIB)
    skyMat.uniforms.uNight.value = 0.0;
    hemi.groundColor.set('#6c7a6e');
    if (isRain) {
      skyMat.uniforms.uZenith.value.set('#4e6278');
      skyMat.uniforms.uMid.value.set('#8ba0b5');
      skyMat.uniforms.uHorizon.value.set('#cbd5df');
      skyMat.uniforms.uSunColor.value.set('#e2ecf5');
      skyMat.uniforms.uCloudCover.value = 0.82;
      roadMat.uniforms.uSunColor.value.set('#dbeafe');
      hemi.color.set('#b8cde0');
      hemi.intensity = 1.05;
      sun.color.set('#e2ecf5');
      sun.intensity = 1.35;
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.set('#b8c7d4');
        scene.fog.density = 0.00105;
      }
    } else {
      skyMat.uniforms.uZenith.value.set('#2c74c2');
      skyMat.uniforms.uMid.value.set('#7ec4ea');
      skyMat.uniforms.uHorizon.value.set('#ffe1ad');
      skyMat.uniforms.uSunColor.value.set('#fff6d6');
      skyMat.uniforms.uCloudCover.value = 0.45;
      roadMat.uniforms.uSunColor.value.set('#fff4d6');
      hemi.color.set('#bfe6ff');
      hemi.intensity = 1.25;
      sun.color.set('#fff2cc');
      sun.intensity = 2.2;
      if (scene.fog instanceof THREE.FogExp2) {
        scene.fog.color.set('#cfe3f0');
        scene.fog.density = 0.00072;
      }
    }
    if (bloomPass) bloomPass.strength = 0.20;
  }

  update(dt: number, camPos: THREE.Vector3): void {
    if (this.mode !== 'gerimis') return;
    this.rainLines.position.set(camPos.x, 0, camPos.z);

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