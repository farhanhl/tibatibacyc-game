import * as THREE from 'three';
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

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  life: number;
  maxLife: number;
  spin: number;
  gravity: number;
}

export interface StreetEventCallbacks {
  onPhotoSnap: () => void;
  onCatHit: () => void;
  onCatClear: () => void;
  onPotholeHit: (isWet: boolean) => void;
  onPotholeClear: () => void;
}

export class StreetEvents {
  private readonly photographers: PhotographerSlot[] = [];
  private readonly cats: CatSlot[] = [];
  private readonly potholes: PotholeSlot[] = [];
  private readonly particles: Particle[] = [];
  private readonly particleGroup = new THREE.Group();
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

  constructor(
    scene: THREE.Object3D,
    track: CityTrack,
    isClearOfShortcuts: (x: number, z: number, extra: number) => boolean,
    particleParent: THREE.Object3D = scene
  ) {
    particleParent.add(this.particleGroup);
    this.buildPhotographers(scene, track, isClearOfShortcuts);
    this.buildCats(scene, track);
    this.buildPotholes(scene, track);
  }

  private buildPhotographers(
    scene: THREE.Object3D,
    track: CityTrack,
    isClearOfShortcuts: (x: number, z: number, extra: number) => boolean
  ): void {
    const vestMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65 });
    const darkMat = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.7 });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd4a081, roughness: 0.65 });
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

      // Crouching photographer + DSLR telephoto + flash bulb
      const legs = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.44, 0.36), darkMat);
      legs.position.set(0, 0.22, 0);
      const torso = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.5, 0.28), vestMat);
      torso.position.set(0, 0.6, 0.08);
      torso.rotation.x = 0.25;
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 8, 8), skinMat);
      head.position.set(0, 0.98, 0.16);
      const cap = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.08, 0.3), darkMat);
      cap.position.set(0, 1.09, 0.22);
      const camBody = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.13, 0.14), darkMat);
      camBody.position.set(0, 0.86, 0.34);
      const lens = new THREE.Mesh(new THREE.CylinderGeometry(0.055, 0.055, 0.26, 8), darkMat);
      lens.rotation.x = Math.PI / 2;
      lens.position.set(0, 0.86, 0.48);

      const flashMesh = new THREE.Mesh(new THREE.SphereGeometry(0.24, 8, 8), flashMat);
      flashMesh.position.set(0, 1.02, 0.45);
      flashMesh.visible = false;

      grp.add(legs, torso, head, cap, camBody, lens, flashMesh);
      scene.add(grp);

      this.photographers.push({ s, side: sp.side, cooldown: 0, flashTimer: 0, flashMesh });
    }
  }

  private buildCats(scene: THREE.Object3D, track: CityTrack): void {
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.65 });
    const whitePawMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.7 });

    const ratios = [0.15, 0.74, 0.89];
    ratios.forEach((r, idx) => {
      const s = r * track.length;
      const grp = new THREE.Group();

      const body = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, 0.46), orangeMat);
      body.position.set(0, 0.18, 0);
      const chest = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.14, 0.14), whitePawMat);
      chest.position.set(0, 0.14, 0.2);
      const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 8), orangeMat);
      head.position.set(0, 0.32, 0.24);
      for (const ex of [-0.07, 0.07]) {
        const ear = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.09, 4), orangeMat);
        ear.position.set(ex, 0.43, 0.24);
        grp.add(ear);
      }
      const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.03, 0.32, 6), orangeMat);
      tail.position.set(0, 0.33, -0.25);
      tail.rotation.x = -0.5;
      for (const lx of [-0.08, 0.08]) {
        for (const lz of [-0.16, 0.16]) {
          const paw = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.12, 0.06), whitePawMat);
          paw.position.set(lx, 0.06, lz);
          grp.add(paw);
        }
      }
      grp.add(body, chest, head, tail);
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
        opacity: 0.26,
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
    const op = this.isWet ? 0.68 : 0.26;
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
    for (const pt of this.particles) {
      this.particleGroup.remove(pt.mesh);
    }
    this.particles.length = 0;
  }

  spawnConfetti(origin: THREE.Vector3): void {
    for (let i = 0; i < 110; i++) {
      const mesh = new THREE.Mesh(this.confettiGeo, i % 2 === 0 ? this.redMat : this.whiteMat);
      mesh.position.set(
        origin.x + (Math.random() - 0.5) * 2.5,
        origin.y + 1.4 + Math.random() * 1.0,
        origin.z + (Math.random() - 0.5) * 2.5
      );
      this.particleGroup.add(mesh);
      const angle = Math.random() * Math.PI * 2;
      const spd = 2.5 + Math.random() * 5.5;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(angle) * spd, 5.5 + Math.random() * 6.5, Math.sin(angle) * spd),
        life: 0,
        maxLife: 2.6 + Math.random() * 1.2,
        spin: (Math.random() - 0.5) * 14,
        gravity: 8.5,
      });
    }
  }

  spawnSplash(origin: THREE.Vector3): void {
    for (let i = 0; i < 20; i++) {
      const mesh = new THREE.Mesh(this.dropGeo, this.splashMat);
      mesh.position.set(origin.x, origin.y + 0.15, origin.z);
      this.particleGroup.add(mesh);
      const angle = Math.random() * Math.PI * 2;
      const spd = 1.4 + Math.random() * 2.8;
      this.particles.push({
        mesh,
        vel: new THREE.Vector3(Math.cos(angle) * spd, 2.8 + Math.random() * 2.8, Math.sin(angle) * spd),
        life: 0,
        maxLife: 0.55 + Math.random() * 0.25,
        spin: 0,
        gravity: 14.0,
      });
    }
  }

  spawnSkidPuff(origin: THREE.Vector3): void {
    if (this.particles.length > 160) return;
    const mesh = new THREE.Mesh(this.puffGeo, this.smokeMat);
    mesh.position.set(
      origin.x + (Math.random() - 0.5) * 0.3,
      origin.y + 0.16,
      origin.z + (Math.random() - 0.5) * 0.3
    );
    this.particleGroup.add(mesh);
    this.particles.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 0.8, 0.8 + Math.random() * 0.7, (Math.random() - 0.5) * 0.8),
      life: 0,
      maxLife: 0.42,
      spin: 0,
      gravity: -0.5,
    });
  }

  update(
    dt: number,
    player: RacerState,
    track: CityTrack,
    callbacks: StreetEventCallbacks,
    activeRace: boolean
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

      if (activeRace && !player.finished && player.shortcutId < 0 && c.cooldown <= 0) {
        let ds = Math.abs(wrappedS - c.s);
        if (ds > track.length * 0.5) ds = track.length - ds;
        if (ds < 1.55 && Math.abs(player.lat - c.lat) < 1.25) {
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
            player.speed *= 0.89;
            player.hopVel = Math.max(player.hopVel, 1.7);
            player.hopY = Math.max(player.hopY, 0.03);
            player.wobbleTimer = 0.28;
            track.sampleTrack(player.totalS, this.tmpSample);
            const splashPos = this.tmpSample.pos.clone().addScaledVector(this.tmpSample.right, player.lat);
            this.spawnSplash(splashPos);
            callbacks.onPotholeHit(this.isWet);
          }
        }
      }
    }

    // 4. Update 3D Particles (Confetti, Splash, Skid Smoke)
    this.updateParticles(dt);
  }

  updateParticles(dt: number): void {
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.life += dt;
      if (pt.life >= pt.maxLife) {
        this.particleGroup.remove(pt.mesh);
        this.particles.splice(i, 1);
        continue;
      }
      pt.vel.y -= pt.gravity * dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      if (pt.spin !== 0) {
        pt.mesh.rotation.x += pt.spin * dt;
        pt.mesh.rotation.y += pt.spin * 0.7 * dt;
      }
    }
  }
}
