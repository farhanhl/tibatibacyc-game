import './admin.css';
import { DocumentSnapshot } from 'firebase/firestore';
import {
  fetchUserAccount,
  loginWithUsername,
  logoutUser,
  subscribeAuthState,
} from '../core/auth';
import {
  BIKE_SHOP_CATALOG,
  CYCLIST_SHOP_CATALOG,
  HELMET_CATALOG,
  HELMET_COLOR_CATALOG,
  LIVERY_CATALOG,
} from '../core/progression';
import { LeaderboardMode, SystemConfigDoc, UserAccountDoc } from '../core/types';
import {
  AdminActor,
  adminAdjustCoins,
  adminChangeRole,
  adminDeleteLeaderboardEntry,
  adminDeleteMatchLog,
  adminResetProgression,
  adminResetStats,
  adminResetUserPassword as adminResetPassword,
  adminSetBanStatus,
  adminUpdateSystemConfig,
  adminUpdateUnlocks,
  fetchAdminLeaderboard,
  fetchAdminSystemConfig,
  fetchAuditLogs,
  fetchOverviewSummary,
  fetchUserDetail,
  queryMatchLogs,
  queryUsers,
  subscribeLiveMatchLogs,
  subscribeLiveOnlineUsers,
} from './data';

type AdminView = 'overview' | 'users' | 'matches' | 'liveops' | 'audit';

const gateEl = document.getElementById('admin-login-gate')!;
const appEl = document.getElementById('admin-app')!;
const loginFormEl = document.getElementById('admin-login-form') as HTMLFormElement;
const loginUserEl = document.getElementById('admin-username') as HTMLInputElement;
const loginPassEl = document.getElementById('admin-password') as HTMLInputElement;
const loginErrEl = document.getElementById('admin-login-error')!;
const loginBtnEl = document.getElementById('admin-login-btn') as HTMLButtonElement;
const meNameEl = document.getElementById('admin-me-name')!;
const viewTitleEl = document.getElementById('view-title')!;
const toastEl = document.getElementById('admin-toast')!;

let currentActor: AdminActor | null = null;
let activeView: AdminView = 'overview';
let trendDays: 7 | 30 = 7;
let activeLbMode: LeaderboardMode = 'race';
let cachedSysConfig: SystemConfigDoc | null = null;
let unsubOnline: (() => void) | null = null;
let unsubMatches: (() => void) | null = null;

// Users pagination state
let userPageCursors: (DocumentSnapshot | null)[] = [null];
let userPageIndex = 0;
let lastUserCursor: DocumentSnapshot | null = null;

function esc(str: unknown): string {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function fmtTs(ts: unknown): string {
  if (!ts) return '-';
  const d =
    typeof (ts as { toDate?: () => Date }).toDate === 'function'
      ? (ts as { toDate: () => Date }).toDate()
      : ts instanceof Date
        ? ts
        : null;
  if (!d) return '-';
  return d.toLocaleString('id-ID', { dateStyle: 'short', timeStyle: 'short' });
}

let toastTimer: number | null = null;
function showToast(msg: string): void {
  toastEl.textContent = msg;
  toastEl.hidden = false;
  if (toastTimer !== null) window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => {
    toastEl.hidden = true;
  }, 2600);
}

function setLoginError(msg: string | null): void {
  if (!msg) {
    loginErrEl.hidden = true;
    loginErrEl.textContent = '';
  } else {
    loginErrEl.hidden = false;
    loginErrEl.textContent = msg;
  }
}

const VIEW_TITLES: Record<AdminView, string> = {
  overview: 'Overview & Monitoring Live',
  users: 'Manajemen User',
  matches: 'Match Logs & Moderasi Leaderboard',
  liveops: 'Live-Ops & Kontrol Game',
  audit: 'Audit Log Super Admin',
};

function switchView(view: AdminView): void {
  activeView = view;
  viewTitleEl.textContent = VIEW_TITLES[view];
  document.querySelectorAll<HTMLButtonElement>('#admin-nav .nav-item').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.view === view);
  });
  (['overview', 'users', 'matches', 'liveops', 'audit'] as AdminView[]).forEach((v) => {
    const el = document.getElementById(`view-${v}`);
    if (el) el.hidden = v !== view;
  });
  void refreshActiveView();
}

