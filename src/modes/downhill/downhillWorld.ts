import * as THREE from 'three';
import { buildHorizonHillsRing } from '../race/city';
import { DownhillTrack } from './downhillTrack';
import {
  ALL_POLY_MOUNTAIN_CHARACTER_PATHS,
  attachPolyPhotographer,
  buildInstancedPolyModel,
  instantiatePolyCharacter,
  instantiatePolyStatic,
  loadPolyAsset,
  POLY_ANIMALS,
  POLY_BUILDINGS,
  POLY_MOUNTAIN_CHARACTERS,
  POLY_TREES,
  POLY_UTILITIES,
  POLY_VEHICLES,
  PolyInstanceTransform,
} from '../../assets/polyMollyAssets';
import { createCitySkyMaterial } from '../../assets/shaders';
import { DownhillSample, TimeOfDay, WeatherMode } from '../../core/types';

function makeTrailSignTexture(
  title: string,
  sub: string,
  bg: string,
  fg: string,
  accent: string
): THREE.CanvasTexture {
  const cv = document.createElement('canvas');
  cv.width = 512;
  cv.height = 160;
  const ctx = cv.getContext('2d')!;
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 512, 160);
  ctx.strokeStyle = accent;
  ctx.lineWidth = 8;
  ctx.strokeRect(6, 6, 500, 148);
  ctx.fillStyle = fg;
  ctx.font = 'bold 42px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(title, 256, 60);
  ctx.fillStyle = accent;
  ctx.font = 'bold 22px sans-serif';
  ctx.fillText(sub, 256, 114);
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

interface DustParticle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
}

export class DownhillWorld {
  readonly group = new THREE.Group();
  readonly skyMat: THREE.ShaderMaterial;
  readonly skyDome: THREE.Mesh;
  flyingPlanePos = new THREE.Vector3(0, 75, -1400);

  private readonly placedBounds: Array<{ x: number; z: number; r: number }> = [];
  private readonly windSwivels: THREE.Object3D[] = [];
  private readonly polyActors: Array<{
    group: THREE.Object3D;
    mixer: THREE.AnimationMixer;
    x: number;
    z: number;
    accum: number;
  }> = [];
  private readonly dustPool: DustParticle[] = [];
  private dustCursor = 0;
  private readonly photoCosmeticCooldowns: number[] = [];

  private flyingPlane: THREE.Group | null = null;
  private propL: THREE.Object3D | null = null;
  private propR: THREE.Object3D | null = null;
  private planePhase = 0;

  private lanternBulbMat: THREE.MeshBasicMaterial | null = null;
  private lanternPoolMat: THREE.MeshBasicMaterial | null = null;
  private lanternPoolsInst: THREE.InstancedMesh | null = null;
  private lanternBulbsInst: THREE.InstancedMesh | null = null;

