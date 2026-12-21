import * as THREE from 'three';
import { DownhillMedal, DownhillSample, DownhillSurface } from '../../core/types';

export interface DownhillSectorInfo {
  id: number;
  label: string;
  title: string;
  startS: number;
}

export const DOWNHILL_MEDAL_TIMES = {
  gold: 145, // 02:25.00
  silver: 165, // 02:45.00
  bronze: 190, // 03:10.00
} as const;

export function getDownhillMedal(timeSec: number): DownhillMedal {
  if (timeSec <= DOWNHILL_MEDAL_TIMES.gold) return 'gold';
  if (timeSec <= DOWNHILL_MEDAL_TIMES.silver) return 'silver';
  if (timeSec <= DOWNHILL_MEDAL_TIMES.bronze) return 'bronze';
  return null;
}

export const DOWNHILL_SECTORS: readonly DownhillSectorInfo[] = [
  { id: 0, label: '01  /  BASECAMP PUNCAK', title: 'Basecamp Puncak', startS: 0 },
  { id: 1, label: '02  /  HUTAN PINUS', title: 'Hutan Pinus (Pine Flow)', startS: 420 },
  { id: 2, label: '03  /  GERBANG BATU', title: 'Gerbang Batu & Rock Garden', startS: 1000 },
  { id: 3, label: '04  /  PUNGGUNGAN ANGIN', title: 'Punggungan Angin (Windy Ridge)', startS: 1540 },
  { id: 4, label: '05  /  SPRINT LEMBAH', title: 'Sprint Lembah & Finish Lodge', startS: 2060 },
];

export interface DownhillRamp {
  s: number;
  lat: number;
  halfWidth: number;
  length: number;
  height: number;
  launchVel: number;
  isProLine: boolean;
}

export interface DownhillSplitLine {
  s: number;
  proSide: -1 | 1;
  label: string;
}

export interface DownhillLogHazard {
  s: number;
  lat: number;
  halfWidth: number;
  radius: number;
  hitCooldown: number;
  clearCooldown: number;
}

export interface DownhillPineRoot {
  s: number;
  length: number;
}

export interface DownhillSurfaceZone {
  sStart: number;
  sEnd: number;
  latMin: number;
  latMax: number;
}

export interface DownhillRockHazard {
  s: number;
  lat: number;
  radius: number;
  hitCooldown: number;
  clearCooldown: number;
}

export interface DownhillFallingRock {
  s: number;
  lat: number;
  startLat: number;
  dir: -1 | 1;
  active: boolean;
  progress: number;
  cooldown: number;
  mesh?: THREE.Object3D;
}

export interface DownhillWoodBridge {
  sStart: number;
  sEnd: number;
  latCenter: number;
  halfWidth: number;
}

export interface DownhillWildlife {
  kind: 'pig' | 'dog' | 'chicken';
  s: number;
  lat: number;
  dir: -1 | 1;
  speed: number;
  hitCooldown: number;
  clearCooldown: number;
  group?: THREE.Object3D;
  mixer?: THREE.AnimationMixer;
}

export interface DownhillCrosswindZone {
  sStart: number;
  sEnd: number;
  baseDir: -1 | 1;
  strength: number;
}

export interface DownhillPhotographer {
  s: number;
  side: -1 | 1;
  cooldown: number;
  flashTimer: number;
  flashMesh?: THREE.Mesh;
}

export interface DownhillHairpin {
  s: number;
  turnDir: -1 | 1;
}

export interface DownhillProGate {
  s: number;
  lat: number;
  halfWidth: number;
  cleared: boolean;
}

interface PrecomputedPoint {
  pos: THREE.Vector3;
  tangent: THREE.Vector3;
  right: THREE.Vector3;
  up: THREE.Vector3;
  slope: number;
  curvature: number;
  bankAngle: number;
  halfWidth: number;
}

const SAMPLE_COUNT = 500;

