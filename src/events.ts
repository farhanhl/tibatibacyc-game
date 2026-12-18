import * as THREE from 'three';
import {
  attachPolyPhotographer,
  instantiatePolyStatic,
  loadPolyAsset,
  POLY_ANIMALS,
  POLY_CHARACTERS,
} from './polyMollyAssets';
import { CityTrack, ROAD_HALF_WIDTH } from './track';
import { RacerState, TrackSample, WeatherMode } from './types';

interface PhotographerSlot {
  s: number;
  side: -1 | 1;
  cooldown: number;
  flashTimer: number;
  flashMesh: THREE.Mesh;
}

interface CatSlot {
  s: number;
  lat: number;
  dir: -1 | 1;
  speed: number;
  cooldown: number;
  phase: number;
  group: THREE.Group;
}

interface PotholeSlot {
  s: number;
  lat: number;
  cooldown: number;
  puddleMat: THREE.MeshBasicMaterial;
}

interface ParticleSlot {
  active: boolean;
  x: number;
  y: number;
  z: number;
  vx: number;
  vy: number;
  vz: number;
  rx: number;
  ry: number;
  life: number;
  maxLife: number;
  spin: number;
  gravity: number;
}

interface ParticlePool {
  inst: THREE.InstancedMesh;
  slots: ParticleSlot[];
  cursor: number;
  hadActive: boolean;
}

export interface StreetEventCallbacks {
  onPhotoSnap: () => void;
  onCatHit: () => void;
  onCatClear: () => void;
  onCatNearby?: (distRatio: number) => void;
  onPotholeHit: (isWet: boolean) => void;
  onPotholeClear: () => void;
}

export class StreetEvents {
  private readonly photographers: PhotographerSlot[] = [];
  private readonly cats: CatSlot[] = [];
  private readonly potholes: PotholeSlot[] = [];
  private readonly particleGroup = new THREE.Group();
  private readonly particleDummy = new THREE.Object3D();
  private readonly confettiRedPool: ParticlePool;
  private readonly confettiWhitePool: ParticlePool;
  private readonly splashPool: ParticlePool;
  private readonly smokePool: ParticlePool;
  private readonly particlePools: ParticlePool[];
  private readonly polyActors: Array<{
    group: THREE.Object3D;
    mixer: THREE.AnimationMixer;
    x: number;
    z: number;
    accum: number;
  }> = [];
  private isWet = false;

