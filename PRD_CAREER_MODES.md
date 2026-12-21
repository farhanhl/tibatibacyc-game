# PRD: Mode Karir Baru — Bike to Work & KOPLING (Kopi Keliling) + Sepeda Khusus KOPLING

## 1. Ringkasan Eksekutif & Tujuan
Saat ini Karir di **Tiba-Tiba Cycling** memiliki 4 mode (`race`, `downhill`, `courier`, `coastal_gravel`) — terdiri dari 3 mode **Perlombaan** dan 1 mode **Cari Uang**.

Pembaruan ini menambahkan **2 mode karir bertema "Cari Uang" khas keseharian Indonesia**, sehingga komposisi karir menjadi **seimbang 3 Perlombaan + 3 Cari Uang** (`CAREER_MODES` total 6 mode):
1. **Bike to Work (`bike_to_work`)**: Berangkat kerja pagi di Bekasi mengejar jam absen kantor/pabrik sebelum `08:00 WIB` demi **Gaji Harian + Bonus Tepat Waktu + Bonus Baju Rapi**.
2. **KOPLING — Kopi Keliling (`kopling`)**: Berjualan kopi saset keliling Bekasi menggunakan **sepeda khusus KOPLING**, berburu titik keramaian, membunyikan bel untuk memanggil pembeli NPC, mengatur stok gelas/air, serta menghindari denda patroli di zona larangan mangkal.
3. **Sepeda Khusus `kopling` (`BikeType = 'kopling'`)**: Sepeda kopi keliling ikonik Indonesia (rangka *step-through* biru, keranjang kawat depan, rak peti kayu belakang berisi galon + pompa, termos air panas, rentengan kopi saset warna-warni, dan kresek merah) dengan aturan **Wajib di mode KOPLING + Pinjaman Juragan gratis jika belum beli**.

---

## 2. Spesifikasi Sepeda Khusus KOPLING (`BikeType = 'kopling'`)

### 2.1 Desain 3D Akurat Mengacu Foto Referensi (`src/bikeModels.ts`)
Dibangun lewat fungsi `buildKopling()` dengan basis ergonomi `buildCommuter()` (posisi duduk tegak santai, `hipY: 1.07`, `torsoExtraTuck: 0.05`, stang lebar melengkung ke belakang):
- **Rangka & Bodi Utama**:
  - Rangka *step-through* klasik warna biru tua/royal (`#1d4ed8`) dengan *double curved down-tube*, penutup rantai (*chainguard*) sewarna rangka, spakbor (*fender*) depan-belakang, dan standar ganda belakang.
  - Kompatibel dengan `applyBikeLivery()`: hanya bagian rangka/spakbor/fork yang berubah saat livery diganti; aksesoris dagangan (galon, termos, kopi saset, kresek) masuk `SKIP_LIVERY_HEX` / dipertahankan warna aslinya.
- **Kokpit & Keranjang Depan**:
  - Stang cruiser lebar dengan grip karet hitam & tuas rem klasik.
  - **Keranjang kawat hitam depan** (`front wire mesh basket` menempel pada `forkParts` agar ikut berbelok bersama stang) berisi kantong plastik transparan + tumpukan gelas cup.
- **Rak Peti Kayu Belakang (`Rear Wooden Coffee Crate`)** terpasang di atas roda belakang (`frameParts`):
  - Peti kayu slatted cokelat natural dengan rangka penyangga ke hub belakang.
  - **Galon Air Biru + Pompa Manual** di bagian depan rak (tepat belakang sadel).
  - **Termos Air Panas** (2 buah warna ikonik: hijau tosca/mint & biru tua) + **Termos Es** di sisi rak.
  - **Rentengan Kopi Saset Warna-Warni** (deretan paket hijau, kuning, merah, biru) digantung di dinding kiri, kanan, dan belakang peti kayu.
  - **Kantong Kresek Merah** menggantung di sisi samping rak sebagai kantong sampah/bungkus.

