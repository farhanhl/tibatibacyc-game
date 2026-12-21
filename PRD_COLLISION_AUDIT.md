# PRD: Audit & Perbaikan Presisi Collision Seluruh Mode

**Total Temuan Terverifikasi**: **53 masalah** (**15 P0 Kritis**, **27 P1 Tinggi**, **11 P2 Menengah**)  
**Cakupan**: Free Roam (`freeroam.ts`), 3 Mode Karir Kota (`courierSim.ts`, `bikeToWorkSim.ts`, `koplingSim.ts`), Road Race (`race.ts`, `track.ts`, `city.ts`, `traffic.ts`, `events.ts`, `anomaly.ts`), Downhill (`downhillSim.ts`, `downhillTrack.ts`, `downhillWorld.ts`), Coastal Gravel (`coastalGravelSim.ts`, `coastalGravelTrack.ts`, `coastalGravelWorld.ts`), serta verifikasi langsung bounding box GLB di `public/assets/object/` dan `src/assets/polyMollyAssets.ts`.

---

## 1. Ringkasan Akar Penyebab
1. **Collider lingkaran (`this.circles`) terlalu besar atau ganda di atas AABB persegi** → menciptakan dinding tak kasatmata `2–5m` di depan warung, kafe, halte, dan jalur sepeda.
2. **Offset pivot/rotasi GLB tidak sinkron dengan pusat hitbox** → misalnya `dead-tree.glb` (Coastal Gravel) ber-pivot di pangkal batang sehingga timbul dinding kosong `2.4m` di kiri, dan cluster cone Road Race memakai offset world `(X, Z)` alih-alih basis trek `(right, tangent)`.
3. **Objek solid tanpa collider** → gardu tol tengah GT Bekasi Barat, buaya di lintasan Coastal Gravel, anomali, mobil patroli Kopling, perumahan NW Suburb, perahu/tiang jembatan Kalimalang, dan seluruh prop trotoar Road Race.
4. **Teleportasi / snap elevasi & dinding sisi** → bibir ramp Downhill jatuh `-1.45m` dalam 1 frame, jembatan kayu Downhill melenceng `1.2m` dari jalur tabraknya, jembatan kayu Coastal Gravel naik `+0.41m` menembus sisi, serta masuk flyover/dermaga/jembatan hutan dari samping.
5. **Hitbox rintangan & kendaraan tidak sesuai proporsi visual + ambang `hopY` terlalu rendah** → kucing/ayam `10×` lebih besar dari visual, truk/bus bisa di-bunnyhop menembus kabin, genangan Bike to Work terbenam di bawah aspal (`100%` tak terlihat), dan tidak ada pemisahan antar sepeda di Downhill & Coastal Gravel.
6. **Kurangnya fixed sub-stepping & circular wrap-around** → sepeda kecepatan tinggi menembus dinding tipis `0.4m` atau melewatkan lubang/kucing saat frame drop, dan cek `s = 0` tidak membungkus garis finis.

---

## 2. Fase 1 — P0: Dinding Tak Kasatmata, Teleportasi & Collider Hilang Kritis (15 Temuan)