export class DownhillTrack {
  readonly curve: THREE.CatmullRomCurve3;
  readonly length: number;
  readonly checkpoints: number[] = [420, 1000, 1540, 2060];
  readonly ramps: DownhillRamp[] = [];
  readonly splitLines: DownhillSplitLine[] = [];
  readonly fallenLogs: DownhillLogHazard[] = [];
  readonly pineRoots: DownhillPineRoot[] = [];
  readonly mudZones: DownhillSurfaceZone[] = [];
  readonly streamZones: DownhillSurfaceZone[] = [];
  readonly rockGardenZones: Array<{ sStart: number; sEnd: number }> = [];
  readonly rocks: DownhillRockHazard[] = [];
  readonly fallingRocks: DownhillFallingRock[] = [];
  readonly woodBridges: DownhillWoodBridge[] = [];
  readonly wildlife: DownhillWildlife[] = [];
  readonly crosswindZones: DownhillCrosswindZone[] = [];
  readonly photographers: DownhillPhotographer[] = [];
  readonly hairpins: DownhillHairpin[] = [];
  readonly proGates: DownhillProGate[] = [];
  readonly minimapPoints: Array<[number, number]> = [];

  private readonly samples: PrecomputedPoint[] = [];
  private readonly minX: number;
  private readonly maxX: number;
  private readonly minZ: number;
  private readonly maxZ: number;
  private readonly worldUp = new THREE.Vector3(0, 1, 0);

  constructor() {
    // ~2,500m point-to-point mountain descent from Y=300m (Puncak) to Y=0m (Lembah)
    const controlPts = [
      new THREE.Vector3(0, 300, 0),          // 0m: Basecamp Puncak Start
      new THREE.Vector3(0, 290, -110),       // Start straight (-9%)
      new THREE.Vector3(-35, 278, -220),     // Entry sweep
      new THREE.Vector3(-90, 265, -320),
      new THREE.Vector3(-125, 252, -420),    // Sector 02: Pine Flow entry
      new THREE.Vector3(-60, 236, -520),     // Berm S-left
      new THREE.Vector3(45, 218, -590),      // Berm S-right
      new THREE.Vector3(120, 200, -660),     // Approach Hairpin 1
      new THREE.Vector3(65, 184, -745),      // Hairpin 1 apex (sharp left)
      new THREE.Vector3(-45, 174, -760),     // Hairpin exit
      new THREE.Vector3(-155, 160, -830),    // Sector 03: Gerbang Batu approach
      new THREE.Vector3(-230, 145, -915),    // Rock Arch & Split Line
      new THREE.Vector3(-280, 128, -1015),   // Rock Garden chute
      new THREE.Vector3(-240, 112, -1125),   // Stream crossing & wooden drop
      new THREE.Vector3(-175, 98, -1230),    // Sector 04: Windy Ridge entry
      new THREE.Vector3(-110, 84, -1330),    // Open cliff sweep
      new THREE.Vector3(-15, 70, -1390),     // Windy Ridge jump
      new THREE.Vector3(75, 58, -1455),      // Approach Hairpin 2
      new THREE.Vector3(20, 46, -1535),      // Hairpin 2 apex
      new THREE.Vector3(-85, 36, -1560),     // Approach Hairpin 3
      new THREE.Vector3(-115, 26, -1655),    // Hairpin 3 exit -> Sector 05
      new THREE.Vector3(-60, 14, -1765),     // Steep sprint (-15%)
      new THREE.Vector3(15, 5, -1875),       // Final tabletop jump
      new THREE.Vector3(75, 0.5, -1985),     // Final valley straight
      new THREE.Vector3(120, 0, -2100),      // Finish Lodge Lembah
    ];

    this.curve = new THREE.CatmullRomCurve3(controlPts, false, 'catmullrom', 0.5);
    this.length = this.curve.getLength();

    // Precompute sample table for fast O(1) queries
    const tmpPos = new THREE.Vector3();
    const tmpTan = new THREE.Vector3();
    const prevTan = new THREE.Vector3();
    let minX = Infinity;
    let maxX = -Infinity;
    let minZ = Infinity;
    let maxZ = -Infinity;

    for (let i = 0; i <= SAMPLE_COUNT; i++) {
      const u = i / SAMPLE_COUNT;
      this.curve.getPointAt(u, tmpPos);
      this.curve.getTangentAt(u, tmpTan).normalize();

      const right = new THREE.Vector3().crossVectors(tmpTan, this.worldUp).normalize();
      const up = new THREE.Vector3().crossVectors(right, tmpTan).normalize();
      const slope = tmpTan.y;

      let curvature = 0;
      if (i > 0) {
        const ds = this.length / SAMPLE_COUNT;
        const crossY = prevTan.z * tmpTan.x - prevTan.x * tmpTan.z;
        curvature = THREE.MathUtils.clamp(crossY / Math.max(1, ds), -0.045, 0.045);
      }
      prevTan.copy(tmpTan);

      // Bank angle helps riders carve fast turns (positive = right side higher)
      const bankAngle = THREE.MathUtils.clamp(curvature * 7.2, -0.28, 0.28);

      const s = u * this.length;
      let halfWidth = 4.4;
      if (s < 120 || s > this.length - 160) halfWidth = 5.0;
      else if (Math.abs(s - this.length * 0.43) < 45) halfWidth = 3.5; // Rock Arch narrow
      else if (Math.abs(curvature) > 0.015) halfWidth = 4.8; // Wide berm

      this.samples.push({
        pos: tmpPos.clone(),
        tangent: tmpTan.clone(),
        right,
        up,
        slope,
        curvature,
        bankAngle,
        halfWidth,
      });

      if (tmpPos.x < minX) minX = tmpPos.x;
      if (tmpPos.x > maxX) maxX = tmpPos.x;
      if (tmpPos.z < minZ) minZ = tmpPos.z;
      if (tmpPos.z > maxZ) maxZ = tmpPos.z;
    }

    this.minX = minX - 40;
    this.maxX = maxX + 40;
    this.minZ = minZ - 40;
    this.maxZ = maxZ + 40;

    for (let i = 0; i <= 80; i++) {
      const p = this.curve.getPointAt(i / 80);
      this.minimapPoints.push(this.worldToMinimap(p));
    }

    this.populateTrackFeatures();
  }

