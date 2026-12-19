# PRD - Mode Permainan Baru: **COURIER RUSH (Kurir Sepeda Kota)**

**Proyek:** Tiba-Tiba Cycling  
**Versi Dokumen:** 1.0  
**Tanggal:** 18 Desember 2026  
**Status:** Siap Implementasi

---

## 1. Ringkasan Eksekutif & Visi Produk

### 1.1 Latar Belakang
Saat ini **Tiba-Tiba Cycling** memiliki 3 mode berkendara:
- **ROAD RACE:** Balapan sirkuit aspal perkotaan Bekasi melawan 7 pembalap AI (unggulan `Roadbike`).
- **DOWNHILL:** Turunan gunung point-to-point 2,5 km penuh rintangan off-road (unggulan `MTB`).
- **FREE ROAM:** Eksplorasi bebas kota Bekasi (offline & online multiplayer).

**Mode COURIER RUSH** hadir sebagai mode **Arcade Time-Attack / Alleycat Delivery** yang membuat **Sepeda Lipat (`Seli`)** dan **Fixie** bersinar sebagai bintang utama, sekaligus menjadi mesin penghasil **Gowes Coins** paling seru untuk berbelanja di **Garage Workshop**.

### 1.2 Core Fantasy & Target Pengalaman
- **Vibes Hidup Ala Kurir Kota (*Crazy Taxi* + *Alleycat Race*):** Pemain berpacu melawan waktu mengambil pesanan kopi/burger panas dari warung/kafe, membelah gang sempit, melompati polisi tidur, menghindari kucing dan rival kurir motor, lalu mengantarnya tepat waktu ke pelanggan yang menunggu dengan lambaian tangan.
- **Risiko vs Imbalan Instan:** Semakin cepat dan mulus pengantaran (*Package Condition* tetap terjaga, memotong lewat *Gang Shortcut*, melakukan *Near-Miss* lalu lintas), semakin tinggi **Streak Multiplier (`x1` hingga `x5`)** dan bonus detik yang didapat.
- **Durasi Sesi Ideal:** **90 detik** waktu awal, dapat diperpanjang hingga **3–5 menit** lewat *Time Bonus* tiap pengantaran sukses.

---

## 2. Inventaris Aset Existing (100% Siap Pakai, 0 GLB Baru)

Seluruh aset 3D dan audio di bawah ini sudah tersedia di `public/assets/` dan terverifikasi:

### 2.1 Aset 3D (`public/assets/object/`)
| Peran di Mode Courier Rush | File Aset GLB | Catatan Teknis (`AGENTS.md`) |
| :--- | :--- | :--- |
| **Kurir & Pelanggan** | `characters/delivery-man.glb`, `characters/female-studentf.glb`, `characters/female-suburbanmom.glb`, `characters/male-gymmember.glb`, `characters/male-traveller.glb`, `characters/female-traveller.glb`, `characters/police-officer.glb` | Animasi `wave`, `talk`, `dance`, `eat`, `drink`, `idle` |
| **Rival Kurir & Patroli** | `vehicles/courier-scooter.glb`, `vehicles/police-motorcycle.glb`, `vehicles/patrol-car.glb`, `vehicles/passenger-car.glb`, `vehicles/truck.glb` | Pengendara duduk wajib memakai `attachSeatedPolyCharacter` |
| **Paket Pesanan (Visual Pickup/Dropoff)** | `utilities/hamburger.glb`, `utilities/soda-cup.glb`, `utilities/soda-bottle.glb` | Melayang & berputar perlahan di atas titik pickup/bahu kurir |
| **Merchant / Lokasi Pickup** | `buildings/street-kiosk.glb`, `buildings/reed-market-stall.glb`, `buildings/convenience-store.glb` | Orientasi `+Z` menghadap jalan |
| **Lokasi Dropoff Pelanggan** | `buildings/apartment.glb`, `buildings/house.glb`, `buildings/hospital.glb`, `buildings/factory.glb`, `buildings/large-building.glb`, `utilities/glass-phone-booth.glb`, `utilities/bus-shelter.glb` | `house.glb` & `large-building.glb` sudah dinormalisasi via `POLY_FRONT_YAW_OFFSET` |
| **Rintangan & Gang Sempit** | `utilities/speed-bump.glb`, `utilities/traffic-cone.glb`, `utilities/triangle-sign-board-warning.glb`, `utilities/curve-mirror.glb`, `utilities/carriage.glb`, `animals/cat.glb`, `animals/dog.glb` | `carriage.glb` bersih tanpa signboard melayang |
| **Pekerja Proyek (Zona Konstruksi)** | `characters/male-constructionworker.glb` | Animasi `idle` / `wave` di dekat zona kerucut proyek |

