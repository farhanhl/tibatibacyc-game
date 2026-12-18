# PRD — Mode Permainan Baru: **COASTAL GRAVEL (Balap Pesisir & Off-Road Tropis)**

**Proyek:** Tiba-Tiba Cycling  
**Versi Dokumen:** 1.0  
**Tanggal:** 18 Desember 2026  
**Status:** Siap Implementasi

---

## 1. Ringkasan Eksekutif & Visi Produk

### 1.1 Latar Belakang
Saat ini `Roadbike` mendominasi **Road Race** dan `MTB` mendominasi **Downhill**, sementara **Gravel Bike** belum memiliki lintasan sirkuit balap yang benar-benar menguji keunggulannya di permukaan campuran (*mixed-surface racing*).

**Mode COASTAL GRAVEL** menghadirkan **balapan sirkuit pesisir tropis Indonesia sepanjang 2,4 km** (pilihan **2** atau **3 putaran**, melawan **7 pembalap AI**) yang memadukan dermaga kayu, garis pantai berpasir kelapa, muara bakau berair dangkal, tanjakan tebing karang berkerikil, serta desa nelayan pesisir.

### 1.2 Core Fantasy & Target Pengalaman
- **Vibes Liburan Pesisir yang Hidup & Enerjik:** Pembalap melaju di tepi laut biru di bawah deretan pohon kelapa, perahu wisata dan speedboat melintas di perairan, buaya berjemur di muara bakau, pesawat perintis melintas di cakrawala laut, sementara warga desa dan wisatawan bersorak di pinggir jalan.
- **Taktik Permukaan & Angin Samping (*Surface & Crosswind Mastery*):** Dalam 1 putaran saja, lintasan berganti antara **aspal desa -> papan dermaga -> pasir pantai -> kerikil karang -> genangan air muara**. Pemain harus membaca jalur tercepat (misalnya memilih jembatan kayu sempit yang kering vs membelah air dangkal yang lebih pendek) dan mengimbangi hembusan angin laut dari `wind-sock.glb`.
- **Durasi Sesi Ideal:** **2 menit 30 detik – 4 menit** (2 atau 3 putaran).

---

## 2. Inventaris Aset Existing (100% Siap Pakai, 0 GLB Baru)

Seluruh aset 3D dan audio di bawah ini sudah tersedia di `public/assets/` dan terverifikasi:

### 2.1 Aset 3D (`public/assets/object/`)
| Kategori | File Aset GLB | Peran di Mode Coastal Gravel |
| :--- | :--- | :--- |
| **Permukaan & Geologi** | `utilities/ground-tile-gravel.glb`, `utilities/ground-tile-sand.glb`, `utilities/ground-tile-dirt.glb`, `utilities/ground-tile-grass.glb`, `utilities/ground-tile-water.glb` | Visual tepian/zona permukaan pantai, kerikil, dan lintasan air muara |
| **Vegetasi Tropis** | `tree/palm-tree-coconut-palm.glb`, `tree/palm-tree.glb`, `tree/tropical-bush.glb`, `tree/dead-tree.glb` | Ratusan pohon kelapa & semak pantai (di-*instancing* via `buildInstancedPolyModel`) + kayu tumbang |
| **Batu & Gerbang Alam** | `utilities/rock.glb`, `utilities/rock-arch.glb`, `utilities/amber-rock.glb` | Gerbang tebing karang `rock-arch.glb` (lintasan menembus lengkungan batu) & bebatuan pantai |
| **Penanda Angin & Pelabuhan** | `utilities/wind-sock.glb`, `buildings/ticket-booth.glb`, `utilities/street-bench.glb`, `utilities/bike-rack.glb` | Indikator arah/kecepatan angin laut (`swivel`), loket dermaga start/finish, dan area pit |
| **Desa Pesisir** | `buildings/cottage.glb`, `buildings/cape-cod-house.glb`, `buildings/craftsman-house.glb`, `buildings/split-level-house.glb`, `buildings/reed-market-stall.glb` | Rumah pantai & warung es kelapa desa pesisir (orientasi `+Z` menghadap lintasan) |
| **Perairan & Langit** | `buildings/boat.glb`, `buildings/speedboat.glb`, `buildings/banana-boat.glb`, `vehicles/plane.glb` | Perahu mengapung/melaju di laut tepi pantai & pesawat perintis melintas di langit pesisir |
| **Kru, Turis & Fotografer** | `characters/male-deckhand.glb`, `characters/female-traveller.glb`, `characters/male-traveller.glb`, `mountain_characters/camper-woman-1.glb`, `mountain_characters/camper-man-3.glb` | Kru dermaga, penonton pantai (`wave`/`dance`), dan fotografer pantai (`attachPolyPhotographer`) |
| **Satwa Pesisir** | `animals/crocodile.glb`, `animals/dog.glb`, `animals/pig.glb`, `animals/chicken.glb` | Buaya di tepi muara bakau, anjing pantai, serta babi/ayam di jalur desa pesisir |