  private readonly tmpSample: DownhillSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
    bankAngle: 0,
    halfWidth: 4.4,
    surface: 'hardpack',
    curvature: 0,
    sectorId: 0,
    elevation: 300,
  };
  private readonly tmpSampleB: DownhillSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
    bankAngle: 0,
    halfWidth: 4.4,
    surface: 'hardpack',
    curvature: 0,
    sectorId: 0,
    elevation: 300,
  };

  constructor(private readonly track: DownhillTrack) {
    // 1. Sky Dome & Valley Floor
    this.skyMat = createCitySkyMaterial();
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(1400, 28, 16), this.skyMat);
    this.skyDome.frustumCulled = false;
    this.group.add(this.skyDome);

    // 8x8 tiled ground-tile-grass.glb valley floor centered at (0, -1.5, -1050)
    const valleyTransforms: PolyInstanceTransform[] = [];
    for (let vx = 0; vx < 8; vx++) {
      for (let vz = 0; vz < 8; vz++) {
        valleyTransforms.push({
          x: -2275 + vx * 650,
          y: -1.5,
          z: -3325 + vz * 650,
          rotY: 0,
          scale: 1,
          scaleX: 325,
          scaleY: 1,
          scaleZ: 325,
        });
      }
    }
    buildInstancedPolyModel(POLY_UTILITIES.groundTileGrass, valleyTransforms, this.group);

    buildHorizonHillsRing(this.group, 0, -1050, 1550, 2100);

    // 2. Trail Ribbon & Sloped Mountain Terrain Flanks
    this.buildTrailAndMountainTerrain();
    this.buildMountainMassifAndPeaks();

    // 3. Kicker Ramps, Skinny Bridges, Pine Roots, Tape Posts & Signs
    this.buildTrackPropsAndSigns();

    // 4. 12 New Mountain Assets + Reused Props (zero-overlap placement)
    this.buildBuildingsAndLandmarks();
    this.buildWindSocksAndPlanes();
    this.buildForestAndRocks();
    this.buildNightTrailLanterns();
    this.buildMountainNPCsAndPhotographers();
    this.buildWildlifeAndFallingRocks();

    // 5. Pooled Dirt / Mud Dust Particles
    const dustGeo = new THREE.SphereGeometry(0.16, 6, 5);
    for (let i = 0; i < 42; i++) {
      const mat = new THREE.MeshBasicMaterial({
        color: 0x9c7248,
        transparent: true,
        opacity: 0.65,
      });
      const mesh = new THREE.Mesh(dustGeo, mat);
      mesh.visible = false;
      this.group.add(mesh);
      this.dustPool.push({ mesh, vel: new THREE.Vector3(), life: 0, maxLife: 0.5 });
    }
  }

  private isClearOfPlaced(x: number, z: number, radius: number): boolean {
    for (const b of this.placedBounds) {
      const minR = b.r + radius;
      const dx = x - b.x;
      const dz = z - b.z;
      if (dx * dx + dz * dz < minR * minR) return false;
    }
    return true;
  }

  private smoothstep01(t: number): number {
    const c = THREE.MathUtils.clamp(t, 0, 1);
    return c * c * (3 - 2 * c);
  }

  private getPlateauFactor(s: number): number {
    const L = this.track.length;
    let flat = 0;

    // Start Basecamp plateau (0..45m full, fade out 45..85m)
    if (s < 85) {
      flat = Math.max(flat, 1 - this.smoothstep01((s - 45) / 40));
    }
    // Finish Lembah plateau (L-55..L full, fade in L-95..L-55)
    if (s > L - 95) {
      flat = Math.max(flat, this.smoothstep01((s - (L - 95)) / 40));
    }
    // Checkpoint 2 & 3 Huts
    for (const hutS of [this.track.checkpoints[1] + 15, this.track.checkpoints[2] + 12]) {
      const dist = Math.abs(s - hutS);
      if (dist < 38) {
        flat = Math.max(flat, 1 - this.smoothstep01((dist - 16) / 22));
      }
    }
    return flat;
  }

  private computeTerrainProfile(s: number, sCenter: DownhillSample): { lats: number[]; ys: number[] } {
    this.track.samplePose(s, 0, sCenter, false);
    const hw = sCenter.halfWidth;
    const flat = this.getPlateauFactor(s);
    const bankSin = Math.sin(sCenter.bankAngle);

    const leftPinch = sCenter.curvature > 0 ? Math.max(0.32, 1 - sCenter.curvature * 15) : 1.0;
    const rightPinch = sCenter.curvature < 0 ? Math.max(0.32, 1 - Math.abs(sCenter.curvature) * 15) : 1.0;

    const yLeftEdge = sCenter.pos.y - bankSin * hw;
    const yRightEdge = sCenter.pos.y + bankSin * hw;

    // 14 ordered lateral knots from outer left base (L0) to outer right base (R5)
    const latL4 = -hw - 3.5;
    const latL3 = -hw - 12.0;
    const latL2 = latL3 - 14.0 * leftPinch;
    const latL1 = latL2 - 20.0 * leftPinch;
    const latL0 = latL1 - 10.0 * leftPinch;

    const latR1 = hw + 3.5;
    const latR2 = hw + 14.0;
    const latR3 = latR2 + 22.0 * rightPinch;
    const latR4 = latR2 + 50.0 * rightPinch;
    const latR5 = latR2 + 88.0 * rightPinch;

    const yL0 = -4.0;
    const yL1 = yLeftEdge + THREE.MathUtils.lerp(28.0, 12.0, flat);
    const yL2 = yLeftEdge + THREE.MathUtils.lerp(12.5, 3.8, flat);
    const yL3 = yLeftEdge + THREE.MathUtils.lerp(3.8, 0.25, flat);
    const yL4 = yLeftEdge + THREE.MathUtils.lerp(0.45, 0.04, flat);

    const yR1 = Math.max(-4.0, yRightEdge - THREE.MathUtils.lerp(0.5, 0.04, flat));
    const yR2 = Math.max(-4.0, yRightEdge - THREE.MathUtils.lerp(6.5, 0.35, flat));
    const yR3 = Math.max(-4.0, yRightEdge - THREE.MathUtils.lerp(26.0, 4.5, flat));
    const yR4 = Math.max(
      -4.0,
      Math.min(yRightEdge - THREE.MathUtils.lerp(72.0, 16.0, flat), yRightEdge * 0.52)
    );
    const yR5 = -4.0;

    const lats = [
      latL0,
      latL1,
      latL2,
      latL3,
      latL4,
      -hw,
      -hw * 0.45,
      hw * 0.45,
      hw,
      latR1,
      latR2,
      latR3,
      latR4,
      latR5,
    ];
    const ys = [
      yL0,
      yL1,
      yL2,
      yL3,
      yL4,
      sCenter.pos.y - bankSin * hw,
      sCenter.pos.y - bankSin * hw * 0.45,
      sCenter.pos.y + bankSin * hw * 0.45,
      sCenter.pos.y + bankSin * hw,
      yR1,
      yR2,
      yR3,
      yR4,
      yR5,
    ];
    return { lats, ys };
  }

  sampleTerrainPos(s: number, lat: number, out: DownhillSample): void {
    const { lats, ys } = this.computeTerrainProfile(s, out);
    let y = ys[0];
    if (lat <= lats[0]) {
      y = ys[0];
    } else if (lat >= lats[lats.length - 1]) {
      y = ys[ys.length - 1];
    } else {
      for (let k = 0; k < lats.length - 1; k++) {
        if (lat >= lats[k] && lat <= lats[k + 1]) {
          const span = Math.max(1e-5, lats[k + 1] - lats[k]);
          const t = (lat - lats[k]) / span;
          y = THREE.MathUtils.lerp(ys[k], ys[k + 1], t);
          break;
        }
      }
    }
    out.pos.addScaledVector(out.right, lat);
    out.pos.y = y;
  }

  private buildTrailAndMountainTerrain(): void {
    const segs = 440;
    const ringStride = 14;
    const cols = ringStride - 1;
    const verts: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];

    const cHard = new THREE.Color(0x8a6443);
    const cDirt = new THREE.Color(0xa67c52);
    const cMud = new THREE.Color(0x4d3524);
    const cStream = new THREE.Color(0x38bdf8);
    const cRock = new THREE.Color(0x6b7280);

    const cL0 = new THREE.Color(0x263e25);
    const cL1 = new THREE.Color(0x355432);
    const cL2 = new THREE.Color(0x3e6138);
    const cL3 = new THREE.Color(0x555c4e);
    const cVerge = new THREE.Color(0x4e6440);
    const cR2 = new THREE.Color(0x575d52);
    const cR3 = new THREE.Color(0x375434);
    const cR4 = new THREE.Color(0x2b462a);
    const cR5 = new THREE.Color(0x3f5a3b);
    const tmpCol = new THREE.Color();

    const sCenter: DownhillSample = {
      ...this.tmpSample,
      pos: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
    };

    for (let i = 0; i <= segs; i++) {
      const s = (i / segs) * this.track.length;
      const { lats, ys } = this.computeTerrainProfile(s, sCenter);

      for (let k = 0; k < ringStride; k++) {
        const lat = lats[k];
        const px = sCenter.pos.x + sCenter.right.x * lat;
        const py = ys[k];
        const pz = sCenter.pos.z + sCenter.right.z * lat;
        verts.push(px, py, pz);

        if (k === 0) tmpCol.copy(cL0);
        else if (k === 1) tmpCol.copy(cL1);
        else if (k === 2) tmpCol.copy(cL2);
        else if (k === 3) tmpCol.copy(cL3);
        else if (k === 4) tmpCol.copy(cVerge);
        else if (k >= 5 && k <= 8) {
          const surf = this.track.getSurface(s, lat);
          if (surf === 'stream') tmpCol.copy(cStream);
          else if (surf === 'mud') tmpCol.copy(cMud);
          else if (surf === 'rock_garden') tmpCol.copy(cRock);
          else if (surf === 'loose_dirt') tmpCol.copy(cDirt);
          else tmpCol.copy(cHard);
        } else if (k === 9) tmpCol.copy(cVerge);
        else if (k === 10) tmpCol.copy(cR2);
        else if (k === 11) tmpCol.copy(cR3);
        else if (k === 12) tmpCol.copy(cR4);
        else tmpCol.copy(cR5);

        colors.push(tmpCol.r, tmpCol.g, tmpCol.b);
      }

      if (i < segs) {
        const a = i * ringStride;
        const b = (i + 1) * ringStride;
        for (let k = 0; k < cols; k++) {
          indices.push(a + k, b + k, a + k + 1);
          indices.push(a + k + 1, b + k, b + k + 1);
        }
      }
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.Float32BufferAttribute(verts, 3));
    geo.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geo.setIndex(indices);
    geo.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
      side: THREE.DoubleSide,
    });
    const terrain = new THREE.Mesh(geo, mat);
    terrain.frustumCulled = false;
    this.group.add(terrain);
  }

  private buildMountainMassifAndPeaks(): void {
    let seed = 419283;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    const addColoredPeak = (
      cx: number,
      cz: number,
      radius: number,
      height: number,
      radialSegs = 9
    ): void => {
      const geo = new THREE.ConeGeometry(radius, height, radialSegs, 3);
      const posAttr = geo.attributes.position as THREE.BufferAttribute;
      const colArr = new Float32Array(posAttr.count * 3);
      const cBase = new THREE.Color(0x2d4a2b);
      const cMid = new THREE.Color(0x3f603a);
      const cTop = new THREE.Color(0x636b5e);
      const tmp = new THREE.Color();

      for (let i = 0; i < posAttr.count; i++) {
        const vx = posAttr.getX(i);
        const vy = posAttr.getY(i);
        const vz = posAttr.getZ(i);
        const normH = THREE.MathUtils.clamp((vy + height * 0.5) / height, 0, 1);

        // Subtle organic ridge displacement on non-tip vertices
        if (normH > 0.05 && normH < 0.98) {
          const jitter = 0.88 + rand() * 0.24;
          posAttr.setX(i, vx * jitter);
          posAttr.setZ(i, vz * jitter);
        }

        if (normH < 0.55) {
          tmp.lerpColors(cBase, cMid, normH / 0.55);
        } else {
          tmp.lerpColors(cMid, cTop, (normH - 0.55) / 0.45);
        }
        colArr[i * 3] = tmp.r;
        colArr[i * 3 + 1] = tmp.g;
        colArr[i * 3 + 2] = tmp.b;
      }

      geo.setAttribute('color', new THREE.BufferAttribute(colArr, 3));
      geo.computeVertexNormals();
      const mat = new THREE.MeshStandardMaterial({
        vertexColors: true,
        roughness: 0.94,
        metalness: 0.0,
        flatShading: true,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.set(cx, height * 0.5 - 4.0, cz);
      mesh.rotation.y = rand() * Math.PI * 2;
      this.group.add(mesh);
    };

    // Start Summit Peak Cap behind s=0
    addColoredPeak(0, 155, 195, 345, 11);
    addColoredPeak(-140, 120, 165, 315, 9);
    addColoredPeak(145, 125, 165, 310, 9);

    // Surrounding Mountain Range (~26 peaks cleared from the track)
    let placed = 0;
    for (let attempt = 0; attempt < 180 && placed < 26; attempt++) {
      const px = -850 + rand() * 1600;
      const pz = -2350 + rand() * 2500;
      const radius = 110 + rand() * 120;
      if (!this.track.isClearOfTrack(px, pz, radius + 35)) continue;
      // Avoid blocking the valley airstrip & finish lodge directly
      if (px > 40 && px < 260 && pz < -1950 && pz > -2220) continue;

      const height = 95 + rand() * 265;
      addColoredPeak(px, pz, radius, height, 8 + Math.floor(rand() * 4));
      placed++;
    }
  }

  private buildTrackPropsAndSigns(): void {
    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.8 });
    const darkWoodMat = new THREE.MeshStandardMaterial({ color: 0x5c3a1e, roughness: 0.85 });
    const tapeRedMat = new THREE.MeshStandardMaterial({ color: 0xdc2626, roughness: 0.6 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.7 });

    // Wooden Kicker Ramps (entry & lip sampled directly along terrain slope)
    const p0 = new THREE.Vector3();
    const p1 = new THREE.Vector3();
    const midPt = new THREE.Vector3();
    for (const r of this.track.ramps) {
      this.track.samplePose(r.s - r.length, r.lat, this.tmpSample, false);
      this.track.samplePose(r.s, r.lat, this.tmpSampleB, false);
      p0.copy(this.tmpSample.pos);
      p1.copy(this.tmpSampleB.pos);
      p1.y += r.height;
      const deckLen = Math.max(0.5, p0.distanceTo(p1));

      const deck = new THREE.Mesh(
        new THREE.BoxGeometry(r.halfWidth * 2, 0.16, deckLen),
        r.isProLine ? woodMat : darkWoodMat
      );
      midPt.copy(p0).lerp(p1, 0.5);
      deck.position.set(midPt.x, midPt.y - 0.06, midPt.z);
      deck.lookAt(p1.x, p1.y - 0.06, p1.z);
      this.group.add(deck);

      // Lip warning stripe
      const lip = new THREE.Mesh(
        new THREE.BoxGeometry(r.halfWidth * 2, 0.1, 0.3),
        new THREE.MeshBasicMaterial({ color: r.isProLine ? 0xfacc15 : 0xf97316 })
      );
      lip.position.set(p1.x, p1.y - 0.02, p1.z);
      lip.rotation.y = Math.atan2(this.tmpSampleB.tangent.x, this.tmpSampleB.tangent.z);
      this.group.add(lip);
    }

    // Skinny Wooden Bridges (segmented along curve so planks never drift off the collision lane)
    const brP0 = new THREE.Vector3();
    const brP1 = new THREE.Vector3();
    const brMid = new THREE.Vector3();
    for (const br of this.track.woodBridges) {
      const len = br.sEnd - br.sStart;
      const segs = Math.max(8, Math.ceil(len / 3.5));
      for (let i = 0; i < segs; i++) {
        const s0 = br.sStart + (i / segs) * len;
        const s1 = br.sStart + ((i + 1) / segs) * len;
        this.track.samplePose(s0, br.latCenter, this.tmpSample, false);
        brP0.copy(this.tmpSample.pos);
        this.track.samplePose(s1, br.latCenter, this.tmpSampleB, false);
        brP1.copy(this.tmpSampleB.pos);
        const segLen = brP0.distanceTo(brP1) + 0.14;
        brMid.copy(brP0).lerp(brP1, 0.5);

        const segGrp = new THREE.Group();
        segGrp.position.copy(brMid);
        segGrp.lookAt(brP1);

        const plankDeck = new THREE.Mesh(
          new THREE.BoxGeometry(br.halfWidth * 2, 0.18, segLen),
          woodMat
        );
        plankDeck.position.y = 0.12;
        segGrp.add(plankDeck);

        for (const sx of [-br.halfWidth, br.halfWidth]) {
          const curb = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.14, segLen), darkWoodMat);
          curb.position.set(sx, 0.24, 0);
          segGrp.add(curb);
        }
        this.group.add(segGrp);
      }
    }

    // Exposed Pine Roots
    for (const rt of this.track.pineRoots) {
      for (let k = -1; k <= 1; k++) {
        this.track.samplePose(rt.s + k * 1.4, 0, this.tmpSample);
        const root = new THREE.Mesh(
          new THREE.CylinderGeometry(0.11, 0.14, this.tmpSample.halfWidth * 1.7, 6),
          darkWoodMat
        );
        root.position.copy(this.tmpSample.pos);
        root.position.y += 0.04;
        const yaw = Math.atan2(this.tmpSample.tangent.x, this.tmpSample.tangent.z);
        root.rotation.set(0, yaw + k * 0.15, Math.PI / 2);
        this.group.add(root);
      }
    }

    // Start & Finish Gantries (PolyMolly start-and-finish.glb)
    const buildGantry = (s: number, title: string, sub: string, color: string): void => {
      this.track.samplePose(s, 0, this.tmpSample);
      const g = new THREE.Group();
      g.position.copy(this.tmpSample.pos);
      g.rotation.y = Math.atan2(this.tmpSample.tangent.x, this.tmpSample.tangent.z);

      this.sampleTerrainPos(s, -6.1, this.tmpSampleB);
      const leftY = this.tmpSampleB.pos.y;
      this.sampleTerrainPos(s, 6.1, this.tmpSampleB);
      const rightY = this.tmpSampleB.pos.y;
      const baseOffY = Math.min(leftY, rightY, this.tmpSample.pos.y) - this.tmpSample.pos.y - 0.15;

      void loadPolyAsset(POLY_UTILITIES.startAndFinish)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, 0.8);
          inst.group.position.y = baseOffY;
          inst.group.rotation.y = Math.PI;
          g.add(inst.group);
        })
        .catch(() => {});

      const board = new THREE.Mesh(
        new THREE.BoxGeometry(9.6, 1.25, 0.24),
        new THREE.MeshStandardMaterial({
          map: makeTrailSignTexture(title, sub, '#14161c', '#ffffff', color),
          roughness: 0.78,
          metalness: 0.04,
        })
      );
      board.position.set(0, baseOffY + 6.55, 0);
      g.add(board);
      this.group.add(g);
    };
    buildGantry(6, 'START DOWNHILL', 'PUNCAK 300M · HATI-HATI TURUNAN', '#f59e0b');
    buildGantry(this.track.length - 8, 'FINISH LEMBAH', 'TIBA-TIBA CYCLING DOWNHILL', '#22c55e');

    // Local Indonesian Warning & Hairpin Signs + Split-Line Markers
    const placeSign = (s: number, lat: number, title: string, sub: string, bg: string, fg: string, acc: string): void => {
      const hw = this.track.getHalfWidthAt(s);
      const vergeLat = lat < 0 ? -(hw + 1.4) : hw + 1.4;
      this.sampleTerrainPos(s, vergeLat, this.tmpSample);
      const g = new THREE.Group();
      g.position.set(this.tmpSample.pos.x, this.tmpSample.pos.y - 0.04, this.tmpSample.pos.z);
      g.lookAt(
        this.tmpSample.pos.x - this.tmpSample.tangent.x * 12,
        this.tmpSample.pos.y,
        this.tmpSample.pos.z - this.tmpSample.tangent.z * 12
      );
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, 2.16, 6), darkWoodMat);
      pole.position.y = 1.08;
      const face = new THREE.Mesh(
        new THREE.BoxGeometry(2.6, 0.9, 0.1),
        new THREE.MeshStandardMaterial({
          map: makeTrailSignTexture(title, sub, bg, fg, acc),
          roughness: 0.78,
          metalness: 0.04,
        })
      );
      face.position.y = 2.6;
      g.add(pole, face);
      this.group.add(g);
    };

    placeSign(this.track.length * 0.06, -5.2, 'TURUNAN CURAM', 'CEK REM · JAGA KESEIMBANGAN', '#facc15', '#111827', '#dc2626');
    placeSign(this.track.length * 0.65, 5.2, 'HATI-HATI JURANG', 'WASAPADA ANGIN SAMPING!', '#facc15', '#111827', '#dc2626');
    for (const hp of this.track.hairpins) {
      placeSign(hp.s - 32, 5.0, '<<< TIKUNGAN TAJAM', 'KURANGI KECEPATAN · SKID!', '#dc2626', '#ffffff', '#facc15');
    }
    for (const sp of this.track.splitLines) {
      placeSign(sp.s, sp.proSide * 4.8, sp.label, 'JALUR CEPAT BERISIKO', '#0f172a', '#facc15', '#f97316');
    }

    // Pro Line Slalom Gates (paired orange/gold poles + glowing strip)
    const gatePoleGeo = new THREE.CylinderGeometry(0.06, 0.06, 2.2, 6);
    const gatePoleMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.4 });
    const gateFlagGeo = new THREE.BoxGeometry(0.42, 0.3, 0.04);
    const gateFlagMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
    const gateStripGeo = new THREE.PlaneGeometry(3.0, 1.2);
    gateStripGeo.rotateX(-Math.PI / 2);
    const gateStripMat = new THREE.MeshBasicMaterial({
      color: 0xf97316,
      transparent: true,
      opacity: 0.42,
      depthWrite: false,
    });
    for (const pg of this.track.proGates) {
      this.track.samplePose(pg.s, pg.lat, this.tmpSample);
      const gGrp = new THREE.Group();
      gGrp.position.copy(this.tmpSample.pos);
      gGrp.lookAt(this.tmpSample.pos.clone().add(this.tmpSample.tangent));
      for (const side of [-1, 1]) {
        const pole = new THREE.Mesh(gatePoleGeo, gatePoleMat);
        pole.position.set(side * pg.halfWidth, 1.1, 0);
        const flag = new THREE.Mesh(gateFlagGeo, gateFlagMat);
        flag.position.set(side * (pg.halfWidth - 0.2), 1.95, 0);
        gGrp.add(pole, flag);
      }
      const strip = new THREE.Mesh(gateStripGeo, gateStripMat);
      strip.position.set(0, 0.05, 0);
      gGrp.add(strip);
      this.group.add(gGrp);
    }

    // Outer Cliff Red-White Tape Posts along Sector 02–04 curves (post-to-post 3D connected)
    const postGeo = new THREE.CylinderGeometry(0.06, 0.06, 1.20, 5);
    const tapeGeo = new THREE.BoxGeometry(0.05, 0.14, 1);
    const postMats: THREE.Matrix4[] = [];
    const tapeMats: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();
    const stepS = 6.5;
    let prevSide = 0;
    let prevAnchor: THREE.Vector3 | null = null;

    for (let s = 120; s <= this.track.length - 120; s += stepS) {
      this.track.samplePose(s, 0, this.tmpSample);
      if (Math.abs(this.tmpSample.curvature) < 0.005) {
        prevSide = 0;
        prevAnchor = null;
        continue;
      }
      const side = this.tmpSample.curvature >= 0 ? 1 : -1;
      this.sampleTerrainPos(s, side * (this.tmpSample.halfWidth + 0.55), this.tmpSampleB);
      const groundY = this.tmpSampleB.pos.y;
      dummy.position.set(this.tmpSampleB.pos.x, groundY + 0.45, this.tmpSampleB.pos.z);
      dummy.rotation.set(0, Math.atan2(this.tmpSample.tangent.x, this.tmpSample.tangent.z), 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      postMats.push(dummy.matrix.clone());

      const anchor = new THREE.Vector3(this.tmpSampleB.pos.x, groundY + 0.92, this.tmpSampleB.pos.z);
      if (prevAnchor && prevSide === side) {
        const dist = prevAnchor.distanceTo(anchor);
        if (dist > 0.5 && dist <= 10.5) {
          dummy.position.copy(prevAnchor).add(anchor).multiplyScalar(0.5);
          dummy.scale.set(1, 1, dist);
          dummy.lookAt(anchor);
          dummy.updateMatrix();
          tapeMats.push(dummy.matrix.clone());
        }
      }
      prevSide = side;
      prevAnchor = anchor;
    }

    if (postMats.length > 0) {
      const postInst = new THREE.InstancedMesh(postGeo, postMat, postMats.length);
      postMats.forEach((m, idx) => postInst.setMatrixAt(idx, m));
      postInst.instanceMatrix.needsUpdate = true;
      postInst.computeBoundingSphere();
      if (postInst.boundingSphere) { postInst.boundingSphere.radius += 1.5; postInst.frustumCulled = true; }
      postInst.updateMatrix();
      postInst.matrixAutoUpdate = false;
      this.group.add(postInst);
    }
    if (tapeMats.length > 0) {
      const tapeInst = new THREE.InstancedMesh(tapeGeo, tapeRedMat, tapeMats.length);
      tapeMats.forEach((m, idx) => tapeInst.setMatrixAt(idx, m));
      tapeInst.instanceMatrix.needsUpdate = true;
      tapeInst.computeBoundingSphere();
      if (tapeInst.boundingSphere) { tapeInst.boundingSphere.radius += 1.5; tapeInst.frustumCulled = true; }
      tapeInst.updateMatrix();
      tapeInst.matrixAutoUpdate = false;
      this.group.add(tapeInst);
    }
  }

  private buildBuildingsAndLandmarks(): void {
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.92 });
    const placeBuilding = (relPath: string, s: number, lat: number, scale: number, radius: number): void => {
      this.sampleTerrainPos(s, lat, this.tmpSample);
      const bx = this.tmpSample.pos.x;
      const centerY = this.tmpSample.pos.y;
      const bz = this.tmpSample.pos.z;
      let minCornerY = centerY;
      for (const [ds, dl] of [
        [-4, 0],
        [4, 0],
        [0, -4],
        [0, 4],
      ] as const) {
        this.sampleTerrainPos(s + ds, lat + dl, this.tmpSampleB);
        minCornerY = Math.min(minCornerY, this.tmpSampleB.pos.y);
      }
      const by = Math.min(centerY, minCornerY + 0.4) - 0.15;
      this.placedBounds.push({ x: bx, z: bz, r: radius });

      this.track.samplePose(THREE.MathUtils.clamp(s, 0, this.track.length), 0, this.tmpSampleB, false);
      const yaw = Math.atan2(this.tmpSampleB.pos.x - bx, this.tmpSampleB.pos.z - bz);

      if (centerY - minCornerY > 0.35) {
        const plinthTop = by + 0.3;
        const plinthBot = minCornerY - 1.8;
        const plinthH = Math.max(1.2, plinthTop - plinthBot);
        const plinth = new THREE.Mesh(
          new THREE.BoxGeometry(radius * 1.15, plinthH, radius * 0.95),
          plinthMat
        );
        plinth.position.set(bx, (plinthTop + plinthBot) * 0.5, bz);
        plinth.rotation.y = yaw;
        plinth.receiveShadow = true;
        this.group.add(plinth);
      }

      void loadPolyAsset(relPath)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, scale);
          inst.group.position.set(bx, by, bz);
          inst.group.rotation.y = yaw;
          this.group.add(inst.group);
        })
        .catch(() => {});
    };

    // Start Basecamp Lodge (mountain-restaurant.glb) & Start Hut
    placeBuilding(POLY_BUILDINGS.mountainRestaurant, 10, -16, 1.0, 14);
    placeBuilding(POLY_BUILDINGS.mountainHut, 18, 12, 1.05, 6);
    // Sector 02 Checkpoint Hut, Sector 04 Ridge Hut, Sector 05 Finish Lodge
    placeBuilding(POLY_BUILDINGS.mountainHut, this.track.checkpoints[1] + 15, -11, 1.05, 6);
    placeBuilding(POLY_BUILDINGS.mountainHut, this.track.checkpoints[2] + 12, -10.5, 1.05, 6);
    placeBuilding(POLY_BUILDINGS.mountainRestaurant, this.track.length - 12, -18, 1.0, 14);
    placeBuilding(POLY_BUILDINGS.mountainHut, this.track.length - 24, 12.5, 1.05, 6);

    // Bike Racks & Benches at Basecamp Start & Finish
    for (const [s, lat] of [
      [14, -8.5],
      [this.track.length - 18, -9.5],
    ] as const) {
      this.sampleTerrainPos(s, lat, this.tmpSample);
      const rx = this.tmpSample.pos.x;
      const ry = this.tmpSample.pos.y - 0.02;
      const rz = this.tmpSample.pos.z;
      this.track.samplePose(s, 0, this.tmpSampleB, false);
      const yaw = Math.atan2(this.tmpSampleB.pos.x - rx, this.tmpSampleB.pos.z - rz);
      void loadPolyAsset(POLY_UTILITIES.bikeRack)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, 1.15);
          inst.group.position.set(rx, ry, rz);
          inst.group.rotation.y = yaw;
          this.group.add(inst.group);
        })
        .catch(() => {});
    }

    // Landmark Rock Arch straddling the trail in Sector 03 (s = 0.43 * length, grounded across slope)
    const archS = this.track.length * 0.43;
    this.sampleTerrainPos(archS, 0, this.tmpSample);
    const archPos = this.tmpSample.pos.clone();
    const archYaw = Math.atan2(this.tmpSample.tangent.x, this.tmpSample.tangent.z);
    let minLegY = archPos.y;
    for (const [ds, dl] of [
      [0, -5.0],
      [0, 5.0],
      [2.5, 0],
    ] as const) {
      this.sampleTerrainPos(archS + ds, dl, this.tmpSampleB);
      minLegY = Math.min(minLegY, this.tmpSampleB.pos.y);
    }
    this.placedBounds.push({ x: archPos.x, z: archPos.z, r: 8 });
    void loadPolyAsset(POLY_UTILITIES.rockArch)
      .then((tpl) => {
        const inst = instantiatePolyStatic(tpl, 1.25);
        inst.group.position.set(archPos.x, minLegY - 0.75, archPos.z);
        inst.group.rotation.y = archYaw;
        this.group.add(inst.group);
      })
      .catch(() => {});
  }

  private buildForestAndRocks(): void {
    const pines: PolyInstanceTransform[] = [];
    const bushes: PolyInstanceTransform[] = [];
    const amberRocks: PolyInstanceTransform[] = [];
    const stdRocks: PolyInstanceTransform[] = [];
    const fallenLogs: PolyInstanceTransform[] = [];

    let seed = 773219;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    // Instanced Stone Pines flanking the trail (dense along both hillsides, open on Windy Ridge right cliff)
    for (let i = 0; i < 440; i++) {
      const u = (i / 440) * 0.96 + 0.01;
      const side = i % 2 === 0 ? -1 : 1;
      if (side > 0 && u > 0.63 && u < 0.80 && rand() > 0.22) continue; // Keep Windy Ridge cliff open!
      const s = u * this.track.length;
      const maxSpan = side < 0 ? 32.5 : 42.5;
      const distLat = side * (7.5 + rand() * maxSpan);
      this.sampleTerrainPos(s, distLat, this.tmpSample);
      const tx = this.tmpSample.pos.x;
      const ty = this.tmpSample.pos.y - 0.15;
      const tz = this.tmpSample.pos.z;
      if (ty < -1.0 || !this.track.isClearOfTrack(tx, tz, 6.8) || !this.isClearOfPlaced(tx, tz, 4.0)) continue;

      const sc = 0.85 + rand() * 0.55;
      pines.push({ x: tx, y: ty, z: tz, rotY: rand() * Math.PI * 2, scale: sc });
    }

    // Tropical Bushes grounded at their own (s, lat) coordinates
    for (let i = 0; i < 220; i++) {
      const u = (i / 220) * 0.96 + 0.01;
      const side = i % 2 === 0 ? -1 : 1;
      const s = u * this.track.length;
      const bushLat = side * (6.2 + rand() * (side < 0 ? 18.0 : 22.0));
      this.sampleTerrainPos(s, bushLat, this.tmpSample);
      const bx = this.tmpSample.pos.x;
      const by = this.tmpSample.pos.y - 0.08;
      const bz = this.tmpSample.pos.z;
      if (by < -1.0 || !this.track.isClearOfTrack(bx, bz, 5.5) || !this.isClearOfPlaced(bx, bz, 2.5)) continue;
      bushes.push({ x: bx, y: by, z: bz, rotY: rand() * Math.PI * 2, scale: 0.85 + rand() * 0.45 });
    }

    // Rock Garden Obstacle Rocks + Trailside Amber Rocks
    for (const rk of this.track.rocks) {
      this.track.samplePose(rk.s, rk.lat, this.tmpSample);
      amberRocks.push({
        x: this.tmpSample.pos.x,
        y: this.tmpSample.pos.y - 0.12,
        z: this.tmpSample.pos.z,
        rotY: rand() * Math.PI * 2,
        scale: rk.radius * 1.15,
      });
    }
    for (let i = 0; i < 160; i++) {
      const s = (0.04 + (i / 160) * 0.92) * this.track.length;
      const side = i % 2 === 0 ? -1 : 1;
      this.sampleTerrainPos(s, side * (6.0 + rand() * 8.0), this.tmpSample);
      if (
        this.tmpSample.pos.y < -1.0 ||
        !this.track.isClearOfTrack(this.tmpSample.pos.x, this.tmpSample.pos.z, 5.2) ||
        !this.isClearOfPlaced(this.tmpSample.pos.x, this.tmpSample.pos.z, 2.5)
      ) {
        continue;
      }
      const target = i % 2 === 0 ? amberRocks : stdRocks;
      target.push({
        x: this.tmpSample.pos.x,
        y: this.tmpSample.pos.y - 0.08,
        z: this.tmpSample.pos.z,
        rotY: rand() * Math.PI * 2,
        scale: 0.9 + rand() * 0.9,
      });
    }

    // Fallen Logs using dead-tree.glb laid horizontally across trail
    for (const fl of this.track.fallenLogs) {
      this.track.samplePose(fl.s, fl.lat, this.tmpSample);
      const yaw = Math.atan2(this.tmpSample.tangent.x, this.tmpSample.tangent.z);
      const logMesh = new THREE.Mesh(
        new THREE.CylinderGeometry(0.32, 0.38, fl.halfWidth * 2, 8),
        new THREE.MeshStandardMaterial({ color: 0x5c3a1e, roughness: 0.9 })
      );
      logMesh.position.copy(this.tmpSample.pos);
      logMesh.position.y += 0.28;
      logMesh.rotation.set(0, yaw, Math.PI / 2 - this.tmpSample.bankAngle);
      this.group.add(logMesh);

      // Decorative dead-tree root beside log (clear of trail)
      this.sampleTerrainPos(fl.s, (fl.lat > 0 ? 1 : -1) * (this.tmpSample.halfWidth + 3.4), this.tmpSampleB);
      if (this.track.isClearOfTrack(this.tmpSampleB.pos.x, this.tmpSampleB.pos.z, 5.5)) {
        fallenLogs.push({ x: this.tmpSampleB.pos.x, y: this.tmpSampleB.pos.y - 0.1, z: this.tmpSampleB.pos.z, rotY: yaw, scale: 0.85 });
      }
    }

    buildInstancedPolyModel(POLY_TREES.stonePine, pines, this.group);
    buildInstancedPolyModel(POLY_TREES.bush, bushes, this.group);
    buildInstancedPolyModel(POLY_UTILITIES.amberRock, amberRocks, this.group);
    buildInstancedPolyModel(POLY_UTILITIES.rock, stdRocks, this.group);
    buildInstancedPolyModel(POLY_TREES.deadTree, fallenLogs, this.group);
  }

  private buildWindSocksAndPlanes(): void {
    // Wind Socks at Start, 3 Windy Ridge stations, and Finish Airstrip
    const sockSpots: Array<[number, number]> = [
      [18, -6.5],
      [this.track.length * 0.64, 5.6],
      [this.track.length * 0.70, 5.6],
      [this.track.length * 0.77, -5.6],
      [this.track.length - 18, 8.5],
    ];
    for (const [s, lat] of sockSpots) {
      this.sampleTerrainPos(s, lat, this.tmpSample);
      const sx = this.tmpSample.pos.x;
      let sy = this.tmpSample.pos.y;
      for (const [ds, dl] of [
        [-0.8, 0],
        [0.8, 0],
        [0, -0.8],
        [0, 0.8],
      ] as const) {
        this.sampleTerrainPos(s + ds, lat + dl, this.tmpSampleB);
        sy = Math.min(sy, this.tmpSampleB.pos.y);
      }
      sy -= 0.12;
      const sz = this.tmpSample.pos.z;
      void loadPolyAsset(POLY_UTILITIES.windSock)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, 0.82);
          inst.group.position.set(sx, sy, sz);
          this.group.add(inst.group);
          inst.group.traverse((obj) => {
            if (obj.name.toLowerCase().includes('swivel')) {
              this.windSwivels.push(obj);
            }
          });
        })
        .catch(() => {});
    }

    // 1. Flying Pioneer Plane across the valley below Sector 04
    void loadPolyAsset(POLY_VEHICLES.plane)
      .then((tpl) => {
        const inst = instantiatePolyStatic(tpl, 1.0);
        this.flyingPlane = inst.group;
        this.flyingPlane.traverse((obj) => {
          const n = obj.name.toLowerCase();
          if (n === 'prop_l') this.propL = obj;
          else if (n === 'prop_r') this.propR = obj;
        });
        this.group.add(this.flyingPlane);
      })
      .catch(() => {});

    // 2. Parked Pioneer Plane on dirt airstrip beside Finish Lodge
    this.sampleTerrainPos(this.track.length - 26, 20, this.tmpSample);
    const px = this.tmpSample.pos.x;
    const py = this.tmpSample.pos.y - 0.02;
    const pz = this.tmpSample.pos.z;
    this.placedBounds.push({ x: px, z: pz, r: 16 });
    buildInstancedPolyModel(
      POLY_UTILITIES.groundTileDirt,
      [{ x: px, y: py + 0.03, z: pz, rotY: -Math.PI * 0.35, scale: 1, scaleX: 5.5, scaleY: 6, scaleZ: 14 }],
      this.group
    );
    buildInstancedPolyModel(
      POLY_UTILITIES.groundTileGravel,
      [{ x: px, y: py + 0.036, z: pz, rotY: -Math.PI * 0.35, scale: 1, scaleX: 3.6, scaleY: 6, scaleZ: 12 }],
      this.group
    );
    void loadPolyAsset(POLY_VEHICLES.plane)
      .then((tpl) => {
        const inst = instantiatePolyStatic(tpl, 0.95);
        inst.group.position.set(px, py, pz);
        inst.group.rotation.y = -Math.PI * 0.35;
        this.group.add(inst.group);
      })
      .catch(() => {});
  }

  private sampleGroundedNpcY(s: number, lat: number): number {
    const probe: DownhillSample = {
      ...this.tmpSample,
      pos: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
    };
    let maxY = -Infinity;
    for (const [ds, dl] of [
      [0, 0],
      [-0.3, 0],
      [0.3, 0],
      [0, -0.25],
      [0, 0.25],
    ] as const) {
      this.sampleTerrainPos(s + ds, lat + dl, probe);
      if (probe.pos.y > maxY) maxY = probe.pos.y;
    }
    return maxY + 0.015;
  }

  private buildMountainNPCsAndPhotographers(): void {
    const crowdSpecs: Array<{ s: number; lat: number; clip: string; idx: number }> = [
      { s: 8, lat: -6.8, clip: 'wave', idx: 0 },
      { s: 14, lat: 6.4, clip: 'wave', idx: 1 },
      { s: 22, lat: -6.4, clip: 'talk', idx: 3 },
      { s: this.track.length * 0.12, lat: -6.4, clip: 'wave', idx: 2 },
      { s: this.track.length * 0.25, lat: 6.4, clip: 'wave', idx: 4 },
      { s: this.track.checkpoints[1] + 10, lat: -6.6, clip: 'wave', idx: 0 },
      { s: this.track.checkpoints[1] + 18, lat: 6.2, clip: 'talk', idx: 2 },
      { s: this.track.length * 0.55, lat: -6.3, clip: 'wave', idx: 3 },
      { s: this.track.checkpoints[2] + 8, lat: -6.4, clip: 'relaxed', idx: 1 },
      { s: this.track.length * 0.78, lat: 6.4, clip: 'wave', idx: 0 },
      { s: this.track.length - 16, lat: -7.0, clip: 'dance', idx: 3 },
      { s: this.track.length - 12, lat: -6.8, clip: 'wave', idx: 4 },
      { s: this.track.length - 14, lat: 6.8, clip: 'dance', idx: 0 },
      { s: this.track.length - 20, lat: 7.0, clip: 'eat', idx: 1 },
    ];

    for (const sp of crowdSpecs) {
      this.sampleTerrainPos(sp.s, sp.lat, this.tmpSample);
      this.track.samplePose(sp.s, 0, this.tmpSampleB, false);
      const cx = this.tmpSample.pos.x;
      const cy = this.sampleGroundedNpcY(sp.s, sp.lat);
      const cz = this.tmpSample.pos.z;
      const yaw = Math.atan2(this.tmpSampleB.pos.x - cx, this.tmpSampleB.pos.z - cz);
      const charPath = ALL_POLY_MOUNTAIN_CHARACTER_PATHS[sp.idx % ALL_POLY_MOUNTAIN_CHARACTER_PATHS.length];

      void loadPolyAsset(charPath)
        .then((tpl) => {
          const ch = instantiatePolyCharacter(tpl, sp.clip, 0.96, 1.0);
          ch.group.position.set(cx, cy, cz);
          ch.group.rotation.y = yaw;
          this.group.add(ch.group);
          this.polyActors.push({
            group: ch.group,
            mixer: ch.mixer,
            x: cx,
            z: cz,
            accum: Math.random() * 0.05,
          });
        })
        .catch(() => {});
    }

    // 2 Trail Photographers holding DSLR cameras (camper-man-3.glb via attachPolyPhotographer)
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    for (const ph of this.track.photographers) {
      const hw = this.track.getHalfWidthAt(ph.s);
      const phLat = ph.side * (hw + 1.5);
      this.sampleTerrainPos(ph.s, phLat, this.tmpSample);
      const phY = this.sampleGroundedNpcY(ph.s, phLat);
      this.track.samplePose(ph.s - 8, 0, this.tmpSampleB, false);
      const grp = new THREE.Group();
      grp.position.set(this.tmpSample.pos.x, phY, this.tmpSample.pos.z);
      grp.lookAt(this.tmpSampleB.pos.x, phY, this.tmpSampleB.pos.z);

      attachPolyPhotographer(grp, POLY_MOUNTAIN_CHARACTERS.camperMan3, 0.96);

      const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
      const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.13), darkMat);
      camBody.position.set(0, 1.43, 0.27);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.26, 10), darkMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, 1.42, 0.42);
      const flashMesh = new THREE.Mesh(new THREE.SphereGeometry(0.26, 8, 8), flashMat);
      flashMesh.position.set(0, 1.54, 0.46);
      flashMesh.visible = false;

      grp.add(camBody, lens, flashMesh);
      this.group.add(grp);
      ph.flashMesh = flashMesh;
    }
  }

  private buildWildlifeAndFallingRocks(): void {
    for (const w of this.track.wildlife) {
      const path =
        w.kind === 'pig'
          ? POLY_ANIMALS.pig
          : w.kind === 'dog'
            ? POLY_ANIMALS.dog
            : POLY_ANIMALS.chicken;
      const scale = w.kind === 'chicken' ? 1.15 : 0.95;
      void loadPolyAsset(path)
        .then((tpl) => {
          const ch = instantiatePolyCharacter(tpl, 'walk', scale, 1.0);
          this.group.add(ch.group);
          w.group = ch.group;
          w.mixer = ch.mixer;
        })
        .catch(() => {});
    }

    const boulderMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.9 });
    const boulderGeo = new THREE.DodecahedronGeometry(0.75, 0);
    for (const fr of this.track.fallingRocks) {
      const mesh = new THREE.Mesh(boulderGeo, boulderMat);
      mesh.visible = false;
      this.group.add(mesh);
      fr.mesh = mesh;
    }
  }

  spawnDust(pos: THREE.Vector3, colorHex = 0x9c7248, count = 4): void {
    for (let i = 0; i < count; i++) {
      const p = this.dustPool[this.dustCursor];
      this.dustCursor = (this.dustCursor + 1) % this.dustPool.length;
      p.mesh.position.set(
        pos.x + (Math.random() - 0.5) * 0.4,
        pos.y + 0.12,
        pos.z + (Math.random() - 0.5) * 0.4
      );
      (p.mesh.material as THREE.MeshBasicMaterial).color.setHex(colorHex);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.65;
      p.mesh.scale.setScalar(0.8 + Math.random() * 0.6);
      p.mesh.visible = true;
      p.vel.set((Math.random() - 0.5) * 2.2, 1.1 + Math.random() * 1.4, (Math.random() - 0.5) * 2.2);
      p.maxLife = 0.38 + Math.random() * 0.25;
      p.life = p.maxLife;
    }
  }

  getGarageAnchor(): { pos: THREE.Vector3; yaw: number; walkerPos: THREE.Vector3; walkerYaw: number } {
    this.track.samplePose(8, -2.5, this.tmpSample, false);
    const yaw = Math.atan2(this.tmpSample.tangent.x, this.tmpSample.tangent.z);
    this.track.samplePose(7.2, -1.95, this.tmpSampleB, false);
    const walkerPos = this.tmpSampleB.pos.clone();
    walkerPos.y = this.sampleGroundedNpcY(7.2, -1.95);
    const walkerYaw = Math.atan2(
      this.tmpSample.right.x * 0.92 + this.tmpSample.tangent.x * 0.38,
      this.tmpSample.right.z * 0.92 + this.tmpSample.tangent.z * 0.38
    );
    return { pos: this.tmpSample.pos.clone(), yaw, walkerPos, walkerYaw };
  }

  private buildNightTrailLanterns(): void {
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
    const poolTex = new THREE.CanvasTexture(cv);
    poolTex.needsUpdate = true;

    const samples: Array<{ s: number; side: -1 | 1 }> = [];
    const step = 32;
    let idx = 0;
    for (let s = 12; s <= this.track.length - 12; s += step) {
      samples.push({ s, side: idx % 2 === 0 ? -1 : 1 });
      idx++;
    }
    for (const cpS of this.track.checkpoints) {
      samples.push({ s: cpS, side: -1 }, { s: cpS, side: 1 });
    }

    const maxCount = samples.length;
    const poleGeo = new THREE.CylinderGeometry(0.05, 0.07, 1.8, 5);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.9 });
    const bulbGeo = new THREE.SphereGeometry(0.18, 6, 6);
    this.lanternBulbMat = new THREE.MeshBasicMaterial({ color: 0xffdf91 });
    const poolGeo = new THREE.PlaneGeometry(10.5, 10.5);
    poolGeo.rotateX(-Math.PI / 2);
    this.lanternPoolMat = new THREE.MeshBasicMaterial({
      color: 0xffdf9e,
      map: poolTex,
      transparent: true,
      opacity: 0.32,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });

    const poleInst = new THREE.InstancedMesh(poleGeo, poleMat, maxCount);
    this.lanternBulbsInst = new THREE.InstancedMesh(bulbGeo, this.lanternBulbMat, maxCount);
    this.lanternPoolsInst = new THREE.InstancedMesh(poolGeo, this.lanternPoolMat, maxCount);
    this.lanternBulbsInst.visible = false;
    this.lanternPoolsInst.visible = false;
    poleInst.frustumCulled = false;
    this.lanternBulbsInst.frustumCulled = false;
    this.lanternPoolsInst.frustumCulled = false;

    const dummy = new THREE.Object3D();
    dummy.rotation.order = 'YXZ';
    let count = 0;
    for (const item of samples) {
      this.track.samplePose(item.s, 0, this.tmpSample);
      const edgeLat = item.side * (this.tmpSample.halfWidth + 0.65);
      this.sampleTerrainPos(item.s, edgeLat, this.tmpSampleB);
      dummy.position.set(this.tmpSampleB.pos.x, this.tmpSampleB.pos.y + 0.72, this.tmpSampleB.pos.z);
      dummy.rotation.set(0, 0, 0);
      dummy.scale.set(1, 1, 1);
      dummy.updateMatrix();
      poleInst.setMatrixAt(count, dummy.matrix);

      dummy.position.set(this.tmpSampleB.pos.x, this.tmpSampleB.pos.y + 1.66, this.tmpSampleB.pos.z);
      dummy.updateMatrix();
      this.lanternBulbsInst.setMatrixAt(count, dummy.matrix);

      const poolLat = item.side * (this.tmpSample.halfWidth * 0.45);
      this.track.samplePose(item.s, poolLat, this.tmpSampleB);
      const yaw = Math.atan2(this.tmpSample.tangent.x, this.tmpSample.tangent.z);
      dummy.position.set(this.tmpSampleB.pos.x, this.tmpSampleB.pos.y + 0.08, this.tmpSampleB.pos.z);
      dummy.rotation.set(-Math.atan(this.tmpSample.slope), yaw, 0);
      dummy.updateMatrix();
      this.lanternPoolsInst.setMatrixAt(count, dummy.matrix);
      count++;
    }

    poleInst.count = count;
    this.lanternBulbsInst.count = count;
    this.lanternPoolsInst.count = count;
    poleInst.instanceMatrix.needsUpdate = true;
    this.lanternBulbsInst.instanceMatrix.needsUpdate = true;
    this.lanternPoolsInst.instanceMatrix.needsUpdate = true;
    for (const lInst of [poleInst, this.lanternBulbsInst, this.lanternPoolsInst]) {
      lInst.computeBoundingSphere();
      if (lInst.boundingSphere) { lInst.boundingSphere.radius += 1.5; lInst.frustumCulled = true; }
      lInst.updateMatrix();
      lInst.matrixAutoUpdate = false;
    }
    this.group.add(poleInst, this.lanternBulbsInst, this.lanternPoolsInst);
  }

  setAtmosphereLevels(nightLevel: number, eveningLevel: number): void {
    const nl = THREE.MathUtils.clamp(nightLevel, 0, 1);
    const el = THREE.MathUtils.clamp(eveningLevel, 0, 1);
    const glow = Math.max(nl, el * 0.35);
    if (this.lanternBulbsInst) {
      this.lanternBulbsInst.visible = glow > 0.02;
    }
    if (this.lanternPoolsInst) {
      this.lanternPoolsInst.visible = glow > 0.02;
    }
    if (this.lanternPoolMat) {
      this.lanternPoolMat.opacity = THREE.MathUtils.clamp(nl * 0.32 + el * 0.1, 0, 0.32);
    }
    if (this.lanternBulbMat) {
      const denom = Math.max(0.001, nl + el);
      this.lanternBulbMat.color.setHex(0xffbe6b).lerp(new THREE.Color(0xffe49e), nl / denom);
    }
  }

  setTimeOfDay(tod: TimeOfDay): void {
    this.setAtmosphereLevels(tod === 'malam' ? 1 : 0, tod === 'sore' ? 1 : 0);
  }

  applyAltitudeAtmosphere(
    elevation: number,
    _weatherMode: WeatherMode,
    _timeOfDay: TimeOfDay,
    scene: THREE.Scene,
    baseFogDensity?: number,
    nightLevel = 0
  ): void {
    if (!(scene.fog instanceof THREE.FogExp2)) return;
    const altFrac = THREE.MathUtils.clamp(elevation / 300, 0, 1);
    const base = baseFogDensity ?? scene.fog.density;
    scene.fog.density = base + altFrac * THREE.MathUtils.lerp(0.00028, 0.00014, nightLevel);
  }

  update(
    dt: number,
    elapsed: number,
    viewX: number,
    viewZ: number,
    cullDist: number,
    windDir: -1 | 1,
    windSpeedKmh: number,
    playerAirborne = false,
    cheerPulse = 0
  ): void {
    // 1. Animate Wind Socks
    const targetSwivel = windDir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5;
    const flutter = Math.sin(elapsed * (3.5 + windSpeedKmh * 0.15)) * 0.12;
    for (const sw of this.windSwivels) {
      sw.rotation.y = targetSwivel + flutter;
    }

    // 2. Animate Flying Pioneer Plane looping across valley below Sector 04
    this.planePhase += dt * 0.22;
    if (this.flyingPlane) {
      const px = -120 + Math.cos(this.planePhase) * 260;
      const pz = -1390 + Math.sin(this.planePhase) * 190;
      const py = 48 + Math.sin(this.planePhase * 2) * 8;
      const nextX = -120 + Math.cos(this.planePhase + 0.02) * 260;
      const nextZ = -1390 + Math.sin(this.planePhase + 0.02) * 190;
      this.flyingPlane.position.set(px, py, pz);
      this.flyingPlane.lookAt(nextX, py, nextZ);
      this.flyingPlane.rotateZ(-0.18);
      this.flyingPlanePos.set(px, py, pz);
      if (this.propL) this.propL.rotation.z += 38 * dt;
      if (this.propR) this.propR.rotation.z -= 38 * dt;
    }

    // 3. Render Trail Wildlife (movement/cooldowns ticked at 120Hz in DownhillSimulation)
    for (const w of this.track.wildlife) {
      if (w.group) {
        this.track.samplePose(w.s, w.lat, this.tmpSample);
        w.group.position.copy(this.tmpSample.pos);
        const target = this.tmpSample.pos.clone().addScaledVector(this.tmpSample.right, w.dir * 3);
        w.group.lookAt(target.x, this.tmpSample.pos.y, target.z);
        const dSq = (w.group.position.x - viewX) ** 2 + (w.group.position.z - viewZ) ** 2;
        w.group.visible = dSq <= cullDist * cullDist;
        if (w.group.visible && w.mixer) w.mixer.update(dt);
      }
    }

    // 4. Render Rolling Falling Rocks (movement/cooldowns ticked at 120Hz in DownhillSimulation)
    for (const fr of this.track.fallingRocks) {
      if (fr.active && fr.mesh) {
        this.track.samplePose(fr.s, fr.lat, this.tmpSample);
        fr.mesh.position.copy(this.tmpSample.pos);
        fr.mesh.position.y += 0.55;
        fr.mesh.rotation.z -= fr.dir * 7 * dt;
        fr.mesh.visible = true;
      } else if (fr.mesh) {
        fr.mesh.visible = false;
      }
    }

    // 5. Animate Photographers flash (keep cosmetic cooldown independent of simulation ph.cooldown)
    for (let i = 0; i < this.track.photographers.length; i++) {
      const ph = this.track.photographers[i];
      const prevCosmetic = this.photoCosmeticCooldowns[i] ?? 0;
      const nextCosmetic = prevCosmetic > 0 ? Math.max(0, prevCosmetic - dt) : 0;
      this.photoCosmeticCooldowns[i] = nextCosmetic;
      if (playerAirborne && nextCosmetic <= 0) {
        this.track.samplePose(ph.s, 0, this.tmpSample);
        if ((this.tmpSample.pos.x - viewX) ** 2 + (this.tmpSample.pos.z - viewZ) ** 2 < 900) {
          this.photoCosmeticCooldowns[i] = 3.5;
          ph.flashTimer = 0.14;
        }
      }
      if (ph.flashTimer > 0) {
        ph.flashTimer = Math.max(0, ph.flashTimer - dt);
        if (ph.flashMesh) ph.flashMesh.visible = ph.flashTimer > 0;
      }
    }

    // 6. Distance-culled NPC animations
    const cullSq = cullDist * cullDist;
    const midSq = 45 * 45;
    const animMult = playerAirborne || cheerPulse > 0 ? 1.8 : 1.0;
    for (const a of this.polyActors) {
      const dSq = (a.x - viewX) ** 2 + (a.z - viewZ) ** 2;
      if (dSq > cullSq) {
        a.group.visible = false;
        continue;
      }
      a.group.visible = true;
      if (dSq > midSq) {
        a.accum += dt * animMult;
        if (a.accum >= 0.05) {
          a.mixer.update(a.accum);
          a.accum = 0;
        }
      } else {
        a.mixer.update(dt * animMult);
      }
    }

    // 7. Update Dust Particles
    for (const p of this.dustPool) {
      if (p.life <= 0) continue;
      p.life -= dt;
      if (p.life <= 0) {
        p.mesh.visible = false;
        continue;
      }
      p.mesh.position.addScaledVector(p.vel, dt);
      p.vel.y -= 3.5 * dt;
      const ratio = p.life / p.maxLife;
      p.mesh.scale.setScalar(0.9 + (1 - ratio) * 1.1);
      (p.mesh.material as THREE.MeshBasicMaterial).opacity = 0.65 * ratio;
    }
  }

  reset(): void {
    for (const pg of this.track.proGates) {
      pg.cleared = false;
    }
    for (const fl of this.track.fallenLogs) {
      fl.hitCooldown = 0;
      fl.clearCooldown = 0;
    }
    for (const rk of this.track.rocks) {
      rk.hitCooldown = 0;
      rk.clearCooldown = 0;
    }
    for (const fr of this.track.fallingRocks) {
      fr.active = false;
      fr.progress = 0;
      fr.cooldown = 0;
      fr.lat = fr.startLat;
      if (fr.mesh) fr.mesh.visible = false;
    }
    for (const w of this.track.wildlife) {
      w.hitCooldown = 0;
      w.clearCooldown = 0;
    }
    for (const ph of this.track.photographers) {
      ph.cooldown = 0;
      ph.flashTimer = 0;
      if (ph.flashMesh) ph.flashMesh.visible = false;
    }
    this.photoCosmeticCooldowns.length = 0;
    for (const p of this.dustPool) {
      p.life = 0;
      p.mesh.visible = false;
    }
  }
}
