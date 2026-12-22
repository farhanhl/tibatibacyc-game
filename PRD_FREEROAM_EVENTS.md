# PRD: Free Roam Random Events & Gravel Loop 1-Lap

**Target Mode**: Free Roam Offline Solo (`gameMode === 'freeroam' && !courierMode && !isOnline`)  
**Cakupan Perubahan**:
1. Mengubah **Gravel Loop Club Race** dari 2 putaran menjadi **1 putaran (1 lap)**.
2. Menambahkan **Sistem Random Event Dinamis** di Free Roam (`src/modes/freeroam/freeRoamEvents.ts`) dengan 3 event baru:
   - **Kejar Maling Sepeda** (`bike_thief`)
   - **Kejar Kucing Oren Kabur** (`runaway_cat`)
   - **Jumat Berkah** (`jumat_berkah`)

---

## 1. Ringkasan & Prinsip Desain
- **Zero Asset Bloat**: Seluruh visual event menggunakan model 3D PolyMolly dan audio yang sudah ada di `FREEROAM_POLY_ASSET_PATHS` (`CyclistMesh`, `POLY_CHARACTERS.*`, `POLY_ANIMALS.cat`, `POLY_UTILITIES.hamburger`, `POLY_UTILITIES.sodaCup`) serta `src/audio/audio.ts` — tidak menambah file `.glb` baru ke `BOOT_POLY_ASSET_PATHS`.
- **Terintegrasi dengan Kota Bekasi**: Setiap koordinat spawn, rute kabur, arena kejaran, dan titik antar dipastikan bebas dari AABB bangunan, bebas kanal air, dan di-grounding ke ketinggian permukaan aktual (`isOnSidewalk(x, z) ? 0.22 : 0.05` atau elevasi paving/taman).
- **Eksklusif Solo Offline**: Random event hanya muncul di Free Roam Offline agar tidak berbenturan dengan sinkronisasi multiplayer online atau mode karir kota (`courier`, `bike_to_work`, `kopling`).
- **Bilingual Penuh (ID + EN)**: Semua teks UI, prompt `[E]`, banner HUD, kompas, dan toast wajib memiliki key 1:1 di `src/core/i18n.ts` tanpa kalimat kaku/berlebihan.

---

## 2. Perubahan Gravel Loop Menjadi 1 Putaran (1 Lap)

| File | Lokasi / Simbol | Perubahan |
| :--- | :--- | :--- |
| `src/modes/freeroam/freeroam.ts` | `buildRaceClubHubs()` (`~L1135–1139`) | Ubah `badge: 'GRAVEL LOOP · 2 LAPS'` → `'GRAVEL LOOP · 1 LAP'` dan `laps: 2` → `laps: 1`. |
| `src/modes/freeroam/freeroam.ts` | `startClubRace()` (`~L9868`) | Ubah `const totalLaps: 1 | 2 = kind === 'bekasi_loop' ? 1 : 2;` → `const totalLaps: 1 = 1;`. |
| `src/core/i18n.ts` | `prompt_club_gravel` | **EN**: `'[E] Challenge Mbak Nisa · Gravel Loop (1 Lap)'`<br>**ID**: `'[E] Tantang Mbak Nisa · Gravel Loop (1 Putaran)'` |

**Catatan Kompatibilitas**: Tidak diperlukan migrasi save data. Rekor PB waktu `gravel_loop` lama di `localStorage` tetap aman dan otomatis ter-overwrite saat pemain mencatat waktu 1 lap yang lebih cepat.

---

## 3. Arsitektur Sistem Random Event (`src/modes/freeroam/freeRoamEvents.ts`)

Sesuai aturan `AGENTS.md §10`, modul baru ditempatkan di `src/modes/freeroam/freeRoamEvents.ts` (diimpor oleh `src/main.ts` dan tipe statusnya dipakai `src/ui/hud.ts`).

### 3.1 State Machine
```text
idle ──(cooldown habis)──► alert / pickup ──(pemain merespons)──► chase / deliver ──► return (jika ada) ──► completed
                                │                                        │                    │
                                └──(timeout / diabaikan)──► expired      └──(waktu habis)────┴──► failed
```

- **`idle`**:
  - Cooldown awal saat masuk Free Roam Offline: **25–35 detik** (agar pemain cepat merasakan event pertama).
  - Cooldown antar-event setelah selesai/gagal/kedaluwarsa: **55–85 detik**.
  - Rotasi memakai **shuffle-bag** 3 event sehingga jenis event yang sama tidak pernah muncul 2× berturut-turut.