async function refreshOverview(): Promise<void> {
  const kpiGrid = document.getElementById('kpi-grid')!;
  const chartBox = document.getElementById('trend-chart-box')!;
  const distBox = document.getElementById('dist-chart-box')!;

  const summary = await fetchOverviewSummary(trendDays);
  const todayMetric = summary.metrics[summary.metrics.length - 1];
  const new7 = summary.metrics.slice(-7).reduce((acc, m) => acc + (m.newUsers ?? 0), 0);
  const totalMatchesWindow = summary.metrics.reduce((acc, m) => acc + (m.matchesPlayed ?? 0), 0);

  kpiGrid.innerHTML = `
    <div class="kpi-card"><span>Total User Terdaftar</span><strong>${summary.totalUsers}</strong></div>
    <div class="kpi-card"><span>Pendaftar Hari Ini</span><strong>${todayMetric?.newUsers ?? 0}</strong></div>
    <div class="kpi-card"><span>Pendaftar 7 Hari</span><strong>${new7}</strong></div>
    <div class="kpi-card"><span>Match (${trendDays} Hari)</span><strong>${totalMatchesWindow}</strong></div>
    <div class="kpi-card"><span>Sampel Koin Beredar</span><strong>${summary.sampleCoins.toLocaleString('id-ID')}</strong></div>
  `;

  // Simple SVG bar chart
  const metrics = summary.metrics;
  if (metrics.length === 0) {
    chartBox.innerHTML = `<div class="feed-item">Belum ada data daily_metrics.</div>`;
  } else {
    const maxVal = Math.max(1, ...metrics.map((m) => Math.max(m.newUsers ?? 0, m.matchesPlayed ?? 0)));
    const w = 520;
    const h = 160;
    const step = w / Math.max(1, metrics.length);
    const bars = metrics
      .map((m, i) => {
        const mh = Math.round(((m.matchesPlayed ?? 0) / maxVal) * 120);
        const uh = Math.round(((m.newUsers ?? 0) / maxVal) * 120);
        const x = i * step + 4;
        const bw = Math.max(4, step * 0.36);
        return `
          <rect x="${x}" y="${140 - mh}" width="${bw}" height="${mh}" fill="#e04d45" rx="2"><title>${m.date}: ${m.matchesPlayed ?? 0} match</title></rect>
          <rect x="${x + bw + 2}" y="${140 - uh}" width="${bw}" height="${uh}" fill="#38bdf8" rx="2"><title>${m.date}: ${m.newUsers ?? 0} user baru</title></rect>
        `;
      })
      .join('');
    chartBox.innerHTML = `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none">${bars}</svg><div style="display:flex;gap:16px;font-size:12px;color:#9ca3af;"><span>■ Match (Merah)</span><span>■ User Baru (Biru)</span></div>`;
  }

  // Mode distribution
  const modeTotals: Record<string, number> = {
    race: 0,
    downhill: 0,
    courier: 0,
    coastal_gravel: 0,
    bike_to_work: 0,
    kopling: 0,
    freeroam: 0,
  };
  for (const m of metrics) {
    if (!m.matchesByMode) continue;
    for (const [k, v] of Object.entries(m.matchesByMode)) {
      modeTotals[k] = (modeTotals[k] ?? 0) + (v ?? 0);
    }
  }
  const maxMode = Math.max(1, ...Object.values(modeTotals));
  const totalDev = Math.max(1, summary.desktopCount + summary.mobileCount);
  const deskPct = Math.round((summary.desktopCount / totalDev) * 100);
  const mobPct = 100 - deskPct;

  distBox.innerHTML =
    Object.entries(modeTotals)
      .map(
        ([k, v]) => `
      <div class="dist-row">
        <div class="dist-label"><span>${esc(k)}</span><span>${v}</span></div>
        <div class="dist-track"><div class="dist-fill" style="width:${Math.round((v / maxMode) * 100)}%"></div></div>
      </div>`
      )
      .join('') +
    `<div class="dist-row" style="margin-top:12px">
      <div class="dist-label"><span>Desktop (${deskPct}%) vs Mobile (${mobPct}%)</span><span>${summary.desktopCount} / ${summary.mobileCount}</span></div>
      <div class="dist-track"><div class="dist-fill" style="width:${deskPct}%;background:#38bdf8"></div></div>
    </div>`;
}

