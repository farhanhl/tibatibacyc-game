import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  increment,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Unsubscribe,
  updateDoc,
} from 'firebase/firestore';
import { defaultSystemConfig, defaultUserStats, detectDeviceType, todayDateKey } from './auth';
import { getDifficultyCoinMult } from './difficulty';
import { db } from './firebase';
import {
  hydrateProgression,
  loadProgression,
  setProgressionSyncListener,
} from './progression';
import {
  ActivityMode,
  BikeType,
  CareerDifficulty,
  DownhillMedal,
  GameMode,
  Language,
  LeaderboardEntryDoc,
  LeaderboardMode,
  MatchLogDoc,
  SaveData,
  SystemConfigDoc,
  UserAccountDoc,
  UserStatsDoc,
} from './types';

export interface CloudSessionCallbacks {
  onForceBan: (reason: string | null) => void;
  onMaintenanceLock: (cfg: SystemConfigDoc) => void;
  onSystemConfigChange: (cfg: SystemConfigDoc) => void;
  onRemoteAccountUpdate: (account: UserAccountDoc) => void;
}

export interface MatchRecordInput {
  mode: GameMode;
  bike: BikeType;
  difficulty?: CareerDifficulty;
  rank: number | null;
  laps: number | null;
  finishTime: number | null;
  score: number | null;
  deliveries: number | null;
  medal: DownhillMedal;
  coinsEarned: number;
  distanceKm: number;
}

let activeAccount: UserAccountDoc | null = null;
let activeConfig: SystemConfigDoc = defaultSystemConfig();
let sessionCallbacks: CloudSessionCallbacks | null = null;
let unsubUser: Unsubscribe | null = null;
let unsubConfig: Unsubscribe | null = null;
let heartbeatTimer: number | null = null;
let debounceTimer: number | null = null;
let hasPendingProgressionWrite = false;
let currentActivityMode: ActivityMode = 'menu';
let lastHeartbeatMs = 0;

function pickSuspiciousFlag(input: MatchRecordInput): string | null {
  const maxExpectedCoins = Math.round(
    1200 * Math.max(1, activeConfig.coinMultiplier) * Math.max(1, getDifficultyCoinMult(input.difficulty))
  );
  if (input.coinsEarned > maxExpectedCoins) return 'coin_spike';
  if (input.finishTime !== null) {
    if (input.mode === 'race' && (input.laps ?? 2) >= 2 && input.finishTime < 45) {
      return 'impossible_time';
    }
    if (input.mode === 'downhill' && input.finishTime < 35) {
      return 'impossible_time';
    }
    if (input.mode === 'coastal_gravel' && input.finishTime < 45) {
      return 'impossible_time';
    }
  }
  return null;
}