### 2.2 Karakteristik Fisika & Statistik (`src/hud.ts`, `src/freeroam.ts`, `src/coastalGravelSim.ts`)
Sepeda berat karena muatan galon & termos, tetapi sangat stabil dan tahan banting di jalan kota:
- **HUD Stat Bars**: `speed: 72`, `accel: 76`, `hop: 62`, `agile: 84`
- **Fisika**: Top speed sedikit lebih rendah dari `commuter`, akselerasi sedang, *hop* rendah (beban galon), tetapi **stabilitas tinggi** (tahan guncangan polisi tidur & bantingan ringan).

### 2.3 Aturan Kepemilikan & Unit Pinjaman (Loaner Rule) — `src/progression.ts` & `src/main.ts`
- **Harga di Garage (`BIKE_SHOP_CATALOG`)**: `{ id: 'kopling', cost: 300 }` (bisa dibeli di Shop Garage seperti sepeda lain).
- **Aturan Wajib di Mode KOPLING (`gameMode === 'kopling'`)**:
  - Mode KOPLING **hanya** mengizinkan sepeda `kopling`. Pemilih sepeda di panel persiapan Karir otomatis terkunci pada `KOPLING` saat mode KOPLING aktif.
  - **Jika pemain BELUM membeli `kopling`**:
    - Pemain **tetap bisa langsung main mode KOPLING** dengan status **"Unit Pinjaman Juragan" (`Loaner Unit`)**.
    - Di UI persiapan Karir muncul badge info (`UNIT PINJAMAN JURAGAN · Beli di Garage untuk bebas pakai & +15% Omzet`).
    - Livery memakai standar pabrik; pemain yang sudah membeli mendapat **`+15% Bonus Sepeda Sendiri`** agar terasa positif.
    - Saat keluar dari mode KOPLING (pindah ke Free Roam / Race / Mode lain), sepeda aktif otomatis kembali ke `getSelectedBike()` milik pemain (tidak pernah bocor keluar mode KOPLING).
  - **Jika pemain SUDAH membeli `kopling`**:
    - Dapat dipakai **bebas di semua mode** (Free Roam, Road Race, Bike to Work, Courier, Coastal Gravel, Downhill), bisa ganti **Frame Livery**, dan otomatis mendapat **`+15% Bonus Sepeda Sendiri`** di mode KOPLING.
- **Anti-Bypass di Free Roam**: `Rak Sepeda` di Free Roam hanya memutar `unlockedBikes` (tidak memunculkan `kopling` jika belum dibeli).

---

## 3. Spesifikasi Mode Karir 1: `Bike to Work` (`bike_to_work`)

### 3.1 Konsep & Tema
Simulasi realistis berangkat kerja pagi di Bekasi (**07:15 → 08:00 WIB**). Pemain berangkat dari area perumahan/kampung menuju salah satu **Tujuan Kerja** yang diacak per sesi (Kawasan Pabrik `factory.glb`, Gedung Perkantoran `large-building.glb`, RS Bekasi `hospital.glb`, atau Stasiun LRT Jabodebek) di atas peta `FreeRoamWorld` yang padat jam sibuk pagi.

### 3.2 Inti Gameplay & Mekanik Utama (`src/bikeToWorkSim.ts`)
1. **Jam Absen Digital (Countdown Real-Time)**:
   - Waktu di HUD tampil seperti jam kerja nyata (misal `07:20` melaju menuju batas absen `08:00` — durasi real ~110–135 detik tergantung rute).
   - **Tiba sebelum `07:45`**: Bonus *Early Bird* (+Koin).
   - **Tiba `07:45–08:00`**: Tepat waktu (Gaji Penuh).
   - **Lewat `08:00`**: Terlambat (potongan gaji progresif / gagal jika lewat batas toleransi `08:15`).
2. **Meter Kerapian Baju (`Neatness / Outfit Meter`: `100%`)**:
   - Menjaga seragam/kemeja kerja tetap bersih & tidak lecek:
     - Kena **genangan air / becekan** tanpa *bunnyhop* atau terlalu kencang → `-18%` (*Cipratan Lumpur*).
     - **Menabrak kendaraan / jatuh / serempet motor** → `-22%` (*Baju Kotor / Lecet*).
     - **Ngebut/Sprint terus-terusan saat stamina merah** → berkurang perlahan (`-3%/dtk`, *Keringetan*).
     - Lewat **Pos Angin/Teduh** atau menjaga kecepatan stabil di jalur sepeda hijau (`jalur sepeda`) menjaga kerapian tetap utuh.
