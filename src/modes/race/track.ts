import * as THREE from 'three';
import { buildInstancedPolyModel, instantiatePolyStatic, loadPolyAsset, POLY_UTILITIES, PolyInstanceTransform } from '../../assets/polyMollyAssets';
import { createBoostPadMaterial, createRoadMaterial, createSidewalkMaterial } from '../../assets/shaders';
import { BoostPad, DistrictInfo, RacerState, RoadHazard, SpeedBump, TrackSample, TrackShortcut } from '../../core/types';

export const ROAD_HALF_WIDTH = 9.0;

export interface SidewalkObstacle {
  s: number;
  lat: number;
  halfS: number;
  halfLat: number;
  cooldown: number;
}

const SHORTCUT_SPECS = [
  { id: 0, name: 'Gang Harapan', rIn: 0.65, rOut: 0.79 },
  { id: 1, name: 'Gang Warung', rIn: 0.835, rOut: 0.96 },
];

export const DISTRICTS: DistrictInfo[] = [
  { id: 0, label: '01  /  JL. AHMAD YANI BEKASI', title: 'Jl. Ahmad Yani Bekasi', startRatio: 0.0 },
  { id: 1, label: '02  /  FLYOVER SUMMARECON', title: 'Flyover Summarecon', startRatio: 0.33 },
  { id: 2, label: '03  /  HARAPAN INDAH · NGOPI', title: 'Harapan Indah, Ngopi', startRatio: 0.64 },
];

export class CityTrack {
  readonly curve: THREE.CatmullRomCurve3;
  readonly length: number;
  readonly boostPads: BoostPad[] = [];
  readonly hazards: RoadHazard[] = [];
  readonly speedBumps: SpeedBump[] = [];
  readonly shortcuts: TrackShortcut[] = [];
  readonly waterStations: Array<{ s: number; lat: number; cooldown: number }> = [];
  readonly sidewalkObstacles: SidewalkObstacle[] = [];
  readonly komS: number;
  readonly minimapPoints: Array<[number, number]> = [];
  readonly boostMat: THREE.ShaderMaterial;
  readonly roadMat: THREE.ShaderMaterial;
  readonly sidewalkMat: THREE.ShaderMaterial;
  private readonly shortcutClearPts: THREE.Vector3[] = [];

  private readonly minX: number;
  private readonly maxX: number;
  private readonly minZ: number;
  private readonly maxZ: number;
  private readonly worldUp = new THREE.Vector3(0, 1, 0);

  constructor(scene: THREE.Object3D) {
    // Closed ~2.0km urban criterium circuit with smooth, wide sweeping corners
    const controlPts = [
      new THREE.Vector3(0, 0, 220),        // Start/Finish straight (Jl. Ahmad Yani)
      new THREE.Vector3(0, 0, 0),
      new THREE.Vector3(30, 0.1, -205),
      new THREE.Vector3(195, 3.2, -320),   // Gentle ascent to Flyover Summarecon
      new THREE.Vector3(395, 14.5, -235),  // Flyover crest
      new THREE.Vector3(465, 7.5, -15),    // Fast sweeping descent
      new THREE.Vector3(410, 0.5, 205),    // Harapan Indah boulevard
      new THREE.Vector3(310, 0.05, 385),   // Wide sweeping right-hander
      new THREE.Vector3(150, 0, 460),      // Flowing return curve
      new THREE.Vector3(25, 0, 395),       // Final sweeper onto finish straight
    ];

    this.curve = new THREE.CatmullRomCurve3(controlPts, true, 'catmullrom', 0.5);
    this.length = this.curve.getLength();
    this.boostMat = createBoostPadMaterial();
    this.roadMat = createRoadMaterial(this.length);
    this.sidewalkMat = createSidewalkMaterial();

    let peakY = -Infinity;
    let peakS = this.length * 0.36;
    for (let i = 0; i < 240; i++) {
      const u = i / 240;
      const pt = this.curve.getPointAt(u);
      if (pt.y > peakY) {
        peakY = pt.y;
        peakS = u * this.length;
      }
    }
    this.komS = peakS;

    // Compute minimap bounds
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;
    const mapSamples = 96;
    const rawPts: THREE.Vector3[] = [];
    for (let i = 0; i < mapSamples; i++) {
      const p = this.curve.getPointAt(i / mapSamples);
      rawPts.push(p);
      if (p.x < minX) minX = p.x;
      if (p.x > maxX) maxX = p.x;
      if (p.z < minZ) minZ = p.z;
      if (p.z > maxZ) maxZ = p.z;
    }
    this.minX = minX - 24;
    this.maxX = maxX + 24;
    this.minZ = minZ - 24;
    this.maxZ = maxZ + 24;

    for (const p of rawPts) {
      this.minimapPoints.push(this.worldToMinimap(p));
    }
    this.minimapPoints.push(this.minimapPoints[0]);

    this.buildRoadGeometry(scene);
    this.buildGantries(scene);
    this.buildKomArch(scene);
    this.buildWaterStations(scene);
    this.buildBoostPads(scene);
    this.buildHazards(scene);
    this.buildSpeedBumps(scene);
    this.buildShortcuts(scene);
  }

  worldToMinimap(pos: THREE.Vector3): [number, number] {
    const spanX = this.maxX - this.minX;
    const spanZ = this.maxZ - this.minZ;
    const span = Math.max(spanX, spanZ);
    const padX = (span - spanX) * 0.5;
    const padZ = (span - spanZ) * 0.5;
    const nx = ((pos.x - this.minX + padX) / span) * 88 + 6;
    const ny = ((pos.z - this.minZ + padZ) / span) * 88 + 6;
    return [nx, ny];
  }

  sampleTrack(s: number, out: TrackSample): void {
    const wrapped = ((s % this.length) + this.length) % this.length;
    const u = wrapped / this.length;
    this.curve.getPointAt(u, out.pos);
    this.curve.getTangentAt(u, out.tangent).normalize();
    out.slope = out.tangent.y;
    out.right.crossVectors(out.tangent, this.worldUp).normalize();
    out.up.crossVectors(out.right, out.tangent).normalize();
  }

  sampleShortcut(shortcutId: number, scS: number, out: TrackSample): void {
    const sc = this.shortcuts[shortcutId];
    if (!sc) {
      this.sampleTrack(0, out);
      return;
    }
    const u = THREE.MathUtils.clamp(scS / sc.length, 0, 1);
    sc.curve.getPointAt(u, out.pos);
    sc.curve.getTangentAt(u, out.tangent).normalize();
    out.slope = out.tangent.y;
    out.right.crossVectors(out.tangent, this.worldUp).normalize();
    out.up.crossVectors(out.right, out.tangent).normalize();
  }