async function loadUsersTable(resetPage: boolean): Promise<void> {
  if (resetPage) {
    userPageIndex = 0;
    userPageCursors = [null];
  }
  const search = (document.getElementById('user-search-input') as HTMLInputElement).value;
  const status = (document.getElementById('user-status-filter') as HTMLSelectElement).value as 'all' | 'active' | 'banned';
  const role = (document.getElementById('user-role-filter') as HTMLSelectElement).value as 'all' | 'player' | 'super_admin';
  const onlineOnly = (document.getElementById('user-online-filter') as HTMLSelectElement).value === 'online';
  const sortBy = (document.getElementById('user-sort-select') as HTMLSelectElement).value as
    | 'lastSeenAt'
    | 'createdAt'
    | 'coins'
    | 'totalMatches';

  const res = await queryUsers({
    searchPrefix: search,
    status,
    role,
    onlineOnly,
    sortBy,
    cursor: userPageCursors[userPageIndex] ?? null,
    pageSize: 20,
  });

  lastUserCursor = res.lastDoc;
  const tbody = document.getElementById('users-tbody')!;
  if (res.users.length === 0) {
    tbody.innerHTML = `<tr><td colspan="8" style="text-align:center;color:#9ca3af">Tidak ada user ditemukan.</td></tr>`;
  } else {
    tbody.innerHTML = res.users
      .map(
        (u) => `
      <tr>
        <td><strong>@${esc(u.username)}</strong></td>
        <td><span class="badge ${u.role === 'super_admin' ? 'badge-admin' : ''}">${esc(u.role)}</span></td>
        <td><span class="badge ${u.status === 'banned' ? 'badge-banned' : 'badge-active'}">${esc(u.status)}</span></td>
        <td>${esc(u.currentMode)} ${u.isOnline ? '<span class="badge badge-active">ONLINE</span>' : ''}</td>
        <td>${(u.progression?.coins ?? 0).toLocaleString('id-ID')}</td>
        <td>${u.totalMatches ?? 0}</td>
        <td>${fmtTs(u.lastSeenAt)}</td>
        <td><button type="button" class="btn-secondary btn-sm" data-open-user="${esc(u.uid)}">Kelola</button></td>
      </tr>`
      )
      .join('');
  }

  (document.getElementById('users-prev-btn') as HTMLButtonElement).disabled = userPageIndex === 0;
  (document.getElementById('users-next-btn') as HTMLButtonElement).disabled = !res.hasMore;
  document.getElementById('users-page-info')!.textContent = `Halaman ${userPageIndex + 1}`;
}