- **Fase Awal (`alert` / `pickup`)**:
  - `bike_thief`: fase `alert` (**30 detik**) — muncul di jalan raya terdekat dalam radius **55–120m** dari pemain. Begitu pemain mendekat `< 45m`, otomatis masuk fase `chase`. Jika pemain menjauh `> 160m` dan timer habis, event berakhir halus (`expired`) tanpa penalti.
  - `runaway_cat`: fase `alert` (**40 detik**) — muncul pin oranye di Alun-Alun M. Hasibuan atau Gang Harapan. Pemain cukup datang ke radius `< 25m` dari area kucing/pemilik untuk masuk fase `chase`.
  - `jumat_berkah`: fase `pickup` (**50 detik**) — muncul pin hijau zamrud di depan gerbang Timur Masjid Agung Al-Barkah (`-201.5, 68`). Pemain datang ke titik ambil untuk masuk fase `deliver`.
- **Fase Aktif (`chase` / `return` / `deliver`)**:
  - Timer berjalan mundur dengan banner HUD aktif, arah kompas otomatis, dan pin minimap berdenyut.
  - Jika timer habis → `failed` (toast informatif tanpa memotong koin yang sudah dimiliki).

### 3.2 Guard Eksklusivitas & Elevasi
1. Event **tidak akan spawn** dan timer cooldown dijeda jika:
   - `gameMode !== 'freeroam'`, `freeRoamSim.courierMode`, atau `freeRoamSim.isOnline`
   - `activeClubRace !== null`, `activeMission !== null`, `activeSegment !== null`, `activeBoat !== null`, atau `bikeFallen === true`
2. Jika pemain memulai Club Race, Mini-Mission, atau naik Perahu saat event masih di fase `alert`/`pickup`, event dibatalkan diam-diam (`cancelSilent()`).
3. Saat event sudah masuk fase aktif (`chase`/`return`/`deliver`), interaksi Club Race & Mission Board disembunyikan/ditahan sementara agar tidak menumpuk di HUD.
4. Semua trigger interaksi jalan/trotoar wajib menyertakan guard **`!sim.onFlyover`** (`AGENTS.md §11`).
5. Saat keluar ke Menu Utama, ganti mode, atau masuk Garasi, `eventManager.reset()` membersihkan seluruh mesh, mixer, dan marker.

---

## 4. Spesifikasi Detail 3 Random Event

### 4.1 Event 1: Kejar Maling Sepeda (`bike_thief`)
- **Konsep**: Pemilik sepeda berteriak minta tolong karena sepedanya dicuri dan pelaku kabur menyusuri jalan utama Bekasi.
- **4 Titik Start Pemilik (Trotoar Aman, Dipilih Terdekat dari Pemain)**:
  1. Jl. Ahmad Yani Utara: `(-10.5, -110)` — trotoar Barat (bebas JPO & Halte)
  2. Jl. Ahmad Yani Selatan: `(10.5, 145)` — trotoar Timur
  3. Jl. Kalimalang Utara: `(-95, 249.5)` — trotoar Utara
  4. Koridor Grand Galaxy: `(269.5, -60)` — trotoar Barat
- **Visual Pelaku & Pemilik**:
  - Pemilik: `POLY_CHARACTERS.studentF` / `maleTraveller` dengan animasi `wave` + cincin merah-putih saat fase `return`.
  - Maling: `CyclistMesh` (`cyclist-4`, sepeda `fixie` curian warna merah-hitam) + marker cincin merah di bawah roda & panah merah di atas kepala (`y = 2.5m`).
- **Rute Kabur Maling (Anti-Bangunan & Anti-Kanal)**:
  - Menggunakan loop polyline tertutup sepanjang koridor aspal utama Bekasi (`x ∈ {-276, -4, 4, 276}`, `z ∈ {-276, -4, 4, 256}`), mengitari blok luar dan menghindari area Bundaran tengah (`r = 44m`) serta kanal Kalimalang (`z ∈ [282..328]`).
  - Maling selalu di-grounding di `y = 0.05` dan berbelok mulus antar waypoint dengan sedikit variasi lajur `±2.4m`.
- **Kecepatan & Rubber-Banding Adil**:
  - Kecepatan dasar menyesuaikan tipe sepeda pemain: `11.6 m/s` (`seli`/`commuter`/`kopling`), `12.8 m/s` (`fixie`/`gravel`/`mtb`), `13.8 m/s` (`roadbike`).
  - Jika jarak pemain `> 55m`, maling melambat ke `0.78×` agar pengejaran tetap seru dan tidak mustahil.
