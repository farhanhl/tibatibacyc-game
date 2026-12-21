import {
  addDoc,
  collection,
  deleteDoc,
  doc,
  DocumentSnapshot,
  getCountFromServer,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  startAfter,
  Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import { defaultSystemConfig, defaultUserStats } from '../core/auth';
import { auth, db } from '../core/firebase';
import { defaultProgression, sanitizeProgression } from '../core/progression';
import {
  AdminAuditAction,
  AdminAuditLogDoc,
  DailyMetricsDoc,
  LeaderboardEntryDoc,
  LeaderboardMode,
  MatchLogDoc,
  SystemConfigDoc,
  UserAccountDoc,
  UserRole,
} from '../core/types';

export interface AdminActor {
  uid: string;
  username: string;
}

export interface UserQueryOptions {
  searchPrefix: string;
  status: 'all' | 'active' | 'banned';
  role: 'all' | 'player' | 'super_admin';
  onlineOnly: boolean;
  sortBy: 'lastSeenAt' | 'createdAt' | 'coins' | 'totalMatches';
  cursor?: DocumentSnapshot | null;
  pageSize?: number;
}

export interface UserQueryResult {
  users: UserAccountDoc[];
  lastDoc: DocumentSnapshot | null;
  hasMore: boolean;
}

export async function writeAuditLog(
  actor: AdminActor,
  action: AdminAuditAction,
  targetUid: string | null,
  targetUsername: string | null,
  before: Record<string, unknown> | null,
  after: Record<string, unknown> | null,
  reason: string
): Promise<void> {
  const payload: AdminAuditLogDoc = {
    adminUid: actor.uid,
    adminUsername: actor.username,
    action,
    targetUid,
    targetUsername,
    before,
    after,
    reason: reason.trim(),
    createdAt: serverTimestamp(),
  };
  await addDoc(collection(db, 'admin_audit_logs'), payload);
}

export async function fetchOverviewSummary(days: 7 | 30): Promise<{
  totalUsers: number;
  metrics: DailyMetricsDoc[];
  sampleCoins: number;
  desktopCount: number;
  mobileCount: number;
}> {
  let totalUsers = 0;
  try {
    const countSnap = await getCountFromServer(collection(db, 'users'));
    totalUsers = countSnap.data().count;
  } catch {
    totalUsers = 0;
  }

  const metricsSnap = await getDocs(
    query(collection(db, 'daily_metrics'), orderBy('date', 'desc'), limit(days))
  );
  const metrics = metricsSnap.docs.map((d) => d.data() as DailyMetricsDoc).reverse();

  let sampleCoins = 0;
  let desktopCount = 0;
  let mobileCount = 0;
  try {
    const userSample = await getDocs(query(collection(db, 'users'), limit(150)));
    for (const d of userSample.docs) {
      const u = d.data() as Partial<UserAccountDoc>;
      sampleCoins += u.progression?.coins ?? 0;
      if (u.deviceType === 'mobile') mobileCount++;
      else desktopCount++;
    }
  } catch {
    // ignore
  }

  return { totalUsers, metrics, sampleCoins, desktopCount, mobileCount };
}

export function subscribeLiveOnlineUsers(cb: (users: UserAccountDoc[]) => void): Unsubscribe {
  const q = query(collection(db, 'users'), where('isOnline', '==', true), limit(50));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => d.data() as UserAccountDoc);
      cb(rows);
    },
    () => cb([])
  );
}

export function subscribeLiveMatchLogs(cb: (logs: MatchLogDoc[]) => void): Unsubscribe {
  const q = query(collection(db, 'match_logs'), orderBy('createdAt', 'desc'), limit(25));
  return onSnapshot(
    q,
    (snap) => {
      const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as MatchLogDoc) }));
      cb(rows);
    },
    () => cb([])
  );
}