3. **Tantangan Jam Sibuk Pagi Bekasi**:
   - **Bus Trans Bekasi (`bus.glb`)** aktif berhenti & menaik-turunkan penumpang di halte (`bus-shelter.glb`) — pemain harus waspada saat menyalip dari kanan atau membunyikan bel.
   - **Zona Macet & Proyek Jalan** (memakai `traffic-cone.glb` & `triangle-sign-board-warning.glb`) → memaksa pemain mengambil **Gang Tikus (Shortcut)** atau *bunnyhop* trotoar.
   - **Optional Side-Task: "Beli Kopi Pagi / Sarapan"** (1 titik `coffee-shop.glb` / `april-mart.glb` searah rute): jika pemain sempat berhenti singkat (`1.5 detik` di zona merah GTA-style) untuk *grab-and-go* kopi pagi → **+35% Stamina + Bonus Mood Kerja (`+40 Koin`)**.
4. **Rute & Checkpoint**:
   - Terdiri dari **3–4 Checkpoint Penunjuk Arah** (titik persimpangan utama + pin minimap & panah navigasi) menuju **Gerbang Absen Kantor** (marker GTA-style merah-hijau menyala).
   - Pilihan sepeda bebas (semua sepeda yang sudah dimiliki pemain; sepeda `commuter` dan `seli` mendapat bonus *Neatness Resistance* 25% lebih tahan cipratan karena spakbor).

### 3.3 Sistem Penilaian, Medali & Gaji (Koin Gowes)
| Komponen Pendapatan | Nilai Koin Gowes |
| :--- | :---: |
| **Gaji Harian (Sampai Tujuan)** | `+90` Koin |
| **Bonus Tepat Waktu / Early Bird** | `+30` s.d. `+70` Koin (berdasarkan sisa waktu sebelum `08:00`) |
| **Bonus Baju Rapi (`Neatness >= 80%`)** | `+50` Koin (`>= 60%`: `+25` Koin) |
| **Bonus Kopi Pagi (Opsional)** | `+40` Koin |
| **Bonus Tanpa Jatuh & Jalur Sepeda** | `+25` Koin |
- **Medali**:
  - **GOLD (Karyawan Teladan)**: Tepat waktu (`<= 07:52`) + `Neatness >= 80%`
  - **SILVER (Tepat Waktu)**: Sampai sebelum `08:00` + `Neatness >= 50%`
  - **BRONZE (Hampir Telat)**: Sampai sebelum batas akhir `08:15`

---

## 4. Spesifikasi Mode Karir 2: `KOPLING (Kopi Keliling)` (`kopling`)

### 4.1 Konsep & Tema
Simulasi cari uang sebagai pedagang **Kopi Keliling (KOPLING)** di jalanan Bekasi selama **1 Shift Jualan (180 detik / 3 menit)** menggunakan sepeda khusus `kopling`. Alih-alih mengantar paket dari A ke B seperti Courier, pemain harus **membaca peta keramaian (Hotspot), memanggil pembeli dengan bel, mengelola stok gelas, dan menghindar dari patroli penertiban**.

### 4.2 Inti Gameplay & Mekanik Utama (`src/koplingSim.ts`)
1. **Sistem Hotspot Keramaian Dinamis (Berpindah-Pindah)**:
   - Setiap waktu ada **2–3 Hotspot Aktif** di peta `FreeRoamWorld` (ditandai lingkaran pulsing kuning-emas di trotoar + ikon cangkir/pin pada minimap):
     - **Halte Trans Bekasi** (ramai saat bus `bus.glb` lewat/berhenti — *Surge 1.5×*)
     - **Depan Pabrik Kawasan (`factory.glb`)** — jam istirahat pekerja (`male-constructionworker.glb`)
     - **Depan Rumah Sakit (`hospital.glb`)** & **Alun-Alun Bekasi**
     - **Area Perkantoran / Taman Kota / Bundaran**
   - Setiap hotspot punya **Demand Bar** (kapasitas 4–7 pembeli) & durasi aktif (~45–60 detik) sebelum sepi dan berpindah ke lokasi lain agar pemain aktif keliling kota.
