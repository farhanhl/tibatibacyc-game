export interface ObbCollider {
  x: number;
  z: number;
  halfW: number;
  halfL: number;
  rotY: number;
}

export interface CircleCollider2D {
  x: number;
  z: number;
  r: number;
}

export function wrapTrackDelta(a: number, b: number, length: number): number {
  let d = a - b;
  const half = length * 0.5;
  if (d > half) d -= length;
  else if (d < -half) d += length;
  return d;
}

export function wrapTrackAbsDist(a: number, b: number, length: number): number {
  return Math.abs(wrapTrackDelta(a, b, length));
}

export function getPolyFootprintHalfExtents(
  rawWidth: number,
  rawDepth: number,
  scale: number,
  rotY: number
): { hx: number; hz: number } {
  const halfW = rawWidth * 0.5 * scale;
  const halfD = rawDepth * 0.5 * scale;
  return Math.abs(Math.sin(rotY)) > 0.5
    ? { hx: halfD, hz: halfW }
    : { hx: halfW, hz: halfD };
}

export function obbIntersectsCircle(
  cx: number,
  cz: number,
  radius: number,
  obb: ObbCollider
): boolean {
  const cos = Math.cos(obb.rotY);
  const sin = Math.sin(obb.rotY);
  const dx = cx - obb.x;
  const dz = cz - obb.z;
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;
  const clampedX = Math.max(-obb.halfW, Math.min(obb.halfW, lx));
  const clampedZ = Math.max(-obb.halfL, Math.min(obb.halfL, lz));
  const ox = lx - clampedX;
  const oz = lz - clampedZ;
  return ox * ox + oz * oz < radius * radius;
}

export function resolveCircleVsObb(
  cx: number,
  cz: number,
  radius: number,
  obb: ObbCollider
): { hit: boolean; x: number; z: number; nx: number; nz: number; pen: number } {
  const cos = Math.cos(obb.rotY);
  const sin = Math.sin(obb.rotY);
  const dx = cx - obb.x;
  const dz = cz - obb.z;
  const lx = dx * cos - dz * sin;
  const lz = dx * sin + dz * cos;

  const clampedX = Math.max(-obb.halfW, Math.min(obb.halfW, lx));
  const clampedZ = Math.max(-obb.halfL, Math.min(obb.halfL, lz));
  const ox = lx - clampedX;
  const oz = lz - clampedZ;
  const distSq = ox * ox + oz * oz;

  if (distSq >= radius * radius) {
    return { hit: false, x: cx, z: cz, nx: 0, nz: 0, pen: 0 };
  }

  let lnx = 0;
  let lnz = 0;
  let pen = 0;
  let newLx = lx;
  let newLz = lz;

  if (distSq > 1e-6) {
    const dist = Math.sqrt(distSq);
    lnx = ox / dist;
    lnz = oz / dist;
    pen = radius - dist;
    newLx = clampedX + lnx * radius;
    newLz = clampedZ + lnz * radius;
  } else {
    const penX = obb.halfW + radius - Math.abs(lx);
    const penZ = obb.halfL + radius - Math.abs(lz);
    if (penX < penZ) {
      lnx = lx >= 0 ? 1 : -1;
      lnz = 0;
      pen = penX;
      newLx = lnx * (obb.halfW + radius);
    } else {
      lnx = 0;
      lnz = lz >= 0 ? 1 : -1;
      pen = penZ;
      newLz = lnz * (obb.halfL + radius);
    }
  }

  const wx = obb.x + newLx * cos + newLz * sin;
  const wz = obb.z - newLx * sin + newLz * cos;
  const nx = lnx * cos + lnz * sin;
  const nz = -lnx * sin + lnz * cos;
  return { hit: true, x: wx, z: wz, nx, nz, pen };
}

export class SpatialCircleGrid {
  private readonly cellSize: number;
  private readonly cells = new Map<number, CircleCollider2D[]>();
  private readonly seen = new Set<CircleCollider2D>();

  constructor(cellSize = 24) {
    this.cellSize = cellSize;
  }

  private key(cx: number, cz: number): number {
    return ((cx + 2048) << 12) | ((cz + 2048) & 0xfff);
  }

  public add(c: CircleCollider2D): void {
    const minX = Math.floor((c.x - c.r) / this.cellSize);
    const maxX = Math.floor((c.x + c.r) / this.cellSize);
    const minZ = Math.floor((c.z - c.r) / this.cellSize);
    const maxZ = Math.floor((c.z + c.r) / this.cellSize);
    for (let gx = minX; gx <= maxX; gx++) {
      for (let gz = minZ; gz <= maxZ; gz++) {
        const k = this.key(gx, gz);
        let bucket = this.cells.get(k);
        if (!bucket) {
          bucket = [];
          this.cells.set(k, bucket);
        }
        bucket.push(c);
      }
    }
  }

