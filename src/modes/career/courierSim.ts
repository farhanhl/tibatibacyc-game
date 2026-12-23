import * as THREE from 'three';
import { FreeRoamWorld } from '../freeroam/freeroam';
import { t } from '../../core/i18n';
import { CAREER_DIFFICULTY_CONFIG } from '../../core/difficulty';
import {
  attachSeatedPolyCharacter,
  instantiatePolyCharacter,
  instantiatePolyStatic,
  loadPolyAsset,
  POLY_CHARACTERS,
  POLY_UTILITIES,
  POLY_VEHICLES,
  PolyCharacterInstance,
} from '../../assets/polyMollyAssets';
import { BikeType, CareerDifficulty, DownhillMedal } from '../../core/types';

export type CourierOrderTier = 1 | 2 | 3;

export interface CourierPickupOption {
  shopName: string;
  x: number;
  z: number;
  tier: CourierOrderTier;
  itemKind: 'drink' | 'burger' | 'coffee';
  basePoints: number;
  baseTimeBonus: number;
}

export interface CourierActiveOrder {
  tier: CourierOrderTier;
  shopName: string;
  dropoffKey: string;
  dropoffX: number;
  dropoffZ: number;
  condition: number;
  basePoints: number;
  baseTimeBonus: number;
  usedShortcut: boolean;
  startDist: number;
}

export interface CourierCallbacks {
  onPickup: (order: CourierActiveOrder) => void;
  onDeliver: (
    order: CourierActiveOrder,
    scoreEarned: number,
    timeBonusSec: number,
    streak: number
  ) => void;
  onRivalPass: (scoreEarned: number) => void;
  onShortcutBonus: () => void;
  onConditionDamaged: (condition: number, streakLost: boolean) => void;
  onConeHit: () => void;
  onFinish: () => void;
}

export interface CourierMinimapPin {
  x: number;
  z: number;
  color: string;
  kind: 'pickup' | 'dropoff' | 'rival';
}

interface DropoffSpec {
  key: string;
  x: number;
  z: number;
}

interface ShortcutRect {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
}

interface RivalScooter {
  axis: 'x' | 'z';
  fixedCoord: number;
  minPos: number;
  maxPos: number;
  pos: number;
  dir: 1 | -1;
  speed: number;
  x: number;
  z: number;
  cooldown: number;
  group: THREE.Group;
  marker: THREE.Mesh;
}

const DROPOFF_POOL: readonly DropoffSpec[] = [
  { key: 'courier_dropoff_apt', x: 11.5, z: -185 },
  { key: 'courier_dropoff_office', x: 46, z: -268 },
  { key: 'courier_dropoff_market', x: 130, z: -140 },
  { key: 'courier_dropoff_hospital', x: -16, z: 95 },
  { key: 'courier_dropoff_factory', x: 264, z: -185 },
  { key: 'courier_dropoff_alun', x: -135, z: 120 },
  { key: 'courier_dropoff_galaxy', x: 263, z: 118 },
  { key: 'courier_dropoff_kalimalang', x: -18, z: 252 },
  { key: 'courier_dropoff_stadium', x: -138, z: -22 },
  { key: 'courier_dropoff_summarecon', x: -42, z: -245 },
];

const SHORTCUT_RECTS: readonly ShortcutRect[] = [
  { minX: 20, maxX: 260, minZ: -146, maxZ: -134 }, // Gang Harapan
  { minX: -255, maxX: -150, minZ: 254, maxZ: 266 }, // Kalimalang shortcut
  { minX: 155, maxX: 265, minZ: 114, maxZ: 126 }, // Grand Galaxy shortcut
  { minX: -146, maxX: -134, minZ: -120, maxZ: 20 }, // Stadion bypass
];

const CONSTRUCTION_SLOTS: ReadonlyArray<{ x: number; z: number; rotY: number }> = [
  { x: 70, z: -2.5, rotY: 0 },
  { x: -115, z: 2.5, rotY: Math.PI },
  { x: 2.5, z: 145, rotY: Math.PI * 0.5 },
];