### A. Free Roam & 3 Mode Karir Kota (`src/modes/freeroam/freeroam.ts`, `src/modes/career/bikeToWorkSim.ts`)
| # | Lokasi | Temuan Terverifikasi | Perbaikan Presisi |
| :-: | :--- | :--- | :--- |
| **1** | `src/modes/freeroam/freeroam.ts:3352-3354` | **JPO Jl. Ahmad Yani** mendaftarkan `circles` ganda `r = 5.0m` di `x = ±11.1, z = 48` yang menjorok **`2.75m` ke tengah jalur sepeda hijau** (`±5.25m`), menyebabkan tabrakan tak kasatmata di jalur sepeda. | Hapus 2 `circles.push` redundan; pertahankan AABB menara trotoar yang sudah presisi. |
| **2** | `src/modes/career/bikeToWorkSim.ts:264, 343` | **Semua genangan air Bike to Work tidak terlihat 100%** karena dirender di `y = 0.035` (di bawah aspal jalan `0.04–0.052` dan paving `0.062`). | Naikkan ke `y = 0.068` dengan `polygonOffset` agar seluruh genangan terlihat jelas di atas jalan/gang. |
| **3** | `src/modes/career/bikeToWorkSim.ts:69, 535-545` | **Perbaikan jalan Gang Harapan (Rute 0) mustahil dihindari**: lingkaran `r = 2.2m` menutupi seluruh koridor `4.1m` (`±2.05m`) tanpa cek `hopY`. | Ubah ke OBB sempit mengikuti visual cone (`±1.0m`), geser ke satu sisi gang agar sisa celah `>= 1.6m`, dan tambahkan lolos bunnyhop (`hopY >= 0.60m`). |
| **4** | `src/modes/career/bikeToWorkSim.ts:53, 547-579` | **Checkpoint, tujuan, & kopi Bike to Work tanpa guard `!onFlyover`** → melintas di atas Flyover KH Noer Ali (`y = 8.5m`) memicu Checkpoint 2 Gang Harapan di bawahnya. | Wajibkan `!onFlyover` pada cek checkpoint, tujuan kantor, dan coffee stop. |
| **5** | `src/modes/freeroam/freeroam.ts:3306-3318` | **Gardu tengah GT Bekasi Barat (`z = 0`) tidak punya collider** → pemain tembus lurus gardu & pulau beton tengah. | Tambahkan AABB gardu tengah `{ minX: tx - 4.5, maxX: tx + 4.5, minZ: tz - 1.0, maxZ: tz + 1.0 }`. |
| **6** | `src/modes/freeroam/freeroam.ts:3430-3441` | **Warung Tenda (`reed-market-stall.glb @1.65`)** punya `r = 3.8m` (`+0.85 = 4.65m`) yang mendorong pemain keluar dari pusat marker interaksi merah (`dist = 4.4m`). | Hapus `circles.push({ r: 3.8 })`; rapatkan AABB terotasi ke dimensi visual (`2.6 × 2.3m`). |
| **7** | `src/modes/freeroam/freeroam.ts:3445-3464` | **Halte TransPatriot (`bus-shelter.glb @1.25`)** memakai `r = 3.8m` sehingga menjorok `3.58m` memblokir tengah trotoar di 5 titik. | Hapus `circles.push({ r: 3.8 })`; rapatkan kedalaman AABB ke `1.15m` sesuai visual (`1.07m`). |

### B. Road Race (`src/modes/race/race.ts`, `src/modes/race/track.ts`, `src/systems/traffic.ts`)
| # | Lokasi | Temuan Terverifikasi | Perbaikan Presisi |
| :-: | :--- | :--- | :--- |
| **8** | `src/modes/race/race.ts:465, 608-621, 942` | **Trotoar Road Race (`8.45..12.15m`) bebas tabrakan 100%** — menembus 96 lampu jalan, tiang gantry, meja air, fotografer, dan 24 pejalan kaki, sekaligus lebih cepat dari aspal untuk `mtb` (`rollSidewalk 0.31 < 0.34`). | Tambahkan collider objek trotoar (tiang lampu, tiang gantry, meja air, gerobak, pejalan kaki) dan naikkan `rollSidewalk` (`>= 0.44`) agar trotoar bukan jalur curang. |
| **9** | `src/modes/race/race.ts:593-605`, `src/modes/race/track.ts:224` | **Ambang Flyover tidak sinkron (`1.35m` fisika vs `1.50m` tembok visual)** → pengendara trotoar diteleportasi `4.15m` ke samping menembus parapet, dan muncul dinding tak kasatmata `9.16m` sebelum flyover dimulai. | Samakan threshold visual & fisika ke `1.50m`; blokir ujung parapet di `|lat| > 8.45` saat memasuki tanjakan flyover dengan pantulan/perlambatan nyata, dan rapatkan `flyMax` ke `8.45m` dengan gesekan dinding. |
| **10** | `src/modes/race/race.ts:988-1006`, `src/systems/traffic.ts:276-280` | **Mobil pinggir jalan menabrak pemain DI ATAS trotoar lalu menjepitnya ke tengah badan mobil** (`clamp ±7.85m`), tanpa cek elevasi/`hopY`. | Abaikan tabrakan kendaraan jalan jika pemain berada di trotoar (`|r.lat| > 8.65 && surfaceY > 0.15`), arahkan push-out ke sisi jalan yang bebas (bukan mengarah masuk ke bodi mobil), dan sesuaikan `halfWidth` per tipe kendaraan. |