  public query(x: number, z: number, radius: number, out: CircleCollider2D[]): CircleCollider2D[] {
    out.length = 0;
    const minX = Math.floor((x - radius) / this.cellSize);
    const maxX = Math.floor((x + radius) / this.cellSize);
    const minZ = Math.floor((z - radius) / this.cellSize);
    const maxZ = Math.floor((z + radius) / this.cellSize);
    if (minX === maxX && minZ === maxZ) {
      const bucket = this.cells.get(this.key(minX, minZ));
      if (bucket) {
        for (let i = 0; i < bucket.length; i++) {
          out.push(bucket[i]);
        }
      }
      return out;
    }
    this.seen.clear();
    for (let gx = minX; gx <= maxX; gx++) {
      for (let gz = minZ; gz <= maxZ; gz++) {
        const bucket = this.cells.get(this.key(gx, gz));
        if (!bucket) continue;
        for (let i = 0; i < bucket.length; i++) {
          const item = bucket[i];
          if (!this.seen.has(item)) {
            this.seen.add(item);
            out.push(item);
          }
        }
      }
    }
    return out;
  }
}

export interface NpcKnockdownState {
  state: 'none' | 'falling' | 'down' | 'getting_up';
  timer: number;
  cooldown: number;
  dirX: number;
  dirZ: number;
  offsetX: number;
  offsetZ: number;
  fallAngle: number;
  yOffset: number;
}

export function createNpcKnockdown(): NpcKnockdownState {
  return {
    state: 'none',
    timer: 0,
    cooldown: 0,
    dirX: 0,
    dirZ: 1,
    offsetX: 0,
    offsetZ: 0,
    fallAngle: 0,
    yOffset: 0,
  };
}

export function triggerNpcKnockdown(k: NpcKnockdownState, dirX: number, dirZ: number): void {
  const len = Math.hypot(dirX, dirZ);
  if (len > 0.001) {
    k.dirX = dirX / len;
    k.dirZ = dirZ / len;
  } else {
    k.dirX = 0;
    k.dirZ = 1;
  }
  k.state = 'falling';
  k.timer = 0;
}

export function stepNpcKnockdown(k: NpcKnockdownState, dt: number): boolean {
  if (k.cooldown > 0) {
    k.cooldown = Math.max(0, k.cooldown - dt);
  }
  if (k.state === 'none') {
    if (k.offsetX !== 0 || k.offsetZ !== 0) {
      const decay = Math.exp(-2.0 * dt);
      k.offsetX *= decay;
      k.offsetZ *= decay;
      if (Math.abs(k.offsetX) < 0.004) k.offsetX = 0;
      if (Math.abs(k.offsetZ) < 0.004) k.offsetZ = 0;
    }
    k.fallAngle = 0;
    k.yOffset = 0;
    return false;
  }

  k.timer += dt;
  if (k.state === 'falling') {
    const dur = 0.28;
    const t = Math.min(1, k.timer / dur);
    const u = 1 - (1 - t) * (1 - t);
    k.fallAngle = u * (Math.PI * 0.47);
    k.offsetX = k.dirX * (1.05 * u);
    k.offsetZ = k.dirZ * (1.05 * u);
    k.yOffset = Math.sin(t * Math.PI) * 0.14 + u * 0.10;
    if (k.timer >= dur) {
      k.state = 'down';
      k.timer = 0;
    }
    return true;
  }

  if (k.state === 'down') {
    const dur = 2.2;
    k.fallAngle = Math.PI * 0.47 + Math.sin(k.timer * 5.0) * 0.02;
    k.yOffset = 0.10;
    if (k.timer >= dur) {
      k.state = 'getting_up';
      k.timer = 0;
    }
    return true;
  }

  // getting_up
  const dur = 0.90;
  const t = Math.min(1, k.timer / dur);
  const u = t * t * (3 - 2 * t);
  k.fallAngle = (1 - u) * (Math.PI * 0.47);
  k.yOffset = (1 - u) * 0.10;
  if (k.timer >= dur) {
    k.state = 'none';
    k.timer = 0;
    k.cooldown = 2.0;
    k.fallAngle = 0;
    k.yOffset = 0;
  }
  return true;
}
