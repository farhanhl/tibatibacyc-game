import * as THREE from 'three';
import { FreeRoamWorld } from '../freeroam/freeroam';
import { t } from '../../core/i18n';
import { CAREER_DIFFICULTY_CONFIG } from '../../core/difficulty';
import {
  ALL_POLY_CHARACTER_PATHS,
  attachSeatedPolyCharacter,
  instantiatePolyCharacter,
  instantiatePolyStatic,
  loadPolyAsset,
  POLY_CHARACTERS,
  POLY_UTILITIES,
  POLY_VEHICLES,
  PolyCharacterInstance,
} from '../../assets/polyMollyAssets';
import { CareerDifficulty, DownhillMedal, WeatherMode } from '../../core/types';
import { CareerMinimapPin } from './bikeToWorkSim';

export interface KoplingCallbacks {
  onCupSold: (revenueEarned: number, streak: number, busSurge: boolean) => void;
  onRestock: () => void;
  onPatrolEscape: () => void;
  onPatrolFine: (fineAmount: number) => void;
  onFinish: () => void;
}

interface HotspotSpec {
  id: string;
  labelKey: string;
  x: number;
  z: number;
  risky: boolean;
}

interface ActiveHotspot {
  spec: HotspotSpec;
  demandLeft: number;
  maxDemand: number;
  ttl: number;
  busSurge: boolean;
}

interface RestockSpot {
  name: string;
  x: number;
  z: number;
}

const HOTSPOT_POOL: readonly HotspotSpec[] = [
  { id: 'halte_utara', labelKey: 'kopling_spot_halte_n', x: -13.2, z: -86, risky: false },
  { id: 'halte_selatan', labelKey: 'kopling_spot_halte_s', x: 13.2, z: 86, risky: false },
  { id: 'pabrik', labelKey: 'kopling_spot_factory', x: 262, z: -182, risky: false },
  { id: 'rs_bekasi', labelKey: 'kopling_spot_hospital', x: -15, z: 95, risky: false },
  { id: 'alun_alun', labelKey: 'kopling_spot_alun', x: -134, z: 118, risky: false },
  { id: 'taman_kota', labelKey: 'kopling_spot_park', x: 135, z: -16, risky: false },
  { id: 'bundaran', labelKey: 'kopling_spot_bundaran', x: 46, z: -268, risky: true },
  { id: 'protokol', labelKey: 'kopling_spot_protokol', x: 11.5, z: -36, risky: true },
];

const RESTOCK_SPOTS: readonly RestockSpot[] = [
  { name: 'April Mart', x: -11, z: 34 },
  { name: 'Warung Patriot', x: 18, z: -68 },
  { name: 'Kios Summarecon', x: 11.5, z: -220 },
  { name: 'Kedai Galaxy', x: 264, z: 120 },
];

const SHIFT_DURATION_SEC = 180.0;

export class KoplingController {
  public readonly group = new THREE.Group();
  public difficulty: CareerDifficulty = 'medium';
  public timeLeft = SHIFT_DURATION_SEC;
  public cupsSold = 0;
  public revenue = 0;
  public stock = 10;
  public readonly maxStock = 10;
  public streak = 1;
  public bestStreak = 1;
  public patrolEscapes = 0;
  public patrolFines = 0;
  public restocks = 0;
  public finished = false;

  public activeHotspots: ActiveHotspot[] = [];
  public inHotspot: ActiveHotspot | null = null;
  public inRestock = false;
  public bellCalledTimer = 0;
  public saleProgress = 0;
  public restockProgress = 0;
  public patrolAlertActive = false;
  public patrolAlertTimer = 0;

  private readonly hotspotNodes: Array<{
    group: THREE.Group;
    ring: THREE.Mesh;
    beam: THREE.Mesh;
    npcs: PolyCharacterInstance[];
  }> = [];
  private readonly restockNodes: Array<{ group: THREE.Group; ring: THREE.Mesh; beam: THREE.Mesh }> = [];
  private buyerProp: THREE.Group | null = null;

