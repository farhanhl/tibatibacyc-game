import * as THREE from 'three';
import { CoastalGravelTrack } from './coastalGravelTrack';
import { t } from '../../core/i18n';
import { wrapTrackAbsDist } from '../../core/collision';
import { CAREER_DIFFICULTY_CONFIG, scaleSpeedHit } from '../../core/difficulty';
import { ALL_CYCLIST_IDS } from '../../assets/polyMollyAssets';
import { RaceInput } from '../race/race';
import { BikeType, CareerDifficulty, CoastalSample, CoastalSurface, CyclistId, RacerState, RaceStats } from '../../core/types';

export interface CoastalCallbacks {
  onHop: () => void;
  onLand: () => void;
  onSkid: () => void;
  onLogClear: () => void;
  onLogHit: () => void;
  onWildlifeDodge: (kind: 'dog' | 'chicken' | 'pig') => void;
  onWildlifeHit: (kind: 'dog' | 'chicken' | 'pig') => void;
  onCrocNear: () => void;
  onPhotoSnap: () => void;
  onWaterSplash: () => void;
  onBell: () => void;
  onSectorChange: (labelKey: string) => void;
  onOvertake: (newRank: number) => void;
  onLapComplete: (newLap: number, totalLaps: number) => void;
  onFinish: (playerRank: number, finishTime: number) => void;
}

// Medium (relaxed) randomized Coastal Gravel NPC base pace range: 16.20 - 18.80 m/s
export const COASTAL_NPC_PACE_MIN = 16.2;
export const COASTAL_NPC_PACE_MAX = 18.8;

const COASTAL_AI_ROSTER: Array<{
  name: string;
  jersey: string;
  accent: string;
  bikeType: BikeType;
}> = [
  { name: 'Rendi', jersey: '#059669', accent: '#d1fae5', bikeType: 'gravel' },
  { name: 'Bagas', jersey: '#d97706', accent: '#fef3c7', bikeType: 'mtb' },
  { name: 'Tama', jersey: '#2563eb', accent: '#dbeafe', bikeType: 'gravel' },
  { name: 'Dito', jersey: '#7c3aed', accent: '#ede9fe', bikeType: 'roadbike' },
  { name: 'Niko', jersey: '#ec4899', accent: '#fce7f3', bikeType: 'seli' },
  { name: 'Bayu', jersey: '#0891b2', accent: '#cffafe', bikeType: 'fixie' },
  { name: 'Vina', jersey: '#e11d48', accent: '#ffe4e6', bikeType: 'gravel' },
];

const SURFACE_MULT: Record<BikeType, Record<CoastalSurface, number>> = {
  gravel: { asphalt: 0.95, wood_pier: 1.0, gravel: 1.06, sand: 1.02, mud_water: 0.96 },
  mtb: { asphalt: 0.90, wood_pier: 0.98, gravel: 1.0, sand: 0.98, mud_water: 1.02 },
  seli: { asphalt: 0.93, wood_pier: 1.0, gravel: 0.90, sand: 0.82, mud_water: 0.78 },
  fixie: { asphalt: 0.98, wood_pier: 0.98, gravel: 0.86, sand: 0.76, mud_water: 0.74 },
  roadbike: { asphalt: 1.05, wood_pier: 1.02, gravel: 0.84, sand: 0.72, mud_water: 0.68 },
  commuter: { asphalt: 0.96, wood_pier: 1.0, gravel: 0.94, sand: 0.86, mud_water: 0.82 },
  kopling: { asphalt: 0.90, wood_pier: 0.94, gravel: 0.88, sand: 0.78, mud_water: 0.74 },
};

