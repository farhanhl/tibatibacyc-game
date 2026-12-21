import * as THREE from 'three';
import { CoastalSample, CoastalSurface } from '../../core/types';

export interface CoastalSectorInfo {
  id: number;
  labelKey:
    | 'coastal_sector_1'
    | 'coastal_sector_2'
    | 'coastal_sector_3'
    | 'coastal_sector_4'
    | 'coastal_sector_5';
  startRatio: number;
}

export const COASTAL_SECTORS: readonly CoastalSectorInfo[] = [
  { id: 0, labelKey: 'coastal_sector_1', startRatio: 0.0 },
  { id: 1, labelKey: 'coastal_sector_2', startRatio: 0.175 },
  { id: 2, labelKey: 'coastal_sector_3', startRatio: 0.40 },
  { id: 3, labelKey: 'coastal_sector_4', startRatio: 0.60 },
  { id: 4, labelKey: 'coastal_sector_5', startRatio: 0.80 },
];

export interface CoastalLogHazard {
  s: number;
  lat: number;
  halfWidth: number;
  radius: number;
  hitCooldown: number;
  clearCooldown: number;
}

export interface CoastalSandPocket {
  sStart: number;
  sEnd: number;
  latMin: number;
  latMax: number;
}

export interface CoastalWoodBridge {
  sStart: number;
  sEnd: number;
  latCenter: number;
  halfWidth: number;
}

export interface CoastalWildlife {
  kind: 'dog' | 'chicken' | 'pig';
  s: number;
  lat: number;
  dir: 1 | -1;
  speed: number;
  hitCooldown: number;
  dodgeCooldown: number;
}

export interface CoastalWindZone {
  sStart: number;
  sEnd: number;
  dir: -1 | 1;
  speedKmh: number;
}

export class CoastalGravelTrack {
  public readonly curve: THREE.CatmullRomCurve3;
  public readonly length: number;
  public readonly rockArchS: number;
  public readonly photoS: number;
  public readonly woodBridge: CoastalWoodBridge;
  public readonly sandPockets: CoastalSandPocket[] = [];
  public readonly driftwoodLogs: CoastalLogHazard[] = [];
  public readonly wildlife: CoastalWildlife[] = [];
  public readonly windZones: CoastalWindZone[] = [];
  public readonly crocodiles: Array<{ s: number; lat: number; yaw: number }> = [];

  private readonly worldUp = new THREE.Vector3(0, 1, 0);
  private readonly tmpTan = new THREE.Vector3();
  private readonly tmpNext = new THREE.Vector3();

  constructor() {
    // Closed coastal loop (~2,400m) wrapping a turquoise bay on the left (-X/center)
    // and coastal cliffs/village on the outside
    const rawPts: THREE.Vector3[] = [
      new THREE.Vector3(0, 0.35, 220),     // 01 Harbor Pier Start/Finish
      new THREE.Vector3(0, 0.35, 60),
      new THREE.Vector3(28, 0.32, -110),   // Heading into Coconut Beach
      new THREE.Vector3(145, 0.28, -245),  // 02 Coconut Sand Strip
      new THREE.Vector3(310, 0.28, -295),
      new THREE.Vector3(465, 0.28, -215),
      new THREE.Vector3(520, 0.25, -55),   // 03 Mangrove Ford
      new THREE.Vector3(485, 0.28, 115),
      new THREE.Vector3(445, 4.2, 185),    // Smooth climb entry apron
      new THREE.Vector3(380, 14.5, 250),   // 04 Coral Arch Climb (+8% grade)
      new THREE.Vector3(240, 30.0, 330),   // Peak near Rock Arch
      new THREE.Vector3(100, 15.0, 352),   // Fast Berm Descent
      new THREE.Vector3(20, 4.8, 332),     // Smooth descent exit apron
      new THREE.Vector3(-40, 1.2, 300),    // 05 Coastal Village Sprint
      new THREE.Vector3(-55, 0.45, 250),
    ];

    this.curve = new THREE.CatmullRomCurve3(rawPts, true, 'catmullrom', 0.45);
    this.length = this.curve.getLength();

    this.rockArchS = this.length * 0.69;
    this.photoS = this.rockArchS + 8;

    this.woodBridge = {
      sStart: this.length * 0.45,
      sEnd: this.length * 0.52,
      latCenter: 3.3,
      halfWidth: 1.25,
    };

    this.sandPockets = [
      { sStart: this.length * 0.21, sEnd: this.length * 0.26, latMin: -4.8, latMax: 0.4 },
      { sStart: this.length * 0.30, sEnd: this.length * 0.35, latMin: -1.0, latMax: 4.8 },
    ];

    this.driftwoodLogs = [
      { s: this.length * 0.28, lat: -1.2, halfWidth: 1.25, radius: 0.55, hitCooldown: 0, clearCooldown: 0 },
      { s: this.length * 0.43, lat: 1.0, halfWidth: 1.25, radius: 0.55, hitCooldown: 0, clearCooldown: 0 },
      { s: this.length * 0.56, lat: -1.5, halfWidth: 1.25, radius: 0.55, hitCooldown: 0, clearCooldown: 0 },
    ];

    this.wildlife = [
      { kind: 'dog', s: this.length * 0.24, lat: -2.0, dir: 1, speed: 3.0, hitCooldown: 0, dodgeCooldown: 0 },
      { kind: 'chicken', s: this.length * 0.84, lat: 1.8, dir: -1, speed: 2.2, hitCooldown: 0, dodgeCooldown: 0 },
      { kind: 'pig', s: this.length * 0.90, lat: -1.8, dir: 1, speed: 2.6, hitCooldown: 0, dodgeCooldown: 0 },
    ];

    this.crocodiles = [
      { s: this.length * 0.47, lat: -6.8, yaw: 1.1 },
      { s: this.length * 0.505, lat: -7.0, yaw: 1.7 },
    ];

    this.windZones = [
      { sStart: this.length * 0.20, sEnd: this.length * 0.38, dir: 1, speedKmh: 26 },
      { sStart: this.length * 0.64, sEnd: this.length * 0.77, dir: -1, speedKmh: 34 },
    ];
  }