const FALLBACK_SHOPS: ReadonlyArray<{ name: string; x: number; z: number; kind: 'food' | 'drink' }> = [
  { name: 'Kopi Tiba-Tiba', x: -14, z: 48, kind: 'drink' },
  { name: 'Warung Patriot', x: 18, z: -68, kind: 'food' },
  { name: 'Kios Summarecon', x: 18, z: -220, kind: 'drink' },
  { name: 'Kedai Galaxy', x: 264, z: 120, kind: 'food' },
  { name: 'Angkringan Alun', x: -150, z: 135, kind: 'food' },
  { name: 'Kopi Kalimalang', x: 16, z: 248, kind: 'drink' },
];

export class CourierRushController {
  public readonly group = new THREE.Group();
  public timeLeft = 90.0;
  public difficulty: CareerDifficulty = 'medium';
  public elapsedShift = 0;
  public score = 0;
  public deliveries = 0;
  public streak = 1;
  public bestStreak = 1;
  public perfectDeliveries = 0;
  public shortcutsUsed = 0;
  public rivalsPassed = 0;
  public finished = false;
  public activeOrder: CourierActiveOrder | null = null;
  public pickupOptions: CourierPickupOption[] = [];

  private readonly shopPool: Array<{ name: string; x: number; z: number; kind: 'food' | 'drink' }> = [];
  private readonly pickupNodes: Array<{
    group: THREE.Group;
    ring: THREE.Mesh;
    beam: THREE.Mesh;
    propSlot: THREE.Group;
    npc?: PolyCharacterInstance;
  }> = [];
  private dropoffGroup = new THREE.Group();
  private dropoffRing!: THREE.Mesh;
  private dropoffBeam!: THREE.Mesh;
  private dropoffNpcSlot = new THREE.Group();
  private dropoffNpcs: PolyCharacterInstance[] = [];
  private activeDropoffNpcIdx = 0;

  private rivals: RivalScooter[] = [];
  private constructionGroup = new THREE.Group();
  private constructionSlotIdx = 0;
  private constructionTimer = 0;
  private constructionCooldown = 0;
  private constructionWorker: PolyCharacterInstance | null = null;
  private disposed = false;

  constructor(world: FreeRoamWorld) {
    this.group.visible = false;
    world.group.add(this.group);

    for (const s of world.interactShops) {
      if (s.x >= -270 && s.x <= 295 && s.z >= -260 && s.z <= 280) {
        this.shopPool.push({ name: s.name, x: s.x, z: s.z, kind: s.kind });
      }
    }
    if (this.shopPool.length < 3) {
      this.shopPool.push(...FALLBACK_SHOPS);
    }

    this.buildPickupVisuals();
    this.buildDropoffVisuals();
    this.buildRivals();
    this.buildConstructionZone();
  }