### 2.2 Aset Audio (`public/assets/sound/`)
- **BGM Utama:** `bgm-downhill.mp3` atau `bgm-race.mp3`.
- **Countdown & Finish:** `countdown.mp3`, `finish.mp3`.
- **Suara Alam & Interaksi:** `alligator.mp3` (saat melintas dekat muara buaya), `dog.mp3`, `pig.mp3`, `camera.mp3` (fotografer tebing karang), `bicycle-bell.mp3`, `click.mp3`.

---

## 3. Desain Sirkuit 2,4 KM (5 Sektor) & Living Coast Vibes

Sirkuit tertutup (`closed: true`) dibangun dengan `CatmullRomCurve3` sepanjang **2.400 meter** dengan lebar jalur dinamis **7,5 m – 10,5 m** serta kontur elevasi pesisir (**0 m** di pantai hingga **+38 m** di bukit karang).

| Sektor | Nama Zona | Jarak | Permukaan Utama | Aset & Living Coast Events |
| :---: | :--- | :---: | :--- | :--- |
| **01** | **Harbor Pier (Dermaga)** | `0 – 420 m` | `wood_pier` & `asphalt` | Start/Finish di pelataran `ticket-booth.glb` & `bike-rack.glb`. `speedboat.glb` dan `banana-boat.glb` melaju di laut sebelah kiri, `male-deckhand.glb` & turis bersorak (`wave`/`dance`). |
| **02** | **Coconut Sand Strip (Pantai Kelapa)** | `420 – 960 m` | `sand` & `gravel` | Garis pantai luas berderet puluhan `palm-tree-coconut-palm.glb`. **Coastal Crosswind** bertiup dari laut (ditunjukkan `wind-sock.glb` yang berputar dinamis + partikel pasir). `dog.glb` berlari di tepi pantai. |
| **03** | **Mangrove Ford (Muara Bakau)** | `960 – 1.440 m` | `mud_water` / `wood_pier` | **Split Line:** jalur dalam melintasi perairan dangkal (`ground-tile-water.glb` + cipratan air + **`crocodile.glb` berjemur** dengan suara `alligator.mp3`), sedangkan jalur luar melewati jembatan kayu sempit yang kering namun lebih panjang. Plus `dead-tree.glb` untuk dilompati (`SPACE`). |
| **04** | **Coral Arch Climb (Tebing Karang)** | `1.440 – 1.920 m` | `gravel` | Tanjakan kerikil **+6% hingga +9%** membelah tebing batu `amber-rock.glb` lalu meluncur menembus gerbang **`rock-arch.glb`** (difoto fotografer pantai `camera.mp3` + flash + bonus stamina), dilanjutkan turunan berm lebar yang memicu *airtime* kecil. |
| **05** | **Coastal Village Sprint (Desa Pesisir)** | `1.920 – 2.400 m` | `gravel` -> `asphalt` | Melintasi rumah pantai (`cottage.glb`, `cape-cod-house.glb`) dan warung es kelapa (`reed-market-stall.glb`), `chicken.glb` & `pig.glb` melintas di jalan desa, `plane.glb` melintas di langit laut, lalu sprint lurus kembali ke Dermaga. |