  private populateTrackFeatures(): void {
    const L = this.length;
    // Scale checkpoints proportionally to curve length (~2500m)
    this.checkpoints[0] = L * 0.17;
    this.checkpoints[1] = L * 0.40;
    this.checkpoints[2] = L * 0.62;
    this.checkpoints[3] = L * 0.82;

    // 6 Wooden Kickers & Drops (including Pro-Line drops & final tabletop)
    this.ramps.push(
      { s: L * 0.14, lat: 0, halfWidth: 2.2, length: 7.5, height: 1.05, launchVel: 7.6, isProLine: false },
      { s: L * 0.27, lat: -1.8, halfWidth: 1.8, length: 7.0, height: 1.15, launchVel: 8.2, isProLine: true },
      { s: L * 0.47, lat: 1.6, halfWidth: 1.9, length: 7.5, height: 1.25, launchVel: 8.6, isProLine: true },
      { s: L * 0.67, lat: 0, halfWidth: 2.4, length: 8.5, height: 1.35, launchVel: 9.2, isProLine: false },
      { s: L * 0.78, lat: -1.5, halfWidth: 1.8, length: 7.0, height: 1.1, launchVel: 8.0, isProLine: true },
      { s: L * 0.90, lat: 0, halfWidth: 2.8, length: 9.5, height: 1.45, launchVel: 9.6, isProLine: false }
    );

    // 4 Split Lines (Pro Line vs Chicken Line)
    this.splitLines.push(
      { s: L * 0.24, proSide: -1, label: 'PRO LINE: KICKER' },
      { s: L * 0.44, proSide: 1, label: 'PRO LINE: WOOD DROP' },
      { s: L * 0.56, proSide: -1, label: 'PRO LINE: JEMBATAN KAYU' },
      { s: L * 0.75, proSide: -1, label: 'PRO LINE: TEBING' }
    );

    // 4 Fallen Logs in Sector 02 (Pine Flow)
    this.fallenLogs.push(
      { s: L * 0.20, lat: -1.4, halfWidth: 2.3, radius: 0.48, hitCooldown: 0, clearCooldown: 0 },
      { s: L * 0.29, lat: 1.3, halfWidth: 2.4, radius: 0.48, hitCooldown: 0, clearCooldown: 0 },
      { s: L * 0.35, lat: -1.2, halfWidth: 2.2, radius: 0.48, hitCooldown: 0, clearCooldown: 0 },
      { s: L * 0.52, lat: 1.5, halfWidth: 2.3, radius: 0.48, hitCooldown: 0, clearCooldown: 0 }
    );

    // 5 Exposed Pine Root strips in Sector 02
    for (const r of [0.185, 0.225, 0.255, 0.325, 0.375]) {
      this.pineRoots.push({ s: L * r, length: 4.5 });
    }

    // Mud puddles (Sector 02 & 03) + Mountain Stream crossings (Sector 03)
    this.mudZones.push(
      { sStart: L * 0.21, sEnd: L * 0.23, latMin: -0.5, latMax: 4.6 },
      { sStart: L * 0.31, sEnd: L * 0.335, latMin: -4.6, latMax: 0.8 },
      { sStart: L * 0.54, sEnd: L * 0.585, latMin: -0.2, latMax: 4.6 }
    );
    this.streamZones.push(
      { sStart: L * 0.555, sEnd: L * 0.575, latMin: -5.0, latMax: 5.0 },
      { sStart: L * 0.835, sEnd: L * 0.85, latMin: -5.0, latMax: 5.0 }
    );

    // 2 Skinny Wooden Bridges over stream / mud
    this.woodBridges.push(
      { sStart: L * 0.552, sEnd: L * 0.578, latCenter: -2.0, halfWidth: 1.25 },
      { sStart: L * 0.832, sEnd: L * 0.853, latCenter: 1.4, halfWidth: 1.25 }
    );

    // Rock Garden Zones + Individual Rocks (Sector 03)
    this.rockGardenZones.push(
      { sStart: L * 0.45, sEnd: L * 0.51 },
      { sStart: L * 0.59, sEnd: L * 0.63 }
    );
    const rockOffsets: Array<[number, number, number]> = [
      [0.455, -2.2, 0.85], [0.462, 0.4, 0.80], [0.470, -1.6, 0.90], [0.478, 2.1, 0.85],
      [0.486, -0.5, 0.85], [0.494, 1.8, 0.90], [0.502, -2.4, 0.80], [0.508, 0.2, 0.85],
      [0.594, -1.8, 0.90], [0.601, 1.4, 0.85], [0.608, -0.3, 0.80], [0.615, 2.2, 0.90],
      [0.622, -2.1, 0.85], [0.627, 0.9, 0.85],
    ];
    for (const [r, lat, radius] of rockOffsets) {
      this.rocks.push({ s: L * r, lat, radius, hitCooldown: 0, clearCooldown: 0 });
    }

    // 3 Rolling Boulder Triggers (Falling Scree) in Sector 03 (spawn off-track)
    this.fallingRocks.push(
      { s: L * 0.465, lat: -7.0, startLat: -7.0, dir: 1, active: false, progress: 0, cooldown: 0 },
      { s: L * 0.53, lat: 7.0, startLat: 7.0, dir: -1, active: false, progress: 0, cooldown: 0 },
      { s: L * 0.605, lat: -7.0, startLat: -7.0, dir: 1, active: false, progress: 0, cooldown: 0 }
    );

    // 5 Crossing Mountain Wildlife
    this.wildlife.push(
      { kind: 'dog', s: L * 0.09, lat: -2.8, dir: 1, speed: 3.0, hitCooldown: 0, clearCooldown: 0 },
      { kind: 'pig', s: L * 0.26, lat: 2.8, dir: -1, speed: 3.6, hitCooldown: 0, clearCooldown: 0 },
      { kind: 'pig', s: L * 0.36, lat: -2.6, dir: 1, speed: 3.4, hitCooldown: 0, clearCooldown: 0 },
      { kind: 'chicken', s: L * 0.87, lat: 2.2, dir: -1, speed: 2.4, hitCooldown: 0, clearCooldown: 0 },
      { kind: 'dog', s: L * 0.94, lat: -2.4, dir: 1, speed: 2.8, hitCooldown: 0, clearCooldown: 0 }
    );

    this.proGates.push(
      { s: L * 0.24, lat: -2.4, halfWidth: 1.5, cleared: false },
      { s: L * 0.54, lat: 2.3, halfWidth: 1.5, cleared: false },
      { s: L * 0.74, lat: -2.2, halfWidth: 1.5, cleared: false }
    );

    // 2 Crosswind Zones in Sector 04 (Windy Ridge)
    this.crosswindZones.push(
      { sStart: L * 0.635, sEnd: L * 0.725, baseDir: 1, strength: 22 },
      { sStart: L * 0.745, sEnd: L * 0.815, baseDir: -1, strength: 26 }
    );

    // 2 Trail Photographers (Rock Arch exit + Windy Ridge kicker)
    this.photographers.push(
      { s: L * 0.435, side: -1, cooldown: 0, flashTimer: 0 },
      { s: L * 0.675, side: 1, cooldown: 0, flashTimer: 0 }
    );

    // 3 Hairpin Switchbacks
    this.hairpins.push(
      { s: L * 0.375, turnDir: -1 },
      { s: L * 0.735, turnDir: -1 },
      { s: L * 0.815, turnDir: -1 }
    );
  }

