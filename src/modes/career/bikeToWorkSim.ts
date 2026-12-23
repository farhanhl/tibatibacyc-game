import * as THREE from 'three';
import { FreeRoamWorld } from '../freeroam/freeroam';
import { t } from '../../core/i18n';
import { CAREER_DIFFICULTY_CONFIG } from '../../core/difficulty';
import {
  instantiatePolyCharacter,
  instantiatePolyStatic,
  loadPolyAsset,
  POLY_CHARACTERS,
  POLY_UTILITIES,
  PolyCharacterInstance,
} from '../../assets/polyMollyAssets';
import { BikeType, CareerDifficulty, DownhillMedal } from '../../core/types';

export interface CareerMinimapPin {
  x: number;
  z: number;
  color: string;
  kind: 'pickup' | 'dropoff' | 'rival' | 'coffee';
}

export interface BikeToWorkCallbacks {
  onCheckpoint: (idx: number, total: number) => void;
  onCoffeeGrab: () => void;
  onPuddleSplash: (neatness: number) => void;
  onNeatnessDrop: (reason: 'traffic' | 'bump' | 'sweat', neatness: number) => void;
  onConeHit: () => void;
  onFinish: (arrivedOnTime: boolean) => void;
}

interface CommuteRoute {
  id: string;
  destKey: string;
  startX: number;
  startZ: number;
  startYaw: number;
  checkpoints: ReadonlyArray<{ x: number; z: number }>;
  destX: number;
  destZ: number;
  coffeeX: number;
  coffeeZ: number;
  coffeeName: string;
  puddles: ReadonlyArray<{ x: number; z: number; r: number }>;
  roadworks: ReadonlyArray<{ x: number; z: number; rotY: number }>;
}

const COMMUTE_ROUTES: readonly CommuteRoute[] = [
  {
    id: 'kawasan_pabrik',
    destKey: 'btw_dest_factory',
    startX: -14,
    startZ: 235,
    startYaw: Math.PI,
    checkpoints: [
      { x: 0, z: 120 },
      { x: 8, z: -20 },
      { x: 140, z: -140 },
    ],
    destX: 262,
    destZ: -185,
    coffeeX: -11,
    coffeeZ: 34,
    coffeeName: 'Kopi Tiba-Tiba',
    puddles: [
      { x: -3.5, z: 165, r: 2.3 },
      { x: 3.5, z: 68, r: 2.2 },
      { x: -3.2, z: -75, r: 2.4 },
      { x: 75, z: -140, r: 2.0 },
      { x: 276.5, z: -120, r: 2.3 },
    ],
    roadworks: [
      { x: 3.0, z: 18, rotY: 0 },
      { x: 195, z: -141.3, rotY: Math.PI * 0.5 },
    ],
  },
  {
    id: 'menara_kantor',
    destKey: 'btw_dest_office',
    startX: -245,
    startZ: 12,
    startYaw: Math.PI * 0.5,
    checkpoints: [
      { x: -120, z: 0 },
      { x: 0, z: -90 },
      { x: 0, z: -215 },
    ],
    destX: 46,
    destZ: -268,
    coffeeX: 18,
    coffeeZ: -68,
    coffeeName: 'Warung Patriot',
    puddles: [
      { x: -180, z: 3.5, r: 2.3 },
      { x: -55, z: -3.5, r: 2.2 },
      { x: 3.2, z: -135, r: 2.4 },
      { x: -3.2, z: -195, r: 2.1 },
    ],
    roadworks: [
      { x: -85, z: 3.0, rotY: Math.PI * 0.5 },
      { x: 3.0, z: -165, rotY: 0 },
    ],
  },
  {
    id: 'rs_bekasi',
    destKey: 'btw_dest_hospital',
    startX: 255,
    startZ: -8,
    startYaw: -Math.PI * 0.5,
    checkpoints: [
      { x: 130, z: 0 },
      { x: 0, z: 10 },
      { x: 0, z: 75 },
    ],
    destX: -16,
    destZ: 95,
    coffeeX: 264,
    coffeeZ: 120,
    coffeeName: 'Kedai Galaxy',
    puddles: [
      { x: 195, z: -3.5, r: 2.3 },
      { x: 78, z: 3.5, r: 2.2 },
      { x: -3.5, z: 42, r: 2.4 },
    ],
    roadworks: [
      { x: 102, z: -3.0, rotY: Math.PI * 0.5 },
      { x: -3.0, z: 58, rotY: 0 },
    ],
  },
  {
    id: 'stasiun_lrt',
    destKey: 'btw_dest_lrt',
    startX: -120,
    startZ: 130,
    startYaw: Math.PI * 0.5,
    checkpoints: [
      { x: -12, z: 120 },
      { x: 0, z: 0 },
      { x: 125, z: 0 },
    ],
    destX: 244,
    destZ: 10,
    coffeeX: -11,
    coffeeZ: 34,
    coffeeName: 'Kopi Tiba-Tiba',
    puddles: [
      { x: -85, z: 130, r: 2.2 },
      { x: -3.5, z: 62, r: 2.3 },
      { x: 64, z: 3.5, r: 2.4 },
      { x: 185, z: -3.2, r: 2.2 },
    ],
    roadworks: [
      { x: -45, z: 130, rotY: Math.PI * 0.5 },
      { x: 88, z: 3.0, rotY: Math.PI * 0.5 },
    ],
  },
];