export function createCoastalRacers(
  playerBike: BikeType = 'gravel',
  playerCyclist: CyclistId = 'cyclist-1',
  difficulty: CareerDifficulty = 'medium'
): RacerState[] {
  const racers: RacerState[] = [];
  const diffCfg = CAREER_DIFFICULTY_CONFIG[difficulty].coastal;
  const aiCount = COASTAL_AI_ROSTER.length;
  const paceStep = (diffCfg.paceMax - diffCfg.paceMin) / aiCount;
  const shuffledPaces = Array.from({ length: aiCount }, (_, i) => {
    const lo = diffCfg.paceMin + i * paceStep;
    return lo + Math.random() * paceStep;
  });
  for (let i = shuffledPaces.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledPaces[i], shuffledPaces[j]] = [shuffledPaces[j], shuffledPaces[i]];
  }
  const slots: Array<{ isPlayer: boolean; aiIdx: number }> = [
    { isPlayer: false, aiIdx: 0 },
    { isPlayer: false, aiIdx: 1 },
    { isPlayer: false, aiIdx: 2 },
    { isPlayer: false, aiIdx: 3 },
    { isPlayer: true, aiIdx: -1 },
    { isPlayer: false, aiIdx: 4 },
    { isPlayer: false, aiIdx: 5 },
    { isPlayer: false, aiIdx: 6 },
  ];

  slots.forEach((slot, idx) => {
    const row = Math.floor(idx / 2);
    const col = idx % 2 === 0 ? -1.8 : 1.8;
    const startS = -4 - row * 3.2;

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
        aiBasePace: 0,
        aiLaneTimer: 0,
        aiSkill: 1.0,
        draftMeter: 0,
        rank: idx + 1,
      });
    } else {
      const ai = COASTAL_AI_ROSTER[slot.aiIdx];
      const pool = ALL_CYCLIST_IDS.filter((id) => id !== playerCyclist);
      const aiCyclist = pool[slot.aiIdx % pool.length] ?? 'cyclist-2';
      const initialPace = shuffledPaces[slot.aiIdx];
      const paceNorm = (initialPace - diffCfg.paceMin) / (diffCfg.paceMax - diffCfg.paceMin);
      const initialSkill = THREE.MathUtils.clamp(
        THREE.MathUtils.lerp(diffCfg.skillMin, diffCfg.skillMax, paceNorm) + (Math.random() - 0.5) * 0.06,
        diffCfg.skillMin,
        diffCfg.skillMax
      );
      racers.push({
        id: idx,
        name: ai.name,
        isPlayer: false,
        bikeType: ai.bikeType,
        cyclistId: aiCyclist,
        jerseyColor: ai.jersey,
        accentColor: ai.accent,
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
        aiBasePace: initialPace,
        aiPaceTarget: initialPace,
        aiPaceTimer: 2.5 + Math.random() * 3.5,
        aiLaneTimer: 1.2 + Math.random() * 2.0,
        aiSkill: initialSkill,
        draftMeter: 0,
        rank: idx + 1,
      });
    }
  });

  return racers;
}

export class CoastalGravelSimulation {
  public raceTime = 0;
  public totalLaps = 2;
  public currentLap = 1;
  public currentSurface: CoastalSurface = 'wood_pier';
  public currentSectorId = 0;
  public currentWindDir = 1;
  public currentWindSpeedKmh = 8;
  public secretTurbo = false;
  private difficulty: CareerDifficulty = 'medium';
  public stats: RaceStats = {
    distanceKm: 0,
    avgSpeedKmh: 0,
    maxSpeedKmh: 0,
    bunnyhops: 0,
    nearMisses: 0,
    shortcutsUsed: 0,
    photosTaken: 0,
    wheelieSeconds: 0,
    bikeType: 'gravel',
  };

  private lastPlayerRank = 5;
  private lastPlayerLap = 1;
  private photoCooldown = 0;
  private splashCooldown = 0;
  private crocCooldown = 0;
  private crocHitCooldown = 0;
  private speedSum = 0;
  private speedSamples = 0;

