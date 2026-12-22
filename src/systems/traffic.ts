import * as THREE from 'three';
import { ALL_POLY_CHARACTER_PATHS, instantiatePolyCharacter, loadPolyAsset } from '../assets/polyMollyAssets';
import {
  NpcKnockdownState,
  createNpcKnockdown,
  stepNpcKnockdown,
} from '../core/collision';
import { CityTrack, ROAD_HALF_WIDTH } from '../modes/race/track';
import { TrackSample, TrafficVehicle } from '../core/types';
import { buildVehicleMesh, VehicleVisual } from '../entities/vehicles';

interface PedestrianSlot {
  s: number;
  lat: number;
  baseLat: number;
  dodgeLat: number;
  dodgeTimer: number;
  speed: number;
  dir: number;
  phase: number;
  isJogger: boolean;
  group?: THREE.Group;
  mixer?: THREE.AnimationMixer;
  accum: number;
  knock: NpcKnockdownState;
}

const PED_COUNT = 24;

export class CityLife {
  readonly vehicles: TrafficVehicle[] = [];
  private readonly visuals: VehicleVisual[] = [];
  readonly pedestrians: PedestrianSlot[] = [];
  private readonly initialVehicleState: Array<{ s: number; ngetemTimer: number }> = [];
  private readonly initialPedS: number[] = [];