export async function queryUsers(opts: UserQueryOptions): Promise<UserQueryResult> {
  const pageSize = opts.pageSize ?? 20;
  const search = opts.searchPrefix.trim().toLowerCase();

  try {
    if (search) {
      const q = query(
        collection(db, 'users'),
        where('usernameLower', '>=', search),
        where('usernameLower', '<=', `${search}\uf8ff`),
        orderBy('usernameLower', 'asc'),
        limit(pageSize + 1)
      );
      const snap = await getDocs(q);
      const docs = snap.docs;
      const hasMore = docs.length > pageSize;
      const sliced = hasMore ? docs.slice(0, pageSize) : docs;
      let users = sliced.map((d) => d.data() as UserAccountDoc);
      if (opts.status !== 'all') users = users.filter((u) => u.status === opts.status);
      if (opts.role !== 'all') users = users.filter((u) => u.role === opts.role);
      if (opts.onlineOnly) users = users.filter((u) => u.isOnline);
      return { users, lastDoc: sliced[sliced.length - 1] ?? null, hasMore };
    }

    const orderField = opts.sortBy === 'coins' ? 'progression.coins' : opts.sortBy;
    const constraints: Parameters<typeof query>[1][] = [];
    if (opts.status !== 'all') constraints.push(where('status', '==', opts.status));
    if (opts.role !== 'all') constraints.push(where('role', '==', opts.role));
    if (opts.onlineOnly) constraints.push(where('isOnline', '==', true));
    constraints.push(orderBy(orderField, 'desc'));
    if (opts.cursor) constraints.push(startAfter(opts.cursor));
    constraints.push(limit(pageSize + 1));

    const snap = await getDocs(query(collection(db, 'users'), ...constraints));
    const docs = snap.docs;
    const hasMore = docs.length > pageSize;
    const sliced = hasMore ? docs.slice(0, pageSize) : docs;
    return {
      users: sliced.map((d) => d.data() as UserAccountDoc),
      lastDoc: sliced[sliced.length - 1] ?? null,
      hasMore,
    };
  } catch {
    // Fallback if composite index is still building: fetch latest 100 and filter client-side
    const snap = await getDocs(query(collection(db, 'users'), orderBy('createdAt', 'desc'), limit(100)));
    let users = snap.docs.map((d) => d.data() as UserAccountDoc);
    if (search) users = users.filter((u) => u.usernameLower.startsWith(search));
    if (opts.status !== 'all') users = users.filter((u) => u.status === opts.status);
    if (opts.role !== 'all') users = users.filter((u) => u.role === opts.role);
    if (opts.onlineOnly) users = users.filter((u) => u.isOnline);
    return { users: users.slice(0, pageSize), lastDoc: null, hasMore: false };
  }
}

export async function fetchUserDetail(uid: string): Promise<{
  account: UserAccountDoc | null;
  recentMatches: MatchLogDoc[];
}> {
  const snap = await getDoc(doc(db, 'users', uid));
  const account = snap.exists() ? (snap.data() as UserAccountDoc) : null;
  let recentMatches: MatchLogDoc[] = [];
  try {
    const mSnap = await getDocs(
      query(
        collection(db, 'match_logs'),
        where('uid', '==', uid),
        orderBy('createdAt', 'desc'),
        limit(20)
      )
    );
    recentMatches = mSnap.docs.map((d) => ({ id: d.id, ...(d.data() as MatchLogDoc) }));
  } catch {
    recentMatches = [];
  }
  return { account, recentMatches };
}

export async function adminAdjustCoins(
  actor: AdminActor,
  target: UserAccountDoc,
  newCoins: number,
  reason: string
): Promise<void> {
  const clamped = Math.max(0, Math.min(10_000_000, Math.floor(newCoins)));
  const beforeCoins = target.progression?.coins ?? 0;
  await updateDoc(doc(db, 'users', target.uid), {
    'progression.coins': clamped,
  });
  await writeAuditLog(
    actor,
    'adjust_coins',
    target.uid,
    target.username,
    { coins: beforeCoins },
    { coins: clamped },
    reason
  );
}