  private readonly tmpSample: TrackSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };

  private readonly confettiGeo = new THREE.PlaneGeometry(0.16, 0.22);
  private readonly dropGeo = new THREE.SphereGeometry(0.06, 5, 5);
  private readonly puffGeo = new THREE.SphereGeometry(0.14, 6, 6);
  private readonly redMat = new THREE.MeshBasicMaterial({ color: 0xdc2626, side: THREE.DoubleSide });
  private readonly whiteMat = new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide });
  private readonly splashMat = new THREE.MeshBasicMaterial({ color: 0xbfdbfe, transparent: true, opacity: 0.8 });
  private readonly smokeMat = new THREE.MeshBasicMaterial({ color: 0xe2e8f0, transparent: true, opacity: 0.6 });

  private trackAttached = false;

  constructor(particleParent: THREE.Object3D) {
    this.confettiRedPool = this.createPool(this.confettiGeo, this.redMat, 80);
    this.confettiWhitePool = this.createPool(this.confettiGeo, this.whiteMat, 80);
    this.splashPool = this.createPool(this.dropGeo, this.splashMat, 64);
    this.smokePool = this.createPool(this.puffGeo, this.smokeMat, 80);
    this.particlePools = [this.confettiRedPool, this.confettiWhitePool, this.splashPool, this.smokePool];
    particleParent.add(this.particleGroup);
  }

  attachTrack(
    scene: THREE.Object3D,
    track: CityTrack,
    isClearOfShortcuts: (x: number, z: number, extra: number) => boolean
  ): void {
    if (this.trackAttached) return;
    this.trackAttached = true;
    this.buildPhotographers(scene, track, isClearOfShortcuts);
    this.buildCats(scene, track);
    this.buildPotholes(scene, track);
    this.setWeather(this.isWet ? 'gerimis' : 'cerah');
  }

  private createPool(geo: THREE.BufferGeometry, mat: THREE.Material, capacity: number): ParticlePool {
    const inst = new THREE.InstancedMesh(geo, mat, capacity);
    inst.frustumCulled = false;
    inst.count = 0;
    this.particleGroup.add(inst);
    const slots: ParticleSlot[] = [];
    for (let i = 0; i < capacity; i++) {
      slots.push({
        active: false,
        x: 0,
        y: 0,
        z: 0,
        vx: 0,
        vy: 0,
        vz: 0,
        rx: 0,
        ry: 0,
        life: 0,
        maxLife: 1,
        spin: 0,
        gravity: 0,
      });
    }
    return { inst, slots, cursor: 0, hadActive: false };
  }

  private spawnSlot(
    pool: ParticlePool,
    x: number,
    y: number,
    z: number,
    vx: number,
    vy: number,
    vz: number,
    maxLife: number,
    spin: number,
    gravity: number
  ): void {
    const len = pool.slots.length;
    let chosen: ParticleSlot | null = null;
    for (let i = 0; i < len; i++) {
      const idx = (pool.cursor + i) % len;
      if (!pool.slots[idx].active) {
        chosen = pool.slots[idx];
        pool.cursor = (idx + 1) % len;
        break;
      }
    }
    if (!chosen) {
      chosen = pool.slots[pool.cursor];
      pool.cursor = (pool.cursor + 1) % len;
    }
    chosen.active = true;
    chosen.x = x;
    chosen.y = y;
    chosen.z = z;
    chosen.vx = vx;
    chosen.vy = vy;
    chosen.vz = vz;
    chosen.rx = 0;
    chosen.ry = 0;
    chosen.life = 0;
    chosen.maxLife = maxLife;
    chosen.spin = spin;
    chosen.gravity = gravity;
  }

  private buildPhotographers(
    scene: THREE.Object3D,
    track: CityTrack,
    isClearOfShortcuts: (x: number, z: number, extra: number) => boolean
  ): void {
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0x0f172a,
      emissive: 0x1e3a5f,
      emissiveIntensity: 0.35,
      roughness: 0.15,
      metalness: 0.8,
    });
    const flashMat = new THREE.MeshBasicMaterial({ color: 0xffffff });

    const specs: Array<{ ratio: number; side: -1 | 1 }> = [
      { ratio: 0.055, side: -1 },
      { ratio: 0.195, side: 1 },
      { ratio: 0.695, side: -1 },
      { ratio: 0.785, side: -1 },
      { ratio: 0.905, side: -1 },
    ];

    for (const sp of specs) {
      const s = sp.ratio * track.length;
      track.sampleTrack(s, this.tmpSample);
      if (this.tmpSample.pos.y > 0.9) continue;

      const px = this.tmpSample.pos.x + this.tmpSample.right.x * sp.side * (ROAD_HALF_WIDTH + 0.95);
      const pz = this.tmpSample.pos.z + this.tmpSample.right.z * sp.side * (ROAD_HALF_WIDTH + 0.95);
      if (sp.side === 1 && !isClearOfShortcuts(px, pz, 4.0)) continue;

      const grp = new THREE.Group();
      grp.position.set(px, this.tmpSample.pos.y + 0.30, pz);
      grp.lookAt(
        this.tmpSample.pos.x - this.tmpSample.tangent.x * 8,
        this.tmpSample.pos.y + 0.30,
        this.tmpSample.pos.z - this.tmpSample.tangent.z * 8
      );

      attachPolyPhotographer(grp, POLY_CHARACTERS.referee, 0.96);

      const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.12, 0.13), darkMat);
      camBody.position.set(0, 1.43, 0.27);
      const viewfinder = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.045, 0.09), darkMat);
      viewfinder.position.set(0, 1.5, 0.26);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.056, 0.26, 10), darkMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, 1.42, 0.42);
      const lensGlass = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.015, 10), glassMat);
      lensGlass.rotation.x = Math.PI / 2;
      lensGlass.position.set(0, 1.42, 0.55);

      const flashMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), flashMat);
      flashMesh.position.set(0, 1.54, 0.46);
      flashMesh.visible = false;

      grp.add(camBody, viewfinder, lens, lensGlass, flashMesh);
      scene.add(grp);

      this.photographers.push({ s, side: sp.side, cooldown: 0, flashTimer: 0, flashMesh });
    }
  }

  private buildCats(scene: THREE.Object3D, track: CityTrack): void {
    const ratios = [0.15, 0.74, 0.89];
    ratios.forEach((r, idx) => {
      const s = r * track.length;
      const grp = new THREE.Group();

      void loadPolyAsset(POLY_ANIMALS.cat)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, 1.05);
          grp.add(inst.group);
        })
        .catch(() => {});

      scene.add(grp);

      this.cats.push({
        s,
        lat: idx % 2 === 0 ? -5.5 : 5.5,
        dir: idx % 2 === 0 ? 1 : -1,
        speed: 2.9 + idx * 0.25,
        cooldown: 0,
        phase: idx * 1.4,
        group: grp,
      });
    });
  }

  private buildPotholes(scene: THREE.Object3D, track: CityTrack): void {
    const rimGeo = new THREE.CircleGeometry(1.12, 12);
    rimGeo.rotateX(-Math.PI / 2);
    const rimMat = new THREE.MeshBasicMaterial({ color: 0x101318, side: THREE.DoubleSide });
    const puddleGeo = new THREE.CircleGeometry(1.02, 12);
    puddleGeo.rotateX(-Math.PI / 2);

    const specs: Array<[number, number]> = [
      [0.065, -4.6],
      [0.185, -2.5],
      [0.27, 1.2],
      [0.67, -5.0],
      [0.775, -1.8],
      [0.855, 2.2],
      [0.935, -3.5],
    ];

    for (const [ratio, lat] of specs) {
      const s = ratio * track.length;
      track.sampleTrack(s, this.tmpSample);
      if (this.tmpSample.pos.y > 0.9) continue;

      const puddleMat = new THREE.MeshBasicMaterial({
        color: 0x60a5fa,
        transparent: true,
        opacity: 0.48,
        side: THREE.DoubleSide,
      });

      const basePos = this.tmpSample.pos
        .clone()
        .addScaledVector(this.tmpSample.right, lat)
        .addScaledVector(this.tmpSample.up, 0.11);

      const rim = new THREE.Mesh(rimGeo, rimMat);
      rim.position.copy(basePos);
      rim.scale.set(1.1, 1, 0.85);

      const puddle = new THREE.Mesh(puddleGeo, puddleMat);
      puddle.position.copy(basePos).addScaledVector(this.tmpSample.up, 0.01);
      puddle.scale.set(1.05, 1, 0.82);

      scene.add(rim, puddle);
      this.potholes.push({ s, lat, cooldown: 0, puddleMat });
    }
  }

  setWeather(mode: WeatherMode): void {
    this.isWet = mode === 'gerimis';
    const op = this.isWet ? 0.78 : 0.48;
    for (const p of this.potholes) {
      p.puddleMat.opacity = op;
    }
  }

  reset(): void {
    for (const ph of this.photographers) {
      ph.cooldown = 0;
      ph.flashTimer = 0;
      ph.flashMesh.visible = false;
    }
    for (const c of this.cats) {
      c.cooldown = 0;
    }
    for (const p of this.potholes) {
      p.cooldown = 0;
    }
    this.clearParticles();
  }

  clearParticles(): void {
    for (const pool of this.particlePools) {
      for (const s of pool.slots) {
        s.active = false;
      }
      pool.inst.count = 0;
      pool.inst.instanceMatrix.needsUpdate = true;
      pool.hadActive = false;
    }
  }

  spawnConfetti(origin: THREE.Vector3): void {
    for (let i = 0; i < 110; i++) {
      const pool = i % 2 === 0 ? this.confettiRedPool : this.confettiWhitePool;
      const angle = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 5.5;
      this.spawnSlot(
        pool,
        origin.x + (Math.random() - 0.5) * 2.5,
        origin.y + 1.4 + Math.random() * 1.0,
        origin.z + (Math.random() - 0.5) * 2.5,
        Math.cos(angle) * spd,
        5.5 + Math.random() * 6.5,
        Math.sin(angle) * spd,
        2.6 + Math.random() * 1.2,
        (Math.random() - 0.5) * 14,
        8.5
      );
    }
  }

  spawnSplash(origin: THREE.Vector3): void {
    for (let i = 0; i < 20; i++) {
      const angle = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 2.8;
      this.spawnSlot(
        this.splashPool,
        origin.x,
        origin.y + 0.15,
        origin.z,
        Math.cos(angle) * spd,
        2.8 + Math.random() * 2.8,
        Math.sin(angle) * spd,
        0.55 + Math.random() * 0.25,
        0,
        14.0
      );
    }
  }

  spawnSkidPuff(origin: THREE.Vector3): void {
    this.spawnSlot(
      this.smokePool,
      origin.x + (Math.random() - 0.5) * 0.3,
      origin.y + 0.16,
      origin.z + (Math.random() - 0.5) * 0.3,
      (Math.random() - 0.5) * 0.8,
      0.8 + Math.random() * 0.7,
      (Math.random() - 0.5) * 0.8,
      0.42,
      0,
      -0.5
    );
  }

  update(
    dt: number,
    player: RacerState,
    track: CityTrack,
    callbacks: StreetEventCallbacks,
    activeRace: boolean,
    viewX = 0,
    viewZ = 0,
    cullDist = 120
  ): void {
    const wrappedS = ((player.totalS % track.length) + track.length) % track.length;

    // 1. Update Photographers (CFD / Fotoyu)
    for (const ph of this.photographers) {
      if (ph.cooldown > 0) ph.cooldown = Math.max(0, ph.cooldown - dt);
      if (ph.flashTimer > 0) {
        ph.flashTimer = Math.max(0, ph.flashTimer - dt);
        ph.flashMesh.visible = ph.flashTimer > 0;
      }

      if (activeRace && !player.finished && player.shortcutId < 0 && ph.cooldown <= 0) {
        let ds = ph.s - wrappedS;
        if (ds > track.length * 0.5) ds -= track.length;
        if (ds < -track.length * 0.5) ds += track.length;

        const strikingPose = player.sprinting || player.hopY > 0.15 || player.wheelieAngle > 0.15;
        if (ds > -5 && ds < 11 && strikingPose && player.speed > 7) {
          ph.cooldown = 8.0;
          ph.flashTimer = 0.18;
          ph.flashMesh.visible = true;
          player.stamina = Math.min(1, player.stamina + 0.25);
          callbacks.onPhotoSnap();
        }
      }
    }

    // 2. Update Kucing Oren Nyebrang
    for (const c of this.cats) {
      if (c.cooldown > 0) c.cooldown = Math.max(0, c.cooldown - dt);
      c.lat += c.dir * c.speed * dt;
      c.phase += c.speed * 5.2 * dt;
      if (c.lat > 7.8) {
        c.lat = 7.8;
        c.dir = -1;
      } else if (c.lat < -7.8) {
        c.lat = -7.8;
        c.dir = 1;
      }

      track.sampleTrack(c.s, this.tmpSample);
      const hopBob = Math.abs(Math.sin(c.phase)) * 0.08;
      c.group.position
        .copy(this.tmpSample.pos)
        .addScaledVector(this.tmpSample.right, c.lat)
        .addScaledVector(this.tmpSample.up, 0.08 + hopBob);
      c.group.lookAt(
        c.group.position.x + this.tmpSample.right.x * c.dir * 3,
        c.group.position.y,
        c.group.position.z + this.tmpSample.right.z * c.dir * 3
      );

      if (activeRace && !player.finished && player.shortcutId < 0) {
        let ds = Math.abs(wrappedS - c.s);
        if (ds > track.length * 0.5) ds = track.length - ds;
        const dist = Math.hypot(ds, player.lat - c.lat);
        if (dist < 14) {
          callbacks.onCatNearby?.(Math.max(0.35, 1 - dist / 14));
        }
        if (c.cooldown <= 0 && ds < 1.55 && Math.abs(player.lat - c.lat) < 1.25) {
          c.cooldown = 4.0;
          if (player.hopY > 0.25) {
            player.stamina = Math.min(1, player.stamina + 0.18);
            player.boostTimer = Math.max(player.boostTimer, 0.7);
            callbacks.onCatClear();
          } else {
            player.speed *= 0.74;
            player.wobbleTimer = 0.52;
            c.dir = player.lat < c.lat ? 1 : -1;
            callbacks.onCatHit();
          }
        }
      }
    }

    // 3. Update Lubang Jalan / Genangan Air
    for (const p of this.potholes) {
      if (p.cooldown > 0) p.cooldown = Math.max(0, p.cooldown - dt);
      if (activeRace && !player.finished && player.shortcutId < 0 && p.cooldown <= 0) {
        let ds = Math.abs(wrappedS - p.s);
        if (ds > track.length * 0.5) ds = track.length - ds;
        if (ds < 1.35 && Math.abs(player.lat - p.lat) < 1.25) {
          p.cooldown = 3.0;
          if (player.hopY > 0.20) {
            player.stamina = Math.min(1, player.stamina + 0.15);
            player.boostTimer = Math.max(player.boostTimer, 0.55);
            callbacks.onPotholeClear();
          } else {
            player.speed *= this.isWet ? 0.84 : 0.90;
            const slipDir: 1 | -1 = player.lat >= p.lat ? 1 : -1;
            player.slipDir = slipDir;
            player.slipTimer = this.isWet ? 1.05 : 0.85;
            player.latVel += slipDir * 2.4;
            player.wobbleTimer = 0.25;
            track.sampleTrack(player.totalS, this.tmpSample);
            const splashPos = this.tmpSample.pos.clone().addScaledVector(this.tmpSample.right, player.lat);
            this.spawnSplash(splashPos);
            callbacks.onPotholeHit(this.isWet);
          }
        }
      }
    }

    // 4. Update 3D Particles (Confetti, Splash, Skid Smoke) & PolyMolly Photographers
    this.updateParticles(dt);
    const cullSq = cullDist * cullDist;
    const midSq = 45 * 45;
    for (const a of this.polyActors) {
      const dx = a.x - viewX;
      const dz = a.z - viewZ;
      const dSq = dx * dx + dz * dz;
      if (dSq > cullSq) {
        a.group.visible = false;
        continue;
      }
      a.group.visible = true;
      if (dSq > midSq) {
        a.accum += dt;
        if (a.accum >= 0.05) {
          a.mixer.update(a.accum);
          a.accum = 0;
        }
      } else {
        a.mixer.update(dt);
      }
    }
  }

  updateParticles(dt: number): void {
    const dummy = this.particleDummy;
    for (const pool of this.particlePools) {
      let activeCount = 0;
      const slots = pool.slots;
      for (let i = 0; i < slots.length; i++) {
        const s = slots[i];
        if (!s.active) continue;
        s.life += dt;
        if (s.life >= s.maxLife) {
          s.active = false;
          continue;
        }
        s.vy -= s.gravity * dt;
        s.x += s.vx * dt;
        s.y += s.vy * dt;
        s.z += s.vz * dt;
        if (s.spin !== 0) {
          s.rx += s.spin * dt;
          s.ry += s.spin * 0.7 * dt;
        }
        dummy.position.set(s.x, s.y, s.z);
        dummy.rotation.set(s.rx, s.ry, 0);
        dummy.updateMatrix();
        pool.inst.setMatrixAt(activeCount++, dummy.matrix);
      }
      pool.inst.count = activeCount;
      if (activeCount > 0 || pool.hadActive) {
        pool.inst.instanceMatrix.needsUpdate = true;
      }
      pool.hadActive = activeCount > 0;
    }
  }
}
