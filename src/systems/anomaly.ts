import * as THREE from 'three';
import { CyclistMesh, solveLegIK } from '../entities/cyclist';
import { createContactShadowMaterial } from '../assets/shadows';
import { CityTrack, ROAD_HALF_WIDTH } from '../modes/race/track';
import { CityLife } from './traffic';
import { RacerState, TrackSample } from '../core/types';

export class AnomalyCyclist {
  readonly state: RacerState;
  readonly mesh: CyclistMesh;
  active = false;
  private spawnTimer = 12.0;
  private passAudioPlayed = false;
  private readonly tmpSample: TrackSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };

  constructor(scene: THREE.Object3D) {
    this.state = {
      id: 98,
      name: 'PESEPEDA ANOMALI',
      isPlayer: false,
      bikeType: 'roadbike',
      isAnomaly: true,
      jerseyColor: '#0c0e12',
      accentColor: '#c83e37',
      totalS: -100,
      lat: -4.2,
      latVel: 0,
      steerAngle: 0,
      speed: 34.5,
      stamina: 1,
      lean: 0,
      sprinting: true,
      coasting: false,
      drafting: false,
      draftTargetId: -1,
      boostTimer: 10,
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
      targetLat: -4.2,
      aiBasePace: 34.5,
      aiLaneTimer: 0,
      aiSkill: 1,
      rank: 0,
    };
    this.mesh = new CyclistMesh(scene, this.state);
    this.mesh.root.visible = false;
  }

  reset(): void {
    this.active = false;
    this.spawnTimer = 12.0;
    this.passAudioPlayed = false;
    this.state.hopY = 0;
    this.state.hopVel = 0;
    this.state.hopPitch = 0;
    this.mesh.root.visible = false;
  }

  update(
    dt: number,
    player: RacerState,
    track: CityTrack,
    cityLife: CityLife,
    onOvertakePlayer: () => void,
    onSpawned?: () => void
  ): void {
    if (!this.active) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.active = true;
        this.passAudioPlayed = false;
        this.state.totalS = player.totalS - 80;
        this.state.lat = player.lat > 0 ? -4.2 : 3.2;
        this.state.targetLat = this.state.lat;
        this.state.speed = 34.5;
        this.state.hopY = 0;
        this.state.hopVel = 0;
        this.mesh.root.visible = true;
        onSpawned?.();
      } else {
        return;
      }
    }

    const r = this.state;
    const wrappedS = ((r.totalS % track.length) + track.length) % track.length;

    // Avoid cones & traffic cleanly while blazing past
    let targetLat = r.lat;
    let dodging = false;
    for (const v of cityLife.vehicles) {
      let ds = v.s - wrappedS;
      if (ds < 0) ds += track.length;
      if (ds > 2 && ds < 48 && Math.abs(v.lat - r.lat) < v.halfWidth + 2.0) {
        targetLat = v.lat > -2 ? -5.8 : 4.8;
        dodging = true;
        break;
      }
    }
    if (!dodging) {
      for (const h of track.hazards) {
        let ds = h.s - wrappedS;
        if (ds < 0) ds += track.length;
        if (ds > 2 && ds < 42 && Math.abs(h.lat - r.lat) < 2.5) {
          targetLat = h.lat > -2 ? -6.2 : 4.5;
          break;
        }
      }
    }
    r.targetLat = THREE.MathUtils.clamp(targetLat, -ROAD_HALF_WIDTH + 1.4, ROAD_HALF_WIDTH - 1.4);

    const steerDir = THREE.MathUtils.clamp((r.targetLat - r.lat) * 1.8, -1, 1);
    r.lat = THREE.MathUtils.clamp(
      r.lat + steerDir * 11.0 * dt,
      -ROAD_HALF_WIDTH + 1.2,
      ROAD_HALF_WIDTH - 1.2
    );
    r.lean += (steerDir * 0.32 - r.lean) * 10 * dt;
    r.steerAngle += (steerDir * 0.16 - r.steerAngle) * 10 * dt;

    // Bunnyhop over Polisi Tidur
    if (r.hopCooldown > 0) r.hopCooldown = Math.max(0, r.hopCooldown - dt);
    if (r.hopY <= 0.01 && r.hopCooldown <= 0) {
      for (const b of track.speedBumps) {
        let ds = b.s - wrappedS;
        if (ds < 0) ds += track.length;
        if (ds > 2.5 && ds < 8.5) {
          r.hopVel = 6.5;
          r.hopY = 0.02;
          break;
        }
      }
    }
    if (r.hopY > 0 || r.hopVel !== 0) {
      r.hopVel -= 19.0 * dt;
      r.hopY += r.hopVel * dt;
      r.hopPitch += (-THREE.MathUtils.clamp(r.hopVel * 0.055, -0.14, 0.34) - r.hopPitch) * 14 * dt;
      if (r.hopY <= 0) {
        r.hopY = 0;
        r.hopVel = 0;
        r.hopCooldown = 0.3;
      }
    } else {
      r.hopPitch += (0 - r.hopPitch) * 14 * dt;
    }

    // Blazing ~124 km/h pace
    r.speed = 34.5;
    r.totalS += r.speed * dt;
    r.wheelAngle += (r.speed / 0.42) * dt;
    r.pedalPhase += 12.0 * dt;

    track.sampleTrack(r.totalS, this.tmpSample);
    this.mesh.update(r, this.tmpSample);

    if (!player.finished && player.shortcutId < 0 && Math.abs(r.hopY - player.hopY) < 0.5) {
      const ds = Math.abs(r.totalS - player.totalS);
      const dLat = player.lat - r.lat;
      if (ds < 2.2 && Math.abs(dLat) < 0.95) {
        const push = (0.95 - Math.abs(dLat)) * 0.65;
        const dir = dLat >= 0 ? 1 : -1;
        player.lat = THREE.MathUtils.clamp(player.lat + dir * push, -ROAD_HALF_WIDTH + 0.6, ROAD_HALF_WIDTH - 0.6);
        player.wobbleTimer = Math.max(player.wobbleTimer, 0.25);
      }
    }

    if (!this.passAudioPlayed && r.totalS >= player.totalS - 12) {
      this.passAudioPlayed = true;
      onOvertakePlayer();
    }

    if (r.totalS - player.totalS > 165) {
      this.active = false;
      this.mesh.root.visible = false;
      this.spawnTimer = 28 + Math.random() * 14;
    }
  }
}

