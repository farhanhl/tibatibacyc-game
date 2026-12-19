# PRD: Sistem Akun Pemain (Auth + Cloud Save) & Super Admin Dashboard - Tiba-Tiba Cycling

## 1. Ringkasan Eksekutif & Visi Produk

Saat ini seluruh progres pemain **Tiba-Tiba Cycling** (saldo Koin Gowes, sepeda/karakter/helm/warna/livery yang terbuka di `src/progression.ts`, serta rekor terbaik balapan di `src/types.ts`) hanya tersimpan secara lokal di `localStorage` browser (`tibatiba_progress_v1` dan `tibatiba_cyc_save_v1`). Akibatnya:
- Progres hilang jika pemain berganti perangkat atau menghapus cache browser.
- Tidak ada identitas resmi pemain (nama di Free Roam Online masih bebas diketik tanpa kepemilikan unik).
- Tidak ada papan peringkat global yang terverifikasi maupun visibilitas terhadap aktivitas pemain.
- Pengelola game (*Super Admin*) belum memiliki dashboard untuk memantau statistik harian, mengelola akun pemain, menangani kecurangan, atau mengatur status layanan (*maintenance* / pengumuman).

Pembaruan ini mengubah **Tiba-Tiba Cycling** menjadi game web berbasis akun yang serius dengan:
1. **Wajib Akun (Login & Register dengan Username + Password)** menggunakan **Firebase Authentication** + **Cloud Firestore** dengan jaminan **username unik (anti-duplikat)**.
2. **Cloud Save & Migrasi Otomatis**: seluruh progresi dan rekor pemain tersinkronisasi otomatis ke Firestore, termasuk migrasi satu kali dari `localStorage` lama saat pendaftaran pertama.
3. **Telemetri Match & Leaderboard Global**: pencatatan hasil balapan/shift dan pemantauan aktivitas bermain secara *real-time*.
4. **Super Admin Dashboard (`/admin`)**: aplikasi web terpisah (Vite multi-page) untuk memantau KPI game, mencari/mengedit/ban/reset akun pemain, moderasi leaderboard, pengaturan *Live-Ops*, dan *Audit Log*.

### 1.1 Konfigurasi Firebase Project & Praktik Keamanan
- **Target Project**: `tibatibacyc-game`
  ```ts
  const firebaseConfig = {
    apiKey: "AIzaSyDkJsw5UXOwqbHFWukkhs9RVRkaGuXsBPo",
    authDomain: "tibatibacyc-game.firebaseapp.com",
    projectId: "tibatibacyc-game",
    storageBucket: "tibatibacyc-game.firebasestorage.app",
    messagingSenderId: "722451505507",
    appId: "1:722451505507:web:9c7c61dfee8377d38f7356",
  };
  ```
- **Stack Target**:
  - Firebase JS SDK v11+ modular (`firebase/app`, `firebase/auth`, `firebase/firestore`) - *tree-shakeable* agar ukuran bundle game tetap ramping.
  - Vite multi-page build (`index.html` untuk game utama, `admin.html` untuk Super Admin Dashboard).
  - Vercel rewrite di `vercel.json`: `/admin` → `/admin.html`.
- **Catatan Keamanan Konfigurasi Client**:
  - Nilai `firebaseConfig` bersifat publik secara desain untuk aplikasi web client-side, namun saat implementasi tetap disarankan memindahkannya ke environment variable Vite (`VITE_FIREBASE_*`) dengan fallback config project agar rapi antar-environment.
  - Batasi **HTTP Referrers** untuk `apiKey` di Google Cloud Console hanya ke domain produksi (`https://tibatibacyc-game.vercel.app/*`, `https://www.tibatibacyc.my.id/*`, `https://tibatibacyc-game.firebaseapp.com/*`) dan `http://localhost:*` untuk development.
  - **Batas keamanan sebenarnya** ditegakkan oleh **Firebase Authentication** dan **Firestore Security Rules (`firestore.rules`)**, bukan oleh kerahasiaan `firebaseConfig`.

---

## 2. Sistem Autentikasi Pemain (Wajib Login & Register)

Pemain **wajib** memiliki akun dan login terlebih dahulu sebelum dapat masuk ke **Main Menu**, **Garage**, maupun mode bermain apa pun.

