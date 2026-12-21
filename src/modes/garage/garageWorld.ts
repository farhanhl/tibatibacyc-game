import * as THREE from 'three';
import { CyclistMesh, WalkingRiderMesh } from '../../entities/cyclist';
import {
  instantiatePolyCharacter,
  instantiatePolyStatic,
  loadPolyAsset,
  POLY_ANIMALS,
  POLY_GARAGE_CHARACTERS,
  POLY_TREES,
  POLY_UTILITIES,
  PolyCharacterInstance,
} from '../../assets/polyMollyAssets';
import { BikeLiveryId, BikeType, CyclistId, HelmetColorId, HelmetId, RacerState } from '../../core/types';

function makeDummyRacerState(
  bikeType: BikeType,
  cyclistId: CyclistId
): RacerState {
  return {
    id: 0,
    name: 'Preview',
    isPlayer: true,
    bikeType,
    cyclistId,
    jerseyColor: '#ef4444',
    accentColor: '#f8fafc',
    totalS: 0,
    lat: 0,
    latVel: 0,
    steerAngle: 0,
    speed: 0,
    stamina: 1,
    lean: 0,
    sprinting: false,
    coasting: true,
    drafting: false,
    draftTargetId: -1,
    boostTimer: 0,
    wobbleTimer: 0,
    pedalPhase: 0,
    wheelAngle: 0,
    hopY: 0,
    hopVel: 0,
    hopPitch: 0,
    hopCooldown: 0,
    shortcutId: -1,
    shortcutS: 0,
    shortcutLat: 0,
    surfaceY: 0,
    bellCooldown: 0,
    wheelieAngle: 0,
    wheelieHoldTimer: 0,
    skidAngle: 0,
    skidding: false,
    celebrating: false,
    finished: false,
    finishTime: 0,
    targetLat: 0,
    aiBasePace: 0,
    aiLaneTimer: 0,
    aiSkill: 0,
    rank: 1,
  };
}

function makeGarageSignTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 1024;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#141923';
    ctx.fillRect(0, 0, canvas.width, canvas.height);

    ctx.strokeStyle = '#f43f5e';
    ctx.lineWidth = 8;
    ctx.strokeRect(12, 12, canvas.width - 24, canvas.height - 24);

    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 88px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('TIBA-TIBA CYCLING', canvas.width / 2, canvas.height / 2 + 2);
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makePegboardTexture(): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#252c38';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.strokeStyle = '#ef4444';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, canvas.width - 10, canvas.height - 10);
    ctx.fillStyle = '#11161f';
    for (let y = 24; y < canvas.height - 16; y += 20) {
      for (let x = 24; x < canvas.width - 16; x += 20) {
        ctx.beginPath();
        ctx.arc(x, y, 3, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class GarageWorld {
  public readonly group = new THREE.Group();
  private bikeMesh: CyclistMesh;
  private riderMesh: WalkingRiderMesh;
  private displayBikes: CyclistMesh[] = [];
  private bikeState: RacerState;
  private riderState: RacerState;
  private disposed = false;
  private readonly bikePos = new THREE.Vector3(0.4, 0.05, 0);
  private readonly riderPos = new THREE.Vector3(-0.85, 0.05, 0.15);
  private readonly bikeYaw = -0.35;
  private readonly riderYaw = 0.25;
  private disposableTextures: THREE.Texture[] = [];
  private animatedChars: PolyCharacterInstance[] = [];
  private dustPoints: THREE.Points | null = null;
  private dustBaseY: Float32Array | null = null;
  private dustPhase = 0;

  constructor(
    initialBike: BikeType,
    initialCyclist: CyclistId,
    initialLivery: BikeLiveryId,
    initialHelmet: HelmetId | null = 'standard',
    initialHelmetColor: HelmetColorId = 'white'
  ) {
    this.bikeState = makeDummyRacerState(initialBike, initialCyclist);
    this.riderState = makeDummyRacerState(initialBike, initialCyclist);

    this.buildRoom();
    this.buildArchitectureAndDecor();
    this.buildHangingBikeParts();
    this.buildLighting();
    this.buildDisplayBikes();
    this.buildDustMotes();

    this.bikeMesh = new CyclistMesh(this.group, this.bikeState);
    this.bikeMesh.setBikeType(initialBike);
    this.bikeMesh.setLivery(initialLivery);
    this.bikeMesh.setRiderVisible(false);
    this.bikeMesh.updateWorld(this.bikeState, this.bikePos, this.bikeYaw, 0);

    this.riderMesh = new WalkingRiderMesh(this.group, this.riderState);
    this.riderMesh.setCyclistId(initialCyclist);
    this.riderMesh.setPreviewHelmet(initialHelmet, initialHelmetColor);
    this.riderMesh.update(this.riderPos, this.riderYaw, 0, 0, 0, false);

    void this.loadWorkshopProps();
    void this.loadWorkshopCrew();
  }

  private buildRoom(): void {
    // 12m x 10m polished industrial epoxy concrete floor
    const floorMat = new THREE.MeshStandardMaterial({
      color: 0x323a48,
      roughness: 0.44,
      metalness: 0.16,
    });
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(12, 10), floorMat);
    floor.rotation.x = -Math.PI / 2;
    floor.receiveShadow = true;
    this.group.add(floor);

    // Painted workshop bay lines & yellow safety perimeter strips
    const bayLineMat = new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      roughness: 0.55,
      metalness: 0.15,
    });
    for (const z of [-2.45, 2.45]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.008, 0.07), bayLineMat);
      strip.position.set(0, 0.004, z);
      this.group.add(strip);
    }
    const safetyMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      roughness: 0.45,
      metalness: 0.1,
    });
    for (const sx of [-5.2, 5.2]) {
      const s = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.008, 8.6), safetyMat);
      s.position.set(sx, 0.004, -0.1);
      this.group.add(s);
    }

    // Center turntable pad: 3.2m diameter (radius 1.6m), height 0.05m
    const padMat = new THREE.MeshStandardMaterial({
      color: 0x1e2430,
      roughness: 0.38,
      metalness: 0.38,
    });
    const pad = new THREE.Mesh(new THREE.CylinderGeometry(1.6, 1.64, 0.05, 48), padMat);
    pad.position.set(0, 0.025, 0);
    pad.receiveShadow = true;
    this.group.add(pad);

    const rimMat = new THREE.MeshStandardMaterial({
      color: 0xf43f5e,
      emissive: 0xe11d48,
      emissiveIntensity: 0.9,
      roughness: 0.25,
    });
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.6, 0.018, 10, 64), rimMat);
    rim.rotation.x = Math.PI / 2;
    rim.position.set(0, 0.05, 0);
    this.group.add(rim);

    const underGlowMat = new THREE.MeshBasicMaterial({
      color: 0xf43f5e,
      transparent: true,
      opacity: 0.2,
    });
    const underGlow = new THREE.Mesh(new THREE.RingGeometry(1.62, 1.82, 64), underGlowMat);
    underGlow.rotation.x = -Math.PI / 2;
    underGlow.position.set(0, 0.006, 0);
    this.group.add(underGlow);

    // Back wall (z = -4.5): industrial grey concrete upper + dark slate wainscot lower
    const backWallMat = new THREE.MeshStandardMaterial({
      color: 0x3f4858,
      roughness: 0.78,
      metalness: 0.08,
    });
    const backWall = new THREE.Mesh(new THREE.BoxGeometry(12, 5.2, 0.25), backWallMat);
    backWall.position.set(0, 2.6, -4.5);
    backWall.receiveShadow = true;
    this.group.add(backWall);

    const wainscotMat = new THREE.MeshStandardMaterial({
      color: 0x2b3240,
      roughness: 0.72,
      metalness: 0.12,
    });
    const wainscot = new THREE.Mesh(new THREE.BoxGeometry(11.8, 1.1, 0.04), wainscotMat);
    wainscot.position.set(0, 0.55, -4.36);
    this.group.add(wainscot);

    // Acoustic slat paneling on back wall (recessed at z = -4.36)
    const slatMat = new THREE.MeshStandardMaterial({
      color: 0x232934,
      roughness: 0.7,
      metalness: 0.15,
    });
    for (let i = 0; i < 6; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(10.6, 0.13, 0.03), slatMat);
      slat.position.set(0, 1.25 + i * 0.34, -4.36);
      this.group.add(slat);
    }

    // Single lit TIBA-TIBA CYCLING signboard on back wall
    const signTex = makeGarageSignTexture();
    this.disposableTextures.push(signTex);
    const signMat = new THREE.MeshStandardMaterial({
      map: signTex,
      roughness: 0.65,
      metalness: 0.08,
    });
    const sign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 1.1), signMat);
    sign.position.set(0, 3.65, -4.32);
    this.group.add(sign);

    // Side walls (x = +/-5.8)
    const sideWallMat = new THREE.MeshStandardMaterial({
      color: 0x384150,
      roughness: 0.8,
      metalness: 0.1,
    });
    const leftWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 5.2, 10), sideWallMat);
    leftWall.position.set(-5.8, 2.6, 0);
    leftWall.receiveShadow = true;
    this.group.add(leftWall);

    const rightWall = new THREE.Mesh(new THREE.BoxGeometry(0.25, 5.2, 10), sideWallMat);
    rightWall.position.set(5.8, 2.6, 0);
    rightWall.receiveShadow = true;
    this.group.add(rightWall);

    // Vertical steel I-beam columns along side walls
    const beamMat = new THREE.MeshStandardMaterial({
      color: 0x202632,
      roughness: 0.5,
      metalness: 0.55,
    });
    for (const sx of [-5.62, 5.62]) {
      for (const bz of [-3.0, 0.0, 3.0]) {
        const col = new THREE.Mesh(new THREE.BoxGeometry(0.18, 5.2, 0.18), beamMat);
        col.position.set(sx, 2.6, bz);
        this.group.add(col);
      }
    }

    // Warm LED wall strip accents
    const ledMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.9,
      roughness: 0.2,
    });
    for (const sx of [-5.64, 5.64]) {
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.06, 7.8), ledMat);
      strip.position.set(sx, 2.55, -0.3);
      this.group.add(strip);
    }

    // Ceiling + 3 steel trusses + 3 suspended studio softbox panels
    const ceilingMat = new THREE.MeshStandardMaterial({
      color: 0x232934,
      roughness: 0.85,
      metalness: 0.12,
    });
    const ceiling = new THREE.Mesh(new THREE.PlaneGeometry(12, 10), ceilingMat);
    ceiling.rotation.x = Math.PI / 2;
    ceiling.position.set(0, 5.2, 0);
    this.group.add(ceiling);

    const trussMat = new THREE.MeshStandardMaterial({
      color: 0x333c4d,
      roughness: 0.5,
      metalness: 0.5,
    });
    for (const tz of [-2.4, 0.0, 2.4]) {
      const truss = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.12, 0.14), trussMat);
      truss.position.set(0, 4.95, tz);
      this.group.add(truss);
    }

    const softboxMat = new THREE.MeshStandardMaterial({
      color: 0xfff8eb,
      emissive: 0xfff8eb,
      emissiveIntensity: 1.1,
      roughness: 0.25,
    });
    for (const sx of [-2.6, 0.0, 2.6]) {
      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.08, 1.0), trussMat);
      frame.position.set(sx, 4.78, 0.0);
      this.group.add(frame);

      const panel = new THREE.Mesh(new THREE.PlaneGeometry(1.66, 0.86), softboxMat);
      panel.rotation.x = Math.PI / 2;
      panel.position.set(sx, 4.73, 0.0);
      this.group.add(panel);
    }
  }

  private buildArchitectureAndDecor(): void {
    // Pegboard tool panel behind left workbench
    const pegTex = makePegboardTexture();
    this.disposableTextures.push(pegTex);
    const pegMat = new THREE.MeshStandardMaterial({ map: pegTex, roughness: 0.65 });
    const pegboard = new THREE.Mesh(new THREE.PlaneGeometry(1.85, 0.92), pegMat);
    pegboard.position.set(-3.35, 1.72, -4.32);
    this.group.add(pegboard);

    // Left-wall roller shutter garage door
    const shutterMat = new THREE.MeshStandardMaterial({
      color: 0x4b5563,
      roughness: 0.55,
      metalness: 0.45,
    });
    const doorFrame = new THREE.Mesh(new THREE.BoxGeometry(0.08, 3.1, 2.8), shutterMat);
    doorFrame.position.set(-5.65, 1.55, -0.9);
    this.group.add(doorFrame);
    const slatDarkMat = new THREE.MeshStandardMaterial({ color: 0x333b48, roughness: 0.6 });
    for (let i = 0; i < 10; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.03, 0.04, 2.65), slatDarkMat);
      slat.position.set(-5.6, 0.35 + i * 0.27, -0.9);
      this.group.add(slat);
    }

    // Heavy-duty Workbench Table at (-3.4, 0, -3.72), top at y = 0.90
    const legMat = new THREE.MeshStandardMaterial({ color: 0x1e2430, roughness: 0.5, metalness: 0.6 });
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x9a6b3e, roughness: 0.6, metalness: 0.08 });
    const benchTop = new THREE.Mesh(new THREE.BoxGeometry(1.85, 0.07, 0.74), woodMat);
    benchTop.position.set(-3.4, 0.865, -3.72);
    benchTop.castShadow = true;
    benchTop.receiveShadow = true;
    this.group.add(benchTop);
    for (const lx of [-4.22, -2.58]) {
      for (const lz of [-4.02, -3.42]) {
        const leg = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.83, 0.07), legMat);
        leg.position.set(lx, 0.415, lz);
        leg.castShadow = true;
        this.group.add(leg);
      }
    }

    // Coffee Lounge Side Table near bench at (-4.65, 0, 1.55), top at y = 0.56
    const sideTop = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, 0.04, 24), woodMat);
    sideTop.position.set(-4.65, 0.54, 1.55);
    sideTop.castShadow = true;
    sideTop.receiveShadow = true;
    const sideLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.52, 12), legMat);
    sideLeg.position.set(-4.65, 0.26, 1.55);
    const sideBase = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.025, 20), legMat);
    sideBase.position.set(-4.65, 0.0125, 1.55);
    this.group.add(sideTop, sideLeg, sideBase);

    // Right-wall Display Shelf Rack at (5.42, 0, 0.6)
    const shelfBack = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.5, 1.7), legMat);
    shelfBack.position.set(5.6, 1.65, 0.6);
    this.group.add(shelfBack);
    for (const sy of [1.32, 1.92]) {
      const plank = new THREE.Mesh(new THREE.BoxGeometry(0.38, 0.04, 1.65), woodMat);
      plank.position.set(5.42, sy, 0.6);
      plank.castShadow = true;
      plank.receiveShadow = true;
      this.group.add(plank);
    }

    // Metallic Gold Trophies on lower display shelf (y = 1.34)
    const goldMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      roughness: 0.25,
      metalness: 0.85,
    });
    for (const tz of [0.22, 0.6, 0.98]) {
      const base = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.075, 0.05, 12), legMat);
      base.position.set(5.4, 1.365, tz);
      const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.028, 0.1, 10), goldMat);
      stem.position.set(5.4, 1.44, tz);
      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.035, 0.11, 14), goldMat);
      cup.position.set(5.4, 1.53, tz);
      this.group.add(base, stem, cup);
    }
  }

  private buildHangingBikeParts(): void {
    const hookMat = new THREE.MeshStandardMaterial({ color: 0x94a3b8, roughness: 0.35, metalness: 0.7 });
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.72 });
    const tanTireMat = new THREE.MeshStandardMaterial({ color: 0x8c6239, roughness: 0.75 });
    const spokeMat = new THREE.MeshStandardMaterial({ color: 0xd1d5db, roughness: 0.3, metalness: 0.8 });
    const carbonRimMat = new THREE.MeshStandardMaterial({ color: 0x1f2937, roughness: 0.35, metalness: 0.45 });
    const redRimMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.32, metalness: 0.55 });
    const goldRimMat = new THREE.MeshStandardMaterial({ color: 0xeab308, roughness: 0.28, metalness: 0.7 });
    const silverRimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.25, metalness: 0.8 });

    const addWallHook = (x: number, y: number, z: number): void => {
      const hook = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 0.14), hookMat);
      hook.position.set(x, y, z);
      this.group.add(hook);
    };

    // 6 Hanging Bicycle Wheels of varied sizes & rim accents
    const wheelSpecs: ReadonlyArray<{ x: number; y: number; r: number; rimMat: THREE.Material }> = [
      { x: 1.65, y: 2.35, r: 0.31, rimMat: carbonRimMat },
      { x: 2.35, y: 2.35, r: 0.31, rimMat: redRimMat },
      { x: 3.05, y: 2.35, r: 0.28, rimMat: goldRimMat },
      { x: 3.75, y: 2.35, r: 0.22, rimMat: silverRimMat }, // 20" folding wheel
      { x: -4.35, y: 2.65, r: 0.28, rimMat: redRimMat },
      { x: -3.70, y: 2.65, r: 0.22, rimMat: goldRimMat }, // 20" folding wheel
    ];
    for (const w of wheelSpecs) {
      addWallHook(w.x, w.y + w.r - 0.02, -4.28);
      const wg = new THREE.Group();
      const tire = new THREE.Mesh(new THREE.TorusGeometry(w.r, 0.03, 10, 28), tireMat);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(w.r - 0.04, 0.018, 8, 28), w.rimMat);
      const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.028, 0.055, 12), silverRimMat);
      hub.rotation.x = Math.PI / 2;
      wg.add(tire, rim, hub);
      const spokeLen = (w.r - 0.045) * 2;
      for (let s = 0; s < 6; s++) {
        const spoke = new THREE.Mesh(new THREE.CylinderGeometry(0.004, 0.004, spokeLen, 6), spokeMat);
        spoke.rotation.z = (s * Math.PI) / 6;
        wg.add(spoke);
      }
      wg.position.set(w.x, w.y, -4.22);
      this.group.add(wg);
    }

    // 2 Hanging Bare Bicycle Frames (diamond tube frame + front fork)
    const buildBareFrame = (colorHex: number): THREE.Group => {
      const fg = new THREE.Group();
      const fMat = new THREE.MeshStandardMaterial({ color: colorHex, roughness: 0.35, metalness: 0.6 });
      const addTube = (ax: number, ay: number, bx: number, by: number, rad = 0.022): void => {
        const len = Math.hypot(bx - ax, by - ay);
        const tube = new THREE.Mesh(new THREE.CylinderGeometry(rad, rad, len, 8), fMat);
        tube.position.set((ax + bx) * 0.5, (ay + by) * 0.5, 0);
        tube.rotation.z = Math.atan2(by - ay, bx - ax) - Math.PI / 2;
        fg.add(tube);
      };
      // Rear dropout (-0.42,-0.12), BB (-0.06,-0.14), Seat cluster (-0.20,0.22), Head top (0.28,0.24), Head bot (0.31,0.12), Fork tip (0.38,-0.14)
      addTube(-0.42, -0.12, -0.06, -0.14, 0.015); // chainstay
      addTube(-0.42, -0.12, -0.20, 0.22, 0.015); // seatstay
      addTube(-0.06, -0.14, -0.20, 0.22, 0.022); // seat tube
      addTube(-0.06, -0.14, 0.30, 0.14, 0.025); // down tube
      addTube(-0.20, 0.22, 0.28, 0.24, 0.022); // top tube
      addTube(0.28, 0.24, 0.31, 0.12, 0.024); // head tube
      addTube(0.31, 0.12, 0.38, -0.14, 0.017); // front fork
      return fg;
    };

    // Frame 1 on back-left wall
    addWallHook(-2.60, 2.95, -4.28);
    addWallHook(-2.10, 2.95, -4.28);
    const frameBackLeft = buildBareFrame(0xdc2626);
    frameBackLeft.position.set(-2.35, 2.75, -4.22);
    this.group.add(frameBackLeft);

    // Frame 2 on right side wall
    const frameRightWall = buildBareFrame(0x2563eb);
    frameRightWall.rotation.y = -Math.PI * 0.5;
    frameRightWall.position.set(5.52, 2.75, -1.8);
    this.group.add(frameRightWall);

    // Hanging Handlebars on back wall
    const barMat = new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.45, metalness: 0.65 });
    const gripMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.7 });

    // Road drop bar at (-1.55, 1.95, -4.22)
    addWallHook(-1.55, 1.97, -4.28);
    const dropBar = new THREE.Group();
    const topBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.44, 8), barMat);
    topBar.rotation.z = Math.PI / 2;
    dropBar.add(topBar);
    for (const sx of [-0.22, 0.22]) {
      const curve = new THREE.Mesh(new THREE.TorusGeometry(0.075, 0.016, 8, 14, Math.PI), gripMat);
      curve.rotation.y = Math.PI / 2;
      curve.rotation.z = -Math.PI / 2;
      curve.position.set(sx, -0.075, 0.04);
      dropBar.add(curve);
    }
    dropBar.position.set(-1.55, 1.95, -4.22);
    this.group.add(dropBar);

    // Flat MTB riser bar at (1.85, 1.65, -4.22)
    addWallHook(1.85, 1.67, -4.28);
    const mtbBar = new THREE.Group();
    const mainBar = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.68, 8), barMat);
    mainBar.rotation.z = Math.PI / 2;
    mtbBar.add(mainBar);
    for (const gx of [-0.27, 0.27]) {
      const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.14, 8), gripMat);
      grip.rotation.z = Math.PI / 2;
      grip.position.set(gx, 0, 0);
      mtbBar.add(grip);
    }
    mtbBar.position.set(1.85, 1.65, -4.22);
    this.group.add(mtbBar);

    // 3 Hanging Spare Tires on wall pegs
    const tireHangSpecs: ReadonlyArray<{ x: number; y: number; mat: THREE.Material }> = [
      { x: 4.42, y: 2.45, mat: tireMat },
      { x: 4.42, y: 1.75, mat: tanTireMat },
      { x: -4.45, y: 1.85, mat: tireMat },
    ];
    for (const tSpec of tireHangSpecs) {
      addWallHook(tSpec.x, tSpec.y + 0.26, -4.28);
      const tMesh = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.036, 10, 26), tSpec.mat);
      tMesh.position.set(tSpec.x, tSpec.y, -4.22);
      this.group.add(tMesh);
    }

    // Hanging Chainrings & Disc Brake Rotors on pegboard (-3.35, 1.72, -4.28)
    for (const [cx, cy, rad, mat] of [
      [-3.85, 1.82, 0.11, silverRimMat],
      [-3.52, 1.82, 0.09, carbonRimMat],
      [-3.18, 1.76, 0.10, silverRimMat],
      [-2.86, 1.80, 0.08, goldRimMat],
    ] as const) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(rad, 0.014, 6, 18), mat);
      ring.position.set(cx, cy, -4.27);
      this.group.add(ring);
    }
  }

  private buildLighting(): void {
    // Balanced indoor studio base lighting (no overblown glare, independent of outdoor time-of-day)
    const hemi = new THREE.HemisphereLight(0xf1f5f9, 0x2d3544, 0.85);
    this.group.add(hemi);

    const key = new THREE.DirectionalLight(0xfff5e4, 0.85);
    key.position.set(3.2, 5.2, 4.2);
    key.castShadow = true;
    key.shadow.mapSize.set(1024, 1024);
    key.shadow.camera.near = 1;
    key.shadow.camera.far = 18;
    key.shadow.camera.left = -5;
    key.shadow.camera.right = 5;
    key.shadow.camera.top = 5;
    key.shadow.camera.bottom = -5;
    this.group.add(key);

    const rim = new THREE.SpotLight(0x7dd3fc, 1.4, 11, Math.PI * 0.28, 0.6, 1.2);
    rim.position.set(0, 4.5, -2.8);
    rim.target.position.set(0, 0.9, 0);
    this.group.add(rim, rim.target);

    const leftBenchFill = new THREE.PointLight(0xfde68a, 0.75, 7, 1.5);
    leftBenchFill.position.set(-3.2, 2.3, -3.0);
    this.group.add(leftBenchFill);

    const rightBayFill = new THREE.PointLight(0xfde68a, 0.75, 7, 1.5);
    rightBayFill.position.set(3.4, 2.3, -2.5);
    this.group.add(rightBayFill);
  }

  private buildDisplayBikes(): void {
    const specs: ReadonlyArray<{ type: BikeType; livery: BikeLiveryId; x: number; z: number; yaw: number }> = [
      { type: 'roadbike', livery: 'merah_putih', x: 3.05, z: -3.55, yaw: -0.15 },
      { type: 'mtb', livery: 'bekasi_gold', x: 4.05, z: -3.55, yaw: 0.12 },
    ];
    for (const spec of specs) {
      const state = makeDummyRacerState(spec.type, 'cyclist-1');
      const mesh = new CyclistMesh(this.group, state);
      mesh.setBikeType(spec.type);
      mesh.setLivery(spec.livery);
      mesh.setRiderVisible(false);
      mesh.updateWorld(state, new THREE.Vector3(spec.x, 0, spec.z), spec.yaw, 0);
      this.displayBikes.push(mesh);
    }
  }

  private buildDustMotes(): void {
    const count = 45;
    const positions = new Float32Array(count * 3);
    const baseY = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 8.5;
      const y = 0.4 + Math.random() * 3.6;
      positions[i * 3 + 1] = y;
      baseY[i] = y;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 6.5;
    }
    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
      color: 0xfff3d1,
      size: 0.025,
      transparent: true,
      opacity: 0.4,
      depthWrite: false,
    });
    this.dustPoints = new THREE.Points(geom, mat);
    this.dustBaseY = baseY;
    this.group.add(this.dustPoints);
  }

  private addAimedWorkLamp(
    lampGroup: THREE.Group,
    lampPos: THREE.Vector3,
    targetPos: THREE.Vector3
  ): void {
    const rotY = Math.atan2(targetPos.x - lampPos.x, targetPos.z - lampPos.z);
    lampGroup.position.copy(lampPos);
    lampGroup.rotation.y = rotY;
    lampGroup.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = true;
        obj.receiveShadow = true;
        if (/^heads$/i.test(obj.name) && obj.material instanceof THREE.MeshStandardMaterial) {
          const mat = obj.material.clone();
          mat.emissive.set(0xffe9b5);
          mat.emissiveIntensity = 0.55;
          obj.material = mat;
        }
      }
    });

    // Glowing LED face panels on the twin floodlight heads (+Z front)
    const ledFaceMat = new THREE.MeshBasicMaterial({ color: 0xfff6dc });
    for (const hx of [-0.16, 0.16]) {
      const panel = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.17), ledFaceMat);
      panel.position.set(hx, 1.70, 0.09);
      lampGroup.add(panel);
    }
    this.group.add(lampGroup);

    // Real SpotLight mounted at lamp head, aimed cleanly at character/bike without overblowing
    const headPos = new THREE.Vector3(lampPos.x, 1.72, lampPos.z);
    const spot = new THREE.SpotLight(0xfff5dc, 3.4, 9, Math.PI * 0.22, 0.7, 1.4);
    spot.position.copy(headPos);
    spot.target.position.copy(targetPos);
    spot.castShadow = true;
    spot.shadow.mapSize.set(512, 512);
    this.group.add(spot, spot.target);
  }

  private async loadWorkshopProps(): Promise<void> {
    // Load and aim the 2 work lamps at character & bike
    try {
      const workLampTpl = await loadPolyAsset(POLY_UTILITIES.workLamp);
      if (!this.disposed) {
        const leftLamp = instantiatePolyStatic(workLampTpl, 1.0).group;
        this.addAimedWorkLamp(
          leftLamp,
          new THREE.Vector3(-2.75, 0, 1.55),
          new THREE.Vector3(-0.85, 0.95, 0.15)
        );

        const rightLamp = instantiatePolyStatic(workLampTpl, 1.0).group;
        this.addAimedWorkLamp(
          rightLamp,
          new THREE.Vector3(2.85, 0, 1.55),
          new THREE.Vector3(0.4, 0.72, 0.0)
        );
      }
    } catch {
      // Optional prop
    }

    const specs: ReadonlyArray<{
      path: string;
      pos: [number, number, number];
      rotY: number;
      scale: number;
    }> = [
      // Left workbench tools (top at y = 0.90)
      { path: POLY_UTILITIES.toolbox, pos: [-3.8, 0.90, -3.72], rotY: 0.1, scale: 0.9 },
      { path: POLY_UTILITIES.spannerSet, pos: [-3.35, 0.90, -3.65], rotY: 0.25, scale: 1.05 },
      { path: POLY_UTILITIES.nutTray, pos: [-2.95, 0.90, -3.72], rotY: -0.15, scale: 1.0 },
      { path: POLY_UTILITIES.oilCan, pos: [-2.72, 0.90, -3.60], rotY: 0.5, scale: 1.0 },
      { path: POLY_UTILITIES.helmet, pos: [-4.1, 0.90, -3.65], rotY: 0.35, scale: 0.55 },
      // Left roller cabinet + toolbox
      { path: POLY_UTILITIES.rollerCabinet, pos: [-1.85, 0, -3.75], rotY: 0, scale: 1.0 },
      { path: POLY_UTILITIES.toolbox, pos: [-1.85, 0.96, -3.75], rotY: -0.1, scale: 0.88 },
      // Pit Data Station beneath the TIBA-TIBA CYCLING signboard
      { path: POLY_UTILITIES.pitDataStation, pos: [0.65, 0, -3.65], rotY: 0, scale: 1.0 },
      // Extinguisher cart in right-bay safety slot
      { path: POLY_UTILITIES.extinguisherCart, pos: [2.55, 0, -2.65], rotY: -0.5, scale: 1.0 },
      // Bike rack behind display bikes
      { path: POLY_UTILITIES.bikeRack, pos: [3.55, 0, -3.85], rotY: 0, scale: 1.0 },
      // Lounge bench & side table drinks
      { path: POLY_UTILITIES.streetBench, pos: [-4.65, 0, 0.3], rotY: Math.PI * 0.5, scale: 1.0 },
      { path: POLY_UTILITIES.sodaCup, pos: [-4.60, 0.56, 1.45], rotY: 0.2, scale: 1.1 },
      { path: POLY_UTILITIES.sodaBottle, pos: [-4.72, 0.56, 1.65], rotY: -0.4, scale: 1.1 },
      // Right-bay tray cart & tools
      { path: POLY_UTILITIES.trayCart, pos: [3.65, 0, -1.95], rotY: -0.6, scale: 1.0 },
      { path: POLY_UTILITIES.oilCan, pos: [3.70, 0.86, -1.90], rotY: 0.5, scale: 1.0 },
      { path: POLY_UTILITIES.nutTray, pos: [3.50, 0.86, -2.02], rotY: -0.2, scale: 1.0 },
      { path: POLY_UTILITIES.spannerSet, pos: [3.62, 0.86, -1.80], rotY: 0.3, scale: 0.95 },
      { path: POLY_UTILITIES.helmet, pos: [3.62, 0.55, -1.95], rotY: 0.2, scale: 0.55 },
      // Right roller cabinet + drink
      { path: POLY_UTILITIES.rollerCabinet, pos: [4.75, 0, -0.55], rotY: -Math.PI * 0.5, scale: 1.0 },
      { path: POLY_UTILITIES.sodaCup, pos: [4.75, 0.96, -0.55], rotY: 0.1, scale: 1.1 },
      // Safety cones
      { path: POLY_UTILITIES.trafficCone, pos: [-4.85, 0, -2.2], rotY: 0, scale: 1.0 },
      { path: POLY_UTILITIES.trafficCone, pos: [4.85, 0, -2.2], rotY: 0, scale: 1.0 },
      // Display helmets on right-wall upper shelf (y = 1.94)
      { path: POLY_UTILITIES.chillHelmet, pos: [5.38, 1.94, 0.1], rotY: -Math.PI * 0.5, scale: 0.011 },
      { path: POLY_UTILITIES.aeroHelmet, pos: [5.38, 1.94, 0.6], rotY: -Math.PI * 0.5, scale: 0.34 },
      { path: POLY_UTILITIES.supremeHelmet, pos: [5.38, 1.94, 1.1], rotY: -Math.PI * 0.5, scale: 0.27 },
    ];

    await Promise.all(
      specs.map(async (spec) => {
        try {
          const tpl = await loadPolyAsset(spec.path);
          if (this.disposed) return;
          const { group } = instantiatePolyStatic(tpl, spec.scale);
          group.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
          group.rotation.y = spec.rotY;
          group.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
          });
          this.group.add(group);
        } catch {
          // Optional prop
        }
      })
    );

    // 2 Potted indoor plants in corners
    try {
      const bushTpl = await loadPolyAsset(POLY_TREES.bush);
      if (!this.disposed) {
        const potMat = new THREE.MeshStandardMaterial({ color: 0x202632, roughness: 0.6, metalness: 0.2 });
        for (const [px, pz] of [
          [-4.95, -3.75],
          [4.85, 2.0],
        ] as const) {
          const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.18, 0.36, 16), potMat);
          pot.position.set(px, 0.18, pz);
          pot.castShadow = true;
          pot.receiveShadow = true;
          this.group.add(pot);

          const plant = instantiatePolyStatic(bushTpl, 0.48).group;
          plant.position.set(px, 0.32, pz);
          this.group.add(plant);
        }
      }
    } catch {
      // Optional prop
    }
  }

  private async loadWorkshopCrew(): Promise<void> {
    const crewSpecs: ReadonlyArray<{
      path: string;
      clip: string;
      pos: [number, number, number];
      rotY: number;
      scale: number;
    }> = [
      {
        path: POLY_GARAGE_CHARACTERS.mechanicMale,
        clip: 'idle',
        pos: [-3.25, 0, -2.55],
        rotY: Math.atan2(3.25, 2.55),
        scale: 0.96,
      },
      {
        path: POLY_GARAGE_CHARACTERS.mechanicFemale,
        clip: 'idle',
        pos: [3.65, 0, -0.95],
        rotY: Math.atan2(-3.65, 0.95),
        scale: 0.96,
      },
      {
        path: POLY_ANIMALS.cat,
        clip: 'idle',
        pos: [-4.15, 0, 1.15],
        rotY: 1.1,
        scale: 0.95,
      },
    ];

    await Promise.all(
      crewSpecs.map(async (spec) => {
        try {
          const tpl = await loadPolyAsset(spec.path);
          if (this.disposed) return;
          const inst = instantiatePolyCharacter(tpl, spec.clip, spec.scale, 1.0);
          inst.group.position.set(spec.pos[0], spec.pos[1], spec.pos[2]);
          inst.group.rotation.y = spec.rotY;
          inst.group.traverse((obj) => {
            if (obj instanceof THREE.Mesh) {
              obj.castShadow = true;
              obj.receiveShadow = true;
            }
          });
          this.group.add(inst.group);
          this.animatedChars.push(inst);
        } catch {
          // Optional crew member
        }
      })
    );
  }

  public setPreviewBike(bike: BikeType, livery: BikeLiveryId): void {
    this.bikeState.bikeType = bike;
    this.bikeMesh.setBikeType(bike);
    this.bikeMesh.setLivery(livery);
    this.bikeMesh.setRiderVisible(false);
    this.bikeMesh.updateWorld(this.bikeState, this.bikePos, this.bikeYaw, 0);
  }

  public setPreviewCyclist(cyclistId: CyclistId): void {
    this.riderState.cyclistId = cyclistId;
    this.riderMesh.setCyclistId(cyclistId);
    this.riderMesh.triggerEmote('wave', 1.8);
  }

  public setPreviewHelmet(helmetId: HelmetId | null, colorId?: HelmetColorId): void {
    this.riderMesh.setPreviewHelmet(helmetId, colorId);
  }

  public update(dt: number): void {
    this.bikeMesh.updateWorld(this.bikeState, this.bikePos, this.bikeYaw, 0);
    this.riderMesh.update(this.riderPos, this.riderYaw, 0, 0, 0, false);
    for (const inst of this.animatedChars) {
      inst.mixer.update(dt);
    }
    if (this.dustPoints && this.dustBaseY) {
      this.dustPhase += dt;
      const posAttr = this.dustPoints.geometry.getAttribute('position') as THREE.BufferAttribute;
      for (let i = 0; i < this.dustBaseY.length; i++) {
        posAttr.setY(i, this.dustBaseY[i] + Math.sin(this.dustPhase * 0.9 + i * 0.7) * 0.08);
      }
      posAttr.needsUpdate = true;
    }
  }

  public dispose(): void {
    this.disposed = true;
    for (const tex of this.disposableTextures) {
      tex.dispose();
    }
    this.disposableTextures = [];
    if (this.dustPoints) {
      this.dustPoints.geometry.dispose();
      (this.dustPoints.material as THREE.Material).dispose();
      this.dustPoints = null;
    }
  }
}