async function openUserDrawer(uid: string): Promise<void> {
  if (!currentActor) return;
  const drawer = document.getElementById('user-drawer')!;
  const content = document.getElementById('drawer-content')!;
  const unameEl = document.getElementById('drawer-username')!;
  const uidEl = document.getElementById('drawer-uid')!;
  drawer.hidden = false;
  content.innerHTML = 'Memuat data akun...';

  let detail: Awaited<ReturnType<typeof fetchUserDetail>>;
  try {
    detail = await fetchUserDetail(uid);
  } catch {
    content.innerHTML = 'Gagal memuat data akun.';
    showToast('Gagal memuat detail user.');
    return;
  }
  const { account, recentMatches } = detail;
  if (!account) {
    content.innerHTML = 'User tidak ditemukan.';
    return;
  }

  unameEl.textContent = `@${account.username}`;
  uidEl.textContent = `${account.uid} · ${account.deviceType}`;

  const renderUnlockChips = (
    title: string,
    key: 'unlockedBikes' | 'unlockedCyclists' | 'unlockedHelmets' | 'unlockedHelmetColors' | 'unlockedLiveries',
    ids: string[]
  ): string => {
    const ownedSet = new Set<string>(account.progression[key] as string[]);
    const chips = ids
      .map((id) => {
        const owned = ownedSet.has(id);
        return `<button type="button" class="item-chip ${owned ? 'owned' : ''}" data-toggle-unlock="${key}:${esc(id)}">${esc(id)}</button>`;
      })
      .join('');
    return `<div style="margin-top:6px"><small style="color:#9ca3af">${title}</small><div class="chip-grid" style="margin-top:4px">${chips}</div></div>`;
  };

  content.innerHTML = `
    <div class="drawer-section">
      <h4>Ringkasan Akun &amp; Statistik</h4>
      <div>Status: <span class="badge ${account.status === 'banned' ? 'badge-banned' : 'badge-active'}">${esc(account.status)}</span> · Role: <strong>${esc(account.role)}</strong></div>
      ${account.email ? `<div>Email: <strong>${esc(account.email)}</strong></div>` : ''}
      ${account.banReason ? `<div class="alert-error">Alasan Ban: ${esc(account.banReason)}</div>` : ''}
      <div>Total Match: <strong>${account.totalMatches}</strong> · Jarak: <strong>${account.stats?.totalDistanceKm ?? 0} km</strong> · Best Race: <strong>${account.stats?.bestTime ?? '-'}s</strong></div>
      <div>Total Waktu Main: <strong>${Math.round((account.totalPlaySeconds ?? 0) / 60)} menit</strong> · Flag Mencurigakan: <strong>${account.suspiciousFlagsCount ?? 0}</strong></div>
    </div>

    <div class="drawer-section">
      <h4>Kelola Koin Gowes</h4>
      <form id="drawer-coin-form" class="inline-form">
        <label class="inline-label">
          <span>Nominal Koin</span>
          <input id="drawer-coin-val" type="number" min="0" value="${account.progression.coins}" required />
        </label>
        <label class="inline-label">
          <span>Alasan (wajib)</span>
          <input id="drawer-coin-reason" type="text" required />
        </label>
        <button type="submit" class="btn-primary btn-sm">Simpan Koin</button>
      </form>
    </div>

    <div class="drawer-section">
      <h4>Kelola Item Garasi (Klik untuk Buka/Kunci)</h4>
      ${renderUnlockChips('Sepeda', 'unlockedBikes', BIKE_SHOP_CATALOG.map((b) => b.id))}
      ${renderUnlockChips('Karakter', 'unlockedCyclists', CYCLIST_SHOP_CATALOG.map((c) => c.id))}
      ${renderUnlockChips('Helm', 'unlockedHelmets', HELMET_CATALOG.map((h) => h.id))}
      ${renderUnlockChips('Warna Helm', 'unlockedHelmetColors', HELMET_COLOR_CATALOG.map((c) => c.id))}
      ${renderUnlockChips('Livery', 'unlockedLiveries', LIVERY_CATALOG.map((l) => l.id))}
    </div>

    <div class="drawer-section">
      <h4>Moderasi Akun</h4>
      <div class="inline-form">
        <label class="inline-label">
          <span>Alasan Ban / Reset / Role</span>
          <input id="drawer-mod-reason" type="text" />
        </label>
        <button type="button" id="drawer-ban-btn" class="${account.status === 'banned' ? 'btn-secondary' : 'btn-danger-outline'} btn-sm">${account.status === 'banned' ? 'Unban Akun' : 'Ban Akun'}</button>
        <button type="button" id="drawer-role-btn" class="btn-secondary btn-sm">${account.role === 'super_admin' ? 'Jadikan Player' : 'Jadikan Super Admin'}</button>
      </div>
      <div class="inline-form">
        <button type="button" id="drawer-reset-prog-btn" class="btn-danger-outline btn-sm">Reset Progresi</button>
        <button type="button" id="drawer-reset-stats-btn" class="btn-danger-outline btn-sm">Reset Rekor</button>
      </div>
    </div>

    ${
      account.uid !== currentActor.uid
        ? `<div class="drawer-section">
      <h4>Reset Password User</h4>
      <form id="drawer-reset-pw-form" class="inline-form">
        <label class="inline-label">
          <span>Password Baru (min 6 karakter)</span>
          <input id="drawer-reset-pw-val" type="password" minlength="6" required />
        </label>
        <label class="inline-label">
          <span>Alasan</span>
          <input id="drawer-reset-pw-reason" type="text" required />
        </label>
        <button type="submit" class="btn-danger-outline btn-sm">Reset Password</button>
      </form>
    </div>`
        : ''
    }

    <div class="drawer-section">
      <h4>20 Match Terakhir</h4>
      <div class="scroll-list" style="max-height:200px">
        ${
          recentMatches.length === 0
            ? '<div class="feed-item">Belum ada riwayat match.</div>'
            : recentMatches
                .map(
                  (m) =>
                    `<div class="feed-item ${m.suspiciousFlag ? 'is-suspicious' : ''}"><span><strong>${esc(m.mode)}</strong> · ${esc(m.bike)}</span><span>${m.finishTime !== null ? `${m.finishTime}s` : `${m.score ?? 0} pts`} · +${m.coinsEarned} koin</span></div>`
                )
                .join('')
        }
      </div>
    </div>
  `;

  document.getElementById('drawer-coin-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!currentActor) return;
    const val = Number((document.getElementById('drawer-coin-val') as HTMLInputElement).value);
    const reason = (document.getElementById('drawer-coin-reason') as HTMLInputElement).value.trim();
    if (!reason) return;
    await adminAdjustCoins(currentActor, account, val, reason);
    showToast('Koin berhasil diperbarui.');
    void openUserDrawer(account.uid);
    void loadUsersTable(false);
  });

  content.querySelectorAll<HTMLButtonElement>('[data-toggle-unlock]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!currentActor) return;
      const [key, itemId] = (btn.dataset.toggleUnlock ?? '').split(':') as [
        'unlockedBikes' | 'unlockedCyclists' | 'unlockedHelmets' | 'unlockedHelmetColors' | 'unlockedLiveries',
        string,
      ];
      const reason = window.prompt(`Alasan ubah item ${itemId} untuk @${account.username}:`);
      if (!reason || !reason.trim()) return;
      const nextProg = { ...account.progression };
      const list = new Set<string>(nextProg[key] as string[]);
      if (list.has(itemId)) list.delete(itemId);
      else list.add(itemId);
      (nextProg[key] as string[]) = Array.from(list);
      await adminUpdateUnlocks(currentActor, account, nextProg, reason);
      showToast(`Item ${itemId} diperbarui.`);
      void openUserDrawer(account.uid);
    });
  });

  document.getElementById('drawer-ban-btn')?.addEventListener('click', async () => {
    if (!currentActor) return;
    const reason = (document.getElementById('drawer-mod-reason') as HTMLInputElement).value.trim();
    if (!reason) {
      showToast('Isi alasan moderasi terlebih dahulu.');
      return;
    }
    try {
      await adminSetBanStatus(currentActor, account, account.status !== 'banned', reason);
      showToast(account.status === 'banned' ? 'Akun di-unban.' : 'Akun berhasil di-ban.');
      void openUserDrawer(account.uid);
      void loadUsersTable(false);
    } catch (err) {
      showToast((err as Error).message);
    }
  });

  document.getElementById('drawer-role-btn')?.addEventListener('click', async () => {
    if (!currentActor) return;
    const reason = (document.getElementById('drawer-mod-reason') as HTMLInputElement).value.trim();
    if (!reason) {
      showToast('Isi alasan perubahan role terlebih dahulu.');
      return;
    }
    try {
      const nextRole = account.role === 'super_admin' ? 'player' : 'super_admin';
      await adminChangeRole(currentActor, account, nextRole, reason);
      showToast(`Role diubah ke ${nextRole}.`);
      void openUserDrawer(account.uid);
      void loadUsersTable(false);
    } catch (err) {
      showToast((err as Error).message);
    }
  });

  document.getElementById('drawer-reset-prog-btn')?.addEventListener('click', async () => {
    if (!currentActor) return;
    const confirmName = window.prompt(`Ketik ulang "${account.username}" untuk konfirmasi reset progresi:`);
    if (confirmName !== account.username) return;
    const reason = (document.getElementById('drawer-mod-reason') as HTMLInputElement).value.trim() || 'Admin reset progression';
    await adminResetProgression(currentActor, account, reason);
    showToast('Progresi di-reset.');
    void openUserDrawer(account.uid);
    void loadUsersTable(false);
  });

  document.getElementById('drawer-reset-stats-btn')?.addEventListener('click', async () => {
    if (!currentActor) return;
    const confirmName = window.prompt(`Ketik ulang "${account.username}" untuk konfirmasi reset rekor:`);
    if (confirmName !== account.username) return;
    const reason = (document.getElementById('drawer-mod-reason') as HTMLInputElement).value.trim() || 'Admin reset stats';
    await adminResetStats(currentActor, account, reason);
    showToast('Rekor di-reset.');
    void openUserDrawer(account.uid);
  });

  document.getElementById('drawer-reset-pw-form')?.addEventListener('submit', async (e) => {
    e.preventDefault();
    const pw = (document.getElementById('drawer-reset-pw-val') as HTMLInputElement).value;
    const reason = (document.getElementById('drawer-reset-pw-reason') as HTMLInputElement).value.trim();
    if (pw.length < 6 || reason.length < 3) {
      showToast('Password minimal 6 karakter dan alasan minimal 3 karakter.');
      return;
    }
    try {
      await adminResetPassword(account.uid, pw, reason);
      showToast(`Password @${account.username} berhasil direset.`);
      void openUserDrawer(account.uid);
    } catch (err) {
      showToast((err as Error).message);
    }
  });
}

