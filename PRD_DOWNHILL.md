# PRD - Mode Permainan Baru: **DOWNHILL (Turun Gunung)**

**Proyek:** Tiba-Tiba Cycling  
**Versi Dokumen:** 1.1  
**Tanggal:** 17 Desember 2026  
**Status:** Draft Diperbarui - Siap Implementasi  

---

## 1. Ringkasan Eksekutif & Visi Produk

### 1.1 Latar Belakang
Saat ini **Tiba-Tiba Cycling** memiliki dua mode utama:
- **RACE:** Sirkuit jalan raya Bekasi datar/flyover sepanjang 2 lap melawan 7 pembalap AI.
- **FREE ROAM:** Eksplorasi kota terbuka (offline & online multiplayer) dengan 7 spot, hutan kota, dan wisata air.

**Mode DOWNHILL** hadir sebagai pilar gameplay ketiga yang memberikan pengalaman kontras dan memacu adrenalin: **bersepeda point-to-point menuruni lintasan pegunungan dari Basecamp Puncak menuju Lembah**, mengandalkan gravitasi, pemilihan *racing line*, teknik pengereman di tikungan tanah (*berm*), lompatan (*airtime*), ketahanan di medan berbatu (*rock garden*), serta manajemen angin samping (*crosswind*).

### 1.2 Core Fantasy & Target Pengalaman
- **Sensasi Kecepatan Gravitasi:** Pemain merasakan tarikan turunan curam (45–80+ km/h) di antara hutan pinus tinggi, lorong batu alami, dan tebing terbuka dengan pemandangan pesawat perintis melintasi lembah di bawah elevasi jalur.
- **Durasi Sesi Ideal:** **2 menit 15 detik – 3 menit 30 detik** per *run* (jarak ±2,5 km, total penurunan elevasi **~300 meter**).
- **Replayability & Living Trail:** Sistem **Medali Waktu (Emas / Perak / Perunggu)**, rekor *Best Time* & *Best Split* per sektor tersimpan lokal, pilihan **Split Line (*Pro Line* berisiko vs *Chicken Line* aman)**, rantai **Flow Combo**, beragam **Obstacle Gunung** (*fallen log*, kubangan lumpur, batu longsor kecil, jembatan kayu sempit), serta **Mountain Micro-Events** (satwa melintas & fotografer trail).

---

## 2. Inventaris & Audit Aset Baru (`git status`)

Dari hasil inspeksi `git status` dan pembacaan metadata biner `.glb` pada 12 aset baru, berikut pemetaan teknis dan kebutuhan optimasinya:

| No | File Aset Baru | Ukuran Mentah | Dimensi (`X×Y×Z` m) | Mesh / Anim | Orientasi & Collider | Peran di Mode Downhill |
| :-: | :--- | :---: | :---: | :---: | :--- | :--- |
| 1 | `public/assets/object/buildings/mountain-hut.glb` | 219 KB | `5.60 × 7.73 × 7.03` | 16 / 0 | Native `+Z` (`socket_door` di `+Z`) | Pos start, pos jaga/checkpoint pinggir lintasan, pondok penginapan di lereng |
| 2 | `public/assets/object/buildings/mountain-restaurant.glb` | 266 KB | `17.70 × 9.04 × 20.05` | 12 / 0 | Native `+Z` (`col_hall`, `col_terrace`, `col_steps`) | **Lodge Puncak** (area Start & Garage) dan **Basecamp Lembah** (area Finish & penonton) |
| 3 | `public/assets/object/mountain_characters/camper_man-1.glb` | 1.369 KB | `1.52 × 1.82 × 0.49` | 20 / **36** | Skinned NPC | Penonton trail, marshal checkpoint, pengunjung kafe puncak & lembah |
| 4 | `public/assets/object/mountain_characters/camper-man-2.glb` | 1.419 KB | `1.55 × 1.81 × 0.45` | 20 / **36** | Skinned NPC | Penonton trail & marshal garis finish |
| 5 | `public/assets/object/mountain_characters/camper-man-3.glb` | 1.454 KB | `1.50 × 1.83 × 0.62` | 20 / **36** | Skinned NPC | Pendaki/penonton pinggir jalur & fotografer gunung |
| 6 | `public/assets/object/mountain_characters/camper-woman-1.glb` | 1.408 KB | `1.41 × 1.64 × 0.48` | 20 / **36** | Skinned NPC | Penonton sorak (`wave`/`dance`) di tikungan & finish |
| 7 | `public/assets/object/mountain_characters/camper-woman-2.glb` | 1.395 KB | `1.38 × 1.69 × 0.54` | 20 / **36** | Skinned NPC | Pengunjung teras restoran puncak & lembah (`sit_eat`/`drink`) |
| 8 | `public/assets/object/tree/stone-pine.glb` | 249 KB | `8.42 × 12.04 × 8.70` | 3 / 0 | `col_trunk` | Vegetasi utama hutan pinus gunung (di-*instancing* via `buildInstancedPolyModel`) |
| 9 | `public/assets/object/utilities/amber-rock.glb` | 40 KB | `1.44 × 0.75 × 1.49` | 1 / 0 | `col_rock` | Batu *rock garden*, pembatas sisi tebing, & tebaran batu di tepi ramp (di-*instancing*) |
| 10 | `public/assets/object/utilities/rock-arch.glb` | 88 KB | `11.15 × 7.06 × 4.37` | 3 / 0 | `col_legs_0/1`, `col_lintel`, `socket_gap` | **Landmark Gerbang Batu Alami** - jalur downhill meluncur menembus tepat di tengah lengkungan |
| 11 | `public/assets/object/utilities/wind-sock.glb` | 66 KB | `1.20 × 8.35 × 4.29` | 4 / 0 | `swivel`, `lamps`, `col_pad`, `col_mast` | Penanda arah & kekuatan **Crosswind** di punggungan terbuka & bibir loncatan (node `swivel` diputar dinamis) |
| 12 | `public/assets/object/vehicles/plane.glb` | 260 KB | `27.06 × 9.10 × 27.23` | 14 / 0 | Twin turboprop (`prop_l`, `prop_r`) | 1) Pesawat perintis terbang melintasi lembah dengan baling-baling berputar; 2) Pesawat terparkir di landasan lembah finish |