### C. Downhill & Coastal Gravel (`coastalGravelWorld.ts`, `coastalGravelSim.ts`, `downhillTrack.ts`, `downhillSim.ts`, `downhillWorld.ts`)
| # | Lokasi | Temuan Terverifikasi | Perbaikan Presisi |
| :-: | :--- | :--- | :--- |
| **11** | `src/modes/coastal/coastalGravelWorld.ts:747-761`, `coastalGravelSim.ts:479-495` | **Batang kayu apung (`dead-tree.glb`) di Coastal Gravel memiliki dinding tak kasatmata `2.2–2.4m` di sisi kiri** karena pivot model di pangkal batang (`Y ∈ [0, 6.88]`), bukan di tengah. | Pusat-ulangkan mesh kayu pada titik tengahnya (`-halfLen` sepanjang sumbu lokal), sinkronkan `halfWidth` dengan panjang visual (`~1.2m`), dan naikkan ambang lompat bersih ke `hopY > 0.45m`. |
| **12** | `src/modes/downhill/downhillTrack.ts:365-373`, `downhillSim.ts:631-648` | **Bibir ramp Downhill menjatuhkan pemain `-1.05m` s/d `-1.45m` dalam 1 frame** (`hopY = 0.08` saat `rampLift` langsung nol) + kurva `u^1.35` membuat roda tenggelam `0.18m` ke papan linear. | Ubah `getRampHeight()` menjadi linear (`height * u`) agar 100% cocok dengan papan visual, dan saat keluar bibir/sisi ramp inisialisasi `r.hopY = currentRampHeight` (bukan `0.08`) agar lintasan terbang & jatuh mulus tanpa teleport. |
| **13** | `src/modes/downhill/downhillWorld.ts:562-583`, `downhillTrack.ts:297-300` | **Jembatan kayu Downhill (`58.8m` & `72.8m`) memakai 1 balok lurus** yang melenceng hingga **`1.20m` ke samping** dari jalur tabrak `wood_bridge`, roda tenggelam `-0.21m`, dan pembatas kayu tak punya collider. | Bangun dek & pembatas jembatan secara tersegmentasi mengikuti kurva spline (tiap 3–4m), tambahkan lift elevasi `+0.21m` di `samplePose()`, dan tambahkan collision curb/railing sisi jembatan. |
| **14** | `src/modes/downhill/downhillSim.ts:410-924`, `coastalGravelSim.ts:276-640` | **Nol pemisahan sepeda-ke-sepeda (bike-to-bike)** di Downhill dan Coastal Gravel → pemain & AI saling menembus total. | Tambahkan pemisahan lateral halus (`ds < 2.2m`, `|dLat| < 0.95m`, hanya saat `|hopY_a - hopY_b| < 0.5m`) dengan clamp aman agar AI tidak mendorong pemain jatuh dari tebing/jembatan. |
| **15** | `src/modes/coastal/coastalGravelTrack.ts:125-128`, `coastalGravelSim.ts:375-383` | **Buaya (`4.51m`) menjorok `1.0m` masuk ke jalur berkendara Coastal Gravel dengan nol collider** → pemain melindas moncong/ekor buaya tanpa efek apa pun. | Geser posisi buaya agar tepi tubuhnya aman di pinggir air, atau tambahkan OBB collision nyata bila menyentuh badan buaya. |

---

## 3. Fase 2 — P1: Presisi Hitbox Bangunan, Rintangan, Kendaraan & Fisika (27 Temuan)