  private buildPickupVisuals(): void {
    const colors = [0x22c55e, 0xf59e0b, 0xf43f5e];
    const propPaths = [POLY_UTILITIES.sodaBottle, POLY_UTILITIES.hamburger, POLY_UTILITIES.sodaCup];
    const npcPaths = [POLY_CHARACTERS.deliveryMan, POLY_CHARACTERS.femaleTraveller, POLY_CHARACTERS.deliveryMan];

    const ringGeo = new THREE.TorusGeometry(2.4, 0.14, 8, 28);
    ringGeo.rotateX(Math.PI / 2);
    const beamGeo = new THREE.CylinderGeometry(0.35, 0.7, 16, 12, 1, true);

    for (let i = 0; i < 3; i++) {
      const g = new THREE.Group();
      const ring = new THREE.Mesh(
        ringGeo,
        new THREE.MeshBasicMaterial({ color: colors[i], transparent: true, opacity: 0.92 })
      );
      ring.position.y = 0.25;
      const beam = new THREE.Mesh(
        beamGeo,
        new THREE.MeshBasicMaterial({
          color: colors[i],
          transparent: true,
          opacity: 0.2,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      beam.position.y = 8;
      const propSlot = new THREE.Group();
      propSlot.position.y = 2.0;
      g.add(ring, beam, propSlot);
      g.visible = false;
      this.group.add(g);

      const node = { group: g, ring, beam, propSlot, npc: undefined as PolyCharacterInstance | undefined };
      this.pickupNodes.push(node);

      void loadPolyAsset(propPaths[i])
        .then((tpl) => {
          if (this.disposed) return;
          const { group } = instantiatePolyStatic(tpl, 1.8);
          propSlot.add(group);
        })
        .catch(() => {});

      void loadPolyAsset(npcPaths[i])
        .then((tpl) => {
          if (this.disposed) return;
          const ch = instantiatePolyCharacter(tpl, 'wave', 0.96, 1.0);
          ch.group.position.set(1.4, 0, 0);
          ch.group.rotation.y = -Math.PI * 0.5;
          g.add(ch.group);
          node.npc = ch;
        })
        .catch(() => {});
    }
  }

  private buildDropoffVisuals(): void {
    const ringGeo = new THREE.TorusGeometry(2.8, 0.16, 8, 32);
    ringGeo.rotateX(Math.PI / 2);
    const beamGeo = new THREE.CylinderGeometry(0.42, 0.85, 22, 12, 1, true);

    this.dropoffRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xfacc15, transparent: true, opacity: 0.95 })
    );
    this.dropoffRing.position.y = 0.28;
    this.dropoffBeam = new THREE.Mesh(
      beamGeo,
      new THREE.MeshBasicMaterial({
        color: 0xf43f5e,
        transparent: true,
        opacity: 0.26,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.dropoffBeam.position.y = 11;
    this.dropoffNpcSlot.position.set(1.6, 0, 0);
    this.dropoffNpcSlot.rotation.y = -Math.PI * 0.5;
    this.dropoffGroup.add(this.dropoffRing, this.dropoffBeam, this.dropoffNpcSlot);
    this.dropoffGroup.visible = false;
    this.group.add(this.dropoffGroup);

    const customerPaths = [
      POLY_CHARACTERS.studentF,
      POLY_CHARACTERS.gymMember,
      POLY_CHARACTERS.suburbanMom,
      POLY_CHARACTERS.maleTraveller,
    ];
    for (let i = 0; i < customerPaths.length; i++) {
      void loadPolyAsset(customerPaths[i])
        .then((tpl) => {
          if (this.disposed) return;
          const ch = instantiatePolyCharacter(tpl, 'wave', 0.96, 1.0);
          ch.group.visible = i === this.activeDropoffNpcIdx;
          this.dropoffNpcSlot.add(ch.group);
          this.dropoffNpcs.push(ch);
        })
        .catch(() => {});
    }
  }

  private buildRivals(): void {
    const routes: ReadonlyArray<{
      axis: 'x' | 'z';
      fixedCoord: number;
      minPos: number;
      maxPos: number;
      dir: 1 | -1;
      speed: number;
    }> = [
      { axis: 'x', fixedCoord: -4.2, minPos: -250, maxPos: 280, dir: 1, speed: 12.8 },
      { axis: 'z', fixedCoord: -4.2, minPos: -240, maxPos: 250, dir: -1, speed: 13.5 },
      { axis: 'z', fixedCoord: 284.2, minPos: -220, maxPos: 240, dir: 1, speed: 12.2 },
    ];

    const markerGeo = new THREE.OctahedronGeometry(0.32, 0);
    const markerMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b });

    for (const rt of routes) {
      const g = new THREE.Group();
      const marker = new THREE.Mesh(markerGeo, markerMat);
      marker.position.y = 2.15;
      g.add(marker);
      this.group.add(g);

      const startPos = (rt.minPos + rt.maxPos) * 0.5;
      const rObj: RivalScooter = {
        axis: rt.axis,
        fixedCoord: rt.fixedCoord,
        minPos: rt.minPos,
        maxPos: rt.maxPos,
        pos: startPos,
        dir: rt.dir,
        speed: rt.speed,
        x: rt.axis === 'x' ? startPos : rt.fixedCoord,
        z: rt.axis === 'z' ? startPos : rt.fixedCoord,
        cooldown: 0,
        group: g,
        marker,
      };
      this.rivals.push(rObj);

      void loadPolyAsset(POLY_VEHICLES.courierScooter)
        .then((tpl) => {
          if (this.disposed) return;
          const { group } = instantiatePolyStatic(tpl, 1.0);
          g.add(group);
          attachSeatedPolyCharacter(group, {
            charPath: POLY_CHARACTERS.deliveryMan,
            clip: 'drive_low',
            pos: [0, 0.25, -0.08],
            scale: 0.9,
          });
        })
        .catch(() => {});
    }
  }

  private buildConstructionZone(): void {
    this.group.add(this.constructionGroup);
    void loadPolyAsset(POLY_UTILITIES.trafficCone)
      .then((tpl) => {
        if (this.disposed) return;
        for (const [cx, cz] of [
          [-1.2, -1.8],
          [1.2, -1.8],
          [-1.2, 1.8],
          [1.2, 1.8],
        ] as const) {
          const { group } = instantiatePolyStatic(tpl, 1.1);
          group.position.set(cx, 0, cz);
          this.constructionGroup.add(group);
        }
      })
      .catch(() => {});

    void loadPolyAsset(POLY_UTILITIES.triangleSignBoardWarning)
      .then((tpl) => {
        if (this.disposed) return;
        const { group } = instantiatePolyStatic(tpl, 1.0);
        group.position.set(0, 0, -2.6);
        this.constructionGroup.add(group);
      })
      .catch(() => {});

    void loadPolyAsset(POLY_CHARACTERS.constructionWorker)
      .then((tpl) => {
        if (this.disposed) return;
        const ch = instantiatePolyCharacter(tpl, 'idle', 0.96, 1.0);
        ch.group.position.set(0, 0, 0);
        this.constructionGroup.add(ch.group);
        this.constructionWorker = ch;
      })
      .catch(() => {});

    this.applyConstructionSlot(0);
  }

  private applyConstructionSlot(idx: number): void {
    this.constructionSlotIdx = idx % CONSTRUCTION_SLOTS.length;
    const slot = CONSTRUCTION_SLOTS[this.constructionSlotIdx];
    this.constructionGroup.position.set(slot.x, 0, slot.z);
    this.constructionGroup.rotation.y = slot.rotY;
  }

  public setVisible(visible: boolean): void {
    this.group.visible = visible;
  }

  public reset(px = 0, pz = 36, difficulty: CareerDifficulty = 'medium'): void {
    this.difficulty = difficulty;
    this.timeLeft = CAREER_DIFFICULTY_CONFIG[difficulty].courier.shiftDurationSec;
    this.elapsedShift = 0;
    this.score = 0;
    this.deliveries = 0;
    this.streak = 1;
    this.bestStreak = 1;
    this.perfectDeliveries = 0;
    this.shortcutsUsed = 0;
    this.rivalsPassed = 0;
    this.finished = false;
    this.activeOrder = null;
    this.constructionTimer = 0;
    this.constructionCooldown = 0;
    this.applyConstructionSlot(0);
    for (const r of this.rivals) {
      r.cooldown = 0;
    }
    this.spawnPickupChoices(px, pz);
  }

  private spawnPickupChoices(px: number, pz: number): void {
    this.activeOrder = null;
    this.dropoffGroup.visible = false;

    const sorted = [...this.shopPool].sort(
      (a, b) => Math.hypot(a.x - px, a.z - pz) - Math.hypot(b.x - px, b.z - pz)
    );
    const chosen: Array<{ name: string; x: number; z: number; kind: 'food' | 'drink' }> = [];
    for (const s of sorted) {
      const dist = Math.hypot(s.x - px, s.z - pz);
      if (dist < 24) continue;
      if (chosen.some((c) => Math.hypot(c.x - s.x, c.z - s.z) < 40)) continue;
      chosen.push(s);
      if (chosen.length >= 3) break;
    }
    while (chosen.length < 3 && sorted.length > chosen.length) {
      const next = sorted.find((s) => !chosen.includes(s));
      if (!next) break;
      chosen.push(next);
    }

    this.pickupOptions = chosen.map((shop, i) => {
      const tier: CourierOrderTier = i === 2 && this.streak >= 3 ? 3 : i === 0 ? 1 : 2;
      const itemKind = tier === 1 ? 'drink' : tier === 2 ? 'burger' : 'coffee';
      const basePoints = tier === 1 ? 100 : tier === 2 ? 175 : 280;
      const baseTimeBonus = CAREER_DIFFICULTY_CONFIG[this.difficulty].courier.timeBonusTier[tier - 1];
      const node = this.pickupNodes[i];
      if (node) {
        node.group.position.set(shop.x, 0, shop.z);
        node.group.visible = true;
      }
      return {
        shopName: shop.name,
        x: shop.x,
        z: shop.z,
        tier,
        itemKind,
        basePoints,
        baseTimeBonus,
      };
    });
  }

  private pickDropoffForOrder(opt: CourierPickupOption): DropoffSpec {
    const minDist = opt.tier === 1 ? 220 : opt.tier === 2 ? 380 : 540;
    const maxDist = opt.tier === 1 ? 460 : opt.tier === 2 ? 780 : 1100;
    const matches = DROPOFF_POOL.filter((d) => {
      const dist = Math.hypot(d.x - opt.x, d.z - opt.z);
      return dist >= minDist && dist <= maxDist;
    });
    const pool = matches.length > 0 ? matches : DROPOFF_POOL;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  public getMedal(): DownhillMedal {
    if (this.deliveries >= 10) return 'gold';
    if (this.deliveries >= 7) return 'silver';
    if (this.deliveries >= 4) return 'bronze';
    return null;
  }

  public getCoinsReward(): number {
    return Math.max(15, Math.floor(this.score / 25) + this.deliveries * 8);
  }

  public onTrafficBump(bikeType: BikeType, callbacks: CourierCallbacks): void {
    if (!this.activeOrder) return;
    const dmg =
      bikeType === 'mtb' ? 0.12 : bikeType === 'kopling' ? 0.14 : bikeType === 'commuter' ? 0.15 : 0.24;
    this.applyConditionDamage(dmg, callbacks);
  }

  public onSpeedBumpHit(bikeType: BikeType, callbacks: CourierCallbacks): void {
    if (!this.activeOrder) return;
    const dmg =
      bikeType === 'mtb' || bikeType === 'kopling' ? 0.06 : bikeType === 'commuter' ? 0.07 : 0.12;
    this.applyConditionDamage(dmg, callbacks);
  }

  public onCatHit(bikeType: BikeType, callbacks: CourierCallbacks): void {
    if (!this.activeOrder) return;
    const dmg =
      bikeType === 'mtb' || bikeType === 'kopling' ? 0.05 : bikeType === 'commuter' ? 0.06 : 0.10;
    this.applyConditionDamage(dmg, callbacks);
  }

  public onSpeedBumpClear(): void {
    this.score += 15;
  }

  public onNearMiss(): void {
    this.score += 20;
  }

  public onPhotoSnap(): void {
    this.score += 25;
  }

  public onCatClear(): void {
    this.score += 15;
  }

  private applyConditionDamage(amount: number, callbacks: CourierCallbacks): void {
    if (!this.activeOrder) return;
    const scaled = amount * CAREER_DIFFICULTY_CONFIG[this.difficulty].courier.damageMult;
    this.activeOrder.condition = Math.max(0, this.activeOrder.condition - scaled);
    let streakLost = false;
    if (this.activeOrder.condition <= 0 && this.streak > 1) {
      this.streak = 1;
      streakLost = true;
    }
    callbacks.onConditionDamaged(this.activeOrder.condition, streakLost);
  }

  public step(
    px: number,
    pz: number,
    onFlyover: boolean,
    bikeType: BikeType,
    dt: number,
    elapsed: number,
    callbacks: CourierCallbacks,
    hopY = 0
  ): void {
    if (this.finished) return;

    this.elapsedShift += dt;
    this.timeLeft = Math.max(0, this.timeLeft - dt);
    if (this.timeLeft <= 0) {
      this.finished = true;
      callbacks.onFinish();
      return;
    }

    // Rotate construction zone every 35s
    this.constructionTimer += dt;
    if (this.constructionTimer >= 35) {
      this.constructionTimer = 0;
      this.applyConstructionSlot(this.constructionSlotIdx + 1);
    }
    if (this.constructionCooldown > 0) {
      this.constructionCooldown = Math.max(0, this.constructionCooldown - dt);
    }
    const cSlot = CONSTRUCTION_SLOTS[this.constructionSlotIdx];
    if (!onFlyover && hopY < 0.6 && this.constructionCooldown <= 0) {
      const dx = px - cSlot.x;
      const dz = pz - cSlot.z;
      const cosC = Math.cos(cSlot.rotY);
      const sinC = Math.sin(cSlot.rotY);
      const lx = dx * cosC - dz * sinC;
      const lz = dx * sinC + dz * cosC;
      if (Math.abs(lx) < 1.35 && lz > -2.75 && lz < 1.95) {
        this.constructionCooldown = 1.8;
        this.applyConditionDamage(
          bikeType === 'mtb' ? 0.08 : bikeType === 'kopling' ? 0.09 : bikeType === 'commuter' ? 0.10 : 0.16,
          callbacks
        );
        callbacks.onConeHit();
      }
    }

    // Update rival courier scooters
    const rivalMult = CAREER_DIFFICULTY_CONFIG[this.difficulty].courier.rivalSpeedMult;
    for (const r of this.rivals) {
      if (r.cooldown > 0) r.cooldown = Math.max(0, r.cooldown - dt);
      r.pos += r.dir * r.speed * rivalMult * dt;
      if (r.pos > r.maxPos) {
        r.pos = r.maxPos;
        r.dir = -1;
        r.fixedCoord = r.axis === 'x' ? 4.2 : Math.abs(r.fixedCoord) < 20 ? -4.2 : 275.8;
      } else if (r.pos < r.minPos) {
        r.pos = r.minPos;
        r.dir = 1;
        r.fixedCoord = r.axis === 'x' ? -4.2 : Math.abs(r.fixedCoord) < 20 ? 4.2 : 284.2;
      }
      r.x = r.axis === 'x' ? r.pos : r.fixedCoord;
      r.z = r.axis === 'z' ? r.pos : r.fixedCoord;
      r.group.position.set(r.x, 0.02, r.z);
      r.group.rotation.y = r.axis === 'x' ? (r.dir > 0 ? Math.PI * 0.5 : -Math.PI * 0.5) : r.dir > 0 ? 0 : Math.PI;
      r.marker.rotation.y += dt * 2.2;

      if (!onFlyover && r.cooldown <= 0) {
        const dist = Math.hypot(px - r.x, pz - r.z);
        if (dist < 1.35 && hopY < 0.9) {
          r.cooldown = 3.0;
          this.applyConditionDamage(0.18, callbacks);
          callbacks.onConeHit();
        } else if (dist >= 1.35 && dist < 4.2) {
          r.cooldown = 8.0;
          this.rivalsPassed++;
          this.score += 30;
          callbacks.onRivalPass(30);
        }
      }
    }

    // Pickup or Dropoff detection
    if (!this.activeOrder) {
      for (const opt of this.pickupOptions) {
        if (!onFlyover && Math.hypot(px - opt.x, pz - opt.z) < 5.2) {
          const drop = this.pickDropoffForOrder(opt);
          this.activeOrder = {
            tier: opt.tier,
            shopName: opt.shopName,
            dropoffKey: drop.key,
            dropoffX: drop.x,
            dropoffZ: drop.z,
            condition: 1.0,
            basePoints: opt.basePoints,
            baseTimeBonus: opt.baseTimeBonus,
            usedShortcut: false,
            startDist: Math.hypot(drop.x - opt.x, drop.z - opt.z),
          };
          for (const node of this.pickupNodes) {
            node.group.visible = false;
          }
          this.activeDropoffNpcIdx = (this.activeDropoffNpcIdx + 1) % Math.max(1, this.dropoffNpcs.length);
          this.dropoffNpcs.forEach((n, idx) => {
            n.group.visible = idx === this.activeDropoffNpcIdx;
            if (idx === this.activeDropoffNpcIdx) n.play('wave', 1.0, true);
          });
          this.dropoffGroup.position.set(drop.x, 0, drop.z);
          this.dropoffGroup.visible = true;
          callbacks.onPickup(this.activeOrder);
          break;
        }
      }
    } else {
      // Check Gang Shortcuts
      if (!onFlyover && !this.activeOrder.usedShortcut) {
        for (const rect of SHORTCUT_RECTS) {
          if (px >= rect.minX && px <= rect.maxX && pz >= rect.minZ && pz <= rect.maxZ) {
            this.activeOrder.usedShortcut = true;
            this.shortcutsUsed++;
            callbacks.onShortcutBonus();
            break;
          }
        }
      }

      // Check Dropoff
      if (!onFlyover && Math.hypot(px - this.activeOrder.dropoffX, pz - this.activeOrder.dropoffZ) < 5.8) {
        const order = this.activeOrder;
        const cond = order.condition;
        const condBonus = cond >= 0.9 ? 4 : cond >= 0.7 ? 2 : 0;
        const shortcutBonus = order.usedShortcut ? 3 : 0;
        const timeBonusSec = order.baseTimeBonus + condBonus + shortcutBonus;
        const scoreEarned = Math.round(order.basePoints * this.streak * (0.5 + 0.5 * cond));

        this.deliveries++;
        if (cond >= 0.9) this.perfectDeliveries++;
        this.score += scoreEarned;
        this.timeLeft = Math.min(180, this.timeLeft + timeBonusSec);

        if (cond >= 0.5) {
          this.streak = Math.min(5, this.streak + 1);
          if (this.streak > this.bestStreak) this.bestStreak = this.streak;
        } else {
          this.streak = 1;
        }

        const activeNpc = this.dropoffNpcs[this.activeDropoffNpcIdx];
        if (activeNpc) activeNpc.play('dance', 1.0, true);

        callbacks.onDeliver(order, scoreEarned, timeBonusSec, this.streak);
        this.spawnPickupChoices(px, pz);
      }
    }

    this.updateVisuals(dt, elapsed, px, pz);
  }

  public updateVisuals(dt: number, elapsed: number, viewX?: number, viewZ?: number): void {
    const pulse = 1 + Math.sin(elapsed * 5.0) * 0.1;
    const hasView = viewX !== undefined && viewZ !== undefined;
    const animCullSq = 110 * 110;
    const ringCullSq = 180 * 180;
    for (let i = 0; i < this.pickupNodes.length; i++) {
      const node = this.pickupNodes[i];
      if (!node.group.visible) continue;
      if (hasView) {
        const dx = node.group.position.x - viewX!;
        const dz = node.group.position.z - viewZ!;
        const dSq = dx * dx + dz * dz;
        if (dSq > ringCullSq) continue;
        node.ring.scale.setScalar(pulse);
        node.propSlot.rotation.y += dt * 1.8;
        node.propSlot.position.y = 2.0 + Math.sin(elapsed * 3.0 + i) * 0.14;
        if (dSq <= animCullSq) node.npc?.mixer.update(dt);
      } else {
        node.ring.scale.setScalar(pulse);
        node.propSlot.rotation.y += dt * 1.8;
        node.propSlot.position.y = 2.0 + Math.sin(elapsed * 3.0 + i) * 0.14;
        node.npc?.mixer.update(dt);
      }
    }
    if (this.dropoffGroup.visible) {
      const dropDx = hasView ? this.dropoffGroup.position.x - viewX! : 0;
      const dropDz = hasView ? this.dropoffGroup.position.z - viewZ! : 0;
      const dropDSq = dropDx * dropDx + dropDz * dropDz;
      if (!hasView || dropDSq <= ringCullSq) {
        this.dropoffRing.scale.setScalar(pulse);
      }
      if (!hasView || dropDSq <= animCullSq) {
        for (const npc of this.dropoffNpcs) {
          if (npc.group.visible) npc.mixer.update(dt);
        }
      }
    }
    if (this.constructionWorker) {
      if (!hasView) {
        this.constructionWorker.mixer.update(dt);
      } else {
        const dx = this.constructionWorker.group.position.x - viewX!;
        const dz = this.constructionWorker.group.position.z - viewZ!;
        if (dx * dx + dz * dz <= animCullSq) this.constructionWorker.mixer.update(dt);
      }
    }
  }

  public getCompassTarget(px: number, pz: number, pyaw: number): {
    label: string;
    dist: number;
    deg: number;
    isDropoff: boolean;
  } | null {
    let tx: number | null = null;
    let tz: number | null = null;
    let label = '';
    let isDropoff = false;

    if (this.activeOrder) {
      tx = this.activeOrder.dropoffX;
      tz = this.activeOrder.dropoffZ;
      label = t(this.activeOrder.dropoffKey as Parameters<typeof t>[0]);
      isDropoff = true;
    } else if (this.pickupOptions.length > 0) {
      let best = Infinity;
      for (const opt of this.pickupOptions) {
        const d = Math.hypot(opt.x - px, opt.z - pz);
        if (d < best) {
          best = d;
          tx = opt.x;
          tz = opt.z;
          label = opt.shopName;
        }
      }
    }

    if (tx === null || tz === null) return null;
    const dx = tx - px;
    const dz = tz - pz;
    const dist = Math.round(Math.hypot(dx, dz));
    const dotF = dx * Math.sin(pyaw) + dz * Math.cos(pyaw);
    const dotR = dx * -Math.cos(pyaw) + dz * Math.sin(pyaw);
    const deg = (Math.atan2(dotR, dotF) * 180) / Math.PI;
    return { label, dist, deg, isDropoff };
  }

  public getMinimapPins(): CourierMinimapPin[] {
    const pins: CourierMinimapPin[] = [];
    if (this.activeOrder) {
      pins.push({
        x: this.activeOrder.dropoffX,
        z: this.activeOrder.dropoffZ,
        color: '#facc15',
        kind: 'dropoff',
      });
    } else {
      for (const opt of this.pickupOptions) {
        pins.push({
          x: opt.x,
          z: opt.z,
          color: opt.tier === 3 ? '#f43f5e' : opt.tier === 2 ? '#f59e0b' : '#22c55e',
          kind: 'pickup',
        });
      }
    }
    for (const r of this.rivals) {
      pins.push({ x: r.x, z: r.z, color: '#fb923c', kind: 'rival' });
    }
    return pins;
  }

  public dispose(): void {
    this.disposed = true;
    this.group.removeFromParent();
  }
}