### 2.1 Aturan Username, Anti-Duplikat & Password
- **Format Username**:
  - Panjang **3–16 karakter**.
  - Karakter yang diizinkan hanya huruf, angka, dan garis bawah (`^[a-zA-Z0-9_]{3,16}$`), tidak boleh mengandung spasi atau simbol lain.
  - Unik secara **case-insensitive**: `Budi_99` dan `budi_99` dianggap **sama** melalui field normalisasi `usernameLower = username.trim().toLowerCase()`. `username` asli tetap disimpan untuk keperluan tampilan UI.
- **Daftar Username Terlarang (*Reserved Usernames*)**:
  - Ditolak di sisi validasi client dan/atau rules: `admin`, `superadmin`, `super_admin`, `root`, `moderator`, `mod`, `system`, `support`, `staff`, `tibatiba`, `tibatibacyc`, `official`, `owner`, `developer`.
- **Aturan Password**:
  - Minimal **6 karakter** (memenuhi standar minimum Firebase Auth; UI merekomendasikan 8+ karakter).
  - Pada form **Register**, wajib ada kolom **Konfirmasi Password** yang harus sama persis.
  - Tersedia tombol ikon mata (*Show/Hide Password*) di semua kolom password.

### 2.2 Arsitektur Autentikasi Aman (Tanpa Menyimpan Password di Firestore)
Untuk memenuhi kebutuhan UX **"daftar & login hanya pakai Username + Password"** sekaligus menjaga standar keamanan industri:
1. **TIDAK PERNAH menyimpan password** (baik plaintext maupun hash manual) di dokumen Firestore.
2. **Firebase Authentication (Email/Password Provider)** tetap menjadi mesin autentikasi resmi dengan *synthetic internal email*:
   - `internalEmail = `${usernameLower}@accounts.tibatibacyc.local``
   - Nilai ini **100% tersembunyi** dari UI pemain. Pemain hanya melihat dan mengisi kolom **Username** dan **Password**.
3. **Jaminan Anti-Duplikat Ganda (*Dual-Layer Uniqueness*)**:
   - **Lapis 1 (Firebase Auth)**: email `${usernameLower}@accounts.tibatibacyc.local` hanya bisa terdaftar satu kali.
   - **Lapis 2 (Firestore Lock Document)**: koleksi `usernames/{usernameLower}` menyimpan `{ uid, username, createdAt }`. Firestore Security Rules mewajibkan `!exists(/databases/$(database)/documents/usernames/$(usernameLower))` saat `create`.

### 2.3 Alur Register & Login
- **Alur Register (Atomik + Rollback Aman)**:
  1. Validasi format `username`, cek daftar *reserved*, cek kecocokan `password` & `confirmPassword`.
  2. Cek `system_config/global.registrationOpen` - jika ditutup oleh Super Admin, tampilkan pesan bahwa registrasi sedang ditutup sementara.
  3. Cek cepat ketersediaan `usernames/{usernameLower}` via `getDoc` untuk feedback instan sebelum membuat user Auth.
  4. Panggil `createUserWithEmailAndPassword(auth, internalEmail, password)`.
  5. Jalankan `writeBatch` / `runTransaction` Firestore secara atomik untuk membuat:
     - `usernames/{usernameLower}`
     - `users/{uid}` (role: `'player'`, status: `'active'`, progression awal/hasil migrasi, stats awal)
     - Increment `daily_metrics/{YYYY-MM-DD}.newUsers`
  6. **Rollback jika langkah 5 gagal**: jika penulisan Firestore gagal (misal race condition username), panggil `deleteUser(cred.user)` agar tidak ada akun Firebase Auth yatim tanpa dokumen Firestore, lalu tampilkan pesan error yang jelas.
- **Alur Login**:
  1. Normalisasi `usernameLower` → bentuk `internalEmail`.
  2. Panggil `signInWithEmailAndPassword(auth, internalEmail, password)`.
  3. Baca `users/{uid}`.
  4. Cek `status`: jika `status === 'banned'`, langsung panggil `signOut(auth)` dan tampilkan alasan ban (`banReason`) kepada pengguna.
  5. Cek `system_config/global.maintenanceMode`: jika aktif dan `role !== 'super_admin'`, tahan akses masuk dengan layar informasi maintenance.
  6. Perbarui `lastLoginAt`, `lastSeenAt`, `isOnline: true`, dan increment `sessionCount`.