### A. Free Roam & 3 Mode Karir Kota (13 Temuan)
16. **Kafe & Toko `buildShopBox()`** (`src/modes/freeroam/freeroam.ts:3823-3844`): Ganti lingkaran `r = 7.5m` (yang memicu dinding kosong `4–5m` di depan Mattea, Tuku, Kopitagram dan membelah marker interaksi) menjadi **AABB terotasi per jenis GLB** sesuai ukuran aktual (`coffee-shop: 5.2×2.5`, `coffee-shop-multi: 5.5×2.6`, `store: 6.3×3.4`, `convenience: 5.3×4.5`, `kiosk: 3.2×2.7`).
17. **Flyover Free Roam** (`src/modes/freeroam/freeroam.ts:1966-1973, 6595, 7287, 9073-9085`): Batasi masuk `onFlyover` hanya dari mulut ramp (bukan tembus dinding samping), pasang collider kolong ramp rendah (`y < 2.6m`), dan cek selisih ketinggian `|playerY - vehicleY| < 2.5m` agar mobil di bawah tidak berhenti/klakson saat pemain di atas flyover (dan mobil di atas flyover mau mengalah).
18. **Dermaga & Jembatan Kalimalang** (`src/modes/freeroam/freeroam.ts:9091-9104`): Clamp pagar samping/utara dermaga agar keluar samping tidak teleport `4–5.6m` ke selatan, serta perluas clamp parapet jembatan penuh di `z ∈ [272..338]`.
19. **Jembatan Kayu Hutan Kota** (`src/modes/freeroam/freeroam.ts:416-420, 9128-9131`): Blokir pendekatan dari sisi pagar `±Z` (jangan tersedot/teleport naik `+1.15m` ke dek jembatan).
20. **Stadion Patriot** (`src/modes/freeroam/freeroam.ts:2669-2706`): Ubah collider lingkaran `r = 58m` menjadi **elips `(dx/63.8)² + (dz/49.3)² < 1`** agar cocok dengan visual (hilangkan tembus `5.8m` di Timur/Barat dan dinding kosong `8.7m` di Utara/Selatan) + tambah collider 4 menara lampu stadion (`r = 1.4m`).
21. **Apartemen Tengah Blok, 12 Rumah Perumahan, Perumahan NW Suburb & Pagar Hutan Kota** (`src/modes/freeroam/freeroam.ts:3718-3723, 4028, 5297-5390`):
    - 24 `apartment.glb`: pakai AABB terotasi `4.65 × 7.59m` (bukan persegi `7.5 × 7.5m`).
    - 12 rumah perumahan: pakai AABB terotasi per model (`cottage: 4.1×4.0m`, `split-level: 6.9×5.3m`, dll).
    - Daftarkan AABB untuk perumahan NW Suburb (`z = -310`) dan pagar kayu Utara/Selatan Hutan Kota (`z = -263` & `+243`).
22. **Kendaraan & Bus Free Roam** (`src/modes/freeroam/freeroam.ts:6338-6339, 9190-9262`):
    - Tambahkan **positional push-out** di semua kecepatan (termasuk jalan kaki) agar tidak menembus mobil/bus.
    - Sesuaikan tinggi tabrakan kendaraan (`hopY < 2.2m` untuk mobil, `< 3.2m` untuk bus/truk — tidak bisa lagi di-bunnyhop menembus kabin).
    - Perbaiki `halfL` truk menjadi `3.62m` (visual `7.24m`) dan `chopper` menjadi `1.34m`.
23. **Sub-stepping, Multi-Pass Corner & Animasi Jatuh Free Roam** (`src/modes/freeroam/freeroam.ts:8282-8558, 9070-9158`):
    - Tambahkan sub-stepping gerak (langkah maks `<= 0.45m/substep`) agar tidak menembus tembok `0.4m` Gang Harapan atau melewatkan polisi tidur.
    - Jalankan `resolveWorldCollisions` 2–3 pass untuk sudut tembok, hanya picu jatuh keras saat sudut benturan nyata pada permukaan bukan sekadar menyerempet sudut, dan panggil `resolveWorldCollisions` selama animasi slide jatuh & jalan mendekati sepeda.