- **Mekanik Penangkapan (Pepet & Bel)**:
  - Jaga jarak **`<= 4.0m`** di samping/belakang maling untuk mengisi **Tackle Meter (`0% → 100%`)** dalam **2.2 detik** kumulatif (turun `-12%/detik` jika tertinggal `> 6.5m`).
  - **Bonus Bel `[H]`**: Membunyikan bel dalam radius **`<= 7.0m`** membuat maling kaget (kecepatan turun `-25%` selama `1.5 detik` + Tackle Meter langsung naik `+25%`, cooldown `3.0 detik`).
  - Saat meter `100%`: maling berhenti & jatuh di tepi jalan, status berubah ke **`return` (45 detik)**, kompas otomatis menunjuk kembali ke NPC pemilik.
- **Penyelesaian & Hadiah**:
  - Mendekat ke pemilik dalam radius `4.5m` (kecepatan `< 6.0 m/s` atau tekan `[E]`) → audio `playMedal(true)`, hadiah **`+120 Gowes Coins`** (+ bonus **`+30 koin`** jika sisa waktu `> 30 detik`).

---

### 4.2 Event 2: Kejar Kucing Oren Kabur (`runaway_cat`)
- **Konsep**: Kucing oren penjaga warung kabur dan berlarian lincah. Pemain bisa mengejar di atas sepeda atau turun jalan kaki (`[F]`).
- **2 Arena Terverifikasi (Bebas AABB & Air)**:
  1. **Alun-Alun M. Hasibuan**:
     - Posisi pemilik (`POLY_CHARACTERS.suburbanMom`, animasi `wave`): `(-122, 124)` (jalur conblock, bebas air mancur `r = 6.2m` dan kursi `r = 16.5m`).
     - Area lari kucing: `x ∈ [-188..-92], z ∈ [86..174]`, dengan gaya tolak (*repulsion*) dari air mancur `(-140, 130, r = 8.0m)`, 6 tiang payung (`r = 2.6m`), dan 2 ramp Alun-Alun (`(-100, 130)` & `(-180, 130)`).
  2. **Gang Harapan**:
     - Posisi pemilik: `(26, -138.2)` (mulut barat Gang Harapan).
     - Area lari kucing: koridor paving `x ∈ [28..248], z ∈ [-141.6..-138.4]` (`y = 0.062`).
- **Visual & Audio Kucing**:
  - Menggunakan `POLY_ANIMALS.cat` (`scale 1.15`, rotasi `lookAt` arah lari, animasi bobbing lompat lincah) + cincin kuning-oranye bercahaya di tanah agar mudah terlihat di rumput/paving.
  - Suara `playAnimalSound('cat')` tiap `3.5 detik` saat pemain dalam jarak `< 22m`, dan `playCatMeow()` saat tertangkap.
- **AI Evasive & Jendela Tangkap**:
  - Kecepatan lari kucing: `6.8 m/s` (menjauh dari vektor pemain saat jarak `< 10m`, dengan sudut zigzag ringan).
  - **Jeda Istirahat**: Setiap `6.0 detik` berlari, kucing berhenti mengeong/menggeliat selama **`1.4 detik`** (`speed = 0`) agar pemain punya peluang jelas menyergap tanpa frustrasi.
- **Mekanik Penangkapan & Pengembalian**:
  - **Di atas sepeda**: melambat `<= 7.5 m/s` dalam radius `2.2m` dari kucing.
  - **Jalan kaki (`[F]`)**: radius lebih lega `2.8m` (tekan `[E]` atau auto-tangkap di `< 1.8m`).
  - Saat tertangkap → masuk fase **`return` (35 detik)**, antar kembali ke NPC pemilik (`radius 4.0m`).
- **Hadiah**: **`+90 Gowes Coins`** (+ bonus **`+25 koin`** jika menangkap saat turun jalan kaki `[F]`).

---

### 4.3 Event 3: Jumat Berkah (`jumat_berkah`)
- **Konsep**: Pengurus Masjid Agung Al-Barkah mengajak pemain membagikan **5 paket bingkisan** ke warga, ojol, dan pekerja jalanan di sekitar Bekasi.
- **Titik Ambil Paket (`pickup`, 50 detik)**:
  - Lokasi: Depan gerbang Timur **Masjid Agung Al-Barkah** di **`(-201.5, 68)`**, `y = 0.05` (bersih `4.6m` di luar AABB Masjid `[-237.9..-206.1, 52.1..83.9]`).
  - Visual: NPC pengurus (`POLY_CHARACTERS.maleTraveller`, clip `wave`), cincin hijau zamrud + beam cahaya + prop `hamburger.glb` & `soda-cup.glb` di atas meja kecil.