export class AnomalyPeloton {
  private readonly riders: RacerState[] = [];
  private readonly meshes: CyclistMesh[] = [];
  active = false;
  private spawnDelay = -1;
  private notified = false;
  private readonly tmpSample: TrackSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };

  constructor(scene: THREE.Object3D) {
    for (let i = 0; i < 10; i++) {
      const state: RacerState = {
        id: 200 + i,
        name: `PLETON ANOMALI ${i + 1}`,
        isPlayer: false,
      bikeType: 'roadbike',
        isAnomalyVest: true,
        jerseyColor: '#111927',
        accentColor: '#cbd5e1',
        totalS: -120,
        lat: -4.2,
        latVel: 0,
        steerAngle: 0,
        speed: 28.5,
        stamina: 1,
        lean: 0,
        sprinting: true,
        coasting: false,
        drafting: false,
        draftTargetId: -1,
        boostTimer: 10,
        wobbleTimer: 0,
        pedalPhase: i * 0.65,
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
        targetLat: -4.2,
        aiBasePace: 28.5,
        aiLaneTimer: 0,
        aiSkill: 1,
        rank: 0,
      };
      const mesh = new CyclistMesh(scene, state);
      mesh.root.visible = false;
      this.riders.push(state);
      this.meshes.push(mesh);
    }
  }

  scheduleSpawn(delaySec = 20.0): void {
    if (!this.active && this.spawnDelay < 0) {
      this.spawnDelay = delaySec;
    }
  }

  reset(): void {
    this.active = false;
    this.spawnDelay = -1;
    this.notified = false;
    for (let i = 0; i < this.riders.length; i++) {
      this.riders[i].hopY = 0;
      this.riders[i].hopVel = 0;
      this.riders[i].hopPitch = 0;
      this.meshes[i].root.visible = false;
    }
  }

  update(
    dt: number,
    player: RacerState,
    track: CityTrack,
    cityLife: CityLife,
    onApproachPlayer: () => void
  ): void {
    if (!this.active) {
      if (this.spawnDelay < 0) return;
      this.spawnDelay -= dt;
      if (this.spawnDelay <= 0) {
        this.spawnDelay = -1;
        this.active = true;
        this.notified = false;
        const baseLat = player.lat > 1.0 ? -5.0 : -3.4;
        for (let i = 0; i < this.riders.length; i++) {
          const row = Math.floor(i / 2);
          const col = i % 2 === 0 ? baseLat - 1.2 : baseLat + 1.2;
          const r = this.riders[i];
          r.totalS = player.totalS - 82 - row * 3.8;
          r.lat = THREE.MathUtils.clamp(col, -ROAD_HALF_WIDTH + 1.3, ROAD_HALF_WIDTH - 1.3);
          r.targetLat = r.lat;
          r.speed = 28.5;
          r.hopY = 0;
          r.hopVel = 0;
          this.meshes[i].root.visible = true;
        }
      } else {
        return;
      }
    }

    let minS = Infinity;
    let maxS = -Infinity;

    for (let i = 0; i < this.riders.length; i++) {
      const r = this.riders[i];
      const wrappedS = ((r.totalS % track.length) + track.length) % track.length;

      const row = Math.floor(i / 2);
      const baseCol = i % 2 === 0 ? -5.0 : -2.6;
      let targetLat = baseCol;

      let dodging = false;
      for (const v of cityLife.vehicles) {
        let ds = v.s - wrappedS;
        if (ds < 0) ds += track.length;
        if (ds > 2 && ds < 40 && Math.abs(v.lat - r.lat) < v.halfWidth + 1.8) {
          targetLat = v.lat > -2 ? -6.2 : 4.2;
          dodging = true;
          break;
        }
      }
      if (!dodging) {
        for (const h of track.hazards) {
          let ds = h.s - wrappedS;
          if (ds < 0) ds += track.length;
          if (ds > 2 && ds < 36 && Math.abs(h.lat - r.lat) < 2.4) {
            targetLat = h.lat > -2 ? -6.4 : 4.0;
            break;
          }
        }
      }

      r.targetLat = THREE.MathUtils.clamp(
        targetLat + Math.sin(r.totalS * 0.04 + row) * 0.2,
        -ROAD_HALF_WIDTH + 1.3,
        ROAD_HALF_WIDTH - 1.3
      );
      const steerDir = THREE.MathUtils.clamp((r.targetLat - r.lat) * 1.6, -1, 1);
      r.lat = THREE.MathUtils.clamp(
        r.lat + steerDir * 9.5 * dt,
        -ROAD_HALF_WIDTH + 1.2,
        ROAD_HALF_WIDTH - 1.2
      );
      r.lean += (steerDir * 0.28 - r.lean) * 9 * dt;
      r.steerAngle += (steerDir * 0.16 - r.steerAngle) * 9 * dt;

      if (r.hopCooldown > 0) r.hopCooldown = Math.max(0, r.hopCooldown - dt);
      if (r.hopY <= 0.01 && r.hopCooldown <= 0) {
        for (const b of track.speedBumps) {
          let ds = b.s - wrappedS;
          if (ds < 0) ds += track.length;
          if (ds > 2.2 && ds < 7.2) {
            r.hopVel = 6.1;
            r.hopY = 0.02;
            break;
          }
        }
      }
      if (r.hopY > 0 || r.hopVel !== 0) {
        r.hopVel -= 18.5 * dt;
        r.hopY += r.hopVel * dt;
        r.hopPitch += (-THREE.MathUtils.clamp(r.hopVel * 0.055, -0.14, 0.34) - r.hopPitch) * 14 * dt;
        if (r.hopY <= 0) {
          r.hopY = 0;
          r.hopVel = 0;
          r.hopCooldown = 0.28;
        }
      } else {
        r.hopPitch += (0 - r.hopPitch) * 14 * dt;
      }

      r.speed = 28.5;
      r.totalS += r.speed * dt;
      r.wheelAngle += (r.speed / 0.42) * dt;
      r.pedalPhase += 10.5 * dt;

      if (r.totalS < minS) minS = r.totalS;
      if (r.totalS > maxS) maxS = r.totalS;

      track.sampleTrack(r.totalS, this.tmpSample);
      this.meshes[i].update(r, this.tmpSample);

      if (!player.finished && player.shortcutId < 0 && Math.abs(r.hopY - player.hopY) < 0.5 && Math.abs(player.surfaceY) < 0.12) {
        const ds = Math.abs(r.totalS - player.totalS);
        const dLat = player.lat - r.lat;
        if (ds < 2.2 && Math.abs(dLat) < 0.95) {
          const push = (0.95 - Math.abs(dLat)) * 0.65;
          const dir = dLat >= 0 ? 1 : -1;
          player.lat = THREE.MathUtils.clamp(player.lat + dir * push, -ROAD_HALF_WIDTH + 0.6, ROAD_HALF_WIDTH - 0.6);
          player.wobbleTimer = Math.max(player.wobbleTimer, 0.25);
        }
      }
    }

    if (!this.notified && maxS >= player.totalS - 18) {
      this.notified = true;
      onApproachPlayer();
    }

    if (minS - player.totalS > 155) {
      this.active = false;
      for (const m of this.meshes) m.root.visible = false;
    }
  }
}