24. **Ramp Alun-Alun & Hutan Kota** (`src/modes/freeroam/freeroam.ts:2850-2884, 4657-4682, 9162-9188`): Transformasi ke koordinat lokal ramp (mendukung rotasi), hanya meluncur jika masuk searah tanjakan (`dot(fwd, rampDir) > 0.5`), jadikan dinding belakang vertikal sebagai collider solid, dan ikuti kemiringan ramp di `getGroundY()`.
25. **Mode Perahu Wisata Air Kalimalang** (`src/modes/freeroam/freeroam.ts:2179-2185, 8599-8703`): Tambahkan collision & pantulan Speedboat terhadap 12 tiang jembatan beton di kanal, 4 perahu NPC, dan tepi dermaga kayu.
26. **Courier Rush — Zona Proyek & Kurir Rival** (`src/modes/career/courierSim.ts:304-345, 467-504`): Ubah collider proyek dari lingkaran `r = 2.6m` menjadi OBB ketat mengikuti visual cone + cek `hopY`; tambahkan tabrakan fisik dengan skuter kurir rival (`dist < 1.35m` mengurangi kondisi paket, bukan memberi `+30` poin salip saat tabrak lurus).
27. **Bike to Work — OBB Roadwork** (`src/modes/career/bikeToWorkSim.ts:276-288, 535-545`): Ganti lingkaran `r = 2.2m` (yang punya ruang kosong `2.0m` di belakang cone) dengan OBB terotasi + lolos `hopY >= 0.60m`.
28. **KOPLING — Tabrakan Fisik Mobil Patroli** (`src/modes/career/koplingSim.ts:431-443, 487-516`): Tambahkan OBB collision mobil patroli terhadap pemain (dorong keluar + perlambatan + efek senggol) agar tidak tembus seperti hantu.

### B. Road Race & Shared Systems (7 Temuan)
29. **Cluster Traffic Cone & Papan Peringatan** (`src/modes/race/track.ts:805-851`, `race.ts:960-986`): Tempatkan offset cone menggunakan basis `(right, tangent)` trek (bukan world `X/Z`), rapatkan hitbox ke bounding box aktual cone/sign (`~1.2m` lebar alih-alih `3.2m`), sinkronkan ketinggian cone di tanjakan flyover, dan sesuaikan ambang `hopY` / tinggi skala cone (`0.72m` agar benar-benar bisa dilompati secara visual).
30. **4 Sistem Anomali** (`src/systems/anomaly.ts:8-377`): Tambahkan pemisahan lateral / senggol fisik (serta penghindaran terhadap pemain & NPC) agar peloton anomali tidak menembus badan pemain.
31. **Hitbox Kucing (`cat.glb`)** (`src/systems/events.ts:155, 377-419`): Rapatkan hitbox dari `3.10m × 2.50m` menjadi `±0.65m` longitudinal × `±0.58m` lateral (mengikuti ukuran visual `0.30 × 0.65m` + lebar sepeda) dan naikkan ambang `hopY` ke `0.48m`.
32. **Sinkronisasi `StreetEvents` ke 120Hz Fixed Substep** (`src/main.ts:6693`, `src/systems/events.ts:348-447`): Jalankan deteksi lubang & kucing di dalam loop fixed substep (atau dengan swept segment `[prevS, currS]`) agar tidak terjadi tunneling saat sprint/frame drop.
33. **Mulut & Jalur Jalan Tikus (Shortcuts)** (`src/modes/race/race.ts:608-635, 744-760, 888-900, 1027`): Cek `isOnShortcutMouth()` agar tidak ada trotoar tak kasatmata di mulut keluar, rapatkan jangkauan masuk pemain (`r.lat >= 7.7m`, tanpa teleport `3.5m` ke depan), haluskan transisi keluar tanpa snap `3.55m`, dan aktifkan pemisahan sepeda saat dua pembalap berada di shortcut yang sama.
34. **Peloton Separation Clamp & Elevasi** (`src/modes/race/race.ts:1023-1042`): Samakan batas clamp dorongan ke `curbLat = ±8.45m` (atau `flyMax` di flyover) agar pembalap tepi tidak ditarik masuk ke badan NPC, rapatkan `|dLat|` dari `1.75m` ke `1.05m`, dan abaikan pasangan dengan selisih elevasi/`hopY > 0.5m`.
35. **Traffic Headway Angkot Ngetem** (`src/systems/traffic.ts:244-272`): Ubah `Math.max(4, other.speed - 0.8)` menjadi `Math.max(0.2, other.speed - 0.5)` + pindah lajur otomatis agar mobil belakang tidak menembus angkot yang sedang berhenti.