export async function adminUpdateUnlocks(
  actor: AdminActor,
  target: UserAccountDoc,
  nextProgression: UserAccountDoc['progression'],
  reason: string
): Promise<void> {
  const sanitized = sanitizeProgression(nextProgression);
  await updateDoc(doc(db, 'users', target.uid), {
    progression: sanitized,
  });
  await writeAuditLog(
    actor,
    'update_unlocks',
    target.uid,
    target.username,
    { bikes: target.progression.unlockedBikes.length, cyclists: target.progression.unlockedCyclists.length },
    { bikes: sanitized.unlockedBikes.length, cyclists: sanitized.unlockedCyclists.length },
    reason
  );
}

export async function adminSetBanStatus(
  actor: AdminActor,
  target: UserAccountDoc,
  ban: boolean,
  reason: string
): Promise<void> {
  if (target.uid === actor.uid && ban) {
    throw new Error('Tidak dapat mem-ban akun sendiri.');
  }
  await updateDoc(doc(db, 'users', target.uid), {
    status: ban ? 'banned' : 'active',
    banReason: ban ? reason.trim() : null,
    bannedAt: ban ? serverTimestamp() : null,
    bannedBy: ban ? actor.uid : null,
    isOnline: ban ? false : target.isOnline,
  });
  await writeAuditLog(
    actor,
    ban ? 'ban_user' : 'unban_user',
    target.uid,
    target.username,
    { status: target.status },
    { status: ban ? 'banned' : 'active' },
    reason
  );
}

export async function adminResetProgression(
  actor: AdminActor,
  target: UserAccountDoc,
  reason: string
): Promise<void> {
  const def = defaultProgression();
  await updateDoc(doc(db, 'users', target.uid), {
    progression: def,
  });
  await writeAuditLog(
    actor,
    'reset_progression',
    target.uid,
    target.username,
    { coins: target.progression.coins },
    { coins: 0 },
    reason
  );
}

export async function adminResetStats(
  actor: AdminActor,
  target: UserAccountDoc,
  reason: string
): Promise<void> {
  const def = defaultUserStats();
  await updateDoc(doc(db, 'users', target.uid), {
    stats: def,
  });
  await writeAuditLog(
    actor,
    'reset_stats',
    target.uid,
    target.username,
    { bestTime: target.stats?.bestTime ?? null },
    { bestTime: null },
    reason
  );
}

export async function adminChangeRole(
  actor: AdminActor,
  target: UserAccountDoc,
  nextRole: UserRole,
  reason: string
): Promise<void> {
  if (target.uid === actor.uid && nextRole !== 'super_admin') {
    throw new Error('Tidak dapat menurunkan role akun sendiri.');
  }
  await updateDoc(doc(db, 'users', target.uid), {
    role: nextRole,
  });
  await writeAuditLog(
    actor,
    'change_role',
    target.uid,
    target.username,
    { role: target.role },
    { role: nextRole },
    reason
  );
}

export async function queryMatchLogs(opts: {
  mode: string;
  usernameFilter: string;
  suspiciousOnly: boolean;
}): Promise<MatchLogDoc[]> {
  let rows: MatchLogDoc[] = [];
  try {
    const q =
      opts.mode !== 'all'
        ? query(collection(db, 'match_logs'), where('mode', '==', opts.mode), orderBy('createdAt', 'desc'), limit(60))
        : query(collection(db, 'match_logs'), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as MatchLogDoc) }));
  } catch {
    const snap = await getDocs(query(collection(db, 'match_logs'), orderBy('createdAt', 'desc'), limit(60)));
    rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as MatchLogDoc) }));
    if (opts.mode !== 'all') rows = rows.filter((r) => r.mode === opts.mode);
  }
  const uname = opts.usernameFilter.trim().toLowerCase();
  if (uname) rows = rows.filter((r) => r.username.toLowerCase().includes(uname));
  if (opts.suspiciousOnly) rows = rows.filter((r) => Boolean(r.suspiciousFlag));
  return rows;
}

export async function adminDeleteMatchLog(
  actor: AdminActor,
  log: MatchLogDoc,
  reason: string
): Promise<void> {
  if (!log.id) return;
  await deleteDoc(doc(db, 'match_logs', log.id));
  await writeAuditLog(
    actor,
    'delete_match_log',
    log.uid,
    log.username,
    { matchId: log.id, mode: log.mode, finishTime: log.finishTime },
    null,
    reason
  );
}

