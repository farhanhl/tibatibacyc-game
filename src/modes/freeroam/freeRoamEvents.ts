import * as THREE from 'three';
import {
  instantiatePolyCharacter,
  instantiatePolyStatic,
  loadPolyAsset,
  POLY_ANIMALS,
  POLY_CHARACTERS,
  POLY_UTILITIES,
} from '../../assets/polyMollyAssets';
import { t } from '../../core/i18n';
import { BikeType, RacerState } from '../../core/types';
import { CyclistMesh } from '../../entities/cyclist';
import type { FreeRoamSimulation, FreeRoamWorld, InteractPrompt } from './freeroam';

export type FreeRoamEventKind = 'bike_thief' | 'runaway_cat' | 'jumat_berkah';
export type FreeRoamEventPhase = 'idle' | 'alert' | 'pickup' | 'chase' | 'recover' | 'deliver' | 'return';

export interface FreeRoamEventHudState {
  kind: FreeRoamEventKind;
  phase: FreeRoamEventPhase;
  title: string;
  timerSec: number;
  meta: string;
}

export interface FreeRoamEventMinimapPin {
  x: number;
  z: number;
  color: string;
  pulse?: boolean;
}

export interface FreeRoamEventCompass {
  x: number;
  z: number;
  label: string;
  theme: FreeRoamEventKind;
}

export interface FreeRoamEventCallbacks {
  onEventToast: (msg: string, duration?: number) => void;
  onAwardCoins: (coins: number) => void;
  onStaminaBoost: (delta: number) => void;
  onPlaySfx: (kind: 'alert' | 'interact' | 'catch' | 'cat_meow' | 'startle' | 'win' | 'fail') => void;
}

interface PulseBeacon {
  group: THREE.Group;
  ring: THREE.Mesh;
  beam: THREE.Mesh;
}

interface CatArena {
  id: 'alun' | 'gang';
  ownerX: number;
  ownerZ: number;
  ownerRotY: number;
  catStartX: number;
  catStartZ: number;
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  repellers: ReadonlyArray<{ x: number; z: number; r: number }>;
}

interface JumatRecipient {
  x: number;
  z: number;
  rotY: number;
  delivered: boolean;
  beacon: PulseBeacon;
}

const THIEF_OWNER_ANCHORS: ReadonlyArray<{ x: number; z: number; rotY: number }> = [
  { x: -10.5, z: -110, rotY: Math.PI * 0.5 },
  { x: 10.5, z: 145, rotY: -Math.PI * 0.5 },
  { x: -95, z: 249.5, rotY: 0 },
  { x: 269.5, z: -60, rotY: -Math.PI * 0.5 },
];

const THIEF_ESCAPE_WAYPOINTS: ReadonlyArray<[number, number]> = [
  [-276, 256],
  [0, 256],
  [276, 256],
  [276, 0],
  [276, -276],
  [46, -276],
  [0, -322],
  [-46, -276],
  [-276, -276],
  [-276, 0],
];

const CAT_ARENAS: readonly CatArena[] = [
  {
    id: 'alun',
    ownerX: -122,
    ownerZ: 124,
    ownerRotY: -Math.PI * 0.5,
    catStartX: -152,
    catStartZ: 114,
    minX: -188,
    maxX: -92,
    minZ: 86,
    maxZ: 174,
    repellers: [
      { x: -140, z: 130, r: 8.2 },
      { x: -115, z: 105, r: 2.8 },
      { x: -165, z: 105, r: 2.8 },
      { x: -115, z: 155, r: 2.8 },
      { x: -165, z: 155, r: 2.8 },
      { x: -140, z: 82, r: 2.8 },
      { x: -140, z: 178, r: 2.8 },
      { x: -100, z: 130, r: 4.5 },
      { x: -180, z: 130, r: 4.5 },
    ],
  },
  {
    id: 'gang',
    ownerX: 26,
    ownerZ: -138.2,
    ownerRotY: Math.PI * 0.5,
    catStartX: 85,
    catStartZ: -140,
    minX: 28,
    maxX: 248,
    minZ: -141.6,
    maxZ: -138.4,
    repellers: [],
  },
];

const JUMAT_PICKUP_POS = { x: -201.5, z: 68, rotY: Math.PI * 0.5 };

const JUMAT_RECIPIENT_POOL: ReadonlyArray<{ x: number; z: number; rotY: number }> = [
  { x: -92, z: 130, rotY: -Math.PI * 0.5 },
  { x: -12.5, z: -62, rotY: Math.PI * 0.5 },
  { x: -21.5, z: 242, rotY: Math.PI * 0.5 },
  { x: 10.5, z: 110, rotY: -Math.PI * 0.5 },
  { x: -32, z: -44, rotY: Math.PI * 0.5 },
  { x: 24, z: 336, rotY: Math.PI },
  { x: 130, z: -138.2, rotY: 0 },
  { x: 46, z: -268, rotY: -Math.PI * 0.5 },
];

const JUMAT_CHAR_POOL: readonly string[] = [
  POLY_CHARACTERS.suburbanMom,
  POLY_CHARACTERS.deliveryMan,
  POLY_CHARACTERS.constructionWorker,
  POLY_CHARACTERS.studentF,
  POLY_CHARACTERS.jogger,
  POLY_CHARACTERS.arcadeTeen,
];

