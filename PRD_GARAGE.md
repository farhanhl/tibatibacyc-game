# PRD: Dedicated 3D Garage & Starter Unlock Progression

## 1. Ringkasan Eksekutif & Tujuan
Saat ini seluruh **5 sepeda** dan **8 karakter** langsung terbuka sejak awal, sedangkan tampilan kustomisasi (`#garage`) hanya menumpang di pinggir jalan map Race/Free Roam/Downhill setelah klik `PLAY`.

Pembaruan ini menghadirkan:
1. **Menu `GARAGE` khusus di Main Menu** (tepat di bawah `PLAY`).
2. **Map 3D Garage khusus (`GarageWorld`)** bergaya bengkel sepeda modern dengan 7 properti dekorasi baru yang sudah disiapkan + pencahayaan studio dari `work-lamp.glb`.
3. **Sistem Progresi & Pembelian Berbasis Koin Gowes**: pemain baru memulai dengan **1 sepeda starter** + **2 karakter starter (1 pria, 1 wanita)** + **1 livery standar**, lalu membeli sepeda, karakter, dan livery lainnya di Garage menggunakan Koin Gowes dari bermain.

---

## 2. Alur Navigasi & Pengalaman Pengguna (UX Flow)

### 2.1 Main Menu (`index.html` `#main-menu-home`)
Urutan tombol menu utama menjadi:
1. **PLAY** (`btn-primary`, ikon `Play`) → Membuka pemilih mode (**RACE**, **DOWNHILL**, **FREE ROAM**).
2. **GARAGE** (`btn-secondary`, ikon `Wrench`) → Membuka **Map 3D Garage** (`phase = 'shop_garage'`), menampilkan saldo Koin Gowes, preview 3D sepeda + karakter di dalam bengkel, serta panel beli/ganti **Sepeda**, **Karakter**, dan **Livery**.
3. **SETTINGS** (`btn-secondary`, ikon `Settings`) → Pengaturan grafis, bahasa, bel, kontrol.
4. **EXIT** (`btn-secondary menu-btn-exit`, ikon `LogOut`).

### 2.2 Perbedaan Alur `GARAGE` vs `PLAY`
- **Masuk via `GARAGE` (Main Menu)**:
  - Masuk ke **Map 3D Garage (`GarageWorld`)**.
  - Pemain bisa melihat pratinjau 3D semua **Sepeda (5)**, **Karakter (8)**, dan **Livery (6)** - termasuk yang masih terkunci.
  - Item **terbuka**: klik kartu/tombol untuk langsung **Pakai (`Equipped`)** dan tersimpan permanen di `localStorage`.
  - Item **terkunci**: tetap tampil sebagai **pratinjau 3D** di ruangan garasi (sepeda berganti di stand, karakter memainkan animasi emote/wave, stat bar berubah), tetapi berstatus **`PREVIEW · BUY {cost}`**. Klik untuk membeli jika Koin Gowes cukup (efek suara koin + toast konfirmasi + langsung terpasang); jika kurang, muncul toast `Butuh {cost} Koin Gowes!`.
  - Saat klik **`BACK`** keluar dari Garage, apabila pemain sedang melihat item yang belum dibeli, loadout otomatis dikembalikan ke kombinasi terakhir yang sudah dimiliki (`selectedBike`, `selectedCyclist`, `selectedLivery`).
- **Masuk via `PLAY` → Pilih Mode (Race / Downhill / Free Roam)**:
  - Langsung memakai loadout aktif dari Garage.
  - Pada layar persiapan mode (Pre-Ride Briefing):
    - Menampilkan ringkasan loadout aktif (Sepeda, Karakter, Livery) + tombol pintas **`OPEN GARAGE`** jika ingin ganti/beli dulu.
    - Atau tetap menyediakan pemilih cepat **khusus item yang sudah dimiliki** + pengaturan spesifik mode (Race: jumlah lap `2/3/5`; Free Roam: `Offline` / `Online Host & Join`).
- **Aturan Anti-Bypass di Free Roam**:
  - Interaksi **`Rak Sepeda` (`[E] Tukar Sepeda`)** di Free Roam hanya memutar/menukar di antara sepeda yang sudah ada di `unlockedBikes`. Jika pemain baru punya 1 sepeda, muncul toast info untuk membeli sepeda tambahan di Garage.