### 2.1 Temuan Kritis Optimasi Aset (Wajib Sesuai `AGENTS.md`)
1. **Pruning Animasi `mountain_characters/`:** Kelima karakter camper saat ini berukuran total **7,05 MB** karena masing-masing membawa **36 klip animasi** (termasuk `sword_attack`, `swim`, `death`, `punch_jab`, dll. yang tidak dipakai).  
   - **Solusi:** Tambahkan `mountain_characters` ke `KEEP_BY_FOLDER` di `scripts/prune-glb-anims.mjs` dengan daftar klip minimal: `idle`, `relaxed`, `wave`, `walk`, `sit`, `drink`, `eat`, `sit_drink`, `sit_eat`, `talk`, `dance`. Estimasi penghematan: **~65–75%** (~7,05 MB → ~1,8–2,3 MB).
2. **Konvensi Nama File:** Perhatikan `camper_man-1.glb` memakai *underscore* (`_`) sementara 4 lainnya memakai *hyphen* (`-`) - registrasi path di `src/polyMollyAssets.ts` harus persis sesuai nama file.
3. **Orientasi `+Z` Terverifikasi:** `mountain-hut.glb` dan `mountain-restaurant.glb` sudah memiliki pintu/tangga di sisi `+Z`, sehingga tidak memerlukan offset tambahan di `POLY_FRONT_YAW_OFFSET`, dan tetap wajib menghadap ke jalan/lintasan (`Math.atan2(roadX - bx, roadZ - bz)`).
4. **Re-use Aset Existing:** Padukan dengan `tree/dead-tree.glb` (batang pohon tumbang melintang), `tree/tree.glb`, `tree/tropical-bush.glb`, `utilities/rock.glb`, `utilities/street-bench.glb`, `utilities/bike-rack.glb`, serta hewan `animals/pig.glb` (babi hutan), `animals/dog.glb` (anjing pondok), dan `animals/chicken.glb` (ayam kampung lembah). Untuk fotografer trail gunung (`camper-man-3.glb`), gunakan helper `attachPolyPhotographer` agar tangan memegang kamera DSLR dengan IK.

---

## 3. Desain Lintasan & Level Design

### 3.1 Struktur Geografi Lintasan
- **Tipe Lintasan:** **Point-to-Point (Non-Closed)** menggunakan kurva 3D `CatmullRomCurve3` sepanjang **2.500 meter**, menurun dari elevasi **Y = 300 m (Puncak)** hingga **Y = 0 m (Lembah)**.
- **Lebar Lintasan Dinamis:** Bervariasi antara **6,5 m** (bagian teknis *singletrack* / *rock arch*) hingga **10 m** (area start, berm lebar, dan sprint finish).
- **Kemiringan, Hairpin & Banking:** Rata-rata gradien turun **-10% hingga -16%**, dilengkapi **Banked Turns** (kemiringan lateral `bankAngle` hingga ±18°), **2–3 tikungan Hairpin / Switchback tajam** bertanda papan panah `<<<` yang memaksa pemain mengerem atau melakukan *dirt skid*, serta beberapa *roller* dan **Kicker Ramp** kayu/tanah untuk momen *airtime*.
- **Split Line (*Pro Line* vs *Chicken Line*):** Di 3–4 titik krusial (Sektor 02–04), lintasan bercabang menjadi **Pro Line** (jalur sempit/dalam berhadiah jarak lebih pendek + *Clean Landing Boost* via *wooden drop/kicker*) dan **Chicken Line** (jalur luar lebih lebar dan mulus tanpa hambatan batu, ~1–1,5 detik lebih lambat), ditandai pita merah-putih & panah kayu.
- **Gradasi Atmosfer (300m → 0m) & Sentuhan Lokal:** Puncak diselimuti kabut tipis pinus yang sejuk, lalu terbuka ke panorama tebing terang di *Windy Ridge* (dengan `plane.glb` melintas di bawah elevasi pemain), dan menghangat menuju lembah finish. Dilengkapi rambu kuning lokal (*"TURUNAN CURAM · CEK REM!"*, *"HATI-HATI JURANG"*), serta warung kafe *Ngopi Puncak / Teh Hangat* di start & finish.
- **Terrain & Pengaman Tebing:**
  - Mesh lereng gunung menerus di kiri-kanan lintasan (sisi dalam berupa tebing batu & hutan naik, sisi luar berupa lereng curam mengarah ke lembah dan panorama awan/matahari).
  - Pembatas visual alami (deretan `amber-rock.glb`, pagar kayu, pita merah-putih balap MTB) + batas fisik lembut dan **auto-respawn checkpoint** bila pemain melewati tepi jurang.