  sampleRacerPose(racer: RacerState, out: TrackSample): void {
    if (racer.shortcutId >= 0) {
      this.sampleShortcut(racer.shortcutId, racer.shortcutS, out);
    } else {
      this.sampleTrack(racer.totalS, out);
    }
  }

  getRacerLat(racer: RacerState): number {
    return racer.shortcutId >= 0 ? racer.shortcutLat : racer.lat;
  }

  isOnShortcutMouth(s: number): boolean {
    const wrapped = ((s % this.length) + this.length) % this.length;
    for (const sp of SHORTCUT_SPECS) {
      let dIn = wrapped - sp.rIn * this.length;
      if (dIn > this.length * 0.5) dIn -= this.length;
      if (dIn < -this.length * 0.5) dIn += this.length;
      if (dIn >= -3.5 && dIn <= 7.5) return true;

      let dOut = wrapped - sp.rOut * this.length;
      if (dOut > this.length * 0.5) dOut -= this.length;
      if (dOut < -this.length * 0.5) dOut += this.length;
      if (dOut >= -7.5 && dOut <= 3.5) return true;
    }
    return false;
  }

  isClearOfShortcuts(x: number, z: number, extraRadius = 0): boolean {
    const minR = 6.5 + extraRadius;
    const minSq = minR * minR;
    for (const p of this.shortcutClearPts) {
      const dx = x - p.x;
      const dz = z - p.z;
      if (dx * dx + dz * dz < minSq) return false;
    }
    return true;
  }

  getDistrict(s: number): DistrictInfo {
    const wrapped = ((s % this.length) + this.length) % this.length;
    const ratio = wrapped / this.length;
    let active = DISTRICTS[0];
    for (const d of DISTRICTS) {
      if (ratio >= d.startRatio) active = d;
    }
    return active;
  }