### 2.2 Aset Audio (`public/assets/sound/`)
- **BGM Utama:** `bgm-race.mp3` (atau `bgm-freeroam.mp3` saat mode santai) dengan tempo energik.
- **Countdown & Finish:** `countdown.mp3`, `finish.mp3`.
- **Interaksi & Lingkungan:** `bicycle-bell.mp3` (bunyi bel untuk memperingatkan pejalan kaki/rival agar minggir), `camera.mp3` (fotografer jalanan), `cat.mp3`, `dog.mp3`, `click.mp3`.

---

## 3. Desain Peta, Distrik & Living City Vibes

Mode ini menggunakan ulang dunia kota Bekasi (`FreeRoamWorld` yang sudah punya jalan dua arah, jalur sepeda kiri, JPO, LRT, alun-alun, komplek perumahan, serta 4 gang pintas) dengan **Courier Overlay** agar hemat memori dan bebas duplikasi geometri.

### 3.1 5 Zona Pickup & Dropoff
1. **Zona Kuliner & Kafe (Coffee Alley):** Sekitar deretan kafe & `street-kiosk.glb` / `convenience-store.glb`. Banyak pesanan kopi (`soda-cup.glb`) dan burger (`hamburger.glb`).
2. **Zona Apartemen & Perkantoran (`apartment.glb`, `large-building.glb`):** Target antar berjarak menengah dengan lalu lintas ramai untuk panen *Near-Miss*.
3. **Zona Pasar & Gang Sempit (`reed-market-stall.glb`):** Penuh pejalan kaki, `carriage.glb`, `cat.glb`, dan `speed-bump.glb` - rute tercepat memotong lewat gang sempit dengan `curve-mirror.glb` di tikungan buta.
4. **Zona Rumah Sakit & Fasilitas Umum (`hospital.glb`, `bus-shelter.glb`, `glass-phone-booth.glb`):** Target VIP yang memberi bonus waktu ekstra besar.
5. **Zona Kawasan Industri (`factory.glb`, `truck.glb`):** Target jarak jauh dengan jalan lebar untuk sprint berkecepatan tinggi.

### 3.2 Sistem Order 3 Tier (Otomatis Berotasi)
Setiap pengantaran selesai, atau di awal sesi, tersedia **2–3 pilihan titik Pickup aktif** di peta (ditandai pilar cahaya & ikon di minimap/kompas). Begitu pemain memasuki radius pickup (`4.5 m`):
1. **Tier 1 - Standard Drink (`soda-bottle.glb`):** Jarak `250–450 m`, batas waktu `+18 dtk`, hadiah dasar `25 Koin`.
2. **Tier 2 - Hot Food (`hamburger.glb` / `soda-cup.glb`):** Jarak `450–750 m`, batas waktu `+26 dtk`, hadiah dasar `45 Koin`. Memiliki **Hotness / Condition Meter** (berkurang jika menabrak polisi tidur tanpa bunnyhop atau menabrak kendaraan).
3. **Tier 3 - VIP Rush (Muncul tiap Streak x3+):** Jarak `700–1.050 m`, batas waktu `+34 dtk`, hadiah dasar `75 Koin` + bonus waktu besar jika tiba dengan kondisi paket `>= 80%`.

### 3.3 Elemen Living City (Kota yang Hidup & Seru)
- **Penjual & Pelanggan Ekspresif:**
  - Di titik Pickup, `delivery-man.glb` atau pemilik warung melambaikan tangan (`wave`) saat kurir mendekat.
  - Di titik Dropoff, pelanggan (`female-studentf.glb`, `male-gymmember.glb`, dll.) melambai (`wave`) dengan ring hijau berdenyut; setelah paket diantar, pelanggan langsung berselebrasi (`dance` atau `eat`/`drink`) dan muncul pop-up skor + waktu tambahan!
- **Rival Kurir Motor (`courier-scooter.glb`):**
  - 2–3 rival kurir motor berseliweran di jalan utama dengan kecepatan dinamis. Mendahului rival dari jarak dekat (`Near-Miss`) memicu bonus **`RIVAL PASS! +15% STAMINA`**.