  private readonly tmpSample: TrackSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };
  private readonly tmpLook = new THREE.Vector3();

  constructor(scene: THREE.Object3D, track: CityTrack) {
    this.buildVehicles(scene, track);

    for (let i = 0; i < PED_COUNT; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const baseLat = side * (ROAD_HALF_WIDTH + 1.3 + (i % 5) * 0.55);
      const s = ((i / PED_COUNT) * track.length + (i % 3) * 14) % track.length;
      const isJogger = i % 3 === 0;

      const ped: PedestrianSlot = {
        s,
        lat: baseLat,
        baseLat,
        dodgeLat: 0,
        dodgeTimer: 0,
        speed: isJogger ? 2.8 + (i % 3) * 0.35 : 1.35 + (i % 4) * 0.3,
        dir: i % 4 === 0 ? -1 : 1,
        phase: i * 1.13,
        isJogger,
        accum: Math.random() * 0.05,
        knock: createNpcKnockdown(),
      };
      this.pedestrians.push(ped);
      this.initialPedS.push(s);

      const charPath = ALL_POLY_CHARACTER_PATHS[i % ALL_POLY_CHARACTER_PATHS.length];
      void loadPolyAsset(charPath)
        .then((tpl) => {
          const ch = instantiatePolyCharacter(tpl, isJogger ? 'jog' : 'walk', 0.96, isJogger ? 1.15 : 1.0);
          scene.add(ch.group);
          ped.group = ch.group;
          ped.mixer = ch.mixer;
        })
        .catch(() => {});
    }
  }

  private buildVehicles(scene: THREE.Object3D, track: CityTrack): void {
    // 14 Motorbikes (including Ojol with delivery box!) + 10 Cars (MPV, Taxi, Angkot Ngetem) + 4 CFD Casual Cyclists
    const totalVehicles = 28;
    const carColors = ['#e6eaf0', '#9aa5b4', '#1d4ed8', '#06b6d4', '#2b323d'];
    const motoColors = ['#00aa5b', '#dc2626', '#1e293b', '#2563eb', '#f59e0b'];
    const cfdColors = ['#f97316', '#10b981', '#eab308', '#38bdf8'];

    for (let i = 0; i < totalVehicles; i++) {
      const isMoto = i < 14;
      const isCfdBike = i >= 24;
      const s = ((i + 0.5) / totalVehicles) * track.length + 55;
      const laneChoices = isMoto ? [0.4, 2.5, 4.8] : isCfdBike ? [-6.5, -5.2] : [1.8, 5.4];
      let lat = laneChoices[i % laneChoices.length];

      let variant: TrafficVehicle['variant'] = 'matic';
      let color = motoColors[i % motoColors.length];
      let ngetem = false;

      if (isCfdBike) {
        variant = 'cfd_bike';
        color = cfdColors[(i - 24) % cfdColors.length];
      } else if (isMoto) {
        if (i === 3 || i === 9) {
          variant = 'emak';
          color = i === 3 ? '#ec4899' : '#a855f7';
        } else {
          variant = i % 2 === 0 ? 'ojol' : 'matic';
          if (variant === 'ojol') color = '#00aa5b';
        }
      } else {
        const cIdx = i - 14;
        if (cIdx % 4 === 1) {
          variant = 'taxi';
          color = '#1d4ed8';
        } else if (cIdx % 4 === 2) {
          variant = 'angkot';
          color = '#cc4422'; // Authentic Bekasi KOASI merah bata
          ngetem = true;
          lat = -3.1; // Angkot pulls near left lane when ngetem!
        } else {
          variant = 'mpv';
          color = carColors[cIdx % carColors.length];
        }
      }

      const baseSpeed = isCfdBike
        ? 6.4 + (i % 3) * 0.55
        : isMoto
          ? 10.5 + (i % 4) * 1.1
          : 9.4 + (i % 3) * 1.25;
      const isAngkot = variant === 'angkot';
      const vehicle: TrafficVehicle = {
        id: i,
        kind: isMoto || isCfdBike ? 'moto' : 'car',
        variant,
        s: s % track.length,
        lat,
        targetLat: lat,
        speed: baseSpeed,
        baseSpeed,
        halfLength: isCfdBike ? 0.85 : isMoto ? 1.06 : isAngkot ? 2.05 : 2.35,
        halfWidth: isCfdBike ? 0.28 : isMoto ? 0.36 : isAngkot ? 0.90 : 1.00,
        wheelAngle: 0,
        hitCooldown: 0,
        closeCallCooldown: 0,
        color,
        ngetem,
        ngetemTimer: (i % 5) * 2.4,
        dodgeOffset: 0,
        dodgeTimer: 0,
      };
      this.vehicles.push(vehicle);
      this.initialVehicleState.push({ s: vehicle.s, ngetemTimer: vehicle.ngetemTimer });

      const vis = buildVehicleMesh(variant, color);
      scene.add(vis.group);
      this.visuals.push(vis);
    }
  }

  reset(): void {
    const total = this.vehicles.length;
    for (let i = 0; i < total; i++) {
      const init = this.initialVehicleState[i];
      if (init) {
        this.vehicles[i].s = init.s;
        this.vehicles[i].ngetemTimer = init.ngetemTimer;
      }
      this.vehicles[i].wheelAngle = 0;
      this.vehicles[i].hitCooldown = 0;
      this.vehicles[i].closeCallCooldown = 0;
      this.vehicles[i].dodgeOffset = 0;
      this.vehicles[i].dodgeTimer = 0;
      this.vehicles[i].lat = this.vehicles[i].targetLat;
      this.vehicles[i].speed = this.vehicles[i].baseSpeed;
    }
    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      if (i < this.initialPedS.length) p.s = this.initialPedS[i];
      p.dodgeLat = 0;
      p.dodgeTimer = 0;
      p.lat = p.baseLat;
      p.knock = createNpcKnockdown();
    }
  }

  ringBell(playerS: number, playerLat: number, track: CityTrack): number {
    const len = track.length;
    let reacted = 0;

    for (const v of this.vehicles) {
      let ds = v.s - playerS;
      if (ds < 0) ds += len;
      if (ds > 2.5 && ds < 46 && Math.abs(v.lat - playerLat) < 3.6) {
        const dir = v.lat >= playerLat ? 1 : -1;
        v.dodgeOffset = dir * 2.1;
        v.dodgeTimer = 2.6;
        if (v.ngetem) {
          v.ngetemTimer = 0;
        }
        reacted++;
      }
    }

    for (const p of this.pedestrians) {
      let ds = p.s - playerS;
      if (ds < 0) ds += len;
      if (ds > 1.5 && ds < 36 && Math.abs(p.lat - playerLat) < 2.8) {
        const dir = p.lat >= playerLat ? 1 : -1;
        p.dodgeLat = dir * 1.4;
        p.dodgeTimer = 2.5;
        reacted++;
      }
    }

    return reacted;
  }

  update(
    dt: number,
    track: CityTrack,
    elapsed = 0,
    viewX = 0,
    viewZ = 0,
    cullDist = 120,
    excludePos?: THREE.Vector3
  ): void {
    const len = track.length;
    const cullSq = cullDist * cullDist;
    const midSq = 45 * 45;

    // 1. Update Motorbikes, Cars, Angkot Ngetem & CFD Cyclists
    for (let i = 0; i < this.vehicles.length; i++) {
      const v = this.vehicles[i];
      if (v.hitCooldown > 0) v.hitCooldown = Math.max(0, v.hitCooldown - dt);
      if (v.closeCallCooldown > 0) v.closeCallCooldown = Math.max(0, v.closeCallCooldown - dt);
      if (v.dodgeTimer > 0) {
        v.dodgeTimer = Math.max(0, v.dodgeTimer - dt);
        if (v.dodgeTimer === 0) v.dodgeOffset = 0;
      }

      let isAngkotStopped = false;
      let desiredSpeed = v.baseSpeed;
      if (v.ngetem) {
        v.ngetemTimer = (v.ngetemTimer + dt) % 14.0;
        if (v.ngetemTimer > 9.0 && v.dodgeTimer <= 0) {
          isAngkotStopped = true;
          desiredSpeed = 0.35;
        }
      }

      // Emak-Emak Matic: "Sein Kanan, Belok Kiri" (signals one side, swerves opposite!)
      let emakSwerve = 0;
      let emakFakeRight = false;
      let emakSignaling = false;
      if (v.variant === 'emak') {
        v.ngetemTimer = (v.ngetemTimer + dt) % 11.0;
        emakFakeRight = v.id === 3;
        if (v.ngetemTimer >= 5.0 && v.ngetemTimer < 10.2) {
          emakSignaling = true;
        }
        if (v.ngetemTimer >= 7.2 && v.ngetemTimer < 10.2 && v.dodgeTimer <= 0) {
          emakSwerve = emakFakeRight ? -2.7 : 2.7;
        }
      }

      // Keep safe headway behind slower vehicles in same lane (never drive through stopped angkot)
      for (let j = 0; j < this.vehicles.length; j++) {
        if (i === j) continue;
        const other = this.vehicles[j];
        let ds = other.s - v.s;
        if (ds < 0) ds += len;
        if (ds > 0 && ds < 16 && Math.abs(other.lat - v.lat) < other.halfWidth + v.halfWidth + 0.6) {
          desiredSpeed = Math.min(desiredSpeed, Math.max(0.2, other.speed - 0.5));
          if (other.speed < 1.5 && ds < 14 && v.dodgeTimer <= 0) {
            v.dodgeOffset = other.lat > 0 ? -2.6 : 2.6;
            v.dodgeTimer = 2.4;
          }
        }
      }

      // Ojol gentle weaving, Emak-emak sudden swerve, & bell dodge lateral smoothing
      const ojolWeave = v.variant === 'ojol' ? Math.sin(elapsed * 0.45 + v.id * 1.7) * 0.85 : 0;
      const desiredLat = THREE.MathUtils.clamp(
        v.targetLat + ojolWeave + emakSwerve + v.dodgeOffset,
        -ROAD_HALF_WIDTH + 1.1,
        ROAD_HALF_WIDTH - 1.1
      );
      v.lat += (desiredLat - v.lat) * Math.min(1, 3.6 * dt);

      v.speed += (desiredSpeed - v.speed) * 2.5 * dt;
      v.s = (v.s + v.speed * dt) % len;
      v.wheelAngle += (v.speed / 0.32) * dt;

      track.sampleTrack(v.s, this.tmpSample);
      const vis = this.visuals[i];
      vis.group.position
        .copy(this.tmpSample.pos)
        .addScaledVector(this.tmpSample.right, v.lat)
        .addScaledVector(this.tmpSample.up, 0.04);
      this.tmpLook.copy(vis.group.position).add(this.tmpSample.tangent);
      vis.group.lookAt(this.tmpLook);

      if (vis.blinkers && vis.blinkers.length > 0) {
        const blinkOn = isAngkotStopped && Math.sin(elapsed * 14) > 0;
        for (const b of vis.blinkers) b.visible = blinkOn;
      }
      if (vis.blinkerL && vis.blinkerR) {
        const pulse = emakSignaling && Math.sin(elapsed * 16) > 0;
        vis.blinkerL.visible = pulse && !emakFakeRight;
        vis.blinkerR.visible = pulse && emakFakeRight;
      }

      for (const w of vis.wheels) {
        w.rotation.x = v.wheelAngle;
      }
    }

    // 2. Update Sidewalk Pedestrians & CFD Joggers
    for (let i = 0; i < this.pedestrians.length; i++) {
      const p = this.pedestrians[i];
      const knocked = stepNpcKnockdown(p.knock, dt);
      if (p.dodgeTimer > 0) {
        p.dodgeTimer = Math.max(0, p.dodgeTimer - dt);
        if (p.dodgeTimer === 0) p.dodgeLat = 0;
      }
      const side = Math.sign(p.baseLat) || 1;
      const minSide = ROAD_HALF_WIDTH + 0.8;
      const maxSide = ROAD_HALF_WIDTH + 3.55;
      const wantedLat = THREE.MathUtils.clamp(
        Math.abs(p.baseLat + p.dodgeLat),
        minSide,
        maxSide
      ) * side;
      p.lat += (wantedLat - p.lat) * Math.min(1, 5.5 * dt);

      if (!knocked) {
        p.s = (p.s + p.dir * p.speed * dt + len) % len;
        p.phase += p.speed * (p.isJogger ? 4.8 : 4.2) * dt;
      }

      track.sampleTrack(p.s, this.tmpSample);

      // Hide pedestrians on elevated flyover sections (where there's no sidewalk)
      if (this.tmpSample.pos.y >= 1.50) {
        if (p.group) p.group.visible = false;
        continue;
      }

      const yaw =
        Math.atan2(this.tmpSample.tangent.x, this.tmpSample.tangent.z) +
        (p.dir < 0 ? Math.PI : 0);
      const baseX = this.tmpSample.pos.x + this.tmpSample.right.x * p.lat;
      const baseZ = this.tmpSample.pos.z + this.tmpSample.right.z * p.lat;
      const onMouth = p.lat > 0 && track.isOnShortcutMouth(p.s);
      const baseY = this.tmpSample.pos.y + (onMouth ? 0.09 : 0.30);

      const dxp = baseX - viewX;
      const dzp = baseZ - viewZ;
      const dSqP = dxp * dxp + dzp * dzp;
      const nearExcluded =
        excludePos !== undefined &&
        (baseX - excludePos.x) * (baseX - excludePos.x) +
          (baseZ - excludePos.z) * (baseZ - excludePos.z) <
          81.0;
      if (dSqP > cullSq || nearExcluded) {
        if (p.group) p.group.visible = false;
        continue;
      }
      if (p.group) {
        p.group.visible = true;
        p.group.position.set(baseX + p.knock.offsetX, baseY + p.knock.yOffset, baseZ + p.knock.offsetZ);
        p.group.rotation.order = 'YXZ';
        if (knocked) {
          p.group.rotation.y = Math.atan2(p.knock.dirX, p.knock.dirZ);
          p.group.rotation.x = p.knock.fallAngle;
          p.group.rotation.z = 0;
        } else {
          p.group.rotation.y = yaw;
          p.group.rotation.x = 0;
          p.group.rotation.z = 0;
        }
      }
      if (p.mixer && p.knock.state !== 'falling' && p.knock.state !== 'down') {
        const rate = p.knock.state === 'getting_up' ? 0.5 : 1.0;
        if (dSqP > midSq) {
          p.accum += dt * rate;
          if (p.accum >= 0.05) {
            p.mixer.update(p.accum);
            p.accum = 0;
          }
        } else {
          p.mixer.update(dt * rate);
        }
      }
    }
  }
}