### 3.2 Pembagian 5 Sektor Turunan

| Sektor | Nama Zona | Rentang Jarak & Elevasi | Karakteristik Medan, Obstacle & Aset Utama | Tantangan Gameplay |
| :---: | :--- | :--- | :--- | :--- |
| **01** | **Basecamp Puncak** | `0 – 420 m` · `300m → 255m` | Start dari pelataran `mountain-restaurant.glb` + `mountain-hut.glb` (*Ngopi Puncak*), `bike-rack.glb`, penonton `mountain_characters` bersorak (`wave`), `dog.glb` dekat pondok, `wind-sock.glb` di gerbang start. Permukaan tanah padat (*hardpack*). | Membangun kecepatan awal, pengenalan kontrol belok & rem di turunan -9%. |
| **02** | **Hutan Pinus (Pine Flow)** | `420 – 1.000 m` · `255m → 180m` | Hutan rapat `stone-pine.glb` (150+ pohon instanced) & `tropical-bush.glb`, tikungan S dengan **berm miring**, **1 Hairpin tajam `<<<`**, plus **Fallen Log** (`dead-tree.glb`), **Akar Pohon Melintang**, **Kubangan Lumpur**, `pig.glb` melintas, dan 1 `mountain-hut.glb` checkpoint. | Menjaga ritme *flow* di berm & *tap rem/skid* di hairpin, bunnyhop batang pohon, serta hindari lumpur (kecuali pakai Gravel). |
| **03** | **Gerbang Batu & Rock Garden** | `1.000 – 1.540 m` · `180m → 110m` | Meluncur menembus **`rock-arch.glb`** (difoto `camper-man-3.glb` ber-flash), **Split Line** (jembatan kayu sempit *skinny bridge* + *wooden drop* vs jalur luar), **Rock Garden** (`amber-rock.glb` + `rock.glb`), **Aliran Air Gunung**, & **Batu Longsor Kecil**. | Membaca jalur bersih, memakai `SPACE` (Bunnyhop) di bibir ramp/drop untuk melompati batu & meraih **Clean Landing Boost**. |
| **04** | **Punggungan Angin (Windy Ridge)** | `1.540 – 2.060 m` · `110m → 45m` | Tebing terbuka berpanorama lembah, **2 tikungan Hairpin tebing**, deretan **`wind-sock.glb`** berputar, fotografer trail di bibir loncatan, serta **`plane.glb`** terbang rendah melintasi lembah di bawah elevasi jalur dengan baling-baling berputar. | **Mekanik Crosswind** (koreksi kemudi saat *gust*, terutama di udara) & pengereman akurat sebelum hairpin tebing. |
| **05** | **Sprint Lembah & Finish Lodge** | `2.060 – 2.500 m` · `45m → 0m` | Turunan paling curam (-15%) menuju *final table-top jump*, `chicken.glb` di tepi jalur desa lembah, garis finish di depan **`mountain-restaurant.glb`** lembah, landasan perintis dengan **`plane.glb`** terparkir + `wind-sock.glb`, serta kerumunan `mountain_characters` (`dance`, `sit_eat`, `wave`). | *Full aero sprint* menuju finish, eksekusi lompatan penutup, dan adu catatan waktu/posisi terakhir. |

### 3.3 Katalog Obstacle & Hazard Gunung
Untuk memastikan setiap sektor punya variasi rintangan dan *counterplay* yang jelas:

| No | Obstacle | Aset & Lokasi | Efek jika Terkena | Cara Mengatasi (*Counterplay*) & Reward |
| :-: | :--- | :--- | :--- | :--- |
| 1 | **Batang Pohon Tumbang (*Fallen Log*)** | `dead-tree.glb` / batang kayu melintang sebagian jalur (Sektor 02) | `-25%` kecepatan + *wobble* 0,5 detik | **Bunnyhop (`SPACE`)** tepat sebelum batang → `LOG CLEAR! +BOOST` & Flow Combo, atau ambil jalur tepi yang kosong. |
| 2 | **Akar Pohon Melintang (*Pine Roots*)** | Strip akar timbul prosedural di jalur hutan (Sektor 02) | *Micro-shake* kamera & pengurangan kecepatan ringan | Melintas tegak lurus tanpa belok mendadak, atau *bunnyhop* di atasnya. |
| 3 | **Kubangan Lumpur & Aliran Air** | Zona `mud` & `stream` di dasar lereng (Sektor 02–03) | Sepeda selain **Gravel** melambat drastis + cipratan lumpur | Pakai **Gravel** agar tetap stabil & cepat, atau pilih jalur tepi yang lebih kering. |
| 4 | **Rock Garden & Batu Longsor Kecil** | `amber-rock.glb` + `rock.glb` statis, plus 2–3 batu kecil menggelinding dari tebing dengan *telegraph* debu (Sektor 03) | `-25%` kecepatan + *wobble* 0,6 detik | Baca celah jalur bersih, *bunnyhop* melompati batu, atau ambil *Chicken Line*. |
| 5 | **Jembatan Kayu Sempit & Wooden Drop** | Papan kayu ~2,6 m melintasi celah air + *drop* (Sektor 03–04) | Terjatuh dari sisi jembatan → masuk aliran air/lumpur di bawahnya (lambat, tidak game over) | Jaga garis lurus di atas papan (*licin saat `gerimis`*) untuk memangkas waktu + **Clean Landing Boost**. |
| 6 | **Satwa Gunung Melintas** | `pig.glb` (babi hutan Sektor 02), `dog.glb` (Sektor 01/05), `chicken.glb` (Sektor 05) | `-30%` kecepatan + *wobble* 0,5 detik | *Bunnyhop* di atasnya atau *near-miss* → `+14%` stamina + `WILDLIFE DODGE!` + Flow Combo. |
| 7 | **Hairpin Tebing & Crosswind Gust** | Rambu `<<<` + `wind-sock.glb` (Sektor 02 & 04) | Terlempar ke sisi luar tikungan oleh gaya sentrifugal ($v^2/R$) atau angin samping | *Tap rem* sebelum *apex* + **Dirt Skid (`S + A/D`)** dan koreksi arah melawan hembusan `wind-sock`. |

### 3.4 Mountain Micro-Events & Living Trail
- **Fotografer Trail Gunung (`camper-man-3.glb`):** Ditempatkan di mulut `rock-arch.glb` dan bibir *kicker jump* Sektor 04 memakai `attachPolyPhotographer`. Ketika pemain melintas cepat atau melayang di depannya, muncul kilatan *camera flash* + bonus stamina & toast `TRAIL PHOTO!`.
- **Marshal & Penonton Bersorak:** Penonton `mountain_characters` (`wave`, `dance`) berjaga di luar pita tikungan berm utama agar atmosfer balapan terasa ramai.
- **AI Downhill yang Hidup:** 5 pembalap AI aktif melompat di *kicker ramp*, melakukan *skid* berdebu di *hairpin*, serta terbagi antara mengambil *Pro Line* dan *Chicken Line*.

---

## 4. Mekanik Gameplay & Fisika Downhill

Mengikuti arsitektur simulasi `FIXED_DT = 1 / 120` detik dari `src/race.ts`, fisika downhill memperluas model sepeda yang sudah ada dengan gaya medan gunung yang terasa realistis namun tetap responsif di keyboard & mobile:

### 4.1 Model Fisika Turunan
1. **Akselerasi Gravitasi Lereng:**
   - Gaya turunan proporsional terhadap `sin(slopeAngle)`: saat meluncur di turunan curam tanpa mengayuh (*coasting*), kecepatan tetap meningkat alami (freehub berbunyi klik-klik khas downhill).
   - Mengayuh (`W` / Joystick atas) memberi tambahan akselerasi awal & keluar tikungan.
   - **Aero Tuck / Sprint (`SHIFT` / tombol `SPRINT`):** menurunkan hambatan udara ($C_d$) dan menambah daya kayuh untuk menembus 70–85 km/h di jalur lurus.
2. **Permukaan Medan (Surface Grip & Rolling Resistance):**
   - `hardpack` (tanah padat): grip tinggi, hambatan rendah (baseline).
   - `loose_dirt` (tanah gembur / sisi pinggir): grip sedang, menghasilkan debu cokelat saat berbelok tajam, memperlambat sedikit jika keluar jalur utama.
   - `mud` & `stream` (kubangan lumpur & aliran air): hambatan tinggi + selip untuk Roadbike/Fixie/Seli, sementara **Gravel** tetap stabil dan cepat menerjang.
   - `rock_garden` (zona batu): hambatan tinggi + *micro-shake* kamera & risiko *wobble* jika kecepatan tinggi tanpa bunnyhop (kecuali Gravel yang punya toleransi lebih baik).
   - `wood_ramp` / `wood_bridge`: grip mantap saat kering, licin saat cuaca `gerimis`; ujung ramp memberi vektor kecepatan vertikal ke atas proporsional dengan kecepatan masuk.
   - **Cuaca `gerimis`:** mengurangi grip lateral `loose_dirt`, `wood_bridge`, & `rock_garden` sebesar ~18%, memperpanjang jarak pengereman, dan mengaktifkan percikan lumpur.