---

## 3. Sistem Progresi & Ekonomi Koin Gowes

### 3.1 Loadout Starter Pemain Baru
| Kategori | Terbuka di Awal (Gratis) | Total Tersedia |
| :--- | :--- | :--- |
| **Sepeda** | **1 Sepeda**: `seli` *(Sepeda Lipat)* | 5 |
| **Karakter** | **2 Karakter (1 Pria + 1 Wanita)**: `cyclist-1` (**Raka**) & `cyclist-female-1` (**Nadia**) | 8 (4 Pria, 4 Wanita) |
| **Frame Livery** | **1 Livery**: `default` (*Factory*) | 6 |
| **Suara Bel** | **1 Bel**: `classic` | 3 |

### 3.2 Katalog Harga (Dikalibrasi dengan Penghasilan Koin Eksisting)
Penghasilan Koin Gowes saat ini: Race podium `40–180` (+`60` KOM), Downhill `~40–220`, Club Race Free Roam `35–250`, Segmen `30–80`, Misi `45`, Foto `25`, Kopi `20`, Duel Online `100`.

**A. Katalog Sepeda (`BIKE_SHOP_CATALOG` di `src/progression.ts`)**
| ID | Nama | Peran / Karakteristik | Harga (Koin) | Estimasi Main |
| :--- | :--- | :--- | :---: | :--- |
| `seli` | **Folding Bike (Seli)** | Starter lincah & akselerasi cepat | **0 (Starter)** | Awal |
| `fixie` | **Fixie** | Lincah, ringan, bunnyhop tinggi | **250** | ~2 balapan |
| `roadbike` | **Roadbike** | Top speed tertinggi di jalan aspal & flyover | **350** | ~3 balapan |
| `gravel` | **Gravel Bike** | Stabil di jalur tanah, hutan kota & jalan campuran | **450** | ~3–4 balapan |
| `mtb` | **Mountain Bike (MTB)** | Suspensi tangguh, optimal untuk Downhill & lompatan | **600** | ~4–5 balapan |

**B. Katalog Karakter (`CYCLIST_SHOP_CATALOG` di `src/progression.ts`)**
| ID | Nama | Gender | Harga (Koin) |
| :--- | :--- | :--- | :---: |
| `cyclist-1` | **Raka** | Pria | **0 (Starter)** |
| `cyclist-female-1` | **Nadia** | Wanita | **0 (Starter)** |
| `cyclist-2` | **Bima** | Pria | **180** |
| `cyclist-female-2` | **Sinta** | Wanita | **180** |
| `cyclist-3` | **Dimas** | Pria | **240** |
| `cyclist-female-3` | **Clara** | Wanita | **240** |
| `cyclist-4` | **Fajar** | Pria | **320** |
| `cyclist-female-4` | **Putri** | Wanita | **320** |

**C. Katalog Livery (`LIVERY_CATALOG` - `src/progression.ts`)**
- `default` (`0`), `merah_putih` (`120`), `stealth_carbon` (`180`), `bekasi_gold` (`250`), `neon_mint` (`300`), `sunset_coral` (`400`).

### 3.3 Skema Penyimpanan & Migrasi `localStorage`
Perluas `ProgressionData` di `src/progression.ts` (tetap kompatibel mundur dengan `tibatiba_progress_v1` agar saldo koin & livery lama pemain tidak hilang):
```ts
export interface ProgressionData {
  coins: number;
  unlockedBikes: BikeType[];          // default: ['seli']
  selectedBike: BikeType;             // default: 'seli'
  unlockedCyclists: CyclistId[];      // default: ['cyclist-1', 'cyclist-female-1']
  selectedCyclist: CyclistId;         // default: 'cyclist-1'
  unlockedLiveries: BikeLiveryId[];   // default: ['default']
  selectedLivery: BikeLiveryId;       // default: 'default'
  unlockedBells: BellStyleId[];       // default: ['classic']
  selectedBell: BellStyleId;          // default: 'classic'
}
```
- Helper baru di `src/progression.ts`: `isBikeUnlocked()`, `unlockOrSelectBike()`, `getSelectedBike()`, `isCyclistUnlocked()`, `unlockOrSelectCyclist()`, `getSelectedCyclist()`.
- Validasi otomatis: jika `selectedBike` tidak ada di `unlockedBikes` (misal dari save lama `tibatiba_cyclist_v1`), fallback aman ke starter (`'seli'` / `'cyclist-1'`).

