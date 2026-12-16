import * as THREE from 'three';
import { createContactShadowMaterial } from './shadows';

export type VehicleVariant =
  | 'ojol'
  | 'matic'
  | 'emak'
  | 'mpv'
  | 'taxi'
  | 'angkot'
  | 'cfd_bike'
  | 'transpatriot';

export interface VehicleVisual {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  blinkers?: THREE.Mesh[];
  blinkerL?: THREE.Mesh;
  blinkerR?: THREE.Mesh;
}

interface SharedAssets {
  tireMat: THREE.MeshStandardMaterial;
  rimMat: THREE.MeshStandardMaterial;
  chromeMat: THREE.MeshStandardMaterial;
  darkPlasticMat: THREE.MeshStandardMaterial;
  seatMat: THREE.MeshStandardMaterial;
  glassMat: THREE.MeshStandardMaterial;
  headlightMat: THREE.MeshBasicMaterial;
  taillightMat: THREE.MeshBasicMaterial;
  amberMat: THREE.MeshBasicMaterial;
  seinMat: THREE.MeshBasicMaterial;
  skinMat: THREE.MeshStandardMaterial;
  visorMat: THREE.MeshStandardMaterial;
  plateMat: THREE.MeshBasicMaterial;
  headlightBeamMat: THREE.MeshBasicMaterial;
  shadowMat: THREE.MeshBasicMaterial;
  busWhiteMat: THREE.MeshStandardMaterial;
  ojolBoxMat: THREE.MeshStandardMaterial;
  ojolLidMat: THREE.MeshStandardMaterial;
  yellowStripeMat: THREE.MeshBasicMaterial;
  taxiTopMat: THREE.MeshBasicMaterial;
  basketMat: THREE.MeshStandardMaterial;

  bodyMats: Map<string, THREE.MeshStandardMaterial>;
  jacketMats: Map<string, THREE.MeshStandardMaterial>;
  helmetMats: Map<string, THREE.MeshStandardMaterial>;

  // Geometries
  motoTireGeo: THREE.BufferGeometry;
  motoRimGeo: THREE.BufferGeometry;
  motoSpokeGeo: THREE.BufferGeometry;
  carTireGeo: THREE.BufferGeometry;
  carRimGeo: THREE.BufferGeometry;
  carSpokeGeo: THREE.BufferGeometry;
  busTireGeo: THREE.BufferGeometry;
  busRimGeo: THREE.BufferGeometry;
  bikeTireGeo: THREE.BufferGeometry;
  bikeRimGeo: THREE.BufferGeometry;

  motoShadowGeo: THREE.BufferGeometry;
  carShadowGeo: THREE.BufferGeometry;
  busShadowGeo: THREE.BufferGeometry;
  beamConeGeo: THREE.BufferGeometry;

  mpvBodyGeo: THREE.BufferGeometry;
  mpvGlassGeo: THREE.BufferGeometry;
  taxiBodyGeo: THREE.BufferGeometry;
  taxiGlassGeo: THREE.BufferGeometry;
  angkotBodyGeo: THREE.BufferGeometry;
  angkotGlassGeo: THREE.BufferGeometry;
  busBodyGeo: THREE.BufferGeometry;
  busTopGeo: THREE.BufferGeometry;
  busGlassGeo: THREE.BufferGeometry;

  scooterShieldGeo: THREE.BufferGeometry;
  scooterRearGeo: THREE.BufferGeometry;
  scooterSeatGeo: THREE.BufferGeometry;
}

let cached: SharedAssets | null = null;