### C. Downhill & Coastal Gravel (7 Temuan)
36. **Jembatan Kayu Coastal Gravel** (`src/modes/coastal/coastalGravelWorld.ts:363-397`, `src/main.ts:6572-6577`): Tambahkan ramp miring di ujung masuk/keluar jembatan, blokir masuk dari sisi samping jika `hopY < 0.35m` (cegah teleport vertikal `+0.41m`), dan samakan tinggi dek `+0.44m`.
37. **Prop Solid di Koridor Tepi Downhill (`|lat| <= hw + 2.4`)** (`src/modes/downhill/downhillWorld.ts:600-920`, `downhillSim.ts:744-757`): Geser pohon mati dekoratif dari `±6.5m` ke `±(hw + 3.2m)` (saat ini menjorok hingga `±4.2m` di dalam jalur), dan tambahkan collider solid pada pilar **Rock Arch** (`|lat| >= 3.55m`), kaki gantry Start/Finish, serta batu tepi jalan.
38. **Pro Gate 3 vs Ramp 5 Downhill** (`src/modes/downhill/downhillTrack.ts:266, 334`, `downhillSim.ts:692-698`): Pindahkan Pro Gate 3 ke `s = 0.74L` (bebas dari Ramp 5 sehingga tiang kiri tidak melayang `1.10m`), rapatkan trigger ke dalam tiang (`<= halfWidth - 0.15`), dan tambahkan collider tiang gerbang.
39. **Desync Elevasi Tepi & Tembok Gunung Kiri Downhill** (`src/modes/downhill/downhillTrack.ts:436-438`, `downhillSim.ts:744-755`): Query profil elevasi tepi aktual saat `|lat| > hw`, dan jadikan sisi kiri (tebing gunung menanjak) sebagai dinding pantul gunung alih-alih memicu "Keluar jalur tebing / Cliff Respawn".
40. **Hitbox & `hopY` Log, Batu, Batu Jatuh & Satwa Downhill** (`src/modes/downhill/downhillSim.ts:652-740`):
    - Fallen log: `|ds| < 0.72m`, `hopY > 0.55m`, dan rotasi mengikuti kemiringan banking (`bankAngle`).
    - Batu (`amber-rock.glb`): gunakan jarak radial lingkaran `hypot(ds, dLat) < rk.radius * 0.95 + 0.25` (bukan kotak besar `1.80m`) + `hopY > 0.56m`.
    - Falling rocks: spawn dari luar jalur (`±(hw + 2.5m)`), update di 120Hz `stepFixed()`, dan `hopY > 1.15m` (hindari lompat menembus tengah batu `1.3m`).
    - Satwa: hitbox per spesies (`chicken: 0.45×0.40`, `dog: 0.65×0.60`, `pig: 0.70×0.65`), `hopY > 0.48m`, dan pindah update gerak/cooldown ke 120Hz `stepFixed()`.
41. **Transisi Halus Lebar & Banking Coastal Gravel** (`src/modes/coastal/coastalGravelTrack.ts:141-153`): Ganti step fungsi mendadak `5.2m → 4.2m` (`ratio 0.60`) dan `0 → -0.22 rad` (`ratio 0.72/0.79`) dengan `smoothstep` selebar `±0.03L` agar tidak pernah ada snap sideways `1.0m` atau snap vertikal `0.35m`.
42. **Hitbox & `hopY` Satwa Coastal Gravel** (`src/modes/coastal/coastalGravelSim.ts:498-516`): Terapkan hitbox per spesies + `hopY > 0.48m`, serta indeks mesh berbasis slot tetap (bukan `push` async) agar gagal load 1 GLB tidak menggeser visual satwa lain.

---

## 4. Fase 3 — P2: Prop Kota, Landmark Sekunder, Wrap-Around & Polish (11 Temuan)