---

## 4. Desain Map 3D Garage (`src/garageWorld.ts`)

### 4.1 Konsep Visual & Dimensi Ruangan
Ruangan bengkel sepeda indoor bergaya **Workshop Industrial Modern ("Tiba-Tiba Bike Workshop")** berukuran **`12m (lebar X) × 5.2m (tinggi Y) × 10m (kedalaman Z)`**, terisolasi di `garageWorldGroup` (terpisah dari `raceWorldGroup`, `freeRoamWorld`, dan `downhillWorld` sehingga perpindahan instan & ringan).

- **Lantai**: Beton epoksi abu-abu gelap matte (`roughness: 0.55`) dengan garis keselamatan kuning-hitam di pinggir dan **platform pameran sepeda (turntable pad)** bundar diameter `3.2m` di titik pusat `(0, 0.04, 0)` dengan cincin tepi aksen merah-oranye halus.
- **Dinding & Struktur**:
  - Dinding belakang (`z = -4.6`): panel beton industrial + garis merah aksen + papan neon/emissive **`TIBA-TIBA GARAGE`**.
  - Dinding kiri (`x = -5.6`): pintu rolling door logam abu-abu tertutup sebagian + papan pegboard perkakas.
  - Dinding kanan (`x = +5.6`): jendela bengkel kaca frosted dengan sinar pagi lembut masuk + rak sepeda dinding / `bike-rack.glb`.
  - Langit-langit (`y = 5.2`): balok baja (truss) + 2 lampu plafon LED strip memanjang.
- **Pencahayaan Studio Garage** (aktif hanya saat di `GarageWorld`, menggantikan/menyesuaikan cahaya outdoor):
  - `HemisphereLight` hangat-netral (`#dbeafe` / `#334155`, intensity `1.0`).
  - Key `SpotLight` studio dari arah `work-lamp.glb` kiri-depan (`#fff3d6`) menyorot frame sepeda & karakter.
  - Rim `PointLight` lembut dari belakang-kanan (`#93c5fd`) untuk memisahkan siluet sepeda & karakter dari dinding belakang.

### 4.2 Spesifikasi & Penempatan 7 Aset Dekorasi Baru
Semua 7 GLB memiliki **0 animasi**, ukuran ringan (**total ~305 KB**), dan wajib didaftarkan ke `POLY_UTILITIES` di `src/polyMollyAssets.ts` serta `BOOT_POLY_ASSET_PATHS` (agar masuk `CacheStorage` & siap instan saat klik `GARAGE`).

| Aset GLB | Ukuran Asli (`W × H × D` m) | File Size | Arah Front Native | Penempatan Presisi di `GarageWorld` |
| :--- | :---: | :---: | :---: | :--- |
| `public/assets/object/utilities/roller-cabinet.glb` | `0.84 × 1.00 × 0.51` | `72.5 KB` | **`+Z`** *(drawers di `z=+0.23`)* | 2 unit di dinding belakang-kiri `(-2.5, 0, -3.6)` & `(-1.55, 0, -3.6)`, `rotY = 0` (laci menghadap ke depan ruangan) |
| `public/assets/object/utilities/toolbox.glb` | `0.45 × 0.28 × 0.24` | `42.3 KB` | **`+Z`** | 1 unit **di atas** `roller-cabinet` kiri `(-2.55, 1.00, -3.58)`, `rotY = 0.18`; 1 unit di lantai dekat meja servis `(2.45, 0, -2.95)`, `rotY = -0.45` |
| `public/assets/object/utilities/oil-can.glb` | `0.30 × 0.28 × 0.14` | `24.7 KB` | **`+Z`** *(spout `+X`)* | 1 unit **di atas** `roller-cabinet` kanan `(-1.35, 1.00, -3.55)`, `rotY = 0.35`; 1 unit di rak tengah `tray-cart` |
| `public/assets/object/utilities/tray-cart.glb` | `0.78 × 0.99 × 0.50` | `49.9 KB` | **`+Z`** | 1 unit troli servis di kanan-belakang turntable `(2.15, 0, -1.65)`, `rotY = -0.58` (serong ke arah sepeda) |
| `public/assets/object/utilities/spanner-set.glb` | `0.40 × 0.04 × 0.25` | `30.3 KB` | **`+Z`** | 1 unit **di atas rak atas** `tray-cart` (`y = 0.85`), sejajar rotasi troli; 1 unit di atas `roller-cabinet` kanan `(-1.68, 1.00, -3.55)` |
| `public/assets/object/utilities/nut-tray.glb` | `0.14 × 0.03 × 0.14` | `23.3 KB` | **`+Z`** | 1 unit **di atas rak atas** `tray-cart` di sebelah `spanner-set` (`y = 0.85`); 1 unit di atas `roller-cabinet` kiri |
| `public/assets/object/utilities/work-lamp.glb` | `0.80 × 1.81 × 1.01` | `42.2 KB` | **`+Z`** *(heads di `y=1.70`, kabel di `-Z`)* | 2 unit tripod lampu sorot di kiri-depan `(-2.95, 0, 1.55)` & kanan-belakang `(3.15, 0, -2.85)`, keduanya dirotasi menghadap pusat turntable `(0, 0, 0)` + mesh `heads` dibuat emissive hangat menyala! |

