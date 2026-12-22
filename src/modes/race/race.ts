import * as THREE from 'three';
import { ALL_CYCLIST_IDS } from '../../assets/polyMollyAssets';
import { t } from '../../core/i18n';
import { triggerNpcKnockdown, wrapTrackAbsDist } from '../../core/collision';
import { CAREER_DIFFICULTY_CONFIG, scaleSpeedHit } from '../../core/difficulty';
import { CityLife } from '../../systems/traffic';
import { CityTrack, ROAD_HALF_WIDTH } from './track';
import { BikeType, CareerDifficulty, CyclistId, DistrictInfo, RacerState, RaceStats, TrackSample } from '../../core/types';

export const TOTAL_LAPS = 2;

export interface RaceInput {
  pedal: boolean;
  brake: boolean;
  steer: number; // -1..1
  sprint: boolean;
  hop: boolean;
  bell: boolean;
  wheelie: boolean;
}

export interface RaceCallbacks {
  onBoostPad: () => void;
  onCloseCall: (kind: 'cone' | 'moto' | 'car' | 'emak') => void;
  onHop: () => void;
  onLand: () => void;
  onHopClear: () => void;
  onWheelieBonus: () => void;
  onSkid: () => void;
  onBell: (reactedCount: number) => void;
  onSidewalkHop: () => void;
  onShortcutEnter: (name: string) => void;
  onShortcutExit: (name: string) => void;
  onSpeedBumpHit: () => void;
  onSpeedBumpClear: () => void;
  onHazardHit: () => void;
  onTrafficBump: (kind: 'moto' | 'car') => void;
  onOvertake: (newRank: number) => void;
  onLap: (lap: number) => void;
  onDistrictChange: (district: DistrictInfo) => void;
  onFinish: (playerRank: number, finishTime: number) => void;
  onSlingshot?: () => void;
  onKomWin?: (winnerName: string, isPlayer: boolean) => void;
  onWaterStation?: () => void;
  onFinalLap?: () => void;
}

// Medium difficulty randomized NPC base pace range: 14.80 - 17.80 m/s (53.3 - 64.1 km/h)
export const NPC_PACE_MIN = 14.8;
export const NPC_PACE_MAX = 17.8;

const NPC_ROSTER: Array<{
  name: string;
  jersey: string;
  accent: string;
  prefLat: number;
  bikeType: BikeType;
}> = [
  { name: 'Bandot', jersey: '#2563eb', accent: '#dbeafe', prefLat: -6.4, bikeType: 'roadbike' },
  { name: 'Ariman', jersey: '#06b6d4', accent: '#cffafe', prefLat: -4.4, bikeType: 'fixie' },
  { name: 'Farhan', jersey: '#ff4da6', accent: '#ffd4eb', prefLat: -2.0, bikeType: 'roadbike' },
  { name: 'Kelvin', jersey: '#ffd23f', accent: '#fff5c2', prefLat: 0.4, bikeType: 'seli' },
  { name: 'Fai', jersey: '#9b6bff', accent: '#e2d4ff', prefLat: -5.4, bikeType: 'fixie' },
  { name: 'Ryan', jersey: '#39e59c', accent: '#c9ffea', prefLat: 2.4, bikeType: 'seli' },
  { name: 'Arga', jersey: '#ff9248', accent: '#ffe1c8', prefLat: -3.2, bikeType: 'gravel' },
];

export function createInitialRacers(
  playerBike: BikeType = 'roadbike',
  playerCyclist: CyclistId = 'cyclist-1',
  difficulty: CareerDifficulty = 'medium'
): RacerState[] {
  const racers: RacerState[] = [];
  const diffCfg = CAREER_DIFFICULTY_CONFIG[difficulty].race;
  const npcCount = NPC_ROSTER.length;
  const paceStep = (diffCfg.paceMax - diffCfg.paceMin) / npcCount;
  const shuffledPaces = Array.from({ length: npcCount }, (_, i) => {
    const lo = diffCfg.paceMin + i * paceStep;
    return lo + Math.random() * paceStep;
  });
  for (let i = shuffledPaces.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledPaces[i], shuffledPaces[j]] = [shuffledPaces[j], shuffledPaces[i]];
  }

  // Staggered 2x4 starting grid behind s = 0
  // Player starts in P6 (index 5) for exciting early overtakes!
  const gridSlots: Array<{ isPlayer: boolean; npcIdx: number }> = [
    { isPlayer: false, npcIdx: 0 },
    { isPlayer: false, npcIdx: 1 },
    { isPlayer: false, npcIdx: 2 },
    { isPlayer: false, npcIdx: 3 },
    { isPlayer: false, npcIdx: 4 },
    { isPlayer: true, npcIdx: -1 },
    { isPlayer: false, npcIdx: 5 },
    { isPlayer: false, npcIdx: 6 },
  ];

  gridSlots.forEach((slot, idx) => {
    const row = Math.floor(idx / 2);
    const col = idx % 2 === 0 ? -7.0 : -4.4; // Start on left green bike lane / left lane
    const startS = -8 - row * 4.6;

    if (slot.isPlayer) {
      racers.push({
        id: idx,
        name: t('player_you'),
        isPlayer: true,
        bikeType: playerBike,
        cyclistId: playerCyclist,
        jerseyColor: '#d64038',
        accentColor: '#ffffff',
        totalS: startS,
        lat: col,
        latVel: 0,
        steerAngle: 0,
        speed: 0,
        stamina: 1.0,
        lean: 0,
        sprinting: false,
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
        targetLat: col,
        aiBasePace: 14.5,
        aiLaneTimer: 0,
        aiSkill: 1,
        rank: idx + 1,
      });
    } else {
      const npc = NPC_ROSTER[slot.npcIdx];
      const npcCyclist = ALL_CYCLIST_IDS[(slot.npcIdx + 1) % ALL_CYCLIST_IDS.length];
      const initialPace = shuffledPaces[slot.npcIdx];
      const paceNorm = (initialPace - diffCfg.paceMin) / (diffCfg.paceMax - diffCfg.paceMin);
      const initialSkill = THREE.MathUtils.clamp(
        THREE.MathUtils.lerp(diffCfg.skillMin, diffCfg.skillMax, paceNorm) + (Math.random() - 0.5) * 0.06,
        diffCfg.skillMin,
        diffCfg.skillMax
      );
      racers.push({
        id: idx,
        name: npc.name,
        isPlayer: false,
        bikeType: npc.bikeType,
        cyclistId: npcCyclist,
        jerseyColor: npc.jersey,
        accentColor: npc.accent,
        totalS: startS,
        lat: col,
        latVel: 0,
        steerAngle: 0,
        speed: 0,
        stamina: 1.0,
        lean: 0,
        sprinting: false,
        coasting: false,
        drafting: false,
        draftTargetId: -1,
        boostTimer: 0,
        wobbleTimer: 0,
        pedalPhase: (idx * 0.9) % (Math.PI * 2),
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
        targetLat: col,
        aiBasePace: initialPace,
        aiPaceTarget: initialPace,
        aiPaceTimer: 3 + Math.random() * 5,
        aiLaneTimer: 1 + idx * 0.4,
        aiSkill: initialSkill,
        aiPersonality: idx % 3 === 0 ? 'sprinter' : idx % 3 === 1 ? 'climber' : 'lurker',
        rank: idx + 1,
      });
    }
  });

  return racers;
}