3. **Banked Berm & Gaya Sentrifugal ($v^2/R$):**
   - Pada tikungan berm, `bankAngle` membantu gaya belok ke dalam tikungan sehingga pemain bisa menikung kencang tanpa terlempar ke sisi luar; jika masuk terlalu pelan di sisi atas berm, gravitasi lateral menarik sepeda turun ke tengah lintasan.
   - Di tikungan *hairpin* tajam, gaya sentrifugal mendorong sepeda ke sisi luar apabila kecepatan terlalu tinggi-memaksa pemain mengerem sebelum *apex* atau memakai *dirt skid*.
4. **Pengereman & Rear-Wheel Skid (`S` + `A/D`):**
   - Pengereman halus sebelum tikungan tajam mengurangi risiko keluar lintasan (*overshoot*).
   - Menahan rem + belok pada kecepatan > 30 km/h memicu *dirt skid* (efek debu + audio gesekan kerikil) untuk memutar hidung sepeda cepat di tikungan *hairpin*.
5. **Jump, Airtime, Clean Landing & Flow Combo:**
   - Melewati *kicker ramp* atau menekan `SPACE` tepat di puncak *roller/ramp/batang pohon* meluncurkan sepeda ke udara (`hopY`, `hopVel`, `hopPitch`).
   - **Clean Landing:** Mendarat kembali di lereng menurun tanpa menabrak batu memberi **+12% stamina** dan **speed burst singkat (1,2 detik)** + notifikasi `CLEAN LANDING!`.
   - **Flow Combo:** Menyambung aksi berurutan (*berm carve → jump → clean landing → obstacle/wildlife clear → trail photo*) meningkatkan *Flow Combo* untuk bonus stamina & akselerasi ringan keluar tikungan.
   - **Hard Landing / Obstacle Hit:** Menabrak batu `amber-rock.glb`, batang pohon, atau satwa di kecepatan tinggi memicu *wobble* (0,5–0,6 detik), kehilangan ~25–30% kecepatan, dan guncangan kamera.
6. **Crosswind (Sektor 04):**
   - Zona angin bertiup periodik (*gust cycle* 4–6 detik) searah orientasi `swivel` pada `wind-sock.glb`.
   - Memberikan gaya lateral terukur (lebih terasa 1,6× saat sedang di udara) agar menantang tanpa terasa tidak adil.
7. **Out-of-Bounds / Jatuh Jurang:**
   - Jika `|lat|` melebihi tepi jurang terbuka, muncul transisi singkat (0,8 detik) dan pemain otomatis di-*respawn* di tengah lintasan 15 meter sebelum titik jatuh dengan penalti waktu alami (tanpa game over keras).

### 4.2 Performa 4 Sepeda Existing di Mode Downhill
Semua 4 sepeda yang ada di `src/bikeModels.ts` dapat digunakan agar pemain bebas bereksperimen, dengan karakteristik nyata:

| Sepeda | Kekuatan di Downhill | Kelemahan di Downhill | Rekomendasi |
| :--- | :--- | :--- | :--- |
| **GRAVEL** (`700×45c`) | Grip tanah & batu terbaik, penalti *rock garden* paling kecil, landing paling stabil | Top speed sedikit di bawah Roadbike di jalur mulus | **Rekomendasi Utama (Badge: `COCOK DOWNHILL`)** |
| **SELI** (`20"`) | Bunnyhop tertinggi di ramp, paling lincah di tikungan *hairpin* | Lebih goyang di *rock garden* kecepatan tinggi | Gaya bermain *trick & jump* |
| **FIXIE** | *Skid* paling tajam di tikungan tanah, akselerasi keluar berm cepat | Tombol `S` bekerja sebagai *backpedal / skid brake* (jarak rem lebih panjang daripada rem cakram) | Mode tantangan (*expert*) |
| **ROADBIKE** | Top speed tertinggi di jalur *hardpack* lurus & *aero tuck* | Grip tanah paling licin & penalti batu terbesar | *High-risk, high-reward* |

*(Opsional Fase Lanjutan: dapat menambahkan sepeda ke-5 khusus **MTB Downhill Full-Suspension** jika diinginkan di iterasi berikutnya.)*

### 4.3 Format Pertandingan (Rekomendasi MVP)
**Downhill Race (6 Pembalap: 1 Player + 5 AI) + Target Medali Waktu:**
- Start serentak (atau *staggered rolling start* di gerbang puncak) menuruni gunung melawan 5 pembalap AI dengan jalur dan ritme lompatan alami.
- Sekaligus memiliki **Target Waktu Medali** (contoh untuk lintasan 2,5 km):
  - 🥇 **EMAS:** `< 02:25.00`
  - 🥈 **PERAK:** `< 02:45.00`
  - 🥉 **PERUNGGU:** `< 03:10.00`