**Dekorasi Pendukung (Aset Eksisting)**:
- `bike-rack.glb` (`3.04 × 0.99 × 1.67 m`) di sisi kanan ruangan `(3.7, 0, 0.8)`, `rotY = -Math.PI * 0.5` (menghadap tengah).
- `street-bench.glb` di sudut kiri-depan `(-4.2, 0, -1.4)`, `rotY = Math.PI * 0.5` sebagai bangku tunggu bengkel.
- `helmet.glb` diletakkan rapi di atas `roller-cabinet` atau rak bengkel.

---

## 5. Posisi Karakter, Sepeda, & Kamera di Garage
- **Sepeda Preview**: berada di pusat turntable `(0, 0.04, 0)`, sudut sedikit serong (`rotY ≈ 0.35 rad`) agar frame, roda, dan livery terlihat jelas.
- **Karakter Preview (`WalkingRiderMesh`)**: berdiri **di depan-samping sepeda** (tidak terhalang sepeda), sedikit menghadap kamera; otomatis memainkan animasi **wave / emote** setiap kali berganti karakter atau membeli karakter baru.
- **Kamera Interaktif & Fokus Cerdas**:
  - Framing responsif desktop & mobile: menggeser posisi fokus sedikit ke kiri pada layar lebar agar tidak tertutup panel `.garage-card` di kanan, dan ke atas pada mobile portrait.
  - **Drag / Swipe Orbit**: pemain bisa menggeser (drag mouse / swipe jari di area 3D) untuk memutar kamera melihat sepeda & karakter dari berbagai sudut (`yaw` ±180°, `pitch` terbatas agar tidak menembus lantai/dinding).
  - **Auto-Focus Preset per Tab**:
    - Tab **Bike**: sudut 3/4 penuh menampilkan sepeda + karakter.
    - Tab **Character**: kamera sedikit lebih dekat & fokus ke karakter.
    - Tab **Livery**: kamera sedikit lebih dekat ke rangka (frame) sepeda agar warna & aksen livery terlihat tajam.

---

## 6. Desain UI Panel Garage (Desktop & Mobile)
- Mematuhi aturan UI di `AGENTS.md`:
  - `flex-shrink: 0` pada semua elemen anak `.garage-card` agar tidak penyok saat di-scroll.
  - Tombol aksi bagian bawah (`BUY` / `EQUIP` / `BACK`) **statis di dalam kartu**, tidak melayang di atas preview 3D.
  - Font input mobile `>= 16px`.
  - Seluruh ikon menggunakan **Lucide** (`Wrench`, `Bike`, `User`, `Palette`, `Lock`, `Check`, `Coins`, `ArrowLeft`).