async function refreshMatchesAndLeaderboard(): Promise<void> {
  const mode = (document.getElementById('match-mode-filter') as HTMLSelectElement).value;
  const usernameFilter = (document.getElementById('match-user-filter') as HTMLInputElement).value;
  const suspiciousOnly = (document.getElementById('match-suspicious-only') as HTMLInputElement).checked;
  const logs = await queryMatchLogs({ mode, usernameFilter, suspiciousOnly });

  const tbody = document.getElementById('matches-tbody')!;
  tbody.innerHTML =
    logs.length === 0
      ? `<tr><td colspan="8" style="text-align:center;color:#9ca3af">Tidak ada match log.</td></tr>`
      : logs
          .map(
            (l) => `
        <tr>
          <td>${fmtTs(l.createdAt)}</td>
          <td>@${esc(l.username)}</td>
          <td>${esc(l.mode)}</td>
          <td>${esc(l.bike)}</td>
          <td>${l.finishTime !== null ? `${l.finishTime}s` : `${l.score ?? 0} pts`}</td>
          <td>+${l.coinsEarned}</td>
          <td>${l.suspiciousFlag ? `<span class="badge badge-warn">${esc(l.suspiciousFlag)}</span>` : '-'}</td>
          <td><button type="button" class="btn-danger-outline btn-sm" data-del-match="${esc(l.id)}">Hapus</button></td>
        </tr>`
          )
          .join('');

  tbody.querySelectorAll<HTMLButtonElement>('[data-del-match]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!currentActor) return;
      const target = logs.find((x) => x.id === btn.dataset.delMatch);
      if (!target) return;
      const reason = window.prompt(`Alasan hapus match log @${target.username}:`);
      if (!reason?.trim()) return;
      await adminDeleteMatchLog(currentActor, target, reason);
      showToast('Match log dihapus.');
      void refreshMatchesAndLeaderboard();
    });
  });

  const lbRows = await fetchAdminLeaderboard(activeLbMode);
  const lbTbody = document.getElementById('admin-lb-tbody')!;
  lbTbody.innerHTML =
    lbRows.length === 0
      ? `<tr><td colspan="6" style="text-align:center;color:#9ca3af">Belum ada data leaderboard.</td></tr>`
      : lbRows
          .map(
            (r, i) => `
        <tr>
          <td>#${i + 1}</td>
          <td>@${esc(r.username)}</td>
          <td>${esc(r.bike)}</td>
          <td>${r.bestTime !== null ? `${r.bestTime}s` : `${r.bestScore ?? 0}`}</td>
          <td>${esc(r.medal ?? '-')}</td>
          <td><button type="button" class="btn-danger-outline btn-sm" data-del-lb="${esc(r.uid)}">Hapus</button></td>
        </tr>`
          )
          .join('');

  lbTbody.querySelectorAll<HTMLButtonElement>('[data-del-lb]').forEach((btn) => {
    btn.addEventListener('click', async () => {
      if (!currentActor) return;
      const entry = lbRows.find((x) => x.uid === btn.dataset.delLb);
      if (!entry) return;
      const reason = window.prompt(`Alasan hapus skor @${entry.username} dari leaderboard ${activeLbMode}:`);
      if (!reason?.trim()) return;
      await adminDeleteLeaderboardEntry(currentActor, activeLbMode, entry, reason);
      showToast('Entry leaderboard dihapus.');
      void refreshMatchesAndLeaderboard();
    });
  });
}