function makeExtrudedProfile(
  points: Array<[number, number]>,
  width: number,
  bevel = 0.04
): THREE.BufferGeometry {
  const shape = new THREE.Shape();
  shape.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i][0], points[i][1]);
  }
  shape.closePath();

  const depth = Math.max(0.05, width - bevel * 2);
  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevel > 0,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 2,
    curveSegments: 4,
  });
  geo.translate(0, 0, -depth / 2);
  geo.rotateY(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function getAssets(): SharedAssets {
  if (cached) return cached;

  const motoTireGeo = new THREE.TorusGeometry(0.25, 0.065, 8, 16);
  motoTireGeo.rotateY(Math.PI / 2);
  const motoRimGeo = new THREE.CylinderGeometry(0.18, 0.18, 0.08, 12);
  motoRimGeo.rotateZ(Math.PI / 2);
  const motoSpokeGeo = new THREE.BoxGeometry(0.09, 0.34, 0.028);

  const carTireGeo = new THREE.TorusGeometry(0.28, 0.085, 8, 18);
  carTireGeo.rotateY(Math.PI / 2);
  const carRimGeo = new THREE.CylinderGeometry(0.21, 0.21, 0.13, 12);
  carRimGeo.rotateZ(Math.PI / 2);
  const carSpokeGeo = new THREE.BoxGeometry(0.14, 0.39, 0.042);

  const busTireGeo = new THREE.TorusGeometry(0.37, 0.105, 8, 18);
  busTireGeo.rotateY(Math.PI / 2);
  const busRimGeo = new THREE.CylinderGeometry(0.27, 0.27, 0.18, 12);
  busRimGeo.rotateZ(Math.PI / 2);

  const bikeTireGeo = new THREE.TorusGeometry(0.28, 0.036, 7, 16);
  bikeTireGeo.rotateY(Math.PI / 2);
  const bikeRimGeo = new THREE.TorusGeometry(0.24, 0.014, 6, 16);
  bikeRimGeo.rotateY(Math.PI / 2);

  const motoShadowGeo = new THREE.PlaneGeometry(1.15, 2.2);
  motoShadowGeo.rotateX(-Math.PI / 2);
  const carShadowGeo = new THREE.PlaneGeometry(2.35, 4.75);
  carShadowGeo.rotateX(-Math.PI / 2);
  const busShadowGeo = new THREE.PlaneGeometry(2.9, 8.2);
  busShadowGeo.rotateX(-Math.PI / 2);

  const beamConeGeo = new THREE.ConeGeometry(0.85, 4.4, 10, 1, true);
  beamConeGeo.translate(0, -2.2, 0);
  beamConeGeo.rotateX(-Math.PI / 2);

  // MPV side profile (Avanza / Xpander)
  const mpvBodyGeo = makeExtrudedProfile(
    [
      [-2.12, 0.28],
      [2.14, 0.28],
      [2.14, 0.68],
      [1.98, 0.88],
      [1.22, 0.96],
      [0.64, 1.56],
      [-1.58, 1.58],
      [-2.04, 1.04],
      [-2.12, 0.56],
    ],
    1.84,
    0.045
  );
  const mpvGlassGeo = makeExtrudedProfile(
    [
      [-1.88, 1.0],
      [1.14, 0.98],
      [0.64, 1.51],
      [-1.54, 1.52],
    ],
    1.88,
    0.015
  );

  // Taxi 3-box sedan profile
  const taxiBodyGeo = makeExtrudedProfile(
    [
      [-2.12, 0.26],
      [2.16, 0.26],
      [2.16, 0.62],
      [1.98, 0.84],
      [1.16, 0.92],
      [0.58, 1.44],
      [-0.92, 1.44],
      [-1.52, 0.94],
      [-2.06, 0.88],
      [-2.12, 0.52],
    ],
    1.82,
    0.04
  );
  const taxiGlassGeo = makeExtrudedProfile(
    [
      [-1.42, 0.94],
      [1.08, 0.94],
      [0.58, 1.39],
      [-0.88, 1.39],
    ],
    1.86,
    0.015
  );

  // Angkot KOASI minibus profile (Carry / Gran Max)
  const angkotBodyGeo = makeExtrudedProfile(
    [
      [-1.94, 0.28],
      [1.96, 0.28],
      [1.96, 0.92],
      [1.68, 1.78],
      [-1.82, 1.80],
      [-1.94, 1.05],
    ],
    1.74,
    0.04
  );
  const angkotGlassGeo = makeExtrudedProfile(
    [
      [-1.78, 1.02],
      [1.86, 1.00],
      [1.64, 1.68],
      [-1.72, 1.68],
    ],
    1.78,
    0.012
  );

  // Bus TransPatriot profile
  const busBodyGeo = makeExtrudedProfile(
    [
      [-3.8, 0.36],
      [3.82, 0.36],
      [3.82, 2.05],
      [3.68, 2.86],
      [-3.72, 2.86],
      [-3.8, 2.05],
    ],
    2.36,
    0.05
  );
  const busTopGeo = makeExtrudedProfile(
    [
      [-3.72, 2.02],
      [3.8, 2.02],
      [3.66, 2.88],
      [-3.7, 2.88],
    ],
    2.38,
    0.03
  );
  const busGlassGeo = makeExtrudedProfile(
    [
      [-3.6, 1.36],
      [3.82, 1.32],
      [3.74, 2.42],
      [-3.6, 2.42],
    ],
    2.4,
    0.01
  );

  // Scooter leg-shield + rear body profile
  const scooterShieldGeo = makeExtrudedProfile(
    [
      [0.24, 0.34],
      [0.54, 0.36],
      [0.72, 0.62],
      [0.56, 0.94],
      [0.34, 0.92],
      [0.22, 0.56],
    ],
    0.42,
    0.03
  );
  const scooterRearGeo = makeExtrudedProfile(
    [
      [-0.78, 0.44],
      [0.02, 0.32],
      [0.02, 0.68],
      [-0.24, 0.78],
      [-0.76, 0.74],
    ],
    0.4,
    0.035
  );
  const scooterSeatGeo = makeExtrudedProfile(
    [
      [-0.68, 0.72],
      [-0.02, 0.68],
      [-0.04, 0.82],
      [-0.32, 0.84],
      [-0.66, 0.88],
    ],
    0.3,
    0.025
  );

  cached = {
    tireMat: new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.86 }),
    rimMat: new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.32, metalness: 0.72 }),
    chromeMat: new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.8 }),
    darkPlasticMat: new THREE.MeshStandardMaterial({ color: 0x1e242d, roughness: 0.7 }),
    seatMat: new THREE.MeshStandardMaterial({ color: 0x14171c, roughness: 0.75 }),
    glassMat: new THREE.MeshStandardMaterial({
      color: 0x1f2f40,
      roughness: 0.14,
      metalness: 0.65,
    }),
    headlightMat: new THREE.MeshBasicMaterial({ color: 0xfff8d6 }),
    taillightMat: new THREE.MeshBasicMaterial({ color: 0xff2b3a }),
    amberMat: new THREE.MeshBasicMaterial({ color: 0xf59e0b }),
    seinMat: new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
    skinMat: new THREE.MeshStandardMaterial({ color: 0xd4a081, roughness: 0.65 }),
    visorMat: new THREE.MeshStandardMaterial({ color: 0x0f172a, roughness: 0.12, metalness: 0.75 }),
    plateMat: new THREE.MeshBasicMaterial({ color: 0x0b0d12 }),
    headlightBeamMat: new THREE.MeshBasicMaterial({
      color: 0xfff3c4,
      transparent: true,
      opacity: 0.15,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
      side: THREE.DoubleSide,
    }),
    shadowMat: createContactShadowMaterial(0.45),
    busWhiteMat: new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.36 }),
    ojolBoxMat: new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.45 }),
    ojolLidMat: new THREE.MeshStandardMaterial({ color: 0x047857, roughness: 0.45 }),
    yellowStripeMat: new THREE.MeshBasicMaterial({ color: 0xfacc15 }),
    taxiTopMat: new THREE.MeshBasicMaterial({ color: 0xfde047 }),
    basketMat: new THREE.MeshStandardMaterial({ color: 0xb47b44, roughness: 0.85 }),

    bodyMats: new Map(),
    jacketMats: new Map(),
    helmetMats: new Map(),

    motoTireGeo,
    motoRimGeo,
    motoSpokeGeo,
    carTireGeo,
    carRimGeo,
    carSpokeGeo,
    busTireGeo,
    busRimGeo,
    bikeTireGeo,
    bikeRimGeo,
    motoShadowGeo,
    carShadowGeo,
    busShadowGeo,
    beamConeGeo,
    mpvBodyGeo,
    mpvGlassGeo,
    taxiBodyGeo,
    taxiGlassGeo,
    angkotBodyGeo,
    angkotGlassGeo,
    busBodyGeo,
    busTopGeo,
    busGlassGeo,
    scooterShieldGeo,
    scooterRearGeo,
    scooterSeatGeo,
  };
  cached.headlightBeamMat.visible = false;
  return cached;
}