interface CustomAnomalyRig {
  root: THREE.Group;
  leanGroup: THREE.Group;
  frontWheel: THREE.Group;
  rearWheel: THREE.Group;
  crankGroup: THREE.Group;
  leftHip: THREE.Group;
  leftKnee: THREE.Group;
  leftAnkle: THREE.Group;
  rightHip: THREE.Group;
  rightKnee: THREE.Group;
  rightAnkle: THREE.Group;
  crankY: number;
  crankZ: number;
  hipY: number;
  hipZ: number;
}

function createAnomalyRiderRig(
  parentLean: THREE.Group,
  crankY: number,
  crankZ: number,
  hipY: number,
  hipZ: number,
  barY: number,
  barZ: number
): Omit<CustomAnomalyRig, 'root' | 'leanGroup' | 'frontWheel' | 'rearWheel'> {
  const darkMat = new THREE.MeshStandardMaterial({ color: 0x0c0e12, roughness: 0.55 });
  const redMat = new THREE.MeshStandardMaterial({ color: 0xc83e37, roughness: 0.4 });
  const skinMat = new THREE.MeshStandardMaterial({ color: 0xd9a88a, roughness: 0.65 });
  const shortMat = new THREE.MeshStandardMaterial({ color: 0x181c24, roughness: 0.75 });
  const sockMat = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, roughness: 0.65 });
  const shoeMat = new THREE.MeshStandardMaterial({ color: 0x181b22, roughness: 0.45 });
  const frameMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.6 });

  const crankGroup = new THREE.Group();
  crankGroup.position.set(0, crankY, crankZ);
  const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.025, 12), frameMat);
  disc.rotation.z = Math.PI * 0.5;
  const armGeo = new THREE.BoxGeometry(0.022, 0.17, 0.03);
  const pedalGeo = new THREE.BoxGeometry(0.11, 0.025, 0.09);
  const cL = new THREE.Mesh(armGeo, frameMat);
  cL.position.set(-0.085, -0.082, 0);
  const pL = new THREE.Mesh(pedalGeo, shoeMat);
  pL.position.set(-0.115, -0.165, 0);
  const cR = new THREE.Mesh(armGeo, frameMat);
  cR.position.set(0.085, 0.082, 0);
  const pR = new THREE.Mesh(pedalGeo, shoeMat);
  pR.position.set(0.115, 0.165, 0);
  crankGroup.add(disc, cL, pL, cR, pR);
  parentLean.add(crankGroup);

  const saddle = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.05, 0.28), shoeMat);
  saddle.position.set(0, hipY - 0.04, hipZ - 0.02);
  const pelvis = new THREE.Mesh(new THREE.BoxGeometry(0.36, 0.17, 0.26), shortMat);
  pelvis.position.set(0, hipY + 0.01, hipZ);
  const torso = new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.175, 0.54, 10), darkMat);
  torso.scale.set(1.12, 1, 0.62);
  torso.position.set(0, hipY + 0.31, hipZ + 0.12);
  torso.rotation.x = 0.42;
  const stripe = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.12, 0.24), redMat);
  stripe.position.set(0, hipY + 0.32, hipZ + 0.11);
  stripe.rotation.x = 0.42;
  const head = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), skinMat);
  head.position.set(0, hipY + 0.62, hipZ + 0.3);
  const helmet = new THREE.Mesh(
    new THREE.SphereGeometry(0.185, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.58),
    redMat
  );
  helmet.position.set(0, hipY + 0.65, hipZ + 0.3);
  helmet.rotation.x = 0.15;
  parentLean.add(saddle, pelvis, torso, stripe, head, helmet);

  const armUnit = new THREE.CylinderGeometry(1, 1, 1, 6);
  for (const side of [-1, 1]) {
    const p1 = new THREE.Vector3(side * 0.22, hipY + 0.48, hipZ + 0.2);
    const p2 = new THREE.Vector3(side * 0.25, barY, barZ);
    const seg = new THREE.Mesh(armUnit, skinMat);
    seg.scale.set(0.042, p1.distanceTo(p2), 0.042);
    seg.position.copy(p1).lerp(p2, 0.5);
    seg.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), p2.clone().sub(p1).normalize());
    parentLean.add(seg);
  }

  const makeLeg = (xOff: number): { hip: THREE.Group; knee: THREE.Group; ankle: THREE.Group } => {
    const hip = new THREE.Group();
    hip.position.set(xOff, hipY, hipZ);
    const thigh = new THREE.Mesh(new THREE.CylinderGeometry(0.068, 0.055, 0.42, 7), shortMat);
    thigh.position.set(0, -0.21, 0);
    hip.add(thigh);

    const knee = new THREE.Group();
    knee.position.set(0, -0.42, 0);
    const calf = new THREE.Mesh(new THREE.CylinderGeometry(0.052, 0.04, 0.34, 7), skinMat);
    calf.position.set(0, -0.17, 0);
    const sock = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.043, 0.13, 7), sockMat);
    sock.position.set(0, -0.36, 0);
    knee.add(calf, sock);

    const ankle = new THREE.Group();
    ankle.position.set(0, -0.43, 0);
    const shoe = new THREE.Mesh(new THREE.BoxGeometry(0.095, 0.08, 0.24), shoeMat);
    shoe.position.set(0, -0.02, 0.05);
    ankle.add(shoe);

    knee.add(ankle);
    hip.add(knee);
    parentLean.add(hip);
    return { hip, knee, ankle };
  };

  const L = makeLeg(-0.115);
  const R = makeLeg(0.115);
  return {
    crankGroup,
    leftHip: L.hip,
    leftKnee: L.knee,
    leftAnkle: L.ankle,
    rightHip: R.hip,
    rightKnee: R.knee,
    rightAnkle: R.ankle,
    crankY,
    crankZ,
    hipY,
    hipZ,
  };
}