- Alasan memilih format gabungan ini: terasa ramai & kompetitif seperti *Mountain Downhill Race*, sekaligus memberi motivasi mengejar *Personal Best* seperti *Time Attack*.

---

## 5. Desain UI/UX, Kamera & Audio

### 5.1 Alur Navigasi & Menu
1. **Main Menu → PLAY → Modal Pilih Mode (`#mode-select-modal`):**
   - Diperluas dari 2 kartu menjadi **3 kartu mode**:
     1. **RACE** (aksen merah) - *Sirkuit 2 Lap · Kota Bekasi*
     2. **FREE ROAM** (aksen hijau) - *Jalan-Jalan Bekasi · Offline / Online*
     3. **DOWNHILL** (aksen amber/oranye gunung `#d97706`) - *Turun Gunung 2,5 KM · Puncak ke Lembah*
   - Grid 3 kolom di desktop & mobile landscape, 1 kolom di layar sangat sempit.
2. **Garasi (`#garage`):**
   - Mode terkunci dengan subjudul `MODE DOWNHILL · Puncak ke Lembah · 2.5 KM`.
   - Preview 3D menampilkan karakter yang dipilih **berdiri di depan samping sepeda** (konsisten dengan garasi Race/Free Roam) dengan latar puncak gunung (`mountain-hut.glb`, `stone-pine.glb`, dan panorama lembah).
   - Kartu sepeda **GRAVEL** menampilkan label kecil `REKOMENDASI` khusus saat masuk mode Downhill.

### 5.2 HUD In-Game Downhill
Memanfaatkan komponen HUD existing di `index.html` & `src/hud.ts` dengan penyesuaian kontekstual:
- **Kiri Atas (`.hud-brand`):**
  - Baris lokasi: nama sektor aktif (`01 / BASECAMP PUNCAK`, `02 / HUTAN PINUS`, `03 / GERBANG BATU`, `04 / PUNGGUNGAN ANGIN`, `05 / SPRINT LEMBAH`).
  - Baris progres (menggantikan `LAP 1 / 2`): `ELEV 240M · -12%` (elevasi tersisa & persentase kemiringan real-time).
- **Tengah Atas (`.hud-top-center`):**
  - Posisi (`1ST / 6`) + progress bar lintasan Puncak → Lembah (`0%` s.d. `100%`).
- **Kanan Atas (`.minimap-box`):**
  - SVG minimap point-to-point jalur gunung (titik hijau Start, kotak finish, garis sektor, titik pembalap) + tombol `#btn-mobile-pause` di bawahnya untuk mobile.
  - Badge **Angin (`WIND ◀ 18 KM/H`)** muncul otomatis hanya saat memasuki zona berangin (Sektor 04).
- **Notifikasi Event (`#toast` / combo badge):**
  - `CLEAN LANDING! +BOOST`, `AIRTIME 1.6D`, `LOG CLEAR! +BOOST`, `WILDLIFE DODGE!`, `TRAIL PHOTO!`, `ROCK ARCH CLEAR!`, serta delta checkpoint hijau/merah (`CHECKPOINT 02 · -1.4D` / `+0.9D`) dan badge **Flow Combo (`3× FLOW`)**.
- **Modal Finish (Strava-style Downhill Card):**
  - Menampilkan Peringkat Finish, Medali (`🥇 EMAS` / `🥈 PERAK` / `🥉 PERUNGGU`), Waktu Total & perbandingan *Personal Best*, Elevasi Drop (`-300 m`), Max Speed, Total Airtime, Clean Landings, dan Near Miss/Obstacles Cleared.
- **Kontrol Desktop & Mobile:**
  - Tetap 100% konsisten: Desktop memakai WASD/Panah + `SHIFT` + `SPACE` + Pointer Lock mouse-look + `ESC` Pause (dengan wallpaper); Mobile memakai Joystick kiri + geser kanan layar untuk kamera + tombol `SPRINT`, `HOP`, `WLI`, `BEL` + tombol Pause di bawah minimap.

### 5.3 Kamera & Feedback Visual
- **Dynamic Speed FOV:** FOV kamera membesar halus dari default menuju `+10°` saat menuruni lereng > 55 km/h atau saat melayang di udara, memperkuat sensasi kecepatan.
- **Terrain Camera Shake:** Getaran mikro prosedural (berbasis sinus frekuensi tinggi, amplitudo sangat terkontrol agar tidak membuat pusing) saat melintasi *rock garden* dan impuls singkat saat mendarat dari lompatan.
- **Partikel Tanah & Debu:** Partikel debu cokelat/amber keluar dari ban belakang saat *skid*, menikung cepat di tanah gembur, atau mendarat.

