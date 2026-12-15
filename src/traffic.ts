import * as THREE from 'three';
import { createContactShadowMaterial } from './shadows';
import { CityTrack, ROAD_HALF_WIDTH } from './track';
import { TrackSample, TrafficVehicle } from './types';

interface VehicleVisual {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  blinkers?: THREE.Mesh[];
  blinkerL?: THREE.Mesh;
  blinkerR?: THREE.Mesh;
}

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
  torsoColor: string;
}

const PED_COUNT = 64;

export class CityLife {
  readonly vehicles: TrafficVehicle[] = [];
  private readonly visuals: VehicleVisual[] = [];
  private readonly pedestrians: PedestrianSlot[] = [];

  private readonly pedTorsoInst: THREE.InstancedMesh;
  private readonly pedHeadInst: THREE.InstancedMesh;
  private readonly pedLegLInst: THREE.InstancedMesh;
  private readonly pedLegRInst: THREE.InstancedMesh;
  private readonly pedArmLInst: THREE.InstancedMesh;
  private readonly pedArmRInst: THREE.InstancedMesh;
  private readonly pedShoeLInst: THREE.InstancedMesh;
  private readonly pedShoeRInst: THREE.InstancedMesh;
  private readonly pedShadowInst: THREE.InstancedMesh;