### 2.4 Fitur Akun Pemain di Dalam Game
- **Auth Gate Overlay (`#auth-gate`)**:
  - Tampil di atas backdrop wallpaper sebelum Main Menu saat `auth.currentUser == null`.
  - Memiliki tab **LOGIN** dan **REGISTER**, dukungan switcher bahasa **EN / ID** langsung di layar login, pesan error bilingual yang spesifik (`Username sudah dipakai`, `Username atau password salah`, dll.), serta indikator loading saat memproses.
- **Profile Bar di Main Menu**:
  - Menampilkan badge `@username`, saldo **Koin Gowes**, tombol **Ganti Password** (meminta password lama via `reauthenticateWithCredential` lalu `updatePassword`), dan tombol **Logout** (`isOnline: false` + `signOut`).
- **Migrasi Satu Kali dari `localStorage` Lama**:
  - Jika pemain yang baru mendaftar memiliki data lama di `localStorage` (`tibatiba_progress_v1` / `tibatiba_cyc_save_v1`) dan belum pernah dimigrasikan, sistem menawarkan/melakukan impor otomatis ke akun baru dengan **validasi batas wajar** (ID item dicek terhadap katalog resmi, koin dibatasi nilai aman, lalu flag `migratedFromLocal: true` dicatat).
- **Integrasi Nama ke Free Roam Online**:
  - Input nama pemain di Free Roam Online (`#mp-player-name`) otomatis diisi dengan `@username` akun resmi (dan dikunci/disinkronkan) agar identitas pemain di room multiplayer konsisten.
- **Real-Time Account & Live-Ops Listener (`onSnapshot`)**:
  - Listener pada `users/{uid}`: jika Super Admin mengubah `status` menjadi `'banned'` saat pemain sedang bermain, game langsung menghentikan sesi, keluar dari room/balapan, melakukan `signOut`, dan menampilkan alasan ban.
  - Listener pada `system_config/global`: menampilkan banner pengumuman komunitas secara *live* di Main Menu, atau mengarahkan ke layar maintenance jika mode pemeliharaan diaktifkan.

---

## 3. Skema Database Cloud Firestore

### 3.1 `usernames/{usernameLower}`
Dokumen pengunci keunikan username (kunci dokumen = `usernameLower`, huruf kecil).
```ts
interface UsernameLockDoc {
  uid: string;
  username: string;   // casing asli untuk tampilan
  createdAt: Timestamp;
}
```

### 3.2 `users/{uid}`
Dokumen utama profil, progresi, statistik, dan telemetri akun.
```ts
interface UserAccountDoc {
  uid: string;
  username: string;
  usernameLower: string;
  role: 'player' | 'super_admin';
  status: 'active' | 'banned';
  banReason: string | null;
  bannedAt: Timestamp | null;
  bannedBy: string | null; // uid admin

  // Telemetri & sesi
  createdAt: Timestamp;
  lastLoginAt: Timestamp;
  lastSeenAt: Timestamp;
  isOnline: boolean;
  currentMode: 'menu' | 'race' | 'freeroam' | 'downhill' | 'courier' | 'coastal_gravel' | 'shop_garage';
  totalPlaySeconds: number;
  totalMatches: number;
  sessionCount: number;
  deviceType: 'desktop' | 'mobile';
  preferredLang: 'en' | 'id';
  suspiciousFlagsCount: number;

  // Progresi Garasi (1:1 dengan ProgressionData di src/progression.ts)
  progression: {
    coins: number;
    unlockedBikes: BikeType[];
    selectedBike: BikeType;
    unlockedCyclists: CyclistId[];
    selectedCyclist: CyclistId;
    unlockedLiveries: BikeLiveryId[];
    selectedLivery: BikeLiveryId;
    unlockedBells: BellStyleId[];
    selectedBell: BellStyleId;
    unlockedHelmets: HelmetId[];
    selectedHelmet: HelmetId;
    unlockedHelmetColors: HelmetColorId[];
    selectedHelmetColor: HelmetColorId;
    showHelmet: boolean;
  };

  // Rekor & Statistik Mode (1:1 dengan SaveData di src/types.ts + tambahan)
  stats: {
    bestTime: number | null;
    bestRank: number | null;
    racesWon: number;
    downhillBestTime: number | null;
    downhillBestSplits: number[];
    downhillMedal: DownhillMedal | null;
    courierBestDeliveries: number;
    courierBestScore: number;
    courierMedal: DownhillMedal | null;
    gravelBestTime: number | null;
    gravelBestRank: number | null;
    gravelWins: number;
    totalDistanceKm: number;
    totalCoinsEarned: number;
  };
}
```