- **Tab Kategori Ringkas di dalam `.garage-card`** (untuk mode Shop Garage):
  - `[ BIKE ]` · `[ CHARACTER ]` · `[ LIVERY ]` - membuat tampilan jauh lebih bersih dan tidak perlu scroll panjang di layar HP.
  - Header menampilkan judul **`GARAGE`** + badge saldo **`Koin Gowes`** + badge progres koleksi (`1/5`, `2/8`, `1/6`).
  - Pada item terkunci: tampilkan ikon gembok (`Lock`), harga koin, dan tombol aksi utama berubah menjadi **`BUY · {cost} COINS`** (berwarna aksen jika koin cukup, atau nonaktif/redup jika koin belum cukup); pada item terbuka tampil **`EQUIPPED`** atau **`EQUIP`**.
  - **Lokalisasi Bilingual 100% (EN default + ID)** di `src/i18n.ts`: tambah kunci baru (`menu_garage`, `garage_tab_bike`, `garage_tab_char`, `garage_tab_livery`, `garage_shop_sub`, `garage_locked_buy`, `garage_equipped`, `garage_equip`, `garage_open_shortcut`, `toast_rack_need_bike`, dll.) dengan paritas 1:1 EN + ID.

---

## 7. Arsitektur File & Rencana Implementasi Bertahap

| Fase | File Terdampak | Pekerjaan Utama |
| :--- | :--- | :--- |
| **Fase 1: Progresi & Ekonomi** | `src/progression.ts`, `src/types.ts`, `src/freeroam.ts` | Tambah `BIKE_SHOP_CATALOG`, `CYCLIST_SHOP_CATALOG`, state `unlockedBikes`/`unlockedCyclists`/`selectedBike`/`selectedCyclist`, fungsi unlock/buy, dan batasi `bike-rack` Free Roam ke sepeda yang sudah dimiliki. |
| **Fase 2: Aset & `GarageWorld` 3D** | `src/polyMollyAssets.ts`, `src/garageWorld.ts` *(baru)*, `AGENTS.md` | Daftarkan 7 GLB baru ke `POLY_UTILITIES` & `AGENTS.md`, aktifkan glow pada `work-lamp.glb` (`heads`), bangun kelas `GarageWorld` lengkap dengan ruangan bengkel, turntable, pencahayaan studio, dan penempatan presisi seluruh 7 dekorasi + `bike-rack`. |
| **Fase 3: Main Menu, UI & Kamera Garage** | `index.html`, `src/style.css`, `src/i18n.ts`, `src/hud.ts`, `src/main.ts` | Tambah tombol `GARAGE` di Main Menu, sambungkan `phase = 'shop_garage'` ke `GarageWorld`, buat tab Bike/Character/Livery dengan preview-before-buy + beli koin + revert saat keluar, kamera drag-orbit & auto-focus, dan pisahkan pre-ride briefing saat `PLAY`. |
| **Fase 4: Verifikasi & Polish** | Build + QA Desktop & Mobile | Verifikasi `npm run build` (`tsc --noEmit && vite build`), cek tidak ada prop melayang/tumpang tindih di `GarageWorld`, cek alur beli → equip → reload browser tetap tersimpan, dan cek responsif mobile. |

---

## 8. Kriteria Penerimaan (Acceptance Criteria)
1. Pemain baru (tanpa `localStorage`) hanya memiliki **1 sepeda starter**, **2 karakter starter (Raka & Nadia)**, dan **1 livery standar**.
2. Main Menu menampilkan tombol **`GARAGE`** di antara `PLAY` dan `SETTINGS`.
3. Klik **`GARAGE`** menampilkan ruangan **Map Garage 3D** lengkap dengan seluruh 7 dekorasi baru (`toolbox`, `spanner-set`, `nut-tray`, `oil-can`, `work-lamp`, `roller-cabinet`, `tray-cart`) terpasang rapi tanpa tumpang tindih atau melayang.
4. Pemain bisa mem-preview 3D semua sepeda, karakter, dan livery; item terkunci tidak dapat dipakai untuk bermain sebelum dibeli dengan Koin Gowes.
5. Pembelian mengurangi Koin Gowes, membuka item secara permanen di `localStorage`, dan langsung bisa dipakai di mode **Race**, **Free Roam**, dan **Downhill**.
6. Seluruh teks UI baru mendukung **EN (default) + ID** di `src/i18n.ts` dan lulus `npm run build` tanpa error.