- **Pool 8 Titik Penerima Terverifikasi (Dipilih Acak 5 Titik per Event)**:
  Semua titik bebas AABB bangunan, bebas kanal air, dan di-grounding via `world.isOnSidewalk(x, z) ? 0.22 : 0.05`:
  1. `Alun-Alun Timur`: `(-92, 130)`
  2. `Halte TransPatriot Ahmad Yani`: `(-12.5, -62)`
  3. `Pangkalan Ojol Kalimalang`: `(-21.5, 242)`
  4. `U-Turn Ahmad Yani Selatan`: `(10.5, 110)`
  5. `Plaza Tugu Patriot`: `(-32, -44)` (luar lingkaran Tugu `r = 9.8m`)
  6. `Waterfront Kalimalang`: `(24, 336)`
  7. `Gang Harapan Tengah`: `(130, -138.2)`
  8. `Bundaran Summarecon Selatan`: `(46, -268)`
- **Mekanik Pengantaran (`deliver`, 110 detik)**:
  - Pemain bebas mengantar dalam urutan mana pun; **Kompas menunjuk penerima terdekat** yang tersisa.
  - Seluruh penerima tersisa tampil di minimap sebagai pin hijau zamrud dan di dunia 3D dengan NPC (`wave`) + cincin hijau berdenyut (`radius 2.4m`).
  - Penyerahan otomatis saat masuk radius `3.4m` (`speed <= 5.0 m/s` atau sedang jalan kaki `[F]`) atau tekan `[E]`.
  - Setiap paket terkirim: toast `1/5..5/5`, stamina terisi `+25%`, `playInteract()`.
- **Hadiah**: **`+20 koin`** per paket (`100 koin`) + **Bonus Tuntas `+40 koin`** = **`+140 Gowes Coins`** (+ bonus **`+25 koin`** jika sisa waktu `> 35 detik`).

---

## 5. Integrasi UI/HUD, Kompas, Minimap & i18n

1. **HUD Banner (`src/ui/hud.ts`)**:
   - Memakai ulang `#roam-challenge-banner` dengan urutan prioritas tampilan:
     `Club Race` > `Online Duel` > `Active Random Event` > `Mini-Mission` > `Strava Segment`.
   - Menampilkan judul event, sisa waktu (`MM:SS` / `SS.Xs`), dan progres dinamis (mis. `KEJAR 68%`, `BAWA KE PEMILIK`, `3 / 5 PAKET`).
2. **Kompas (`src/modes/freeroam/freeroam.ts` & `src/ui/hud.ts`)**:
   - Menambahkan kind `'random_event'` di `CompassTarget` (dan styling warna di `src/style.css`: merah untuk Maling, oranye untuk Kucing, hijau zamrud untuk Jumat Berkah).
3. **Minimap (`src/ui/hud.ts`)**:
   - Menambahkan grup SVG `<g id="freeroam-event-pins">` di minimap Free Roam agar posisi Maling bergerak, Kucing/Pemilik, atau titik Jumat Berkah terlihat langsung dengan animasi denyut.
4. **Lokalisasi (`src/core/i18n.ts`)**:
   - Menambahkan ~28 translation key untuk judul event, fase, prompt `[E]`, status HUD, serta toast mulai/progres/selesai/gagal dengan paritas 100% EN & ID.
5. **Cloud Save (`src/main.ts`)**:
   - Seluruh hadiah koin memanggil `awardCoins(amount, false)` sehingga tersimpan di progres lokal sekaligus otomatis tersinkron ke Firestore bila akun sedang login.

---

## 6. Rencana Implementasi Bertahap & Checklist Verifikasi
1. **Fase 1**: Ubah Gravel Loop ke 1 Lap (`freeroam.ts` + `i18n.ts`) + buat kerangka `FreeRoamEventManager` (`src/modes/freeroam/freeRoamEvents.ts`) + integrasi HUD/Kompas/Minimap/i18n.
2. **Fase 2**: Implementasi penuh 3 event (`bike_thief`, `runaway_cat`, `jumat_berkah`) termasuk grounding elevasi, guard `!onFlyover`, dan audio feedback.
3. **Fase 3**: Audit bug lintas skenario (dismount/mount saat event, benturan Club Race/Mission/Perahu, reset ke menu, mobile touch prompt) + verifikasi wajib `npm run build` (`tsc --noEmit && vite build`).