### 3.3 `match_logs/{matchId}`
Mencatat setiap sesi balapan/shift yang diselesaikan pemain untuk monitoring, audit anti-cheat, dan riwayat per akun.
```ts
interface MatchLogDoc {
  uid: string;
  username: string;
  mode: 'race' | 'downhill' | 'courier' | 'coastal_gravel' | 'freeroam';
  bike: BikeType;
  rank: number | null;
  laps: number | null;
  finishTime: number | null; // detik
  score: number | null;      // khusus courier
  deliveries: number | null; // khusus courier
  medal: DownhillMedal | null;
  coinsEarned: number;
  distanceKm: number;
  deviceType: 'desktop' | 'mobile';
  suspiciousFlag: string | null; // misal 'impossible_time' | 'coin_spike' | null
  createdAt: Timestamp;
}
```

### 3.4 `leaderboards/{mode}/entries/{uid}`
Papan peringkat global terbaik per pemain untuk masing-masing mode kompetitif (`race`, `downhill`, `courier`, `coastal_gravel`).
```ts
interface LeaderboardEntryDoc {
  uid: string;
  username: string;
  bike: BikeType;
  bestTime: number | null;   // untuk race, downhill, coastal_gravel (asc)
  bestScore: number | null;  // untuk courier (desc)
  bestDeliveries: number | null;
  medal: DownhillMedal | null;
  updatedAt: Timestamp;
}
```

### 3.5 `daily_metrics/{YYYY-MM-DD}`
Agregat KPI harian agar halaman Overview Admin Dashboard tidak perlu membaca ribuan dokumen `users`/`match_logs` setiap kali dibuka.
```ts
interface DailyMetricsDoc {
  date: string; // '2026-12-19'
  newUsers: number;
  matchesPlayed: number;
  matchesByMode: {
    race: number;
    downhill: number;
    courier: number;
    coastal_gravel: number;
    freeroam: number;
  };
  coinsEarned: number;
  coinsSpent: number;
  updatedAt: Timestamp;
}
```

### 3.6 `system_config/global`
Pengaturan *Live-Ops* terpusat yang dibaca game dan dikelola dari Admin Dashboard.
```ts
interface SystemConfigDoc {
  maintenanceMode: boolean;
  maintenanceMessageEn: string;
  maintenanceMessageId: string;
  announcementActive: boolean;
  announcementEn: string;
  announcementId: string;
  coinMultiplier: 1 | 1.5 | 2;
  registrationOpen: boolean;
  updatedAt: Timestamp;
  updatedBy: string; // uid admin
}
```

### 3.7 `admin_audit_logs/{logId}`
Log permanen (*append-only*) setiap aksi sensitif yang dilakukan Super Admin.
```ts
interface AdminAuditLogDoc {
  adminUid: string;
  adminUsername: string;
  action:
    | 'adjust_coins'
    | 'update_unlocks'
    | 'ban_user'
    | 'unban_user'
    | 'reset_progression'
    | 'reset_stats'
    | 'change_role'
    | 'delete_leaderboard_entry'
    | 'update_system_config';
  targetUid: string | null;
  targetUsername: string | null;
  before: Record<string, unknown> | null;
  after: Record<string, unknown> | null;
  reason: string;
  createdAt: Timestamp;
}
```

### 3.8 Composite Indexes (`firestore.indexes.json`)
- `users`: `(status ASC, lastSeenAt DESC)`, `(role ASC, createdAt DESC)`, `(isOnline ASC, lastSeenAt DESC)`
- `match_logs`: `(uid ASC, createdAt DESC)`, `(mode ASC, createdAt DESC)`, `(suspiciousFlag ASC, createdAt DESC)`
- `leaderboards/{mode}/entries`: `(bestTime ASC)` / `(bestScore DESC)`
- `admin_audit_logs`: `(createdAt DESC)`, `(targetUid ASC, createdAt DESC)`