- **Patroli Polisi & Zona Proyek (`patrol-car.glb`, `police-motorcycle.glb`, `male-constructionworker.glb`):**
  - Setiap `35 detik`, 1 ruas jalan memiliki **Zona Proyek Jalan** sementara (`traffic-cone.glb` + `triangle-sign-board-warning.glb` + pekerja proyek) yang menyempitkan jalur, memaksa pemain cekatan memilih jalur alternatif atau gang tikus.
- **Reaksi Bel Sepeda (`B` / tombol BELL):**
  - Membunyikan bel di dekat pejalan kaki, kucing (`cat.glb`), atau anjing (`dog.glb`) di gang membuat mereka bereaksi/minggir dan memicu suara `bicycle-bell.mp3` + `cat.mp3`/`dog.mp3`.
- **Fotografer Jalanan:**
  - Fotografer yang menangkap momen kurir melompati polisi tidur atau ngebut di depan JPO akan memicu kilatan flash (`camera.mp3`) dan bonus poin gaya!

---

## 4. Mekanik Gameplay, Fisika & Balancing 5 Sepeda

### 4.1 Formula Timer, Streak & Skor
- **Timer Utama:** Mulai dari **`90.0 detik`**. Game selesai saat timer mencapai `0.0`.
- **Time Bonus saat Antar Sukses:**
  $$\text{Bonus Waktu} = \text{BaseOrderBonus} + \text{ConditionBonus} + \text{ShortcutBonus}$$
  - `ConditionBonus`: `+4 dtk` jika kondisi paket `>= 90%`, `+2 dtk` jika `>= 70%`.
  - `ShortcutBonus`: `+3 dtk` jika kurir melewati minimal 1 *Gang Shortcut* saat mengantar paket tersebut.
- **Streak Multiplier:**
  - Antar sukses dengan kondisi `>= 50%` dan sisa waktu `> 0` menaikkan streak: `x1 -> x2 -> x3 -> x4 -> x5` (maksimal).
  - Menabrak mobil/truk atau membiarkan kondisi paket jatuh ke `0%` mereset streak ke `x1`.
- **Formula Skor & Gowes Coins:**
  $$\text{Order Score} = \text{BasePoints} \times \text{StreakMultiplier} \times (0.5 + 0.5 \times \text{ConditionRatio})$$
  - Konversi akhir sesi ke **Gowes Coins** (langsung masuk via `addGowesCoins()`):
    $$\text{Coins} = \max(15, \lfloor \text{TotalScore} / 25 \rfloor + \text{Deliveries} \times 8)$$

### 4.2 Karakteristik 5 Jenis Sepeda di Courier Rush
| Jenis Sepeda | Keunggulan Utama | Kelemahan | Rating Courier |
| :--- | :--- | :--- | :---: |
| **SELI (Folding Bike)** | **Kelincahan & Bunnyhop tertinggi** - sangat lincah membelah gang sempit, belok patah 90°, dan melompati `speed-bump.glb` tanpa mengurangi kondisi paket | Top speed di jalan raya lurus lebih rendah | ★★★★★ |
| **FIXIE** | **Akselerasi stop-and-go tercepat** - langsung melesat setelah berhenti di titik pickup/dropoff | Bunnyhop sedang; perlu rem lebih awal sebelum tikungan gang | ★★★★★ |
| **GRAVEL** | Stabil saat memotong bahu jalan berkerikil/rumput taman kota | Akselerasi awal lebih berat daripada Fixie | ★★★★☆ |
| **MTB** | Kebal guncangan polisi tidur & trotoar (penalti kondisi paket `-50%` lebih kecil) | Radius putar di gang sempit lebih lebar | ★★★★☆ |
| **ROADBIKE** | Top speed tertinggi untuk order jarak jauh di Jl. Ahmad Yani | Rentan kehilangan kondisi paket saat menghajar polisi tidur atau belok tajam | ★★★☆☆ |

---

## 5. Progresi, Medali, HUD, Mobile UX & Bilingual EN/ID

### 5.1 Sistem Medali & Rekor Lokal (`SaveData`)
- **Bronze:** `>= 4` pengantaran sukses dalam 1 sesi.
- **Silver:** `>= 7` pengantaran sukses.
- **Gold:** `>= 10` pengantaran sukses.
- Disimpan di `SaveData`: `courierBestDeliveries`, `courierBestScore`, `courierMedal`.

