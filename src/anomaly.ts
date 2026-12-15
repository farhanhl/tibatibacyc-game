import * as THREE from 'three';
import { CyclistMesh } from './cyclist';
import { CityTrack, ROAD_HALF_WIDTH } from './track';
import { CityLife } from './traffic';
import { RacerState, TrackSample } from './types';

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

  constructor(scene: THREE.Scene) {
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
      }
      return;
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

  constructor(scene: THREE.Scene) {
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
      }
      return;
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