---

## 4. Keamanan & Firestore Security Rules (`firestore.rules`)

> **Catatan Implementasi**: Saat kode diimplementasikan nanti, pembuatan/pembaruan `firestore.rules` wajib didelegasikan ke subagent spesialis `firestore-rules-author` sesuai aturan proyek.

### 4.1 Prinsip Zero-Trust & Least Privilege
1. **Helper `isSignedIn()`, `isActiveUser()`, dan `isSuperAdmin()`**:
   - `isSuperAdmin()` memeriksa dokumen `users/$(request.auth.uid)` memiliki `role == 'super_admin'` dan `status == 'active'`.
2. **`usernames/{usernameLower}`**:
   - `get`: diizinkan untuk cek ketersediaan saat register.
   - `list`: **DILARANG (`false`)** agar daftar seluruh username tidak bisa di-scrape secara massal.
   - `create`: hanya jika `isSignedIn()`, `!exists(...)`, `request.resource.data.uid == request.auth.uid`, dan `usernameLower` cocok dengan regex valid + bukan daftar *reserved*.
   - `update`, `delete`: hanya `isSuperAdmin()` (atau `false` untuk pemain biasa).
3. **`users/{uid}`**:
   - `get`: pemilik akun (`request.auth.uid == uid`) atau `isSuperAdmin()`.
   - `list`: **hanya `isSuperAdmin()`** (pemain biasa tidak bisa mengambil seluruh daftar user).
   - `create`: hanya `request.auth.uid == uid`, `request.resource.data.role == 'player'`, `request.resource.data.status == 'active'`, dan `usernameLower` cocok dengan dokumen lock miliknya.
   - `update` (pemain biasa): wajib `request.auth.uid == uid`, `resource.data.status == 'active'`, dan **wajib** memakai `request.resource.data.diff(resource.data).affectedKeys().hasOnly(['lastLoginAt', 'lastSeenAt', 'isOnline', 'currentMode', 'totalPlaySeconds', 'totalMatches', 'sessionCount', 'deviceType', 'preferredLang', 'progression', 'stats'])`. Pemain **tidak pernah** bisa mengubah `role`, `status`, `banReason`, `bannedAt`, `bannedBy`, `uid`, `username`, atau `usernameLower`.
   - Validasi integritas progresi pada `update` pemain: `progression.coins >= 0`, tipe array valid, dan jika selisih kenaikan koin dalam satu write melebihi ambang wajar, ditolak rules.
   - `update` & `delete` penuh: diizinkan untuk `isSuperAdmin()` (dengan proteksi agar Super Admin tidak menghapus atau mendemosi akun miliknya sendiri secara tidak sengaja).
4. **`match_logs/{matchId}`**:
   - `create`: hanya `isActiveUser()` dengan `request.resource.data.uid == request.auth.uid` dan `coinsEarned >= 0 && coinsEarned <= 1000`.
   - `read`: pemilik log (`resource.data.uid == request.auth.uid`) atau `isSuperAdmin()`.
   - `update`, `delete`: hanya `isSuperAdmin()`.
5. **`leaderboards/{mode}/entries/{uid}`**:
   - `read`: `isSignedIn()` (agar seluruh pemain bisa melihat papan peringkat global).
   - `create`, `update`: `isActiveUser() && request.auth.uid == uid`.
   - `delete`: hanya `isSuperAdmin()`.
6. **`daily_metrics/{date}`**:
   - `read`: hanya `isSuperAdmin()`.
   - `create`, `update`: `isActiveUser()` dengan validasi increment non-negatif (atau dikelola agregat), `delete`: `false`.
7. **`system_config/global`**:
   - `get`: publik / `isSignedIn()` (dibutuhkan untuk menampilkan status maintenance/registrasi).
   - `write`: hanya `isSuperAdmin()`.
8. **`admin_audit_logs/{logId}`**:
   - `read`, `create`: hanya `isSuperAdmin()` dengan `request.resource.data.adminUid == request.auth.uid`.
   - `update`, `delete`: **DILARANG (`false`)** - bersifat *append-only* agar jejak audit tidak dapat dimanipulasi.