  private readonly tmpSample: TrackSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };
  private readonly tmpLook = new THREE.Vector3();
  private readonly dummy = new THREE.Object3D();

  constructor(scene: THREE.Scene, track: CityTrack) {
    this.dummy.rotation.order = 'YXZ';
    this.buildVehicles(scene, track);

    // Build 48 Sidewalk Pedestrians with hip/shoulder-pivoted limbs & shoes
    const torsoGeo = new THREE.BoxGeometry(0.42, 0.54, 0.24);
    const headGeo = new THREE.SphereGeometry(0.15, 8, 8);
    const legGeo = new THREE.CylinderGeometry(0.072, 0.056, 0.74, 6);
    legGeo.translate(0, -0.37, 0);
    const armGeo = new THREE.CylinderGeometry(0.052, 0.042, 0.52, 6);
    armGeo.translate(0, -0.24, 0);
    const shoeGeo = new THREE.BoxGeometry(0.11, 0.08, 0.23);
    shoeGeo.translate(0, -0.71, 0.05);
    const pedShadowGeo = new THREE.PlaneGeometry(0.68, 0.68);
    pedShadowGeo.rotateX(-Math.PI / 2);

    const torsoMat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.75 });
    const headMat = new THREE.MeshStandardMaterial({ color: 0xd19c7c, roughness: 0.7 });
    const legMat = new THREE.MeshStandardMaterial({ color: 0x243044, roughness: 0.8 });
    const armMat = new THREE.MeshStandardMaterial({ color: 0xd19c7c, roughness: 0.75 });
    const shoeMat = new THREE.MeshStandardMaterial({ color: 0x181b22, roughness: 0.7 });

    this.pedTorsoInst = new THREE.InstancedMesh(torsoGeo, torsoMat, PED_COUNT);
    this.pedHeadInst = new THREE.InstancedMesh(headGeo, headMat, PED_COUNT);
    this.pedLegLInst = new THREE.InstancedMesh(legGeo, legMat, PED_COUNT);
    this.pedLegRInst = new THREE.InstancedMesh(legGeo, legMat, PED_COUNT);
    this.pedArmLInst = new THREE.InstancedMesh(armGeo, armMat, PED_COUNT);
    this.pedArmRInst = new THREE.InstancedMesh(armGeo, armMat, PED_COUNT);
    this.pedShoeLInst = new THREE.InstancedMesh(shoeGeo, shoeMat, PED_COUNT);
    this.pedShoeRInst = new THREE.InstancedMesh(shoeGeo, shoeMat, PED_COUNT);
    this.pedShadowInst = new THREE.InstancedMesh(
      pedShadowGeo,
      createContactShadowMaterial(0.36),
      PED_COUNT
    );

    this.pedTorsoInst.frustumCulled = false;
    this.pedHeadInst.frustumCulled = false;
    this.pedLegLInst.frustumCulled = false;
    this.pedLegRInst.frustumCulled = false;
    this.pedArmLInst.frustumCulled = false;
    this.pedArmRInst.frustumCulled = false;
    this.pedShoeLInst.frustumCulled = false;
    this.pedShoeRInst.frustumCulled = false;
    this.pedShadowInst.frustumCulled = false;

    scene.add(
      this.pedTorsoInst,
      this.pedHeadInst,
      this.pedLegLInst,
      this.pedLegRInst,
      this.pedArmLInst,
      this.pedArmRInst,
      this.pedShoeLInst,
      this.pedShoeRInst,
      this.pedShadowInst
    );

    const shirtColors = [
      '#ffffff',
      '#f97316',
      '#0ea5e9',
      '#10b981',
      '#eab308',
      '#e11d48',
      '#6366f1',
      '#94a3b8',
    ];
    const color = new THREE.Color();

    for (let i = 0; i < PED_COUNT; i++) {
      const side = i % 2 === 0 ? -1 : 1;
      const baseLat = side * (ROAD_HALF_WIDTH + 1.3 + (i % 5) * 0.55);
      const s = ((i / PED_COUNT) * track.length + (i % 3) * 14) % track.length;
      const sc = shirtColors[i % shirtColors.length];
      const isJogger = i % 3 === 0;

      this.pedestrians.push({
        s,
        lat: baseLat,
        baseLat,
        dodgeLat: 0,
        dodgeTimer: 0,
        speed: isJogger ? 2.8 + (i % 3) * 0.35 : 1.35 + (i % 4) * 0.3,
        dir: i % 4 === 0 ? -1 : 1,
        phase: i * 1.13,
        isJogger,
        torsoColor: sc,
      });

      color.set(sc);
      this.pedTorsoInst.setColorAt(i, color);
    }
    if (this.pedTorsoInst.instanceColor) {
      this.pedTorsoInst.instanceColor.needsUpdate = true;
    }
  }

  private buildVehicles(scene: THREE.Scene, track: CityTrack): void {
    const tireMat = new THREE.MeshStandardMaterial({ color: 0x171a21, roughness: 0.85 });
    const glassMat = new THREE.MeshStandardMaterial({ color: 0x263547, roughness: 0.15, metalness: 0.6 });
    const headLightMat = new THREE.MeshBasicMaterial({ color: 0xfff8d6 });
    const tailLightMat = new THREE.MeshBasicMaterial({ color: 0xff2b3a });
    const skinMat = new THREE.MeshStandardMaterial({ color: 0xd4a081, roughness: 0.65 });

    const motoWheelGeo = new THREE.TorusGeometry(0.28, 0.065, 8, 16);
    motoWheelGeo.rotateY(Math.PI / 2);
    const carWheelGeo = new THREE.TorusGeometry(0.36, 0.11, 8, 16);
    carWheelGeo.rotateY(Math.PI / 2);
    const motoShadowGeo = new THREE.PlaneGeometry(1.15, 2.15);
    motoShadowGeo.rotateX(-Math.PI / 2);
    const carShadowGeo = new THREE.PlaneGeometry(2.35, 4.85);
    carShadowGeo.rotateX(-Math.PI / 2);
    const vehicleShadowMat = createContactShadowMaterial(0.46);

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
          color = '#0ea5e9';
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
      const vehicle: TrafficVehicle = {
        id: i,
        kind: isMoto || isCfdBike ? 'moto' : 'car',
        variant,
        s: s % track.length,
        lat,
        targetLat: lat,
        speed: baseSpeed,
        baseSpeed,
        halfLength: isCfdBike ? 0.9 : isMoto ? 1.05 : 2.25,
        halfWidth: isCfdBike ? 0.36 : isMoto ? 0.45 : 1.05,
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

      const grp = new THREE.Group();
      const wheels: THREE.Object3D[] = [];
      const blinkers: THREE.Mesh[] = [];
      let blinkerL: THREE.Mesh | undefined;
      let blinkerR: THREE.Mesh | undefined;
      const bodyMat = new THREE.MeshStandardMaterial({
        color,
        roughness: 0.35,
        metalness: 0.3,
      });

      if (isCfdBike) {
        // Casual CFD Cyclist with upright posture & front basket
        const fWheel = new THREE.Mesh(motoWheelGeo, tireMat);
        fWheel.position.set(0, 0.3, 0.56);
        const rWheel = new THREE.Mesh(motoWheelGeo, tireMat);
        rWheel.position.set(0, 0.3, -0.56);
        wheels.push(fWheel, rWheel);

        const frame = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.42, 0.98), bodyMat);
        frame.position.set(0, 0.62, 0);
        const basket = new THREE.Mesh(
          new THREE.BoxGeometry(0.34, 0.24, 0.28),
          new THREE.MeshStandardMaterial({ color: 0xb47b44, roughness: 0.85 })
        );
        basket.position.set(0, 0.94, 0.48);

        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.4, 0.52, 0.24), bodyMat);
        torso.position.set(0, 1.24, -0.05);
        torso.rotation.x = 0.14;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), skinMat);
        head.position.set(0, 1.62, 0.02);
        const helmet = new THREE.Mesh(
          new THREE.SphereGeometry(0.175, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.6),
          new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.3 })
        );
        helmet.position.set(0, 1.64, 0.02);
        grp.add(fWheel, rWheel, frame, basket, torso, head, helmet);
        const mShadow = new THREE.Mesh(motoShadowGeo, vehicleShadowMat);
        mShadow.position.y = 0.055;
        grp.add(mShadow);
      } else if (isMoto) {
        // Scooter / Motor Matic + Rider
        const fWheel = new THREE.Mesh(motoWheelGeo, tireMat);
        fWheel.position.set(0, 0.28, 0.62);
        const rWheel = new THREE.Mesh(motoWheelGeo, tireMat);
        rWheel.position.set(0, 0.28, -0.62);
        wheels.push(fWheel, rWheel);

        const body = new THREE.Mesh(new THREE.BoxGeometry(0.46, 0.48, 1.45), bodyMat);
        body.position.set(0, 0.58, 0);

        const shield = new THREE.Mesh(new THREE.BoxGeometry(0.48, 0.56, 0.24), bodyMat);
        shield.position.set(0, 0.84, 0.52);

        const hl = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.08), headLightMat);
        hl.position.set(0, 0.88, 0.65);
        const tl = new THREE.Mesh(new THREE.BoxGeometry(0.2, 0.1, 0.06), tailLightMat);
        tl.position.set(0, 0.68, -0.74);

        // Rider with jacket (green ojol, pastel hijab emak-emak, or casual) + helmet
        const jacketMat = new THREE.MeshStandardMaterial({
          color: variant === 'ojol' ? '#00aa5b' : variant === 'emak' ? '#f472b6' : '#334155',
          roughness: 0.65,
        });
        const helmetMat = new THREE.MeshStandardMaterial({
          color: variant === 'ojol' ? '#00aa5b' : variant === 'emak' ? '#fbcfe8' : '#f8fafc',
          roughness: 0.25,
        });
        const torso = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.55, 0.26), jacketMat);
        torso.position.set(0, 1.18, -0.05);
        torso.rotation.x = 0.25;
        const head = new THREE.Mesh(new THREE.SphereGeometry(0.17, 10, 8), skinMat);
        head.position.set(0, 1.56, 0.06);
        const helmet = new THREE.Mesh(
          new THREE.SphereGeometry(0.195, 10, 8, 0, Math.PI * 2, 0, Math.PI * 0.65),
          helmetMat
        );
        helmet.position.set(0, 1.58, 0.06);

        grp.add(fWheel, rWheel, body, shield, hl, tl, torso, head, helmet);

        if (variant === 'emak') {
          const seinMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });
          blinkerL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.08), seinMat);
          blinkerL.position.set(-0.22, 0.66, -0.74);
          blinkerL.visible = false;
          blinkerR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.1, 0.08), seinMat);
          blinkerR.position.set(0.22, 0.66, -0.74);
          blinkerR.visible = false;
          grp.add(blinkerL, blinkerR);
        }

        if (variant === 'ojol') {
          const delivBox = new THREE.Mesh(
            new THREE.BoxGeometry(0.44, 0.38, 0.44),
            new THREE.MeshStandardMaterial({ color: 0x059669, roughness: 0.45 })
          );
          delivBox.position.set(0, 0.96, -0.52);
          grp.add(delivBox);
        }

        const mShadow = new THREE.Mesh(motoShadowGeo, vehicleShadowMat);
        mShadow.position.y = 0.055;
        grp.add(mShadow);
      } else {
        // Indonesian MPV / Taxi / Angkot
        const chassis = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.62, 4.25), bodyMat);
        chassis.position.set(0, 0.64, 0);

        const cabinLen = variant === 'angkot' ? 3.2 : 2.35;
        const cabinH = variant === 'angkot' ? 0.82 : 0.68;
        const cabin = new THREE.Mesh(new THREE.BoxGeometry(1.74, cabinH, cabinLen), bodyMat);
        cabin.position.set(0, 0.95 + cabinH * 0.5, variant === 'angkot' ? -0.25 : -0.15);

        const win = new THREE.Mesh(
          new THREE.BoxGeometry(1.77, cabinH * 0.72, cabinLen * 0.88),
          glassMat
        );
        win.position.copy(cabin.position);

        const hlL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), headLightMat);
        hlL.position.set(-0.62, 0.68, 2.13);
        const hlR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), headLightMat);
        hlR.position.set(0.62, 0.68, 2.13);

        const tlL = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), tailLightMat);
        tlL.position.set(-0.62, 0.7, -2.13);
        const tlR = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.16, 0.06), tailLightMat);
        tlR.position.set(0.62, 0.7, -2.13);

        grp.add(chassis, cabin, win, hlL, hlR, tlL, tlR);

        if (variant === 'angkot') {
          for (const bx of [-0.84, 0.84]) {
            const sein = new THREE.Mesh(
              new THREE.BoxGeometry(0.18, 0.14, 0.08),
              new THREE.MeshBasicMaterial({ color: 0xfacc15 })
            );
            sein.position.set(bx, 0.54, -2.13);
            sein.visible = false;
            blinkers.push(sein);
            grp.add(sein);
          }
        }

        if (variant === 'taxi') {
          const sign = new THREE.Mesh(
            new THREE.BoxGeometry(0.55, 0.16, 0.22),
            new THREE.MeshBasicMaterial({ color: 0xfacc15 })
          );
          sign.position.set(0, 1.72, 0.1);
          grp.add(sign);
        }

        const wheelCoords: Array<[number, number]> = [
          [-0.92, 1.32],
          [0.92, 1.32],
          [-0.92, -1.32],
          [0.92, -1.32],
        ];
        for (const [wx, wz] of wheelCoords) {
          const w = new THREE.Mesh(carWheelGeo, tireMat);
          w.position.set(wx, 0.36, wz);
          wheels.push(w);
          grp.add(w);
        }
        const cShadow = new THREE.Mesh(carShadowGeo, vehicleShadowMat);
        cShadow.position.y = 0.055;
        grp.add(cShadow);
      }

      scene.add(grp);
      this.visuals.push({ group: grp, wheels, blinkers, blinkerL, blinkerR });
    }
  }

  reset(): void {
    const total = this.vehicles.length;
    for (let i = 0; i < total; i++) {
      this.vehicles[i].hitCooldown = 0;
      this.vehicles[i].closeCallCooldown = 0;
      this.vehicles[i].dodgeOffset = 0;
      this.vehicles[i].dodgeTimer = 0;
      this.vehicles[i].lat = this.vehicles[i].targetLat;
      this.vehicles[i].speed = this.vehicles[i].baseSpeed;
    }
    for (const p of this.pedestrians) {
      p.dodgeLat = 0;
      p.dodgeTimer = 0;
      p.lat = p.baseLat;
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

  update(dt: number, track: CityTrack, elapsed = 0): void {
    const len = track.length;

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

      // Keep safe headway behind slower vehicles in same lane
      for (let j = 0; j < this.vehicles.length; j++) {
        if (i === j) continue;
        const other = this.vehicles[j];
        let ds = other.s - v.s;
        if (ds < 0) ds += len;
        if (ds > 0 && ds < 16 && Math.abs(other.lat - v.lat) < other.halfWidth + v.halfWidth + 0.6) {
          desiredSpeed = Math.min(desiredSpeed, Math.max(4, other.speed - 0.8));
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

      p.s = (p.s + p.dir * p.speed * dt + len) % len;
      p.phase += p.speed * (p.isJogger ? 4.8 : 4.2) * dt;

      track.sampleTrack(p.s, this.tmpSample);

      // Hide pedestrians on elevated flyover sections (where there's no sidewalk)
      if (this.tmpSample.pos.y >= 1.50) {
        this.dummy.scale.setScalar(0);
        this.dummy.updateMatrix();
        this.pedTorsoInst.setMatrixAt(i, this.dummy.matrix);
        this.pedHeadInst.setMatrixAt(i, this.dummy.matrix);
        this.pedLegLInst.setMatrixAt(i, this.dummy.matrix);
        this.pedLegRInst.setMatrixAt(i, this.dummy.matrix);
        this.pedArmLInst.setMatrixAt(i, this.dummy.matrix);
        this.pedArmRInst.setMatrixAt(i, this.dummy.matrix);
        this.pedShoeLInst.setMatrixAt(i, this.dummy.matrix);
        this.pedShoeRInst.setMatrixAt(i, this.dummy.matrix);
        this.pedShadowInst.setMatrixAt(i, this.dummy.matrix);
        continue;
      }

      const yaw =
        Math.atan2(this.tmpSample.tangent.x, this.tmpSample.tangent.z) +
        (p.dir < 0 ? Math.PI : 0);
      const baseX = this.tmpSample.pos.x + this.tmpSample.right.x * p.lat;
      const baseZ = this.tmpSample.pos.z + this.tmpSample.right.z * p.lat;
      const baseY = this.tmpSample.pos.y + 0.30;
      const bob = Math.abs(Math.sin(p.phase)) * 0.03;
      const swing = Math.sin(p.phase) * 0.42;

      // Torso, Head & Ground Shadow
      this.dummy.position.set(baseX, baseY + 0.015, baseZ);
      this.dummy.rotation.set(0, yaw, 0);
      this.dummy.scale.set(1, 1, 1);
      this.dummy.updateMatrix();
      this.pedShadowInst.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(baseX, baseY + 1.02 + bob, baseZ);
      this.dummy.updateMatrix();
      this.pedTorsoInst.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(baseX, baseY + 1.46 + bob, baseZ);
      this.dummy.updateMatrix();
      this.pedHeadInst.setMatrixAt(i, this.dummy.matrix);

      const rx = Math.cos(yaw) * 0.11;
      const rz = -Math.sin(yaw) * 0.11;

      // Left Leg + Left Shoe (hip-pivoted, Euler YXZ so swing is strictly forward/back)
      this.dummy.position.set(baseX - rx, baseY + 0.74 + bob, baseZ - rz);
      this.dummy.rotation.set(swing, yaw, 0);
      this.dummy.updateMatrix();
      this.pedLegLInst.setMatrixAt(i, this.dummy.matrix);
      this.pedShoeLInst.setMatrixAt(i, this.dummy.matrix);

      // Right Leg + Right Shoe
      this.dummy.position.set(baseX + rx, baseY + 0.74 + bob, baseZ + rz);
      this.dummy.rotation.set(-swing, yaw, 0);
      this.dummy.updateMatrix();
      this.pedLegRInst.setMatrixAt(i, this.dummy.matrix);
      this.pedShoeRInst.setMatrixAt(i, this.dummy.matrix);

      // Left & Right Arms (opposing leg swing, shoulder-pivoted)
      const ax = Math.cos(yaw) * 0.25;
      const az = -Math.sin(yaw) * 0.25;
      this.dummy.position.set(baseX - ax, baseY + 1.24 + bob, baseZ - az);
      this.dummy.rotation.set(-swing * 0.75, yaw, 0);
      this.dummy.updateMatrix();
      this.pedArmLInst.setMatrixAt(i, this.dummy.matrix);

      this.dummy.position.set(baseX + ax, baseY + 1.24 + bob, baseZ + az);
      this.dummy.rotation.set(swing * 0.75, yaw, 0);
      this.dummy.updateMatrix();
      this.pedArmRInst.setMatrixAt(i, this.dummy.matrix);
    }

    this.pedTorsoInst.instanceMatrix.needsUpdate = true;
    this.pedHeadInst.instanceMatrix.needsUpdate = true;
    this.pedLegLInst.instanceMatrix.needsUpdate = true;
    this.pedLegRInst.instanceMatrix.needsUpdate = true;
    this.pedArmLInst.instanceMatrix.needsUpdate = true;
    this.pedArmRInst.instanceMatrix.needsUpdate = true;
    this.pedShoeLInst.instanceMatrix.needsUpdate = true;
    this.pedShoeRInst.instanceMatrix.needsUpdate = true;
    this.pedShadowInst.instanceMatrix.needsUpdate = true;
  }
}