class SpecialAnomalyBase {
  protected readonly rig: CustomAnomalyRig;
  protected active = false;
  protected spawnTimer: number;
  protected passNotified = false;
  protected totalS = -100;
  protected lat = -4.2;
  protected lean = 0;
  protected wheelAngle = 0;
  protected pedalPhase = 0;
  protected hopY = 0;
  protected hopVel = 0;
  protected hopPitch = 0;
  protected hopCooldown = 0;
  protected readonly cruiseSpeed: number;
  protected readonly initialDelay: number;
  protected readonly respawnMin: number;
  private readonly tmpSample: TrackSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };
  private readonly tmpLook = new THREE.Vector3();

  constructor(
    rig: CustomAnomalyRig,
    cruiseSpeed: number,
    initialDelay: number,
    respawnMin: number
  ) {
    this.rig = rig;
    this.cruiseSpeed = cruiseSpeed;
    this.initialDelay = initialDelay;
    this.respawnMin = respawnMin;
    this.spawnTimer = initialDelay;
    this.rig.root.visible = false;
  }

  reset(): void {
    this.active = false;
    this.spawnTimer = this.initialDelay;
    this.passNotified = false;
    this.hopY = 0;
    this.hopVel = 0;
    this.hopPitch = 0;
    this.rig.root.visible = false;
  }

  update(
    dt: number,
    player: RacerState,
    track: CityTrack,
    cityLife: CityLife,
    onOvertakePlayer: () => void
  ): void {
    if (!this.active) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.active = true;
        this.passNotified = false;
        this.totalS = player.totalS - 85;
        this.lat = player.lat > 0 ? -4.5 : 3.2;
        this.hopY = 0;
        this.hopVel = 0;
        this.rig.root.visible = true;
      } else {
        return;
      }
    }

    const wrappedS = ((this.totalS % track.length) + track.length) % track.length;
    let targetLat = this.lat;
    let dodging = false;
    for (const v of cityLife.vehicles) {
      let ds = v.s - wrappedS;
      if (ds < 0) ds += track.length;
      if (ds > 2 && ds < 44 && Math.abs(v.lat - this.lat) < v.halfWidth + 2.0) {
        targetLat = v.lat > -2 ? -6.0 : 4.6;
        dodging = true;
        break;
      }
    }
    if (!dodging) {
      for (const h of track.hazards) {
        let ds = h.s - wrappedS;
        if (ds < 0) ds += track.length;
        if (ds > 2 && ds < 38 && Math.abs(h.lat - this.lat) < 2.5) {
          targetLat = h.lat > -2 ? -6.2 : 4.2;
          break;
        }
      }
    }

    targetLat = THREE.MathUtils.clamp(targetLat, -ROAD_HALF_WIDTH + 1.4, ROAD_HALF_WIDTH - 1.4);
    const steerDir = THREE.MathUtils.clamp((targetLat - this.lat) * 1.7, -1, 1);
    this.lat = THREE.MathUtils.clamp(
      this.lat + steerDir * 9.5 * dt,
      -ROAD_HALF_WIDTH + 1.2,
      ROAD_HALF_WIDTH - 1.2
    );
    this.lean += (steerDir * 0.26 - this.lean) * 9 * dt;

    if (this.hopCooldown > 0) this.hopCooldown = Math.max(0, this.hopCooldown - dt);
    if (this.hopY <= 0.01 && this.hopCooldown <= 0) {
      for (const b of track.speedBumps) {
        let ds = b.s - wrappedS;
        if (ds < 0) ds += track.length;
        if (ds > 2.2 && ds < 7.8) {
          this.hopVel = 6.2;
          this.hopY = 0.02;
          break;
        }
      }
    }
    if (this.hopY > 0 || this.hopVel !== 0) {
      this.hopVel -= 18.5 * dt;
      this.hopY += this.hopVel * dt;
      this.hopPitch += (-THREE.MathUtils.clamp(this.hopVel * 0.055, -0.14, 0.3) - this.hopPitch) * 14 * dt;
      if (this.hopY <= 0) {
        this.hopY = 0;
        this.hopVel = 0;
        this.hopCooldown = 0.3;
      }
    } else {
      this.hopPitch += (0 - this.hopPitch) * 14 * dt;
    }

    this.totalS += this.cruiseSpeed * dt;
    this.wheelAngle += (this.cruiseSpeed / 0.42) * dt;
    this.pedalPhase += 10.8 * dt;

    track.sampleTrack(this.totalS, this.tmpSample);
    this.rig.root.position
      .copy(this.tmpSample.pos)
      .addScaledVector(this.tmpSample.right, this.lat)
      .addScaledVector(this.tmpSample.up, 0.13);
    this.tmpLook.copy(this.rig.root.position).add(this.tmpSample.tangent);
    this.rig.root.lookAt(this.tmpLook);

    this.rig.leanGroup.position.y = this.hopY;
    this.rig.leanGroup.rotation.x = this.hopPitch;
    this.rig.leanGroup.rotation.z = this.lean;
    this.rig.frontWheel.rotation.x = this.wheelAngle;
    this.rig.rearWheel.rotation.x = this.wheelAngle;
    this.rig.crankGroup.rotation.x = this.pedalPhase;

    solveLegIK(
      this.rig.leftHip,
      this.rig.leftKnee,
      this.rig.leftAnkle,
      this.pedalPhase + Math.PI,
      this.rig.hipY,
      this.rig.hipZ,
      this.rig.crankY,
      this.rig.crankZ
    );
    solveLegIK(
      this.rig.rightHip,
      this.rig.rightKnee,
      this.rig.rightAnkle,
      this.pedalPhase,
      this.rig.hipY,
      this.rig.hipZ,
      this.rig.crankY,
      this.rig.crankZ
    );

    if (!player.finished && player.shortcutId < 0 && Math.abs(this.hopY - player.hopY) < 0.6 && Math.abs(player.surfaceY) < 0.12) {
      const ds = Math.abs(this.totalS - player.totalS);
      const dLat = player.lat - this.lat;
      if (ds < 2.4 && Math.abs(dLat) < 0.95) {
        const push = (0.95 - Math.abs(dLat)) * 0.65;
        const dir = dLat >= 0 ? 1 : -1;
        player.lat = THREE.MathUtils.clamp(player.lat + dir * push, -ROAD_HALF_WIDTH + 0.6, ROAD_HALF_WIDTH - 0.6);
        player.wobbleTimer = Math.max(player.wobbleTimer, 0.28);
      }
    }

    if (!this.passNotified && this.totalS >= player.totalS - 14) {
      this.passNotified = true;
      onOvertakePlayer();
    }

    if (this.totalS - player.totalS > 155) {
      this.active = false;
      this.rig.root.visible = false;
      this.spawnTimer = this.respawnMin + Math.random() * 14;
    }
  }
}