### 3.1 Katalog Obstacle & Counterplay
| No | Obstacle | Lokasi | Efek Terkena | Counterplay & Reward |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **Pasir Pantai Tebal (*Deep Sand Pocket*)** | Sektor 02 | Sepeda ban tipis (`Roadbike`/`Fixie`) melambat `-22%` dan kemudi terasa berat | Ambil garis lintasan keras (*hardpack*) di sisi dalam atau gunakan **Gravel** / **MTB**. |
| 2 | **Muara Air Dangkal (*Water Ford*)** | Sektor 03 | Cipratan air + hambatan hidrodinamis untuk ban non-offroad | Pakai **Gravel**/**MTB** untuk melibas langsung lebih cepat, atau lewat jembatan kayu sempit. |
| 3 | **Batang Kayu Pantai (*Driftwood Log*)** | Sektor 02 & 03 | `-25%` kecepatan + *wobble* 0,5 detik | **Bunnyhop (`SPACE`)** tepat sebelum batang -> `LOG CLEAR! +BOOST`. |
| 4 | **Coastal Crosswind Gust** | Sektor 02 & 04 | Gaya dorong lateral saat angin bertiup kencang (terutama saat melompat) | Pantau arah `wind-sock.glb` & indikator HUD lalu koreksi setang melawan angin. |
| 5 | **Satwa Pesisir (`dog`, `chicken`, `pig`)** | Sektor 02 & 05 | `-25%` kecepatan + *wobble* | Bunnyhop di atasnya atau *near-miss* -> `+12%` stamina + toast `WILDLIFE DODGE!`. |

---

## 4. Fisika Permukaan 5 Tipe & Balancing 5 Sepeda

### 4.1 Matriks Permukaan (`CoastalSurface`)
| Sepeda | `asphalt` | `wood_pier` | `gravel` | `sand` | `mud_water` | Keunggulan Khas |
| :--- | :---: | :---: | :---: | :---: | :---: | :--- |
| **GRAVEL** | `0.95x` | `1.00x` | **`1.06x`** | **`1.02x`** | **`0.96x`** | **Raja Pesisir** — stabilitas tertinggi di pasir, kerikil, dan air dangkal tanpa kehilangan kendali. |
| **MTB** | `0.90x` | `0.98x` | `1.00x` | `0.98x` | **`1.02x`** | **Penguasa Muara & Tanjakan** — traksi terbaik di lumpur/air dan tanjakan karang Sektor 04. |
| **SELI** | `0.93x` | `1.00x` | `0.90x` | `0.82x` | `0.78x` | Lincah di jembatan kayu sempit & tikungan desa, tapi melambat di pasir tebal. |
| **FIXIE** | `0.98x` | `0.98x` | `0.86x` | `0.76x` | `0.74x` | Akselerasi sprint dermaga cepat, butuh tenaga ekstra di medan pasir. |
| **ROADBIKE** | **`1.05x`** | `1.02x` | `0.84x` | `0.72x` | `0.68x` | Tercepat di aspal desa & dermaga, namun paling berat di pasir & muara air. |

### 4.2 Perilaku AI Pembalap (7 Lawan)
- 7 pembalap AI menggunakan `aiSpeedFactor` acak yang bergeser dinamis tiap beberapa detik (konsisten dengan sistem balapan jalan raya) serta *surface adaptation* sesuai tipe sepeda masing-masing sehingga balapan terasa kompetitif dari start hingga garis finish.
- Mendekati pembalap lain memicu **Drafting / Slingshot** di bagian lurus dan bel otomatis (`bicycle-bell.mp3`) saat menyalip jarak dekat.

---

## 5. Progresi, Medali, HUD, Mobile UX & Bilingual EN/ID

### 5.1 Rekor & Hadiah Gowes Coins
- Disimpan di `SaveData`: `gravelBestTime?: number | null`, `gravelBestRank?: number | null`, `gravelWins?: number`.
- Hadiah **Gowes Coins** di akhir balapan (`addGowesCoins()`):
  - Peringkat 1: `150 Koin`
  - Peringkat 2: `110 Koin`
  - Peringkat 3: `85 Koin`
  - Peringkat 4–8: `50 Koin` (+ bonus `20 Koin` jika memecahkan Best Time).

### 5.2 HUD & UI
- **Pemilih Mode & Lap:** Masuk melalui **CAREER** -> geser mode ke **COASTAL GRAVEL**, dengan pemilih **Race Laps** (`2` / `3`).
- **HUD Balapan:** Posisi (`1ST / 8`), Lap (`LAP 1 / 2`), **Minimap Sirkuit Pesisir**, **Surface Badge** (`ASPAL` / `PASIR` / `KERIKIL` / `MUARA AIR` / `DERMAGA`), serta **Wind Indicator** (panah arah & kekuatan angin pantai).

### 5.3 Kunci Terjemahan Wajib (`src/i18n.ts` — EN Default + ID)
*Tanpa em-dash (`—`) atau en-dash (`–`):*
- `garage_mode_gravel`: `'COASTAL GRAVEL'` / `'BALAP PESISIR'`
- `garage_sub_gravel_laps`: `'COASTAL GRAVEL · {laps}-Lap Coast · 8 Riders'` / `'BALAP PESISIR · Sirkuit {laps} Putaran · 8 Pembalap'`
- `garage_go_gravel`: `'RIDE THE COAST!'` / `'GAS PESISIR!'`
- `surface_asphalt`: `'ASPHALT'` / `'ASPAL'`
- `surface_sand`: `'BEACH SAND'` / `'PASIR PANTAI'`
- `surface_gravel`: `'CORAL GRAVEL'` / `'KERIKIL KARANG'`
- `surface_water`: `'SHALLOW FORD'` / `'MUARA AIR'`
- `surface_pier`: `'WOOD PIER'` / `'DERMAGA KAYU'`
- `coastal_wind`: `'SEA BREEZE {kmh} KM/H'` / `'ANGIN LAUT {kmh} KM/J'`
- `coastal_sector_1`: `'01 / HARBOR PIER'` / `'01 / DERMAGA PELABUHAN'`
- `coastal_sector_2`: `'02 / COCONUT STRIP'` / `'02 / PANTAI KELAPA'`
- `coastal_sector_3`: `'03 / MANGROVE FORD'` / `'03 / MUARA BAKAU'`
- `coastal_sector_4`: `'04 / CORAL ARCH'` / `'04 / TEBING KARANG'`
- `coastal_sector_5`: `'05 / COASTAL VILLAGE'` / `'05 / DESA PESISIR'`

---

## 6. Arsitektur Modul & Checklist Implementasi

1. **`src/types.ts`:**
   - Tambah `'coastal_gravel'` ke `GameMode` dan `CoastalSurface = 'asphalt' | 'wood_pier' | 'gravel' | 'sand' | 'mud_water'`.
   - Tambah `gravelBestTime`, `gravelBestRank`, `gravelWins` ke `SaveData`.
2. **`src/coastalGravelTrack.ts`:**
   - Kurva sirkuit tertutup `2.400 m`, elevasi pesisir (`0–38 m`), bank angle di berm tebing, pemetaan 5 sektor dan 5 tipe permukaan, plus *Split Line* jembatan kayu vs muara air.
3. **`src/coastalGravelWorld.ts`:**
   - Membangun laut tropis beranimasi ombak, pantai pasir, deretan bangunan desa pesisir menghadap lintasan (`Math.atan2`), pohon kelapa & batu karang via `buildInstancedPolyModel`, perahu bergerak di laut, pesawat perintis melintas, `wind-sock.glb` berputar, `crocodile.glb` di muara, fotografer di `rock-arch.glb`, dan distance culling.
4. **`src/coastalGravelSim.ts`:**
   - Fisika sepeda berdasarkan matriks 5 permukaan, crosswind lateral, obstacle log/satwa/sand pocket, serta 7 AI pembalap.
5. **`src/hud.ts`, `src/main.ts`, `src/i18n.ts`, `index.html`:**
   - Tambah `'coastal_gravel'` ke `CAREER_MODES` di `#career-mode-carousel`, dukung pemilih putaran (`2` / `3`), minimap sirkuit pesisir, indikator permukaan & angin, BGM/SFX, serta 1:1 kunci EN + ID.

### Kriteria Penerimaan (Acceptance Criteria)
- Sirkuit `2.400 m` bebas tabrakan/overlap antar bangunan, pohon, dan bebatuan (`AGENTS.md` Bagian 1 & 2).
- Seluruh 5 jenis sepeda terasa berbeda secara nyata di permukaan pasir, kerikil, aspal, dan muara air.
- `tsc --noEmit && vite build` lolos bersih tanpa error, serta seluruh UI mendukung Bahasa Inggris (default) dan Indonesia.