export async function fetchAdminLeaderboard(mode: LeaderboardMode): Promise<LeaderboardEntryDoc[]> {
  const isScoreMode = mode === 'courier' || mode === 'kopling' || mode === 'bike_to_work';
  const q = query(
    collection(db, 'leaderboards', mode, 'entries'),
    orderBy(isScoreMode ? 'bestScore' : 'bestTime', isScoreMode ? 'desc' : 'asc'),
    limit(50)
  );
  const snap = await getDocs(q);
  return snap.docs.map((d) => d.data() as LeaderboardEntryDoc);
}

export async function adminDeleteLeaderboardEntry(
  actor: AdminActor,
  mode: LeaderboardMode,
  entry: LeaderboardEntryDoc,
  reason: string
): Promise<void> {
  await deleteDoc(doc(db, 'leaderboards', mode, 'entries', entry.uid));
  await writeAuditLog(
    actor,
    'delete_leaderboard_entry',
    entry.uid,
    entry.username,
    { mode, bestTime: entry.bestTime, bestScore: entry.bestScore },
    null,
    reason
  );
}

export async function fetchAdminSystemConfig(): Promise<SystemConfigDoc> {
  const snap = await getDoc(doc(db, 'system_config', 'global'));
  if (!snap.exists()) return defaultSystemConfig();
  const data = snap.data() as Partial<SystemConfigDoc>;
  const mult = data.coinMultiplier === 1.5 || data.coinMultiplier === 2 ? data.coinMultiplier : 1;
  return { ...defaultSystemConfig(), ...data, coinMultiplier: mult };
}

export async function adminUpdateSystemConfig(
  actor: AdminActor,
  before: SystemConfigDoc,
  next: SystemConfigDoc,
  reason: string
): Promise<void> {
  await setDoc(doc(db, 'system_config', 'global'), {
    ...next,
    updatedAt: serverTimestamp(),
    updatedBy: actor.uid,
  });
  await writeAuditLog(
    actor,
    'update_system_config',
    null,
    'system_config/global',
    {
      maintenanceMode: before.maintenanceMode,
      announcementActive: before.announcementActive,
      coinMultiplier: before.coinMultiplier,
      registrationOpen: before.registrationOpen,
    },
    {
      maintenanceMode: next.maintenanceMode,
      announcementActive: next.announcementActive,
      coinMultiplier: next.coinMultiplier,
      registrationOpen: next.registrationOpen,
    },
    reason
  );
}

export async function fetchAuditLogs(actionFilter: string): Promise<AdminAuditLogDoc[]> {
  try {
    const q =
      actionFilter !== 'all'
        ? query(
            collection(db, 'admin_audit_logs'),
            where('action', '==', actionFilter),
            orderBy('createdAt', 'desc'),
            limit(60)
          )
        : query(collection(db, 'admin_audit_logs'), orderBy('createdAt', 'desc'), limit(60));
    const snap = await getDocs(q);
    return snap.docs.map((d) => ({ id: d.id, ...(d.data() as AdminAuditLogDoc) }));
  } catch {
    const snap = await getDocs(query(collection(db, 'admin_audit_logs'), orderBy('createdAt', 'desc'), limit(60)));
    const rows = snap.docs.map((d) => ({ id: d.id, ...(d.data() as AdminAuditLogDoc) }));
    return actionFilter === 'all' ? rows : rows.filter((r) => r.action === actionFilter);
  }
}

export async function adminResetUserPassword(
  targetUid: string,
  newPassword: string,
  reason: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user) throw new Error('Sesi admin tidak aktif.');
  const token = await user.getIdToken();
  const res = await fetch('/api/admin/reset-password', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${token}`,
    },
    body: JSON.stringify({ targetUid, newPassword, reason }),
  });
  const data = (await res.json().catch(() => ({}))) as { error?: string };
  if (!res.ok) {
    throw new Error(data.error || 'Gagal mereset password.');
  }
}
