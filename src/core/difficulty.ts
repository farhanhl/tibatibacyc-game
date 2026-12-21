import { CareerDifficulty } from './types';

export const CAREER_DIFFICULTIES: readonly CareerDifficulty[] = ['easy', 'medium', 'high'];
export const CAREER_DIFFICULTY_STORAGE_KEY = 'tibatiba_career_difficulty_v1';

export interface DifficultyProfile {
  coinMult: number;
  race: {
    paceMin: number;
    paceMax: number;
    skillMin: number;
    skillMax: number;
    hazardPenaltyMult: number;
    staminaDrainMult: number;
  };
  downhill: {
    paceMin: number;
    paceMax: number;
    skillMin: number;
    skillMax: number;
    hitPenaltyMult: number;
    dragMult: number;
  };
  courier: {
    shiftDurationSec: number;
    timeBonusTier: readonly [number, number, number];
    damageMult: number;
    rivalSpeedMult: number;
  };
  coastal: {
    paceMin: number;
    paceMax: number;
    skillMin: number;
    skillMax: number;
    heavySurfaceDelta: number;
    hitPenaltyMult: number;
  };
  bikeToWork: {
    clockMinPerSec: number;
    neatnessPenaltyMult: number;
    puddleRadiusMult: number;
  };
  kopling: {
    shiftDurationSec: number;
    patrolSpeed: number;
    patrolAlertSec: number;
    patrolFine: number;
    brewSec: number;
    restockSec: number;
  };
}

export const CAREER_DIFFICULTY_CONFIG: Record<CareerDifficulty, DifficultyProfile> = {
  easy: {
    coinMult: 0.8,
    race: {
      paceMin: 13.2,
      paceMax: 15.8,
      skillMin: 0.55,
      skillMax: 0.78,
      hazardPenaltyMult: 0.75,
      staminaDrainMult: 0.85,
    },
    downhill: {
      paceMin: 13.4,
      paceMax: 15.6,
      skillMin: 0.58,
      skillMax: 0.80,
      hitPenaltyMult: 0.75,
      dragMult: 0.85,
    },
    courier: {
      shiftDurationSec: 105,
      timeBonusTier: [17, 22, 28],
      damageMult: 0.70,
      rivalSpeedMult: 0.82,
    },
    coastal: {
      paceMin: 14.4,
      paceMax: 16.8,
      skillMin: 0.58,
      skillMax: 0.80,
      heavySurfaceDelta: 0.04,
      hitPenaltyMult: 0.75,
    },
    bikeToWork: {
      clockMinPerSec: 0.31,
      neatnessPenaltyMult: 0.70,
      puddleRadiusMult: 0.85,
    },
    kopling: {
      shiftDurationSec: 195,
      patrolSpeed: 9.0,
      patrolAlertSec: 5.5,
      patrolFine: 20,
      brewSec: 1.05,
      restockSec: 1.4,
    },
  },
  medium: {
    coinMult: 1.0,
    race: {
      paceMin: 14.8,
      paceMax: 17.8,
      skillMin: 0.70,
      skillMax: 0.95,
      hazardPenaltyMult: 1.0,
      staminaDrainMult: 1.0,
    },
    downhill: {
      paceMin: 15.2,
      paceMax: 17.5,
      skillMin: 0.72,
      skillMax: 0.96,
      hitPenaltyMult: 1.0,
      dragMult: 1.0,
    },
    courier: {
      shiftDurationSec: 90,
      timeBonusTier: [14, 19, 25],
      damageMult: 1.0,
      rivalSpeedMult: 1.0,
    },
    coastal: {
      paceMin: 16.2,
      paceMax: 18.8,
      skillMin: 0.72,
      skillMax: 0.96,
      heavySurfaceDelta: 0.0,
      hitPenaltyMult: 1.0,
    },
    bikeToWork: {
      clockMinPerSec: 0.38,
      neatnessPenaltyMult: 1.0,
      puddleRadiusMult: 1.0,
    },
    kopling: {
      shiftDurationSec: 180,
      patrolSpeed: 11.5,
      patrolAlertSec: 4.0,
      patrolFine: 35,
      brewSec: 1.25,
      restockSec: 1.8,
    },
  },
  high: {
    coinMult: 1.4,
    race: {
      paceMin: 16.4,
      paceMax: 19.6,
      skillMin: 0.86,
      skillMax: 1.05,
      hazardPenaltyMult: 1.20,
      staminaDrainMult: 1.15,
    },
    downhill: {
      paceMin: 16.8,
      paceMax: 19.4,
      skillMin: 0.86,
      skillMax: 1.05,
      hitPenaltyMult: 1.25,
      dragMult: 1.15,
    },
    courier: {
      shiftDurationSec: 75,
      timeBonusTier: [11, 15, 20],
      damageMult: 1.35,
      rivalSpeedMult: 1.18,
    },
    coastal: {
      paceMin: 17.8,
      paceMax: 20.6,
      skillMin: 0.86,
      skillMax: 1.05,
      heavySurfaceDelta: -0.05,
      hitPenaltyMult: 1.25,
    },
    bikeToWork: {
      clockMinPerSec: 0.46,
      neatnessPenaltyMult: 1.30,
      puddleRadiusMult: 1.12,
    },
    kopling: {
      shiftDurationSec: 165,
      patrolSpeed: 14.2,
      patrolAlertSec: 2.7,
      patrolFine: 55,
      brewSec: 1.45,
      restockSec: 2.2,
    },
  },
};

export function loadCareerDifficulty(): CareerDifficulty {
  try {
    const raw = window.localStorage.getItem(CAREER_DIFFICULTY_STORAGE_KEY);
    if (raw === 'easy' || raw === 'medium' || raw === 'high') return raw;
  } catch {
    // ignore storage errors
  }
  return 'medium';
}

export function saveCareerDifficulty(diff: CareerDifficulty): void {
  try {
    window.localStorage.setItem(CAREER_DIFFICULTY_STORAGE_KEY, diff);
  } catch {
    // ignore storage errors
  }
}

export function getDifficultyCoinMult(diff?: CareerDifficulty): number {
  if (!diff) return 1.0;
  return CAREER_DIFFICULTY_CONFIG[diff]?.coinMult ?? 1.0;
}

/**
 * Scales a multiplicative speed retention factor (e.g. 0.75 = 25% slowdown)
 * by penaltyMult while keeping the resulting factor safely in [0.25, 0.98].
 */
export function scaleSpeedHit(baseFactor: number, penaltyMult: number): number {
  return Math.max(0.25, Math.min(0.98, 1 - (1 - baseFactor) * penaltyMult));
}