async function refreshLiveOps(): Promise<void> {
  const cfg = await fetchAdminSystemConfig();
  cachedSysConfig = cfg;
  (document.getElementById('cfg-maint-toggle') as HTMLInputElement).checked = cfg.maintenanceMode;
  (document.getElementById('cfg-maint-id') as HTMLTextAreaElement).value = cfg.maintenanceMessageId;
  (document.getElementById('cfg-maint-en') as HTMLTextAreaElement).value = cfg.maintenanceMessageEn;
  (document.getElementById('cfg-ann-toggle') as HTMLInputElement).checked = cfg.announcementActive;
  (document.getElementById('cfg-ann-id') as HTMLTextAreaElement).value = cfg.announcementId;
  (document.getElementById('cfg-ann-en') as HTMLTextAreaElement).value = cfg.announcementEn;
  (document.getElementById('cfg-reg-toggle') as HTMLInputElement).checked = cfg.registrationOpen;
  (document.getElementById('cfg-coin-mult') as HTMLSelectElement).value = String(cfg.coinMultiplier);
}

async function refreshAuditLogs(): Promise<void> {
  const action = (document.getElementById('audit-action-filter') as HTMLSelectElement).value;
  const rows = await fetchAuditLogs(action);
  const tbody = document.getElementById('audit-tbody')!;
  tbody.innerHTML =
    rows.length === 0
      ? `<tr><td colspan="6" style="text-align:center;color:#9ca3af">Belum ada audit log.</td></tr>`
      : rows
          .map(
            (r) => `
        <tr>
          <td>${fmtTs(r.createdAt)}</td>
          <td>@${esc(r.adminUsername)}</td>
          <td><span class="badge">${esc(r.action)}</span></td>
          <td>${r.targetUsername ? `@${esc(r.targetUsername)}` : '-'}</td>
          <td><small>${esc(JSON.stringify(r.before))} → ${esc(JSON.stringify(r.after))}</small></td>
          <td>${esc(r.reason)}</td>
        </tr>`
          )
          .join('');
}