function getCachedMat(
  map: Map<string, THREE.MeshStandardMaterial>,
  color: string,
  roughness: number,
  metalness = 0.25
): THREE.MeshStandardMaterial {
  let m = map.get(color);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, roughness, metalness });
    map.set(color, m);
  }
  return m;
}

export function setVehicleNightMode(isNight: boolean): void {
  const a = getAssets();
  a.headlightBeamMat.visible = isNight;
  a.headlightMat.color.setHex(isNight ? 0xffffff : 0xfff8d6);
  a.taillightMat.color.setHex(isNight ? 0xff4050 : 0xff2b3a);
}

function makeWheelGroup(
  tireGeo: THREE.BufferGeometry,
  rimGeo: THREE.BufferGeometry,
  spokeGeo: THREE.BufferGeometry | null,
  tireMat: THREE.MeshStandardMaterial,
  rimMat: THREE.MeshStandardMaterial
): THREE.Group {
  const wg = new THREE.Group();
  wg.add(new THREE.Mesh(tireGeo, tireMat));
  wg.add(new THREE.Mesh(rimGeo, rimMat));
  if (spokeGeo) {
    const s1 = new THREE.Mesh(spokeGeo, rimMat);
    const s2 = new THREE.Mesh(spokeGeo, rimMat);
    s2.rotation.x = Math.PI * 0.5;
    wg.add(s1, s2);
  }
  return wg;
}