### 5.2 HUD Khusus Courier Rush
- **Top Center:** **Countdown Timer besar** (`01:24.5`, berkedip merah saat `< 15 dtk`) + badge **Streak (`x3 STREAK`)**.
- **Top Left (Order Card):** Status aktif (**PICKUP** menuju warung, atau **ANTAR KE [Lokasi]**) beserta ikon paket, **Package Condition Bar** (hijau/kuning/merah), dan jarak meter ke target.
- **Kompas Dinamis:** Panah kompas selalu mengarah ke pickup terdekat (saat tangan kosong) atau dropoff aktif (saat membawa paket), plus tanda jarak ke *Gang Shortcut* terdekat.
- **Mobile Touch Controls:** Tombol `HOP` dan `BELL` diposisikan ergonomis agar pemain mobile mudah melompati polisi tidur sambil ngebut.

### 5.3 Kunci Terjemahan Wajib (`src/i18n.ts` - EN Default + ID)
*Tanpa em-dash (`-`) atau en-dash (`–`):*
- `garage_mode_courier`: `'COURIER RUSH'` / `'KURIR KILAT'`
- `garage_sub_courier`: `'COURIER RUSH · Beat the Clock · 5 City Zones'` / `'KURIR KILAT · Kejar Waktu · 5 Zona Kota'`
- `garage_go_courier`: `'START SHIFT!'` / `'MULAI ANTAR!'`
- `courier_pickup_prompt`: `'PICKUP · {shop}'` / `'AMBIL · {shop}'`
- `courier_dropoff_prompt`: `'DELIVER TO {target}'` / `'ANTAR KE {target}'`
- `courier_condition_label`: `'PACKAGE'` / `'PAKET'`
- `courier_streak`: `'STREAK x{n}'` / `'BERUNTUN x{n}'`
- `courier_time_bonus`: `'+{sec}s TIME BONUS!'` / `'+{sec}d BONUS WAKTU!'`
- `courier_delivered`: `'DELIVERED! +{score} PTS'` / `'TERANTAR! +{score} POIN'`
- `courier_rival_pass`: `'RIVAL PASS! +15% STAMINA'` / `'SALIP KURIR! +15% STAMINA'`
- `courier_finish_title`: `'SHIFT COMPLETE!'` / `'SHIFT SELESAI!'`

---

## 6. Arsitektur Modul & Checklist Implementasi

1. **`src/types.ts`:**
   - Tambah `'courier'` ke `GameMode`.
   - Tambah `courierBestDeliveries?: number; courierBestScore?: number; courierMedal?: DownhillMedal;` ke `SaveData`.
2. **`src/courierSim.ts`:**
   - State machine order (`seeking_pickup` -> `delivering`), timer, streak multiplier, package condition, kalkulasi *Gang Shortcut* bonus, rival scooter & konstruksi zona, serta kalkulasi medali & koin.
3. **`src/freeroam.ts`:**
   - Tambah flag opsional mode Courier untuk menonaktifkan UI spot wisata/perahu dan mengaktifkan pilar cahaya pickup/dropoff, NPC pelanggan `wave`/`dance`, serta rival `courier-scooter.glb`.
4. **`src/hud.ts` & `index.html`:**
   - Tambah `'courier'` ke `CAREER_MODES` di `#career-mode-carousel`.
   - Tambah HUD Order Card, Package Condition Bar, Big Timer, Streak badge, dan Finish Summary khusus Courier Rush.
5. **`src/main.ts` & `src/i18n.ts`:**
   - Sambungkan loop `courierSim.step()`, BGM (`bgm-race.mp3`), audio pickup/dropoff/bell/camera/hewan, penyimpanan rekor, `addGowesCoins()`, serta seluruh string EN + ID 1:1.

### Kriteria Penerimaan (Acceptance Criteria)
- Pemain dapat memilih **COURIER RUSH** dari menu **CAREER** dengan slider Mode, Karakter, Sepeda, dan Warna Sepeda.
- Timer, Pickup/Dropoff beacon, Package Condition, Streak Multiplier, Time Bonus, dan pembagian Gowes Coins berjalan akurat tanpa kebocoran memori atau drop FPS.
- `tsc --noEmit && vite build` lolos bersih, dan seluruh teks mendukung Bahasa Inggris (default) & Indonesia.