async function refreshActiveView(): Promise<void> {
  if (!currentActor) return;
  try {
    if (activeView === 'overview') await refreshOverview();
    else if (activeView === 'users') await loadUsersTable(true);
    else if (activeView === 'matches') await refreshMatchesAndLeaderboard();
    else if (activeView === 'liveops') await refreshLiveOps();
    else if (activeView === 'audit') await refreshAuditLogs();
  } catch (err) {
    console.error('[admin]', err);
    showToast('Gagal memuat data dashboard. Periksa koneksi atau rules Firestore.');
  }
}

function startAdminSession(account: UserAccountDoc): void {
  currentActor = { uid: account.uid, username: account.username };
  meNameEl.textContent = `@${account.username}`;
  gateEl.hidden = true;
  appEl.hidden = false;

  unsubOnline?.();
  unsubMatches?.();

  unsubOnline = subscribeLiveOnlineUsers((users) => {
    const box = document.getElementById('live-players-list');
    if (!box) return;
    box.innerHTML =
      users.length === 0
        ? '<div class="feed-item">Tidak ada pemain online saat ini.</div>'
        : users
            .map(
              (u) =>
                `<div class="feed-item"><span><strong>@${esc(u.username)}</strong> · ${esc(u.deviceType)}</span><span>${esc(u.currentMode)}</span></div>`
            )
            .join('');
  });

  unsubMatches = subscribeLiveMatchLogs((logs) => {
    const box = document.getElementById('live-matches-list');
    if (!box) return;
    box.innerHTML =
      logs.length === 0
        ? '<div class="feed-item">Belum ada match log.</div>'
        : logs
            .map(
              (m) =>
                `<div class="feed-item ${m.suspiciousFlag ? 'is-suspicious' : ''}"><span><strong>@${esc(m.username)}</strong> · ${esc(m.mode)}</span><span>+${m.coinsEarned} koin ${m.suspiciousFlag ? '<span class="badge badge-warn">FLAG</span>' : ''}</span></div>`
            )
            .join('');
  });

  switchView('overview');
}

function stopAdminSession(): void {
  currentActor = null;
  unsubOnline?.();
  unsubMatches?.();
  unsubOnline = null;
  unsubMatches = null;
  appEl.hidden = true;
  gateEl.hidden = false;
}

subscribeAuthState(async (user) => {
  if (!user) {
    stopAdminSession();
    return;
  }
  const acc = await fetchUserAccount(user.uid);
  if (!acc || acc.role !== 'super_admin' || acc.status !== 'active') {
    await logoutUser().catch(() => {});
    stopAdminSession();
    setLoginError('Akun ini tidak memiliki akses Super Admin.');
    return;
  }
  startAdminSession(acc);
});

loginFormEl.addEventListener('submit', async (e) => {
  e.preventDefault();
  setLoginError(null);
  loginBtnEl.disabled = true;
  try {
    const acc = await loginWithUsername(loginUserEl.value, loginPassEl.value, {
      requireSuperAdmin: true,
      lang: 'id',
    });
    loginPassEl.value = '';
    startAdminSession(acc);
  } catch (err) {
    const code = (err as { code?: string })?.code;
    setLoginError(
      code === 'not_admin'
        ? 'Akses ditolak: akun bukan super_admin.'
        : 'Login gagal. Periksa username, password, atau status akun.'
    );
  } finally {
    loginBtnEl.disabled = false;
  }
});

document.getElementById('admin-logout-btn')?.addEventListener('click', async () => {
  const uid = currentActor?.uid;
  stopAdminSession();
  await logoutUser(uid).catch(() => {});
});

document.querySelectorAll<HTMLButtonElement>('#admin-nav .nav-item').forEach((btn) => {
  btn.addEventListener('click', () => {
    const v = btn.dataset.view as AdminView | undefined;
    if (v) switchView(v);
  });
});

document.getElementById('refresh-view-btn')?.addEventListener('click', () => {
  void refreshActiveView();
});

document.querySelectorAll<HTMLButtonElement>('#trend-range-tabs .seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const d = Number(btn.dataset.days) === 30 ? 30 : 7;
    trendDays = d;
    document.querySelectorAll('#trend-range-tabs .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    void refreshOverview();
  });
});

document.getElementById('user-search-btn')?.addEventListener('click', () => void loadUsersTable(true));
document.getElementById('user-status-filter')?.addEventListener('change', () => void loadUsersTable(true));
document.getElementById('user-role-filter')?.addEventListener('change', () => void loadUsersTable(true));
document.getElementById('user-online-filter')?.addEventListener('change', () => void loadUsersTable(true));
document.getElementById('user-sort-select')?.addEventListener('change', () => void loadUsersTable(true));