2. **Mekanik Jualan: Berhenti di Trotoar + Bunyikan Bel (`[H]` / Tombol Bel)**:
   - Pemain merapat ke zona mangkal di **trotoar tepi jalan** (kecepatan `< 4 km/h`), lalu membunyikan **Bel Sepeda (`kring-kring`)**.
   - **Animasi & Feedback Hidup**:
     - 3–5 NPC pembeli (`ALL_POLY_CHARACTER_PATHS`, grounded tepat di permukaan trotoar `Y = 0.16`) berjalan mendekat ke sepeda, lalu muncul progress transaksi cepat (`~1.2 detik` per gelas), efek suara koin, dan animasi NPC memegang `soda-cup.glb`.
     - **Combo / Rush Streak**: melayani pelanggan berturut-turut tanpa pindah/gagal membangun multiplier `×1.0 → ×1.5 → ×2.0` untuk harga per gelas.
     - **Permintaan Menu Cepat**: Kopi Hitam / Kopi Susu / Es Kopi (otomatis terlayani saat berhenti di zona, dengan variasi tip tambahan saat cuaca `gerimis` -> *Kopi Panas Laris +25%* atau `cerah` -> *Es Kopi Laris*).
3. **Manajemen Stok (`Cup & Water Stock`: Maks `10 Gelas`)**:
   - Setiap transaksi mengurangi `1` stok gelas (terlihat jelas di HUD bar `STOK KOPI: 7 / 10`).
   - Jika stok tinggal `<= 2`, HUD berkedip pengingat untuk **Restock** di salah satu titik **Agen / Minimarket (`april-mart.glb` / `convenience-store.glb` / `street-kiosk.glb`)** (pin biru di minimap).
   - Masuk ke zona restock selama `2.0 detik` → mengisi stok penuh kembali ke `10/10` dengan biaya kulakan kecil (gratis di modal awal sehingga pemain tidak pernah rugi minus).
4. **Tantangan Patroli & Zona Larangan Mangkal (`Patrol Alert`)**:
   - Beberapa titik strategis (misal depan gerbang protokol Jl. Ahmad Yani / bundaran) berlabel **Zona Ramai Berisiko (Omzet `1.5×`, tapi diawasi Patroli)**.
   - Mobil patroli (`patrol-car.glb`) + petugas (`police-officer.glb`) berpatroli secara berkala di jalan protokol (tampil di minimap sebagai pin biru-merah berkedip).
   - Jika pemain mangkal terlalu dekat saat patroli mendekat (`< 24m`), muncul peringatan **`AWAS PATROLI! Pindah Lokasi!`** dengan timer `4 detik`:
     - **Berhasil kabur/gowes pergi** sebelum waktu habis → aman + bonus adrenalin.
     - **Tertangkap mangkal di zona larangan** → kena teguran/denda (`-35` poin omzet + reset streak, bukan *game over*).

### 4.3 Sistem Omzet, Medali & Koin Gowes
- Setiap gelas terjual: `+15` s.d. `+28` poin omzet (tergantung *Hotspot Surge*, *Streak*, & cuaca).
- Konversi akhir shift ke **Koin Gowes**:
  - `baseCoins = Math.round(totalRevenue * 0.65)` (rata-rata `120–260` Koin per sesi 3 menit, seimbang dengan `Courier` dan `Race`).
  - **Owner Bonus (`+15%`)**: otomatis aktif jika pemain sudah membeli sepeda `kopling` di Garage.
- **Medali**:
  - **GOLD (Juragan Kopling)**: `>= 18` gelas terjual / omzet `>= 360`
  - **SILVER (Laris Manis)**: `>= 12` gelas terjual / omzet `>= 230`
  - **BRONZE (Balik Modal)**: `>= 6` gelas terjual / omzet `>= 110`

---

## 5. Kepatuhan Wajib Terhadap `AGENTS.md`

