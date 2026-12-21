import * as THREE from 'three';
import { DownhillTrack, getDownhillMedal } from './downhillTrack';
import { t } from '../../core/i18n';
import { CAREER_DIFFICULTY_CONFIG, scaleSpeedHit } from '../../core/difficulty';
import { DownhillWorld } from './downhillWorld';
import { ALL_CYCLIST_IDS } from '../../assets/polyMollyAssets';
import { RaceInput } from '../race/race';
import { BikeType, CareerDifficulty, CyclistId, DownhillMedal, DownhillSample, RacerState } from '../../core/types';

export interface DownhillCallbacks {
  onHop: () => void;
  onLand: () => void;
  onCleanLanding: (airtimeSec: number) => void;
  onHardLanding: () => void;
  onSkid: () => void;
  onLogClear: () => void;
  onLogHit: () => void;
  onRockHit: () => void;
  onWildlifeDodge: (kind: 'pig' | 'dog' | 'chicken') => void;
  onWildlifeHit: (kind: 'pig' | 'dog' | 'chicken') => void;
  onPhotoSnap: () => void;
  onWaterSplash: (isMud: boolean) => void;
  onBell: () => void;
  onCheckpoint: (sectorIdx: number, splitSec: number, deltaSec: number | null) => void;
  onSectorChange: (sectorLabel: string) => void;
  onFlowCombo: (label: string, count: number) => void;
  onCliffRespawn: () => void;
  onOvertake: (newRank: number) => void;
  onFinish: (playerRank: number, finishTime: number, medal: DownhillMedal) => void;
  onWhipStart?: () => void;
  onWhipTrick?: () => void;
  onProLine?: () => void;
  onHardCrash?: () => void;
  onMudSplatter?: (intensity: number) => void;
}

// Medium (relaxed) randomized Downhill NPC base pace range: 15.20 - 17.50 m/s
export const DOWNHILL_NPC_PACE_MIN = 15.2;
export const DOWNHILL_NPC_PACE_MAX = 17.5;

const DOWNHILL_AI_ROSTER: Array<{
  name: string;
  jersey: string;
  accent: string;
  bikeType: BikeType;
  prefPro: boolean;
}> = [
  { name: 'Rendi', jersey: '#d97706', accent: '#fef3c7', bikeType: 'mtb', prefPro: true },
  { name: 'Bagas', jersey: '#059669', accent: '#d1fae5', bikeType: 'gravel', prefPro: true },
  { name: 'Tama', jersey: '#2563eb', accent: '#dbeafe', bikeType: 'mtb', prefPro: false },
  { name: 'Dito', jersey: '#7c3aed', accent: '#ede9fe', bikeType: 'fixie', prefPro: false },
  { name: 'Niko', jersey: '#ec4899', accent: '#fce7f3', bikeType: 'seli', prefPro: true },
];

export function createDownhillRacers(
  playerBike: BikeType = 'gravel',
  playerCyclist: CyclistId = 'cyclist-1',
  difficulty: CareerDifficulty = 'medium'
): RacerState[] {
  const racers: RacerState[] = [];
  const diffCfg = CAREER_DIFFICULTY_CONFIG[difficulty].downhill;
  const aiCount = DOWNHILL_AI_ROSTER.length;
  const paceStep = (diffCfg.paceMax - diffCfg.paceMin) / aiCount;
  const shuffledPaces = Array.from({ length: aiCount }, (_, i) => {
    const lo = diffCfg.paceMin + i * paceStep;
    return lo + Math.random() * paceStep;
  });
  for (let i = shuffledPaces.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffledPaces[i], shuffledPaces[j]] = [shuffledPaces[j], shuffledPaces[i]];
  }
  // 2x3 staggered start gate behind s = 2; player starts P4
  const slots: Array<{ isPlayer: boolean; aiIdx: number }> = [
    { isPlayer: false, aiIdx: 0 },
    { isPlayer: false, aiIdx: 1 },
    { isPlayer: false, aiIdx: 2 },
    { isPlayer: true, aiIdx: -1 },
    { isPlayer: false, aiIdx: 3 },
    { isPlayer: false, aiIdx: 4 },
  ];

  slots.forEach((slot, idx) => {
    const row = Math.floor(idx / 2);
    const col = idx % 2 === 0 ? -1.8 : 1.8;
    const startS = 10 - row * 3.5;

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
        aiBasePace: 16.5,
        aiLaneTimer: 0,
        aiSkill: 1,
        rank: idx + 1,
      });
    } else {
      const ai = DOWNHILL_AI_ROSTER[slot.aiIdx];
      const aiCyclist = ALL_CYCLIST_IDS[(slot.aiIdx + 2) % ALL_CYCLIST_IDS.length];
      const pace = shuffledPaces[slot.aiIdx];
      const paceNorm = (pace - diffCfg.paceMin) / (diffCfg.paceMax - diffCfg.paceMin);
      const skill = THREE.MathUtils.clamp(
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
        aiBasePace: pace,
        aiPaceTarget: pace,
        aiPaceTimer: 3 + Math.random() * 4,
        aiLaneTimer: 1 + idx * 0.35,
        aiSkill: skill,
        rank: idx + 1,
      });
    }
  });

  return racers;
}

const FIXED_DT = 1 / 120;

export class DownhillSimulation {
  raceTime = 0;
  secretTurbo = false;
  cameraShake = 0;
  currentWindSpeedKmh = 0;
  currentWindDir: -1 | 1 = 1;
  currentElevation = 300;
  currentSlope = -0.1;
  currentSurface: DownhillSample['surface'] = 'hardpack';
  flowCount = 0;
  flowLabel = '';
  flowTimer = 0;
  mudSplatterIntensity = 0;
  splitTimes: number[] = [];
  private difficulty: CareerDifficulty = 'medium';