export class LongAnomalyBike extends SpecialAnomalyBase {
  constructor(scene: THREE.Object3D) {
    const root = new THREE.Group();
    const leanGroup = new THREE.Group();
    const shadowGeo = new THREE.PlaneGeometry(1.15, 4.9);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadow = new THREE.Mesh(shadowGeo, createContactShadowMaterial(0.45));
    shadow.position.y = -0.04;
    root.add(shadow, leanGroup);

    const tireGeo = new THREE.TorusGeometry(0.42, 0.05, 8, 20);
    tireGeo.rotateY(Math.PI / 2);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.85 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.65 });
    const spokeGeo = new THREE.BoxGeometry(0.02, 0.78, 0.025);
    const makeWheel = (z: number): THREE.Group => {
      const wg = new THREE.Group();
      const s1 = new THREE.Mesh(spokeGeo, rimMat);
      const s2 = new THREE.Mesh(spokeGeo, rimMat);
      s2.rotation.x = Math.PI * 0.5;
      wg.add(new THREE.Mesh(tireGeo, tireMat), s1, s2);
      wg.position.set(0, 0.42, z);
      leanGroup.add(wg);
      return wg;
    };
    const rearWheel = makeWheel(-2.15);
    const frontWheel = makeWheel(2.35);

    // 4.5m Stretched Limo Frame Rails + Side TIBA-TIBA Placard + Swept Cruiser Bar
    const darkFrame = new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.35, metalness: 0.5 });
    const redFrame = new THREE.MeshStandardMaterial({ color: 0xc83e37, roughness: 0.35 });
    const railTop = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.08, 4.15), redFrame);
    railTop.position.set(0, 0.86, 0.05);
    const railBot = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.09, 4.35), darkFrame);
    railBot.position.set(0, 0.46, 0.1);
    const fork = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.78, 0.08), darkFrame);
    fork.position.set(0, 0.72, 2.25);
    fork.rotation.x = -0.25;
    const seatTube = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.65, 0.07), darkFrame);
    seatTube.position.set(0, 0.7, -0.45);
    const sweptBar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.04, 1.55), rimMat);
    sweptBar.position.set(0, 1.04, 0.95);
    leanGroup.add(railTop, railBot, fork, seatTube, sweptBar);

    const rider = createAnomalyRiderRig(leanGroup, 0.42, -0.22, 1.01, -0.42, 1.04, 0.22);
    scene.add(root);

    super(
      { root, leanGroup, frontWheel, rearWheel, ...rider },
      27.0,
      20.0,
      44.0
    );
  }
}