  private patrolGroup = new THREE.Group();
  private patrolWaypoints: ReadonlyArray<{ x: number; z: number }> = [
    { x: -4.5, z: 220 },
    { x: -4.5, z: -242 },
    { x: -38, z: -262 },
    { x: -38, z: -292 },
    { x: 0, z: -312 },
    { x: 38, z: -292 },
    { x: 38, z: -262 },
    { x: 4.5, z: -242 },
    { x: 4.5, z: 220 },
  ];
  private patrolSegIdx = 0;
  private patrolT = 0;
  private patrolX = -4.5;
  private patrolZ = 220;
  private patrolCooldown = 0;
  private patrolBumpCooldown = 0;
  private lastHotspotId: string | null = null;
  private disposed = false;
  private readonly world: FreeRoamWorld;

  constructor(world: FreeRoamWorld) {
    this.world = world;
    this.group.visible = false;
    world.group.add(this.group);
    this.buildHotspotVisuals();
    this.buildRestockVisuals();
    this.buildPatrolCar();
  }

  private buildHotspotVisuals(): void {
    const ringGeo = new THREE.TorusGeometry(2.55, 0.14, 8, 28);
    ringGeo.rotateX(Math.PI / 2);
    const beamGeo = new THREE.CylinderGeometry(0.36, 0.72, 14, 12, 1, true);

    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.92 })
      );
      ring.position.y = 0.10;
      const beam = new THREE.Mesh(
        beamGeo,
        new THREE.MeshBasicMaterial({
          color: 0xfacc15,
          transparent: true,
          opacity: 0.2,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beam.position.y = 7.2;
      g.add(ring, beam);
      g.visible = false;
      this.group.add(g);

      const npcs: PolyCharacterInstance[] = [];
      this.hotspotNodes.push({ group: g, ring, beam, npcs });

      for (let c = 0; c < 3; c++) {
        const charPath = ALL_POLY_CHARACTER_PATHS[(i * 3 + c) % ALL_POLY_CHARACTER_PATHS.length];
        void loadPolyAsset(charPath)
          .then((tpl) => {
            if (this.disposed) return;
            const ch = instantiatePolyCharacter(tpl, c === 0 ? 'wave' : 'idle', 0.94, 1.0);
            const ang = (c - 1) * 0.85;
            ch.group.position.set(Math.sin(ang) * 1.8, 0, Math.cos(ang) * 1.8);
            ch.group.rotation.y = Math.PI + ang;
            g.add(ch.group);
            npcs.push(ch);
          })
          .catch(() => {});
      }
    }

    void loadPolyAsset(POLY_UTILITIES.sodaCup)
      .then((tpl) => {
        if (this.disposed) return;
        const { group } = instantiatePolyStatic(tpl, 1.5);
        group.visible = false;
        this.group.add(group);
        this.buyerProp = group;
      })
      .catch(() => {});
  }

  private buildRestockVisuals(): void {
    const ringGeo = new THREE.TorusGeometry(2.4, 0.13, 8, 28);
    ringGeo.rotateX(Math.PI / 2);
    const beamGeo = new THREE.CylinderGeometry(0.32, 0.65, 13, 12, 1, true);

    for (const sp of RESTOCK_SPOTS) {
      const groundY = this.world.isOnSidewalk(sp.x, sp.z) ? 0.22 : 0.05;
      const g = new THREE.Group();
      g.position.set(sp.x, groundY, sp.z);
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: 0x38bdf8, transparent: true, opacity: 0.88 })
      );
      ring.position.y = 0.10;
      const beam = new THREE.Mesh(
        beamGeo,
        new THREE.MeshBasicMaterial({
          color: 0x38bdf8,
          transparent: true,
          opacity: 0.16,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beam.position.y = 6.7;
      g.add(ring, beam);
      this.group.add(g);
      this.restockNodes.push({ group: g, ring, beam });
    }
  }

  private buildPatrolCar(): void {
    this.patrolGroup.position.set(this.patrolX, 0.04, this.patrolZ);
    this.group.add(this.patrolGroup);
    void loadPolyAsset(POLY_VEHICLES.patrolCar)
      .then((tpl) => {
        if (this.disposed) return;
        const { group } = instantiatePolyStatic(tpl, 1.0);
        this.patrolGroup.add(group);
        attachSeatedPolyCharacter(group, {
          charPath: POLY_CHARACTERS.policeOfficer,
          clip: 'drive_low',
          pos: [-0.26, 0.34, 0.18],
          scale: 0.82,
        });
      })
      .catch(() => {});
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public reset(difficulty: CareerDifficulty = 'medium'): void {
    this.difficulty = difficulty;
    this.timeLeft = CAREER_DIFFICULTY_CONFIG[difficulty].kopling.shiftDurationSec;
    this.cupsSold = 0;
    this.revenue = 0;
    this.stock = this.maxStock;
    this.streak = 1;
    this.bestStreak = 1;
    this.patrolEscapes = 0;
    this.patrolFines = 0;
    this.restocks = 0;
    this.finished = false;
    this.inHotspot = null;
    this.inRestock = false;
    this.bellCalledTimer = 0;
    this.saleProgress = 0;
    this.restockProgress = 0;
    this.patrolAlertActive = false;
    this.patrolAlertTimer = 0;
    this.patrolCooldown = 0;
    this.patrolBumpCooldown = 0;
    this.lastHotspotId = null;
    this.patrolSegIdx = 0;
    this.patrolT = 0;
    const p0 = this.patrolWaypoints[0];
    const p1 = this.patrolWaypoints[1];
    this.patrolX = p0.x;
    this.patrolZ = p0.z;
    this.patrolGroup.position.set(this.patrolX, 0.04, this.patrolZ);
    this.patrolGroup.rotation.y = Math.atan2(p1.x - p0.x, p1.z - p0.z);
    if (this.buyerProp) this.buyerProp.visible = false;

    this.activeHotspots = [];
    const shuffled = [...HOTSPOT_POOL].sort(() => Math.random() - 0.5);
    for (let i = 0; i < 3; i++) {
      this.activeHotspots.push(this.createHotspot(shuffled[i]));
    }
    this.syncHotspotNodes();
  }

  private createHotspot(spec: HotspotSpec): ActiveHotspot {
    const demand = 4 + Math.floor(Math.random() * 4);
    return {
      spec,
      demandLeft: demand,
      maxDemand: demand,
      ttl: 52 + Math.random() * 16,
      busSurge: false,
    };
  }

  private respawnHotspot(index: number): void {
    const usedIds = new Set(this.activeHotspots.map((h) => h.spec.id));
    const candidates = HOTSPOT_POOL.filter((s) => !usedIds.has(s.id));
    const pick =
      candidates.length > 0
        ? candidates[Math.floor(Math.random() * candidates.length)]
        : HOTSPOT_POOL[Math.floor(Math.random() * HOTSPOT_POOL.length)];
    this.activeHotspots[index] = this.createHotspot(pick);
    this.syncHotspotNodes();
  }

  private syncHotspotNodes(): void {
    for (let i = 0; i < this.hotspotNodes.length; i++) {
      const node = this.hotspotNodes[i];
      const hs = this.activeHotspots[i];
      if (!hs) {
        node.group.visible = false;
        continue;
      }
      node.group.visible = true;
      const groundY = this.world.isOnSidewalk(hs.spec.x, hs.spec.z) ? 0.22 : 0.05;
      node.group.position.set(hs.spec.x, groundY, hs.spec.z);
      const col = hs.spec.risky ? 0xf97316 : 0xfacc15;
      (node.ring.material as THREE.MeshBasicMaterial).color.setHex(col);
      (node.beam.material as THREE.MeshBasicMaterial).color.setHex(col);
    }
  }

  public onBellRing(px: number, pz: number): boolean {
    if (this.finished) return false;
    for (const hs of this.activeHotspots) {
      if (Math.hypot(px - hs.spec.x, pz - hs.spec.z) < 14.0) {
        this.bellCalledTimer = 14.0;
        return true;
      }
    }
    return false;
  }

  public getNearestHotspotLabel(): string {
    if (this.inHotspot) {
      return t(this.inHotspot.spec.labelKey as Parameters<typeof t>[0]);
    }
    const first = this.activeHotspots[0];
    return first ? t(first.spec.labelKey as Parameters<typeof t>[0]) : 'BEKASI';
  }

  public getCompassTarget(px: number, pz: number): { x: number; z: number; label: string } {
    if (this.stock <= 0) {
      let best = RESTOCK_SPOTS[0];
      let bestD = Infinity;
      for (const sp of RESTOCK_SPOTS) {
        const d = Math.hypot(px - sp.x, pz - sp.z);
        if (d < bestD) {
          bestD = d;
          best = sp;
        }
      }
      return { x: best.x, z: best.z, label: t('kopling_restock_label', { name: best.name }) };
    }
    let bestHs = this.activeHotspots[0];
    let bestD = Infinity;
    for (const hs of this.activeHotspots) {
      const d = Math.hypot(px - hs.spec.x, pz - hs.spec.z);
      if (d < bestD) {
        bestD = d;
        bestHs = hs;
      }
    }
    return bestHs
      ? { x: bestHs.spec.x, z: bestHs.spec.z, label: t(bestHs.spec.labelKey as Parameters<typeof t>[0]) }
      : { x: 0, z: 0, label: 'BEKASI' };
  }

  public getMinimapPins(): CareerMinimapPin[] {
    const pins: CareerMinimapPin[] = [];
    for (const hs of this.activeHotspots) {
      pins.push({
        x: hs.spec.x,
        z: hs.spec.z,
        color: hs.spec.risky ? '#f97316' : '#facc15',
        kind: 'pickup',
      });
    }
    for (const sp of RESTOCK_SPOTS) {
      pins.push({ x: sp.x, z: sp.z, color: '#38bdf8', kind: 'coffee' });
    }
    pins.push({ x: this.patrolX, z: this.patrolZ, color: '#ef4444', kind: 'rival' });
    return pins;
  }

  public updateVisuals(dt: number, elapsed: number, viewX?: number, viewZ?: number): void {
    const pulse = 1 + Math.sin(elapsed * 4.5) * 0.08;
    const hasView = viewX !== undefined && viewZ !== undefined;
    const animCullSq = 110 * 110;
    const ringCullSq = 180 * 180;
    for (const node of this.hotspotNodes) {
      if (hasView) {
        const dx = node.group.position.x - viewX!;
        const dz = node.group.position.z - viewZ!;
        const dSq = dx * dx + dz * dz;
        if (dSq <= ringCullSq) node.ring.scale.setScalar(pulse);
        if (dSq <= animCullSq) {
          for (const npc of node.npcs) npc.mixer.update(dt);
        }
      } else {
        node.ring.scale.setScalar(pulse);
        for (const npc of node.npcs) npc.mixer.update(dt);
      }
    }
    for (const rn of this.restockNodes) {
      if (hasView) {
        const dx = rn.group.position.x - viewX!;
        const dz = rn.group.position.z - viewZ!;
        if (dx * dx + dz * dz > ringCullSq) continue;
      }
      rn.ring.scale.setScalar(pulse);
    }
    if (this.buyerProp && this.buyerProp.visible) {
      this.buyerProp.rotation.y += dt * 2.5;
    }
  }

  public step(
    px: number,
    pz: number,
    speedAbs: number,
    onFlyover: boolean,
    weatherMode: WeatherMode,
    world: FreeRoamWorld,
    dt: number,
    elapsed: number,
    callbacks: KoplingCallbacks,
    hopY = 0
  ): { bumped: boolean; pushX: number; pushZ: number } {
    const out = { bumped: false, pushX: 0, pushZ: 0 };
    if (this.finished) return out;
    this.updateVisuals(dt, elapsed, px, pz);

    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.finished = true;
      this.patrolAlertActive = false;
      this.patrolAlertTimer = 0;
      this.saleProgress = 0;
      this.restockProgress = 0;
      if (this.buyerProp) this.buyerProp.visible = false;
      callbacks.onFinish();
      return out;
    }

    if (this.bellCalledTimer > 0) this.bellCalledTimer = Math.max(0, this.bellCalledTimer - dt);
    if (this.patrolCooldown > 0) this.patrolCooldown = Math.max(0, this.patrolCooldown - dt);
    if (this.patrolBumpCooldown > 0) this.patrolBumpCooldown = Math.max(0, this.patrolBumpCooldown - dt);

    // Move patrol car along main avenue loop
    const kopDiff = CAREER_DIFFICULTY_CONFIG[this.difficulty].kopling;
    const a = this.patrolWaypoints[this.patrolSegIdx];
    const b = this.patrolWaypoints[(this.patrolSegIdx + 1) % this.patrolWaypoints.length];
    const segLen = Math.max(1, Math.hypot(b.x - a.x, b.z - a.z));
    this.patrolT += (kopDiff.patrolSpeed * dt) / segLen;
    if (this.patrolT >= 1) {
      this.patrolT -= 1;
      this.patrolSegIdx = (this.patrolSegIdx + 1) % this.patrolWaypoints.length;
    }
    const pA = this.patrolWaypoints[this.patrolSegIdx];
    const pB = this.patrolWaypoints[(this.patrolSegIdx + 1) % this.patrolWaypoints.length];
    this.patrolX = pA.x + (pB.x - pA.x) * this.patrolT;
    this.patrolZ = pA.z + (pB.z - pA.z) * this.patrolT;
    const patrolYaw = Math.atan2(pB.x - pA.x, pB.z - pA.z);
    this.patrolGroup.position.set(this.patrolX, 0.04, this.patrolZ);
    this.patrolGroup.rotation.y = patrolYaw;

    // Physical OBB collision between player and patrol car
    if (!onFlyover && hopY < 1.9) {
      const dx = px - this.patrolX;
      const dz = pz - this.patrolZ;
      const sinP = Math.sin(patrolYaw);
      const cosP = Math.cos(patrolYaw);
      const fwd = dx * sinP + dz * cosP;
      const side = dx * cosP - dz * sinP;
      const halfW = 1.05 + 0.55;
      const halfL = 2.4 + 0.55;
      if (Math.abs(side) < halfW && Math.abs(fwd) < halfL) {
        const penSide = halfW - Math.abs(side);
        const penFwd = halfL - Math.abs(fwd);
        if (penSide < penFwd) {
          const pushSide = (side >= 0 ? 1 : -1) * (penSide + 0.06);
          out.pushX = pushSide * cosP;
          out.pushZ = -pushSide * sinP;
        } else {
          const pushFwd = (fwd >= 0 ? 1 : -1) * (penFwd + 0.06);
          out.pushX = pushFwd * sinP;
          out.pushZ = pushFwd * cosP;
        }
        if (this.patrolBumpCooldown <= 0) {
          this.patrolBumpCooldown = 1.4;
          out.bumped = true;
        }
      }
    }

    // Tick hotspots & check Bus Surge
    for (let i = 0; i < this.activeHotspots.length; i++) {
      const hs = this.activeHotspots[i];
      hs.ttl -= dt;
      hs.busSurge = world.cityBuses.some(
        (bus) => Math.hypot(bus.x - hs.spec.x, bus.z - hs.spec.z) < 28
      );
      if (hs.ttl <= 0 || hs.demandLeft <= 0) {
        this.respawnHotspot(i);
      }
    }

    // Check restock zones
    this.inRestock = false;
    let restockingNow = false;
    if (this.stock < this.maxStock && !onFlyover) {
      for (const sp of RESTOCK_SPOTS) {
        if (Math.hypot(px - sp.x, pz - sp.z) < 3.6) {
          this.inRestock = true;
          if (speedAbs < 4.5) {
            restockingNow = true;
            this.restockProgress = Math.min(1, this.restockProgress + dt / kopDiff.restockSec);
            if (this.restockProgress >= 1) {
              this.stock = this.maxStock;
              this.restockProgress = 0;
              this.restocks++;
              callbacks.onRestock();
            }
          }
          break;
        }
      }
    }
    if (!restockingNow) {
      this.restockProgress = Math.max(0, this.restockProgress - dt * 0.8);
    }

    // Check active hotspot proximity
    this.inHotspot = null;
    if (!onFlyover) {
      for (const hs of this.activeHotspots) {
        if (Math.hypot(px - hs.spec.x, pz - hs.spec.z) < 3.8) {
          this.inHotspot = hs;
          break;
        }
      }
    }

    // Patrol alert in risky spots
    const patrolDist = Math.hypot(px - this.patrolX, pz - this.patrolZ);
    if (
      this.inHotspot &&
      this.inHotspot.spec.risky &&
      speedAbs < 4.5 &&
      patrolDist < 26 &&
      this.patrolCooldown <= 0
    ) {
      if (!this.patrolAlertActive) {
        this.patrolAlertActive = true;
        this.patrolAlertTimer = kopDiff.patrolAlertSec;
      } else {
        this.patrolAlertTimer -= dt;
        if (this.patrolAlertTimer <= 0) {
          this.patrolAlertActive = false;
          this.patrolCooldown = 12.0;
          const fine = kopDiff.patrolFine;
          this.revenue = Math.max(0, this.revenue - fine);
          this.streak = 1;
          this.patrolFines++;
          callbacks.onPatrolFine(fine);
        }
      }
    } else if (this.patrolAlertActive) {
      this.patrolAlertActive = false;
      if (speedAbs >= 4.5 || !this.inHotspot) {
        this.patrolEscapes++;
        this.revenue += 20;
        callbacks.onPatrolEscape();
      }
    }

    // Vending transaction when stopped inside hotspot after ringing bell
    if (this.inHotspot && speedAbs < 4.5 && this.stock > 0 && this.bellCalledTimer > 0) {
      this.saleProgress = Math.min(1, this.saleProgress + dt / kopDiff.brewSec);
      if (this.buyerProp) {
        this.buyerProp.visible = true;
        this.buyerProp.position.set(px, 1.85 + Math.sin(elapsed * 5) * 0.1, pz);
      }
      if (this.saleProgress >= 1) {
        this.saleProgress = 0;
        this.stock--;
        this.cupsSold++;
        this.inHotspot.demandLeft--;

        if (this.lastHotspotId === this.inHotspot.spec.id) {
          this.streak = Math.min(4, this.streak + 1);
        } else {
          this.streak = 1;
          this.lastHotspotId = this.inHotspot.spec.id;
        }
        if (this.streak > this.bestStreak) this.bestStreak = this.streak;

        const basePrice = 16;
        const surgeMult = this.inHotspot.spec.risky || this.inHotspot.busSurge ? 1.4 : 1.0;
        const weatherMult = weatherMode === 'gerimis' ? 1.25 : 1.0;
        const streakMult = 1 + (this.streak - 1) * 0.25;
        const earned = Math.round(basePrice * surgeMult * weatherMult * streakMult);
        this.revenue += earned;
        callbacks.onCupSold(earned, this.streak, this.inHotspot.busSurge);
      }
    } else {
      this.saleProgress = Math.max(0, this.saleProgress - dt * 0.7);
      if (this.buyerProp) this.buyerProp.visible = false;
    }
    return out;
  }

  public getMedal(): DownhillMedal {
    if (this.cupsSold >= 18 || this.revenue >= 360) return 'gold';
    if (this.cupsSold >= 12 || this.revenue >= 230) return 'silver';
    if (this.cupsSold >= 6 || this.revenue >= 110) return 'bronze';
    return null;
  }

  public getCoinsReward(ownsKoplingBike: boolean): { total: number; ownerBonus: number } {
    const base = Math.max(15, Math.round(this.revenue * 0.65));
    if (ownsKoplingBike) {
      const ownerBonus = Math.round(base * 0.15);
      return { total: base + ownerBonus, ownerBonus };
    }
    return { total: base, ownerBonus: 0 };
  }

  public dispose(): void {
    this.disposed = true;
    this.group.removeFromParent();
  }
}