  readonly stats = {
    distanceKm: 0,
    avgSpeedKmh: 0,
    maxSpeedKmh: 0,
    bunnyhops: 0,
    nearMisses: 0,
    shortcutsUsed: 0,
    photosTaken: 0,
    wheelieSeconds: 0,
    bikeType: 'gravel' as BikeType,
    elevationDropM: 300,
    totalAirtimeSec: 0,
    cleanLandings: 0,
    obstaclesCleared: 0,
    flowBest: 0,
    medal: null as DownhillMedal,
    difficulty: 'medium' as CareerDifficulty,
  };

  private lastPlayerRank = 4;
  private lastSectorId = 0;
  private nextCheckpointIdx = 0;
  private finishNotified = false;
  private playerAirtime = 0;
  private playerAirborne = false;
  private splashCooldown = 0;
  private dustCooldown = 0;
  private rootShakeCooldown = 0;
  private pillarHitCooldown = 0;
  private whipHoldSec = 0;
  private whipStarted = false;
  private whipDir: 1 | -1 = 1;
  private bestSplitsRef: number[] = [];

  private readonly tmpSample: DownhillSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
    bankAngle: 0,
    halfWidth: 4.4,
    surface: 'hardpack',
    curvature: 0,
    sectorId: 0,
    elevation: 300,
  };

  reset(
    playerBike: BikeType = 'gravel',
    bestSplits: number[] = [],
    difficulty: CareerDifficulty = 'medium'
  ): void {
    this.difficulty = difficulty;
    this.raceTime = 0;
    this.stats.difficulty = difficulty;
    this.secretTurbo = false;
    this.cameraShake = 0;
    this.currentWindSpeedKmh = 0;
    this.currentWindDir = 1;
    this.currentElevation = 300;
    this.currentSlope = -0.1;
    this.currentSurface = 'hardpack';
    this.flowCount = 0;
    this.flowLabel = '';
    this.flowTimer = 0;
    this.mudSplatterIntensity = 0;
    this.whipHoldSec = 0;
    this.whipStarted = false;
    this.whipDir = 1;
    this.splitTimes = [];
    this.bestSplitsRef = bestSplits;
    this.lastPlayerRank = 4;
    this.lastSectorId = 0;
    this.nextCheckpointIdx = 0;
    this.finishNotified = false;
    this.playerAirtime = 0;
    this.playerAirborne = false;
    this.splashCooldown = 0;
    this.dustCooldown = 0;
    this.rootShakeCooldown = 0;
    this.pillarHitCooldown = 0;

    this.stats.distanceKm = 0;
    this.stats.avgSpeedKmh = 0;
    this.stats.maxSpeedKmh = 0;
    this.stats.bunnyhops = 0;
    this.stats.nearMisses = 0;
    this.stats.shortcutsUsed = 0;
    this.stats.photosTaken = 0;
    this.stats.wheelieSeconds = 0;
    this.stats.bikeType = playerBike;
    this.stats.elevationDropM = 300;
    this.stats.totalAirtimeSec = 0;
    this.stats.cleanLandings = 0;
    this.stats.obstaclesCleared = 0;
    this.stats.flowBest = 0;
    this.stats.medal = null;
  }

  private addFlow(label: string, staminaGain: number, boostSec: number, player: RacerState, callbacks: DownhillCallbacks): void {
    this.flowCount++;
    this.flowTimer = 4.2;
    this.flowLabel = label;
    if (this.flowCount > this.stats.flowBest) this.stats.flowBest = this.flowCount;
    player.stamina = Math.min(1, player.stamina + staminaGain);
    if (boostSec > 0) player.boostTimer = Math.max(player.boostTimer, boostSec);
    if (this.flowCount >= 2) callbacks.onFlowCombo(label, this.flowCount);
  }

  step(
    racers: RacerState[],
    input: RaceInput,
    track: DownhillTrack,
    world: DownhillWorld,
    callbacks: DownhillCallbacks,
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
        world,
        callbacks,
        stepDt,
        isWet
      );
    }
  }

  private stepFixed(
    racers: RacerState[],
    input: RaceInput,
    track: DownhillTrack,
    world: DownhillWorld,
    callbacks: DownhillCallbacks,
    dt: number,
    isWet: boolean
  ): void {
    this.raceTime += dt;
    if (this.cameraShake > 0) this.cameraShake = Math.max(0, this.cameraShake - dt * 2.4);
    if (this.mudSplatterIntensity > 0) this.mudSplatterIntensity = Math.max(0, this.mudSplatterIntensity - dt * 0.42);
    if (this.splashCooldown > 0) this.splashCooldown = Math.max(0, this.splashCooldown - dt);
    if (this.dustCooldown > 0) this.dustCooldown = Math.max(0, this.dustCooldown - dt);
    if (this.rootShakeCooldown > 0) this.rootShakeCooldown = Math.max(0, this.rootShakeCooldown - dt);
    if (this.pillarHitCooldown > 0) this.pillarHitCooldown = Math.max(0, this.pillarHitCooldown - dt);

    // Tick trail wildlife & rolling boulders at fixed 120Hz rate
    for (const w of track.wildlife) {
      if (w.hitCooldown > 0) w.hitCooldown = Math.max(0, w.hitCooldown - dt);
      if (w.clearCooldown > 0) w.clearCooldown = Math.max(0, w.clearCooldown - dt);
      w.lat += w.dir * w.speed * dt;
      if (w.lat > 3.6) w.dir = -1;
      else if (w.lat < -3.6) w.dir = 1;
    }
    for (const fr of track.fallingRocks) {
      if (fr.cooldown > 0) fr.cooldown = Math.max(0, fr.cooldown - dt);
      if (fr.active) {
        fr.progress += dt * 0.85;
        fr.lat = fr.startLat + fr.dir * fr.progress * 10.5;
        if (fr.progress >= 1.15) {
          fr.active = false;
        }
      }
    }
    if (this.flowTimer > 0) {
      this.flowTimer = Math.max(0, this.flowTimer - dt);
      if (this.flowTimer === 0) {
        this.flowCount = 0;
        this.flowLabel = '';
      }
    }

    const player = racers.find((r) => r.isPlayer)!;

    for (const r of racers) {
      if (r.boostTimer > 0) r.boostTimer = Math.max(0, r.boostTimer - dt);
      if (r.wobbleTimer > 0) r.wobbleTimer = Math.max(0, r.wobbleTimer - dt);
      if (r.hopCooldown > 0) r.hopCooldown = Math.max(0, r.hopCooldown - dt);
      if (r.bellCooldown > 0) r.bellCooldown = Math.max(0, r.bellCooldown - dt);

      track.samplePose(r.totalS, r.lat, this.tmpSample);
      const prevS = r.totalS;
      const prevLat = r.lat;
      const prevGroundH = track.getRampHeight(prevS, prevLat);

      // Bunnyhop takeoff
      if (r.isPlayer && !r.finished && input.hop && r.hopY <= 0.02 && r.hopCooldown <= 0 && r.speed > 4.0) {
        const hopPower =
          r.bikeType === 'seli'
            ? 7.8
            : r.bikeType === 'mtb'
              ? 7.35
              : r.bikeType === 'gravel'
                ? 6.9
                : 6.35;
        r.hopVel = hopPower + (prevGroundH > 0.2 ? 1.4 : 0);
        r.hopY = 0.03;
        r.stamina = Math.max(0, r.stamina - 0.05);
        this.stats.bunnyhops++;
        this.playerAirborne = true;
        this.playerAirtime = 0;
        callbacks.onHop();
      }

      // Vertical jump & landing
      if (r.hopY > 0 || r.hopVel !== 0) {
        r.hopVel -= 18.5 * dt;
        r.hopY += r.hopVel * dt;
        const targetPitch = -THREE.MathUtils.clamp(r.hopVel * 0.052, -0.15, 0.34);
        r.hopPitch += (targetPitch - r.hopPitch) * 14 * dt;

        if (r.isPlayer && r.hopY > 0.05) {
          this.playerAirborne = true;
          this.playerAirtime += dt;
          this.stats.totalAirtimeSec += dt;

          if (r.hopY > 0.30 && input.wheelie) {
            if (!this.whipStarted) {
              this.whipStarted = true;
              this.whipDir = Math.abs(input.steer) > 0.15 ? (input.steer > 0 ? 1 : -1) : (this.whipDir === 1 ? -1 : 1);
              callbacks.onWhipStart?.();
            }
            this.whipHoldSec += dt;
            r.whipAngle = (r.whipAngle ?? 0) + (this.whipDir * 0.92 - (r.whipAngle ?? 0)) * 9 * dt;
          } else {
            r.whipAngle = (r.whipAngle ?? 0) + (0 - (r.whipAngle ?? 0)) * 10 * dt;
          }
        }

        if (r.hopY <= 0) {
          r.hopY = 0;
          r.hopVel = 0;
          r.hopCooldown = 0.22;
          if (r.isPlayer) {
            const residualWhip = Math.abs(r.whipAngle ?? 0);
            if (this.whipHoldSec >= 0.22 && residualWhip >= 0.38) {
              r.wobbleTimer = 0.7;
              r.speed *= scaleSpeedHit(0.78, CAREER_DIFFICULTY_CONFIG[this.difficulty].downhill.hitPenaltyMult);
              this.cameraShake = Math.max(this.cameraShake, 0.45);
              callbacks.onHardLanding();
            } else if (this.whipHoldSec >= 0.22 && residualWhip < 0.38) {
              this.stats.cleanLandings++;
              this.cameraShake = Math.max(this.cameraShake, 0.22);
              this.addFlow('WHIP', 0.25, 1.45, player, callbacks);
              callbacks.onWhipTrick?.();
            } else if (this.playerAirborne && this.playerAirtime >= 0.48) {
              const badSurf = this.tmpSample.surface === 'rock_garden' && r.bikeType !== 'mtb' && r.bikeType !== 'gravel';
              if (badSurf && r.wobbleTimer > 0) {
                this.cameraShake = Math.max(this.cameraShake, 0.45);
                callbacks.onHardLanding();
              } else {
                this.stats.cleanLandings++;
                this.cameraShake = Math.max(this.cameraShake, 0.22);
                this.addFlow('CLEAN LANDING', 0.12, 1.2, player, callbacks);
                callbacks.onCleanLanding(this.playerAirtime);
              }
            } else {
              callbacks.onLand();
            }
            world.spawnDust(this.tmpSample.pos, 0x9c7248, 5);
            this.playerAirborne = false;
            this.playerAirtime = 0;
            this.whipHoldSec = 0;
            this.whipStarted = false;
            r.whipAngle = 0;
          }
        }
      } else {
        r.hopPitch += (0 - r.hopPitch) * 16 * dt;
        if (r.isPlayer) {
          r.whipAngle = 0;
          this.whipHoldSec = 0;
          this.whipStarted = false;
        }
      }

      if (r.isPlayer && !r.finished) {
        if (input.bell && r.bellCooldown <= 0) {
          r.bellCooldown = 0.65;
          callbacks.onBell();
        }

        const wantsSprint = input.sprint && r.stamina > 0.03;
        r.sprinting = wantsSprint || this.secretTurbo;
        r.coasting =
          r.bikeType === 'fixie'
            ? false
            : !this.secretTurbo && !input.pedal && !wantsSprint && !input.brake && r.speed > 4.5;

        if (this.secretTurbo) {
          r.stamina = 1.0;
        } else if (wantsSprint) {
          r.stamina = Math.max(0, r.stamina - 0.24 * dt);
        } else {
          const regen = r.coasting ? 0.22 : 0.14;
          r.stamina = Math.min(1, r.stamina + regen * dt);
        }

        // Bike profiles tuned for Downhill
        const DOWNHILL_PROFILES: Record<
          BikeType,
          { pMult: number; cda: number; steer: number; rockPen: number; mudPen: number; top: number }
        > = {
          roadbike: { pMult: 1.0, cda: 0.0154, steer: 1.0, rockPen: 1.15, mudPen: 1.25, top: 29.8 },
          fixie: { pMult: 1.08, cda: 0.0172, steer: 1.10, rockPen: 0.88, mudPen: 0.90, top: 28.4 },
          seli: { pMult: 1.0, cda: 0.0185, steer: 1.26, rockPen: 0.92, mudPen: 0.95, top: 27.6 },
          gravel: { pMult: 1.04, cda: 0.0168, steer: 1.12, rockPen: 0.48, mudPen: 0.20, top: 28.8 },
          mtb: { pMult: 1.06, cda: 0.0178, steer: 1.15, rockPen: 0.35, mudPen: 0.25, top: 28.5 },
          commuter: { pMult: 1.02, cda: 0.0176, steer: 1.12, rockPen: 0.65, mudPen: 0.65, top: 27.4 },
          kopling: { pMult: 0.96, cda: 0.0195, steer: 1.08, rockPen: 0.85, mudPen: 0.88, top: 25.8 },
        };
        const prof = DOWNHILL_PROFILES[r.bikeType];

        const surf = this.tmpSample.surface;
        this.currentSurface = surf;
        this.currentElevation = this.tmpSample.elevation;
        this.currentSlope = this.tmpSample.slope;

        let rollRes = 0.28;
        let grip = 1.0;
        const dhDragMult = CAREER_DIFFICULTY_CONFIG[this.difficulty].downhill.dragMult;
        if (surf === 'loose_dirt') {
          rollRes = 0.48 * dhDragMult;
          grip = r.bikeType === 'mtb' || r.bikeType === 'gravel' ? 0.95 : 0.82;
        } else if (surf === 'mud') {
          rollRes = (0.38 + prof.mudPen * 1.45) * dhDragMult;
          grip = r.bikeType === 'mtb' || r.bikeType === 'gravel' ? 0.92 : 0.65;
          if (r.speed > 9 && r.hopY <= 0.05) {
            const intensity = Math.min(1, 0.45 + (r.speed - 9) * 0.04);
            this.mudSplatterIntensity = Math.max(this.mudSplatterIntensity, intensity);
            callbacks.onMudSplatter?.(intensity);
          }
          if (r.speed > 5 && this.splashCooldown <= 0) {
            this.splashCooldown = 1.3;
            callbacks.onWaterSplash(true);
          }
        } else if (surf === 'stream') {
          rollRes = 0.55 + prof.mudPen * 1.65;
          grip = 0.76;
          if (r.speed > 9 && r.hopY <= 0.05) {
            const intensity = Math.min(0.65, 0.25 + (r.speed - 9) * 0.03);
            this.mudSplatterIntensity = Math.max(this.mudSplatterIntensity, intensity);
            callbacks.onMudSplatter?.(intensity);
          }
          if (r.speed > 5 && this.splashCooldown <= 0) {
            this.splashCooldown = 1.3;
            callbacks.onWaterSplash(false);
          }
        } else if (surf === 'rock_garden') {
          rollRes = 0.44 + prof.rockPen * 0.95;
          grip = r.bikeType === 'mtb' || r.bikeType === 'gravel' ? 0.9 : 0.74;
          if (r.hopY <= 0.02 && r.speed > 10) {
            this.cameraShake = Math.max(this.cameraShake, 0.14 * prof.rockPen);
          }
        } else if (surf === 'wood_bridge') {
          rollRes = 0.3;
          grip = isWet ? 0.72 : 0.96;
        }
        if (isWet) {
          rollRes += 0.1;
          grip *= 0.84;
        }

        // Gravity pulls strongly down mountain slopes
        const basePower = this.secretTurbo
          ? 520
          : wantsSprint
            ? 152 * prof.pMult
            : input.pedal
              ? 80 * prof.pMult
              : 0;
        const driveForce = basePower > 0 ? basePower / Math.max(r.speed, 3.8) : 0;
        const cda = prof.cda * (wantsSprint ? 0.72 : 1.0); // Aero Tuck on sprint
        const dragForce = cda * r.speed * r.speed;
        const gradeForce = -9.81 * this.tmpSample.slope * 2.85;
        const boostForce = r.boostTimer > 0 ? 5.2 : 0;
        const brakeBase = r.bikeType === 'fixie' ? 8.2 : 12.2;
        const brakeForce = input.brake ? (isWet ? brakeBase * 0.75 : brakeBase) + (r.skidding ? 2.4 : 0) : 0;

        const netAccel =
          driveForce + boostForce + gradeForce - dragForce - (r.speed > 0.2 ? rollRes : 0) - brakeForce;
        const maxSpd = this.secretTurbo ? 45 : prof.top + (r.boostTimer > 0 ? 3.2 : 0);
        r.speed = THREE.MathUtils.clamp(r.speed + netAccel * dt, 0, maxSpd);
        this.stats.maxSpeedKmh = Math.max(this.stats.maxSpeedKmh, r.speed * 3.6);
        this.stats.bikeType = r.bikeType;

        // Skid (Brake + Steer on dirt)
        if (input.brake && Math.abs(input.steer) > 0.25 && r.speed > 8.5 && r.hopY <= 0.02) {
          r.skidding = true;
          r.skidAngle += (input.steer * 0.32 - r.skidAngle) * 12 * dt;
          if (this.dustCooldown <= 0) {
            this.dustCooldown = 0.08;
            world.spawnDust(this.tmpSample.pos, 0x9c7248, 2);
          }
          callbacks.onSkid();
        } else {
          r.skidding = false;
          r.skidAngle += (0 - r.skidAngle) * 10 * dt;
        }

        // Lateral steering + Banked Berm Assist + Centrifugal force (v^2 * curvature) + Crosswind
        const speedTurnFactor = Math.min(1, r.speed / 9);
        const targetLean = input.steer * 0.42 * speedTurnFactor;
        r.lean += (targetLean - r.lean) * 7.5 * dt;
        r.steerAngle += (input.steer * 0.25 - r.steerAngle) * 10 * dt;

        const skidSteerBoost = r.skidding ? 1.38 : 1.0;
        const steerLatAccel =
          Math.abs(input.steer) > 0.02
            ? r.lean * 22 * prof.steer * grip * skidSteerBoost * Math.min(1.25, r.speed / 10)
            : -r.latVel * 5.2;

        // Banked turn assists inward carving; centrifugal pushes outward at high speed
        const bankAssist = -Math.sin(this.tmpSample.bankAngle) * 9.81 * 0.72;
        const centrifugal = r.speed * r.speed * this.tmpSample.curvature * 0.55;
        const cw = track.getCrosswind(r.totalS, this.raceTime);
        this.currentWindSpeedKmh = cw.speedKmh;
        this.currentWindDir = cw.dir;
        const windForce = cw.active ? cw.force * (r.hopY > 0.08 ? 1.6 : 1.0) : 0;

        const targetLatVel =
          (Math.abs(input.steer) > 0.02 ? steerLatAccel : 0) + bankAssist + centrifugal + windForce;
        if (Math.abs(input.steer) > 0.02 || cw.active || Math.abs(centrifugal) > 0.4) {
          r.latVel += (targetLatVel - r.latVel) * 6.0 * dt;
        } else {
          r.latVel *= Math.exp(-5.5 * dt);
        }
        r.lat += r.latVel * dt;

        if ((surf === 'loose_dirt' || Math.abs(r.lean) > 0.28) && r.speed > 9 && r.hopY <= 0.02 && this.dustCooldown <= 0) {
          this.dustCooldown = 0.1;
          world.spawnDust(this.tmpSample.pos, 0xa67c52, 2);
        }

        // Wooden bridge curb clamp so tires don't clip through side curbs
        if (r.hopY < 0.22) {
          for (const br of track.woodBridges) {
            if (prevS >= br.sStart && prevS <= br.sEnd && Math.abs(prevLat - br.latCenter) <= br.halfWidth) {
              const limit = br.halfWidth - 0.26;
              const dBr = r.lat - br.latCenter;
              if (Math.abs(dBr) > limit) {
                r.lat = br.latCenter + Math.sign(dBr) * limit;
                r.latVel = 0;
                r.speed *= 0.994;
              }
              break;
            }
          }
        }

        // Obstacles: Fallen Logs, Pine Roots, Rocks, Falling Scree, Wildlife, Photographers
        for (const fl of track.fallenLogs) {
          if (fl.hitCooldown > 0) fl.hitCooldown = Math.max(0, fl.hitCooldown - dt);
          if (fl.clearCooldown > 0) fl.clearCooldown = Math.max(0, fl.clearCooldown - dt);
          if (Math.abs(r.totalS - fl.s) < 0.72 && Math.abs(r.lat - fl.lat) < fl.halfWidth) {
            if (r.hopY > 0.55 && fl.clearCooldown <= 0) {
              fl.clearCooldown = 2.0;
              this.stats.obstaclesCleared++;
              this.addFlow('LOG CLEAR', 0.14, 1.0, player, callbacks);
              callbacks.onLogClear();
            } else if (r.hopY <= 0.55 && fl.hitCooldown <= 0) {
              fl.hitCooldown = 1.6;
              r.speed *= scaleSpeedHit(0.75, CAREER_DIFFICULTY_CONFIG[this.difficulty].downhill.hitPenaltyMult);
              r.wobbleTimer = 0.5;
              this.cameraShake = Math.max(this.cameraShake, 0.35);
              callbacks.onLogHit();
            }
          }
        }

        // Solid Rock Arch & Start/Finish Gantry pillars
        const archS = track.length * 0.43;
        if (Math.abs(r.totalS - archS) < 2.2 && Math.abs(r.lat) > 3.55 && r.hopY < 4.0) {
          r.lat = Math.sign(r.lat) * 3.55;
          r.latVel = 0;
          if (this.pillarHitCooldown <= 0) {
            this.pillarHitCooldown = 0.75;
            r.speed *= scaleSpeedHit(0.62, CAREER_DIFFICULTY_CONFIG[this.difficulty].downhill.hitPenaltyMult);
            r.wobbleTimer = 0.5;
            this.cameraShake = Math.max(this.cameraShake, 0.38);
            callbacks.onRockHit();
          }
        }
        for (const gs of [6, track.length - 8]) {
          if (Math.abs(r.totalS - gs) < 1.2 && Math.abs(r.lat) > 5.2 && r.hopY < 4.5) {
            r.lat = Math.sign(r.lat) * 5.2;
            r.latVel = 0;
            if (this.pillarHitCooldown <= 0) {
              this.pillarHitCooldown = 0.75;
              r.speed *= 0.72;
              r.wobbleTimer = 0.4;
              this.cameraShake = Math.max(this.cameraShake, 0.25);
              callbacks.onRockHit();
            }
          }
        }

        for (const rt of track.pineRoots) {
          if (
            Math.abs(r.totalS - rt.s) < rt.length * 0.5 &&
            Math.abs(r.lat) < this.tmpSample.halfWidth * 0.85 &&
            r.hopY <= 0.05 &&
            r.speed > 8 &&
            this.rootShakeCooldown <= 0
          ) {
            this.rootShakeCooldown = 0.45;
            this.cameraShake = Math.max(this.cameraShake, 0.16);
            if (Math.abs(r.lean) > 0.18 && r.bikeType !== 'mtb' && r.bikeType !== 'gravel') {
              r.speed *= 0.94;
            }
          }
        }

        for (const rk of track.rocks) {
          if (rk.hitCooldown > 0) rk.hitCooldown = Math.max(0, rk.hitCooldown - dt);
          if (rk.hitCooldown <= 0 && Math.hypot(r.totalS - rk.s, r.lat - rk.lat) < rk.radius * 0.95 + 0.28) {
            if (r.hopY <= 0.56) {
              rk.hitCooldown = 1.6;
              if (r.speed > 18.5 && r.hopY < 0.48) {
                r.speed *= scaleSpeedHit(0.38, CAREER_DIFFICULTY_CONFIG[this.difficulty].downhill.hitPenaltyMult);
                r.wobbleTimer = 1.15;
                this.cameraShake = Math.max(this.cameraShake, 0.65);
                callbacks.onHardCrash?.();
              } else {
                const baseRockFactor = r.bikeType === 'mtb' ? 0.86 : 0.75;
                r.speed *= scaleSpeedHit(baseRockFactor, CAREER_DIFFICULTY_CONFIG[this.difficulty].downhill.hitPenaltyMult);
                r.wobbleTimer = 0.55;
                this.cameraShake = Math.max(this.cameraShake, 0.4);
                callbacks.onRockHit();
              }
            }
          }
        }

        for (const pg of track.proGates) {
          const dGate = r.lat - pg.lat;
          if (Math.abs(r.totalS - pg.s) < 0.85 && Math.abs(Math.abs(dGate) - pg.halfWidth) < 0.32 && r.hopY < 2.2) {
            const poleSign = dGate >= 0 ? 1 : -1;
            const insidePole = Math.abs(dGate) < pg.halfWidth;
            r.lat = pg.lat + poleSign * (insidePole ? pg.halfWidth - 0.36 : pg.halfWidth + 0.36);
            r.latVel = 0;
            if (this.pillarHitCooldown <= 0) {
              this.pillarHitCooldown = 0.6;
              r.speed *= 0.82;
              r.wobbleTimer = 0.4;
            }
          }
          if (!pg.cleared && Math.abs(r.totalS - pg.s) < 1.6 && Math.abs(r.lat - pg.lat) <= pg.halfWidth - 0.15 && r.speed > 12) {
            pg.cleared = true;
            this.addFlow('PRO LINE', 0.18, 1.2, player, callbacks);
            callbacks.onProLine?.();
          }
        }

        for (const fr of track.fallingRocks) {
          if (!fr.active && fr.cooldown <= 0 && fr.s - r.totalS > 12 && fr.s - r.totalS < 32) {
            fr.active = true;
            fr.progress = 0;
            fr.lat = fr.startLat;
            fr.cooldown = 8.0;
          }
          if (fr.active && Math.hypot(r.totalS - fr.s, r.lat - fr.lat) < 1.05 && r.hopY <= 1.15) {
            fr.active = false;
            r.speed *= scaleSpeedHit(0.74, CAREER_DIFFICULTY_CONFIG[this.difficulty].downhill.hitPenaltyMult);
            r.wobbleTimer = 0.55;
            this.cameraShake = Math.max(this.cameraShake, 0.42);
            callbacks.onRockHit();
          }
        }

        for (const w of track.wildlife) {
          const halfS = w.kind === 'chicken' ? 0.45 : w.kind === 'dog' ? 0.65 : 0.7;
          const halfL = w.kind === 'chicken' ? 0.4 : w.kind === 'dog' ? 0.6 : 0.65;
          if (w.hitCooldown <= 0 && Math.abs(r.totalS - w.s) < halfS && Math.abs(r.lat - w.lat) < halfL) {
            if (r.hopY > 0.48) {
              if (w.clearCooldown <= 0) {
                w.clearCooldown = 2.5;
                this.stats.obstaclesCleared++;
                this.addFlow('WILDLIFE DODGE', 0.14, 0.9, player, callbacks);
                callbacks.onWildlifeDodge(w.kind);
              }
            } else {
              w.hitCooldown = 2.0;
              r.speed *= scaleSpeedHit(0.7, CAREER_DIFFICULTY_CONFIG[this.difficulty].downhill.hitPenaltyMult);
              r.wobbleTimer = 0.5;
              this.cameraShake = Math.max(this.cameraShake, 0.35);
              callbacks.onWildlifeHit(w.kind);
            }
          } else if (
            w.hitCooldown <= 0 &&
            w.clearCooldown <= 0 &&
            Math.abs(r.totalS - w.s) < 1.4 &&
            Math.abs(r.lat - w.lat) >= halfL &&
            Math.abs(r.lat - w.lat) < 2.2 &&
            r.speed > 10
          ) {
            w.clearCooldown = 2.5;
            this.stats.nearMisses++;
            this.addFlow('WILDLIFE DODGE', 0.14, 0.7, player, callbacks);
            callbacks.onWildlifeDodge(w.kind);
          }
        }

        for (const ph of track.photographers) {
          if (ph.cooldown <= 0 && Math.abs(r.totalS - ph.s) < 6.0 && (r.speed > 13 || r.hopY > 0.15)) {
            ph.cooldown = 10.0;
            ph.flashTimer = 0.2;
            this.stats.photosTaken++;
            this.addFlow('TRAIL PHOTO', 0.16, 0.8, player, callbacks);
            callbacks.onPhotoSnap();
          }
        }

        // Left uphill mountain wall bounce vs Right cliff respawn
        const hw = this.tmpSample.halfWidth;
        if (r.lat < -(hw + 1.1)) {
          r.lat = -(hw + 1.1);
          r.latVel = Math.max(0, r.latVel * -0.35);
          r.speed *= 0.992;
        } else if (r.lat > hw + 2.4) {
          r.totalS = Math.max(5, r.totalS - 15);
          r.lat = 0;
          r.latVel = 0;
          r.speed = Math.min(r.speed, 6.0);
          r.hopY = 0;
          r.hopVel = 0;
          r.wobbleTimer = 0.5;
          callbacks.onCliffRespawn();
        } else {
          r.lat = THREE.MathUtils.clamp(r.lat, -(hw + 1.1), hw + 2.5);
        }
      } else {
        // Active Downhill AI Racers
        r.coasting = false;
        r.aiLaneTimer -= dt;
        const hw = this.tmpSample.halfWidth;

        let chosenLane = false;
        // Avoid rocks & fallen logs ahead
        for (const rk of track.rocks) {
          const ds = rk.s - r.totalS;
          if (ds > 2 && ds < 22 && Math.abs(rk.lat - r.lat) < rk.radius + 1.0) {
            chosenLane = true;
            r.targetLat = rk.lat > 0 ? Math.max(-hw + 0.8, rk.lat - 2.2) : Math.min(hw - 0.8, rk.lat + 2.2);
            break;
          }
        }
        if (!chosenLane) {
          for (const ramp of track.ramps) {
            const ds = ramp.s - r.totalS;
            if (ds > 2 && ds < 28 && r.aiSkill > 0.78) {
              chosenLane = true;
              r.targetLat = ramp.lat;
              break;
            }
          }
        }
        if (!chosenLane && r.aiLaneTimer <= 0) {
          r.aiLaneTimer = 1.6 + Math.random() * 2.0;
          r.targetLat = THREE.MathUtils.clamp((Math.random() - 0.5) * (hw * 1.4), -hw + 0.8, hw - 0.8);
        }

        const latDiff = r.targetLat - r.lat;
        const steerDir = THREE.MathUtils.clamp(latDiff * 1.5, -1, 1);
        r.lat = THREE.MathUtils.clamp(r.lat + steerDir * 6.5 * dt, -hw + 0.5, hw - 0.5);
        r.lean += (steerDir * 0.28 - r.lean) * 8 * dt;
        r.steerAngle += (steerDir * 0.18 - r.steerAngle) * 8 * dt;

        // AI hops fallen logs (ramp lip launch is handled seamlessly on ramp exit below)
        if (!r.finished && r.hopY <= 0.02 && r.hopCooldown <= 0 && r.speed > 7) {
          for (const fl of track.fallenLogs) {
            const ds = fl.s - r.totalS;
            if (ds > 0.5 && ds < 3.5 && Math.abs(r.lat - fl.lat) < fl.halfWidth) {
              r.hopVel = 6.2;
              r.hopY = 0.05;
              break;
            }
          }
        }

        if (!r.finished) {
          const dhDiff = CAREER_DIFFICULTY_CONFIG[this.difficulty].downhill;
          r.aiPaceTimer = (r.aiPaceTimer ?? 0) - dt;
          if (r.aiPaceTimer <= 0) {
            r.aiPaceTimer = 3.5 + Math.random() * 4.5;
            r.aiPaceTarget = THREE.MathUtils.clamp(
              r.aiBasePace + (Math.random() - 0.5) * 2.2,
              dhDiff.paceMin,
              dhDiff.paceMax
            );
          }
          const paceTarget = r.aiPaceTarget ?? r.aiBasePace;
          r.aiBasePace = THREE.MathUtils.clamp(
            r.aiBasePace + (paceTarget - r.aiBasePace) * Math.min(1, 0.7 * dt),
            dhDiff.paceMin,
            dhDiff.paceMax
          );
        }

        const gapToPlayer = r.totalS - player.totalS;
        const distRemaining = track.length - r.totalS;
        const tacticalSprintTrigger =
          Math.abs(this.tmpSample.curvature) < 0.012 ||
          this.tmpSample.slope < -0.11 ||
          Math.abs(gapToPlayer) < 25 ||
          distRemaining < 450;
        const sprintStartThresh = 0.50 + (r.id % 3) * 0.10;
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
          r.stamina = Math.max(0, r.stamina - 0.24 * dt);
        } else {
          r.stamina = Math.min(1, r.stamina + 0.15 * dt);
        }
        const sprintBonus = wantsSprint ? 1.1 + r.aiSkill * 0.95 : 0;

        const elasticity = !r.finished && !player.finished
          ? gapToPlayer > 50
            ? -1.5
            : gapToPlayer < -65
              ? 1.4 * r.aiSkill
              : 0
          : 0;
        const slopeBoost = -this.tmpSample.slope * 33;
        const hairpinSlow = Math.abs(this.tmpSample.curvature) > 0.022 ? -2.8 : 0;
        const targetSpd = r.finished
          ? 7.5
          : THREE.MathUtils.clamp(
              r.aiBasePace + elasticity + slopeBoost + hairpinSlow + sprintBonus + (r.boostTimer > 0 ? 2.4 : 0),
              9.5,
              26.8
            );
        r.speed += (targetSpd - r.speed) * 2.5 * dt;
      }

      // Advance along trail
      r.totalS = Math.min(track.length + 12, r.totalS + r.speed * dt);
      const currGroundH = track.getRampHeight(r.totalS, r.lat);
      if (prevGroundH > 0.04 && currGroundH === 0) {
        // Preserve altitude cleanly when exiting ramp lip or side (zero teleport drop)
        r.hopY += prevGroundH;
        for (const ramp of track.ramps) {
          if (
            prevS <= ramp.s + 0.2 &&
            r.totalS >= ramp.s - 0.5 &&
            Math.abs(prevLat - ramp.lat) <= ramp.halfWidth &&
            r.speed > 7.5 &&
            r.hopVel <= 0.5
          ) {
            r.hopVel = Math.max(ramp.launchVel * 0.72, r.speed * 0.28);
            if (r.isPlayer) {
              this.playerAirborne = true;
              this.playerAirtime = 0;
              this.stats.bunnyhops++;
              callbacks.onHop();
            } else {
              r.boostTimer = Math.max(r.boostTimer, 0.65);
            }
            break;
          }
        }
      }
      r.wheelAngle += (r.speed / (r.bikeType === 'seli' ? 0.27 : 0.42)) * dt;
      if (!r.coasting && r.speed > 0.3) {
        const cadenceMult = r.sprinting ? 1.2 : 0.95;
        const pedalRate = Math.min(11.5, Math.max(2.0, r.speed * 0.48 * cadenceMult));
        r.pedalPhase += pedalRate * dt;
      }

      if (!r.finished && r.totalS >= track.length) {
        r.finished = true;
        r.finishTime = this.raceTime;
      }
    }

    // Smooth bike-to-bike lateral separation (clamped safely away from cliff edges)
    for (let i = 0; i < racers.length; i++) {
      for (let j = i + 1; j < racers.length; j++) {
        const a = racers[i];
        const b = racers[j];
        if (Math.abs(a.hopY - b.hopY) > 0.5) continue;
        const ds = Math.abs(a.totalS - b.totalS);
        const dLat = a.lat - b.lat;
        if (ds < 2.2 && Math.abs(dLat) < 0.95) {
          const push = (0.95 - Math.abs(dLat)) * 0.5;
          const shift = Math.min(push, 4.2 * dt);
          const dir = dLat >= 0 ? 1 : -1;
          const hwA = track.getHalfWidthAt(a.totalS) - 0.55;
          const hwB = track.getHalfWidthAt(b.totalS) - 0.55;
          a.lat = THREE.MathUtils.clamp(a.lat + dir * shift, -hwA, hwA);
          b.lat = THREE.MathUtils.clamp(b.lat - dir * shift, -hwB, hwB);
        }
      }
    }

    // Live rankings
    const sorted = [...racers].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTime - b.finishTime;
      if (a.finished) return -1;
      if (b.finished) return 1;
      return b.totalS - a.totalS;
    });
    sorted.forEach((r, idx) => {
      r.rank = idx + 1;
    });

    if (player.rank < this.lastPlayerRank && player.totalS > 30) {
      callbacks.onOvertake(player.rank);
    }
    this.lastPlayerRank = player.rank;

    const sector = track.getSector(player.totalS);
    if (sector.id !== this.lastSectorId) {
      this.lastSectorId = sector.id;
      callbacks.onSectorChange(sector.label);
    }

    while (
      this.nextCheckpointIdx < track.checkpoints.length &&
      player.totalS >= track.checkpoints[this.nextCheckpointIdx]
    ) {
      const idx = this.nextCheckpointIdx;
      const splitSec = this.raceTime;
      this.splitTimes[idx] = splitSec;
      const bestSplit = this.bestSplitsRef[idx];
      const delta = bestSplit !== undefined ? splitSec - bestSplit : null;
      this.nextCheckpointIdx++;
      callbacks.onCheckpoint(idx + 1, splitSec, delta);
    }

    if (player.finished) {
      if (player.rank <= 3) player.celebrating = true;
      if (!this.finishNotified) {
        this.finishNotified = true;
        const medal = getDownhillMedal(player.finishTime);
        this.stats.distanceKm = track.length / 1000;
        this.stats.avgSpeedKmh = player.finishTime > 0 ? (track.length / player.finishTime) * 3.6 : 0;
        this.stats.medal = medal;
        callbacks.onFinish(player.rank, player.finishTime, medal);
      }
    }
  }
}