  worldToMinimap(pos: THREE.Vector3): [number, number] {
    const spanX = this.maxX - this.minX;
    const spanZ = this.maxZ - this.minZ;
    const span = Math.max(spanX, spanZ);
    const padX = (span - spanX) * 0.5;
    const padZ = (span - spanZ) * 0.5;
    const nx = ((pos.x - this.minX + padX) / span) * 86 + 7;
    const ny = ((pos.z - this.minZ + padZ) / span) * 86 + 7;
    return [nx, ny];
  }

  getSector(s: number): DownhillSectorInfo {
    const ratio = THREE.MathUtils.clamp(s / Math.max(1, this.length), 0, 1);
    if (ratio >= 0.82) return DOWNHILL_SECTORS[4];
    if (ratio >= 0.62) return DOWNHILL_SECTORS[3];
    if (ratio >= 0.40) return DOWNHILL_SECTORS[2];
    if (ratio >= 0.17) return DOWNHILL_SECTORS[1];
    return DOWNHILL_SECTORS[0];
  }

  getRampHeight(s: number, lat: number): number {
    for (const r of this.ramps) {
      const ds = s - r.s;
      if (ds >= -r.length && ds <= 0 && Math.abs(lat - r.lat) <= r.halfWidth) {
        const u = (ds + r.length) / r.length; // 0 -> 1 at lip
        return r.height * u;
      }
    }
    return 0;
  }