export class TallAnomalyBike extends SpecialAnomalyBase {
  constructor(scene: THREE.Object3D) {
    const root = new THREE.Group();
    const leanGroup = new THREE.Group();
    const shadowGeo = new THREE.PlaneGeometry(1.15, 2.35);
    shadowGeo.rotateX(-Math.PI / 2);
    const shadow = new THREE.Mesh(shadowGeo, createContactShadowMaterial(0.45));
    shadow.position.y = -0.04;
    root.add(shadow, leanGroup);

    const tireGeo = new THREE.TorusGeometry(0.42, 0.05, 8, 20);
    tireGeo.rotateY(Math.PI / 2);
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x161920, roughness: 0.85 });
    const rimMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, roughness: 0.3, metalness: 0.65 });
    const spokeGeo = new THREE.BoxGeometry(0.02, 0.78, 0.025);
    const makeWheel = (z: number): THREE.Group => {
      const wg = new THREE.Group();
      const s1 = new THREE.Mesh(spokeGeo, rimMat);
      const s2 = new THREE.Mesh(spokeGeo, rimMat);
      s2.rotation.x = Math.PI * 0.5;
      wg.add(new THREE.Mesh(tireGeo, tireMat), s1, s2);
      wg.position.set(0, 0.42, z);
      leanGroup.add(wg);
      return wg;
    };
    const rearWheel = makeWheel(-0.68);
    const frontWheel = makeWheel(0.68);

    // 3 Stacked Welded Diamond Frames + Tall Fork + Long Chain Tube
    const colors = [0xfacc15, 0xc83e37, 0x181c24];
    for (let tier = 0; tier < 3; tier++) {
      const yBase = 0.42 + tier * 0.68;
      const mat = new THREE.MeshStandardMaterial({ color: colors[tier], roughness: 0.35, metalness: 0.4 });
      const top = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.85), mat);
      top.position.set(0, yBase + 0.62, 0.08);
      const diag = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.055, 0.98), mat);
      diag.position.set(0, yBase + 0.31, 0.15);
      diag.rotation.x = -0.62;
      leanGroup.add(top, diag);
    }
    const tallDark = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.4, metalness: 0.5 });
    const tallFork = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.38, 0.06), tallDark);
    tallFork.position.set(0, 1.56, 0.56);
    tallFork.rotation.x = -0.09;
    const tallSeatTube = new THREE.Mesh(new THREE.BoxGeometry(0.06, 2.15, 0.06), tallDark);
    tallSeatTube.position.set(0, 1.45, -0.25);
    const tallStay = new THREE.Mesh(new THREE.BoxGeometry(0.05, 1.95, 0.05), tallDark);
    tallStay.position.set(0, 1.28, -0.45);
    tallStay.rotation.x = -0.22;
    const hBar = new THREE.Mesh(new THREE.BoxGeometry(0.56, 0.045, 0.045), rimMat);
    hBar.position.set(0, 2.70, 0.48);
    leanGroup.add(tallFork, tallSeatTube, tallStay, hBar);

    const rider = createAnomalyRiderRig(leanGroup, 2.02, -0.05, 2.61, -0.21, 2.70, 0.48);
    scene.add(root);

    super(
      { root, leanGroup, frontWheel, rearWheel, ...rider },
      25.0,
      36.0,
      48.0
    );
  }
}