function flushProgressionNow(): void {
  if (debounceTimer !== null) {
    window.clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  if (!activeAccount || !hasPendingProgressionWrite) return;
  hasPendingProgressionWrite = false;

  const prog = loadProgression();
  activeAccount.progression = { ...prog };
  void updateDoc(doc(db, 'users', activeAccount.uid), {
    progression: prog,
    lastSeenAt: serverTimestamp(),
  }).catch(() => {});
}

const handleVisibilityChange = (): void => {
  if (document.visibilityState === 'hidden') {
    flushProgressionNow();
  }
};

const handlePageHide = (): void => {
  flushProgressionNow();
  if (activeAccount) {
    void updateDoc(doc(db, 'users', activeAccount.uid), {
      isOnline: false,
      lastSeenAt: serverTimestamp(),
    }).catch(() => {});
  }
};

export function getActiveAccount(): UserAccountDoc | null {
  return activeAccount;
}

export function getSystemConfig(): SystemConfigDoc {
  return activeConfig;
}

export function getActiveCoinMultiplier(): 1 | 1.5 | 2 {
  return activeConfig.coinMultiplier ?? 1;
}

export function setCloudCurrentMode(mode: ActivityMode): void {
  currentActivityMode = mode;
  if (!activeAccount) return;
  activeAccount.currentMode = mode;
  void updateDoc(doc(db, 'users', activeAccount.uid), {
    currentMode: mode,
    lastSeenAt: serverTimestamp(),
    isOnline: true,
  }).catch(() => {});
}

export function flushCloudSave(): void {
  flushProgressionNow();
}

export function syncLanguagePreference(lang: Language): void {
  if (!activeAccount) return;
  activeAccount.preferredLang = lang;
  void updateDoc(doc(db, 'users', activeAccount.uid), {
    preferredLang: lang,
  }).catch(() => {});
}

export function startCloudSession(
  initialAccount: UserAccountDoc,
  callbacks: CloudSessionCallbacks
): void {
  stopCloudSession();
  activeAccount = initialAccount;
  sessionCallbacks = callbacks;
  lastHeartbeatMs = Date.now();

  hydrateProgression(initialAccount.progression);

  setProgressionSyncListener((immediate) => {
    if (!activeAccount) return;
    hasPendingProgressionWrite = true;
    if (immediate) {
      flushProgressionNow();
      return;
    }
    if (debounceTimer !== null) window.clearTimeout(debounceTimer);
    debounceTimer = window.setTimeout(() => {
      debounceTimer = null;
      flushProgressionNow();
    }, 1500);
  });

  unsubUser = onSnapshot(
    doc(db, 'users', initialAccount.uid),
    (snap) => {
      if (!snap.exists()) return;
      const next = snap.data() as Partial<UserAccountDoc>;
      if (next.status === 'banned') {
        const reason = next.banReason ?? null;
        stopCloudSession();
        callbacks.onForceBan(reason);
        return;
      }

      if (!activeAccount) return;
      const merged: UserAccountDoc = {
        ...activeAccount,
        ...(next as UserAccountDoc),
        stats: { ...defaultUserStats(), ...(next.stats ?? activeAccount.stats) },
        progression:
          !hasPendingProgressionWrite && next.progression
            ? hydrateProgression(next.progression)
            : activeAccount.progression,
      };
      activeAccount = merged;
      if (!hasPendingProgressionWrite) {
        callbacks.onRemoteAccountUpdate(merged);
      }
    },
    () => {
      // ignore transient offline snapshot errors
    }
  );

  unsubConfig = onSnapshot(
    doc(db, 'system_config', 'global'),
    (snap) => {
      const data = snap.exists() ? (snap.data() as Partial<SystemConfigDoc>) : {};
      const mult = data.coinMultiplier === 1.5 || data.coinMultiplier === 2 ? data.coinMultiplier : 1;
      activeConfig = { ...defaultSystemConfig(), ...data, coinMultiplier: mult };
      callbacks.onSystemConfigChange(activeConfig);
      if (activeConfig.maintenanceMode && activeAccount?.role !== 'super_admin') {
        callbacks.onMaintenanceLock(activeConfig);
      }
    },
    () => {
      // ignore transient errors
    }
  );

  heartbeatTimer = window.setInterval(() => {
    if (!activeAccount || document.visibilityState === 'hidden') {
      lastHeartbeatMs = Date.now();
      return;
    }
    const now = Date.now();
    const deltaSec = Math.min(120, Math.max(0, Math.round((now - lastHeartbeatMs) / 1000)));
    lastHeartbeatMs = now;
    void updateDoc(doc(db, 'users', activeAccount.uid), {
      lastSeenAt: serverTimestamp(),
      isOnline: true,
      currentMode: currentActivityMode,
      totalPlaySeconds: increment(deltaSec),
    }).catch(() => {});
  }, 60_000);

  document.addEventListener('visibilitychange', handleVisibilityChange);
  window.addEventListener('pagehide', handlePageHide);
}

export function stopCloudSession(): void {
  flushProgressionNow();
  setProgressionSyncListener(null);
  if (unsubUser) {
    unsubUser();
    unsubUser = null;
  }
  if (unsubConfig) {
    unsubConfig();
    unsubConfig = null;
  }
  if (heartbeatTimer !== null) {
    window.clearInterval(heartbeatTimer);
    heartbeatTimer = null;
  }
  if (debounceTimer !== null) {
    window.clearTimeout(debounceTimer);
    debounceTimer = null;
  }
  document.removeEventListener('visibilitychange', handleVisibilityChange);
  window.removeEventListener('pagehide', handlePageHide);
  activeAccount = null;
  sessionCallbacks = null;
  hasPendingProgressionWrite = false;
}

export function syncStatsToCloud(save: SaveData, extra?: { distanceKm?: number; coinsEarned?: number }): void {
  if (!activeAccount) return;
  const distDelta = Math.max(0, extra?.distanceKm ?? 0);
  const coinsDelta = Math.max(0, Math.round(extra?.coinsEarned ?? 0));

  const nextStats: UserStatsDoc = {
    ...defaultUserStats(),
    ...activeAccount.stats,
    ...save,
    totalDistanceKm: Number(((activeAccount.stats.totalDistanceKm ?? 0) + distDelta).toFixed(2)),
    totalCoinsEarned: (activeAccount.stats.totalCoinsEarned ?? 0) + coinsDelta,
  };
  activeAccount.stats = nextStats;

  void updateDoc(doc(db, 'users', activeAccount.uid), {
    stats: nextStats,
    lastSeenAt: serverTimestamp(),
  }).catch(() => {});
}

export async function recordMatchAndLeaderboard(input: MatchRecordInput): Promise<void> {
  if (!activeAccount) return;
  const account = activeAccount;
  const suspiciousFlag = pickSuspiciousFlag(input);

  const matchPayload: MatchLogDoc = {
    uid: account.uid,
    username: account.username,
    mode: input.mode,
    bike: input.bike,
    ...(input.difficulty ? { difficulty: input.difficulty } : {}),
    rank: input.rank,
    laps: input.laps,
    finishTime: input.finishTime !== null ? Number(input.finishTime.toFixed(2)) : null,
    score: input.score !== null ? Math.round(input.score) : null,
    deliveries: input.deliveries !== null ? Math.round(input.deliveries) : null,
    medal: input.medal,
    coinsEarned: Math.max(0, Math.round(input.coinsEarned)),
    distanceKm: Number(Math.max(0, input.distanceKm).toFixed(2)),
    deviceType: detectDeviceType(),
    suspiciousFlag,
    createdAt: serverTimestamp(),
  };

  void addDoc(collection(db, 'match_logs'), matchPayload).catch(() => {});

  const userUpdates: Record<string, unknown> = {
    totalMatches: increment(1),
    lastSeenAt: serverTimestamp(),
  };
  void updateDoc(doc(db, 'users', account.uid), userUpdates).catch(() => {});

  const dateKey = todayDateKey();
  void setDoc(
    doc(db, 'daily_metrics', dateKey),
    {
      date: dateKey,
      matchesPlayed: increment(1),
      [`matchesByMode.${input.mode}`]: increment(1),
      coinsEarned: increment(Math.max(0, Math.round(input.coinsEarned))),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  ).catch(() => {});

  if (input.mode === 'freeroam' || suspiciousFlag) return;

  const lbRef = doc(db, 'leaderboards', input.mode, 'entries', account.uid);
  try {
    const existingSnap = await getDoc(lbRef);
    const existing = existingSnap.exists() ? (existingSnap.data() as LeaderboardEntryDoc) : null;
    const isScoreMode =
      input.mode === 'courier' || input.mode === 'kopling' || input.mode === 'bike_to_work';

    let shouldUpdate = !existing;
    if (existing) {
      if (isScoreMode) {
        const nextScore = input.score ?? 0;
        const prevScore = existing.bestScore ?? 0;
        if (nextScore > prevScore) shouldUpdate = true;
      } else if (input.finishTime !== null) {
        if (existing.bestTime === null || input.finishTime < existing.bestTime) {
          shouldUpdate = true;
        }
      }
    }

    if (shouldUpdate) {
      const entry: LeaderboardEntryDoc = {
        uid: account.uid,
        username: account.username,
        bike: input.bike,
        bestTime: input.finishTime !== null ? Number(input.finishTime.toFixed(2)) : null,
        bestScore: input.score !== null ? Math.round(input.score) : null,
        bestDeliveries: input.deliveries !== null ? Math.round(input.deliveries) : null,
        medal: input.medal,
        updatedAt: serverTimestamp(),
      };
      await setDoc(lbRef, entry);
    }
  } catch {
    // ignore leaderboard write errors when offline
  }
}

export async function fetchLeaderboard(
  mode: LeaderboardMode,
  maxRows = 25
): Promise<LeaderboardEntryDoc[]> {
  const isScoreMode = mode === 'courier' || mode === 'kopling' || mode === 'bike_to_work';
  const orderField = isScoreMode ? 'bestScore' : 'bestTime';
  const orderDir = isScoreMode ? 'desc' : 'asc';
  const q = query(
    collection(db, 'leaderboards', mode, 'entries'),
    orderBy(orderField, orderDir),
    limit(maxRows)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as LeaderboardEntryDoc);
}

export function notifyRemoteConfigRefresh(): void {
  if (sessionCallbacks) {
    sessionCallbacks.onSystemConfigChange(activeConfig);
  }
}