  getBridgeHeight(s: number, lat: number): number {
    for (const br of this.woodBridges) {
      if (s >= br.sStart && s <= br.sEnd && Math.abs(lat - br.latCenter) <= br.halfWidth) {
        return 0.21;
      }
    }
    return 0;
  }

  getSurface(s: number, lat: number): DownhillSurface {
    for (const br of this.woodBridges) {
      if (s >= br.sStart && s <= br.sEnd && Math.abs(lat - br.latCenter) <= br.halfWidth) {
        return 'wood_bridge';
      }
    }
    for (const r of this.ramps) {
      if (s >= r.s - r.length && s <= r.s && Math.abs(lat - r.lat) <= r.halfWidth) {
        return 'wood_ramp';
      }
    }
    for (const st of this.streamZones) {
      if (s >= st.sStart && s <= st.sEnd && lat >= st.latMin && lat <= st.latMax) {
        return 'stream';
      }
    }
    for (const md of this.mudZones) {
      if (s >= md.sStart && s <= md.sEnd && lat >= md.latMin && lat <= md.latMax) {
        return 'mud';
      }
    }
    for (const rg of this.rockGardenZones) {
      if (s >= rg.sStart && s <= rg.sEnd) {
        return 'rock_garden';
      }
    }
    const hw = this.getHalfWidthAt(s);
    if (Math.abs(lat) > hw * 0.68) return 'loose_dirt';
    return 'hardpack';
  }