// 07:15 -> 08:00 (45 in-game min), cutoff 08:15 (60 in-game min)
const START_CLOCK_MIN = 7 * 60 + 15; // 435
const DEADLINE_CLOCK_MIN = 8 * 60; // 480
const CUTOFF_CLOCK_MIN = 8 * 60 + 15; // 495

export class BikeToWorkController {
  public readonly group = new THREE.Group();
  public difficulty: CareerDifficulty = 'medium';
  public clockMinutes = START_CLOCK_MIN;
  public neatness = 1.0;
  public checkpointIdx = 0;
  public grabbedCoffee = false;
  public coffeeProgress = 0;
  public arrived = false;
  public arrivedOnTime = false;
  public finished = false;
  public noFallClean = true;
  public routeIdx = 0;

  private cpRing!: THREE.Mesh;
  private cpBeam!: THREE.Mesh;
  private destRing!: THREE.Mesh;
  private destBeam!: THREE.Mesh;
  private destNpc: PolyCharacterInstance | null = null;
  private coffeeRing!: THREE.Mesh;
  private coffeeBeam!: THREE.Mesh;
  private puddleMeshes: THREE.Mesh[] = [];
  private puddleCooldowns: number[] = [];
  private roadworkGroups: THREE.Group[] = [];
  private roadworkCooldown = 0;
  private sweatToastCooldown = 0;
  private disposed = false;

  constructor(world: FreeRoamWorld) {
    this.group.visible = false;
    world.group.add(this.group);
    this.buildMarkers();
  }