| Aturan `AGENTS.md` | Penerapan Konkret pada Bike to Work & KOPLING |
| :--- | :--- |
| **§1. Orientasi `+Z` Front Standard** | Tidak ada GLB baru yang dibutuhkan (seluruh prop memakai PolyMolly GLBs terverifikasi `+Z`: `april-mart.glb`, `coffee-shop.glb`, `bus-shelter.glb`, `bus.glb`, `patrol-car.glb`, `police-officer.glb`, `traffic-cone.glb`, `triangle-sign-board-warning.glb`, `soda-cup.glb`). Semua penempatan grid Free Roam menggunakan `rotY ∈ {0, Math.PI, ±Math.PI*0.5}`. |
| **§2. Zero-Overlap & Footprint** | Setiap zona mangkal, titik restock, pos kopi, dan rintangan proyek wajib divalidasi terhadap `freeRoamWorld.aabbs` & `freeRoamWorld.circles` (tidak pernah spawn menembus bangunan, ruko, atau pohon). |
| **§3. Jalur Sepeda Kiri & Trotoar** | Seluruh zona mangkal KOPLING, pos absen Bike to Work, dan NPC pembeli ditempatkan rapi di sisi trotoar kiri (`Y = 0.16m`) dengan kaki menyentuh permukaan trotoar (tidak tenggelam atau menghalangi lajur kendaraan). |
| **§4. Asset Pipeline & Performa** | 100% PolyMolly GLBs (nol NPC/pohon prosedural lama), semua kendaraan patroli/bus memiliki pengemudi duduk (`attachSeatedPolyCharacter`), tidak menambah satu pun aset ke `BOOT_POLY_ASSET_PATHS`. |
| **§5. Marker Interaksi & UI Responsif** | Zona mangkal, restock, kopi pagi, dan gerbang absen menggunakan pulsing GTA-style ring+cylinder (`radius: 2.4–2.7m`). Semua elemen `.garage-card` mempertahankan `flex-shrink: 0`, font mobile `>= 16px`, tombol aksi tidak melayang di atas 3D preview, seluruh ikon memakai **Lucide** (`Briefcase`, `Coffee`, `Clock`, `ShieldAlert`, `Sparkles`). |
| **§6. Build & Git Hygiene** | Verifikasi wajib `npm run build` (`tsc --noEmit && vite build`) nol error; tidak commit/push sebelum diminta. |
| **§7. Bilingual 100% (EN Default + ID)** | Nol string hardcoded di `index.html` atau TS. Seluruh judul mode, HUD (`Jam Absen`, `Kerapian`, `Stok Kopi`, `Hotspot`, `Awas Patroli`, `Unit Pinjaman`), toast, ringkasan hasil, dan deskripsi sepeda `kopling` wajib memiliki pasangan 1:1 di `EN` dan `ID` pada `src/i18n.ts`. |
| **§8. Lazy Loading & Atomic Mode Switching** | Tambahkan `BIKE_TO_WORK_POLY_ASSET_PATHS = FREEROAM_POLY_ASSET_PATHS` dan `KOPLING_POLY_ASSET_PATHS = FREEROAM_POLY_ASSET_PATHS` di `src/polyMollyAssets.ts`, daftarkan di `MODE_PREP_CONFIG` (`src/main.ts`), dan arahkan semua perpindahan mode melalui `prepareAndSwitchMode()` dengan `modeSwitching` lock, off-screen init (`group.visible = false` sebelum `scene.add`), rollback aman, serta kompatibel dengan `weather.applyAtmosphere()`. |
| **§9. Terrain Grounding & Connected Barriers** | Semua NPC pembeli, petugas patroli, dan marker di-ground ke ketinggian trotoar/aspal masing-masing titik `(x, z)` (tidak memakai `player.y` atau hardcode melayang); jika ada pita/barrier zona proyek di Bike to Work, sambungkan post-to-post mengikuti kontur jalan. |

---

## 6. Arsitektur File & Rencana Implementasi Bertahap