  getHalfWidthAt(s: number): number {
    const u = THREE.MathUtils.clamp(s / Math.max(1, this.length), 0, 1);
    const f = u * SAMPLE_COUNT;
    const i0 = Math.min(SAMPLE_COUNT - 1, Math.floor(f));
    const t = f - i0;
    return THREE.MathUtils.lerp(this.samples[i0].halfWidth, this.samples[i0 + 1].halfWidth, t);
  }

  getCrosswind(s: number, elapsed: number): { active: boolean; speedKmh: number; dir: -1 | 1; force: number } {
    for (const cw of this.crosswindZones) {
      if (s >= cw.sStart && s <= cw.sEnd) {
        // 5s gust cycle
        const gust = 0.55 + 0.45 * Math.sin(elapsed * 1.25 + cw.sStart * 0.01);
        const speedKmh = Math.round(cw.strength * gust);
        const force = cw.baseDir * (0.9 + 1.45 * gust);
        return { active: true, speedKmh, dir: cw.baseDir, force };
      }
    }
    return { active: false, speedKmh: 0, dir: 1, force: 0 };
  }

  samplePose(s: number, lat: number, out: DownhillSample, includeRamp = true): void {
    const clampedS = THREE.MathUtils.clamp(s, 0, this.length);
    const u = clampedS / Math.max(1, this.length);
    const f = u * SAMPLE_COUNT;
    const i0 = Math.min(SAMPLE_COUNT - 1, Math.floor(f));
    const i1 = i0 + 1;
    const t = f - i0;

    const a = this.samples[i0];
    const b = this.samples[i1];

    out.pos.lerpVectors(a.pos, b.pos, t);
    out.tangent.lerpVectors(a.tangent, b.tangent, t).normalize();
    out.right.lerpVectors(a.right, b.right, t).normalize();
    out.up.crossVectors(out.right, out.tangent).normalize();

    out.slope = THREE.MathUtils.lerp(a.slope, b.slope, t);
    out.curvature = THREE.MathUtils.lerp(a.curvature, b.curvature, t);
    out.bankAngle = THREE.MathUtils.lerp(a.bankAngle, b.bankAngle, t);
    out.halfWidth = THREE.MathUtils.lerp(a.halfWidth, b.halfWidth, t);

    const bankLat = THREE.MathUtils.clamp(lat, -out.halfWidth, out.halfWidth);
    const overLeft = Math.max(0, -out.halfWidth - lat);
    const overRight = Math.max(0, lat - out.halfWidth);
    const vergeOffset = overLeft * 0.22 - overRight * 0.2;
    const bankLift = Math.sin(out.bankAngle) * bankLat + vergeOffset;
    const rampLift = includeRamp ? this.getRampHeight(clampedS, lat) : 0;
    const bridgeLift = includeRamp ? this.getBridgeHeight(clampedS, lat) : 0;
    out.pos.addScaledVector(out.right, lat);
    out.pos.y += bankLift + rampLift + bridgeLift;

    out.surface = this.getSurface(clampedS, lat);
    out.sectorId = this.getSector(clampedS).id;
    out.elevation = Math.max(0, out.pos.y);
  }

  isClearOfTrack(x: number, z: number, minClearance: number): boolean {
    const minSq = minClearance * minClearance;
    for (let i = 0; i <= SAMPLE_COUNT; i += 2) {
      const p = this.samples[i].pos;
      const dx = x - p.x;
      const dz = z - p.z;
      if (dx * dx + dz * dz < minSq) return false;
    }
    return true;
  }
}