export function buildVehicleMesh(variant: VehicleVariant, color: string): VehicleVisual {
  const a = getAssets();
  const grp = new THREE.Group();
  const wheels: THREE.Object3D[] = [];
  const blinkers: THREE.Mesh[] = [];
  let blinkerL: THREE.Mesh | undefined;
  let blinkerR: THREE.Mesh | undefined;

  const bodyMat = getCachedMat(a.bodyMats, color, 0.35, 0.3);

  if (variant === 'cfd_bike') {
    const fw = makeWheelGroup(a.bikeTireGeo, a.bikeRimGeo, a.motoSpokeGeo, a.tireMat, a.rimMat);
    fw.position.set(0, 0.31, 0.56);
    const rw = makeWheelGroup(a.bikeTireGeo, a.bikeRimGeo, a.motoSpokeGeo, a.tireMat, a.rimMat);
    rw.position.set(0, 0.31, -0.56);
    wheels.push(fw, rw);

    const frameA = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.96), bodyMat);
    frameA.position.set(0, 0.66, 0.02);
    frameA.rotation.x = 0.14;
    const seatTube = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.62, 6), bodyMat);
    seatTube.position.set(0, 0.62, -0.2);
    seatTube.rotation.x = -0.25;
    const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.026, 0.66, 6), bodyMat);
    fork.position.set(0, 0.62, 0.45);
    fork.rotation.x = 0.25;
    const bar = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.04, 0.05), a.darkPlasticMat);
    bar.position.set(0, 0.96, 0.36);
    const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.05, 0.24), a.seatMat);
    saddle.position.set(0, 0.92, -0.26);
    const basket = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.22, 0.26), a.basketMat);
    basket.position.set(0, 0.88, 0.56);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.48, 0.22), bodyMat);
    torso.position.set(0, 1.24, -0.14);
    torso.rotation.x = 0.24;
    const legL = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.05, 0.55, 6), a.darkPlasticMat);
    legL.position.set(-0.11, 0.68, -0.14);
    legL.rotation.x = -0.35;
    const legR = legL.clone();
    legR.position.x = 0.11;
    legR.rotation.x = 0.22;
    const armL = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.038, 0.48, 6), a.skinMat);
    armL.position.set(-0.22, 1.16, 0.1);
    armL.rotation.x = -1.05;
    const armR = armL.clone();
    armR.position.x = 0.22;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.145, 10, 8), a.skinMat);
    head.position.set(0, 1.6, -0.02);
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.17, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6),
      a.busWhiteMat
    );
    helmet.position.set(0, 1.62, -0.02);

    const beam = new THREE.Mesh(a.beamConeGeo, a.headlightBeamMat);
    beam.position.set(0, 0.85, 0.52);

    const shadow = new THREE.Mesh(a.motoShadowGeo, a.shadowMat);
    shadow.position.y = 0.04;
    grp.add(
      fw,
      rw,
      frameA,
      seatTube,
      fork,
      bar,
      saddle,
      basket,
      torso,
      legL,
      legR,
      armL,
      armR,
      head,
      helmet,
      beam,
      shadow
    );
  } else if (variant === 'ojol' || variant === 'matic' || variant === 'emak') {
    // Realistic Indonesian Matic Scooter + Rider
    const fw = makeWheelGroup(a.motoTireGeo, a.motoRimGeo, a.motoSpokeGeo, a.tireMat, a.rimMat);
    fw.position.set(0, 0.31, 0.62);
    const rw = makeWheelGroup(a.motoTireGeo, a.motoRimGeo, a.motoSpokeGeo, a.tireMat, a.rimMat);
    rw.position.set(0, 0.31, -0.60);
    wheels.push(fw, rw);

    // Front fender & telescopic fork tubes
    const fender = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.36), bodyMat);
    fender.position.set(0, 0.56, 0.64);
    fender.rotation.x = 0.22;
    for (const fx of [-0.09, 0.09]) {
      const fork = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.58, 6), a.chromeMat);
      fork.position.set(fx, 0.62, 0.52);
      fork.rotation.x = -0.26;
      grp.add(fork);
    }

    // Extruded leg-shield fairing, rear body & sculpted seat
    const shield = new THREE.Mesh(a.scooterShieldGeo, bodyMat);
    const innerApron = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.54, 0.08), a.darkPlasticMat);
    innerApron.position.set(0, 0.64, 0.34);
    innerApron.rotation.x = -0.24;
    const floorboard = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.08, 0.52), a.darkPlasticMat);
    floorboard.position.set(0, 0.28, 0.08);
    const bellyPan = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.1, 0.72), a.darkPlasticMat);
    bellyPan.position.set(0, 0.22, -0.05);
    const rearBody = new THREE.Mesh(a.scooterRearGeo, bodyMat);
    const seat = new THREE.Mesh(a.scooterSeatGeo, a.seatMat);

    // Handlebar cowl, headlight, grips & twin mirrors
    const cowl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.22, 0.22), bodyMat);
    cowl.position.set(0, 1.03, 0.44);
    const headlight = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.13, 0.06), a.headlightMat);
    headlight.position.set(0, 1.02, 0.55);
    const visorCowl = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.12, 0.06), a.visorMat);
    visorCowl.position.set(0, 1.15, 0.45);
    visorCowl.rotation.x = -0.35;
    const handlebar = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.045, 0.05), a.darkPlasticMat);
    handlebar.position.set(0, 1.02, 0.4);
    for (const mx of [-0.25, 0.25]) {
      const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.18, 5), a.darkPlasticMat);
      stalk.position.set(mx, 1.14, 0.41);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.065, 0.03), a.darkPlasticMat);
      mirror.position.set(mx * 1.12, 1.23, 0.41);
      grp.add(stalk, mirror);
    }

    // Grab rail, exhaust muffler, rear mudguard, plate & taillight
    const grabRail = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.04, 0.14), a.chromeMat);
    grabRail.position.set(0, 0.88, -0.74);
    const muffler = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.062, 0.56, 8), a.darkPlasticMat);
    muffler.rotation.x = Math.PI * 0.5 - 0.14;
    muffler.position.set(0.22, 0.36, -0.52);
    const mudguard = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.22, 0.06), a.darkPlasticMat);
    mudguard.position.set(0, 0.44, -0.82);
    mudguard.rotation.x = 0.25;
    const plate = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.1, 0.02), a.plateMat);
    plate.position.set(0, 0.48, -0.86);
    const taillight = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.1, 0.05), a.taillightMat);
    taillight.position.set(0, 0.72, -0.79);

    // Articulated Rider
    const jacketColor =
      variant === 'ojol' ? '#00aa5b' : variant === 'emak' ? color : '#334155';
    const helmetColor =
      variant === 'ojol' ? '#00aa5b' : variant === 'emak' ? '#fbcfe8' : '#f8fafc';
    const jacketMat = getCachedMat(a.jacketMats, jacketColor, 0.65, 0.05);
    const helmetMat = getCachedMat(a.helmetMats, helmetColor, 0.25, 0.2);

    const torso = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.52, 0.24), jacketMat);
    torso.position.set(0, 1.14, -0.14);
    torso.rotation.x = 0.18;
    const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), a.skinMat);
    head.position.set(0, 1.5, -0.05);
    const helmet = new THREE.Mesh(
      new THREE.SphereGeometry(0.178, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65),
      helmetMat
    );
    helmet.position.set(0, 1.52, -0.05);
    const visor = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.08, 0.06), a.visorMat);
    visor.position.set(0, 1.5, 0.11);

    for (const sx of [-1, 1]) {
      const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.055, 0.38, 6), a.darkPlasticMat);
      thigh.position.set(sx * 0.14, 0.76, -0.04);
      thigh.rotation.x = -1.15;
      const shin = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.044, 0.36, 6), a.darkPlasticMat);
      shin.position.set(sx * 0.14, 0.52, 0.12);
      shin.rotation.x = 0.14;
      const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.07, 0.2), a.seatMat);
      shoe.position.set(sx * 0.14, 0.35, 0.16);
      const arm = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.038, 0.54, 6), jacketMat);
      arm.position.set(sx * 0.24, 1.14, 0.12);
      arm.rotation.x = -1.18;
      arm.rotation.z = -sx * 0.12;
      grp.add(thigh, shin, shoe, arm);
    }

    if (variant === 'emak') {
      const hijab = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.21, 0.28, 8), helmetMat);
      hijab.position.set(0, 1.38, -0.08);
      grp.add(hijab);

      blinkerL = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.07), a.seinMat);
      blinkerL.position.set(-0.22, 0.7, -0.8);
      blinkerL.visible = false;
      blinkerR = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.09, 0.07), a.seinMat);
      blinkerR.position.set(0.22, 0.7, -0.8);
      blinkerR.visible = false;
      grp.add(blinkerL, blinkerR);
    }

    if (variant === 'ojol') {
      const delivBox = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.38, 0.44), a.ojolBoxMat);
      delivBox.position.set(0, 1.04, -0.58);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.06, 0.46), a.ojolLidMat);
      lid.position.set(0, 1.25, -0.58);
      grp.add(delivBox, lid);
    }

    const beam = new THREE.Mesh(a.beamConeGeo, a.headlightBeamMat);
    beam.position.set(0, 0.98, 0.55);

    const shadow = new THREE.Mesh(a.motoShadowGeo, a.shadowMat);
    shadow.position.y = 0.04;

    grp.add(
      fw,
      rw,
      fender,
      shield,
      innerApron,
      floorboard,
      bellyPan,
      rearBody,
      seat,
      cowl,
      headlight,
      visorCowl,
      handlebar,
      grabRail,
      muffler,
      mudguard,
      plate,
      taillight,
      torso,
      head,
      helmet,
      visor,
      beam,
      shadow
    );
  } else if (variant === 'transpatriot') {
    const body = new THREE.Mesh(a.busBodyGeo, bodyMat);
    const topBand = new THREE.Mesh(a.busTopGeo, a.busWhiteMat);
    const glass = new THREE.Mesh(a.busGlassGeo, a.glassMat);
    const ledSign = new THREE.Mesh(new THREE.BoxGeometry(1.65, 0.22, 0.06), a.amberMat);
    ledSign.position.set(0, 2.58, 3.74);
    const acUnit = new THREE.Mesh(new THREE.BoxGeometry(1.45, 0.24, 2.8), a.busWhiteMat);
    acUnit.position.set(0, 3.0, 0.15);

    const fBumper = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.24, 0.14), a.darkPlasticMat);
    fBumper.position.set(0, 0.48, 3.8);
    const rBumper = new THREE.Mesh(new THREE.BoxGeometry(2.4, 0.24, 0.14), a.darkPlasticMat);
    rBumper.position.set(0, 0.48, -3.8);

    for (const sx of [-0.88, 0.88]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.18, 0.06), a.headlightMat);
      hl.position.set(sx, 0.78, 3.84);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.34, 0.06), a.taillightMat);
      tl.position.set(sx, 0.92, -3.82);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, 0.16), a.darkPlasticMat);
      mirror.position.set(sx * 1.44, 2.05, 3.85);
      const beam = new THREE.Mesh(a.beamConeGeo, a.headlightBeamMat);
      beam.position.set(sx, 0.78, 3.85);
      grp.add(hl, tl, mirror, beam);
    }

    const wheelCoords: Array<[number, number]> = [
      [-1.12, 2.25],
      [1.12, 2.25],
      [-1.12, -2.25],
      [1.12, -2.25],
    ];
    for (const [wx, wz] of wheelCoords) {
      const w = makeWheelGroup(a.busTireGeo, a.busRimGeo, null, a.tireMat, a.rimMat);
      w.position.set(wx, 0.47, wz);
      wheels.push(w);
      grp.add(w);
    }

    const shadow = new THREE.Mesh(a.busShadowGeo, a.shadowMat);
    shadow.position.y = 0.04;
    grp.add(body, topBand, glass, ledSign, acUnit, fBumper, rBumper, shadow);
  } else {
    // MPV / Taxi / Angkot KOASI
    const isAngkot = variant === 'angkot';
    const isTaxi = variant === 'taxi';
    const body = new THREE.Mesh(
      isAngkot ? a.angkotBodyGeo : isTaxi ? a.taxiBodyGeo : a.mpvBodyGeo,
      bodyMat
    );
    const glass = new THREE.Mesh(
      isAngkot ? a.angkotGlassGeo : isTaxi ? a.taxiGlassGeo : a.mpvGlassGeo,
      a.glassMat
    );

    const zFront = isAngkot ? 1.96 : 2.15;
    const zBack = isAngkot ? -1.95 : -2.13;
    const wHalf = isAngkot ? 0.87 : 0.92;

    const fBumper = new THREE.Mesh(
      new THREE.BoxGeometry(wHalf * 2.02, 0.22, 0.14),
      a.darkPlasticMat
    );
    fBumper.position.set(0, 0.39, zFront);
    const rBumper = new THREE.Mesh(
      new THREE.BoxGeometry(wHalf * 2.02, 0.22, 0.14),
      a.darkPlasticMat
    );
    rBumper.position.set(0, 0.41, zBack);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.18, 0.06), a.darkPlasticMat);
    grille.position.set(0, 0.62, zFront + 0.02);
    const plateF = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.03), a.plateMat);
    plateF.position.set(0, 0.39, zFront + 0.08);
    const plateR = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.11, 0.03), a.plateMat);
    plateR.position.set(0, 0.46, zBack - 0.08);

    for (const sx of [-1, 1]) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.15, 0.06), a.headlightMat);
      hl.position.set(sx * 0.64, isAngkot ? 0.72 : 0.68, zFront + 0.02);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), a.taillightMat);
      tl.position.set(sx * 0.64, isAngkot ? 0.7 : 0.72, zBack - 0.02);
      const mirror = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.1, 0.11), bodyMat);
      mirror.position.set(sx * (wHalf + 0.07), isAngkot ? 1.15 : 1.05, isAngkot ? 1.38 : 0.6);
      const beam = new THREE.Mesh(a.beamConeGeo, a.headlightBeamMat);
      beam.position.set(sx * 0.64, isAngkot ? 0.72 : 0.68, zFront + 0.04);
      grp.add(hl, tl, mirror, beam);
    }

    if (isAngkot) {
      const stripe = new THREE.Mesh(new THREE.BoxGeometry(1.78, 0.16, 3.86), a.yellowStripeMat);
      stripe.position.set(0, 0.78, 0.01);
      const trayek = new THREE.Mesh(new THREE.BoxGeometry(0.76, 0.18, 0.24), a.yellowStripeMat);
      trayek.position.set(0, 1.9, 1.12);
      grp.add(stripe, trayek);

      for (const bx of [-0.74, 0.74]) {
        const sein = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.12, 0.07), a.seinMat);
        sein.position.set(bx, 0.56, zBack - 0.03);
        sein.visible = false;
        blinkers.push(sein);
        grp.add(sein);
      }
    } else if (isTaxi) {
      const taxiTop = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.16, 0.22), a.taxiTopMat);
      taxiTop.position.set(0, 1.54, 0.05);
      grp.add(taxiTop);
    } else {
      // Subtle MPV roof rails
      for (const rx of [-0.66, 0.66]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 1.7), a.darkPlasticMat);
        rail.position.set(rx, 1.63, -0.45);
        grp.add(rail);
      }
    }

    const wX = isAngkot ? 0.84 : 0.89;
    const wZ = isAngkot ? 1.18 : 1.32;
    const wY = isAngkot ? 0.34 : 0.36;
    const wheelCoords: Array<[number, number]> = [
      [-wX, wZ],
      [wX, wZ],
      [-wX, -wZ],
      [wX, -wZ],
    ];
    for (const [wx, wz] of wheelCoords) {
      const w = makeWheelGroup(a.carTireGeo, a.carRimGeo, a.carSpokeGeo, a.tireMat, a.rimMat);
      w.position.set(wx, wY, wz);
      wheels.push(w);
      grp.add(w);
    }

    const shadow = new THREE.Mesh(a.carShadowGeo, a.shadowMat);
    shadow.position.y = 0.04;
    grp.add(body, glass, fBumper, rBumper, grille, plateF, plateR, shadow);
  }

  return { group: grp, wheels, blinkers, blinkerL, blinkerR };
}