### 4.2 Prosedur Bootstrap Super Admin (Aman)
- **Dilarang keras** melakukan *hardcode* password admin di client atau menyediakan tombol/API "Daftar sebagai Admin".
- Prosedur resmi aktivasi Super Admin pertama:
  1. Daftarkan akun pertama melalui halaman Register game biasa (misal username `farhan_admin`).
  2. Buka **Firebase Console → Firestore Database → `users/{uid}`** (atau jalankan script lokal Firebase Admin SDK sekali pakai), lalu ubah field `role` dari `'player'` menjadi `'super_admin'`.
  3. Login dengan akun tersebut di `/admin` untuk mulai mengelola user dan dapat mempromosikan akun admin lain dari dashboard.

---

## 5. Super Admin Dashboard (`/admin`)

### 5.1 Arsitektur Terpisah (Zero Overhead untuk Pemain)
- Dashboard dibangun sebagai entry point Vite terpisah:
  - `admin.html` + `src/admin/main.ts` + `src/admin/admin.css`
  - Konfigurasi `build.rollupOptions.input` di `vite.config.ts` (`main: 'index.html'`, `admin: 'admin.html'`).
  - Rewrite di `vercel.json`: `/admin` dan `/admin/` diarahkan ke `/admin.html`.
- Dengan pemisahan ini, bundle pemain game utama tidak terbebani kode UI dashboard admin, dan sebaliknya dashboard admin tidak memuat Three.js / aset 3D game.
- **Auth Guard Dashboard**:
  - Layar login khusus Super Admin (Username + Password).
  - Setelah login berhasil, sistem memverifikasi `users/{uid}.role === 'super_admin' && status === 'active'`. Jika bukan Super Admin, akses langsung ditolak dan sesi di-`signOut`.

### 5.2 Lima Modul Utama Dashboard

#### Modul 1: Overview & Monitoring Live
- **KPI Cards**:
  - Total User Terdaftar
  - Pemain Online Saat Ini (`isOnline == true` dan `lastSeenAt` dalam 3 menit terakhir)
  - Pendaftar Baru Hari Ini & 7 Hari Terakhir
  - Total Match Selesai Hari Ini & Total Keseluruhan
  - Total Koin Gowes Beredar
- **Visualisasi & Grafik**:
  - Tren pendaftar baru & jumlah match (7 / 30 hari terakhir dari `daily_metrics`).
  - Distribusi mode paling sering dimainkan (*Road Race*, *Downhill*, *Courier Rush*, *Coastal Gravel*, *Free Roam*).
  - Rasio perangkat pemain (*Desktop* vs *Mobile*).
- **Live Activity Feed (`onSnapshot`)**:
  - Daftar pemain yang sedang aktif bermain beserta mode saat ini (`currentMode`).
  - Stream 25 `match_logs` terbaru secara *real-time* (menandai otomatis jika ada `suspiciousFlag`).

#### Modul 2: Manajemen User
- **Tabel User Interaktif**:
  - Pencarian cepat berdasarkan `username` (prefix query pada `usernameLower`).
  - Filter berdasarkan `status` (`Semua` / `Active` / `Banned`), `role` (`All` / `Player` / `Super Admin`), dan status `Online`.
  - Sorting berdasarkan `createdAt`, `lastSeenAt`, `coins`, atau `totalMatches`, lengkap dengan *cursor pagination* (`limit` + `startAfter`).
- **Drawer / Halaman Detail User**:
  - Informasi akun: `@username`, `uid`, `role`, `status`, tanggal daftar, login terakhir, total jam main, perangkat.
  - Statistik lengkap ke-4 mode kompetitif + total jarak Free Roam.
  - Status inventaris garasi (sepeda, karakter, helm, warna helm, livery, bel).
  - Riwayat 20 `match_logs` terakhir milik user tersebut.