### 5.4 Audio Prosedural (`src/audio.ts`)
- **High-Speed Wind Rush:** Memanfaatkan `windFilter` / `windGain` yang sudah ada, diperkuat pada kecepatan tinggi & saat *airtime*.
- **Tire-on-Dirt & Rock Clatter:** Memanfaatkan kanal `gravelGain` yang sudah ada untuk gesekan ban di tanah + *procedural click/thump* saat melibas batu atau mendarat keras.
- **Mountain Ambience:** Suara angin pinus lembut + deru baling-baling turboprop halus ketika `plane.glb` melintas di dekat lembah.

---

## 6. Arsitektur Teknis & Rencana Modularisasi

### 6.1 File Baru yang Dibuat
| File | Tanggung Jawab |
| :--- | :--- |
| `src/downhillTrack.ts` | Definisi kurva 3D point-to-point 2,5 km, profil elevasi (300m → 0m), `bankAngle`, lebar jalur, daftar sektor, ramp/kicker, zona *rock garden*, zona *crosswind*, checkpoint, proyeksi minimap, serta helper `sampleDownhillPose(s, lat)`. |
| `src/downhillWorld.ts` | Membangun mesh permukaan lintasan (tanah, kerikil, lumpur, aliran air, jembatan kayu sempit, papan ramp, garis start/finish), lereng tebing & lembah prosedural, penempatan terstruktur 12 aset gunung + obstacle (`dead-tree.glb`, akar, batu longsor, wildlife, fotografer trail) dengan anti-overlap footprint, instancing `stone-pine.glb` & `amber-rock.glb`, gradasi kabut/atmosfer sesuai elevasi, serta loop animasi (`wind-sock.glb` `swivel`, `plane.glb` `prop_l`/`prop_r` & flight path, serta `mountain_characters` mixer + distance culling). |
| `src/downhillSim.ts` | Simulasi fisika 120Hz downhill (gravitasi lereng, aero tuck, berm assist + gaya sentrifugal hairpin, skid, jump/airtime/landing boost, obstacle & wildlife collision/clear, crosswind force, Flow Combo, cliff respawn, AI downhill 5 pembalap, split checkpoint & kalkulasi medali). |

### 6.2 Modifikasi File Existing
| File | Perubahan |
| :--- | :--- |
| `scripts/prune-glb-anims.mjs` | Tambah folder `mountain_characters` ke `KEEP_BY_FOLDER` dan jalankan optimasi biner. |
| `src/types.ts` | Perluas `GameMode = 'race' \| 'freeroam' \| 'downhill'`; tambah `DownhillSample`, `DownhillSurface`, field statistik downhill di `RaceStats` (`elevationDropM`, `totalAirtimeSec`, `cleanLandings`, `medal`), serta `downhillBestTime` & `downhillBestSplits` di `SaveData`. |
| `src/polyMollyAssets.ts` | Daftarkan seluruh 12 GLB baru (`POLY_MOUNTAIN_CHARACTERS`, tambahan di `POLY_BUILDINGS`, `POLY_TREES`, `POLY_UTILITIES`, `POLY_VEHICLES`). |
| `src/main.ts` | Lazy-init `downhillTrack` + `downhillWorld` + `downhillSim` (mengikuti pola `ensureFreeRoamWorld()` agar startup awal tetap cepat), routing mode `downhill` pada garage preview berdiri, countdown, loop animasi, kamera, audio, dan finish modal. |
| `src/hud.ts` | Tambah dukungan `setMode('downhill')`, `initDownhillMinimap()`, `updateDownhill()`, `showDownhillPauseModal()`, dan `showDownhillFinishModal()`. |
| `index.html` & `src/style.css` | Tambah kartu mode **DOWNHILL** di `#mode-select-modal`, grup SVG `#minimap-downhill`, indikator angin HUD, dan styling responsif desktop & mobile. |
| `src/audio.ts` | Tambah `updateDownhillAmbience(...)`, SFX *clean landing*, *hard landing*, dan *rock clatter*. |
| `AGENTS.md` | Tambahkan daftar aset gunung baru ke bagian verified `+Z` reference. |

### 6.3 Strategi Performa & Loading
- **Lazy-Loading Aset Downhill (Rekomendasi):** Alih-alih menambah beban preloader boot awal (+2,5–3 MB bagi pemain yang hanya mau main Race Bekasi), 12 aset gunung dapat di-preload **saat pertama kali pemain memilih mode DOWNHILL** (menampilkan bar loading singkat 1–2 detik, lalu tersimpan permanen di `CacheStorage` via `src/assetCache.ts` sehingga kunjungan berikutnya instan).
- **Draw-Call Budget:**
  - `stone-pine.glb` (150–250 pohon) → **≤ 3 draw calls** via `buildInstancedPolyModel()`.
  - `amber-rock.glb` + `rock.glb` (120–180 batu) → **≤ 2 draw calls** via `buildInstancedPolyModel()`.
  - `mountain_characters` (~15–20 NPC di start, checkpoint, finish) → **1 draw call per karakter** (merged `SkinnedMesh`) + update animasi hanya untuk NPC dalam jarak `cullDist`.
  - Target total frame time: **60 FPS** di desktop (`standar`/`tinggi`) dan **45–60 FPS** di mobile (`ringan`/`standar`).