  private buildMarkers(): void {
    const ringGeo = new THREE.TorusGeometry(2.5, 0.14, 8, 28);
    ringGeo.rotateX(Math.PI / 2);
    const beamGeo = new THREE.CylinderGeometry(0.36, 0.75, 16, 12, 1, true);

    this.cpRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.92 })
    );
    this.cpRing.position.y = 0.25;
    this.cpBeam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: 0x38bdf8,
        transparent: true,
        opacity: 0.2,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.cpBeam.position.y = 8;
    this.cpRing.visible = false;
    this.cpBeam.visible = false;
    this.group.add(this.cpRing, this.cpBeam);

    this.destRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0x22c55e, transparent: true, opacity: 0.95 })
    );
    this.destRing.position.y = 0.25;
    this.destBeam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: 0x22c55e,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.destBeam.position.y = 8;
    this.destRing.visible = false;
    this.destBeam.visible = false;
    this.group.add(this.destRing, this.destBeam);

    void loadPolyAsset(POLY_CHARACTERS.maleTraveller)
      .then((tpl) => {
        if (this.disposed) return;
        const ch = instantiatePolyCharacter(tpl, 'wave', 0.96, 1.0);
        ch.group.position.set(0, 0.16, 0);
        ch.group.visible = false;
        this.group.add(ch.group);
        this.destNpc = ch;
      })
      .catch(() => {});

    this.coffeeRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.9 })
    );
    this.coffeeRing.position.y = 0.25;
    this.coffeeBeam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        transparent: true,
        opacity: 0.18,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.coffeeBeam.position.y = 8;
    this.coffeeRing.visible = false;
    this.coffeeBeam.visible = false;
    this.group.add(this.coffeeRing, this.coffeeBeam);

    const puddleMat = new THREE.MeshStandardMaterial({
      color: 0x385870,
      roughness: 0.08,
      metalness: 0.35,
      transparent: true,
      opacity: 0.72,
      polygonOffset: true,
      polygonOffsetFactor: -2,
      polygonOffsetUnits: -2,
    });
    for (let i = 0; i < 6; i++) {
      const m = new THREE.Mesh(new THREE.CircleGeometry(2.3, 18), puddleMat);
      m.rotation.x = -Math.PI / 2;
      m.position.y = 0.068;
      m.visible = false;
      this.group.add(m);
      this.puddleMeshes.push(m);
      this.puddleCooldowns.push(0);
    }

    for (let i = 0; i < 2; i++) {
      const rw = new THREE.Group();
      rw.visible = false;
      this.group.add(rw);
      this.roadworkGroups.push(rw);
      void Promise.all([
        loadPolyAsset(POLY_UTILITIES.trafficCone),
        loadPolyAsset(POLY_UTILITIES.triangleSignBoardWarning),
      ])
        .then(([coneTpl, signTpl]) => {
          if (this.disposed) return;
          for (const offset of [-1.0, 1.0]) {
            const c = instantiatePolyStatic(coneTpl, 0.95).group;
            c.position.set(offset, 0.02, 0);
            rw.add(c);
          }
          const s = instantiatePolyStatic(signTpl, 0.95).group;
          s.position.set(0, 0.02, 1.25);
          rw.add(s);
        })
        .catch(() => {});
    }
  }

  public getCurrentRoute(): CommuteRoute {
    return COMMUTE_ROUTES[this.routeIdx];
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public getSpawnPose(): { x: number; z: number; yaw: number } {
    const r = this.getCurrentRoute();
    return { x: r.startX, z: r.startZ, yaw: r.startYaw };
  }

  public reset(difficulty: CareerDifficulty = 'medium'): void {
    this.difficulty = difficulty;
    this.routeIdx = (this.routeIdx + 1 + Math.floor(Math.random() * 2)) % COMMUTE_ROUTES.length;
    const r = this.getCurrentRoute();
    this.clockMinutes = START_CLOCK_MIN;
    this.neatness = 1.0;
    this.checkpointIdx = 0;
    this.grabbedCoffee = false;
    this.coffeeProgress = 0;
    this.arrived = false;
    this.arrivedOnTime = false;
    this.finished = false;
    this.noFallClean = true;
    this.roadworkCooldown = 0;
    this.sweatToastCooldown = 0;

    this.syncGoalMarkers();

    this.coffeeRing.position.set(r.coffeeX, 0.25, r.coffeeZ);
    this.coffeeBeam.position.set(r.coffeeX, 8, r.coffeeZ);
    this.coffeeRing.visible = true;
    this.coffeeBeam.visible = true;

    for (let i = 0; i < this.puddleMeshes.length; i++) {
      this.puddleCooldowns[i] = 0;
      const pd = r.puddles[i];
      if (pd) {
        const puddleRadius = pd.r * CAREER_DIFFICULTY_CONFIG[difficulty].bikeToWork.puddleRadiusMult;
        this.puddleMeshes[i].position.set(pd.x, 0.068, pd.z);
        this.puddleMeshes[i].scale.setScalar(puddleRadius / 2.3);
        this.puddleMeshes[i].visible = true;
      } else {
        this.puddleMeshes[i].visible = false;
      }
    }

    for (let i = 0; i < this.roadworkGroups.length; i++) {
      const rw = r.roadworks[i];
      if (rw) {
        this.roadworkGroups[i].position.set(rw.x, 0, rw.z);
        this.roadworkGroups[i].rotation.y = rw.rotY;
        this.roadworkGroups[i].visible = true;
      } else {
        this.roadworkGroups[i].visible = false;
      }
    }
  }

  private syncGoalMarkers(): void {
    const r = this.getCurrentRoute();
    const hasCp = this.checkpointIdx < r.checkpoints.length;
    if (hasCp) {
      const cp = r.checkpoints[this.checkpointIdx];
      this.cpRing.position.set(cp.x, 0.25, cp.z);
      this.cpBeam.position.set(cp.x, 8, cp.z);
      this.cpRing.visible = true;
      this.cpBeam.visible = true;
    } else {
      this.cpRing.visible = false;
      this.cpBeam.visible = false;
    }

    this.destRing.position.set(r.destX, 0.25, r.destZ);
    this.destBeam.position.set(r.destX, 8, r.destZ);
    this.destRing.visible = !hasCp;
    this.destBeam.visible = !hasCp;
    if (this.destNpc) {
      this.destNpc.group.position.set(r.destX + 1.6, 0.16, r.destZ);
      this.destNpc.group.rotation.y = -Math.PI * 0.5;
      this.destNpc.group.visible = true;
    }
  }

  public getClockText(): string {
    const total = Math.floor(this.clockMinutes);
    const hh = String(Math.floor(total / 60)).padStart(2, '0');
    const mm = String(total % 60).padStart(2, '0');
    return `${hh}:${mm}`;
  }

  public getMinutesToDeadline(): number {
    return DEADLINE_CLOCK_MIN - this.clockMinutes;
  }

  public getDestinationTitle(): string {
    return t(this.getCurrentRoute().destKey as Parameters<typeof t>[0]);
  }

  public getCompassTarget(): { x: number; z: number; label: string } {
    const r = this.getCurrentRoute();
    if (this.checkpointIdx < r.checkpoints.length) {
      const cp = r.checkpoints[this.checkpointIdx];
      return {
        x: cp.x,
        z: cp.z,
        label: t('btw_cp_label', { n: this.checkpointIdx + 1, total: r.checkpoints.length }),
      };
    }
    return { x: r.destX, z: r.destZ, label: this.getDestinationTitle() };
  }

  public getMinimapPins(): CareerMinimapPin[] {
    const r = this.getCurrentRoute();
    const pins: CareerMinimapPin[] = [];
    if (this.checkpointIdx < r.checkpoints.length) {
      const cp = r.checkpoints[this.checkpointIdx];
      pins.push({ x: cp.x, z: cp.z, color: '#38bdf8', kind: 'pickup' });
    }
    pins.push({ x: r.destX, z: r.destZ, color: '#22c55e', kind: 'dropoff' });
    if (!this.grabbedCoffee) {
      pins.push({ x: r.coffeeX, z: r.coffeeZ, color: '#f59e0b', kind: 'coffee' });
    }
    return pins;
  }

  public onTrafficBump(bikeType: BikeType, callbacks: BikeToWorkCallbacks): void {
    if (this.finished) return;
    this.noFallClean = false;
    const penMult = CAREER_DIFFICULTY_CONFIG[this.difficulty].bikeToWork.neatnessPenaltyMult;
    const mult = bikeType === 'commuter' || bikeType === 'seli' || bikeType === 'kopling' ? 0.78 : 1.0;
    this.neatness = Math.max(0, this.neatness - 0.22 * mult * penMult);
    callbacks.onNeatnessDrop('traffic', this.neatness);
  }

  public onSpeedBumpHit(callbacks: BikeToWorkCallbacks): void {
    if (this.finished) return;
    const penMult = CAREER_DIFFICULTY_CONFIG[this.difficulty].bikeToWork.neatnessPenaltyMult;
    this.neatness = Math.max(0, this.neatness - 0.05 * penMult);
    callbacks.onNeatnessDrop('bump', this.neatness);
  }

  public onWaterSplash(bikeType: BikeType, callbacks: BikeToWorkCallbacks): void {
    if (this.finished) return;
    const penMult = CAREER_DIFFICULTY_CONFIG[this.difficulty].bikeToWork.neatnessPenaltyMult;
    const mult = bikeType === 'commuter' || bikeType === 'seli' || bikeType === 'kopling' ? 0.75 : 1.0;
    this.neatness = Math.max(0, this.neatness - 0.16 * mult * penMult);
    callbacks.onPuddleSplash(this.neatness);
  }

  public updateVisuals(dt: number, elapsed: number, viewX?: number, viewZ?: number): void {
    const pulse = 1 + Math.sin(elapsed * 4.5) * 0.08;
    this.cpRing.scale.setScalar(pulse);
    this.destRing.scale.setScalar(pulse);
    this.coffeeRing.scale.setScalar(pulse);
    if (this.destNpc) {
      if (viewX === undefined || viewZ === undefined) {
        this.destNpc.mixer.update(dt);
      } else {
        const dx = this.destNpc.group.position.x - viewX;
        const dz = this.destNpc.group.position.z - viewZ;
        if (dx * dx + dz * dz <= 110 * 110) this.destNpc.mixer.update(dt);
      }
    }
  }

  public step(
    px: number,
    pz: number,
    speedAbs: number,
    hopY: number,
    stamina: number,
    sprinting: boolean,
    onFlyover: boolean,
    bikeType: BikeType,
    dt: number,
    elapsed: number,
    callbacks: BikeToWorkCallbacks
  ): { staminaBoost: number } {
    let staminaBoost = 0;
    if (this.finished) return { staminaBoost };

    const btwDiff = CAREER_DIFFICULTY_CONFIG[this.difficulty].bikeToWork;
    this.updateVisuals(dt, elapsed, px, pz);
    this.clockMinutes += dt * btwDiff.clockMinPerSec;

    if (this.clockMinutes >= CUTOFF_CLOCK_MIN) {
      this.finished = true;
      this.arrived = false;
      this.arrivedOnTime = false;
      callbacks.onFinish(false);
      return { staminaBoost };
    }

    if (this.roadworkCooldown > 0) this.roadworkCooldown = Math.max(0, this.roadworkCooldown - dt);
    if (this.sweatToastCooldown > 0) this.sweatToastCooldown = Math.max(0, this.sweatToastCooldown - dt);

    // Sweating penalty if sprinting on near-empty stamina
    if (sprinting && stamina < 0.2) {
      this.neatness = Math.max(0, this.neatness - 0.03 * btwDiff.neatnessPenaltyMult * dt);
      if (this.sweatToastCooldown <= 0) {
        this.sweatToastCooldown = 5.0;
        callbacks.onNeatnessDrop('sweat', this.neatness);
      }
    }

    const r = this.getCurrentRoute();

    // Puddles along road
    for (let i = 0; i < r.puddles.length; i++) {
      if (this.puddleCooldowns[i] > 0) this.puddleCooldowns[i] = Math.max(0, this.puddleCooldowns[i] - dt);
      const pd = r.puddles[i];
      if (!onFlyover && this.puddleCooldowns[i] <= 0 && hopY < 0.14 && speedAbs > 4.5) {
        if (Math.hypot(px - pd.x, pz - pd.z) < pd.r * btwDiff.puddleRadiusMult) {
          this.puddleCooldowns[i] = 2.5;
          const mult = bikeType === 'commuter' || bikeType === 'seli' || bikeType === 'kopling' ? 0.75 : 1.0;
          this.neatness = Math.max(0, this.neatness - 0.18 * mult * btwDiff.neatnessPenaltyMult);
          callbacks.onPuddleSplash(this.neatness);
        }
      }
    }

    // Roadwork bottlenecks
    if (!onFlyover && hopY < 0.60 && this.roadworkCooldown <= 0) {
      for (const rw of r.roadworks) {
        const dx = px - rw.x;
        const dz = pz - rw.z;
        const cos = Math.cos(rw.rotY);
        const sin = Math.sin(rw.rotY);
        const lx = dx * cos - dz * sin;
        const lz = dx * sin + dz * cos;
        if (Math.abs(lx) < 1.32 && lz > -0.55 && lz < 1.65) {
          this.roadworkCooldown = 2.0;
          this.noFallClean = false;
          this.neatness = Math.max(0, this.neatness - 0.12 * btwDiff.neatnessPenaltyMult);
          callbacks.onConeHit();
          break;
        }
      }
    }

    // Optional Coffee Stop
    if (!onFlyover && !this.grabbedCoffee) {
      const dCoffee = Math.hypot(px - r.coffeeX, pz - r.coffeeZ);
      if (dCoffee < 4.5 && speedAbs < 5.0) {
        this.coffeeProgress = Math.min(1, this.coffeeProgress + dt / 1.35);
        if (this.coffeeProgress >= 1) {
          this.grabbedCoffee = true;
          this.coffeeRing.visible = false;
          this.coffeeBeam.visible = false;
          staminaBoost = 0.35;
          callbacks.onCoffeeGrab();
        }
      } else {
        this.coffeeProgress = Math.max(0, this.coffeeProgress - dt * 0.5);
      }
    }

    // Checkpoints & Destination Gate
    if (!onFlyover) {
      if (this.checkpointIdx < r.checkpoints.length) {
        const cp = r.checkpoints[this.checkpointIdx];
        if (Math.hypot(px - cp.x, pz - cp.z) < 7.0) {
          this.checkpointIdx++;
          this.syncGoalMarkers();
          callbacks.onCheckpoint(this.checkpointIdx, r.checkpoints.length);
        }
      } else if (Math.hypot(px - r.destX, pz - r.destZ) < 6.0) {
        this.arrived = true;
        this.arrivedOnTime = this.clockMinutes <= DEADLINE_CLOCK_MIN;
        this.finished = true;
        callbacks.onFinish(this.arrivedOnTime);
      }
    }

    return { staminaBoost };
  }

  public getMedal(): DownhillMedal {
    if (!this.arrived) return null;
    if (this.clockMinutes <= 7 * 60 + 52 && this.neatness >= 0.8) return 'gold';
    if (this.clockMinutes <= DEADLINE_CLOCK_MIN && this.neatness >= 0.5) return 'silver';
    return 'bronze';
  }

  public getCoinsReward(): { total: number; salary: number; timeBonus: number; neatBonus: number; coffeeBonus: number } {
    if (!this.arrived) {
      return { total: 20, salary: 0, timeBonus: 0, neatBonus: 0, coffeeBonus: 0 };
    }
    const salary = 90;
    const minLeft = Math.max(0, DEADLINE_CLOCK_MIN - this.clockMinutes);
    const timeBonus = this.arrivedOnTime ? Math.min(70, Math.round(30 + minLeft * 2.5)) : 0;
    const neatBonus = this.neatness >= 0.8 ? 50 : this.neatness >= 0.6 ? 25 : 0;
    const coffeeBonus = this.grabbedCoffee ? 40 : 0;
    const cleanBonus = this.noFallClean ? 25 : 0;
    return {
      total: salary + timeBonus + neatBonus + coffeeBonus + cleanBonus,
      salary,
      timeBonus,
      neatBonus,
      coffeeBonus,
    };
  }

  public dispose(): void {
    this.disposed = true;
    this.group.removeFromParent();
  }
}
