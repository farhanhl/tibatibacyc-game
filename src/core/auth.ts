import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  getRedirectResult,
  GoogleAuthProvider,
  isSignInWithEmailLink,
  onAuthStateChanged,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  sendSignInLinkToEmail,
  signInWithEmailAndPassword,
  signInWithEmailLink,
  signInWithPopup,
  signInWithRedirect,
  signOut,
  updatePassword,
  User,
} from 'firebase/auth';
import {
  doc,
  getDoc,
  increment,
  runTransaction,
  serverTimestamp,
  setDoc,
  updateDoc,
} from 'firebase/firestore';
import { auth, db, INTERNAL_EMAIL_DOMAIN } from './firebase';
import {
  defaultProgression,
  ProgressionData,
  resetLocalProgressionCache,
  sanitizeProgression,
} from './progression';
import { Language, SaveData, SystemConfigDoc, UserAccountDoc, UserStatsDoc } from './types';

export const USERNAME_REGEX = /^[a-zA-Z0-9_]{3,16}$/;
export const RESERVED_USERNAMES = new Set([
  'admin',
  'superadmin',
  'super_admin',
  'root',
  'moderator',
  'mod',
  'system',
  'support',
  'staff',
  'tibatiba',
  'tibatibacyc',
  'official',
  'owner',
  'developer',
]);

const LOCAL_PROGRESSION_KEY = 'tibatiba_progress_v1';
const LOCAL_SAVE_KEY = 'tibatiba_cyc_save_v1';
const LOCAL_MIGRATED_KEY = 'tibatiba_migrated_v1';
const EMAIL_LINK_STORAGE_KEY = 'tibatiba_email_link_pending_v1';
const SIMPLE_EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type AuthFlowErrorCode =
  | 'username_format'
  | 'username_reserved'
  | 'username_taken'
  | 'pw_short'
  | 'pw_mismatch'
  | 'wrong_creds'
  | 'banned'
  | 'reg_closed'
  | 'maintenance'
  | 'not_admin'
  | 'old_pw_wrong'
  | 'email_invalid'
  | 'email_taken'
  | 'email_link_invalid'
  | 'email_needed'
  | 'google_cancelled'
  | 'provider_disabled'
  | 'permission_denied'
  | 'network'
  | 'unknown';

export class AuthFlowError extends Error {
  readonly code: AuthFlowErrorCode;
  readonly detail?: string;

  constructor(code: AuthFlowErrorCode, detail?: string) {
    super(detail || code);
    this.name = 'AuthFlowError';
    this.code = code;
    this.detail = detail;
  }
}

export function normalizeUsername(raw: string): string {
  return raw.trim().toLowerCase();
}

export function usernameToInternalEmail(usernameLower: string): string {
  return `${usernameLower}@${INTERNAL_EMAIL_DOMAIN}`;
}

export function validateUsername(raw: string): { username: string; usernameLower: string } {
  const username = raw.trim();
  if (!USERNAME_REGEX.test(username)) {
    throw new AuthFlowError('username_format');
  }
  const usernameLower = username.toLowerCase();
  if (RESERVED_USERNAMES.has(usernameLower)) {
    throw new AuthFlowError('username_reserved');
  }
  return { username, usernameLower };
}

export function detectDeviceType(): 'desktop' | 'mobile' {
  if (typeof window !== 'undefined' && window.matchMedia?.('(hover: none) and (pointer: coarse)').matches) {
    return 'mobile';
  }
  return 'desktop';
}

export function defaultSystemConfig(): SystemConfigDoc {
  return {
    maintenanceMode: false,
    maintenanceMessageEn: 'Tiba-Tiba Cycling is under maintenance. Try again in a few minutes.',
    maintenanceMessageId: 'Tiba-Tiba Cycling sedang dalam pemeliharaan. Silakan coba beberapa saat lagi.',
    announcementActive: false,
    announcementEn: '',
    announcementId: '',
    coinMultiplier: 1,
    registrationOpen: true,
  };
}