  private buildRoadGeometry(scene: THREE.Object3D): void {
    const segs = 500;
    const sample: TrackSample = {
      pos: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      slope: 0,
    };

    const roadVerts: number[] = [];
    const roadUvs: number[] = [];
    const roadIndices: number[] = [];

    const deckVerts: number[] = [];
    const deckIndices: number[] = [];

    const walkVerts: number[] = [];
    const walkUvs: number[] = [];
    const walkIndices: number[] = [];
    const isStreetLevel: boolean[] = [];

    const parapetVerts: number[] = [];
    const parapetIndices: number[] = [];

    const pillarPositions: THREE.Vector3[] = [];

    for (let i = 0; i <= segs; i++) {
      const s = (i / segs) * this.length;
      this.sampleTrack(s, sample);

      const lx = sample.pos.x - sample.right.x * ROAD_HALF_WIDTH;
      const ly = sample.pos.y + 0.08;
      const lz = sample.pos.z - sample.right.z * ROAD_HALF_WIDTH;

      const rx = sample.pos.x + sample.right.x * ROAD_HALF_WIDTH;
      const ry = sample.pos.y + 0.08;
      const rz = sample.pos.z + sample.right.z * ROAD_HALF_WIDTH;

      roadVerts.push(lx, ly, lz, rx, ry, rz);
      roadUvs.push(0, s, 1, s);

      const street = sample.pos.y < 1.5;
      isStreetLevel.push(street);

      // Elevated bridge underside
      const blx = sample.pos.x - sample.right.x * (ROAD_HALF_WIDTH + 0.6);
      const blz = sample.pos.z - sample.right.z * (ROAD_HALF_WIDTH + 0.6);
      const brx = sample.pos.x + sample.right.x * (ROAD_HALF_WIDTH + 0.6);
      const brz = sample.pos.z + sample.right.z * (ROAD_HALF_WIDTH + 0.6);
      deckVerts.push(blx, ly - 0.85, blz, brx, ry - 0.85, brz);

      // Boxed Sidewalks (Trotoar: ±9.0m to ±13.0m) with inner curb face & grounded outer skirt
      const swIn = ROAD_HALF_WIDTH;
      const swOut = ROAD_HALF_WIDTH + 4.0;
      const swTop = ly + 0.22;
      const swSkirt = ly - 0.55;

      // 8 vertices per ring: Left [baseIn, topIn, topOut, skirtOut], Right [baseIn, topIn, topOut, skirtOut]
      walkVerts.push(
        lx, ly, lz,
        sample.pos.x - sample.right.x * swIn, swTop, sample.pos.z - sample.right.z * swIn,
        sample.pos.x - sample.right.x * swOut, swTop, sample.pos.z - sample.right.z * swOut,
        sample.pos.x - sample.right.x * swOut, swSkirt, sample.pos.z - sample.right.z * swOut,
        rx, ry, rz,
        sample.pos.x + sample.right.x * swIn, swTop, sample.pos.z + sample.right.z * swIn,
        sample.pos.x + sample.right.x * swOut, swTop, sample.pos.z + sample.right.z * swOut,
        sample.pos.x + sample.right.x * swOut, swSkirt, sample.pos.z + sample.right.z * swOut
      );
      walkUvs.push(
        0, s, 0.08, s, 1, s, 1, s,
        0, s, 0.08, s, 1, s, 1, s
      );

      // Flyover concrete guardrails (±9.0m .. ±9.65m, +0.95m)
      const pTop = ly + 0.95;
      parapetVerts.push(
        lx, ly, lz,
        lx, pTop, lz,
        blx, pTop, blz,
        blx, ly - 0.3, blz,
        rx, ry, rz,
        rx, pTop, rz,
        brx, pTop, brz,
        brx, ry - 0.3, brz
      );

      if (i % 14 === 0 && sample.pos.y > 2.2) {
        pillarPositions.push(sample.pos.clone());
      }

      if (i < segs) {
        const a = i * 2;
        const b = a + 1;
        const c = a + 2;
        const d = a + 3;
        // Upward-facing winding: (a=left_i, b=right_i, c=left_{i+1}, d=right_{i+1})
        roadIndices.push(a, b, c, b, d, c);
        deckIndices.push(a, c, b, b, c, d);
      }
    }

    // Emit sidewalk quads only on clean street-level segments, and parapets on flyover segments
    const isShortcutMouth = (segIdx: number): boolean => {
      return this.isOnShortcutMouth(((segIdx + 0.5) / segs) * this.length);
    };

    const emitRight = (idx: number): boolean =>
      isStreetLevel[idx] && isStreetLevel[idx + 1] && !isShortcutMouth(idx);

    for (let i = 0; i < segs; i++) {
      const base = i * 8;
      const next = (i + 1) * 8;
      if (isStreetLevel[i] && isStreetLevel[i + 1]) {
        // Left sidewalk: curb face (0->1), top (1->2), outer skirt (2->3)
        walkIndices.push(
          base + 0, next + 0, base + 1, next + 0, next + 1, base + 1,
          base + 1, next + 1, base + 2, next + 1, next + 2, base + 2,
          base + 2, next + 2, base + 3, next + 2, next + 3, base + 3
        );
        // Right sidewalk: leave clean driveway openings at Jalan Tikus entrances/exits + vertical end-caps
        if (emitRight(i)) {
          walkIndices.push(
            base + 4, base + 5, next + 4, next + 4, base + 5, next + 5,
            base + 5, base + 6, next + 5, next + 5, base + 6, next + 6,
            base + 6, base + 7, next + 6, next + 6, base + 7, next + 7
          );
          if (!emitRight((i - 1 + segs) % segs)) {
            walkIndices.push(base + 4, base + 5, base + 6, base + 4, base + 6, base + 7);
          }
          if (!emitRight((i + 1) % segs)) {
            walkIndices.push(next + 4, next + 6, next + 5, next + 4, next + 7, next + 6);
          }
        }
      } else {
        // Flyover concrete guardrails
        parapetIndices.push(
          base + 0, next + 0, base + 1, next + 0, next + 1, base + 1,
          base + 1, next + 1, base + 2, next + 1, next + 2, base + 2,
          base + 2, next + 2, base + 3, next + 2, next + 3, base + 3,
          base + 4, base + 5, next + 4, next + 4, base + 5, next + 5,
          base + 5, base + 6, next + 5, next + 5, base + 6, next + 6,
          base + 6, base + 7, next + 6, next + 6, base + 7, next + 7
        );
      }
    }

    const roadGeo = new THREE.BufferGeometry();
    roadGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadVerts, 3));
    roadGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
    roadGeo.setIndex(roadIndices);
    roadGeo.computeVertexNormals();
    const roadMesh = new THREE.Mesh(roadGeo, this.roadMat);
    scene.add(roadMesh);

    const curbMat = new THREE.MeshStandardMaterial({
      color: 0x9aa3ae,
      roughness: 0.78,
      metalness: 0.08,
      side: THREE.DoubleSide,
    });

    const walkGeo = new THREE.BufferGeometry();
    walkGeo.setAttribute('position', new THREE.Float32BufferAttribute(walkVerts, 3));
    walkGeo.setAttribute('uv', new THREE.Float32BufferAttribute(walkUvs, 2));
    walkGeo.setIndex(walkIndices);
    walkGeo.computeVertexNormals();
    scene.add(new THREE.Mesh(walkGeo, this.sidewalkMat));

    const parapetGeo = new THREE.BufferGeometry();
    parapetGeo.setAttribute('position', new THREE.Float32BufferAttribute(parapetVerts, 3));
    parapetGeo.setIndex(parapetIndices);
    parapetGeo.computeVertexNormals();
    scene.add(new THREE.Mesh(parapetGeo, curbMat));

    const deckGeo = new THREE.BufferGeometry();
    deckGeo.setAttribute('position', new THREE.Float32BufferAttribute(deckVerts, 3));
    deckGeo.setIndex(deckIndices);
    deckGeo.computeVertexNormals();
    scene.add(new THREE.Mesh(deckGeo, curbMat));

    // Flyover concrete support pillars
    if (pillarPositions.length > 0) {
      const pGeo = new THREE.CylinderGeometry(1.1, 1.35, 1, 8);
      const pInst = new THREE.InstancedMesh(pGeo, curbMat, pillarPositions.length);
      const dummy = new THREE.Object3D();
      pillarPositions.forEach((p, idx) => {
        dummy.position.set(p.x, p.y * 0.5 - 0.3, p.z);
        dummy.scale.set(1, p.y + 0.6, 1);
        dummy.updateMatrix();
        pInst.setMatrixAt(idx, dummy.matrix);
      });
      pInst.instanceMatrix.needsUpdate = true;
      scene.add(pInst);
    }

    this.buildRoadPolyDetails(scene);
  }

  private buildRoadPolyDetails(scene: THREE.Object3D): void {
    const sample: TrackSample = {
      pos: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      slope: 0,
    };

    const laneLineTransforms: PolyInstanceTransform[] = [];
    for (let s = 10; s < this.length - 10; s += 9.0) {
      if ((s + 16) % 360 < 7) continue;
      this.sampleTrack(s, sample);
      const yaw = Math.atan2(sample.tangent.x, sample.tangent.z);
      const pitch = -Math.asin(THREE.MathUtils.clamp(sample.tangent.y, -0.5, 0.5));
      for (const lat of [0.0, 4.32]) {
        laneLineTransforms.push({
          x: sample.pos.x + sample.right.x * lat,
          y: sample.pos.y + 0.088,
          z: sample.pos.z + sample.right.z * lat,
          rotX: pitch,
          rotY: yaw,
          scale: 1,
          scaleX: 0.65,
          scaleY: 0.55,
          scaleZ: 0.55,
        });
      }
    }
    buildInstancedPolyModel(POLY_UTILITIES.groundMarkingLine, laneLineTransforms, scene);

    const crosswalkTransforms: PolyInstanceTransform[] = [];
    for (let s = 344; s < this.length - 30; s += 360) {
      this.sampleTrack(s, sample);
      if (sample.pos.y >= 1.2) continue;
      const yaw = Math.atan2(sample.tangent.x, sample.tangent.z);
      for (let i = 0; i < 16; i++) {
        const lat = -7.5 + i * 1.0;
        crosswalkTransforms.push({
          x: sample.pos.x + sample.right.x * lat,
          y: sample.pos.y + 0.085,
          z: sample.pos.z + sample.right.z * lat,
          rotY: yaw,
          scale: 1,
          scaleZ: 0.95,
        });
      }
    }
    buildInstancedPolyModel(POLY_UTILITIES.crosswalk, crosswalkTransforms, scene);

    const bikeArrowTransforms: PolyInstanceTransform[] = [];
    for (let s = 20; s < this.length - 20; s += 28) {
      if ((s + 16) % 360 < 8) continue;
      this.sampleTrack(s, sample);
      const yaw = Math.atan2(sample.tangent.x, sample.tangent.z);
      const pitch = -Math.asin(THREE.MathUtils.clamp(sample.tangent.y, -0.5, 0.5));
      const lat = -6.57;
      bikeArrowTransforms.push({
        x: sample.pos.x + sample.right.x * lat,
        y: sample.pos.y + 0.088,
        z: sample.pos.z + sample.right.z * lat,
        rotX: pitch,
        rotY: yaw,
        scale: 1,
        scaleX: 0.82,
        scaleY: 1,
        scaleZ: 0.92,
      });
    }
    buildInstancedPolyModel(POLY_UTILITIES.groundMarkingArrow, bikeArrowTransforms, scene);

    const drainCoverTransforms: PolyInstanceTransform[] = [];
    for (let s = 24; s < this.length - 24; s += 48) {
      this.sampleTrack(s, sample);
      if (sample.pos.y >= 1.2) continue;
      const yaw = Math.atan2(sample.tangent.x, sample.tangent.z);
      drainCoverTransforms.push({
        x: sample.pos.x - sample.right.x * 8.35,
        y: sample.pos.y + 0.086,
        z: sample.pos.z - sample.right.z * 8.35,
        rotY: yaw,
        scale: 0.95,
      });
      if (!this.isOnShortcutMouth(s)) {
        drainCoverTransforms.push({
          x: sample.pos.x + sample.right.x * 8.35,
          y: sample.pos.y + 0.086,
          z: sample.pos.z + sample.right.z * 8.35,
          rotY: yaw,
          scale: 0.95,
        });
      }
    }
    buildInstancedPolyModel(POLY_UTILITIES.drainCover, drainCoverTransforms, scene);

    const pavingTileTransforms: PolyInstanceTransform[] = [];
    for (let s = 2; s < this.length - 2; s += 3.6) {
      this.sampleTrack(s, sample);
      if (sample.pos.y >= 1.2) continue;
      const yaw = Math.atan2(sample.tangent.x, sample.tangent.z);
      const pitch = -Math.asin(THREE.MathUtils.clamp(sample.tangent.y, -0.5, 0.5));
      pavingTileTransforms.push({
        x: sample.pos.x - sample.right.x * 11.35,
        y: sample.pos.y + 0.302,
        z: sample.pos.z - sample.right.z * 11.35,
        rotX: pitch,
        rotY: yaw,
        scale: 1,
        scaleX: 1.55,
        scaleY: 1,
        scaleZ: 1.8,
      });
      if (!this.isOnShortcutMouth(s)) {
        pavingTileTransforms.push({
          x: sample.pos.x + sample.right.x * 11.35,
          y: sample.pos.y + 0.302,
          z: sample.pos.z + sample.right.z * 11.35,
          rotX: pitch,
          rotY: yaw,
          scale: 1,
          scaleX: 1.55,
          scaleY: 1,
          scaleZ: 1.8,
        });
      }
    }
    buildInstancedPolyModel(POLY_UTILITIES.pavingTile, pavingTileTransforms, scene);
  }

  private buildGantries(scene: THREE.Object3D): void {
    const sample: TrackSample = {
      pos: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      slope: 0,
    };

    const poleGeo = new THREE.BoxGeometry(0.65, 8.6, 0.65);
    const barGeo = new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 2.2, 1.1, 0.9);
    const frameMat = new THREE.MeshStandardMaterial({
      color: 0xe8edf2,
      roughness: 0.35,
      metalness: 0.25,
    });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xd92b2b, roughness: 0.5 });
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8f9fa, roughness: 0.5 });

    const gantryRatios = [0, 0.33, 0.64];
    const colors = [0xc83e37, 0xff6b3d, 0x16a34a];
    const rippSigns: Array<{ main: string; next: string; badge: string }> = [
      { main: 'JL. AHMAD YANI  ↑', next: 'FLYOVER SUMMARECON  ↗', badge: 'BEKASI 01' },
      { main: 'FLYOVER SUMMARECON  ↑', next: 'HARAPAN INDAH  ↗', badge: 'BEKASI 02' },
      { main: 'HARAPAN INDAH · NGOPI  ↑', next: 'FINIS AHMAD YANI  →', badge: 'BEKASI 03' },
    ];

    const createHighwaySignMat = (spec: { main: string; next: string; badge: string }): THREE.MeshStandardMaterial => {
      const cv = document.createElement('canvas');
      cv.width = 768;
      cv.height = 160;
      const ctx = cv.getContext('2d')!;
      ctx.fillStyle = '#0b6e4f';
      ctx.fillRect(0, 0, 768, 160);
      ctx.strokeStyle = '#ffffff';
      ctx.lineWidth = 6;
      ctx.strokeRect(8, 8, 752, 144);

      // Yellow Indonesian route shield badge
      ctx.fillStyle = '#facc15';
      ctx.fillRect(24, 24, 136, 42);
      ctx.fillStyle = '#111827';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(spec.badge, 92, 46);

      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 34px sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText(spec.main, 182, 54);
      ctx.fillStyle = '#d1fae5';
      ctx.font = 'bold 26px sans-serif';
      ctx.fillText(spec.next, 182, 112);

      const tex = new THREE.CanvasTexture(cv);
      tex.colorSpace = THREE.SRGBColorSpace;
      return new THREE.MeshStandardMaterial({ map: tex, roughness: 0.78, metalness: 0.04 });
    };

    gantryRatios.forEach((r, idx) => {
      this.sampleTrack(r * this.length, sample);
      const group = new THREE.Group();
      group.position.copy(sample.pos);
      const lookPos = sample.pos.clone().add(sample.tangent);
      group.lookAt(lookPos);

      if (idx === 0) {
        // Start/Finish line gantry uses PolyMolly start-and-finish.glb
        void loadPolyAsset(POLY_UTILITIES.startAndFinish)
          .then((tpl) => {
            const inst = instantiatePolyStatic(tpl, 1);
            inst.group.scale.set(1.42, 1.15, 1.15);
            inst.group.rotation.y = Math.PI;
            group.add(inst.group);
          })
          .catch(() => {});

        const signBack = new THREE.Mesh(new THREE.BoxGeometry(11.8, 2.5, 0.16), frameMat);
        signBack.position.set(0, 9.75, 0);
        const signFace = new THREE.Mesh(
          new THREE.PlaneGeometry(11.5, 2.35),
          createHighwaySignMat(rippSigns[idx])
        );
        signFace.position.set(0, 9.75, -0.1);
        signFace.rotation.y = Math.PI;
        group.add(signBack, signFace);
        this.sidewalkObstacles.push(
          { s: 0, lat: -10.5, halfS: 0.9, halfLat: 1.5, cooldown: 0 },
          { s: 0, lat: 10.5, halfS: 0.9, halfLat: 1.5, cooldown: 0 }
        );
      } else {
        this.sidewalkObstacles.push(
          { s: r * this.length, lat: -(ROAD_HALF_WIDTH + 0.6), halfS: 0.55, halfLat: 0.55, cooldown: 0 },
          { s: r * this.length, lat: ROAD_HALF_WIDTH + 0.6, halfS: 0.55, halfLat: 0.55, cooldown: 0 }
        );
        const leftP = new THREE.Mesh(poleGeo, frameMat);
        leftP.position.set(-ROAD_HALF_WIDTH - 0.6, 3.9, 0);
        const rightP = new THREE.Mesh(poleGeo, frameMat);
        rightP.position.set(ROAD_HALF_WIDTH + 0.6, 3.9, 0);
        const bar = new THREE.Mesh(barGeo, frameMat);
        bar.position.set(0, 8.2, 0);

        const stripMat = new THREE.MeshBasicMaterial({ color: colors[idx] });
        const strip = new THREE.Mesh(
          new THREE.BoxGeometry(ROAD_HALF_WIDTH * 1.9, 0.36, 1.05),
          stripMat
        );
        strip.position.set(0, 7.95, 0);

        // Green Indonesian Highway Overhead Signboard facing oncoming cyclists (-Z)
        const signBack = new THREE.Mesh(new THREE.BoxGeometry(11.8, 2.5, 0.16), frameMat);
        signBack.position.set(0, 9.95, 0);
        const signFace = new THREE.Mesh(
          new THREE.PlaneGeometry(11.5, 2.35),
          createHighwaySignMat(rippSigns[idx])
        );
        signFace.position.set(0, 9.95, -0.1);
        signFace.rotation.y = Math.PI;

        // Merah Putih pennants attached directly to gantry poles via steel brackets
        for (const side of [-1, 1]) {
          const bracket = new THREE.Mesh(new THREE.BoxGeometry(0.45, 0.1, 0.1), frameMat);
          bracket.position.set(side * (ROAD_HALF_WIDTH + 0.92), 8.2, 0);
          const topFlag = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.2, 1.4), redMat);
          topFlag.position.set(side * (ROAD_HALF_WIDTH + 1.02), 7.75, 0);
          const botFlag = new THREE.Mesh(new THREE.BoxGeometry(0.2, 1.2, 1.4), whiteMat);
          botFlag.position.set(side * (ROAD_HALF_WIDTH + 1.02), 6.55, 0);
          group.add(bracket, topFlag, botFlag);
        }

        group.add(leftP, rightP, bar, strip, signBack, signFace);
      }
      scene.add(group);
    });
  }

  private buildKomArch(scene: THREE.Object3D): void {
    const sample: TrackSample = {
      pos: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      slope: 0,
    };
    this.sampleTrack(this.komS, sample);
    const grp = new THREE.Group();
    grp.position.copy(sample.pos);
    grp.lookAt(sample.pos.clone().add(sample.tangent));

    const poleMat = new THREE.MeshStandardMaterial({ color: 0x0f172a, metalness: 0.5, roughness: 0.4 });
    const komMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });
    const poleGeo = new THREE.CylinderGeometry(0.18, 0.22, 6.2, 8);
    for (const side of [-1, 1]) {
      const p = new THREE.Mesh(poleGeo, poleMat);
      p.position.set(side * (ROAD_HALF_WIDTH + 0.65), 3.1, 0);
      grp.add(p);
    }
    const bar = new THREE.Mesh(new THREE.BoxGeometry(ROAD_HALF_WIDTH * 2 + 1.6, 0.55, 0.45), komMat);
    bar.position.set(0, 6.2, 0);
    grp.add(bar);

    const cv = document.createElement('canvas');
    cv.width = 512;
    cv.height = 112;
    const ctx = cv.getContext('2d')!;
    ctx.fillStyle = '#111827';
    ctx.fillRect(0, 0, cv.width, cv.height);
    ctx.strokeStyle = '#f59e0b';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, cv.width - 8, cv.height - 8);
    ctx.fillStyle = '#facc15';
    ctx.font = 'bold 48px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('KOM FLYOVER', cv.width / 2, cv.height / 2);
    const tex = new THREE.CanvasTexture(cv);
    tex.colorSpace = THREE.SRGBColorSpace;
    const faceMat = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.75, metalness: 0.05 });
    const face = new THREE.Mesh(
      new THREE.BoxGeometry(8.6, 1.85, 0.08),
      [komMat, komMat, komMat, komMat, faceMat, faceMat]
    );
    face.position.set(0, 7.15, 0);
    grp.add(face);
    scene.add(grp);
  }

  private buildWaterStations(scene: THREE.Object3D): void {
    const sample: TrackSample = {
      pos: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      slope: 0,
    };
    const tableMat = new THREE.MeshStandardMaterial({ color: 0x0284c7, roughness: 0.55 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.5 });
    const cupMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.3 });

    for (const ratio of [0.23, 0.74]) {
      const s = this.length * ratio;
      const lat = -ROAD_HALF_WIDTH - 1.1;
      this.sampleTrack(s, sample);
      this.waterStations.push({ s, lat, cooldown: 0 });
      this.sidewalkObstacles.push({ s, lat, halfS: 1.65, halfLat: 0.65, cooldown: 0 });

      const grp = new THREE.Group();
      grp.position.copy(sample.pos).addScaledVector(sample.right, lat);
      grp.position.y = sample.pos.y + 0.30;
      grp.lookAt(grp.position.clone().add(sample.tangent));

      const top = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.14, 3.2), tableMat);
      top.position.set(0, 0.86, 0);
      grp.add(top);

      const legGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.86, 6);
      for (const lx of [-0.42, 0.42]) {
        for (const lz of [-1.35, 1.35]) {
          const leg = new THREE.Mesh(legGeo, legMat);
          leg.position.set(lx, 0.43, lz);
          grp.add(leg);
        }
      }
      const cupGeo = new THREE.CylinderGeometry(0.06, 0.045, 0.16, 6);
      for (let c = -1; c <= 1; c++) {
        const cup = new THREE.Mesh(cupGeo, cupMat);
        cup.position.set(0.18, 1.0, c * 0.72);
        grp.add(cup);
      }
      scene.add(grp);
    }
  }

  private buildBoostPads(scene: THREE.Object3D): void {
    const padGeo = new THREE.PlaneGeometry(3.4, 14);
    padGeo.rotateX(-Math.PI / 2);

    const sample: TrackSample = {
      pos: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      slope: 0,
    };

    const placements: Array<[number, number]> = [
      [0.08, -3.5],
      [0.18, 4.2],
      [0.29, 0.0],
      [0.41, -4.5],
      [0.52, 3.8],
      [0.62, -2.0],
      [0.73, 4.4],
      [0.83, -4.0],
      [0.91, 0.0],
    ];

    for (const [ratio, lat] of placements) {
      const s = ratio * this.length;
      this.sampleTrack(s, sample);

      const mesh = new THREE.Mesh(padGeo, this.boostMat);
      mesh.position
        .copy(sample.pos)
        .addScaledVector(sample.right, lat)
        .addScaledVector(sample.up, 0.14);
      const look = mesh.position.clone().add(sample.tangent);
      mesh.lookAt(look);
      mesh.frustumCulled = false;
      scene.add(mesh);

      this.boostPads.push({ s, lat, width: 3.4, length: 14.0 });
    }
  }

  private buildHazards(scene: THREE.Object3D): void {
    const sample: TrackSample = {
      pos: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      slope: 0,
    };

    const specs: Array<[number, number]> = [
      [0.12, -5.8],
      [0.24, -6.2],
      [0.37, -5.4],
      [0.51, -6.0],
      [0.64, -5.2],
      [0.78, -6.4],
      [0.92, -5.6],
    ];

    const coneTransforms: PolyInstanceTransform[] = [];
    const signTransforms: PolyInstanceTransform[] = [];
    const coneOffsets: Array<[number, number]> = [
      [0, 0],
      [-0.75, 0.45],
      [0.75, -0.45],
    ];

    for (const [ratio, lat] of specs) {
      const s = ratio * this.length;
      this.sampleTrack(s, sample);
      const yaw = Math.atan2(sample.tangent.x, sample.tangent.z);

      for (const [latOff, sOff] of coneOffsets) {
        const coneS = (s + sOff + this.length) % this.length;
        this.sampleTrack(coneS, sample);
        const coneLat = lat + latOff;
        coneTransforms.push({
          x: sample.pos.x + sample.right.x * coneLat,
          y: sample.pos.y + 0.08,
          z: sample.pos.z + sample.right.z * coneLat,
          rotY: yaw,
          scale: 1.35,
        });
      }

      const signS = (s - 1.55 + this.length) % this.length;
      this.sampleTrack(signS, sample);
      signTransforms.push({
        x: sample.pos.x + sample.right.x * lat,
        y: sample.pos.y + 0.08,
        z: sample.pos.z + sample.right.z * lat,
        rotY: Math.atan2(-sample.tangent.x, -sample.tangent.z),
        scale: 1.25,
      });

      this.hazards.push({
        s,
        lat,
        radius: 1.15,
        hitCooldown: 0,
        closeCallCooldown: 0,
      });
    }

    buildInstancedPolyModel(POLY_UTILITIES.trafficCone, coneTransforms, scene);
    buildInstancedPolyModel(POLY_UTILITIES.triangleSignBoardWarning, signTransforms, scene);
  }

  private buildSpeedBumps(scene: THREE.Object3D): void {
    const sample: TrackSample = {
      pos: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      slope: 0,
    };

    const bumpTransforms: PolyInstanceTransform[] = [];
    const ratios = [0.095, 0.215, 0.685, 0.765, 0.865, 0.945];
    for (const r of ratios) {
      const s = r * this.length;
      this.sampleTrack(s, sample);
      if (sample.pos.y > 1.0) continue;

      bumpTransforms.push({
        x: sample.pos.x,
        y: sample.pos.y + 0.075,
        z: sample.pos.z,
        rotX: -Math.asin(THREE.MathUtils.clamp(sample.tangent.y, -0.5, 0.5)),
        rotY: Math.atan2(sample.tangent.x, sample.tangent.z),
        scale: 1,
        scaleX: (ROAD_HALF_WIDTH * 2 - 0.6) / 9.924,
        scaleY: 0.22 / 0.3114,
        scaleZ: 1.05 / 2.0,
      });

      this.speedBumps.push({ s, length: 1.1, hitCooldown: 0, clearCooldown: 0 });
    }
    buildInstancedPolyModel(POLY_UTILITIES.speedBump, bumpTransforms, scene);
  }

  private buildShortcuts(scene: THREE.Object3D): void {
    const roadSamples: THREE.Vector3[] = [];
    for (let i = 0; i < 500; i++) {
      roadSamples.push(this.curve.getPointAt(i / 500));
    }

    const nearestRoadDist = (x: number, z: number): { dist: number; nx: number; nz: number } => {
      let bestSq = Infinity;
      let bestDx = 0;
      let bestDz = 0;
      for (const rp of roadSamples) {
        const dx = x - rp.x;
        const dz = z - rp.z;
        const dSq = dx * dx + dz * dz;
        if (dSq < bestSq) {
          bestSq = dSq;
          bestDx = dx;
          bestDz = dz;
        }
      }
      const dist = Math.sqrt(bestSq);
      return {
        dist,
        nx: dist > 1e-4 ? bestDx / dist : 1,
        nz: dist > 1e-4 ? bestDz / dist : 0,
      };
    };

    const clampOutsideRoad = (pt: THREE.Vector3, minDist: number): void => {
      const info = nearestRoadDist(pt.x, pt.z);
      if (info.dist < minDist) {
        const push = minDist - info.dist;
        pt.x += info.nx * push;
        pt.z += info.nz * push;
      }
    };

    // Procedural conblock / paving-block texture for Jalan Tikus alley
    const conCv = document.createElement('canvas');
    conCv.width = 128;
    conCv.height = 128;
    const cctx = conCv.getContext('2d')!;
    cctx.fillStyle = '#635b52';
    cctx.fillRect(0, 0, 128, 128);
    const brickShades = ['#8c8277', '#7d746a', '#998e82', '#857b70'];
    const bRows = 8;
    const bCols = 4;
    const bw = 128 / bCols;
    const bh = 128 / bRows;
    for (let r = 0; r < bRows; r++) {
      const shift = (r % 2) * (bw * 0.5);
      for (let c = -1; c <= bCols; c++) {
        cctx.fillStyle = brickShades[(r * 3 + c + 8) % brickShades.length];
        cctx.fillRect(c * bw + shift + 1.5, r * bh + 1.5, bw - 3, bh - 3);
      }
    }
    const alleyTex = new THREE.CanvasTexture(conCv);
    alleyTex.wrapS = THREE.RepeatWrapping;
    alleyTex.wrapT = THREE.RepeatWrapping;
    alleyTex.colorSpace = THREE.SRGBColorSpace;

    const alleyMat = new THREE.MeshStandardMaterial({
      color: 0xffffff,
      map: alleyTex,
      roughness: 0.92,
      side: THREE.DoubleSide,
    });
    const wallMat = new THREE.MeshStandardMaterial({
      color: 0xe2d8ca,
      roughness: 0.86,
    });
    const gapuraRed = new THREE.MeshStandardMaterial({ color: 0xc83e37, roughness: 0.55 });
    const gapuraWhite = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });

    const signCv = document.createElement('canvas');
    signCv.width = 384;
    signCv.height = 96;
    const sctx = signCv.getContext('2d')!;
    sctx.fillStyle = '#0b6e4f';
    sctx.fillRect(0, 0, 384, 96);
    sctx.strokeStyle = '#facc15';
    sctx.lineWidth = 6;
    sctx.strokeRect(6, 6, 372, 84);
    sctx.fillStyle = '#ffffff';
    sctx.font = 'bold 34px sans-serif';
    sctx.textAlign = 'center';
    sctx.textBaseline = 'middle';
    sctx.fillText('JALAN TIKUS ↗', 192, 48);
    const signTex = new THREE.CanvasTexture(signCv);
    signTex.colorSpace = THREE.SRGBColorSpace;
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.78, metalness: 0.04 });

    // Directional yellow road chevrons angled right toward Jalan Tikus
    const arrowCv = document.createElement('canvas');
    arrowCv.width = 128;
    arrowCv.height = 384;
    const actx = arrowCv.getContext('2d')!;
    actx.clearRect(0, 0, 128, 384);
    actx.fillStyle = 'rgba(250, 204, 21, 0.72)';
    actx.fillRect(10, 0, 10, 384);
    actx.fillRect(108, 0, 10, 384);
    actx.strokeStyle = '#facc15';
    actx.lineWidth = 14;
    actx.lineCap = 'round';
    actx.lineJoin = 'round';
    for (const cy of [84, 192, 300]) {
      actx.beginPath();
      actx.moveTo(34, cy + 28);
      actx.lineTo(74, cy - 18);
      actx.lineTo(94, cy + 16);
      actx.stroke();
      actx.beginPath();
      actx.moveTo(56, cy - 26);
      actx.lineTo(74, cy - 18);
      actx.lineTo(84, cy + 2);
      actx.stroke();
    }
    const arrowTex = new THREE.CanvasTexture(arrowCv);
    arrowTex.colorSpace = THREE.SRGBColorSpace;
    const entryArrowMat = new THREE.MeshBasicMaterial({
      map: arrowTex,
      transparent: true,
      depthWrite: false,
    });

    const sInSample: TrackSample = {
      pos: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      slope: 0,
    };
    const sOutSample: TrackSample = {
      pos: new THREE.Vector3(),
      tangent: new THREE.Vector3(),
      right: new THREE.Vector3(),
      up: new THREE.Vector3(),
      slope: 0,
    };

    for (const sp of SHORTCUT_SPECS) {
      const entryS = sp.rIn * this.length;
      const exitS = sp.rOut * this.length;
      this.sampleTrack(entryS, sInSample);
      this.sampleTrack(exitS, sOutSample);

      const start = sInSample.pos.clone().addScaledVector(sInSample.right, ROAD_HALF_WIDTH + 0.1);
      const end = sOutSample.pos.clone().addScaledVector(sOutSample.right, ROAD_HALF_WIDTH + 0.1);
      start.y = Math.max(0.04, sInSample.pos.y + 0.04);
      end.y = Math.max(0.04, sOutSample.pos.y + 0.04);

      const apronIn = sInSample.pos
        .clone()
        .addScaledVector(sInSample.right, ROAD_HALF_WIDTH + 5.5)
        .addScaledVector(sInSample.tangent, 6);
      const apronOut = sOutSample.pos
        .clone()
        .addScaledVector(sOutSample.right, ROAD_HALF_WIDTH + 5.5)
        .addScaledVector(sOutSample.tangent, -6);
      apronIn.y = 0.04;
      apronOut.y = 0.04;
      const mid = apronIn.clone().lerp(apronOut, 0.5);
      mid.y = 0.04;

      const curve = new THREE.CatmullRomCurve3([start, apronIn, mid, apronOut, end]);
      const length = curve.getLength();
      const halfWidth = 2.4;

      // Build narrow paving-block alley strip & solid 3D kampung walls strictly outside main road
      const segs = 48;
      const roadVerts: number[] = [];
      const roadUvs: number[] = [];
      const roadIndices: number[] = [];
      const wallVerts: number[] = [];
      const wallIndices: number[] = [];
      const centerDists: number[] = [];
      const leftWallClear: boolean[] = [];
      const rightWallClear: boolean[] = [];
      const tmpPos = new THREE.Vector3();
      const tmpTan = new THREE.Vector3();
      const tmpRight = new THREE.Vector3();
      const leftPt = new THREE.Vector3();
      const rightPt = new THREE.Vector3();
      let gapuraU = -1;

      for (let i = 0; i <= segs; i++) {
        const u = i / segs;
        curve.getPointAt(u, tmpPos);
        curve.getTangentAt(u, tmpTan).normalize();
        tmpRight.crossVectors(tmpTan, this.worldUp).normalize();
        this.shortcutClearPts.push(tmpPos.clone());

        const cDist = nearestRoadDist(tmpPos.x, tmpPos.z).dist;
        centerDists.push(cDist);
        if (gapuraU < 0 && cDist >= ROAD_HALF_WIDTH + 5.2) {
          gapuraU = u;
        }

        const y = tmpPos.y + 0.09;
        leftPt.copy(tmpPos).addScaledVector(tmpRight, -halfWidth);
        rightPt.copy(tmpPos).addScaledVector(tmpRight, halfWidth);
        clampOutsideRoad(leftPt, ROAD_HALF_WIDTH + 0.08);
        clampOutsideRoad(rightPt, ROAD_HALF_WIDTH + 0.08);
        roadVerts.push(leftPt.x, y, leftPt.z, rightPt.x, y, rightPt.z);
        const distS = u * length;
        roadUvs.push(0, distS * 0.45, 2.2, distS * 0.45);

        // Solid 3D kampung walls along outer edges (thickness 0.28m, grounded below -0.35m)
        const wlIn = tmpPos.clone().addScaledVector(tmpRight, -(halfWidth + 0.18));
        const wlOut = tmpPos.clone().addScaledVector(tmpRight, -(halfWidth + 0.46));
        const wrIn = tmpPos.clone().addScaledVector(tmpRight, halfWidth + 0.18);
        const wrOut = tmpPos.clone().addScaledVector(tmpRight, halfWidth + 0.46);
        leftWallClear.push(nearestRoadDist(wlOut.x, wlOut.z).dist >= ROAD_HALF_WIDTH + 4.6);
        rightWallClear.push(nearestRoadDist(wrOut.x, wrOut.z).dist >= ROAD_HALF_WIDTH + 4.6);

        const yBot = y - 0.45;
        const yTop = y + 1.35;
        wallVerts.push(
          wlIn.x, yBot, wlIn.z,
          wlIn.x, yTop, wlIn.z,
          wlOut.x, yTop, wlOut.z,
          wlOut.x, yBot, wlOut.z,
          wrIn.x, yBot, wrIn.z,
          wrIn.x, yTop, wrIn.z,
          wrOut.x, yTop, wrOut.z,
          wrOut.x, yBot, wrOut.z
        );
      }

      for (let i = 0; i < segs; i++) {
        if (centerDists[i] >= ROAD_HALF_WIDTH + 0.3 || centerDists[i + 1] >= ROAD_HALF_WIDTH + 0.3) {
          const a = i * 2;
          roadIndices.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
        }
        const wb = i * 8;
        const wn = (i + 1) * 8;
        if (leftWallClear[i] && leftWallClear[i + 1]) {
          // Inner (+right), Top (+Y), Outer (-right)
          wallIndices.push(
            wb + 0, wn + 0, wb + 1, wn + 0, wn + 1, wb + 1,
            wb + 1, wn + 1, wb + 2, wn + 1, wn + 2, wb + 2,
            wb + 2, wn + 2, wb + 3, wn + 2, wn + 3, wb + 3
          );
          if (i === 0 || !leftWallClear[i - 1]) {
            wallIndices.push(wb + 0, wb + 1, wb + 2, wb + 0, wb + 2, wb + 3);
          }
          if (i === segs - 1 || !leftWallClear[i + 2]) {
            wallIndices.push(wn + 0, wn + 2, wn + 1, wn + 0, wn + 3, wn + 2);
          }
        }
        if (rightWallClear[i] && rightWallClear[i + 1]) {
          // Inner (-right), Top (+Y), Outer (+right)
          wallIndices.push(
            wb + 4, wb + 5, wn + 4, wn + 4, wb + 5, wn + 5,
            wb + 5, wb + 6, wn + 5, wn + 5, wb + 6, wn + 6,
            wb + 6, wb + 7, wn + 6, wn + 6, wb + 7, wn + 7
          );
          if (i === 0 || !rightWallClear[i - 1]) {
            wallIndices.push(wb + 4, wb + 6, wb + 5, wb + 4, wb + 7, wb + 6);
          }
          if (i === segs - 1 || !rightWallClear[i + 2]) {
            wallIndices.push(wn + 4, wn + 5, wn + 6, wn + 4, wn + 6, wn + 7);
          }
        }
      }

      const rGeo = new THREE.BufferGeometry();
      rGeo.setAttribute('position', new THREE.Float32BufferAttribute(roadVerts, 3));
      rGeo.setAttribute('uv', new THREE.Float32BufferAttribute(roadUvs, 2));
      rGeo.setIndex(roadIndices);
      rGeo.computeVertexNormals();
      scene.add(new THREE.Mesh(rGeo, alleyMat));

      const wGeo = new THREE.BufferGeometry();
      wGeo.setAttribute('position', new THREE.Float32BufferAttribute(wallVerts, 3));
      wGeo.setIndex(wallIndices);
      const flatWallGeo = wGeo.toNonIndexed();
      wGeo.dispose();
      flatWallGeo.computeVertexNormals();
      scene.add(new THREE.Mesh(flatWallGeo, wallMat));

      // Symmetrical grounded Merah-Putih Gapura Masuk placed cleanly behind sidewalk edge
      const gU = gapuraU > 0 ? gapuraU : 0.08;
      const gapura = new THREE.Group();
      curve.getPointAt(gU, tmpPos);
      curve.getTangentAt(gU, tmpTan).normalize();
      gapura.position.copy(tmpPos);
      gapura.lookAt(tmpPos.clone().add(tmpTan));

      for (const side of [-1, 1]) {
        const plinth = new THREE.Mesh(new THREE.BoxGeometry(0.54, 1.65, 0.54), gapuraWhite);
        plinth.position.set(side * (halfWidth + 0.28), 0.325, 0);
        const shaft = new THREE.Mesh(new THREE.BoxGeometry(0.42, 2.55, 0.42), gapuraRed);
        shaft.position.set(side * (halfWidth + 0.28), 2.425, 0);
        gapura.add(plinth, shaft);
      }
      const topBar = new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 2 + 1.0, 0.5, 0.48), gapuraRed);
      topBar.position.set(0, 3.65, 0);
      const topTrim = new THREE.Mesh(new THREE.BoxGeometry(halfWidth * 2 + 1.15, 0.12, 0.56), gapuraWhite);
      topTrim.position.set(0, 3.96, 0);
      const signBack = new THREE.Mesh(new THREE.BoxGeometry(3.96, 1.08, 0.12), gapuraWhite);
      signBack.position.set(0, 3.65, -0.25);
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.84, 0.96), signMat);
      sign.position.set(0, 3.65, -0.32);
      sign.rotation.y = Math.PI;
      gapura.add(topBar, topTrim, signBack, sign);
      scene.add(gapura);

      // Yellow directional chevron stripe on right edge of main road before entrance
      const arrowPatch = new THREE.Mesh(new THREE.PlaneGeometry(2.0, 12.0), entryArrowMat);
      const preSample: TrackSample = {
        pos: new THREE.Vector3(),
        tangent: new THREE.Vector3(),
        right: new THREE.Vector3(),
        up: new THREE.Vector3(),
        slope: 0,
      };
      this.sampleTrack(entryS - 10, preSample);
      arrowPatch.position
        .copy(preSample.pos)
        .addScaledVector(preSample.right, ROAD_HALF_WIDTH - 1.1)
        .addScaledVector(preSample.up, 0.13);
      arrowPatch.lookAt(arrowPatch.position.clone().add(preSample.tangent));
      arrowPatch.rotateX(-Math.PI / 2);
      arrowPatch.rotateZ(Math.PI);
      scene.add(arrowPatch);

      const minimapPoints: Array<[number, number]> = [];
      for (let i = 0; i <= 20; i++) {
        minimapPoints.push(this.worldToMinimap(curve.getPointAt(i / 20)));
      }

      this.shortcuts.push({
        id: sp.id,
        name: sp.name,
        entryS,
        exitS,
        curve,
        length,
        halfWidth,
        minimapPoints,
      });
    }
  }
}