43. **Boost Pad Road Race** (`src/modes/race/track.ts:745, 783`, `race.ts:928-929`): Samakan trigger ke visual (`length = 14.0`, `width = 3.4` dengan `|dLat| < pad.width * 0.5`).
44. **Lubang / Genangan Road Race** (`src/systems/events.ts:175-221, 424-426`): Rotasi mesh mengikuti heading jalan dan ganti hitbox kotak `2.7 × 2.5m` ke elips akurat sesuai tepi lubang (`1.23 × 0.95m`).
45. **Padding Lateral Kendaraan Road Race** (`src/systems/traffic.ts:137-138`, `race.ts:996`): Turunkan padding sepeda dari `+0.58m` ke `+0.28m` (sesuai setengah lebar setang) dan pakai `halfWidth`/`halfLength` akurat per varian (`cfd_bike`, `matic`, `ojol`, `angkot`, `mpv`).
46. **Circular Wrap-Around `s = 0` di Road Race & Coastal Gravel** (`src/modes/race/race.ts:751, 916-961, 1029`, `coastalGravelSim.ts:316-499`): Pakai helper bersama `wrapTrackDelta(a, b, len)` pada seluruh cek jarak longitudinal + fixed substep di Coastal Gravel.
47. **Coastal Gravel Wall Velocity & Visual Pasir** (`src/modes/coastal/coastalGravelSim.ts:474-475`, `coastalGravelWorld.ts:309-325`): Nol-kan `r.latVel` saat menyentuh tepi trek, dan warnai vertex lintasan per `(dist, lat)` agar kantong pasir terlihat secara visual (bukan terlihat seperti kerikil biasa).
48. **Downhill Pine Roots Lateral Bound** (`src/modes/downhill/downhillSim.ts:670-677`): Batasi cek akar pinus ke `|r.lat| < halfWidth * 0.85`.
49. **10 Kendaraan Parkir & Prop Statis Penting di Free Roam** (`src/modes/freeroam/freeroam.ts:5543-5765, 6668-6746`): Daftarkan collider presisi untuk 10 kendaraan parkir, tiang lampu merah/RPPJ/gapura/papan suhu, bangku taman, tenda CFD, bollard ujung Kalimalang, batang pohon utama, dan batu sungai Hutan Kota (gunakan grid spasial cepat agar tetap 60fps).
50. **Landmark Sekunder & Forest Fallen Log Free Roam** (`src/modes/freeroam/freeroam.ts:2715-3947, 9302-9318`):
    - Pindahkan Gerobak Nasgor Tek-Tek keluar dari kanopi SPBU Bekasi.
    - Masjid Agung: hapus `r = 18m` redundan, pakai AABB `±15.9m`.
    - Tugu Patriot: perbesar `r = 8.2m → 9.8m`.
    - Tugu "BEKASI" 3D, Pangkalan Ojol, PKL Gerobak, dan Forest Fallen Log: ganti lingkaran/AABB besar dengan OBB ketat sesuai ukuran visual (hilangkan hit `2m` sebelum menyentuh batang kayu hutan).
51. **Penyelarasan Titik Marker & NPC Mode Karir** (`courierSim.ts:86-97`, `koplingSim.ts:63-178`, `bikeToWorkSim.ts:154-164`):
    - Geser titik dropoff/tujuan yang bersinggungan dengan AABB Ruko (`courier_dropoff_stadium`, `courier_dropoff_apt`, `BTW R0:dest`, `Kopling pabrik`).
    - Rapatkan trigger Kopling agar sesuai visual ring (`~3.4m`, bukan `6.8m`), grounding NPC pelanggan sesuai ketinggian permukaan aktual, dan geser pelanggan `bundaran` ke trotoar (tidak di badan jalan).
    - Pindahkan `puddle0` & `rw0` Bike to Work Rute 3 dari rumput Alun-Alun ke jalur lintasan sebenarnya.
52. **Hapus Field Mati & Rapikan Speed Bump** (`src/modes/race/track.ts:874-883`, `race.ts:944`): Pakai `b.length` secara nyata untuk panjang tabrak polisi tidur.
53. **Standar Permanen di `AGENTS.md` + Helper Collision Bersama (`src/core/collision.ts`)**:
    - Buat helper terpusat (`wrapTrackDelta`, `obbIntersectsCircle`, `resolveCircleVsObb`, `getPolyFootprintHalfExtents`) agar tidak ada lagi angka collider tebakan manual.
    - Catat aturan baru di `AGENTS.md`: setiap collider bangunan/rintangan wajib diturunkan dari dimensi GLB aktual setelah skala & rotasi, dan ambang `hopY` wajib mendekati tinggi visual objek.

---

## 5. Rencana Eksekusi & Verifikasi
1. **Fase 1 (P0)** — Perbaiki 15 bug kritis + build check (`npm run build`).
2. **Fase 2 (P1)** — Perbaiki 27 bug hitbox/elevasi/fisika + build check (`npm run build`).
3. **Fase 3 (P2 & Standarisasi)** — Perbaiki 11 polish/prop/marker + buat `src/core/collision.ts` + perbarui `AGENTS.md` + final `npm run build` (`tsc --noEmit && vite build`).
