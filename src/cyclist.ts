import * as THREE from 'three';
import { createContactShadowMaterial } from './shadows';
import { BikeType, RacerState, TrackSample } from './types';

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

    const tex = new THREE.CanvasTexture(canvas);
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
    ctx.fillText(racer.isAnomaly ? 'TIBA-TIBA.CYC' : 'TIBA-TIBA', 128, 30);
  }

  const tex = new THREE.CanvasTexture(canvas);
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
  private readonly headlightBeam: THREE.Mesh;
  private riderVisible = true;
  private currentBikeType: BikeType = 'roadbike';
  private visualPedalPhase = 0;
  private readonly tmpTarget = new THREE.Vector3();

  constructor(scene: THREE.Object3D, racer: RacerState) {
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

    // Build 3 visually distinct wheel styles inside frontWheel & rearWheel
    const roadRimMat = new THREE.MeshStandardMaterial({ color: 0xcbd5e1, roughness: 0.3, metalness: 0.7 });
    const fixieDeepMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.25, metalness: 0.25 });
    const seliRimMat = new THREE.MeshStandardMaterial({ color: 0xd4a373, roughness: 0.65 });
    const deepRimGeo = new THREE.TorusGeometry(0.34, 0.052, 8, 22);
    deepRimGeo.rotateY(Math.PI / 2);
    const aeroBladeGeo = new THREE.BoxGeometry(0.028, 0.68, 0.065);
    const seliTireGeo = new THREE.TorusGeometry(0.27, 0.044, 8, 18);
    seliTireGeo.rotateY(Math.PI / 2);
    const seliWallGeo = new THREE.TorusGeometry(0.23, 0.018, 6, 18);
    seliWallGeo.rotateY(Math.PI / 2);
    const seliSpokeGeo = new THREE.BoxGeometry(0.018, 0.48, 0.02);
    const gravelTireGeo = new THREE.TorusGeometry(0.42, 0.068, 8, 22);
    gravelTireGeo.rotateY(Math.PI / 2);
    const gravelWallGeo = new THREE.TorusGeometry(0.365, 0.022, 6, 22);
    gravelWallGeo.rotateY(Math.PI / 2);
    const gravelTanMat = new THREE.MeshStandardMaterial({ color: 0xc89b6e, roughness: 0.68 });
    const gravelRimMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.35, metalness: 0.65 });

    const buildWheel = (
      grp: THREE.Group,
      parent: THREE.Group,
      variantsOut: THREE.Group[],
      x: number,
      y: number,
      z: number
    ): void => {
      // 0: Roadbike 700c slim spoked wheel
      const roadW = new THREE.Group();
      roadW.add(new THREE.Mesh(WHEEL_GEO, TIRE_MAT));
      const rs1 = new THREE.Mesh(SPOKE_GEO, roadRimMat);
      const rs2 = new THREE.Mesh(SPOKE_GEO, roadRimMat);
      rs2.rotation.x = Math.PI * 0.5;
      roadW.add(rs1, rs2);

      // 1: Fixie 700c deep-dish aero wheel + 3-blade aerospoke
      const fixieW = new THREE.Group();
      fixieW.add(new THREE.Mesh(WHEEL_GEO, TIRE_MAT));
      fixieW.add(new THREE.Mesh(deepRimGeo, fixieDeepMat));
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(aeroBladeGeo, fixieDeepMat);
        blade.rotation.x = (b * Math.PI) / 3;
        fixieW.add(blade);
      }

      // 2: Seli 20" compact gum-wall wheel
      const seliW = new THREE.Group();
      seliW.add(new THREE.Mesh(seliTireGeo, TIRE_MAT));
      seliW.add(new THREE.Mesh(seliWallGeo, seliRimMat));
      const ss1 = new THREE.Mesh(seliSpokeGeo, roadRimMat);
      const ss2 = new THREE.Mesh(seliSpokeGeo, roadRimMat);
      ss2.rotation.x = Math.PI * 0.5;
      seliW.add(ss1, ss2);

      // 3: Gravel 700x45c knobby tanwall wheel
      const gravelW = new THREE.Group();
      gravelW.add(new THREE.Mesh(gravelTireGeo, TIRE_MAT));
      gravelW.add(new THREE.Mesh(gravelWallGeo, gravelTanMat));
      for (let s = 0; s < 4; s++) {
        const gs = new THREE.Mesh(SPOKE_GEO, gravelRimMat);
        gs.rotation.x = (s * Math.PI) / 4;
        gravelW.add(gs);
      }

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

    const roadMat = new THREE.MeshStandardMaterial({ color: 0x202632, roughness: 0.3, metalness: 0.55 });
    const roadAccentMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.35 });
    const fixieMat = new THREE.MeshStandardMaterial({
      color: racer.isPlayer ? 0xf59e0b : 0x06b6d4,
      roughness: 0.25,
      metalness: 0.55,
    });
    const seliMat = new THREE.MeshStandardMaterial({ color: 0x0f766e, roughness: 0.38, metalness: 0.35 });
    const silverMat = new THREE.MeshStandardMaterial({ color: 0xdbe2ea, roughness: 0.3, metalness: 0.7 });

    // 1. ROADBIKE FRAME & DROP BAR + BIDON
    addTube([0, 0.42, -0.68], [0, 0.96, -0.25], this.roadFrameGroup, roadMat);
    addTube([0, 0.42, -0.68], [0, 0.42, -0.05], this.roadFrameGroup, roadMat);
    addTube([0, 0.42, -0.05], [0, 0.96, -0.25], this.roadFrameGroup, roadMat);
    addTube([0, 0.96, -0.25], [0, 0.96, 0.44], this.roadFrameGroup, roadAccentMat, 1.15);
    addTube([0, 0.42, -0.05], [0, 0.96, 0.44], this.roadFrameGroup, roadMat, 1.15);
    const bidon = new THREE.Mesh(BIDON_GEO, helmetMat);
    bidon.position.set(0, 0.68, 0.16);
    bidon.rotation.x = -0.68;
    const bidonCap = new THREE.Mesh(BIDON_CAP_GEO, SHOE_MAT);
    bidonCap.position.set(0, 0.77, 0.23);
    bidonCap.rotation.x = -0.68;
    this.roadFrameGroup.add(bidon, bidonCap);

    addTube([0, 0.42, 0.24], [0, 1.04, 0], this.roadBarGroup, roadMat);
    const roadBar = new THREE.Mesh(TUBE_GEO, roadMat);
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
      const horn = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.04, 0.19), fixieMat);
      horn.position.set(side * 0.24, 1.04, 0.12);
      horn.rotation.x = -0.18;
      this.fixieBarGroup.add(horn);
    }

    // 3. SELI (FOLDING BIKE) STEP-THROUGH LOW BEAM + HINGE + TALL POST + RACK
    addTube([0, 0.27, -0.68], [0, 0.54, -0.21], this.seliFrameGroup, seliMat, 1.05);
    addTube([0, 0.27, -0.68], [0, 0.36, -0.05], this.seliFrameGroup, seliMat, 1.05);
    addTube([0, 0.36, -0.05], [0, 0.96, -0.24], this.seliFrameGroup, silverMat, 1.0); // tall folding seatpost
    addTube([0, 0.40, -0.10], [0, 0.62, 0.42], this.seliFrameGroup, seliMat, 1.75); // thick low folding main beam
    const hingeClasp = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.13, 0.14), silverMat);
    hingeClasp.position.set(0, 0.51, 0.16);
    const rearRack = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.03, 0.44), silverMat);
    rearRack.position.set(0, 0.58, -0.58);
    this.seliFrameGroup.add(hingeClasp, rearRack);

    addTube([0, 0.27, 0.24], [0, 0.62, 0], this.seliBarGroup, seliMat, 1.15); // short 20" fork
    addTube([0, 0.62, 0], [0, 1.08, 0.03], this.seliBarGroup, silverMat, 1.05); // tall folding stem
    const seliBar = new THREE.Mesh(TUBE_GEO, SHOE_MAT);
    seliBar.scale.set(0.85, 0.58, 0.85);
    seliBar.rotation.z = Math.PI * 0.5;
    seliBar.position.set(0, 1.08, 0.04);
    this.seliBarGroup.add(seliBar);

    // 4. GRAVEL FRAME, BIKEPACKING FRAME BAG & FLARED DROP BAR + ROLL BAG
    const gravelMat = new THREE.MeshStandardMaterial({ color: 0x4a6b4e, roughness: 0.38, metalness: 0.35 });
    const gravelAccentMat = new THREE.MeshStandardMaterial({ color: 0xd96b38, roughness: 0.42 });
    const bagMat = new THREE.MeshStandardMaterial({ color: 0x1e242c, roughness: 0.8 });
    addTube([0, 0.43, -0.68], [0, 0.96, -0.25], this.gravelFrameGroup, gravelAccentMat, 1.1);
    addTube([0, 0.43, -0.68], [0, 0.42, -0.05], this.gravelFrameGroup, gravelMat, 1.15);
    addTube([0, 0.42, -0.05], [0, 0.96, -0.25], this.gravelFrameGroup, gravelMat, 1.2);
    addTube([0, 0.96, -0.25], [0, 0.98, 0.44], this.gravelFrameGroup, gravelMat, 1.25);
    addTube([0, 0.42, -0.05], [0, 0.98, 0.44], this.gravelFrameGroup, gravelMat, 1.3);
    const frameBag = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.22, 0.42), bagMat);
    frameBag.position.set(0, 0.78, 0.08);
    const gBidon = new THREE.Mesh(BIDON_GEO, gravelAccentMat);
    gBidon.position.set(0, 0.64, 0.16);
    gBidon.rotation.x = -0.68;
    this.gravelFrameGroup.add(frameBag, gBidon);

    addTube([0, 0.43, 0.24], [0, 1.05, 0], this.gravelBarGroup, gravelAccentMat, 1.2);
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
    const barRollBag = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.075, 0.34, 8), bagMat);
    barRollBag.rotation.z = Math.PI * 0.5;
    barRollBag.position.set(0, 0.96, 0.14);
    this.gravelBarGroup.add(barRollBag);

    this.leanGroup.add(this.roadFrameGroup, this.fixieFrameGroup, this.seliFrameGroup, this.gravelFrameGroup);
    this.frontForkPivot.add(this.roadBarGroup, this.fixieBarGroup, this.seliBarGroup, this.gravelBarGroup);

    // Crankset, Chainring & Pedals (radius = CRANK_R = 0.165)
    this.crankGroup.position.set(0, 0.42, -0.05);
    const chainring = new THREE.Mesh(CRANK_DISC_GEO, FRAME_MAT);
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

    // Lights
    const tail = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.06), TAILLIGHT_MAT);
    tail.position.set(0, 0.94, -0.32);
    const headL = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.08, 0.06), HEADLIGHT_MAT);
    headL.position.set(0, 1.02, 0.08);
    const beamGeo = new THREE.ConeGeometry(0.75, 4.0, 10, 1, true);
    beamGeo.translate(0, -2.0, 0);
    beamGeo.rotateX(-Math.PI / 2);
    this.headlightBeam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: 0xfff3c4,
        transparent: true,
        opacity: 0.16,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      })
    );
    this.headlightBeam.position.set(0, 0.98, 0.12);
    this.headlightBeam.visible = false;
    this.frontForkPivot.add(headL, this.headlightBeam);
    this.leanGroup.add(tail);

    // Bicycle saddle & Pelvis / Cycling Shorts Seat Block
    const saddle = new THREE.Mesh(SADDLE_GEO, SHOE_MAT);
    saddle.position.set(0, 0.96, -0.23);
    this.pelvisMesh = new THREE.Mesh(PELVIS_GEO, SHORT_MAT);
    this.pelvisMesh.position.set(0, 1.02, -0.21);
    this.leanGroup.add(saddle, this.pelvisMesh);

    // Rider Torso & Helmet
    this.torsoPivot.position.set(0, 1.04, -0.22);
    const torso = new THREE.Mesh(TORSO_GEO, jerseyMat);
    torso.position.set(0, 0.28, 0.14);
    torso.rotation.x = 0.52;
    const lowerBack = new THREE.Mesh(LOWER_BACK_GEO, solidJerseyMat);
    lowerBack.position.set(0, 0.02, 0.02);
    lowerBack.rotation.x = 0.35;
    this.torsoPivot.add(torso, lowerBack);

    const head = new THREE.Mesh(HEAD_GEO, SKIN_MAT);
    head.position.set(0, 0.58, 0.34);
    const helmet = new THREE.Mesh(HELMET_GEO, helmetMat);
    helmet.position.set(0, 0.61, 0.34);
    helmet.rotation.x = 0.18;
    this.torsoPivot.add(head, helmet);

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
      const sleeveEnd = new THREE.Vector3(side * 0.24, 0.35, 0.34);
      const elbow = new THREE.Vector3(side * 0.25, 0.23, 0.45);
      const hand = new THREE.Vector3(side * 0.25, 0.01, 0.69);

      const shoulderCap = new THREE.Mesh(SHOULDER_GEO, solidJerseyMat);
      shoulderCap.position.copy(shoulder);
      const elbowJoint = new THREE.Mesh(ELBOW_GEO, SKIN_MAT);
      elbowJoint.position.copy(elbow);
      const glove = new THREE.Mesh(GLOVE_GEO, SHOE_MAT);
      glove.position.copy(hand);

      this.rideArmsGroup.add(shoulderCap, elbowJoint, glove);
      addLimbSegment(shoulder, sleeveEnd, 0.058, solidJerseyMat, this.rideArmsGroup);
      addLimbSegment(sleeveEnd, elbow, 0.046, SKIN_MAT, this.rideArmsGroup);
      addLimbSegment(elbow, hand, 0.040, SKIN_MAT, this.rideArmsGroup);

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

      knee.position.set(0, -0.42, 0);
      const kneeCap = new THREE.Mesh(KNEE_CAP_GEO, SKIN_MAT);
      const calf = new THREE.Mesh(CALF_GEO, SKIN_MAT);
      calf.position.set(0, -0.17, 0);
      const sock = new THREE.Mesh(SOCK_GEO, SOCK_MAT);
      sock.position.set(0, -0.36, 0);
      knee.add(kneeCap, calf, sock);

      ankle.position.set(0, -0.43, 0);
      const shoeUpper = new THREE.Mesh(SHOE_UPPER_GEO, SHOE_MAT);
      shoeUpper.position.set(0, -0.02, 0.05);
      const shoeSole = new THREE.Mesh(SHOE_SOLE_GEO, SOLE_MAT);
      shoeSole.position.set(0, -0.065, 0.05);
      const heelAccent = new THREE.Mesh(
        new THREE.BoxGeometry(0.102, 0.05, 0.055),
        solidJerseyMat
      );
      heelAccent.position.set(0, -0.03, -0.05);
      ankle.add(shoeUpper, shoeSole, heelAccent);

      knee.add(ankle);
      hip.add(knee);
      this.leanGroup.add(hip);
    };
    setupLeg(this.leftHip, this.leftKnee, this.leftAnkle, -0.115);
    setupLeg(this.rightHip, this.rightKnee, this.rightAnkle, 0.115);

    this.root.add(this.leanGroup);
    scene.add(this.root);
  }

  setBikeType(bikeType: BikeType): void {
    this.currentBikeType = bikeType;
    const idx =
      bikeType === 'roadbike' ? 0 : bikeType === 'fixie' ? 1 : bikeType === 'seli' ? 2 : 3;
    const wY = bikeType === 'seli' ? 0.27 : bikeType === 'gravel' ? 0.43 : 0.42;
    this.frontWheel.position.y = wY;
    this.rearWheel.position.y = wY;
    for (let i = 0; i < 4; i++) {
      if (this.frontWheelVariants[i]) this.frontWheelVariants[i].visible = i === idx;
      if (this.rearWheelVariants[i]) this.rearWheelVariants[i].visible = i === idx;
    }
    this.roadFrameGroup.visible = bikeType === 'roadbike';
    this.fixieFrameGroup.visible = bikeType === 'fixie';
    this.seliFrameGroup.visible = bikeType === 'seli';
    this.gravelFrameGroup.visible = bikeType === 'gravel';
    this.roadBarGroup.visible = bikeType === 'roadbike';
    this.fixieBarGroup.visible = bikeType === 'fixie';
    this.seliBarGroup.visible = bikeType === 'seli';
    this.gravelBarGroup.visible = bikeType === 'gravel';
  }

  update(racer: RacerState, sample: TrackSample): void {
    if (racer.bikeType !== this.currentBikeType) {
      this.setBikeType(racer.bikeType);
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
    const y = pos.y + 0.13 + racer.surfaceY;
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
    this.headlightBeam.visible = on;
  }

  setRiderVisible(visible: boolean): void {
    this.riderVisible = visible;
    this.pelvisMesh.visible = visible;
    this.torsoPivot.visible = visible;
    this.leftHip.visible = visible;
    this.rightHip.visible = visible;
  }

  private applyPose(racer: RacerState): void {
    if (!this.riderVisible) {
      this.leanGroup.position.y = 0;
      this.leanGroup.rotation.x = 0;
      this.leanGroup.rotation.y = 0;
      this.leanGroup.rotation.z = 0.14;
      this.frontForkPivot.rotation.y = 0.25;
      this.shadowMesh.scale.setScalar(1);
      (this.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.45;
      return;
    }

    // Lean + gentle damped sprint sway + smooth collision wobble + bunnyhop/wheelie + skid
    const sprintRock =
      racer.sprinting && racer.speed > 4 && racer.hopY <= 0.01
        ? Math.sin(racer.pedalPhase) * 0.025
        : 0;
    const wobble =
      racer.wobbleTimer > 0
        ? Math.sin(racer.wobbleTimer * 12) * 0.10 * (racer.wobbleTimer / 0.55)
        : 0;
    this.leanGroup.position.y = racer.hopY + Math.sin(racer.wheelieAngle) * 0.38;
    this.leanGroup.rotation.x = racer.hopPitch - racer.wheelieAngle;
    this.leanGroup.rotation.y = racer.skidAngle;
    this.leanGroup.rotation.z = racer.lean + sprintRock + wobble;
    this.frontForkPivot.rotation.y = -racer.steerAngle;

    // Shadow shrinks & softens while airborne
    const airFactor = Math.min(1, racer.hopY / 1.1);
    this.shadowMesh.scale.setScalar(1 - airFactor * 0.28);
    (this.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.45 * (1 - airFactor * 0.42);

    // Spin wheels & crankset
    this.frontWheel.rotation.x = racer.wheelAngle;
    this.rearWheel.rotation.x = racer.wheelAngle;

    // Celebration no-hands pose vs Out-of-the-saddle sprint vs aero seated
    this.rideArmsGroup.visible = !racer.celebrating;
    this.celebrateArmsGroup.visible = racer.celebrating;
    const targetTuck = racer.celebrating ? -0.28 : racer.sprinting || racer.boostTimer > 0 ? 0.12 : 0;
    this.torsoPivot.rotation.x += (targetTuck - this.torsoPivot.rotation.x) * 0.18;
    const targetY = racer.sprinting ? 1.07 : 1.04;
    this.torsoPivot.position.y += (targetY - this.torsoPivot.position.y) * 0.18;

    // True 2-bone IK pedaling locked directly onto the spinning crank pedals
    if (racer.coasting) {
      const targetCoast = Math.round((this.visualPedalPhase - Math.PI * 0.5) / Math.PI) * Math.PI + Math.PI * 0.5;
      this.visualPedalPhase += (targetCoast - this.visualPedalPhase) * 0.16;
    } else {
      this.visualPedalPhase = racer.pedalPhase;
    }
    this.crankGroup.rotation.x = this.visualPedalPhase;
    solveLegIK(this.leftHip, this.leftKnee, this.leftAnkle, this.visualPedalPhase + Math.PI);
    solveLegIK(this.rightHip, this.rightKnee, this.rightAnkle, this.visualPedalPhase);
  }
}

export class WalkingRiderMesh {
  readonly root = new THREE.Group();
  private readonly bodyGroup = new THREE.Group();
  private readonly shadowMesh: THREE.Mesh;
  private readonly leftHip = new THREE.Group();
  private readonly rightHip = new THREE.Group();
  private readonly leftShoulder = new THREE.Group();
  private readonly rightShoulder = new THREE.Group();
  private readonly tmpTarget = new THREE.Vector3();

  constructor(scene: THREE.Object3D, racer: RacerState) {
    const shadowGeo = new THREE.PlaneGeometry(0.95, 0.95);
    shadowGeo.rotateX(-Math.PI / 2);
    this.shadowMesh = new THREE.Mesh(shadowGeo, createContactShadowMaterial(0.42));
    this.shadowMesh.position.y = 0.02;
    this.root.add(this.shadowMesh, this.bodyGroup);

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
  }

  update(
    pos: THREE.Vector3,
    headingYaw: number,
    walkPhase: number,
    moveSpeed: number,
    hopY: number,
    celebrating = false
  ): void {
    this.root.position.set(pos.x, pos.y + 0.02 + hopY, pos.z);
    this.tmpTarget.set(pos.x + Math.sin(headingYaw), pos.y + 0.02 + hopY, pos.z + Math.cos(headingYaw));
    this.root.lookAt(this.tmpTarget);

    const amp = Math.min(1, Math.abs(moveSpeed) / 3.5) * 0.62;
    const swing = Math.sin(walkPhase) * amp;
    this.leftHip.rotation.x = swing;
    this.rightHip.rotation.x = -swing;
    if (celebrating) {
      this.leftShoulder.rotation.x = -2.65;
      this.rightShoulder.rotation.x = -2.65;
      this.leftShoulder.rotation.z = -0.28;
      this.rightShoulder.rotation.z = 0.28;
    } else {
      this.leftShoulder.rotation.x = -swing * 0.8;
      this.rightShoulder.rotation.x = swing * 0.8;
      this.leftShoulder.rotation.z = 0;
      this.rightShoulder.rotation.z = 0;
    }
    this.bodyGroup.position.y = Math.abs(Math.sin(walkPhase)) * 0.045 * Math.min(1, Math.abs(moveSpeed) / 2.0);

    const airFactor = Math.min(1, hopY / 1.1);
    this.shadowMesh.scale.setScalar(1 - airFactor * 0.28);
    (this.shadowMesh.material as THREE.MeshBasicMaterial).opacity = 0.42 * (1 - airFactor * 0.42);
  }
}