function createPulseBeacon(radius: number, colorHex: number, parent: THREE.Object3D): PulseBeacon {
  const group = new THREE.Group();
  const ringGeo = new THREE.RingGeometry(Math.max(0.3, radius - 0.35), radius, 28);
  ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(
    ringGeo,
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.78,
      side: THREE.DoubleSide,
    })
  );
  ring.position.y = 0.08;

  const beam = new THREE.Mesh(
    new THREE.CylinderGeometry(0.14, 0.42, 8.5, 10, 1, true),
    new THREE.MeshBasicMaterial({
      color: colorHex,
      transparent: true,
      opacity: 0.16,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  beam.position.y = 4.25;

  group.add(ring, beam);
  parent.add(group);
  return { group, ring, beam };
}

function createOverheadArrow(colorHex: number, parent: THREE.Object3D): THREE.Mesh {
  const geo = new THREE.ConeGeometry(0.32, 0.72, 6);
  geo.rotateX(Math.PI);
  const mesh = new THREE.Mesh(
    geo,
    new THREE.MeshBasicMaterial({ color: colorHex })
  );
  parent.add(mesh);
  return mesh;
}

export class FreeRoamEventManager {
  private readonly root = new THREE.Group();
  private readonly eventGroup = new THREE.Group();
  private readonly mixers: THREE.AnimationMixer[] = [];
  private readonly beaconList: PulseBeacon[] = [];
  private readonly thiefCurve: THREE.CatmullRomCurve3;
  private readonly thiefCurveLen: number;

  private kind: FreeRoamEventKind | null = null;
  private phase: FreeRoamEventPhase = 'idle';
  private timerSec = 0;
  private cooldownSec = 28;
  private bag: FreeRoamEventKind[] = [];
  private lastKind: FreeRoamEventKind | null = null;
  private spawnToken = 0;

  // Shared owner beacon for thief & cat events
  private ownerX = 0;
  private ownerZ = 0;
  private ownerBeacon: PulseBeacon | null = null;

  // Bike Thief state
  private thiefMesh: CyclistMesh | null = null;
  private thiefState: RacerState | null = null;
  private thiefS = 0;
  private thiefX = 0;
  private thiefZ = 0;
  private thiefArrow: THREE.Mesh | null = null;
  private thiefRing: THREE.Mesh | null = null;
  private thiefStartleTimer = 0;
  private bellStartleCooldown = 0;
  private tackleProgress = 0;
  private bikeThiefLockoutSec = 0;
  private thiefFleeDelay = 0;

  // Runaway Cat state
  private catArena: CatArena = CAT_ARENAS[0];
  private catGroup: THREE.Group | null = null;
  private catX = 0;
  private catZ = 0;
  private catYaw = 0;
  private catRunCycle = 0;
  private catRestTimer = 0;
  private catPhaseTimer = 0;
  private catMeowCooldown = 0;
  private catCaughtOnFoot = false;
  private catArrow: THREE.Mesh | null = null;

  // Jumat Berkah state
  private jumatPickupBeacon: PulseBeacon | null = null;
  private jumatRecipients: JumatRecipient[] = [];
  private jumatDelivered = 0;

  constructor(world: FreeRoamWorld) {
    this.root.add(this.eventGroup);
    world.group.add(this.root);

    const pts = THIEF_ESCAPE_WAYPOINTS.map(([x, z]) => new THREE.Vector3(x, 0.05, z));
    this.thiefCurve = new THREE.CatmullRomCurve3(pts, true, 'catmullrom', 0.15);
    this.thiefCurveLen = this.thiefCurve.getLength();
    this.cooldownSec = 40 + Math.random() * 15;
  }

  public isActive(): boolean {
    return this.phase !== 'idle';
  }

  public isCommitted(): boolean {
    return (
      this.phase === 'chase' ||
      this.phase === 'recover' ||
      this.phase === 'deliver' ||
      this.phase === 'return'
    );
  }

  public reset(): void {
    this.clearEventVisuals();
    this.kind = null;
    this.phase = 'idle';
    this.timerSec = 0;
    this.cooldownSec = 40 + Math.random() * 15;
    this.bikeThiefLockoutSec = 0;
    this.bag = [];
    this.lastKind = null;
  }

  public cancelSilent(): void {
    if (this.phase === 'idle') return;
    if (this.kind === 'bike_thief') {
      this.bikeThiefLockoutSec = 210;
    }
    this.clearEventVisuals();
    this.kind = null;
    this.phase = 'idle';
    this.timerSec = 0;
    this.cooldownSec = 70 + Math.random() * 35;
  }

  private nextRandomKind(): FreeRoamEventKind {
    if (this.bag.length === 0) {
      const fresh: FreeRoamEventKind[] = ['bike_thief', 'runaway_cat', 'jumat_berkah'];
      for (let i = fresh.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        const tmp = fresh[i];
        fresh[i] = fresh[j];
        fresh[j] = tmp;
      }
      if (this.lastKind && fresh[fresh.length - 1] === this.lastKind) {
        const swap = fresh[0];
        fresh[0] = fresh[fresh.length - 1];
        fresh[fresh.length - 1] = swap;
      }
      this.bag = fresh;
    }
    let picked = this.bag.pop()!;
    if (picked === 'bike_thief' && this.bikeThiefLockoutSec > 0) {
      const altIdx = this.bag.findIndex((k) => k !== 'bike_thief');
      if (altIdx >= 0) {
        const alt = this.bag[altIdx];
        this.bag[altIdx] = picked;
        picked = alt;
      } else {
        picked = this.lastKind === 'runaway_cat' ? 'jumat_berkah' : 'runaway_cat';
      }
    }
    this.lastKind = picked;
    return picked;
  }

  private clearEventVisuals(): void {
    this.spawnToken++;
    if (this.thiefMesh) {
      this.thiefMesh.dispose();
      this.thiefMesh = null;
    }
    this.thiefState = null;
    this.thiefArrow = null;
    this.thiefRing = null;
    this.ownerBeacon = null;
    this.catGroup = null;
    this.catArrow = null;
    this.jumatPickupBeacon = null;
    this.jumatRecipients = [];
    this.mixers.length = 0;
    this.beaconList.length = 0;
    while (this.eventGroup.children.length > 0) {
      this.eventGroup.remove(this.eventGroup.children[0]);
    }
  }

  private spawnWavingNpc(
    charPath: string,
    x: number,
    z: number,
    rotY: number,
    groundY: number
  ): void {
    const token = this.spawnToken;
    void loadPolyAsset(charPath)
      .then((tpl) => {
        if (token !== this.spawnToken) return;
        const ch = instantiatePolyCharacter(tpl, 'wave', 0.96, 1.0);
        ch.group.position.set(x, groundY, z);
        ch.group.rotation.y = rotY;
        this.eventGroup.add(ch.group);
        this.mixers.push(ch.mixer);
      })
      .catch(() => {});
  }

  private spawnRandomEvent(
    sim: FreeRoamSimulation,
    world: FreeRoamWorld,
    callbacks: FreeRoamEventCallbacks
  ): void {
    this.clearEventVisuals();
    const nextKind = this.nextRandomKind();
    this.kind = nextKind;

    if (nextKind === 'bike_thief') {
      this.startBikeThief(sim, world, callbacks);
    } else if (nextKind === 'runaway_cat') {
      this.startRunawayCat(sim, world, callbacks);
    } else {
      this.startJumatBerkah(world, callbacks);
    }
  }

  private startBikeThief(
    sim: FreeRoamSimulation,
    world: FreeRoamWorld,
    callbacks: FreeRoamEventCallbacks
  ): void {
    // Pick nearest road anchor (preferring 45..150m from player)
    let chosen = THIEF_OWNER_ANCHORS[0];
    let bestScore = Infinity;
    for (const a of THIEF_OWNER_ANCHORS) {
      const d = Math.hypot(sim.x - a.x, sim.z - a.z);
      const penalty = d >= 45 && d <= 150 ? d : d + 180;
      if (penalty < bestScore) {
        bestScore = penalty;
        chosen = a;
      }
    }
    this.ownerX = chosen.x;
    this.ownerZ = chosen.z;
    const ownerY = world.isOnSidewalk(this.ownerX, this.ownerZ) ? 0.22 : 0.05;
    this.spawnWavingNpc(POLY_CHARACTERS.studentF, this.ownerX, this.ownerZ, chosen.rotY, ownerY);

    this.ownerBeacon = createPulseBeacon(2.6, 0xef4444, this.eventGroup);
    this.ownerBeacon.group.position.set(this.ownerX, ownerY, this.ownerZ);
    this.ownerBeacon.group.visible = false;
    this.beaconList.push(this.ownerBeacon);

    // Find closest S on escape loop to owner anchor
    let bestS = 0;
    let bestD = Infinity;
    for (let i = 0; i < 120; i++) {
      const s = (i / 120) * this.thiefCurveLen;
      const p = this.thiefCurve.getPointAt(i / 120);
      const d = Math.hypot(p.x - this.ownerX, p.z - this.ownerZ);
      if (d < bestD) {
        bestD = d;
        bestS = s;
      }
    }
    this.thiefS = (bestS + 20) % this.thiefCurveLen;
    const startPt = this.thiefCurve.getPointAt(this.thiefS / this.thiefCurveLen);
    this.thiefX = startPt.x;
    this.thiefZ = startPt.z;

    const thiefState: RacerState = {
      id: 410,
      name: 'MALING',
      isPlayer: false,
      bikeType: 'fixie',
      cyclistId: 'cyclist-4',
      jerseyColor: '#18181b',
      accentColor: '#ef4444',
      totalS: 0,
      lat: 0,
      latVel: 0,
      steerAngle: 0,
      speed: 9.5,
      stamina: 1,
      lean: 0,
      sprinting: true,
      coasting: false,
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
      aiBasePace: 12.5,
      aiLaneTimer: 0,
      aiSkill: 0.9,
      rank: 1,
    };
    this.thiefState = thiefState;
    this.thiefMesh = new CyclistMesh(this.eventGroup, thiefState);
    this.thiefArrow = createOverheadArrow(0xef4444, this.eventGroup);

    const ringGeo = new THREE.RingGeometry(1.1, 1.45, 24);
    ringGeo.rotateX(-Math.PI / 2);
    this.thiefRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xef4444, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    this.eventGroup.add(this.thiefRing);

    this.thiefStartleTimer = 0;
    this.bellStartleCooldown = 0;
    this.tackleProgress = 0;
    this.phase = 'alert';
    this.timerSec = 30;
    callbacks.onPlaySfx('alert');
    callbacks.onEventToast(t('ev_thief_alert'), 3.4);
  }

  private startRunawayCat(
    sim: FreeRoamSimulation,
    world: FreeRoamWorld,
    callbacks: FreeRoamEventCallbacks
  ): void {
    const dAlun = Math.hypot(sim.x - CAT_ARENAS[0].ownerX, sim.z - CAT_ARENAS[0].ownerZ);
    const dGang = Math.hypot(sim.x - CAT_ARENAS[1].ownerX, sim.z - CAT_ARENAS[1].ownerZ);
    this.catArena = dAlun <= dGang ? CAT_ARENAS[0] : CAT_ARENAS[1];

    this.ownerX = this.catArena.ownerX;
    this.ownerZ = this.catArena.ownerZ;
    const ownerY = world.isOnSidewalk(this.ownerX, this.ownerZ) ? 0.22 : 0.06;
    this.spawnWavingNpc(POLY_CHARACTERS.suburbanMom, this.ownerX, this.ownerZ, this.catArena.ownerRotY, ownerY);

    this.ownerBeacon = createPulseBeacon(2.4, 0xf59e0b, this.eventGroup);
    this.ownerBeacon.group.position.set(this.ownerX, ownerY, this.ownerZ);
    this.ownerBeacon.group.visible = false;
    this.beaconList.push(this.ownerBeacon);

    this.catX = this.catArena.catStartX;
    this.catZ = this.catArena.catStartZ;
    this.catYaw = 0;
    this.catRunCycle = 0;
    this.catRestTimer = 0;
    this.catPhaseTimer = 0;
    this.catMeowCooldown = 0;
    this.catCaughtOnFoot = false;

    const catGroup = new THREE.Group();
    catGroup.position.set(this.catX, 0.06, this.catZ);
    const ringGeo = new THREE.RingGeometry(0.7, 1.05, 24);
    ringGeo.rotateX(-Math.PI / 2);
    const glowRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, transparent: true, opacity: 0.85, side: THREE.DoubleSide })
    );
    glowRing.position.y = 0.03;
    catGroup.add(glowRing);
    this.eventGroup.add(catGroup);
    this.catGroup = catGroup;
    this.catArrow = createOverheadArrow(0xf59e0b, this.eventGroup);

    const token = this.spawnToken;
    void loadPolyAsset(POLY_ANIMALS.cat)
      .then((tpl) => {
        if (token !== this.spawnToken || !this.catGroup) return;
        const inst = instantiatePolyStatic(tpl, 1.15);
        this.catGroup.add(inst.group);
      })
      .catch(() => {});

    this.phase = 'alert';
    this.timerSec = 40;
    callbacks.onPlaySfx('alert');
    const placeName = t(this.catArena.id === 'alun' ? 'ev_cat_place_alun' : 'ev_cat_place_gang');
    callbacks.onEventToast(t('ev_cat_alert', { place: placeName }), 3.4);
  }

  private startJumatBerkah(
    world: FreeRoamWorld,
    callbacks: FreeRoamEventCallbacks
  ): void {
    const px = JUMAT_PICKUP_POS.x;
    const pz = JUMAT_PICKUP_POS.z;
    const py = world.isOnSidewalk(px, pz) ? 0.22 : 0.05;

    this.spawnWavingNpc(POLY_CHARACTERS.maleTraveller, px, pz, JUMAT_PICKUP_POS.rotY, py);

    const beacon = createPulseBeacon(2.6, 0x10b981, this.eventGroup);
    beacon.group.position.set(px, py, pz);
    this.beaconList.push(beacon);
    this.jumatPickupBeacon = beacon;

    // Small table with hamburger & soda cup props at pickup point
    const tableGroup = new THREE.Group();
    tableGroup.position.set(px - 1.2, py, pz + 1.0);
    const tableMesh = new THREE.Mesh(
      new THREE.BoxGeometry(1.1, 0.72, 0.7),
      new THREE.MeshStandardMaterial({ color: 0x854d0e, roughness: 0.8 })
    );
    tableMesh.position.y = 0.36;
    tableGroup.add(tableMesh);
    this.eventGroup.add(tableGroup);

    const token = this.spawnToken;
    void Promise.all([
      loadPolyAsset(POLY_UTILITIES.hamburger),
      loadPolyAsset(POLY_UTILITIES.sodaCup),
    ])
      .then(([burgerTpl, cupTpl]) => {
        if (token !== this.spawnToken) return;
        const burgerScale = 0.16 / Math.max(0.05, burgerTpl.size.y);
        const cupScale = 0.22 / Math.max(0.004, cupTpl.size.y);
        const b1 = instantiatePolyStatic(burgerTpl, burgerScale).group;
        b1.position.set(-0.24, 0.72, -0.06);
        const b2 = instantiatePolyStatic(burgerTpl, burgerScale).group;
        b2.position.set(-0.02, 0.72, 0.12);
        const c1 = instantiatePolyStatic(cupTpl, cupScale).group;
        c1.position.set(0.24, 0.72, -0.04);
        const c2 = instantiatePolyStatic(cupTpl, cupScale).group;
        c2.position.set(0.14, 0.72, 0.14);
        tableGroup.add(b1, b2, c1, c2);
      })
      .catch(() => {});

    this.jumatDelivered = 0;
    this.jumatRecipients = [];
    this.phase = 'pickup';
    this.timerSec = 50;
    callbacks.onPlaySfx('alert');
    callbacks.onEventToast(t('ev_jumat_alert'), 3.6);
  }

  private spawnJumatRecipients(world: FreeRoamWorld): void {
    const indices = JUMAT_RECIPIENT_POOL.map((_, i) => i);
    for (let i = indices.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      const tmp = indices[i];
      indices[i] = indices[j];
      indices[j] = tmp;
    }
    const chosen = indices.slice(0, 5);
    this.jumatRecipients = chosen.map((poolIdx, idx) => {
      const sp = JUMAT_RECIPIENT_POOL[poolIdx];
      const gy = world.isOnSidewalk(sp.x, sp.z) ? 0.22 : 0.05;
      this.spawnWavingNpc(JUMAT_CHAR_POOL[idx % JUMAT_CHAR_POOL.length], sp.x, sp.z, sp.rotY, gy);
      const beacon = createPulseBeacon(2.4, 0x10b981, this.eventGroup);
      beacon.group.position.set(sp.x, gy, sp.z);
      this.beaconList.push(beacon);
      return {
        x: sp.x,
        z: sp.z,
        rotY: sp.rotY,
        delivered: false,
        beacon,
      };
    });
  }

  public onPlayerBell(sim: FreeRoamSimulation, callbacks: FreeRoamEventCallbacks): boolean {
    if (this.kind !== 'bike_thief' || this.phase !== 'chase' || sim.onFlyover) return false;
    if (this.bellStartleCooldown > 0) return false;
    const dist = Math.hypot(sim.x - this.thiefX, sim.z - this.thiefZ);
    if (dist > 7.5) return false;

    this.thiefStartleTimer = 1.5;
    this.bellStartleCooldown = 3.0;
    this.tackleProgress = Math.min(1, this.tackleProgress + 0.25);
    callbacks.onPlaySfx('startle');
    callbacks.onEventToast(t('ev_thief_startled'), 1.8);
    return true;
  }

  public getActivePrompt(sim: FreeRoamSimulation, _world: FreeRoamWorld): InteractPrompt | null {
    if (this.phase === 'idle' || sim.onFlyover) return null;

    if (this.kind === 'bike_thief') {
      if (this.phase === 'recover' && Math.hypot(sim.x - this.thiefX, sim.z - this.thiefZ) <= 4.5) {
        return { kind: 'random_event', text: t('ev_thief_prompt_recover'), targetName: 'bike_thief_recover' };
      }
      if (this.phase === 'return' && Math.hypot(sim.x - this.ownerX, sim.z - this.ownerZ) <= 4.5) {
        return { kind: 'random_event', text: t('ev_thief_prompt_return'), targetName: 'bike_thief' };
      }
    } else if (this.kind === 'runaway_cat') {
      if (this.phase === 'chase' && sim.onFoot) {
        if (Math.hypot(sim.x - this.catX, sim.z - this.catZ) <= 2.8) {
          return { kind: 'random_event', text: t('ev_cat_prompt_catch'), targetName: 'runaway_cat' };
        }
      } else if (this.phase === 'return') {
        if (Math.hypot(sim.x - this.ownerX, sim.z - this.ownerZ) <= 4.0) {
          return { kind: 'random_event', text: t('ev_cat_prompt_return'), targetName: 'runaway_cat' };
        }
      }
    } else if (this.kind === 'jumat_berkah') {
      if (this.phase === 'pickup') {
        if (Math.hypot(sim.x - JUMAT_PICKUP_POS.x, sim.z - JUMAT_PICKUP_POS.z) <= 4.0) {
          return { kind: 'random_event', text: t('ev_jumat_prompt_pickup'), targetName: 'jumat_berkah' };
        }
      } else if (this.phase === 'deliver') {
        for (const rec of this.jumatRecipients) {
          if (!rec.delivered && Math.hypot(sim.x - rec.x, sim.z - rec.z) <= 3.8) {
            return { kind: 'random_event', text: t('ev_jumat_prompt_deliver'), targetName: 'jumat_berkah' };
          }
        }
      }
    }
    return null;
  }

  public tryInteract(
    sim: FreeRoamSimulation,
    world: FreeRoamWorld,
    callbacks: FreeRoamEventCallbacks
  ): boolean {
    const prompt = this.getActivePrompt(sim, world);
    if (!prompt) return false;

    if (this.kind === 'bike_thief') {
      if (this.phase === 'recover') {
        this.secureStolenBike(callbacks);
        return true;
      }
      if (this.phase === 'return') {
        this.completeBikeThief(callbacks);
        return true;
      }
    }
    if (this.kind === 'runaway_cat') {
      if (this.phase === 'chase') {
        this.catchCat(sim, callbacks);
        return true;
      }
      if (this.phase === 'return') {
        this.completeRunawayCat(callbacks);
        return true;
      }
    }
    if (this.kind === 'jumat_berkah') {
      if (this.phase === 'pickup') {
        this.completeJumatPickup(world, callbacks);
        return true;
      }
      if (this.phase === 'deliver') {
        for (const rec of this.jumatRecipients) {
          if (!rec.delivered && Math.hypot(sim.x - rec.x, sim.z - rec.z) <= 3.8) {
            this.deliverOneJumat(rec, callbacks);
            return true;
          }
        }
      }
    }
    return false;
  }

  private secureStolenBike(callbacks: FreeRoamEventCallbacks): void {
    if (this.thiefMesh) this.thiefMesh.root.visible = false;
    if (this.thiefArrow) this.thiefArrow.visible = false;
    if (this.thiefRing) this.thiefRing.visible = false;
    if (this.ownerBeacon) this.ownerBeacon.group.visible = true;
    this.phase = 'return';
    this.timerSec = 55;
    callbacks.onPlaySfx('interact');
    callbacks.onEventToast(t('ev_thief_secured'), 3.4);
  }

  private completeBikeThief(callbacks: FreeRoamEventCallbacks): void {
    const coins = 120 + (this.timerSec > 30 ? 30 : 0);
    callbacks.onAwardCoins(coins);
    callbacks.onPlaySfx('win');
    callbacks.onEventToast(t('ev_thief_win', { coins }), 3.6);
    this.bikeThiefLockoutSec = 210;
    this.clearEventVisuals();
    this.kind = null;
    this.phase = 'idle';
    this.cooldownSec = 70 + Math.random() * 35;
  }

  private catchCat(sim: FreeRoamSimulation, callbacks: FreeRoamEventCallbacks): void {
    this.catCaughtOnFoot = sim.onFoot;
    if (this.catGroup) this.catGroup.visible = false;
    if (this.catArrow) this.catArrow.visible = false;
    if (this.ownerBeacon) this.ownerBeacon.group.visible = true;
    this.phase = 'return';
    this.timerSec = 35;
    callbacks.onPlaySfx('cat_meow');
    callbacks.onEventToast(t('ev_cat_caught'), 3.0);
  }

  private completeRunawayCat(callbacks: FreeRoamEventCallbacks): void {
    const coins = 90 + (this.catCaughtOnFoot ? 25 : 0);
    callbacks.onAwardCoins(coins);
    callbacks.onPlaySfx('win');
    callbacks.onEventToast(t('ev_cat_win', { coins }), 3.6);
    this.clearEventVisuals();
    this.kind = null;
    this.phase = 'idle';
    this.cooldownSec = 70 + Math.random() * 35;
  }

  private completeJumatPickup(world: FreeRoamWorld, callbacks: FreeRoamEventCallbacks): void {
    if (this.jumatPickupBeacon) this.jumatPickupBeacon.group.visible = false;
    this.spawnJumatRecipients(world);
    this.phase = 'deliver';
    this.timerSec = 110;
    callbacks.onPlaySfx('interact');
    callbacks.onEventToast(t('ev_jumat_pickup_done'), 3.4);
  }

  private deliverOneJumat(rec: JumatRecipient, callbacks: FreeRoamEventCallbacks): void {
    rec.delivered = true;
    rec.beacon.group.visible = false;
    this.jumatDelivered++;
    callbacks.onAwardCoins(20);
    callbacks.onStaminaBoost(0.25);
    callbacks.onPlaySfx('interact');
    callbacks.onEventToast(
      t('ev_jumat_deliver_one', { done: this.jumatDelivered, total: 5, coins: 20 }),
      2.4
    );

    if (this.jumatDelivered >= 5) {
      const bonus = 40 + (this.timerSec > 35 ? 25 : 0);
      callbacks.onAwardCoins(bonus);
      callbacks.onPlaySfx('win');
      callbacks.onEventToast(t('ev_jumat_win', { coins: bonus }), 3.8);
      this.clearEventVisuals();
      this.kind = null;
      this.phase = 'idle';
      this.cooldownSec = 70 + Math.random() * 35;
    }
  }

  private failCurrentEvent(callbacks: FreeRoamEventCallbacks): void {
    if (this.kind === 'bike_thief') {
      this.bikeThiefLockoutSec = 210;
      callbacks.onEventToast(t('ev_thief_fail'), 3.0);
    } else if (this.kind === 'runaway_cat') {
      callbacks.onEventToast(t('ev_cat_fail'), 3.0);
    } else if (this.kind === 'jumat_berkah') {
      callbacks.onEventToast(t('ev_jumat_fail', { done: this.jumatDelivered, total: 5 }), 3.2);
    }
    callbacks.onPlaySfx('fail');
    this.clearEventVisuals();
    this.kind = null;
    this.phase = 'idle';
    this.cooldownSec = 70 + Math.random() * 35;
  }

  public step(
    dt: number,
    elapsed: number,
    sim: FreeRoamSimulation,
    world: FreeRoamWorld,
    allowSpawn: boolean,
    callbacks: FreeRoamEventCallbacks
  ): void {
    if (this.bikeThiefLockoutSec > 0) {
      this.bikeThiefLockoutSec = Math.max(0, this.bikeThiefLockoutSec - dt);
    }
    if (this.phase === 'idle') {
      if (!allowSpawn || sim.bikeFallen) return;
      this.cooldownSec -= dt;
      if (this.cooldownSec <= 0) {
        this.spawnRandomEvent(sim, world, callbacks);
      }
      return;
    }

    for (const m of this.mixers) {
      m.update(dt);
    }
    const pulse = 1 + Math.sin(elapsed * 5.2) * 0.09;
    for (const b of this.beaconList) {
      if (b.group.visible) b.ring.scale.setScalar(pulse);
    }

    this.timerSec -= dt;
    if (this.timerSec <= 0) {
      if (this.phase === 'alert' || this.phase === 'pickup') {
        this.cancelSilent();
      } else {
        this.failCurrentEvent(callbacks);
      }
      return;
    }

    if (this.kind === 'bike_thief') {
      this.stepBikeThief(dt, elapsed, sim, callbacks);
    } else if (this.kind === 'runaway_cat') {
      this.stepRunawayCat(dt, elapsed, sim, callbacks);
    } else if (this.kind === 'jumat_berkah') {
      this.stepJumatBerkah(sim, world, callbacks);
    }
  }

  private stepBikeThief(
    dt: number,
    elapsed: number,
    sim: FreeRoamSimulation,
    callbacks: FreeRoamEventCallbacks
  ): void {
    if (this.bellStartleCooldown > 0) this.bellStartleCooldown = Math.max(0, this.bellStartleCooldown - dt);
    if (this.thiefStartleTimer > 0) this.thiefStartleTimer = Math.max(0, this.thiefStartleTimer - dt);

    const ts = this.thiefState;
    const tm = this.thiefMesh;
    if (!ts || !tm) return;

    if (this.phase === 'alert' || this.phase === 'chase') {
      const baseByBike: Record<BikeType, number> = {
        seli: 11.6,
        commuter: 11.6,
        kopling: 11.6,
        fixie: 12.8,
        gravel: 12.8,
        mtb: 12.8,
        roadbike: 13.8,
      };
      let targetSpd = this.phase === 'alert' ? 9.5 : baseByBike[sim.player.bikeType];
      const distPlayer = Math.hypot(sim.x - this.thiefX, sim.z - this.thiefZ);
      if (this.phase === 'chase' && distPlayer > 55) targetSpd *= 0.78;
      if (this.thiefStartleTimer > 0) targetSpd *= 0.72;

      ts.speed += (targetSpd - ts.speed) * Math.min(1, 3.0 * dt);
      this.thiefS = (this.thiefS + ts.speed * dt) % this.thiefCurveLen;
      const u = this.thiefS / this.thiefCurveLen;
      const pos = this.thiefCurve.getPointAt(u);
      const tan = this.thiefCurve.getTangentAt(u);
      const weave = this.phase === 'chase' ? Math.sin(elapsed * 1.4) * 1.8 : 0;

      this.thiefX = pos.x - tan.z * weave;
      this.thiefZ = pos.z + tan.x * weave;
      const yaw = Math.atan2(tan.x, tan.z);

      ts.wheelAngle += (ts.speed / 0.42) * dt;
      ts.pedalPhase += Math.min(11, Math.max(2, ts.speed * 0.5)) * dt;
      ts.lean = weave * 0.08;
      tm.updateWorld(ts, new THREE.Vector3(this.thiefX, 0.05, this.thiefZ), yaw, 0);

      if (this.thiefArrow) {
        this.thiefArrow.visible = true;
        this.thiefArrow.position.set(this.thiefX, 2.55 + Math.sin(elapsed * 4.5) * 0.14, this.thiefZ);
        this.thiefArrow.rotation.y = elapsed * 2.5;
      }
      if (this.thiefRing) {
        this.thiefRing.visible = true;
        this.thiefRing.position.set(this.thiefX, 0.09, this.thiefZ);
      }

      const dOwner = Math.hypot(sim.x - this.ownerX, sim.z - this.ownerZ);
      if (this.phase === 'alert') {
        if (!sim.onFlyover && (distPlayer <= 52 || dOwner <= 22)) {
          this.phase = 'chase';
          this.timerSec = 75;
          callbacks.onEventToast(t('ev_thief_chase_start'), 3.2);
        }
      } else {
        if (!sim.onFlyover && !sim.onFoot && distPlayer <= 4.2) {
          this.tackleProgress = Math.min(1, this.tackleProgress + dt / 2.2);
        } else if (distPlayer > 6.8) {
          this.tackleProgress = Math.max(0, this.tackleProgress - 0.12 * dt);
        }

        if (this.tackleProgress >= 1) {
          ts.speed = 0;
          tm.setBikeFallAngle(1.38);
          tm.setCrashProgress(1);
          tm.updateWorld(ts, new THREE.Vector3(this.thiefX, 0.05, this.thiefZ), yaw, 0);
          if (this.thiefArrow) {
            this.thiefArrow.visible = true;
            (this.thiefArrow.material as THREE.MeshBasicMaterial).color.setHex(0xfacc15);
          }
          if (this.thiefRing) {
            this.thiefRing.visible = true;
            (this.thiefRing.material as THREE.MeshBasicMaterial).color.setHex(0xfacc15);
          }
          this.thiefFleeDelay = 0.85;
          this.phase = 'recover';
          this.timerSec = 40;
          callbacks.onPlaySfx('catch');
          callbacks.onEventToast(t('ev_thief_recover_toast'), 3.6);
        }
      }
    } else if (this.phase === 'recover') {
      if (this.thiefFleeDelay > 0) {
        this.thiefFleeDelay -= dt;
        if (this.thiefFleeDelay <= 0) {
          tm.setRiderVisible(false);
        }
      }
      if (this.thiefArrow) {
        this.thiefArrow.visible = true;
        this.thiefArrow.position.set(this.thiefX, 1.65 + Math.sin(elapsed * 5) * 0.14, this.thiefZ);
        this.thiefArrow.rotation.y = elapsed * 2.5;
      }
      if (this.thiefRing) {
        this.thiefRing.visible = true;
        this.thiefRing.position.set(this.thiefX, 0.09, this.thiefZ);
        this.thiefRing.scale.setScalar(1 + Math.sin(elapsed * 5.2) * 0.1);
      }
      if (
        !sim.onFlyover &&
        !sim.onFoot &&
        Math.hypot(sim.x - this.thiefX, sim.z - this.thiefZ) <= 2.4 &&
        Math.abs(sim.player.speed) <= 4.0
      ) {
        this.secureStolenBike(callbacks);
      }
    } else if (this.phase === 'return') {
      if (
        !sim.onFlyover &&
        Math.hypot(sim.x - this.ownerX, sim.z - this.ownerZ) <= 4.5 &&
        (sim.onFoot || Math.abs(sim.player.speed) <= 6.5)
      ) {
        this.completeBikeThief(callbacks);
      }
    }
  }

  private stepRunawayCat(
    dt: number,
    elapsed: number,
    sim: FreeRoamSimulation,
    callbacks: FreeRoamEventCallbacks
  ): void {
    if (this.catMeowCooldown > 0) this.catMeowCooldown = Math.max(0, this.catMeowCooldown - dt);

    const distCat = Math.hypot(sim.x - this.catX, sim.z - this.catZ);
    const distOwner = Math.hypot(sim.x - this.ownerX, sim.z - this.ownerZ);

    if (this.phase === 'alert') {
      if (this.catArrow) {
        this.catArrow.visible = true;
        this.catArrow.position.set(this.catX, 1.55 + Math.sin(elapsed * 5) * 0.12, this.catZ);
        this.catArrow.rotation.y = elapsed * 2.5;
      }
      if (!sim.onFlyover && (distCat <= 28 || distOwner <= 22)) {
        this.phase = 'chase';
        this.timerSec = 60;
        callbacks.onEventToast(t('ev_cat_chase_start'), 3.2);
      }
      return;
    }

    if (this.phase === 'chase') {
      if (distCat < 22 && this.catMeowCooldown <= 0) {
        this.catMeowCooldown = 3.5;
        callbacks.onPlaySfx('cat_meow');
      }

      if (this.catRestTimer > 0) {
        this.catRestTimer -= dt;
      } else {
        this.catPhaseTimer += dt;
        if (this.catPhaseTimer >= 6.0) {
          this.catPhaseTimer = 0;
          this.catRestTimer = 1.4;
        }
      }

      const arena = this.catArena;
      if (this.catRestTimer <= 0) {
        let dirX = Math.sin(elapsed * 0.9);
        let dirZ = Math.cos(elapsed * 0.9);
        let spd = 3.2;

        if (distCat < 12 && distCat > 0.05) {
          const awayX = (this.catX - sim.x) / distCat;
          const awayZ = (this.catZ - sim.z) / distCat;
          const zig = Math.sin(elapsed * 3.1) * 0.45;
          dirX = awayX - awayZ * zig;
          dirZ = awayZ + awayX * zig;
          spd = 6.8;
        }

        // Repel from arena obstacles (fountain, canopy poles, ramps)
        for (const rep of arena.repellers) {
          const rx = this.catX - rep.x;
          const rz = this.catZ - rep.z;
          const rd = Math.hypot(rx, rz);
          if (rd < rep.r && rd > 0.05) {
            dirX += (rx / rd) * 2.2;
            dirZ += (rz / rd) * 2.2;
          }
        }

        const len = Math.hypot(dirX, dirZ) || 1;
        this.catX = THREE.MathUtils.clamp(this.catX + (dirX / len) * spd * dt, arena.minX, arena.maxX);
        this.catZ = THREE.MathUtils.clamp(this.catZ + (dirZ / len) * spd * dt, arena.minZ, arena.maxZ);
        this.catYaw = Math.atan2(dirX / len, dirZ / len);
        this.catRunCycle += spd * 2.2 * dt;
      }

      if (this.catGroup) {
        const hop = this.catRestTimer > 0 ? 0 : Math.abs(Math.sin(this.catRunCycle)) * 0.12;
        this.catGroup.position.set(this.catX, 0.06 + hop, this.catZ);
        this.catGroup.rotation.y = this.catYaw;
      }
      if (this.catArrow) {
        this.catArrow.visible = true;
        this.catArrow.position.set(this.catX, 1.55 + Math.sin(elapsed * 5) * 0.12, this.catZ);
        this.catArrow.rotation.y = elapsed * 2.5;
      }

      const caughtAuto =
        !sim.onFlyover &&
        ((sim.onFoot && distCat <= 1.9) ||
          (!sim.onFoot && distCat <= 2.2 && Math.abs(sim.player.speed) <= 7.5));
      if (caughtAuto) {
        this.catchCat(sim, callbacks);
      }
    } else if (this.phase === 'return') {
      if (!sim.onFlyover && distOwner <= 4.0) {
        this.completeRunawayCat(callbacks);
      }
    }
  }

  private stepJumatBerkah(
    sim: FreeRoamSimulation,
    world: FreeRoamWorld,
    callbacks: FreeRoamEventCallbacks
  ): void {
    if (sim.onFlyover) return;

    if (this.phase === 'pickup') {
      const d = Math.hypot(sim.x - JUMAT_PICKUP_POS.x, sim.z - JUMAT_PICKUP_POS.z);
      if (d <= 3.6 && (sim.onFoot || Math.abs(sim.player.speed) <= 5.5)) {
        this.completeJumatPickup(world, callbacks);
      }
    } else if (this.phase === 'deliver') {
      for (const rec of this.jumatRecipients) {
        if (rec.delivered) continue;
        const d = Math.hypot(sim.x - rec.x, sim.z - rec.z);
        if (d <= 3.4 && (sim.onFoot || Math.abs(sim.player.speed) <= 5.0)) {
          this.deliverOneJumat(rec, callbacks);
          break;
        }
      }
    }
  }

  public getHudState(): FreeRoamEventHudState | null {
    if (this.phase === 'idle' || !this.kind) return null;

    if (this.kind === 'bike_thief') {
      const meta =
        this.phase === 'alert'
          ? t('ev_thief_meta_alert')
          : this.phase === 'chase'
            ? t('ev_thief_meta_chase', { pct: Math.round(this.tackleProgress * 100) })
            : this.phase === 'recover'
              ? t('ev_thief_meta_recover')
              : t('ev_thief_meta_return');
      return {
        kind: this.kind,
        phase: this.phase,
        title: t('ev_thief_title'),
        timerSec: this.timerSec,
        meta,
      };
    }

    if (this.kind === 'runaway_cat') {
      const placeName = t(this.catArena.id === 'alun' ? 'ev_cat_place_alun' : 'ev_cat_place_gang');
      const meta =
        this.phase === 'alert'
          ? t('ev_cat_meta_alert', { place: placeName })
          : this.phase === 'chase'
            ? t('ev_cat_meta_chase')
            : t('ev_cat_meta_return');
      return {
        kind: this.kind,
        phase: this.phase,
        title: t('ev_cat_title'),
        timerSec: this.timerSec,
        meta,
      };
    }

    return {
      kind: this.kind,
      phase: this.phase,
      title: t('ev_jumat_title'),
      timerSec: this.timerSec,
      meta:
        this.phase === 'pickup'
          ? t('ev_jumat_meta_pickup')
          : t('ev_jumat_meta_deliver', { done: this.jumatDelivered, total: 5 }),
    };
  }

  public getCompassTarget(sim: FreeRoamSimulation): FreeRoamEventCompass | null {
    if (this.phase === 'idle' || !this.kind) return null;

    if (this.kind === 'bike_thief') {
      if (this.phase === 'return') {
        return { x: this.ownerX, z: this.ownerZ, label: t('ev_thief_title'), theme: 'bike_thief' };
      }
      return { x: this.thiefX, z: this.thiefZ, label: t('ev_thief_title'), theme: 'bike_thief' };
    }

    if (this.kind === 'runaway_cat') {
      if (this.phase === 'return') {
        return { x: this.ownerX, z: this.ownerZ, label: t('ev_cat_title'), theme: 'runaway_cat' };
      }
      return { x: this.catX, z: this.catZ, label: t('ev_cat_title'), theme: 'runaway_cat' };
    }

    if (this.phase === 'pickup') {
      return {
        x: JUMAT_PICKUP_POS.x,
        z: JUMAT_PICKUP_POS.z,
        label: t('ev_jumat_title'),
        theme: 'jumat_berkah',
      };
    }

    let best: JumatRecipient | null = null;
    let bestD = Infinity;
    for (const rec of this.jumatRecipients) {
      if (rec.delivered) continue;
      const d = Math.hypot(sim.x - rec.x, sim.z - rec.z);
      if (d < bestD) {
        bestD = d;
        best = rec;
      }
    }
    if (!best) return null;
    return { x: best.x, z: best.z, label: t('ev_jumat_title'), theme: 'jumat_berkah' };
  }

  public getMinimapPins(): FreeRoamEventMinimapPin[] {
    if (this.phase === 'idle' || !this.kind) return [];

    if (this.kind === 'bike_thief') {
      if (this.phase === 'return') {
        return [{ x: this.ownerX, z: this.ownerZ, color: '#ef4444', pulse: true }];
      }
      if (this.phase === 'recover') {
        return [{ x: this.thiefX, z: this.thiefZ, color: '#facc15', pulse: true }];
      }
      return [{ x: this.thiefX, z: this.thiefZ, color: '#ef4444', pulse: true }];
    }

    if (this.kind === 'runaway_cat') {
      if (this.phase === 'return') {
        return [{ x: this.ownerX, z: this.ownerZ, color: '#f59e0b', pulse: true }];
      }
      return [{ x: this.catX, z: this.catZ, color: '#f59e0b', pulse: true }];
    }

    if (this.phase === 'pickup') {
      return [{ x: JUMAT_PICKUP_POS.x, z: JUMAT_PICKUP_POS.z, color: '#10b981', pulse: true }];
    }

    return this.jumatRecipients
      .filter((r) => !r.delivered)
      .map((r) => ({ x: r.x, z: r.z, color: '#10b981', pulse: true }));
  }
}