const FIXED_DT = 1 / 120;

export class RaceSimulation {
  raceTime = 0;
  totalLaps = TOTAL_LAPS;
  secretTurbo = false;
  private difficulty: CareerDifficulty = 'medium';
  readonly stats: RaceStats = {
    distanceKm: 0,
    avgSpeedKmh: 0,
    maxSpeedKmh: 0,
    bunnyhops: 0,
    nearMisses: 0,
    shortcutsUsed: 0,
    photosTaken: 0,
    wheelieSeconds: 0,
    bikeType: 'roadbike',
  };
  private lastPlayerRank = 6;
  private lastPlayerLap = 1;
  private lastDistrictId = 0;
  private finishNotified = false;
  private komClaimed = false;
  private prevPlayerDrafting = false;

  private readonly tmpSample: TrackSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };

  setTotalLaps(laps: number): void {
    this.totalLaps = laps === 3 || laps === 5 ? laps : 2;
  }

  reset(playerBike: BikeType = 'roadbike', difficulty: CareerDifficulty = 'medium'): void {
    this.difficulty = difficulty;
    this.raceTime = 0;
    this.secretTurbo = false;
    this.stats.difficulty = difficulty;
    this.lastPlayerRank = 6;
    this.lastPlayerLap = 1;
    this.lastDistrictId = 0;
    this.finishNotified = false;
    this.komClaimed = false;
    this.prevPlayerDrafting = false;
    this.stats.distanceKm = 0;
    this.stats.avgSpeedKmh = 0;
    this.stats.maxSpeedKmh = 0;
    this.stats.bunnyhops = 0;
    this.stats.nearMisses = 0;
    this.stats.shortcutsUsed = 0;
    this.stats.photosTaken = 0;
    this.stats.wheelieSeconds = 0;
    this.stats.bikeType = playerBike;
  }

  step(
    racers: RacerState[],
    input: RaceInput,
    track: CityTrack,
    cityLife: CityLife,
    callbacks: RaceCallbacks,
    dt: number,
    isWet = false
  ): void {
    const clamped = Math.min(dt, 0.05);
    const substeps = Math.max(1, Math.ceil(clamped / FIXED_DT));
    const stepDt = clamped / substeps;

    for (let s = 0; s < substeps; s++) {
      this.stepFixed(
        racers,
        s === 0 ? input : { ...input, hop: false, bell: false },
        track,
        cityLife,
        callbacks,
        stepDt,
        isWet
      );
    }
  }

  private stepFixed(
    racers: RacerState[],
    input: RaceInput,
    track: CityTrack,
    cityLife: CityLife,
    callbacks: RaceCallbacks,
    dt: number,
    isWet = false
  ): void {
    this.raceTime += dt;
    const totalRaceDist = track.length * this.totalLaps;

    for (const h of track.hazards) {
      if (h.hitCooldown > 0) h.hitCooldown = Math.max(0, h.hitCooldown - dt);
      if (h.closeCallCooldown > 0) h.closeCallCooldown = Math.max(0, h.closeCallCooldown - dt);
    }
    for (const b of track.speedBumps) {
      if (b.hitCooldown > 0) b.hitCooldown = Math.max(0, b.hitCooldown - dt);
      if (b.clearCooldown > 0) b.clearCooldown = Math.max(0, b.clearCooldown - dt);
    }
    for (const ws of track.waterStations) {
      if (ws.cooldown > 0) ws.cooldown = Math.max(0, ws.cooldown - dt);
    }
    for (const ob of track.sidewalkObstacles) {
      if (ob.cooldown > 0) ob.cooldown = Math.max(0, ob.cooldown - dt);
    }

    for (const r of racers) {
      if (r.boostTimer > 0) r.boostTimer = Math.max(0, r.boostTimer - dt);
      if (r.wobbleTimer > 0) r.wobbleTimer = Math.max(0, r.wobbleTimer - dt);
      if (r.slipTimer && r.slipTimer > 0) r.slipTimer = Math.max(0, r.slipTimer - dt);
      if (r.hopCooldown > 0) r.hopCooldown = Math.max(0, r.hopCooldown - dt);
      if (r.bellCooldown > 0) r.bellCooldown = Math.max(0, r.bellCooldown - dt);

      // Bunnyhop takeoff & vertical gravity
      if (r.isPlayer && !r.finished && input.hop && r.hopY <= 0.01 && r.hopCooldown <= 0 && r.speed > 3.5) {
        r.hopVel =
          r.bikeType === 'seli'
            ? 7.45
            : r.bikeType === 'mtb'
              ? 7.15
              : r.bikeType === 'gravel'
                ? 6.85
                : r.bikeType === 'fixie'
                  ? 6.35
                  : 6.2;
        r.hopY = 0.02;
        r.wheelieAngle = 0;
        r.wheelieHoldTimer = 0;
        r.stamina = Math.max(0, r.stamina - 0.06);
        this.stats.bunnyhops++;
        callbacks.onHop();
      }
      if (r.hopY > 0 || r.hopVel !== 0) {
        r.hopVel -= 18.5 * dt;
        r.hopY += r.hopVel * dt;
        const targetPitch = -THREE.MathUtils.clamp(r.hopVel * 0.055, -0.14, 0.34);
        r.hopPitch += (targetPitch - r.hopPitch) * 14 * dt;
        if (r.hopY <= 0) {
          r.hopY = 0;
          r.hopVel = 0;
          r.hopCooldown = 0.24;
          if (r.isPlayer) callbacks.onLand();
        }
      } else {
        r.hopPitch += (0 - r.hopPitch) * 16 * dt;
      }

      track.sampleRacerPose(r, this.tmpSample);
      const wrappedS = ((r.totalS % track.length) + track.length) % track.length;

      // Interactive Bicycle Bell ("Kring-Kring!")
      if (r.isPlayer && !r.finished && input.bell && r.bellCooldown <= 0) {
        r.bellCooldown = 0.65;
        let reacted = cityLife.ringBell(wrappedS, track.getRacerLat(r), track);
        for (const other of racers) {
          if (other.id === r.id) continue;
          const ds = other.totalS - r.totalS;
          if (ds > 2.5 && ds < 22 && Math.abs(other.lat - r.lat) < 2.2) {
            const dir = other.lat >= r.lat ? 1 : -1;
            other.targetLat = THREE.MathUtils.clamp(other.lat + dir * 2.2, -7.4, 7.2);
            reacted++;
          }
        }
        callbacks.onBell(reacted);
      }

      // Drafting check: behind another cyclist OR behind a motorbike/car!
      r.drafting = false;
      r.draftTargetId = -1;
      for (const other of racers) {
        if (other.id === r.id) continue;
        const ds = other.totalS - r.totalS;
        if (ds > 2.8 && ds < 22 && Math.abs(other.lat - r.lat) < 2.35) {
          r.drafting = true;
          r.draftTargetId = other.id;
          break;
        }
      }
      if (!r.drafting) {
        for (const v of cityLife.vehicles) {
          let ds = v.s - wrappedS;
          if (ds < 0) ds += track.length;
          if (ds > 3.2 && ds < 20 && Math.abs(v.lat - r.lat) < v.halfWidth + 0.95) {
            r.drafting = true;
            break;
          }
        }
      }

      if (r.isPlayer && !r.finished) {
        // Slipstream Draft Meter & Slingshot Overtake
        let dm = r.draftMeter ?? 0;
        if (r.drafting && r.speed > 9) {
          dm = Math.min(1, dm + 0.46 * dt);
        } else {
          dm = Math.max(0, dm - 0.22 * dt);
        }
        if (
          dm >= 0.85 &&
          r.speed > 10 &&
          (Math.abs(input.steer) > 0.35 || (this.prevPlayerDrafting && !r.drafting))
        ) {
          r.boostTimer = Math.max(r.boostTimer, 1.65);
          r.stamina = Math.min(1, r.stamina + 0.18);
          dm = 0;
          callbacks.onSlingshot?.();
        }
        r.draftMeter = dm;
        this.prevPlayerDrafting = r.drafting;

        // Realistic Cycling Physics: Power / Drag / Grade / Rolling Resistance
        const wantsSprint = input.sprint && r.stamina > 0.03;
        r.sprinting = wantsSprint || this.secretTurbo;
        r.coasting =
          r.bikeType === 'fixie'
            ? false
            : !this.secretTurbo && !input.pedal && !wantsSprint && !input.brake && r.speed > 5.0;

        if (this.secretTurbo) {
          r.stamina = 1.0;
        } else if (wantsSprint) {
          const diffDrain = CAREER_DIFFICULTY_CONFIG[this.difficulty].race.staminaDrainMult;
          const climbDrain = 1 + THREE.MathUtils.clamp(this.tmpSample.slope, 0, 0.15) * 2.0;
          r.stamina = Math.max(0, r.stamina - 0.27 * climbDrain * diffDrain * dt);
        } else {
          const regen = r.drafting
            ? 0.35
            : r.coasting && this.tmpSample.slope < -0.02
              ? 0.24
              : r.coasting
                ? 0.16
                : 0.11;
          r.stamina = Math.min(1, r.stamina + regen * dt);
        }

        const curbLat = ROAD_HALF_WIDTH - 0.55;
        const onSidewalk = r.shortcutId < 0 && Math.abs(r.lat) > curbLat;
        const RACE_PROFILES: Record<
          BikeType,
          {
            top: number;
            powerMult: number;
            cdaMult: number;
            steerMult: number;
            rollShortcut: number;
            rollSidewalk: number;
            climbMult: number;
          }
        > = {
          roadbike: { top: 29.6, powerMult: 1.0, cdaMult: 0.94, steerMult: 1.0, rollShortcut: 0.56, rollSidewalk: 0.64, climbMult: 3.1 },
          fixie: { top: 28.2, powerMult: 1.13, cdaMult: 1.0, steerMult: 1.08, rollShortcut: 0.44, rollSidewalk: 0.5, climbMult: 4.0 },
          seli: { top: 27.6, powerMult: 1.07, cdaMult: 1.03, steerMult: 1.24, rollShortcut: 0.44, rollSidewalk: 0.5, climbMult: 3.5 },
          gravel: { top: 28.6, powerMult: 1.09, cdaMult: 0.99, steerMult: 1.12, rollShortcut: 0.34, rollSidewalk: 0.46, climbMult: 3.3 },
          mtb: { top: 28.3, powerMult: 1.11, cdaMult: 1.04, steerMult: 1.18, rollShortcut: 0.31, rollSidewalk: 0.44, climbMult: 3.2 },
          commuter: { top: 27.8, powerMult: 1.06, cdaMult: 1.02, steerMult: 1.10, rollShortcut: 0.39, rollSidewalk: 0.48, climbMult: 3.15 },
          kopling: { top: 25.4, powerMult: 1.02, cdaMult: 1.08, steerMult: 1.08, rollShortcut: 0.44, rollSidewalk: 0.52, climbMult: 3.6 },
        };
        const prof = RACE_PROFILES[r.bikeType];
        const baseTopSpeed = prof.top;
        const downhillExtra =
          this.tmpSample.slope < -0.01 ? Math.min(3.5, -this.tmpSample.slope * 55) : 0;
        const topSpeed = this.secretTurbo ? 45.0 : baseTopSpeed + downhillExtra;
        const powerMult = prof.powerMult;
        const cdaMult = prof.cdaMult;
        const steerMult = prof.steerMult;

        const fatigueMult = !this.secretTurbo && !wantsSprint && r.stamina < 0.14 ? 0.91 : 1.0;
        const basePower = wantsSprint ? 156 : input.pedal ? 84 * fatigueMult : 0;
        const drivePower = this.secretTurbo
          ? input.brake
            ? 0
            : input.pedal || input.sprint
              ? 520
              : 280
          : basePower * powerMult;
        const driveForce = drivePower / Math.max(r.speed, 3.8);
        const cda =
          (r.drafting ? 0.0115 : 0.0175) * cdaMult * (r.wheelieAngle > 0.12 ? 1.18 : 1.0);
        const dragForce = cda * r.speed * r.speed;
        const baseRoll =
          r.shortcutId >= 0
            ? prof.rollShortcut
            : onSidewalk
              ? prof.rollSidewalk
              : 0.34;
        const rollingRes = r.speed > 0.2 ? baseRoll + (isWet ? 0.08 : 0) : 0;
        const climbMult = prof.climbMult;
        const gradeForce =
          -9.81 * this.tmpSample.slope * (this.tmpSample.slope > 0 ? climbMult : 3.1);
        const boostForce = r.boostTimer > 0 ? 4.8 : 0;
        const brakeForce = input.brake ? (isWet ? 7.6 : 10.5) + (r.skidding ? 2.2 : 0) : 0;
        const cornerDrag = Math.abs(r.lean) * Math.abs(r.lean) * r.speed * (isWet ? 0.65 : 0.38);

        const netAccel =
          driveForce + boostForce + gradeForce - dragForce - rollingRes - brakeForce - cornerDrag;
        r.speed = THREE.MathUtils.clamp(r.speed + netAccel * dt, 0, topSpeed);
        this.stats.maxSpeedKmh = Math.max(this.stats.maxSpeedKmh, r.speed * 3.6);
        this.stats.bikeType = r.bikeType;

        // Wheelie control (E / WLI)
        const doingWheelie =
          input.wheelie && !input.brake && r.hopY <= 0.01 && r.speed > 4.5 && r.stamina > 0.05;
        if (doingWheelie) {
          r.wheelieAngle += (0.48 - r.wheelieAngle) * 8.0 * dt;
          r.stamina = Math.max(0, r.stamina - 0.08 * dt);
          this.stats.wheelieSeconds += dt;
          const prevHold = r.wheelieHoldTimer;
          r.wheelieHoldTimer += dt;
          if (prevHold < 2.0 && r.wheelieHoldTimer >= 2.0) {
            r.stamina = Math.min(1, r.stamina + 0.22);
            callbacks.onWheelieBonus();
          }
        } else {
          r.wheelieAngle += (0 - r.wheelieAngle) * 11.0 * dt;
          r.wheelieHoldTimer = 0;
        }

        // Fixie Skid (Brake + Steer)
        if (
          r.bikeType === 'fixie' &&
          input.brake &&
          Math.abs(input.steer) > 0.2 &&
          r.speed > 6.5 &&
          r.hopY <= 0.01
        ) {
          r.skidding = true;
          r.skidAngle += (input.steer * 0.28 - r.skidAngle) * 10 * dt;
          callbacks.onSkid();
        } else {
          r.skidding = false;
          r.skidAngle += (0 - r.skidAngle) * 10 * dt;
        }

        // Realistic lean-based lateral carving
        const speedTurnFactor = Math.min(1, r.speed / 10);
        const targetLean = input.steer * 0.4 * speedTurnFactor;
        r.lean += (targetLean - r.lean) * 7.5 * dt;
        r.steerAngle += (input.steer * 0.24 - r.steerAngle) * 10 * dt;

        if (Math.abs(input.steer) > 0.02) {
          const skidBoost = r.skidding ? 1.35 : 1.0;
          const targetLatVel = r.lean * 25 * steerMult * skidBoost * Math.min(1.25, r.speed / 11);
          r.latVel += (targetLatVel - r.latVel) * 7.0 * dt;
        } else {
          r.latVel *= Math.exp(-6.0 * dt);
        }

        if (r.slipTimer && r.slipTimer > 0) {
          const sNorm = THREE.MathUtils.clamp(r.slipTimer / 0.95, 0, 1);
          const slipEnv = Math.sin(sNorm * Math.PI);
          const dir = r.slipDir ?? 1;
          r.skidAngle = dir * Math.sin(sNorm * Math.PI * 2.1) * 0.34 * slipEnv;
          r.steerAngle = THREE.MathUtils.clamp(r.steerAngle + dir * 0.28 * slipEnv, -0.55, 0.55);
          r.latVel += dir * Math.sin(sNorm * Math.PI * 2.0) * 6.5 * dt;
          if (r.slipTimer > 0.25) callbacks.onSkid();
        }

        if (r.shortcutId >= 0) {
          const sc = track.shortcuts[r.shortcutId];
          r.shortcutLat += r.latVel * dt;
          const scMax = sc.halfWidth - 0.55;
          if (r.shortcutLat > scMax) {
            r.shortcutLat = scMax;
            r.latVel = Math.min(0, r.latVel);
            r.speed *= 0.992;
          } else if (r.shortcutLat < -scMax) {
            r.shortcutLat = -scMax;
            r.latVel = Math.max(0, r.latVel);
            r.speed *= 0.992;
          }
          r.surfaceY += (0.04 - r.surfaceY) * Math.min(1, 14 * dt);
        } else {
          const prevLat = r.lat;
          r.lat += r.latVel * dt;

          const streetLevel = this.tmpSample.pos.y < 1.5;
          const sidewalkMax = ROAD_HALF_WIDTH + 3.15;

          if (!streetLevel) {
            // Flyover guardrails keep rider safely on the bridge deck
            const flyMax = ROAD_HALF_WIDTH - 0.55;
            if (Math.abs(prevLat) > flyMax + 0.35 && r.isPlayer && !r.finished) {
              r.speed = Math.max(
                4.0,
                r.speed * scaleSpeedHit(0.62, CAREER_DIFFICULTY_CONFIG[this.difficulty].race.hazardPenaltyMult)
              );
              r.wobbleTimer = 0.45;
              callbacks.onHazardHit();
            }
            if (r.lat > flyMax) {
              r.lat = flyMax;
              r.latVel = Math.min(0, r.latVel);
              r.speed *= 0.992;
            } else if (r.lat < -flyMax) {
              r.lat = -flyMax;
              r.latVel = Math.max(0, r.latVel);
              r.speed *= 0.992;
            }
            r.surfaceY += (0 - r.surfaceY) * Math.min(1, 14 * dt);
          } else {
            // Street-level: Bunnyhop over curb onto trotoar (skip curb wall on shortcut mouths)!
            const onScMouth = track.isOnShortcutMouth(wrappedS);
            if (!onScMouth && Math.abs(prevLat) <= curbLat && Math.abs(r.lat) > curbLat) {
              if (r.hopY >= 0.14) {
                callbacks.onSidewalkHop();
              } else {
                r.lat = Math.sign(r.lat) * curbLat;
                r.latVel = 0;
                r.speed *= 0.992;
              }
            }
            if (!onScMouth && Math.abs(r.lat) > sidewalkMax) {
              r.lat = Math.sign(r.lat) * sidewalkMax;
              r.latVel = 0;
              r.speed *= 0.992;
            }
            const targetSurfY = !onScMouth && Math.abs(r.lat) > curbLat ? 0.22 : 0;
            r.surfaceY += (targetSurfY - r.surfaceY) * Math.min(1, 14 * dt);

            // Check Jalan Tikus shortcut entry on right side
            if (r.lat >= ROAD_HALF_WIDTH - 1.3 && r.speed > 4.0) {
              for (const sc of track.shortcuts) {
                let dEntry = wrappedS - sc.entryS;
                if (dEntry > track.length * 0.5) dEntry -= track.length;
                if (dEntry < -track.length * 0.5) dEntry += track.length;
                if (dEntry >= -1.2 && dEntry <= 4.5 && (input.steer >= -0.05 || dEntry >= 0)) {
                  r.shortcutId = sc.id;
                  r.shortcutS = Math.max(0, dEntry);
                  r.shortcutLat = 0;
                  this.stats.shortcutsUsed++;
                  callbacks.onShortcutEnter(sc.name);
                  break;
                }
              }
            }
          }
        }
      } else {
        // Skilled Criterium NPC AI: obstacle avoidance, boost-pad hunting, slipstream drafting & sprint attack
        const player = racers.find((x) => x.isPlayer)!;
        r.coasting = false;
        r.aiLaneTimer -= dt;

        let chosenLane = false;

        // Priority 1: Avoid road cones & traffic vehicles ahead (42m lookahead)
        for (const h of track.hazards) {
          let ds = h.s - wrappedS;
          if (ds < 0) ds += track.length;
          if (ds > 1.5 && ds < 42 && Math.abs(h.lat - r.lat) < 2.6) {
            chosenLane = true;
            const preferRight = r.id % 2 === 1 && h.lat < 3.5;
            r.targetLat = preferRight
              ? Math.min(7.2, h.lat + 3.6)
              : h.lat > -2
                ? Math.max(-7.2, h.lat - 3.6)
                : Math.min(7.2, h.lat + 3.6);
            break;
          }
        }
        if (!chosenLane) {
          for (const v of cityLife.vehicles) {
            let ds = v.s - wrappedS;
            if (ds < 0) ds += track.length;
            if (ds > 1.5 && ds < 42 && Math.abs(v.lat - r.lat) < v.halfWidth + 1.9) {
              chosenLane = true;
              r.targetLat = v.lat > -2 ? Math.max(-7.2, v.lat - 3.5) : Math.min(7.2, v.lat + 3.5);
              break;
            }
          }
        }

        // Priority 2: Maintain personal space around nearby cyclists so NPCs don't clump
        if (!chosenLane) {
          let crowdingRepel = 0;
          let crowded = false;
          for (const other of racers) {
            if (other.id === r.id) continue;
            const absDs = Math.abs(other.totalS - r.totalS);
            const dLat = r.lat - other.lat;
            if (absDs < 6.0 && Math.abs(dLat) < 2.4) {
              crowded = true;
              const side = Math.abs(dLat) > 0.15 ? Math.sign(dLat) : r.id % 2 === 0 ? -1 : 1;
              crowdingRepel += side * (2.6 - Math.abs(dLat));
            }
          }
          if (crowded) {
            chosenLane = true;
            r.targetLat = THREE.MathUtils.clamp(
              r.lat + THREE.MathUtils.clamp(crowdingRepel, -3.0, 3.0),
              -7.2,
              5.5
            );
          }
        }

        // Priority 3: Selective Boost Pads & local-lane Slipstream Drafting
        if (!chosenLane && r.aiSkill >= 0.85) {
          for (const pad of track.boostPads) {
            let ds = pad.s - wrappedS;
            if (ds < 0) ds += track.length;
            if (ds > 4 && ds < 46 && Math.abs(pad.lat - r.lat) < 4.5) {
              chosenLane = true;
              r.targetLat = pad.lat;
              break;
            }
          }
        }

        if (!chosenLane) {
          let aheadRider: RacerState | null = null;
          let minDs = 18;
          for (const other of racers) {
            if (other.id === r.id) continue;
            const ds = other.totalS - r.totalS;
            if (ds > 7.0 && ds < minDs && Math.abs(other.lat - r.lat) < 2.6) {
              minDs = ds;
              aheadRider = other;
            }
          }
          if (aheadRider) {
            chosenLane = true;
            if (minDs < 10 && r.stamina > 0.58) {
              const passRight = r.id % 2 === 1 && aheadRider.lat < 4.0;
              r.targetLat = passRight
                ? Math.min(6.5, aheadRider.lat + 2.6)
                : aheadRider.lat > -4.0
                  ? Math.max(-7.2, aheadRider.lat - 2.6)
                  : Math.min(6.5, aheadRider.lat + 2.6);
            } else {
              r.targetLat = THREE.MathUtils.clamp(aheadRider.lat, -7.2, 6.5);
            }
          }
        }

        if (!chosenLane && r.aiLaneTimer <= 0) {
          const npcSpec = NPC_ROSTER.find((n) => n.name === r.name);
          const baseLat = npcSpec ? npcSpec.prefLat : -4.0;
          r.aiLaneTimer = 2.0 + Math.random() * 2.2;
          r.targetLat = THREE.MathUtils.clamp(baseLat + (Math.random() - 0.5) * 2.4, -7.2, 5.2);
        }

        const latDiff = r.targetLat - r.lat;
        const steerDir = THREE.MathUtils.clamp(latDiff * 1.6, -1, 1);
        r.lat = THREE.MathUtils.clamp(
          r.lat + steerDir * 8.2 * dt,
          -ROAD_HALF_WIDTH + 1.15,
          ROAD_HALF_WIDTH - 1.15
        );
        r.lean += (steerDir * 0.28 - r.lean) * 9 * dt;
        r.steerAngle += (steerDir * 0.18 - r.steerAngle) * 9 * dt;

        // Skilled AI occasionally dives into Jalan Tikus shortcuts
        if (
          !r.finished &&
          r.shortcutId < 0 &&
          r.aiSkill > 0.7 &&
          r.lat > 5.0 &&
          r.speed > 9
        ) {
          for (const sc of track.shortcuts) {
            if (wrapTrackAbsDist(wrappedS, sc.entryS, track.length) < 4.5 && (r.id + Math.floor(r.totalS / track.length)) % 2 === 0) {
              r.shortcutId = sc.id;
              r.shortcutS = 0;
              r.shortcutLat = 0;
              break;
            }
          }
        }

        // NPC Bunnyhop over Polisi Tidur & close cone hazards
        if (!r.finished && r.hopY <= 0.01 && r.hopCooldown <= 0 && r.speed > 6.5 && r.stamina > 0.16) {
          let wantsHop = false;
          for (const b of track.speedBumps) {
            let ds = b.s - wrappedS;
            if (ds < 0) ds += track.length;
            if (ds > 2.2 && ds < 6.8 && r.aiSkill >= 0.7) {
              wantsHop = true;
              break;
            }
          }
          if (!wantsHop) {
            for (const h of track.hazards) {
              let ds = h.s - wrappedS;
              if (ds < 0) ds += track.length;
              if (ds > 1.8 && ds < 6.2 && Math.abs(h.lat - r.lat) < h.radius + 0.35) {
                wantsHop = true;
                break;
              }
            }
          }
          if (wantsHop) {
            r.hopVel =
              r.bikeType === 'seli'
                ? 7.1
                : r.bikeType === 'mtb'
                  ? 6.8
                  : r.bikeType === 'gravel'
                    ? 6.5
                    : 6.0;
            r.hopY = 0.02;
            r.stamina = Math.max(0, r.stamina - 0.05);
          }
        }

        const gapToPlayer = r.totalS - player.totalS;
        let elasticity = 0;
        if (!r.finished && !player.finished) {
          if (gapToPlayer > 60) elasticity = -1.2;
          else if (gapToPlayer < -65) elasticity = 1.65 * r.aiSkill;
        }

        // Smart Sprint Hysteresis (climbs, overtakes, duels, and final 450m kick)
        const distRemaining = totalRaceDist - r.totalS;
        const tacticalSprintTrigger =
          this.tmpSample.slope > 0.015 ||
          r.drafting ||
          Math.abs(gapToPlayer) < 20 ||
          distRemaining < 450;

        const sprintStartThresh = 0.52 + (r.id % 4) * 0.08;
        let wantsSprint = r.sprinting;
        if (r.finished) {
          wantsSprint = false;
        } else if (!wantsSprint && r.stamina > sprintStartThresh && tacticalSprintTrigger) {
          wantsSprint = true;
        } else if (wantsSprint && r.stamina < 0.14) {
          wantsSprint = false;
        }

        r.sprinting = wantsSprint;
        if (wantsSprint) {
          r.stamina = Math.max(0, r.stamina - 0.23 * dt);
        } else {
          const regen = r.drafting ? 0.34 : 0.15;
          r.stamina = Math.min(1, r.stamina + regen * dt);
        }

        if (!r.finished) {
          const raceDiff = CAREER_DIFFICULTY_CONFIG[this.difficulty].race;
          r.aiPaceTimer = (r.aiPaceTimer ?? 0) - dt;
          if (r.aiPaceTimer <= 0) {
            r.aiPaceTimer = 4.5 + Math.random() * 5.5;
            r.aiPaceTarget = THREE.MathUtils.clamp(
              r.aiBasePace + (Math.random() - 0.5) * 2.2,
              raceDiff.paceMin,
              raceDiff.paceMax
            );
          }
          const paceTarget = r.aiPaceTarget ?? r.aiBasePace;
          r.aiBasePace = THREE.MathUtils.clamp(
            r.aiBasePace + (paceTarget - r.aiBasePace) * Math.min(1, 0.65 * dt),
            raceDiff.paceMin,
            raceDiff.paceMax
          );
        }

        const slopeEffect = -this.tmpSample.slope * (this.tmpSample.slope > 0 ? 28.0 : 24.0);
        const pers = r.aiPersonality ?? 'lurker';
        const climbBonus = pers === 'climber' && this.tmpSample.slope > 0.015 ? 1.6 : 0;
        const sprintBonus = (pers === 'sprinter' ? 2.2 : 1.2) + r.aiSkill * 1.4;
        let targetSpeed = r.finished
          ? 9.5
          : r.aiBasePace +
            elasticity +
            climbBonus +
            (wantsSprint ? sprintBonus : 0) +
            (r.drafting ? 0.85 : 0) +
            (r.boostTimer > 0 ? 3.8 : 0) +
            slopeEffect;
        targetSpeed = THREE.MathUtils.clamp(targetSpeed, 6, 25.5);
        r.speed += (targetSpeed - r.speed) * 2.4 * dt;
      }

      // Advance along circuit or Jalan Tikus shortcut (cap cadence rate so high speed never vibrates legs)
      if (r.shortcutId >= 0) {
        const sc = track.shortcuts[r.shortcutId];
        const lapBase = Math.floor(Math.max(0, r.totalS) / track.length) * track.length;
        r.shortcutS += r.speed * dt;
        const u = Math.min(1, r.shortcutS / sc.length);
        r.totalS = lapBase + sc.entryS + u * (sc.exitS - sc.entryS);
        if (r.shortcutS >= sc.length) {
          r.totalS = lapBase + sc.exitS;
          r.shortcutId = -1;
          r.shortcutS = 0;
          r.lat = Math.min(ROAD_HALF_WIDTH - 0.6, 8.2);
          r.boostTimer = Math.max(r.boostTimer, 0.85);
          if (r.isPlayer) callbacks.onShortcutExit(sc.name);
        }
      } else {
        r.totalS += r.speed * dt;
      }
      r.wheelAngle += (r.speed / (r.bikeType === 'seli' ? 0.27 : 0.42)) * dt;
      if (!r.coasting && r.speed > 0.3) {
        const cadenceMult = r.sprinting ? 1.2 : 0.95;
        const climbCadence = 1 - THREE.MathUtils.clamp(this.tmpSample.slope, 0, 0.14) * 2.0;
        const pedalRate = Math.min(11.5, Math.max(2.0, r.speed * 0.52 * cadenceMult * climbCadence));
        r.pedalPhase += pedalRate * dt;
      }

      // KOM Flyover (Lap 1) & Water Stations
      if (!this.komClaimed && r.totalS >= track.komS && r.totalS < track.length) {
        this.komClaimed = true;
        r.stamina = Math.min(1, r.stamina + 0.35);
        callbacks.onKomWin?.(r.name, r.isPlayer);
      }
      if (r.isPlayer && !r.finished && r.shortcutId < 0) {
        for (const ws of track.waterStations) {
          if (ws.cooldown <= 0 && wrapTrackAbsDist(wrappedS, ws.s, track.length) < 3.4 && r.lat < -ROAD_HALF_WIDTH + 2.6) {
            ws.cooldown = 14.0;
            r.stamina = Math.min(1, r.stamina + 0.45);
            callbacks.onWaterStation?.();
          }
        }
      }

      // Boost Pads check (main road only)
      if (r.shortcutId < 0) {
        for (const pad of track.boostPads) {
          if (
            wrapTrackAbsDist(wrappedS, pad.s, track.length) < pad.length * 0.5 &&
            Math.abs(r.lat - pad.lat) < pad.width * 0.5
          ) {
            if (r.boostTimer < 1.2) {
              r.boostTimer = 1.55;
              r.stamina = Math.min(1, r.stamina + 0.28);
              if (r.isPlayer) callbacks.onBoostPad();
            }
          }
        }
      }

      // Hazards, Polisi Tidur & Traffic Vehicles interaction for Player (main road only)
      if (r.isPlayer && !r.finished && r.shortcutId < 0) {
        if (Math.abs(r.lat) < ROAD_HALF_WIDTH - 0.2) {
          for (const b of track.speedBumps) {
            if (wrapTrackAbsDist(wrappedS, b.s, track.length) < b.length * 0.5 + 0.55 && b.hitCooldown <= 0) {
              b.hitCooldown = 2.0;
              if (r.hopY > 0.24) {
                r.stamina = Math.min(1, r.stamina + 0.18);
                r.boostTimer = Math.max(r.boostTimer, 0.65);
                callbacks.onSpeedBumpClear();
              } else {
                r.speed *= scaleSpeedHit(0.88, CAREER_DIFFICULTY_CONFIG[this.difficulty].race.hazardPenaltyMult);
                r.hopVel = Math.max(r.hopVel, 2.1);
                r.hopY = Math.max(r.hopY, 0.03);
                r.wobbleTimer = 0.28;
                callbacks.onSpeedBumpHit();
              }
            }
          }
        }
        for (const h of track.hazards) {
          let ds = Math.abs(wrappedS - h.s);
          if (ds > track.length * 0.5) ds = track.length - ds;
          const dLat = Math.abs(r.lat - h.lat);
          if (ds < 1.55 && dLat < h.radius && h.hitCooldown <= 0) {
            if (r.hopY > 0.62) {
              h.hitCooldown = 1.2;
              h.closeCallCooldown = 4.0;
              r.stamina = Math.min(1, r.stamina + 0.26);
              r.boostTimer = Math.max(r.boostTimer, 0.9);
              callbacks.onHopClear();
            } else {
              h.hitCooldown = 1.8;
              r.speed *= scaleSpeedHit(0.72, CAREER_DIFFICULTY_CONFIG[this.difficulty].race.hazardPenaltyMult);
              r.wobbleTimer = 0.55;
              callbacks.onHazardHit();
            }
          } else if (
            ds < 1.75 &&
            dLat >= h.radius &&
            dLat < h.radius + 1.4 &&
            r.speed > 13 &&
            h.hitCooldown <= 0 &&
            h.closeCallCooldown <= 0
          ) {
            h.closeCallCooldown = 4.0;
            r.stamina = Math.min(1, r.stamina + 0.24);
            this.stats.nearMisses++;
            callbacks.onCloseCall('cone');
          }
        }

        // Sidewalk solid obstacles & pedestrians when riding on trotoar
        const hazardMult = CAREER_DIFFICULTY_CONFIG[this.difficulty].race.hazardPenaltyMult;
        const onStreetSidewalk =
          this.tmpSample.pos.y < 1.5 && Math.abs(r.lat) > ROAD_HALF_WIDTH - 0.55;
        if (onStreetSidewalk) {
          for (const ob of track.sidewalkObstacles) {
            if (ob.cooldown > 0) continue;
            let ds = wrappedS - ob.s;
            if (ds > track.length * 0.5) ds -= track.length;
            if (ds < -track.length * 0.5) ds += track.length;
            if (Math.abs(ds) < ob.halfS + 0.55 && Math.abs(r.lat - ob.lat) < ob.halfLat + 0.32) {
              ob.cooldown = 1.2;
              r.speed = Math.max(3.5, r.speed * scaleSpeedHit(0.7, hazardMult));
              r.wobbleTimer = 0.45;
              const pushSign = r.lat >= ob.lat ? 1 : -1;
              r.lat = THREE.MathUtils.clamp(
                ob.lat + pushSign * (ob.halfLat + 0.45),
                -(ROAD_HALF_WIDTH + 3.15),
                ROAD_HALF_WIDTH + 3.15
              );
              callbacks.onHazardHit();
            }
          }
          for (const p of cityLife.pedestrians) {
            if (!p.group || !p.group.visible || p.knock.state !== 'none' || p.knock.cooldown > 0 || r.hopY >= 1.15) continue;
            let ds = wrappedS - p.s;
            if (ds > track.length * 0.5) ds -= track.length;
            if (ds < -track.length * 0.5) ds += track.length;
            if (Math.abs(ds) < 0.85 && Math.abs(r.lat - p.lat) < 0.65) {
              p.dodgeTimer = 1.6;
              r.speed = Math.max(3.5, r.speed * scaleSpeedHit(0.78, hazardMult));
              r.wobbleTimer = 0.35;
              const pushSign = r.lat >= p.lat ? 1 : -1;
              const kx = this.tmpSample.tangent.x - this.tmpSample.right.x * pushSign * 0.7;
              const kz = this.tmpSample.tangent.z - this.tmpSample.right.z * pushSign * 0.7;
              triggerNpcKnockdown(p.knock, kx, kz);
              r.lat = THREE.MathUtils.clamp(
                p.lat + pushSign * 0.72,
                -(ROAD_HALF_WIDTH + 3.15),
                ROAD_HALF_WIDTH + 3.15
              );
              callbacks.onHazardHit();
            }
          }
        }

        for (const v of cityLife.vehicles) {
          if (Math.abs(r.lat) > ROAD_HALF_WIDTH - 0.4 && r.surfaceY > 0.12) continue;
          const vehClearH = v.kind === 'car' ? 1.85 : 1.15;
          if (r.hopY > vehClearH) continue;
          let ds = wrappedS - v.s;
          if (ds > track.length * 0.5) ds -= track.length;
          if (ds < -track.length * 0.5) ds += track.length;
          const absDs = Math.abs(ds);
          const dLat = r.lat - v.lat;
          const absDLat = Math.abs(dLat);

          if (absDs < v.halfLength + 0.9 && absDLat < v.halfWidth + 0.28 && v.hitCooldown <= 0) {
            v.hitCooldown = 1.6;
            r.speed = Math.max(4.5, r.speed * scaleSpeedHit(0.7, hazardMult));
            r.wobbleTimer = 0.55;
            const pushDir = dLat >= 0 ? 1 : -1;
            const roadLimit = ROAD_HALF_WIDTH - 0.55;
            let pushOut = v.lat + pushDir * (v.halfWidth + 0.55);
            if (Math.abs(pushOut) > roadLimit) {
              pushOut = v.lat - pushDir * (v.halfWidth + 0.55);
            }
            r.lat = THREE.MathUtils.clamp(pushOut, -roadLimit, roadLimit);
            callbacks.onTrafficBump(v.kind);
          } else if (
            absDs < v.halfLength + 1.0 &&
            absDLat >= v.halfWidth + 0.28 &&
            absDLat < v.halfWidth + 1.55 &&
            r.speed > 12 &&
            v.hitCooldown <= 0 &&
            v.closeCallCooldown <= 0
          ) {
            v.closeCallCooldown = 4.5;
            r.stamina = Math.min(1, r.stamina + 0.22);
            this.stats.nearMisses++;
            callbacks.onCloseCall(v.variant === 'emak' ? 'emak' : v.kind);
          }
        }
      }

      if (!r.finished && r.totalS >= totalRaceDist) {
        r.finished = true;
        r.finishTime = this.raceTime;
      }
    }

    // Smooth bike-to-bike lateral separation so peloton maintains breathing room
    const roadEdgeLimit = ROAD_HALF_WIDTH - 0.55;
    for (let i = 0; i < racers.length; i++) {
      for (let j = i + 1; j < racers.length; j++) {
        const a = racers[i];
        const b = racers[j];
        if (a.shortcutId !== b.shortcutId) continue;
        if (Math.abs(a.hopY - b.hopY) > 0.5 || Math.abs(a.surfaceY - b.surfaceY) > 0.15) continue;
        if (a.shortcutId >= 0) {
          const sc = track.shortcuts[a.shortcutId];
          const ds = Math.abs(a.shortcutS - b.shortcutS);
          const dLat = a.shortcutLat - b.shortcutLat;
          if (ds < 2.6 && Math.abs(dLat) < 1.05) {
            const push = (1.05 - Math.abs(dLat)) * 0.5;
            const shift = Math.min(push, 4.8 * dt);
            const dir = dLat >= 0 ? 1 : -1;
            const scLim = sc.halfWidth - 0.55;
            a.shortcutLat = THREE.MathUtils.clamp(a.shortcutLat + dir * shift, -scLim, scLim);
            b.shortcutLat = THREE.MathUtils.clamp(b.shortcutLat - dir * shift, -scLim, scLim);
          }
          continue;
        }
        const sA = ((a.totalS % track.length) + track.length) % track.length;
        const sB = ((b.totalS % track.length) + track.length) % track.length;
        const ds = wrapTrackAbsDist(sA, sB, track.length);
        const dLat = a.lat - b.lat;
        if (ds < 2.6 && Math.abs(dLat) < 1.05) {
          const push = (1.05 - Math.abs(dLat)) * 0.5;
          const shift = Math.min(push, 4.8 * dt);
          const dir = dLat >= 0 ? 1 : -1;
          if (Math.abs(a.lat) <= roadEdgeLimit) {
            a.lat = THREE.MathUtils.clamp(a.lat + dir * shift, -roadEdgeLimit, roadEdgeLimit);
          }
          if (Math.abs(b.lat) <= roadEdgeLimit) {
            b.lat = THREE.MathUtils.clamp(b.lat - dir * shift, -roadEdgeLimit, roadEdgeLimit);
          }
        }
      }
    }

    // Compute live race rankings
    const sorted = [...racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalS - a.totalS;
    });
    sorted.forEach((r, idx) => {
      r.rank = idx + 1;
    });

    // Player events
    const player = racers.find((r) => r.isPlayer)!;
    if (player.rank < this.lastPlayerRank && player.totalS > 20) {
      callbacks.onOvertake(player.rank);
    }
    this.lastPlayerRank = player.rank;

    const currentLap = Math.min(this.totalLaps, Math.floor(Math.max(0, player.totalS) / track.length) + 1);
    if (currentLap > this.lastPlayerLap) {
      this.lastPlayerLap = currentLap;
      callbacks.onLap(currentLap);
      if (currentLap === this.totalLaps) {
        callbacks.onFinalLap?.();
      }
    }

    const district = track.getDistrict(Math.max(0, player.totalS));
    if (district.id !== this.lastDistrictId) {
      this.lastDistrictId = district.id;
      callbacks.onDistrictChange(district);
    }

    if (player.finished) {
      player.slipTimer = 0;
      player.wheelieAngle += (0 - player.wheelieAngle) * 8 * dt;
      player.skidAngle += (0 - player.skidAngle) * 8 * dt;
      player.skidding = false;
      if (player.rank <= 3) {
        player.celebrating = true;
      }
      if (!this.finishNotified) {
        this.finishNotified = true;
        this.stats.distanceKm = Math.max(0, player.totalS) / 1000;
        this.stats.avgSpeedKmh =
          player.finishTime > 0 ? (Math.max(0, player.totalS) / player.finishTime) * 3.6 : 0;
        callbacks.onFinish(player.rank, player.finishTime);
      }
    }
  }
}