- **Aksi Super Admin (Semua Wajib Alasan & Tercatat di Audit Log)**:
  1. **Kelola Koin Gowes**: tambah, kurangi, atau atur nominal koin secara langsung.
  2. **Kelola Item Garasi**: buka atau kunci kembali item tertentu (sepeda, karakter, helm, warna, livery, bel) untuk hadiah event atau koreksi akun.
  3. **Ban / Unban User**: isi `banReason` → user langsung tertendang secara *real-time* jika sedang bermain dan tidak bisa login kembali sampai di-unban.
  4. **Reset Progresi / Reset Rekor**: mengembalikan saldo/item ke starter atau menghapus rekor curang (dilengkapi modal konfirmasi ketik ulang username target).
  5. **Ubah Role (`player` ↔ `super_admin`)**: dilengkapi pengaman agar admin tidak bisa mendemosi akunnya sendiri.

#### Modul 3: Match Logs & Moderasi Leaderboard
- Daftar log balapan/shift dengan filter mode, username, dan filter khusus **"Mencurigakan (`suspiciousFlag != null`)"**.
- **Deteksi Anti-Cheat Otomatis (Heuristic Flagging)** saat pencatatan match:
  - Menandai `suspiciousFlag` jika catatan waktu finis di luar batas fisik game (misal Road Race 2 lap `< 45 detik`, Downhill `< 35 detik`, Coastal Gravel 2 lap `< 45 detik`) atau perolehan koin dalam 1 match melebihi batas maksimum mode.
- Aksi moderator: hapus entry curang dari `leaderboards/{mode}/entries/{uid}` dan/atau hapus/tandai `match_logs`, disertai opsi langsung Ban user terkait.

#### Modul 4: Live-Ops & Kontrol Game
- **Maintenance Mode**: saklar ON/OFF + editor pesan bahasa Inggris & Indonesia. Jika aktif, pemain biasa melihat layar maintenance, sedangkan `super_admin` tetap dapat masuk ke game untuk pengujian.
- **Pengumuman Global**: saklar ON/OFF + teks pengumuman komunitas EN & ID (tampil sebagai banner di Main Menu secara *real-time*, misal info mabar akhir pekan Tiba-Tiba Cycling).
- **Kontrol Registrasi**: saklar buka/tutup pendaftaran akun baru.
- **Event Coin Multiplier**: pengali koin global (`1x`, `1.5x`, `2x`) untuk event akhir pekan komunitas.

#### Modul 5: Audit Log
- Tabel kronologis *read-only* seluruh aksi admin (`waktu`, `adminUsername`, `action`, `targetUsername`, `ringkasan before → after`, `reason`), dengan filter per jenis aksi dan admin.

---

## 6. Cloud Save Sync, Offline Resilience & Performa

Untuk menjaga pengalaman bermain 60 FPS yang mulus sekaligus hemat kuota read/write Firestore:
1. **Modul `src/cloudSave.ts`**:
   - **Cache Memori + Debounced Sync (1.500 ms)**: perubahan ringan (seperti ganti sepeda/warna/helm terpilih atau toggle tampilkan helm) di-debounce 1.5 detik sebelum ditulis ke Firestore.
   - **Immediate Flush**: pembelian item baru di Garage, penyelesaian balapan/shift, perolehan koin, atau event `visibilitychange` (`hidden`) / `pagehide` langsung memicu penulisan segera ke Firestore.
   - **Optimistic UI**: interaksi di Garage tetap instan di memori lokal sambil menyinkronkan di latar belakang.
2. **Offline Persistence Firestore**:
   - Aktifkan `initializeFirestore(app, { localCache: persistentLocalCache({ tabManager: persistentMultipleTabManager() }) })` agar koneksi seluler yang tersendat tidak memutus gameplay.
3. **Presence Heartbeat Hemat Kuota**:
   - Update `lastSeenAt` + `currentMode` hanya setiap **60 detik** saat tab aktif (bukan setiap frame), plus update `isOnline: false` saat logout atau tab ditutup.

---

## 7. Dukungan Bilingual (EN + ID) & Anti-Slop Copy

Sesuai aturan proyek (`AGENTS.md` Rule 7), seluruh teks antarmuka pemain untuk sistem akun (Auth Gate, Profile Bar, Ganti Password, pesan error validasi, status ban, maintenance, banner pengumuman, dan Leaderboard) wajib tersedia 1:1 dalam bahasa **Inggris (`en`, default)** dan **Indonesia (`id`)** di `src/i18n.ts`.