  public wrapS(s: number): number {
    const l = this.length;
    return ((s % l) + l) % l;
  }

  public getHalfWidthAt(s: number): number {
    const ratio = this.wrapS(s) / this.length;
    const smooth = (edge: number, w0: number, w1: number): number => {
      const t = THREE.MathUtils.clamp((ratio - (edge - 0.03)) / 0.06, 0, 1);
      const u = t * t * (3 - 2 * t);
      return THREE.MathUtils.lerp(w0, w1, u);
    };
    if (ratio < 0.13) return 4.6;
    if (ratio < 0.19) return smooth(0.16, 4.6, 5.0);
    if (ratio < 0.37) return 5.0;
    if (ratio < 0.43) return smooth(0.40, 5.0, 5.2);
    if (ratio < 0.57) return 5.2;
    if (ratio < 0.63) return smooth(0.60, 5.2, 4.2);
    if (ratio < 0.77) return 4.2;
    if (ratio < 0.83) return smooth(0.80, 4.2, 4.6);
    return 4.6;
  }

  public getBankAngleAt(s: number): number {
    const ratio = this.wrapS(s) / this.length;
    const tIn = THREE.MathUtils.clamp((ratio - 0.69) / 0.06, 0, 1);
    const tOut = THREE.MathUtils.clamp((0.82 - ratio) / 0.06, 0, 1);
    const uIn = tIn * tIn * (3 - 2 * tIn);
    const uOut = tOut * tOut * (3 - 2 * tOut);
    return -0.22 * Math.min(uIn, uOut);
  }

  public getSectorAt(s: number): CoastalSectorInfo {
    const ratio = this.wrapS(s) / this.length;
    let best = COASTAL_SECTORS[0];
    for (const sec of COASTAL_SECTORS) {
      if (ratio >= sec.startRatio) best = sec;
    }
    return best;
  }

  public getSurfaceAt(s: number, lat = 0): CoastalSurface {
    const ws = this.wrapS(s);
    const ratio = ws / this.length;

    if (
      ws >= this.woodBridge.sStart &&
      ws <= this.woodBridge.sEnd &&
      Math.abs(lat - this.woodBridge.latCenter) <= this.woodBridge.halfWidth
    ) {
      return 'wood_pier';
    }

    if (ratio < 0.14 || ratio >= 0.94) return 'wood_pier';
    if (ratio < 0.175 || ratio >= 0.84) return 'asphalt';
    if (ratio < 0.40) {
      for (const p of this.sandPockets) {
        if (ws >= p.sStart && ws <= p.sEnd && lat >= p.latMin && lat <= p.latMax) {
          return 'sand';
        }
      }
      return lat < -1.0 ? 'sand' : 'gravel';
    }
    if (ratio < 0.56) {
      return ws >= this.woodBridge.sStart - 25 && ws <= this.woodBridge.sEnd + 25 ? 'mud_water' : 'gravel';
    }
    return 'gravel';
  }

  public getWindAt(s: number): { dir: number; speedKmh: number } {
    const ws = this.wrapS(s);
    for (const z of this.windZones) {
      if (ws >= z.sStart && ws <= z.sEnd) {
        return { dir: z.dir, speedKmh: z.speedKmh };
      }
    }
    return { dir: 1, speedKmh: 8 };
  }

  public sampleAt(s: number, out: CoastalSample): CoastalSample {
    const ws = this.wrapS(s);
    const u = ws / this.length;
    const uNext = ((ws + 2.0) % this.length) / this.length;
    this.curve.getPointAt(u, out.pos);
    this.curve.getPointAt(uNext, this.tmpNext);
    out.pos.y = Math.max(0.20, out.pos.y);
    this.tmpNext.y = Math.max(0.20, this.tmpNext.y);
    this.tmpTan.subVectors(this.tmpNext, out.pos).normalize();

    out.tangent.copy(this.tmpTan);
    out.right.crossVectors(out.tangent, this.worldUp).normalize();
    out.up.crossVectors(out.right, out.tangent).normalize();
    out.slope = THREE.MathUtils.clamp(out.tangent.y, -0.35, 0.35);
    out.halfWidth = this.getHalfWidthAt(ws);
    out.surface = this.getSurfaceAt(ws, 0);
    out.sectorId = this.getSectorAt(ws).id;
    out.bankAngle = this.getBankAngleAt(ws);
    out.elevation = out.pos.y;
    return out;
  }

  public getMinimapPoints(count = 140): Array<[number, number]> {
    const pts: Array<[number, number]> = [];
    for (let i = 0; i < count; i++) {
      const p = this.curve.getPointAt(i / count);
      pts.push([p.x, p.z]);
    }
    return pts;
  }
}