document.getElementById('users-prev-btn')?.addEventListener('click', () => {
  if (userPageIndex > 0) {
    userPageIndex--;
    void loadUsersTable(false);
  }
});
document.getElementById('users-next-btn')?.addEventListener('click', () => {
  if (lastUserCursor) {
    userPageIndex++;
    userPageCursors[userPageIndex] = lastUserCursor;
    void loadUsersTable(false);
  }
});

document.getElementById('users-tbody')?.addEventListener('click', (e) => {
  const btn = (e.target as Element | null)?.closest<HTMLButtonElement>('[data-open-user]');
  const uid = btn?.dataset.openUser;
  if (uid) void openUserDrawer(uid);
});

document.getElementById('drawer-close-btn')?.addEventListener('click', () => {
  document.getElementById('user-drawer')!.hidden = true;
});
document.getElementById('drawer-close-bg')?.addEventListener('click', () => {
  document.getElementById('user-drawer')!.hidden = true;
});

document.getElementById('match-filter-btn')?.addEventListener('click', () => void refreshMatchesAndLeaderboard());
document.querySelectorAll<HTMLButtonElement>('#admin-lb-tabs .seg-btn').forEach((btn) => {
  btn.addEventListener('click', () => {
    const m = btn.dataset.mode as LeaderboardMode | undefined;
    if (!m) return;
    activeLbMode = m;
    document.querySelectorAll('#admin-lb-tabs .seg-btn').forEach((b) => b.classList.toggle('active', b === btn));
    void refreshMatchesAndLeaderboard();
  });
});

document.getElementById('liveops-form')?.addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentActor || !cachedSysConfig) return;
  const reason = (document.getElementById('cfg-reason-input') as HTMLInputElement).value.trim();
  if (!reason) return;
  const multRaw = Number((document.getElementById('cfg-coin-mult') as HTMLSelectElement).value);
  const nextCfg: SystemConfigDoc = {
    maintenanceMode: (document.getElementById('cfg-maint-toggle') as HTMLInputElement).checked,
    maintenanceMessageId: (document.getElementById('cfg-maint-id') as HTMLTextAreaElement).value.trim(),
    maintenanceMessageEn: (document.getElementById('cfg-maint-en') as HTMLTextAreaElement).value.trim(),
    announcementActive: (document.getElementById('cfg-ann-toggle') as HTMLInputElement).checked,
    announcementId: (document.getElementById('cfg-ann-id') as HTMLTextAreaElement).value.trim(),
    announcementEn: (document.getElementById('cfg-ann-en') as HTMLTextAreaElement).value.trim(),
    registrationOpen: (document.getElementById('cfg-reg-toggle') as HTMLInputElement).checked,
    coinMultiplier: multRaw === 1.5 || multRaw === 2 ? multRaw : 1,
  };
  await adminUpdateSystemConfig(currentActor, cachedSysConfig, nextCfg, reason);
  cachedSysConfig = nextCfg;
  (document.getElementById('cfg-reason-input') as HTMLInputElement).value = '';
  showToast('Pengaturan Live-Ops tersimpan.');
});

document.getElementById('audit-refresh-btn')?.addEventListener('click', () => void refreshAuditLogs());
document.getElementById('audit-action-filter')?.addEventListener('change', () => void refreshAuditLogs());

let adminHoverAudio: HTMLAudioElement | null = null;
let lastAdminHoveredBtn: Element | null = null;
const playAdminHover = (): void => {
  if (!adminHoverAudio) {
    adminHoverAudio = new Audio('/assets/sound/hover.mp3');
    adminHoverAudio.preload = 'auto';
  }
  adminHoverAudio.currentTime = 0;
  adminHoverAudio.volume = 0.5;
  void adminHoverAudio.play().catch(() => {});
};

document.addEventListener('pointerover', (e) => {
  if (e.pointerType !== 'mouse') return;
  const target = e.target as Element | null;
  const btn = target?.closest('button, a.btn-ghost');
  if (!btn || btn === lastAdminHoveredBtn) return;
  if (btn instanceof HTMLButtonElement && btn.disabled) return;
  lastAdminHoveredBtn = btn;
  playAdminHover();
});

document.addEventListener('pointerout', (e) => {
  if (!lastAdminHoveredBtn) return;
  const related = e.relatedTarget as Node | null;
  if (!related || !lastAdminHoveredBtn.contains(related)) {
    lastAdminHoveredBtn = null;
  }
});