### Contoh Key Baru di `src/i18n.ts`
- **Auth Gate & Profil**: `auth_tab_login`, `auth_tab_register`, `auth_username`, `auth_password`, `auth_confirm_password`, `auth_btn_login`, `auth_btn_register`, `auth_logout`, `auth_change_pw`, `auth_old_pw`, `auth_new_pw`, `auth_pw_updated`, `auth_migrate_ok`.
- **Validasi & Error**: `auth_err_username_format`, `auth_err_username_reserved`, `auth_err_username_taken`, `auth_err_pw_short`, `auth_err_pw_mismatch`, `auth_err_wrong_creds`, `auth_err_banned`, `auth_err_reg_closed`, `auth_err_network`.
- **Live-Ops**: `maintenance_title`, `maintenance_default_msg`, `announcement_badge`.

Seluruh copy ditulis ringkas, jelas, natural, bebas buzzword AI, dan tanpa em-dash (`-`).

---

## 8. Rencana Implementasi Bertahap & Acceptance Criteria

### Fase 1: Pondasi Firebase, Auth Gate, Cloud Save & Security Rules
- Tambah dependensi `firebase` di `package.json`.
- Buat `src/firebase.ts`, `src/auth.ts`, dan `src/cloudSave.ts`.
- Integrasikan UI `#auth-gate` & Profile Bar di `index.html`, `src/style.css`, `src/i18n.ts`, dan `src/main.ts`.
- Hubungkan `src/progression.ts` dan `SaveData` ke cloud state + migrasi satu kali dari `localStorage`.
- Buat `firestore.rules` (via subagent `firestore-rules-author`) dan `firestore.indexes.json`.

### Fase 2: Telemetri Match, Leaderboard Global & Live-Ops Listener
- Catat `match_logs`, `daily_metrics`, dan `leaderboards/{mode}/entries/{uid}` di akhir setiap sesi Road Race, Downhill, Courier Rush, Coastal Gravel, dan Free Roam.
- Terapkan detector `suspiciousFlag` ringan untuk rekor tidak wajar.
- Aktifkan `onSnapshot` untuk status ban real-time, maintenance mode, banner pengumuman, dan `coinMultiplier`.
- Sinkronkan `@username` akun resmi ke Free Roam Online (`mp-player-name`).

### Fase 3: Super Admin Dashboard (`/admin`)
- Setup Vite multi-page (`vite.config.ts`, `admin.html`, `vercel.json` rewrite `/admin`).
- Bangun `src/admin/main.ts` & `src/admin/admin.css` dengan 5 modul: Overview Live, Manajemen User, Match & Leaderboard Moderation, Live-Ops, dan Audit Log.

### Fase 4: Hardening & Opsional Server-Side (Firebase Blaze)
- Jika proyek menggunakan paket Blaze, tambahkan Cloud Functions untuk:
  - Custom claims `super_admin` di Firebase Auth token.
  - Hard-delete akun dari Firebase Authentication saat Super Admin menghapus akun permanen.
  - Validasi skor/koin server-side dan aktivasi **Firebase App Check (reCAPTCHA v3)**.

### Acceptance Criteria (Kriteria Lulus)
1. `./node_modules/.bin/tsc --noEmit && ./node_modules/.bin/vite build` lulus tanpa error untuk bundle game utama maupun `/admin`.
2. Pemain tidak bisa masuk ke Main Menu atau mode bermain sebelum login; register hanya meminta `Username` + `Password` (+ konfirmasi).
3. Pendaftaran username duplikat (termasuk beda huruf kapital, misal `Raka` vs `raka`) ditolak dengan pesan jelas dan tidak meninggalkan akun yatim di Firebase Auth.
4. Progresi koin, sepeda, karakter, helm, warna helm, livery, dan rekor balapan tersinkron ke Firestore dan tetap utuh saat login dari browser/perangkat lain.
5. `firestore.rules` menolak modifikasi `role`, `status`, atau `users` milik orang lain oleh akun `player` biasa.
6. Akun `player` biasa ditolak masuk ke `/admin`; hanya akun `super_admin` yang dapat memantau KPI, mengedit koin/item, mem-ban user (terkeluar *real-time*), mengatur maintenance/pengumuman, dan melihat Audit Log.