  private readonly tmpSample: CoastalSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
    halfWidth: 4.6,
    surface: 'wood_pier',
    sectorId: 0,
    bankAngle: 0,
    elevation: 0,
  };

  public setTotalLaps(laps: number): void {
    this.totalLaps = laps === 3 ? 3 : 2;
  }

  public reset(racers: RacerState[], playerBike: BikeType, difficulty: CareerDifficulty = 'medium'): void {
    this.difficulty = difficulty;
    this.secretTurbo = false;
    this.raceTime = 0;
    this.currentLap = 1;
    this.currentSurface = 'wood_pier';
    this.currentSectorId = 0;
    this.currentWindDir = 1;
    this.currentWindSpeedKmh = 8;
    this.lastPlayerRank = 5;
    this.lastPlayerLap = 1;
    this.photoCooldown = 0;
    this.splashCooldown = 0;
    this.crocCooldown = 0;
    this.crocHitCooldown = 0;
    this.speedSum = 0;
    this.speedSamples = 0;
    this.stats = {
      distanceKm: 0,
      avgSpeedKmh: 0,
      maxSpeedKmh: 0,
      bunnyhops: 0,
      nearMisses: 0,
      shortcutsUsed: 0,
      photosTaken: 0,
      wheelieSeconds: 0,
      bikeType: playerBike,
    };

    racers.forEach((r, idx) => {
      const row = Math.floor(idx / 2);
      const col = idx % 2 === 0 ? -1.8 : 1.8;
      r.totalS = -4 - row * 3.2;
      r.lat = col;
      r.latVel = 0;
      r.targetLat = col;
      r.speed = 0;
      r.lean = 0;
      r.steerAngle = 0;
      r.wheelieAngle = 0;
      r.stamina = 1.0;
      r.hopY = 0;
      r.hopVel = 0;
      r.hopCooldown = 0;
      r.bellCooldown = 0;
      r.sprinting = false;
      r.coasting = false;
      r.drafting = false;
      r.skidding = false;
      r.skidAngle = 0;
      r.boostTimer = 0;
      r.wobbleTimer = 0;
      r.finished = false;
      r.finishTime = 0;
      r.celebrating = false;
      r.draftMeter = 0;
      r.rank = idx + 1;
    });
  }

  public step(
    racers: RacerState[],
    input: RaceInput,
    track: CoastalGravelTrack,
    callbacks: CoastalCallbacks,
    dt: number,
    isWet = false
  ): void {
    const clampedDt = Math.min(dt, 0.05);
    const FIXED_DT = 1 / 120;
    const steps = Math.max(1, Math.min(6, Math.ceil(clampedDt / FIXED_DT)));
    const subDt = clampedDt / steps;
    for (let s = 0; s < steps; s++) {
      const subInput: RaceInput =
        s === 0 ? input : { ...input, hop: false, bell: false };
      this.stepFixed(racers, subInput, track, callbacks, subDt, isWet);
    }
  }

  private stepFixed(
    racers: RacerState[],
    input: RaceInput,
    track: CoastalGravelTrack,
    callbacks: CoastalCallbacks,
    dt: number,
    isWet: boolean
  ): void {
    this.raceTime += dt;
    if (this.photoCooldown > 0) this.photoCooldown = Math.max(0, this.photoCooldown - dt);
    if (this.splashCooldown > 0) this.splashCooldown = Math.max(0, this.splashCooldown - dt);
    if (this.crocCooldown > 0) this.crocCooldown = Math.max(0, this.crocCooldown - dt);
    if (this.crocHitCooldown > 0) this.crocHitCooldown = Math.max(0, this.crocHitCooldown - dt);

    // Update crossing wildlife
    for (const w of track.wildlife) {
      if (w.hitCooldown > 0) w.hitCooldown = Math.max(0, w.hitCooldown - dt);
      if (w.dodgeCooldown > 0) w.dodgeCooldown = Math.max(0, w.dodgeCooldown - dt);
      w.lat += w.dir * w.speed * dt;
      if (w.lat > 4.2) {
        w.lat = 4.2;
        w.dir = -1;
      } else if (w.lat < -4.2) {
        w.lat = -4.2;
        w.dir = 1;
      }
    }

    for (const log of track.driftwoodLogs) {
      if (log.hitCooldown > 0) log.hitCooldown = Math.max(0, log.hitCooldown - dt);
      if (log.clearCooldown > 0) log.clearCooldown = Math.max(0, log.clearCooldown - dt);
    }

    const totalRaceDist = track.length * this.totalLaps;
    const player = racers.find((x) => x.isPlayer);

    for (const r of racers) {
      if (r.boostTimer > 0) r.boostTimer = Math.max(0, r.boostTimer - dt);
      if (r.wobbleTimer > 0) r.wobbleTimer = Math.max(0, r.wobbleTimer - dt);
      if (r.hopCooldown > 0) r.hopCooldown = Math.max(0, r.hopCooldown - dt);
      if (r.bellCooldown > 0) r.bellCooldown = Math.max(0, r.bellCooldown - dt);

      const ws = track.wrapS(r.totalS);
      const sample = track.sampleAt(ws, this.tmpSample);
      const surface = track.getSurfaceAt(ws, r.lat);
      const coastalDiff = CAREER_DIFFICULTY_CONFIG[this.difficulty].coastal;
      const baseSurfMult = SURFACE_MULT[r.bikeType][surface];
      const surfMult =
        r.isPlayer && (surface === 'sand' || surface === 'mud_water')
          ? THREE.MathUtils.clamp(baseSurfMult + coastalDiff.heavySurfaceDelta, 0.55, 1.1)
          : baseSurfMult;
      const wind = track.getWindAt(ws);

      if (r.isPlayer) {
        this.currentSurface = surface;
        this.currentWindDir = wind.dir;
        this.currentWindSpeedKmh = wind.speedKmh;

        const sec = track.getSectorAt(ws);
        if (sec.id !== this.currentSectorId) {
          this.currentSectorId = sec.id;
          callbacks.onSectorChange(sec.labelKey);
        }

        if (surface === 'mud_water' && r.speed > 5 && this.splashCooldown <= 0) {
          this.splashCooldown = 1.8;
          callbacks.onWaterSplash();
        }

        if (this.crocCooldown <= 0) {
          for (const c of track.crocodiles) {
            if (wrapTrackAbsDist(ws, c.s, track.length) < 22) {
              this.crocCooldown = 6.0;
              callbacks.onCrocNear();
              break;
            }
          }
        }

        if (this.photoCooldown <= 0 && wrapTrackAbsDist(ws, track.photoS, track.length) < 10 && r.speed > 10) {
          this.photoCooldown = 12.0;
          this.stats.photosTaken++;
          r.stamina = Math.min(1, r.stamina + 0.15);
          callbacks.onPhotoSnap();
        }
      }

      if (r.isPlayer && !r.finished) {
        // Player controls & physics
        const wantsSprint = input.sprint && r.stamina > 0.05;
        r.sprinting = wantsSprint;
        if (wantsSprint) {
          r.stamina = Math.max(0, r.stamina - 0.16 * dt);
        } else {
          r.stamina = Math.min(1, r.stamina + (input.pedal ? 0.08 : 0.16) * dt);
        }
        r.coasting = !input.pedal && !wantsSprint;

        if (input.hop && r.hopY <= 0.01 && r.hopCooldown <= 0) {
          r.hopVel = r.bikeType === 'seli' ? 7.8 : r.bikeType === 'mtb' ? 7.4 : 6.9;
          r.hopCooldown = 0.45;
          this.stats.bunnyhops++;
          callbacks.onHop();
        }
        if (r.hopY > 0 || r.hopVel > 0) {
          r.hopY += r.hopVel * dt;
          r.hopVel -= 22.0 * dt;
          if (r.hopY <= 0) {
            r.hopY = 0;
            r.hopVel = 0;
            callbacks.onLand();
          }
        }

        if (input.wheelie && r.speed > 5 && r.hopY <= 0.02) {
          r.wheelieAngle = Math.min(0.42, r.wheelieAngle + 1.8 * dt);
          this.stats.wheelieSeconds += dt;
        } else {
          r.wheelieAngle = Math.max(0, r.wheelieAngle - 2.4 * dt);
        }

        if (input.bell && r.bellCooldown <= 0) {
          r.bellCooldown = 0.8;
          callbacks.onBell();
        }

        // Drafting check
        let draftingNow = false;
        for (const other of racers) {
          if (other.id === r.id) continue;
          const ds = other.totalS - r.totalS;
          if (ds > 1.5 && ds < 11.0 && Math.abs(other.lat - r.lat) < 1.35) {
            draftingNow = true;
            break;
          }
        }
        r.drafting = draftingNow;
        if (draftingNow) {
          r.draftMeter = Math.min(1, (r.draftMeter ?? 0) + 0.34 * dt);
          if ((r.draftMeter ?? 0) >= 1) {
            r.draftMeter = 0;
            r.boostTimer = Math.max(r.boostTimer, 1.5);
          }
        } else {
          r.draftMeter = Math.max(0, (r.draftMeter ?? 0) - 0.18 * dt);
        }

        const basePower = this.secretTurbo
          ? 520
          : (wantsSprint ? 240 : input.pedal ? 122 : 0) * surfMult * (0.78 + 0.22 * r.stamina);
        const driveForce = basePower > 0 ? basePower / Math.max(r.speed, 3.2) : 0;
        const boostForce = r.boostTimer > 0 ? 4.8 : 0;
        const gradeForce = -9.81 * sample.slope * (sample.slope > 0 ? 3.2 : 3.0);
        const wetRoll = isWet ? 0.12 : 0;
        const drag = 0.0155 * r.speed * r.speed + (0.34 + wetRoll) / surfMult;

        if (input.brake) {
          r.speed = Math.max(0, r.speed - (isWet ? 14 : 18) * dt);
        } else {
          r.speed = THREE.MathUtils.clamp(
            r.speed + (driveForce + boostForce + gradeForce - drag) * dt,
            0,
            this.secretTurbo ? 40 : 27.5 * surfMult + (r.boostTimer > 0 ? 3.0 : 0)
          );
        }

        const prevLat = r.lat;
        const wb = track.woodBridge;
        const prevOnBridge =
          ws >= wb.sStart && ws <= wb.sEnd && Math.abs(prevLat - wb.latCenter) <= wb.halfWidth;
        const steerResp = r.bikeType === 'seli' || r.bikeType === 'gravel' ? 8.2 : 7.0;
        const windPush = (wind.speedKmh / 45) * wind.dir * (r.hopY > 0.1 ? 2.2 : 0.85);
        r.latVel += (input.steer * steerResp - r.latVel * 4.5 + windPush) * dt;
        const minLat = -sample.halfWidth + 0.6;
        const maxLat = sample.halfWidth - 0.6;
        const nextLat = r.lat + r.latVel * dt;
        if (nextLat < minLat) {
          r.lat = minLat;
          r.latVel = Math.max(0, r.latVel);
        } else if (nextLat > maxLat) {
          r.lat = maxLat;
          r.latVel = Math.min(0, r.latVel);
        } else {
          r.lat = nextLat;
        }
        if (!prevOnBridge && ws > wb.sStart + 3.5 && ws < wb.sEnd - 3.5 && r.hopY < 0.35) {
          const leftSide = wb.latCenter - wb.halfWidth;
          if (prevLat < leftSide && r.lat >= leftSide - 0.25) {
            r.lat = leftSide - 0.35;
            r.latVel = Math.min(0, r.latVel);
            r.speed *= 0.992;
          }
        }
        r.lean += (input.steer * 0.34 - r.lean) * 8 * dt;
        r.steerAngle += (input.steer * 0.25 - r.steerAngle) * 10 * dt;

        // Hazards: Driftwood logs
        for (const log of track.driftwoodLogs) {
          const wrappedDs = wrapTrackAbsDist(ws, log.s, track.length);
          if (wrappedDs < 0.85 && Math.abs(r.lat - log.lat) < log.halfWidth) {
            if (r.hopY > 0.45) {
              if (log.clearCooldown <= 0) {
                log.clearCooldown = 2.0;
                r.boostTimer = Math.max(r.boostTimer, 1.0);
                callbacks.onLogClear();
              }
            } else if (log.hitCooldown <= 0) {
              log.hitCooldown = 2.0;
              r.speed *= scaleSpeedHit(0.75, coastalDiff.hitPenaltyMult);
              r.wobbleTimer = 0.5;
              callbacks.onLogHit();
            }
          }
        }

        // Hazards: Bank Crocodiles (snout/tail clipping near left bank)
        if (this.crocHitCooldown <= 0 && r.hopY < 0.45) {
          for (const c of track.crocodiles) {
            const wrappedDs = wrapTrackAbsDist(ws, c.s, track.length);
            if (wrappedDs < 1.5 && r.lat < -4.25) {
              this.crocHitCooldown = 2.2;
              r.speed *= scaleSpeedHit(0.72, coastalDiff.hitPenaltyMult);
              r.wobbleTimer = 0.55;
              r.lat = Math.min(sample.halfWidth - 0.6, r.lat + 0.65);
              callbacks.onCrocNear();
              break;
            }
          }
        }

        // Hazards: Wildlife (per-species hitbox & realistic hop clearance)
        for (const w of track.wildlife) {
          const ds = wrapTrackAbsDist(ws, w.s, track.length);
          const dl = Math.abs(r.lat - w.lat);
          const halfS = w.kind === 'chicken' ? 0.45 : w.kind === 'dog' ? 0.65 : 0.7;
          const halfL = w.kind === 'chicken' ? 0.4 : w.kind === 'dog' ? 0.6 : 0.65;
          if (ds < halfS && dl < halfL) {
            if (r.hopY > 0.48) {
              if (w.dodgeCooldown <= 0) {
                w.dodgeCooldown = 3.0;
                r.stamina = Math.min(1, r.stamina + 0.12);
                callbacks.onWildlifeDodge(w.kind);
              }
            } else if (w.hitCooldown <= 0) {
              w.hitCooldown = 2.5;
              r.speed *= scaleSpeedHit(0.75, coastalDiff.hitPenaltyMult);
              r.wobbleTimer = 0.5;
              callbacks.onWildlifeHit(w.kind);
            }
          }
        }

        this.stats.distanceKm += (r.speed * dt) / 1000;
        const kmh = r.speed * 3.6;
        if (kmh > this.stats.maxSpeedKmh) this.stats.maxSpeedKmh = kmh;
        this.speedSum += kmh;
        this.speedSamples++;
        this.stats.avgSpeedKmh = this.speedSum / Math.max(1, this.speedSamples);
      } else {
        // AI racers (Medium difficulty: dynamic pace drift, hazard dodging/hopping, drafting & tactical sprinting)
        if (!r.finished) {
          r.aiPaceTimer = (r.aiPaceTimer ?? 0) - dt;
          if (r.aiPaceTimer <= 0) {
            r.aiPaceTimer = 3.0 + Math.random() * 4.0;
            r.aiPaceTarget = THREE.MathUtils.clamp(
              r.aiBasePace + (Math.random() - 0.5) * 2.0,
              coastalDiff.paceMin,
              coastalDiff.paceMax
            );
          }
          const paceTarget = r.aiPaceTarget ?? r.aiBasePace;
          r.aiBasePace = THREE.MathUtils.clamp(
            r.aiBasePace + (paceTarget - r.aiBasePace) * Math.min(1, 0.75 * dt),
            coastalDiff.paceMin,
            coastalDiff.paceMax
          );
        }

        const hw = sample.halfWidth;
        let chosenLane = false;
        for (const w of track.wildlife) {
          let ds = w.s - ws;
          if (ds < -track.length * 0.5) ds += track.length;
          if (ds > 2 && ds < 16 && Math.abs(w.lat - r.lat) < 1.6) {
            chosenLane = true;
            r.targetLat = w.lat > 0 ? Math.max(-hw + 0.7, w.lat - 2.0) : Math.min(hw - 0.7, w.lat + 2.0);
            break;
          }
        }
        r.aiLaneTimer -= dt;
        if (!chosenLane && r.aiLaneTimer <= 0) {
          r.aiLaneTimer = 1.6 + Math.random() * 2.4;
          r.targetLat = THREE.MathUtils.clamp((Math.random() - 0.5) * hw * 1.4, -hw + 0.7, hw - 0.7);
        }
        const latDiff = r.targetLat - r.lat;
        const steerDir = THREE.MathUtils.clamp(latDiff * 1.4, -1, 1);
        r.lat = THREE.MathUtils.clamp(r.lat + (r.targetLat - r.lat) * 2.4 * dt, -hw + 0.6, hw - 0.6);
        r.lean += (steerDir * 0.26 - r.lean) * 8 * dt;
        r.steerAngle += (steerDir * 0.18 - r.steerAngle) * 8 * dt;

        // Hop driftwood logs ahead
        if (!r.finished && r.hopY <= 0.01 && r.hopCooldown <= 0 && r.speed > 7) {
          for (const log of track.driftwoodLogs) {
            let ds = log.s - ws;
            if (ds < -track.length * 0.5) ds += track.length;
            if (ds > 1.2 && ds < 4.5 && Math.abs(log.lat - r.lat) < log.halfWidth) {
              r.hopVel = 6.8;
              r.hopY = 0.04;
              r.hopCooldown = 0.6;
              r.boostTimer = Math.max(r.boostTimer, 0.55);
              break;
            }
          }
        }
        if (r.hopY > 0 || r.hopVel > 0) {
          r.hopY += r.hopVel * dt;
          r.hopVel -= 22.0 * dt;
          if (r.hopY <= 0) {
            r.hopY = 0;
            r.hopVel = 0;
          }
        }

        // AI drafting check
        let aiDrafting = false;
        for (const other of racers) {
          if (other.id === r.id) continue;
          const ds = other.totalS - r.totalS;
          if (ds > 1.5 && ds < 11.0 && Math.abs(other.lat - r.lat) < 1.5) {
            aiDrafting = true;
            break;
          }
        }
        r.drafting = aiDrafting;

        // Tactical AI sprinting with stamina hysteresis
        const gapToPlayer = player ? r.totalS - player.totalS : 0;
        const distRemaining = totalRaceDist - r.totalS;
        const tacticalSprintTrigger =
          r.drafting ||
          Math.abs(gapToPlayer) < 22 ||
          distRemaining < 420 ||
          sample.slope > 0.012;
        const sprintStartThresh = 0.50 + (r.id % 4) * 0.08;
        let wantsSprint = r.sprinting;
        if (r.finished) {
          wantsSprint = false;
        } else if (!wantsSprint && r.stamina > sprintStartThresh && tacticalSprintTrigger) {
          wantsSprint = true;
        } else if (wantsSprint && r.stamina < 0.15) {
          wantsSprint = false;
        }
        r.sprinting = wantsSprint;
        if (wantsSprint) {
          r.stamina = Math.max(0, r.stamina - 0.21 * dt);
        } else {
          r.stamina = Math.min(1, r.stamina + (r.drafting ? 0.26 : 0.13) * dt);
        }
        const sprintBonus = wantsSprint ? 1.1 + r.aiSkill * 1.0 : 0;

        const elasticity = !r.finished && player && !player.finished
          ? gapToPlayer > 50
            ? -1.5
            : gapToPlayer < -65
              ? 1.45 * r.aiSkill
              : 0
          : 0;
        const aiSurfMult = Math.pow(surfMult, 0.72);
        const targetSpd = r.finished
          ? 6.5
          : THREE.MathUtils.clamp(
              r.aiBasePace * aiSurfMult * (1 - sample.slope * 1.4) +
                elasticity +
                sprintBonus +
                (r.drafting ? 0.65 : 0) +
                (r.boostTimer > 0 ? 2.2 : 0),
              7.5,
              24.5
            );
        r.speed += (targetSpd - r.speed) * 2.5 * dt;
        r.coasting = false;
      }

      r.totalS += r.speed * dt;
      r.wheelAngle += (r.speed / (r.bikeType === 'seli' ? 0.27 : 0.42)) * dt;
      if (!r.coasting && r.speed > 0.4) {
        r.pedalPhase += Math.min(11, Math.max(2, r.speed * 0.55)) * dt;
      }

      if (!r.finished && r.totalS >= totalRaceDist) {
        r.finished = true;
        r.finishTime = this.raceTime;
        r.celebrating = true;
      }
    }

    // Smooth bike-to-bike lateral separation
    for (let i = 0; i < racers.length; i++) {
      for (let j = i + 1; j < racers.length; j++) {
        const a = racers[i];
        const b = racers[j];
        if (Math.abs(a.hopY - b.hopY) > 0.5) continue;
        const ds = wrapTrackAbsDist(track.wrapS(a.totalS), track.wrapS(b.totalS), track.length);
        const dLat = a.lat - b.lat;
        if (ds < 2.2 && Math.abs(dLat) < 0.95) {
          const push = (0.95 - Math.abs(dLat)) * 0.5;
          const shift = Math.min(push, 4.2 * dt);
          const dir = dLat >= 0 ? 1 : -1;
          const hwA = track.getHalfWidthAt(track.wrapS(a.totalS)) - 0.6;
          const hwB = track.getHalfWidthAt(track.wrapS(b.totalS)) - 0.6;
          a.lat = THREE.MathUtils.clamp(a.lat + dir * shift, -hwA, hwA);
          b.lat = THREE.MathUtils.clamp(b.lat - dir * shift, -hwB, hwB);
        }
      }
    }

    // Rank update
    const sorted = [...racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalS - a.totalS;
    });
    sorted.forEach((r, idx) => {
      r.rank = idx + 1;
    });

    if (player) {
      if (player.rank < this.lastPlayerRank && this.raceTime > 2.5) {
        callbacks.onOvertake(player.rank);
      }
      this.lastPlayerRank = player.rank;

      const curLap = Math.min(this.totalLaps, Math.floor(Math.max(0, player.totalS) / track.length) + 1);
      this.currentLap = curLap;
      if (curLap > this.lastPlayerLap) {
        this.lastPlayerLap = curLap;
        callbacks.onLapComplete(curLap, this.totalLaps);
      }

      if (player.finished && player.finishTime === this.raceTime) {
        callbacks.onFinish(player.rank, player.finishTime);
      }
    }
  }
}