---

## 7. Roadmap Implementasi & Kriteria Penerimaan (Acceptance Criteria)

### Fase 1 - Pipeline Aset & Integrasi Menu
- [ ] Jalankan pruning animasi pada 5 karakter `mountain_characters/` via `scripts/prune-glb-anims.mjs` (verifikasi penurunan ukuran ≥ 60%).
- [ ] Daftarkan 12 aset baru di `src/polyMollyAssets.ts` dan sembunyikan seluruh mesh `col_*`.
- [ ] Tambahkan kartu **DOWNHILL** pada `#mode-select-modal` dan dukungan `GameMode = 'downhill'`.

### Fase 2 - Lintasan & Dunia Pegunungan
- [ ] Implementasikan `src/downhillTrack.ts` (2,5 km, drop 300 m, 5 sektor, 2–3 hairpin `<<<`, 3–4 split line, berm, ramp, rock garden, mud/stream, crosswind).
- [ ] Implementasikan `src/downhillWorld.ts` dengan terrain gunung tanpa celah, gradasi atmosfer puncak-ke-lembah, seluruh 12 aset + katalog obstacle & micro-events (fallen log, akar, jembatan kayu, batu longsor, wildlife, fotografer `attachPolyPhotographer`) terpasang rapi tanpa tumpang tindih (`placedBounds`), gerbang `rock-arch.glb` bersih dilalui sepeda, `wind-sock.glb` berputar, dan `plane.glb` melintas lembah dengan baling-baling berputar.
- [ ] Preview garasi mode Downhill menampilkan karakter berdiri di depan samping sepeda di pelataran puncak gunung.

### Fase 3 - Fisika Downhill, AI & Audio
- [ ] Implementasikan `src/downhillSim.ts` (120Hz): gravitasi turunan, berm assist + gaya sentrifugal hairpin, pengereman/skid (termasuk backpedal Fixie), ramp jump + clean landing boost, lumpur/air/rock garden drag, obstacle & wildlife clear/hit, Flow Combo, crosswind, cliff respawn, dan 5 AI pembalap downhill yang aktif melompat & memilih split line.
- [ ] Integrasikan kamera dinamis (FOV speed boost, subtle shake, tetap mendukung Pointer Lock desktop & touch drag mobile) dan audio downhill.

### Fase 4 - HUD, Medali, Balancing & QA
- [ ] Implementasikan HUD elevasi/slope, minimap point-to-point, indikator angin, Flow Combo badge, toast event & split delta checkpoint (`downhillBestSplits`), dan Strava Finish Card + sistem Medali & Best Time.
- [ ] Uji responsivitas desktop + mobile landscape, uji semua 4 sepeda dari start sampai finish tanpa stuck/jatuh menembus terrain.
- [ ] Lolos `npm run build` (`tsc --noEmit && vite build`) tanpa error.

---

## 8. Risiko & Mitigasi

| Risiko | Dampak | Mitigasi |
| :--- | :--- | :--- |
| Ukuran aset camper mentah terlalu besar (7 MB) | Loading lambat di mobile | Pruning animasi via `prune-glb-anims.mjs` + lazy-load khusus saat memilih Downhill + `CacheStorage`. |
| Sepeda menembus terrain atau tersangkut saat mendarat dari ramp curam | Pengalaman rusak / frustrasi | Gunakan ground height analitik langsung dari `sampleDownhillPose(s, lat)` (bukan raycast mesh), ditambah clamp `hopY >= 0` dan *safe recovery* jika `|lat|` melebihi batas. |
| Terlalu sulit / terlalu sering jatuh di mobile | Pemain cepat menyerah | Beri *berm assist* halus di tikungan, lebar jalur minimal 6,5 m, serta batas pengaman alami sebelum jurang agar kesalahan hanya mengurangi kecepatan kecuali benar-benar keluar jalur ekstrem. |

---

## 9. Keputusan Desain Sebelum Mulai Implementasi (Rekomendasi Default)

1. **Format Balapan Downhill:** **Race 6 Pembalap (Kamu + 5 AI) sekaligus Target Medali Waktu** *(direkomendasikan - jauh lebih hidup dan kompetitif dibandingkan solo time attack)*.
2. **Sepeda:** Menggunakan **4 sepeda yang sudah ada dulu untuk MVP** (dengan **Gravel** sebagai rekomendasi utama), lalu tambahkan sepeda ke-5 **MTB Downhill Full-Suspension** sebagai *unlockable reward* setelah meraih Medali Perak/Emas pada fase lanjutan.
3. **Loading Aset Gunung:** **Lazy-load** 12 aset gunung saat pertama kali pemain memilih mode Downhill dan simpan permanen ke `CacheStorage` *(direkomendasikan agar boot awal mode Bekasi tetap cepat)*.