| Fase | File Terdampak | Cakupan Pekerjaan |
| :--- | :--- | :--- |
| **Fase 1: Sepeda `kopling` & Progresi** | `src/types.ts`, `src/bikeModels.ts`, `src/progression.ts`, `src/hud.ts`, `src/freeroam.ts`, `src/coastalGravelSim.ts`, `src/courierSim.ts` | Tambah `BikeType = ... \| 'kopling'` dan `GameMode = ... \| 'bike_to_work' \| 'kopling'`. Implementasi `buildKopling()` dengan detail lengkap (keranjang depan, peti kayu, galon+pompa, termos, rentengan kopi saset, kresek merah), tambah ke `BIKE_SHOP_CATALOG` (`cost: 300`), fisika & stat HUD. |
| **Fase 2: Simulasi `Bike to Work`** | `src/bikeToWorkSim.ts` *(baru)* | Rute kantor pagi Bekasi, jam absen `07:15–08:00`, *Neatness Meter* (penalti genangan/tabrakan/sprint berlebih), zona proyek/macet, opsional *Grab Coffee*, minimap pins, perhitungan gaji & medali. |
| **Fase 3: Simulasi `KOPLING`** | `src/koplingSim.ts` *(baru)* | Hotspot keramaian dinamis (termasuk sinergi halte bus Trans Bekasi), mekanik jualan berbasis bel `[H]` + NPC pembeli mendekat + pegang `soda-cup.glb`, stok `10` gelas + titik restock `april-mart`/`street-kiosk`, patroli & peringatan zona terlarang, perhitungan omzet + `+15% Owner Bonus`. |
| **Fase 4: Integrasi Mode, UI HUD & Bilingual** | `src/polyMollyAssets.ts`, `src/main.ts`, `src/hud.ts`, `src/i18n.ts`, `index.html`, `src/style.css` | Tambah `bike_to_work` & `kopling` ke `CAREER_MODES` & `MODE_PREP_CONFIG` (`prepareAndSwitchMode`), terapkan aturan **Wajib Sepeda KOPLING + Unit Pinjaman** (beserta restore sepeda saat keluar mode), bangun HUD bar ringkas untuk masing-masing mode (Jam/Kerapian & Stok/Omzet/Patroli), lengkapi 100% terjemahan EN + ID. |
| **Fase 5: Verifikasi & Polish** | `npm run build` + QA visual & gameplay | Cek `tsc --noEmit && vite build` lulus 0 error, cek prop sepeda `kopling` tidak menembus kaki/tangan cyclist saat mengayuh & berbelok, cek tidak ada overlap/tenggelam di Free Roam map, dan cek responsif mobile. |

---

## 7. Kriteria Penerimaan (Acceptance Criteria)
1. **Sepeda KOPLING (`kopling`)** tampil akurat menyerupai foto referensi (rangka biru *step-through*, keranjang kawat depan, peti kayu belakang, galon + pompa, termos, rentengan kopi saset, kresek merah), tangan di stang, kaki di pedal, dan dapat dibeli di **Garage** seharga `300` Koin Gowes.
2. Pemain yang **belum membeli** sepeda `kopling` tetap dapat memainkan mode **KOPLING** menggunakan unit pinjaman (otomatis terpasang hanya di mode KOPLING, dan kembali ke sepeda milik pemain saat pindah mode).
3. Mode **KOPLING** tidak mengizinkan sepeda lain selain `kopling`; pemain yang **sudah membeli** `kopling` bebas memakainya di mode lain dan mendapat `+15% Bonus Sepeda Sendiri` di mode KOPLING.
4. Mode **Bike to Work** berjalan lengkap dari `07:15` menuju tujuan kantor dengan *Neatness Meter*, tantangan jam sibuk & genangan, opsional kopi pagi, serta payout Gaji + Bonus Koin Gowes.
5. Mode **KOPLING** berjalan lengkap dengan hotspot berpindah, pemanggilan pembeli pakai bel sepeda, NPC pembeli mendekat, stok gelas + restock di minimarket/warung, dan sistem patroli zona larangan.
6. Seluruh perpindahan mode melewati `prepareAndSwitchMode()` tanpa tumpang tindih world, semua UI 100% bilingual (**EN + ID**) di `src/i18n.ts`, dan `npm run build` lulus bersih.