export function defaultUserStats(): UserStatsDoc {
  return {
    bestTime: null,
    bestRank: null,
    racesWon: 0,
    downhillBestTime: null,
    downhillBestSplits: [],
    downhillMedal: null,
    courierBestDeliveries: 0,
    courierBestScore: 0,
    courierMedal: null,
    gravelBestTime: null,
    gravelBestRank: null,
    gravelWins: 0,
    btwBestTime: null,
    btwBestScore: 0,
    btwMedal: null,
    koplingBestCups: 0,
    koplingBestRevenue: 0,
    koplingMedal: null,
    totalDistanceKm: 0,
    totalCoinsEarned: 0,
  };
}

export function todayDateKey(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export async function fetchSystemConfig(): Promise<SystemConfigDoc> {
  try {
    const snap = await getDoc(doc(db, 'system_config', 'global'));
    if (snap.exists()) {
      const data = snap.data() as Partial<SystemConfigDoc>;
      const mult = data.coinMultiplier === 1.5 || data.coinMultiplier === 2 ? data.coinMultiplier : 1;
      return {
        ...defaultSystemConfig(),
        ...data,
        coinMultiplier: mult,
      };
    }
  } catch {
    // fallback if offline or doc not yet created
  }
  return defaultSystemConfig();
}

export async function fetchUserAccount(uid: string): Promise<UserAccountDoc | null> {
  const snap = await getDoc(doc(db, 'users', uid));
  if (!snap.exists()) return null;
  const raw = snap.data() as Partial<UserAccountDoc>;
  return {
    ...(raw as UserAccountDoc),
    progression: sanitizeProgression(raw.progression),
    stats: { ...defaultUserStats(), ...(raw.stats ?? {}) },
  };
}

function readLocalMigrationData(): {
  migrated: boolean;
  progression: ProgressionData;
  stats: UserStatsDoc;
} {
  const stats = defaultUserStats();
  let progression = defaultProgression();
  let hasData = false;

  try {
    if (localStorage.getItem(LOCAL_MIGRATED_KEY) === '1') {
      return { migrated: false, progression, stats };
    }

    const rawProg = localStorage.getItem(LOCAL_PROGRESSION_KEY);
    if (rawProg) {
      const parsed = JSON.parse(rawProg) as Partial<ProgressionData>;
      progression = sanitizeProgression(parsed, 25_000);
      if (
        progression.coins > 0 ||
        progression.unlockedBikes.length > 1 ||
        progression.unlockedCyclists.length > 2 ||
        progression.unlockedLiveries.length > 1 ||
        progression.unlockedHelmets.length > 1 ||
        progression.unlockedHelmetColors.length > 1
      ) {
        hasData = true;
      }
    }

    const rawSave = localStorage.getItem(LOCAL_SAVE_KEY);
    if (rawSave) {
      const parsed = JSON.parse(rawSave) as Partial<SaveData>;
      if (typeof parsed.bestTime === 'number' && parsed.bestTime > 15) stats.bestTime = parsed.bestTime;
      if (typeof parsed.bestRank === 'number' && parsed.bestRank >= 1) stats.bestRank = parsed.bestRank;
      if (typeof parsed.racesWon === 'number' && parsed.racesWon >= 0) stats.racesWon = Math.min(9999, Math.floor(parsed.racesWon));
      if (typeof parsed.downhillBestTime === 'number' && parsed.downhillBestTime > 15) stats.downhillBestTime = parsed.downhillBestTime;
      if (Array.isArray(parsed.downhillBestSplits)) stats.downhillBestSplits = parsed.downhillBestSplits.filter((n) => typeof n === 'number');
      if (parsed.downhillMedal) stats.downhillMedal = parsed.downhillMedal;
      if (typeof parsed.courierBestDeliveries === 'number') stats.courierBestDeliveries = Math.max(0, Math.floor(parsed.courierBestDeliveries));
      if (typeof parsed.courierBestScore === 'number') stats.courierBestScore = Math.max(0, Math.floor(parsed.courierBestScore));
      if (parsed.courierMedal) stats.courierMedal = parsed.courierMedal;
      if (typeof parsed.gravelBestTime === 'number' && parsed.gravelBestTime > 15) stats.gravelBestTime = parsed.gravelBestTime;
      if (typeof parsed.gravelBestRank === 'number') stats.gravelBestRank = parsed.gravelBestRank;
      if (typeof parsed.gravelWins === 'number') stats.gravelWins = Math.max(0, Math.floor(parsed.gravelWins));
      if (typeof parsed.btwBestTime === 'number') stats.btwBestTime = parsed.btwBestTime;
      if (typeof parsed.btwBestScore === 'number') stats.btwBestScore = Math.max(0, Math.floor(parsed.btwBestScore));
      if (parsed.btwMedal) stats.btwMedal = parsed.btwMedal;
      if (typeof parsed.koplingBestCups === 'number') stats.koplingBestCups = Math.max(0, Math.floor(parsed.koplingBestCups));
      if (typeof parsed.koplingBestRevenue === 'number') stats.koplingBestRevenue = Math.max(0, Math.floor(parsed.koplingBestRevenue));
      if (parsed.koplingMedal) stats.koplingMedal = parsed.koplingMedal;
      if (
        stats.bestTime !== null ||
        stats.downhillBestTime !== null ||
        (stats.courierBestScore ?? 0) > 0 ||
        stats.gravelBestTime !== null
      ) {
        hasData = true;
      }
    }
  } catch {
    return { migrated: false, progression: defaultProgression(), stats: defaultUserStats() };
  }

  return { migrated: hasData, progression, stats };
}

function mapFirebaseError(err: unknown): AuthFlowError {
  if (err instanceof AuthFlowError) return err;
  console.error('[auth]', err);
  const code = (err as { code?: string } | null)?.code ?? '';
  if (code === 'auth/email-already-in-use') return new AuthFlowError('email_taken');
  if (
    code === 'auth/invalid-credential' ||
    code === 'auth/wrong-password' ||
    code === 'auth/user-not-found' ||
    code === 'auth/invalid-email'
  ) {
    return new AuthFlowError('wrong_creds');
  }
  if (code === 'auth/weak-password') return new AuthFlowError('pw_short');
  if (code === 'auth/invalid-action-code' || code === 'auth/expired-action-code') {
    return new AuthFlowError('email_link_invalid');
  }
  if (code === 'auth/popup-closed-by-user' || code === 'auth/cancelled-popup-request') {
    return new AuthFlowError('google_cancelled');
  }
  if (code === 'auth/operation-not-allowed') {
    return new AuthFlowError('provider_disabled');
  }
  if (code === 'permission-denied') {
    return new AuthFlowError('permission_denied');
  }
  if (code === 'auth/network-request-failed' || code === 'unavailable') {
    return new AuthFlowError('network');
  }
  return new AuthFlowError('unknown', (err as Error)?.message);
}

export async function registerWithUsername(
  emailRaw: string,
  usernameRaw: string,
  password: string,
  confirmPassword: string,
  preferredLang: Language
): Promise<{ account: UserAccountDoc; migrated: boolean }> {
  const email = emailRaw.trim();
  if (!SIMPLE_EMAIL_REGEX.test(email)) {
    throw new AuthFlowError('email_invalid');
  }
  const { username, usernameLower } = validateUsername(usernameRaw);
  if (password.length < 6) throw new AuthFlowError('pw_short');
  if (password !== confirmPassword) throw new AuthFlowError('pw_mismatch');

  const sysCfg = await fetchSystemConfig();
  if (sysCfg.maintenanceMode) {
    const msg = preferredLang === 'id' ? sysCfg.maintenanceMessageId : sysCfg.maintenanceMessageEn;
    throw new AuthFlowError('maintenance', msg);
  }
  if (!sysCfg.registrationOpen) {
    throw new AuthFlowError('reg_closed');
  }

  const usernameRef = doc(db, 'usernames', usernameLower);
  const existingLock = await getDoc(usernameRef);
  if (existingLock.exists()) {
    throw new AuthFlowError('username_taken');
  }

  let credUser: User;
  try {
    const cred = await createUserWithEmailAndPassword(auth, email, password);
    credUser = cred.user;
  } catch (err) {
    throw mapFirebaseError(err);
  }

  const migration = readLocalMigrationData();
  const deviceType = detectDeviceType();
  const userRef = doc(db, 'users', credUser.uid);

  const accountPayload: UserAccountDoc = {
    uid: credUser.uid,
    username,
    usernameLower,
    email,
    role: 'player',
    status: 'active',
    authMethod: 'password',
    banReason: null,
    bannedAt: null,
    bannedBy: null,
    createdAt: serverTimestamp(),
    lastLoginAt: serverTimestamp(),
    lastSeenAt: serverTimestamp(),
    isOnline: true,
    currentMode: 'menu',
    totalPlaySeconds: 0,
    totalMatches: 0,
    sessionCount: 1,
    deviceType,
    preferredLang,
    suspiciousFlagsCount: 0,
    migratedFromLocal: migration.migrated,
    progression: migration.progression,
    stats: migration.stats,
  };

  try {
    await runTransaction(db, async (tx) => {
      const lockSnap = await tx.get(usernameRef);
      if (lockSnap.exists()) {
        throw new AuthFlowError('username_taken');
      }
      tx.set(usernameRef, {
        uid: credUser.uid,
        username,
        loginEmail: email,
        createdAt: serverTimestamp(),
      });
      tx.set(userRef, accountPayload);
    });
  } catch (err) {
    try {
      await deleteUser(credUser);
    } catch {
      await signOut(auth).catch(() => {});
    }
    throw mapFirebaseError(err);
  }

  if (migration.migrated) {
    try {
      localStorage.setItem(LOCAL_MIGRATED_KEY, '1');
    } catch {
      // ignore
    }
  }

  const dateKey = todayDateKey();
  void setDoc(
    doc(db, 'daily_metrics', dateKey),
    {
      date: dateKey,
      newUsers: increment(1),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  ).catch(() => {});

  return { account: accountPayload, migrated: migration.migrated };
}

export async function loginWithUsername(
  identifierRaw: string,
  password: string,
  options?: { requireSuperAdmin?: boolean; lang?: Language }
): Promise<UserAccountDoc> {
  const trimmed = identifierRaw.trim();
  if (password.length < 6) {
    throw new AuthFlowError('wrong_creds');
  }

  let loginEmail: string;
  if (trimmed.includes('@')) {
    if (!SIMPLE_EMAIL_REGEX.test(trimmed)) {
      throw new AuthFlowError('email_invalid');
    }
    loginEmail = trimmed;
  } else {
    const usernameLower = normalizeUsername(trimmed);
    if (!USERNAME_REGEX.test(usernameLower)) {
      throw new AuthFlowError('username_format');
    }
    const lockSnap = await getDoc(doc(db, 'usernames', usernameLower));
    const lockData = lockSnap.exists() ? (lockSnap.data() as { loginEmail?: string }) : null;
    loginEmail = lockData?.loginEmail || usernameToInternalEmail(usernameLower);
  }

  let credUser: User;
  try {
    const cred = await signInWithEmailAndPassword(auth, loginEmail, password);
    credUser = cred.user;
  } catch (err) {
    throw mapFirebaseError(err);
  }

  const account = await fetchUserAccount(credUser.uid);
  if (!account) {
    await signOut(auth).catch(() => {});
    throw new AuthFlowError('wrong_creds');
  }

  if (account.status === 'banned') {
    await signOut(auth).catch(() => {});
    throw new AuthFlowError('banned', account.banReason ?? undefined);
  }

  if (options?.requireSuperAdmin && account.role !== 'super_admin') {
    await signOut(auth).catch(() => {});
    throw new AuthFlowError('not_admin');
  }

  const sysCfg = await fetchSystemConfig();
  if (sysCfg.maintenanceMode && account.role !== 'super_admin') {
    await signOut(auth).catch(() => {});
    const msg = options?.lang === 'id' ? sysCfg.maintenanceMessageId : sysCfg.maintenanceMessageEn;
    throw new AuthFlowError('maintenance', msg);
  }

  void updateDoc(doc(db, 'users', credUser.uid), {
    lastLoginAt: serverTimestamp(),
    lastSeenAt: serverTimestamp(),
    isOnline: true,
    sessionCount: increment(1),
    deviceType: detectDeviceType(),
  }).catch(() => {});

  return account;
}

export async function sendPasswordReset(emailRaw: string): Promise<void> {
  const email = emailRaw.trim();
  if (!SIMPLE_EMAIL_REGEX.test(email)) {
    throw new AuthFlowError('email_invalid');
  }
  try {
    await sendPasswordResetEmail(auth, email);
  } catch (err) {
    const code = (err as { code?: string } | null)?.code ?? '';
    if (code === 'auth/user-not-found') return;
    throw mapFirebaseError(err);
  }
}

export async function changeUserPassword(
  oldPassword: string,
  newPassword: string,
  confirmPassword: string
): Promise<void> {
  const user = auth.currentUser;
  if (!user || !user.email) throw new AuthFlowError('wrong_creds');
  if (newPassword.length < 6) throw new AuthFlowError('pw_short');
  if (newPassword !== confirmPassword) throw new AuthFlowError('pw_mismatch');

  const cred = EmailAuthProvider.credential(user.email, oldPassword);
  try {
    await reauthenticateWithCredential(user, cred);
    await updatePassword(user, newPassword);
  } catch (err) {
    const code = (err as { code?: string } | null)?.code ?? '';
    if (code === 'auth/invalid-credential' || code === 'auth/wrong-password') {
      throw new AuthFlowError('old_pw_wrong');
    }
    throw mapFirebaseError(err);
  }
}

export async function logoutUser(uid?: string): Promise<void> {
  const targetUid = uid ?? auth.currentUser?.uid;
  if (targetUid) {
    await updateDoc(doc(db, 'users', targetUid), {
      isOnline: false,
      lastSeenAt: serverTimestamp(),
      currentMode: 'menu',
    }).catch(() => {});
  }
  resetLocalProgressionCache();
  await signOut(auth);
}

export function subscribeAuthState(cb: (user: User | null) => void): () => void {
  return onAuthStateChanged(auth, cb);
}

export function isPendingEmailLinkUrl(): boolean {
  if (typeof window === 'undefined') return false;
  return isSignInWithEmailLink(auth, window.location.href);
}

export function getStoredEmailLinkAddress(): string | null {
  try {
    return localStorage.getItem(EMAIL_LINK_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function isInternalSyntheticEmail(email: string | null | undefined): boolean {
  return Boolean(email && email.endsWith(`@${INTERNAL_EMAIL_DOMAIN}`));
}

export async function sendPasswordlessEmailLink(
  emailRaw: string,
  preferredLang: Language
): Promise<void> {
  const email = emailRaw.trim();
  if (!SIMPLE_EMAIL_REGEX.test(email)) {
    throw new AuthFlowError('email_invalid');
  }
  const sysCfg = await fetchSystemConfig();
  if (sysCfg.maintenanceMode) {
    const msg = preferredLang === 'id' ? sysCfg.maintenanceMessageId : sysCfg.maintenanceMessageEn;
    throw new AuthFlowError('maintenance', msg);
  }
  const actionUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}${window.location.pathname}`
      : 'https://tibatibacyc-game.firebaseapp.com/';
  try {
    await sendSignInLinkToEmail(auth, email, {
      url: actionUrl,
      handleCodeInApp: true,
    });
    localStorage.setItem(EMAIL_LINK_STORAGE_KEY, email);
  } catch (err) {
    throw mapFirebaseError(err);
  }
}

function suggestUsernameFromUser(user: User): string {
  const rawBase = (user.displayName || user.email?.split('@')[0] || 'goweser')
    .toLowerCase()
    .replace(/[^a-z0-9_]/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '');
  let candidate = rawBase.slice(0, 16);
  if (candidate.length < 3) candidate = `${candidate}_cyc`.slice(0, 16);
  if (RESERVED_USERNAMES.has(candidate)) candidate = `${candidate}_id`.slice(0, 16);
  return candidate;
}

async function resolveExternalUserAccount(
  credUser: User,
  preferredLang?: Language
): Promise<
  | { status: 'signed_in'; account: UserAccountDoc }
  | { status: 'needs_username'; uid: string; email: string; suggestedUsername: string }
> {
  const account = await fetchUserAccount(credUser.uid);
  const sysCfg = await fetchSystemConfig();

  if (account) {
    if (account.status === 'banned') {
      await signOut(auth).catch(() => {});
      throw new AuthFlowError('banned', account.banReason ?? undefined);
    }
    if (sysCfg.maintenanceMode && account.role !== 'super_admin') {
      await signOut(auth).catch(() => {});
      const msg = preferredLang === 'id' ? sysCfg.maintenanceMessageId : sysCfg.maintenanceMessageEn;
      throw new AuthFlowError('maintenance', msg);
    }
    void updateDoc(doc(db, 'users', credUser.uid), {
      lastLoginAt: serverTimestamp(),
      lastSeenAt: serverTimestamp(),
      isOnline: true,
      sessionCount: increment(1),
      deviceType: detectDeviceType(),
    }).catch(() => {});
    return { status: 'signed_in', account };
  }

  if (sysCfg.maintenanceMode) {
    await signOut(auth).catch(() => {});
    const msg = preferredLang === 'id' ? sysCfg.maintenanceMessageId : sysCfg.maintenanceMessageEn;
    throw new AuthFlowError('maintenance', msg);
  }
  if (!sysCfg.registrationOpen) {
    await signOut(auth).catch(() => {});
    throw new AuthFlowError('reg_closed');
  }

  return {
    status: 'needs_username',
    uid: credUser.uid,
    email: credUser.email ?? '',
    suggestedUsername: suggestUsernameFromUser(credUser),
  };
}

export async function completePasswordlessEmailLinkSignIn(
  emailOverride?: string,
  preferredLang?: Language
): Promise<
  | { status: 'signed_in'; account: UserAccountDoc }
  | { status: 'needs_username'; uid: string; email: string; suggestedUsername: string }
> {
  if (typeof window === 'undefined' || !isSignInWithEmailLink(auth, window.location.href)) {
    throw new AuthFlowError('email_link_invalid');
  }
  const email = (emailOverride ?? getStoredEmailLinkAddress() ?? '').trim();
  if (!email) {
    throw new AuthFlowError('email_needed');
  }
  if (!SIMPLE_EMAIL_REGEX.test(email)) {
    throw new AuthFlowError('email_invalid');
  }

  let credUser: User;
  try {
    const cred = await signInWithEmailLink(auth, email, window.location.href);
    credUser = cred.user;
  } catch (err) {
    throw mapFirebaseError(err);
  }

  try {
    localStorage.removeItem(EMAIL_LINK_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
  try {
    window.history.replaceState({}, document.title, window.location.pathname);
  } catch {
    // ignore history errors
  }

  return resolveExternalUserAccount(credUser, preferredLang);
}

export async function signInWithGoogle(
  preferredLang: Language
): Promise<
  | { status: 'signed_in'; account: UserAccountDoc }
  | { status: 'needs_username'; uid: string; email: string; suggestedUsername: string }
  | { status: 'redirecting' }
> {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: 'select_account' });
  try {
    const cred = await signInWithPopup(auth, provider);
    return resolveExternalUserAccount(cred.user, preferredLang);
  } catch (err) {
    const code = (err as { code?: string } | null)?.code ?? '';
    if (
      code === 'auth/popup-blocked' ||
      code === 'auth/operation-not-supported-in-this-environment'
    ) {
      await signInWithRedirect(auth, provider);
      return { status: 'redirecting' };
    }
    throw mapFirebaseError(err);
  }
}

export async function consumeGoogleRedirectResult(
  preferredLang: Language
): Promise<
  | { status: 'signed_in'; account: UserAccountDoc }
  | { status: 'needs_username'; uid: string; email: string; suggestedUsername: string }
  | null
> {
  try {
    const res = await getRedirectResult(auth);
    if (!res?.user) return null;
    return resolveExternalUserAccount(res.user, preferredLang);
  } catch (err) {
    throw mapFirebaseError(err);
  }
}

export async function completeExternalProfileSetup(
  usernameRaw: string,
  authMethod: 'email_link' | 'google',
  preferredLang: Language
): Promise<{ account: UserAccountDoc; migrated: boolean }> {
  const user = auth.currentUser;
  if (!user) throw new AuthFlowError('unknown');

  const { username, usernameLower } = validateUsername(usernameRaw);
  const sysCfg = await fetchSystemConfig();
  if (sysCfg.maintenanceMode) {
    const msg = preferredLang === 'id' ? sysCfg.maintenanceMessageId : sysCfg.maintenanceMessageEn;
    throw new AuthFlowError('maintenance', msg);
  }
  if (!sysCfg.registrationOpen) {
    throw new AuthFlowError('reg_closed');
  }

  const usernameRef = doc(db, 'usernames', usernameLower);
  const existingLock = await getDoc(usernameRef);
  if (existingLock.exists()) {
    throw new AuthFlowError('username_taken');
  }

  const migration = readLocalMigrationData();
  const deviceType = detectDeviceType();
  const userRef = doc(db, 'users', user.uid);

  const accountPayload: UserAccountDoc = {
    uid: user.uid,
    username,
    usernameLower,
    role: 'player',
    status: 'active',
    authMethod,
    banReason: null,
    bannedAt: null,
    bannedBy: null,
    createdAt: serverTimestamp(),
    lastLoginAt: serverTimestamp(),
    lastSeenAt: serverTimestamp(),
    isOnline: true,
    currentMode: 'menu',
    totalPlaySeconds: 0,
    totalMatches: 0,
    sessionCount: 1,
    deviceType,
    preferredLang,
    suspiciousFlagsCount: 0,
    migratedFromLocal: migration.migrated,
    progression: migration.progression,
    stats: migration.stats,
  };

  try {
    await runTransaction(db, async (tx) => {
      const lockSnap = await tx.get(usernameRef);
      if (lockSnap.exists()) {
        throw new AuthFlowError('username_taken');
      }
      tx.set(usernameRef, {
        uid: user.uid,
        username,
        createdAt: serverTimestamp(),
      });
      tx.set(userRef, accountPayload);
    });
  } catch (err) {
    throw mapFirebaseError(err);
  }

  if (migration.migrated) {
    try {
      localStorage.setItem(LOCAL_MIGRATED_KEY, '1');
    } catch {
      // ignore
    }
  }

  const dateKey = todayDateKey();
  void setDoc(
    doc(db, 'daily_metrics', dateKey),
    {
      date: dateKey,
      newUsers: increment(1),
      updatedAt: serverTimestamp(),
    },
    { merge: true }
  ).catch(() => {});

  return { account: accountPayload, migrated: migration.migrated };
}
