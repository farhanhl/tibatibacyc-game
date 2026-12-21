# PRD Perbaikan Bug Menyeluruh — Tiba-Tiba Cycling (`bug_fix_prd.md`)

**Tanggal Audit**: 2026-12-21  
**Cakupan Audit**: Seluruh codebase `src/` (37 file TypeScript + CSS) & `index.html`, dibandingkan langsung terhadap aturan proyek di `AGENTS.md`  
**Total Temuan Terverifikasi**: **59 Bug** (**4 Critical**, **23 High**, **24 Medium**, **8 Low**)  
**Prinsip Utama**: Perbaikan wajib menyentuh akar masalah secara presisi **tanpa menambah bug baru** dan **tanpa menurunkan kualitas visual, fisika, audio, maupun fitur gameplay**.

---

## 1. Ringkasan Eksekutif & Sebaran Temuan

| Subsistem | Critical | High | Medium | Low | Total |
| :--- | :---: | :---: | :---: | :---: | :---: |
| **Core Loop, Save, Input, Audio, Multiplayer & Assets** (`main.ts`, `input.ts`, `audio.ts`, `multiplayer.ts`, `polyMollyAssets.ts`) | 2 | 5 | 7 | 3 | **17** |
| **HUD, UI, CSS, Ikon & Lokalisasi** (`hud.ts`, `i18n.ts`, `icons.ts`, `index.html`, `style.css`) | 1 | 4 | 7 | 2 | **14** |
| **Worlds, Fisika, Kendaraan & Model 3D** (`bikeModels.ts`, `cyclist.ts`, `track.ts`, `city.ts`, `indonesia.ts`, `vehicles.ts`, `downhill*`, `coastalGravel*`, `race.ts`) | 0 | 6 | 6 | 1 | **13** |
| **City Career & Free Roam** (`freeroam.ts`, `bikeToWorkSim.ts`, `koplingSim.ts`, `courierSim.ts`, `anomaly.ts`) | 1 | 8 | 4 | 2 | **15** |
| **TOTAL** | **4** | **23** | **24** | **8** | **59** |

---

## 2. Prinsip Anti-Regresi & Penjaga Kualitas Game (Wajib Dipatuhi)

Setiap eksekusi perbaikan dari dokumen ini **wajib** mengikuti 5 aturan penjaga berikut:

1. **Zero Visual / Feature Downgrade**: Dilarang menghapus fitur, animasi, partikel, shader, atau aset GLB untuk menyembunyikan bug. Semua perbaikan harus menjaga atau meningkatkan kualitas asli (misalnya mempertahankan *headlight beam* kendaraan GLB di malam hari, memperbaiki posisi kotak hujan `WeatherController` daripada mematikannya, dan melengkapi `SKIP_LIVERY_HEX` alih-alih mematikan fitur livery).
2. **Kepatuhan Penuh `AGENTS.md`**:
   - Pertahankan standar orientasi `+Z`, *zero-overlap footprint*, jalur sepeda sisi kiri (*left-hand traffic*), *mode-scoped lazy loading*, dan *atomic mode switching* (`prepareAndSwitchMode`).
   - Pertahankan semua aturan UI mobile/garage (`flex-shrink: 0`, input `>= 16px`, logo bulat, tombol statis).
   - Pertahankan paritas 1:1 EN (default) + ID di `src/i18n.ts` (`Record<TranslationKey, string>`).
3. **Eksekusi Bertahap & Terisolasi (Phased Rollout)**: Perbaikan dikerjakan per fase (Fase 1 → Fase 5). Setiap akhir fase wajib lolos `npm run build` (`tsc --noEmit && vite build`) dan *smoke test* sebelum lanjut ke fase berikutnya.
4. **Exhaustive Type Safety**: Ganti rantai `if/else` atau ternary untuk `BikeType` dan `GameMode` menjadi `Record<BikeType, ...>` / `Record<GameMode, ...>` agar compiler TypeScript otomatis menangkap jika ada mode/sepeda yang tertinggal.
5. **Zero Memory / Resource Leak**: Setiap material hasil `.clone()`, `CanvasTexture`, `setTimeout`/`setInterval`, dan `THREE.Group` yang dilepas wajib dibersihkan (`.dispose()`, `clearTimeout`, `removeFromParent()`).

---

## 3. Matriks Ringkas Seluruh Temuan (59 Bug)

| ID | Severity | Area | Lokasi Utama | Ringkasan Singkat |
| :--- | :---: | :--- | :--- | :--- |
| `CRIT-01` | Critical | Save Data | `src/main.ts:4019-4030` | PB Road Race menimpa `save` tanpa `...save`, menghapus seluruh progress mode karir lain |
| `CRIT-02` | Critical | Road Race | `src/main.ts:2073-2109`, `src/race.ts:249-267` | Masuk ulang Road Race via Menu → Career tidak me-reset `racers` (finish 0.00s & exploit koin) |
| `CRIT-03` | Critical | HUD Minimap | `src/hud.ts:430-432` | Pin minimap mode karir kota hilang permanen setelah restart/ganti mode (`courierPinDots` tidak di-reset) |
| `CRIT-04` | Critical | Bike to Work | `src/bikeToWorkSim.ts:118-119` | Rute 3 (`stasiun_lrt`) spawn pemain di dalam collider Air Mancur Alun-Alun |
| `HIGH-01` | High | Ghost | `src/main.ts:2076-2088` | `raceGhostMesh` masuk ke `scene` langsung, bocor tampil di semua mode lain & Shop Garage |
| `HIGH-02` | High | Downhill | `src/main.ts:4797-4824` | `onFinish` Downhill menunda `phase = 'finished'` 1.1s, rawan *soft-lock* modal jika Pause/ganti tab |
| `HIGH-03` | High | Input | `src/input.ts:62-64, 83, 254` | Tombol `KeyE` memicu `onInteract()` sekaligus `wheelie` bersamaan |
| `HIGH-04` | High | Audio | `src/main.ts:2335-2360`, `src/audio.ts:294-314` | Audio loop (`boat-engine`, `ocean-waves`) tetap bunyi saat Pause/Finish/Exit & nyala lagi saat tab fokus |
| `HIGH-05` | High | Shop Garage | `src/main.ts:3438-3494, 1651-1655` | Menutup Shop Garage kembali ke Main Menu membiarkan `raceWorldGroup.visible = false` |
| `HIGH-06` | High | HUD Modal | `src/hud.ts:924, 1108, 1172, 1233` | 4 modal finish menampilkan teks literal `{time}` dan titik ganda karena salah key `finish_dh_pb` |
| `HIGH-07` | High | Icons | `index.html:332-333`, `src/icons.ts:1-85` | Ikon Lucide `Navigation` & `Clock` belum didaftarkan di `ICON_MAP` untuk bar emote multiplayer |
| `HIGH-08` | High | HUD Minimap | `src/hud.ts:583-590, 1531-1538` | Marker sepeda parkir di mode karir pakai `transform` di atas `cx=50,cy=50` sehingga meleset +50,+50 |
| `HIGH-09` | High | HUD Layout | `index.html:337-424`, `src/style.css:480-580` | Overlap berat antara `.hud-top-center`, `#roam-challenge-banner`, `#toast`, dan `#courier-hud-bar` |
| `HIGH-10` | High | Bike Livery | `src/bikeModels.ts:2810-2853` | `applyBikeLivery()` mengecat keranjang, rak, gelas, rantai, kaliper & Kashima + bocor material clone |
| `HIGH-11` | High | Cyclist Ground | `src/cyclist.ts:1421` | `updateWorld()` memaksa angkat `+0.13m`, membuat sepeda melayang 9–14 cm di Garage & world lain |
| `HIGH-12` | High | Race Track | `src/track.ts:649-657` | Water Station #1 melayang 3.86m di samping Flyover; Water Station #2 tenggelam 30cm di trotoar |
| `HIGH-13` | High | Weather | `src/indonesia.ts:550-564` | Partikel hujan `y ∈ [0,24]` dipatok di `y=0`, tidak terlihat di 85% jalur Downhill & puncak Coastal |
| `HIGH-14` | High | Downhill | `src/downhillWorld.ts:1244-1253`, `src/downhillSim.ts:632-640` | Flash fotografer kosmetik menimpa `ph.cooldown` bersama, menggagalkan skor/combo Trail Photo |
| `HIGH-15` | High | Traffic GLB | `src/vehicles.ts:501-505, 601-639, 1082-1115` | Upgrade GLB menghapus *headlight beam* malam, membocorkan `CanvasTexture` truk, & tanpa supir jika gagal |
| `HIGH-16` | High | Club Race | `src/freeroam.ts:9612, 9693-9739` | Club Race selesai 1 segmen lebih awal (~75–110m) & progress/rank Lap 2 meloncat kacau |
| `HIGH-17` | High | Free Roam | `src/freeroam.ts:1423-1432, 7517-7523` | `FreeRoamWorld.update()` menimpa `setCourierMode(true)`, memunculkan ulang marker merah Free Roam |
| `HIGH-18` | High | Free Roam | `src/freeroam.ts:8389-8506` | `dismounting`/`crashing`/`approaching` lupa cek jembatan hutan/bukit/dermaga & clamp tepi jembatan |
| `HIGH-19` | High | Free Roam Bus | `src/freeroam.ts:6395-6440` | Bus Trans Bekasi melewatkan Halte Grand Galaxy Timur & berhenti di tengah perempatan `(280, 0)` |
| `HIGH-20` | High | Bike to Work | `src/bikeToWorkSim.ts:56, 62-63, 127` | Coffee stop di tangga JPO & genangan Rute 0 di dalam Tenda Kondangan / bawah trotoar |
| `HIGH-21` | High | KOPLING | `src/koplingSim.ts:51, 100-105, 421` | Hotspot `bundaran` tak terjangkau mobil patroli + mobil patroli melaju lawan arah (lajur kanan) |
| `HIGH-22` | High | KOPLING | `src/koplingSim.ts:52, 56, 58` | Spot restock (`Kios Summarecon`, `April Mart`) & hotspot `protokol` menabrak bangunan/tangga JPO |
| `HIGH-23` | High | Courier Rush | `src/courierSim.ts:84, 88` | Dropoff `galaxy` di dalam Toko Kopi Tuku & `market` di balik tembok Gang Harapan/rumah kampung |
| `MED-01` | Medium | Multiplayer | `src/multiplayer.ts:313-416, 694-816` | Race condition pembatalan async `hostRoom()`/`joinRoom()` menimpa sesi aktif baru & bocor timer |
| `MED-02` | Medium | Multiplayer | `src/main.ts:850-857` | `onHostDisconnected` membiarkan `freeRoamSim.isOnline = true` & hub club race tetap tersembunyi |
| `MED-03` | Medium | Mobile Input | `src/main.ts:2938-2950` | Tombol whip Downhill (`#touch-interact`) bisa macet `true` jika jari geser keluar tombol |
| `MED-04` | Medium | Input | `src/input.ts:53-56, 73-83` | `Space`/`B`/`H` di Garage/Menu/Countdown memicu lompat atau bel hantu di frame 1 permainan |
| `MED-05` | Medium | Input | `src/main.ts:2112-2122, 2474-2478` | Tombol `R` merestart game di balik modal Settings atau Ticket Booth yang sedang terbuka |
| `MED-06` | Medium | Ghost | `src/main.ts:2256-2261, 2295-2304` | `restartRace()` di Road Race & Downhill tidak memuat ulang ghost PB terbaru |
| `MED-07` | Medium | Assets | `src/polyMollyAssets.ts:408-484` | `cat.glb` absen dari manifest Race; `sodaCup`/`sodaBottle`/`hamburger` absen dari `CORE_POLY_ASSET_PATHS` |
| `MED-08` | Medium | Mobile HUD | `src/hud.ts:337-343, 1437-1443` | Label `WHIP` & visibilitas `#touch-interact` dari Downhill bocor ke Free Roam / KOPLING |
| `MED-09` | Medium | HUD Cache | `src/hud.ts:234-344, 1465-1515` | Cache string HUD (`lastSpeed`, `lastCompass*`, `#toast`) tidak di-reset saat pindah mode |
| `MED-10` | Medium | HUD Wind | `src/hud.ts:336, 1049-1054` | Ikon panah arah angin Downhill tertinggal saat pindah ke Coastal Gravel |
| `MED-11` | Medium | Coastal Modal | `src/hud.ts:925, 950, 964-969` | Finish modal Coastal pakai `.is-player` (bukan `.lb-row.player`), salah label waktu, & hardcoded `"Coins"` |
| `MED-12` | Medium | Free Roam HUD | `src/hud.ts:2253-2256` | Misi Near-Miss menampilkan teks progres `"RAMP"` / `"LOMPATAN"` |
| `MED-13` | Medium | Mobile CSS | `src/style.css:3040-3092` | `#roam-prompt` bertabrakan dengan `.touch-row-sub` di layar mobile landscape sempit |
| `MED-14` | Medium | i18n / HTML | `src/i18n.ts:178, 478, 1202, 1341`, `index.html:211` | Teks `EN.hud_freeroam_dist` berbahasa ID, rak sepeda kurang 2 sepeda, `{sec}S` di ID, counter awal `1 / 6` |
| `MED-15` | Medium | Coastal Gravel | `src/coastalGravelSim.ts:82, 263`, `src/coastalGravelWorld.ts:404` | Grid start posisi 1–4 spawn di depan garis start & finish terpicu 10m sebelum garis kotak-kotak |
| `MED-16` | Medium | Coastal Gravel | `src/coastalGravelSim.ts:237-278` | `reset()` tidak me-reset `secretTurbo`, cooldown rintangan/satwa, & flag `celebrating`/transient |
| `MED-17` | Medium | Physics | `src/downhillSim.ts:425-434`, `src/race.ts:378-455` | `commuter` & `kopling` memakai profil aero `roadbike` di Downhill; `commuter` kena penalti `fixie` di Race |
| `MED-18` | Medium | Downhill World | `src/downhillWorld.ts:137-140, 868-878` | Pohon/batu di-spawn sebelum registrasi landasan pesawat & batu pinggir jalur lupa `isClearOfPlaced()` |
| `MED-19` | Medium | Downhill World | `src/downhillWorld.ts:489-513, 1134-1145` | Ramp double-count tinggi & abaikan kemiringan; tiang lentera malam melayang di tepi tebing |
| `MED-20` | Medium | Cyclist 3D | `src/cyclist.ts:1244-1294, 1435-1454` | Fallback prosedural `mtb`/`commuter`/`kopling` tak terlihat & `setGhostMode` melewatkan aset async |
| `MED-21` | Medium | Club Race | `src/freeroam.ts:7931-7941, 9524-9660` | Mulai Club Race saat jalan kaki bikin HUD macet; `setTimeout` countdown tidak dibatalkan |
| `MED-22` | Medium | Free Roam | `src/freeroam.ts:4931, 5358, 5796, 7560, 9247` | Satwa kampung tak bertabrakan; pagar & rak gravel Hutan Kota tenggelam; waypoint misi di dalam RSUD |
| `MED-23` | Medium | BTW & KOPLING | `src/bikeToWorkSim.ts:67, 125`, `src/koplingSim.ts:245, 364, 417` | Proyek BTW/tujuan rute 3 klip dinding; bonus kabur patroli palsu KOPLING & cleanup finish/reset |
| `MED-24` | Medium | Courier & Anomaly | `src/courierSim.ts:284, 576`, `src/anomaly.ts:90, 275, 536` | Skuter rival Courier lawan arah; 4 kelas anomali flash 1 frame di `(0,0,0)` / posisi lama saat spawn |
| `LOW-01` | Low | Input | `src/main.ts:2457-2473` | Shortcut `-` (`onToggleSecretTurbo`) belum menangani `coastal_gravel` |
| `LOW-02` | Low | Garage Preview | `src/main.ts:887-890, 1590-1596` | `openGarage()` memunculkan hub club race saat preview Courier/BTW/KOPLING |
| `LOW-03` | Low | i18n | `src/main.ts:3667-3668` | `onLangChange` lupa memperbarui `coastalPlayer.name` |
| `LOW-04` | Low | Race City | `src/city.ts:475-514, 890-916` | Bangku tepi jalan Race melayang di cekungan & pagar tanaman menembus halte bus |
| `LOW-05` | Low | Free Roam Boat | `src/freeroam.ts:7888-7894` | Naik perahu memarkir sepeda tenggelam (`y=0.08` vs `0.24`) ke dermaga kayu Kalimalang |
| `LOW-06` | Low | Courier Rush | `src/courierSim.ts:749-751` | `dispose()` lupa memanggil `this.group.removeFromParent()` |
| `LOW-07` | Low | HUD Cleanup | `src/hud.ts:53-56, 71-77, 815-818` | 11 lookup DOM legacy sudah tidak ada di `index.html` (dead no-op) |
| `LOW-08` | Low | Controls UI | `index.html:584-588`, `src/i18n.ts:340-345, 1133-1138` | Modal Controls lupa mencantumkan alias tombol `H` (Bel), `P` (Pause), dan `←`/`→` |

---

## 4. Detail Lengkap Bug & Solusi Aman

### A. CRITICAL (4 Bug)

#### `CRIT-01` — PB Road Race Menghapus Seluruh Save Data Mode Karir Lain & Gagal Menghitung Kemenangan Ulang
- **Lokasi**: `src/main.ts:4019-4030`
- **Akar Masalah**: Saat memecahkan rekor rank/waktu di Road Race, `save` ditimpa objek baru berisi 3 properti saja (`bestRank`, `bestTime`, `racesWon`) tanpa `...save`. Selain itu, `racesWon` hanya bertambah di dalam `if (isBetterRank || isBetterTime)`.
- **Dampak**: Seluruh progres `coins`, `unlockedBikes`, `downhill*`, `courier*`, `gravel*`, `btw*`, dan `kopling*` di `localStorage` (`tibatiba_cyc_save_v1`) terhapus permanen begitu pemain mencetak PB Road Race. Menang juara 1 dengan waktu lebih lambat dari PB juga tidak menambah `racesWon`.
- **Solusi Aman**: Spread `...save` saat memperbarui objek, dan jalankan simpan jika `isBetterRank || isBetterTime || rank === 1`.

#### `CRIT-02` — Masuk Ulang Road Race via Menu Utama → Career → Start Race Tidak Me-reset `racers` (Exploit Koin Instan)
- **Lokasi**: `src/main.ts:2073-2109` vs `src/main.ts:2282-2308`, `src/race.ts:249-267, 1115-1129`
- **Akar Masalah**: Cabang Road Race di `launchPlay()` hanya memanggil `sim.reset(selectedBike)` yang tidak me-reset `racers`, `cityLife`, 4 objek anomali, `streetEvents`, maupun `hud.initMinimap()`.
- **Dampak**: Setelah menyelesaikan Road Race, masuk ulang lewat Main Menu membuat `player.finished` masih `true`, sehingga di frame 1 langsung finis dalam `0.00s` dan mendapat koin podium tanpa batas (atau melanjutkan posisi lama jika sebelumnya pause).
- **Solusi Aman**: Jalankan urutan reset penuh di `launchPlay()` sama seperti `restartRace()` (`createInitialRacers`, reset `cityLife`, seluruh anomali, `streetEvents`, sinkronisasi `cyclistMeshes`, dan `hud.initMinimap`).

#### `CRIT-03` — Pin Minimap Mode Karir Kota Hilang Permanen Setelah Restart / Ganti Mode
- **Lokasi**: `src/hud.ts:430-432, 1612-1630, 1948-1966`
- **Akar Masalah**: `initFreeRoamMinimap()` mengosongkan `this.minimapFreeroamEl.innerHTML = ''` dan mengosongkan array `freeRoamSpotDots`, `freeRoamPeerDots`, serta `clubRaceDots`, tetapi **lupa** mengosongkan `this.courierPinDots.length = 0`. Node `<circle>` lama tetap ada di array dalam keadaan terlepas (*detached*) dari DOM.
- **Dampak**: Setelah restart atau berpindah antar mode Courier / Bike to Work / KOPLING / Free Roam, seluruh pin tujuan, restock, patroli, dan rival hilang dari minimap.
- **Solusi Aman**: Tambahkan `this.courierPinDots.length = 0;` di `initFreeRoamMinimap()` (`src/hud.ts:432`).

#### `CRIT-04` — Bike to Work Rute 3 (`stasiun_lrt`) Spawn Pemain di Dalam Collider Air Mancur Alun-Alun
- **Lokasi**: `src/bikeToWorkSim.ts:118-119` (collider di `src/freeroam.ts:2742`)
- **Akar Masalah**: Koordinat spawn `startX: -145, startZ: 128` berjarak `5.39m` dari pusat air mancur `(-140, 130)` yang memiliki radius collider solid `r = 6.2m`.
- **Dampak**: Sepeda spawn terjepit di dalam beton dan air mancur saat countdown, lalu terpental keras begitu balapan dimulai.
- **Solusi Aman**: Pindahkan titik spawn Rute 3 ke jalur terbuka di luar plaza air mancur, misalnya `startX: -120, startZ: 130, startYaw: Math.PI * 0.5` (atau `-152, 130`).

---

### B. HIGH (23 Bug)

#### `HIGH-01` — `raceGhostMesh` Ditambahkan ke `scene` Langsung & Bocor ke Semua Mode/Garage
- **Lokasi**: `src/main.ts:2076-2088`
- **Akar Masalah**: `new CyclistMesh(scene, raceGhostState)` menempel ke root `scene`, bukan `raceWorldGroup`, sehingga `hideAllWorlds()` tidak pernah menyembunyikannya.
- **Dampak**: Bayangan ghost Road Race tetap melayang di Free Roam, Downhill, Coastal Gravel, KOPLING, hingga di dalam Shop Garage.
- **Solusi Aman**: Tempelkan `raceGhostMesh` ke `raceWorldGroup`, serta sembunyikan `raceGhostMesh` dan `dhGhostMesh` secara eksplisit di `openGarage()` dan `returnToMainMenu()`.

#### `HIGH-02` — `onFinish` Downhill Menunda `phase = 'finished'` 1.1 Detik (Soft-Lock Modal)
- **Lokasi**: `src/main.ts:4797-4824`
- **Akar Masalah**: Berbeda dengan Road Race dan Coastal Gravel, `onFinish` Downhill membiarkan `phase === 'racing'` selama `setTimeout` 1100ms.
- **Dampak**: Menekan `Esc`/`P` atau ganti tab dalam 1.1 detik setelah garis finis mengubah `phase` ke `'paused'`, membatalkan kemunculan modal finish selamanya saat kembali bermain.
- **Solusi Aman**: Set `releaseDesktopPointerLock(); phase = 'finished';` segera di dalam `onFinish`, bersihkan `finishModalTimer = null` di callback timeout, dan cek `phase === 'finished'` di dalam timeout.

#### `HIGH-03` — `KeyE` Memicu `onInteract()` dan `wheelie` Secara Bersamaan
- **Lokasi**: `src/input.ts:62-64, 83, 254`, `src/main.ts:2498-2514`
- **Akar Masalah**: `KeyE` tidak melakukan `return` setelah memanggil `actions.onInteract()` dan tetap ditambahkan ke `this.held`, lalu `sample()` membaca `this.held.has('KeyE')` untuk `wheelie`.
- **Dampak**: Menekan `E` untuk bel/interaksi di KOPLING/Free Roam ikut mengangkat roda depan; menahan `E` untuk wheelie di dekat warung/loket memicu popup/transaksi secara tak sengaja.
- **Solusi Aman**: Jadikan `onInteract(): boolean` mengembalikan status apakah interaksi terpakai, dan lewati `this.held.add('KeyE')` saat bernilai `true` (atau gunakan tombol khusus non-konflik untuk `wheelie`).

#### `HIGH-04` — Audio Loop (`boat-engine.mp3`, `ocean-waves.mp3`) Tetap Berbunyi Saat Pause / Finish / Exit & Kembali Saat Tab Fokus
- **Lokasi**: `src/main.ts:2335-2360, 4924-4933, 3865-3873, 1672-1690`, `src/audio.ts:294-314, 421-450`
- **Akar Masalah**: `togglePause()`, `btn-finish-roam`, dan `handleExitGame()` tidak menghentikan/menjeda `boatEngineEl`/`oceanWavesEl`, dan `syncVisibility(false)` membangunkan ulang audio loop meski `phase === 'paused'`.
- **Dampak**: Suara mesin perahu atau ombak laut terus berbunyi di menu Pause, layar Finish Free Roam, dan layar Exit.
- **Solusi Aman**: Tambahkan status jeda ambience di `AudioController` (`setLoopingAmbiencePaused`) yang dipanggil saat `togglePause()`, serta panggil `audio.stopLoopingAmbience()` di `btn-finish-roam` dan `handleExitGame()`.

#### `HIGH-05` — Menutup Shop Garage Kembali ke Main Menu Membiarkan `raceWorldGroup.visible = false`
- **Lokasi**: `src/main.ts:3438-3494, 1651-1655, 1425-1435`
- **Akar Masalah**: `openShopGarage('title')` memanggil `hideAllWorlds()`, lalu `returnToMainMenu()` melewati `applyGameMode('race')` karena `gameMode` sudah `'race'`.
- **Dampak**: Latar 3D Main Menu menjadi kosong/gelap setelah keluar dari Shop Garage.
- **Solusi Aman**: Di `returnToMainMenu()`, selalu panggil `applyGameMode('race')` (atau pastikan `raceWorldGroup.visible = true`).

#### `HIGH-06` — Placeholder Literal `{time}` & Titik Ganda di 4 Modal Finish
- **Lokasi**: `src/hud.ts:924, 1108, 1172, 1233`, `src/i18n.ts:290-291, 1014-1015`
- **Akar Masalah**: `showCoastalFinishModal`, `showBikeToWorkFinishModal`, `showKoplingFinishModal`, dan `showCourierFinishModal` memanggil `\` · ${t('finish_dh_pb')}\`` tanpa argumen `{time}` padahal key-nya membutuhkan `{time}`.
- **Dampak**: Modal finish menampilkan teks rusak `·   ·  PB {time}` / `·   ·  REKOR {time}` setiap mencetak PB baru.
- **Solusi Aman**: Ganti menjadi `isNewPb ? t('finish_dh_new_pb') : ''` (sama seperti `showDownhillFinishModal`).

#### `HIGH-07` — Ikon Lucide `Navigation` & `Clock` Hilang dari `src/icons.ts`
- **Lokasi**: `index.html:332-333`, `src/icons.ts:1-85`
- **Akar Masalah**: `#mp-btn-go` dan `#mp-btn-wait` memakai `data-lucide="Navigation"` dan `data-lucide="Clock"`, tetapi keduanya belum di-import dan didaftarkan di `ICON_MAP`.
- **Dampak**: Tombol emote multiplayer "Let's go!" dan "Wait!" tampil tanpa ikon.
- **Solusi Aman**: Import `Clock` dan `Navigation` dari `'lucide'` dan tambahkan ke `ICON_MAP` di `src/icons.ts`.

#### `HIGH-08` — Marker Sepeda Parkir di Minimap Mode Karir Meleset `+50, +50`
- **Lokasi**: `src/hud.ts:583-590, 1531-1538, 2130-2138`
- **Akar Masalah**: `freeRoamBikeMarker` dibuat dengan atribut `cx="50" cy="50"`, lalu `syncCareerFootRecovery()` menggesernya dengan `transform="translate(bx, by)"` alih-alih mengubah `cx`/`cy`.
- **Dampak**: Titik biru sepeda saat jatuh di mode karir muncul melayang di luar kotak minimap (`50+bx, 50+by`).
- **Solusi Aman**: Ubah `cx` dan `cy` secara langsung di `syncCareerFootRecovery()` serta hapus atribut `transform`.

#### `HIGH-09` — Overlap Berat HUD Atas Tengah (`.hud-top-center`, `#roam-challenge-banner`, `#toast`, `#courier-hud-bar`)
- **Lokasi**: `index.html:337-368, 409-424`, `src/style.css:480-492, 564-580, 1563-1575, 1670-1684, 2503-2515, 2908-3007`
- **Akar Masalah**: `.hud-top-center` memanjang hingga `~141–208px` (desktop) dan `~89–153px` (mobile) akibat `#courier-hud-bar` dan `#roam-compass`, sementara `#roam-challenge-banner` (`top: 76px` / `+44px`) dan `#toast` (`top: 90px` / `+74px`) diposisikan absolut menumpuk di atasnya. Selain itu `#courier-hud-bar` punya `min-width: 240px` tanpa penyesuaian mobile sehingga bertabrakan horizontal dengan `.hud-brand` pada layar landscape sempit.
- **Dampak**: Banner tantangan, notifikasi toast, kompas tujuan, dan bar status karir saling menutupi satu sama lain.
- **Solusi Aman**: Susun `.hud-top-center`, `#roam-challenge-banner`, dan `#toast` dalam satu kolom flex vertikal terpadu di tengah atas agar mengalir otomatis tanpa pernah bertabrakan, dan perkecil `min-width`/`max-width` `#courier-hud-bar` di `@media (max-width: 860px)`.

#### `HIGH-10` — `applyBikeLivery()` Mengecat Komponen Non-Frame & Membocorkan Material Clone
- **Lokasi**: `src/bikeModels.ts:2810-2853`
- **Akar Masalah**: `SKIP_LIVERY_HEX` belum menyertakan 5 warna komponen non-rangka (`pal.darkMetal` `0x22262e`, `pal.gsDark` `0x1e232c`, `pal.metalSilver` `0xdbe2ea`, `pal.gsChrome` `0xdbe4ee`, `pal.mtbKashima` `0xd4a029`), sehingga keranjang kawat, gelas kopi, rak besi, kaliper, derailleur, rantai, hingga stanchion Kashima MTB ikut berubah warna sesuai livery. Tiap panggilan juga membuat `.clone()` baru tanpa `.dispose()` material lama.
- **Dampak**: Livery merusak warna detail komponen sepeda & memicu kebocoran memori GPU.
- **Solusi Aman**: Tambahkan kelima hex tersebut ke `SKIP_LIVERY_HEX` dan panggil `obj.material.dispose()` sebelum mengganti material hasil clone sebelumnya.

#### `HIGH-11` — `CyclistMesh.updateWorld()` Mengangkat Sepeda `+0.13m` (Melayang 9–14 cm)
- **Lokasi**: `src/cyclist.ts:1421` (berdampak ke `src/garageWorld.ts:119, 149, 664, 870`, Downhill, Coastal Gravel, Free Roam)
- **Akar Masalah**: `updateWorld()` mewarisi offset `+ 0.13` milik `update()` (yang dibuat khusus karena spline Road Race berada 0.08m di bawah aspal), padahal seluruh pemanggil `updateWorld()` sudah memberikan elevasi permukaan yang tepat.
- **Dampak**: Di Garage Workshop, sepeda preview dan sepeda pajangan melayang ~9.2–13.8 cm di atas lantai/turntable di sebelah karakter yang menapak tanah; sepeda di Downhill/Coastal/Free Roam juga tampak melayang di atas bayangannya.
- **Solusi Aman**: Di `updateWorld()`, gunakan `const baseLift = this.currentBikeType === 'seli' ? 0.0 : 0.04;` sesuai posisi dasar ban lokal (`-0.038m`), pertahankan `+ 0.13` hanya di `update()` untuk Road Race.

#### `HIGH-12` — Water Station #1 Road Race Melayang 3.86m di Luar Flyover & Station #2 Tenggelam 30cm
- **Lokasi**: `src/track.ts:649-657`
- **Akar Masalah**: `ratios = [0.32, 0.74]` menempatkan meja pertama di bagian melayang Flyover Summarecon (`y = 3.864m`) pada `lat = -10.1` di luar parapet jembatan tanpa trotoar, dan meja kedua diletakkan di `sample.pos.y` alih-alih permukaan trotoar (`sample.pos.y + 0.30`).
- **Dampak**: Meja minum #1 melayang di udara di samping jalan layang, meja #2 terbenam di trotoar.
- **Solusi Aman**: Geser rasio pertama ke segmen permukaan tanah (`sample.pos.y < 1.0`, mis. `0.23`) dan gunakan `sample.pos.y + 0.30` untuk keduanya.

#### `HIGH-13` — Hujan (`gerimis`) Tidak Terlihat di 85% Jalur Downhill & Puncak Coastal Gravel
- **Lokasi**: `src/indonesia.ts:550-564`
- **Akar Masalah**: Partikel hujan dibangkitkan di `y ∈ [0, 24]` dan `update()` menaruh `this.rainLines.position.y` tetap di `0`, sementara jalur Downhill berada di elevasi `0–300m` dan Coastal naik hingga `30m`.
- **Dampak**: Saat cuaca hujan di Downhill, tidak ada satu pun tetes hujan terlihat dari puncak hingga mendekati garis finis.
- **Solusi Aman**: Ikuti elevasi kamera: `this.rainLines.position.set(camPos.x, Math.max(0, camPos.y - 6), camPos.z);`.

#### `HIGH-14` — Flash Fotografer Kosmetik Downhill Membajak `ph.cooldown` Gameplay
- **Lokasi**: `src/downhillWorld.ts:1244-1253`, `src/downhillSim.ts:632-640`
- **Akar Masalah**: `DownhillWorld.update()` menyalakan flash kosmetik dari jarak `< 30m` saat melompat dan menulis `ph.cooldown = 3.5` pada objek `track.photographers` yang sama dengan simulasi.
- **Dampak**: Pada Ramp 4 (`12.5m` sebelum Fotografer 2), flash kosmetik memicu cooldown sebelum pemain mencapai jarak skor `< 6m`, sehingga poin foto, Flow Combo, dan bonus stamina gagal didapat.
- **Solusi Aman**: Pisahkan timer flash kosmetik di `DownhillWorld` agar tidak memodifikasi `ph.cooldown` milik `DownhillSimulation`.

#### `HIGH-15` — `attachPolyVehicleUpgrade()` Menghapus Lampu Sorot Malam GLB, Bocor `CanvasTexture` Truk & Tanpa Supir Jika Gagal Load
- **Lokasi**: `src/vehicles.ts:501-505, 601-639, 713-716, 1082-1115`
- **Akar Masalah**: Saat GLB kendaraan selesai dimuat, seluruh `placeholderChildren` (termasuk kerucut cahaya lampu depan malam) dihapus begitu saja; `truk` juga sempat membuat `CanvasTexture` + `MeshBasicMaterial` yang tidak di-dispose; dan `.catch()` lupa memanggil `attachPolyVehicleDriver()`.
- **Dampak**: Kendaraan GLB (`ojol`, `mpv`, `taxi`, `patrol`, `superbike`, `truk`, dll.) berjalan tanpa sorot lampu di malam hari, serta terjadi kebocoran tekstur pada setiap spawn truk.
- **Solusi Aman**: Pertahankan atau pasang ulang mesh lampu depan setelah swap GLB, hapus/skip pembuatan `CanvasTexture` prosedural truk jika memakai GLB (atau dispose saat swap), dan panggil `attachPolyVehicleDriver(grp, variant)` pada `.catch()`.

#### `HIGH-16` — Club Race Selesai 1 Segmen Lebih Awal & Progress Lap 2 Melonjak Kacau
- **Lokasi**: `src/freeroam.ts:9612, 9693-9739`
- **Akar Masalah**: Melewati waypoint terakhir langsung menambah `lap++` dan memicu finis sebelum mencapai `waypoints[0]` (garis start/finis, ~75–110m lebih pendek dari AI). Saat `lap = 2, checkpointIdx = 0`, rumus `cpRatio = checkpointIdx === 0 ? 1.0 : ...` melompatkan `playerProgress` ke `200%` (Peringkat #1 palsu).
- **Dampak**: Pemain menang lebih awal dan peringkat sementara meloncat drastis di akhir Lap 1 Gravel Loop.
- **Solusi Aman**: Wrap `checkpointIdx = (checkpointIdx + 1) % waypoints.length`, tambah `lap++` hanya saat melewati `waypoints[0]` setelah menyentuh waypoint terakhir, dan hitung `playerProgress` dari segmen aktif saat ini.

#### `HIGH-17` — `FreeRoamWorld.update()` Memunculkan Kembali Marker Merah Free Roam di Mode Karir
- **Lokasi**: `src/freeroam.ts:1423-1432, 7517-7523`
- **Akar Masalah**: `setCourierMode(true)` menyembunyikan `interactionMarkers`, tetapi `FreeRoamWorld` tidak menyimpan flag tersebut sehingga `update()` langsung menimpa `mk.group.visible = vis` pada frame berikutnya.
- **Dampak**: Di Courier Rush, Bike to Work, dan KOPLING, puluhan marker merah interaktif Free Roam muncul mengganggu di seluruh kota padahal tidak bisa dipakai.
- **Solusi Aman**: Simpan `private courierModeActive = false` di `FreeRoamWorld` dan jadikan kondisi `vis = !this.courierModeActive && ...`.

#### `HIGH-18` — Bug Grounding & Clamp Tepi Jembatan/Bukit Saat `dismounting`/`crashing`/`approaching` di Free Roam
- **Lokasi**: `src/freeroam.ts:8389-8506`
- **Akar Masalah**: Transisi `dismounting`, `crashing`, dan `approaching` menggunakan pengecekan elevasi tidak lengkap (melewatkan `isOnForestBridge`, `isInForest`, `onPier`, dan cek `onBridge` saat `z in [272, 338]`), serta meluncurkan sepeda tanpa collision/rail clamping saat `dismounting` melaju cepat.
- **Dampak**: Turun/jatuh di jembatan atau bukit hutan membuat pemain tenggelam ke dasar sungai/tanah atau melayang di sekitar dermaga Kalimalang, atau sepeda meluncur menembus tembok/kanal.
- **Solusi Aman**: Ekstrak helper tunggal `getGroundY(x, z, onFlyover, world)` yang mencakup semua permukaan, jalankan `resolveWorldCollisions` + clamp pagar saat `dismounting` meluncur, dan clamp posisi recovery crash/lifting di dalam batas jembatan/flyover.

#### `HIGH-19` — Bus Trans Bekasi Melewatkan Halte Grand Galaxy Timur & Berhenti di Tengah Perempatan `(280, 0)`
- **Lokasi**: `src/freeroam.ts:6395-6440`
- **Akar Masalah**: Segmen rute ke selatan di `x = 284.8` berhenti di `z = -10` sebelum belok barat, sehingga `halteTargets[4] = [285.4, 45]` tertarik ke sudut perempatan `(280, 0)`.
- **Dampak**: Semua bus kota berhenti 5.5 detik di tengah simpang sambil membuka pintu dan menghalangi lalu lintas.
- **Solusi Aman**: Perpanjang rute timur ke selatan melewati `z = 45` sebelum berbelok, atau pindahkan Halte Grand Galaxy Timur ke segmen aktif (mis. `z = -55`).

#### `HIGH-20` — Coffee Stop & Genangan Bike to Work Bertumpuk dengan Tangga JPO, Tenda Kondangan & Trotoar
- **Lokasi**: `src/bikeToWorkSim.ts:56, 62-63, 127`
- **Akar Masalah**: Coffee stop Rute 0 & 3 `(-14, 48)` berada di dalam collider tangga JPO Barat `(-11.1, 48, r=5.0)`; genangan Rute 0 `(88, -141)` di dalam `Tenda Kondangan` dan `(268, -120)` tersembunyi di bawah trotoar `x = 280`.
- **Dampak**: Lingkaran kopi terhalang tangga JPO dan genangan tak terlihat tetap mengurangi kerapian pemain.
- **Solusi Aman**: Geser coffee stop ke tepi jalan bebas (`-11, 34`), genangan #4 ke `(75, -140)`, dan genangan #5 ke aspal `(276.5, -120)`.

#### `HIGH-21` — Hotspot `bundaran` KOPLING Tak Terjangkau Patroli & Mobil Patroli Melaju Lawan Arah
- **Lokasi**: `src/koplingSim.ts:51, 100-105, 421`
- **Akar Masalah**: Waypoint patroli hanya di `z in [-240, 220]` (jarak terdekat ke `bundaran (42, -268)` adalah `46.8m > 26m`), dan arah lajunya memakai jalur kanan (`x = +4.5` ke utara, `x = -4.5` ke selatan), berlawanan dengan aturan lajur kiri Indonesia (`AGENTS.md` §3).
- **Dampak**: Hotspot berisiko `bundaran` memberi bonus `1.4x` gratis tanpa risiko, dan mobil polisi menabrak arus lalu lintas & bus dari depan.
- **Solusi Aman**: Balik arah laju patroli ke lajur kiri (`-4.5` utara, `+4.5` selatan) dan perluas loop patroli mengitari Bundaran Summarecon agar melewati radius `< 12m` dari `(42, -268)`.

#### `HIGH-22` — Spot Restock & Hotspot `protokol` KOPLING Menabrak Bangunan / Tangga JPO
- **Lokasi**: `src/koplingSim.ts:52, 56, 58`
- **Akar Masalah**: `Kios Summarecon (18, -220)` berada di dalam Ruko, `April Mart (-14, 48)` di dalam collider tangga JPO, dan `protokol (13.5, -22)` terlalu dekat (`0.8m`) dengan `Corner Apartment` sehingga NPC pembelinya masuk dinding.
- **Dampak**: Marker restock & NPC pelanggan menembus bangunan.
- **Solusi Aman**: Geser `Kios Summarecon` ke `(11.5, -220)`, `April Mart` ke `(-11, 34)`, dan `protokol` ke `(11.5, -36)`.

#### `HIGH-23` — 2 Lokasi Dropoff Courier Rush Terblokir di Dalam Bangunan / Balik Tembok
- **Lokasi**: `src/courierSim.ts:84, 88`
- **Akar Masalah**: `courier_dropoff_galaxy (256, 118)` berada di dalam collider `Toko Kopi Tuku` (`r = 7.5m`), dan `courier_dropoff_market (120, -134)` berada di balik tembok utara Gang Harapan sekaligus menyentuh rumah kampung.
- **Dampak**: Pemain yang lewat jalur utama terhalang dinding/bangunan saat mengantar order.
- **Solusi Aman**: Pindahkan `courier_dropoff_galaxy` ke `(263, 118)` dan `courier_dropoff_market` ke `(130, -140)`.

---

### C. MEDIUM (24 Bug)

- **`MED-01` — Race Condition Pembatalan Async `hostRoom()` / `joinRoom()`** (`src/multiplayer.ts:313-416, 694-816`, `src/main.ts:881-893, 1817-1874`): Batalkan attempt lama menggunakan `sessionToken` internal pada setiap `await` dan hancurkan `claimedPeer` jika sudah kadaluarsa agar tidak membunuh sesi room baru.
- **`MED-02` — `onHostDisconnected` Membiarkan `freeRoamSim.isOnline = true` & Hub Club Tersembunyi** (`src/main.ts:850-857`): Set `freeRoamSim.isOnline = false` dan `freeRoamWorld.setOfflineClubHubsVisible(!freeRoamSim.courierMode)` saat host terputus.
- **`MED-03` — Tombol Whip Downhill Mobile (`#touch-interact`) Macet `true`** (`src/main.ts:2938-2950`): Gunakan `setPointerCapture`, tambah listener `pointerleave` & `lostpointercapture`, serta reset `input.setTouchWheelie(false)` saat pause/keluar mode.
- **`MED-04` — Lompat / Bel Hantu di Frame 1 Saat Tekan `Space`/`B`/`H` di Menu/Garage/Countdown** (`src/input.ts:53-56, 73-83`): Tambahkan `clearPending()` pada `InputController` dan panggil di `launchPlay()`, `restartRace()`, dan `togglePause()`.
- **`MED-05` — `KeyR` Merestart Balapan di Balik Modal Settings / Ticket Booth** (`src/main.ts:2112-2122, 2474-2478`): Guard `onRestart` dengan `if (isAnyOverlayOpen()) return;` serta tutup modal di awal `restartRace()`.
- **`MED-06` — `restartRace()` Road Race & Downhill Tidak Memuat Ulang Ghost PB Terbaru** (`src/main.ts:2256-2261, 2295-2304`): Ekstrak `syncRaceGhost()` / `syncDownhillGhost()` dan panggil di `launchPlay()` maupun `restartRace()`.
- **`MED-07` — Gap Manifest Aset Mode** (`src/polyMollyAssets.ts:408-484`, `src/events.ts:168`, `src/cyclist.ts:1208-1211, 2301-2304`): Tambahkan `POLY_ANIMALS.cat` ke `RACE_POLY_ASSET_PATHS`, dan masukkan `sodaCup`, `sodaBottle`, `hamburger` ke `CORE_POLY_ASSET_PATHS`.
- **`MED-08` — Label `WHIP` & Visibilitas `#touch-interact` Bocor dari Downhill** (`src/hud.ts:337-343, 1437-1443`): Reset `touchInteractEl.textContent = t('hud_touch_action')`, `lastPrompt = ''`, serta sembunyikan elemen Free Roam/Downhill secara tak bersyarat di `setMode()`.
- **`MED-09` — Cache String HUD & `#toast` Aktif Bocor Lintas Mode** (`src/hud.ts:234-344, 1465-1515, 1647-1650`): Reset seluruh field `last*` dan bersihkan `#toast` di `setMode()`, `enterTitle()`, dan `enterGarage()`.
- **`MED-10` — Ikon Panah Angin Downhill Tertinggal di Coastal Gravel** (`src/hud.ts:336, 1049-1054, 2418-2426`): Reset `lastWindDir = 0` dan kembalikan ikon `Wind` di `setMode()`.
- **`MED-11` — Modal Finish Coastal Gravel: Salah Class Row, Label Waktu & Hardcoded `"Coins"`** (`src/hud.ts:925, 950, 964-969`, `src/style.css:2815-2820`): Samakan markup `.lb-row.player` + `.lb-left` dengan Race/Downhill, pakai `stat_finish_time`, dan lokalisasi reward koin EN/ID.
- **`MED-12` — Misi Near-Miss Menampilkan Progres `"RAMP"` / `"LOMPATAN"`** (`src/hud.ts:2253-2256`, `src/i18n.ts:182, 906`): Tambahkan key `hud_nearmiss_prog` (EN & ID) untuk misi `kind === 'nearmiss'`.
- **`MED-13` — `#roam-prompt` Mobile Bertabrakan dengan `.touch-row-sub`** (`src/style.css:3040-3063, 3085-3092`): Naikkan posisi `bottom` `#roam-prompt` di mobile agar berada bersih di atas baris tombol sentuh kanan.
- **`MED-14` — Teks Lokalisasi Tertinggal / Tidak Konsisten** (`src/i18n.ts:178, 478, 1202, 1341`, `index.html:211`): Perbaiki `EN.hud_freeroam_dist` (`'FREE ROAM · {km} KM'`), perbarui `prompt_bike_rack` agar mencakup semua 7 sepeda, ubah `{sec}S` ke `{sec}D` di `ID.kopling_prompt_patrol`, dan ubah placeholder `#shop-bike-counter` menjadi `1 / 7`.
- **`MED-15` — Grid Start Coastal Gravel di Depan Garis Start & Finis Lebih Awal 10m** (`src/coastalGravelSim.ts:82, 263, 628, 656`, `src/coastalGravelWorld.ts:404`): Letakkan banner start/finis di `s = 0`, spawn grid di belakang `s = 0` (`-4 - row * 3.2`), dan clamp `Math.max(0, player.totalS)` saat hitung lap.
- **`MED-16` — `CoastalGravelSimulation.reset()` Tidak Me-reset `secretTurbo`, Cooldown & State Transient** (`src/coastalGravelSim.ts:237-278`, `src/coastalGravelWorld.ts:798-801`): Reset `secretTurbo = false`, seluruh flag transient pembalap (`celebrating`, `latVel`, `lean`, dll.), serta cooldown `driftwoodLogs` & `wildlife`.
- **`MED-17` — Profil Fisika `commuter` & `kopling` Terlewat di Downhill & Road Race** (`src/downhillSim.ts:425-434`, `src/race.ts:378-455`): Ganti ternary dengan `Record<BikeType, ...>` agar `commuter` dan `kopling` memiliki hambatan angin, top speed, dan rasio tanjakan yang realistis.
- **`MED-18` — Downhill `buildForestAndRocks()` Jalan Sebelum `buildWindSocksAndPlanes()` & Batu Lupa `isClearOfPlaced()`** (`src/downhillWorld.ts:137-140, 868-878, 935`): Daftarkan footprint landasan pesawat sebelum sebar pohon/batu dan cek `isClearOfPlaced()` pada loop batu pinggir jalur.
- **`MED-19` — Ramp Downhill Double-Count Tinggi & Lentera Malam Melayang di Tebing** (`src/downhillWorld.ts:489-513, 1134-1145`): Gunakan `includeRamp = false` saat sampel dasar ramp + miringkan deck sesuai slope lintasan, dan ground tiang lentera ke `sampleTerrainPos()` (`bottom <= groundY - 0.15m`).
- **`MED-20` — `CyclistMesh` Fallback Tak Terlihat (`mtb`/`commuter`/`kopling`) & `setGhostMode` Melewatkan Load Async** (`src/cyclist.ts:1244-1294, 1435-1454`): Tampilkan fallback frame/bar gravel untuk tipe sepeda baru sebelum GLB siap, dan ekstrak `applyGhostToSubtree()` untuk dipanggil setiap kali GLB karakter/helm/sepeda selesai dimuat saat `ghostMode === true`.
- **`MED-21` — Mulai Club Race Saat Jalan Kaki Bikin HUD Macet & `setTimeout` Countdown Tak Dibatalkan** (`src/freeroam.ts:7931-7941, 9524-9533, 9658-9660`): Panggil `callbacks.onMount()` saat `startClubRace()` menaikkan pemain yang sedang `onFoot`, dan simpan/batalkan timer countdown club race di `cancelClubRace()`/`reset()`.
- **`MED-22` — Satwa Kampung Tak Bertabrakan, Pagar/Rak Hutan Kota Tenggelam & Waypoint Misi di Dalam RSUD** (`src/freeroam.ts:4931-4935, 5358-5388, 5796-5824, 7560, 9247-9283`): Pindahkan loop tabrakan `wildlife` keluar dari `isInForest()`, ground pagar & rak sepeda Hutan Kota ke `getForestTerrainY(x, z)`, dan geser `waypoint2` `misi-antar-paket` ke pelataran utara RSUD `(-195, -259)`.
- **`MED-23` — Klip Jalan Proyek/Tujuan BTW & Bonus Kabur Patroli Palsu + Cleanup Reset KOPLING** (`src/bikeToWorkSim.ts:67, 125-126`, `src/koplingSim.ts:245-248, 364-368, 417-445`): Tengah-kan proyek Rute 0 ke `(195, -140)` & tujuan Rute 3 ke `(244, 10)`; hanya beri bonus kabur patroli KOPLING jika pemain benar-benar bergerak menjauh, sinkronkan `patrolGroup` di `reset()`, dan sembunyikan `buyerProp`/alert saat shift selesai.
- **`MED-24` — Skuter Rival Courier Lawan Arah & Flash 1 Frame Anomali di `(0, 0, 0)`** (`src/courierSim.ts:284-286, 576-584`, `src/anomaly.ts:90-104, 275-298, 536-548`): Sesuaikan jalur skuter rival dengan lajur kiri Indonesia, dan langsung sampel posisi trek pada frame spawn di semua 4 kelas anomali sebelum me-return.

---

### D. LOW (8 Bug)

- **`LOW-01`**: Tambahkan cabang `coastal_gravel` di `onToggleSecretTurbo` (`src/main.ts:2457-2473`).
- **`LOW-02`**: Di `disconnectMultiplayer()`, panggil `setOfflineClubHubsVisible(!freeRoamSim.courierMode)` agar hub club race tidak muncul saat preview karir kota (`src/main.ts:887-890`).
- **`LOW-03`**: Perbarui `coastalPlayer.name = t('player_you')` di `onLangChange` (`src/main.ts:3667-3668`).
- **`LOW-04`**: Set elevasi `raceBenches` ke `sample.pos.y + 0.30` dan bangun/daftarkan `buildHalteShelters()` sebelum `hedgeInst` di `src/city.ts:475-514, 890-916`.
- **`LOW-05`**: Set `this.bikeY = 0.24` di `boardBoat()` (`src/freeroam.ts:7888-7894`).
- **`LOW-06`**: Tambahkan `this.group.removeFromParent();` di `CourierRushController.dispose()` (`src/courierSim.ts:749-751`).
- **`LOW-07`**: Bersihkan 11 referensi DOM legacy yang sudah dihapus dari `index.html` di `src/hud.ts`.
- **`LOW-08`**: Cantumkan alias tombol `B`/`H` (Bel), `ESC`/`P` (Pause), dan `←`/`→` (Belok) pada `controls_desktop_html` di `index.html` & `src/i18n.ts`.

---

## 5. Rencana Eksekusi Bertahap (Phased Rollout)

| Fase | Fokus Perbaikan | ID Bug | Verifikasi Wajib |
| :---: | :--- | :--- | :--- |
| **Fase 1** | **Critical Safety & Exploit Fixes** | `CRIT-01` s.d. `CRIT-04` | `npm run build` + uji simpan PB lintas mode, restart Road Race, pin minimap karir, spawn Rute 3 BTW |
| **Fase 2** | **Core Lifecycle, Input, Audio, Ghost & HUD Fixes** | `HIGH-01` s.d. `HIGH-09`, `MED-01` s.d. `MED-14`, `LOW-01` s.d. `LOW-03`, `LOW-07`, `LOW-08` | `npm run build` + uji pindah semua 7 mode, Shop Garage, Pause/Audio, Mobile layout & EN/ID |
| **Fase 3** | **3D Models, Livery, Grounding & Weather/Traffic** | `HIGH-10` s.d. `HIGH-15`, `MED-15` s.d. `MED-20`, `LOW-04` | `npm run build` + inspeksi Garage (turntable/livery), Downhill (hujan, ramp, lentera, foto), Night GLB headlights |
| **Fase 4** | **City Career & Free Roam World/Gameplay** | `HIGH-16` s.d. `HIGH-23`, `MED-21` s.d. `MED-24`, `LOW-05`, `LOW-06` | `npm run build` + uji KOPLING (hotspot, restock, patroli lajur kiri), BTW, Courier, Club Race, Dismount jembatan/hutan |

---

## 6. Checklist QA Anti-Regresi (Setelah Setiap Fase)

- [ ] `npm run build` (`tsc --noEmit && vite build`) selesai **exit code 0** tanpa warning/error baru.
- [ ] Tidak ada pelanggaran `AGENTS.md` (orientasi `+Z`, zero overlap, lajur kiri, EN/ID 1:1, atomic mode switch).
- [ ] **Save Integrity**: Cetak PB di Downhill/KOPLING, lalu cetak PB di Road Race → seluruh PB & koin tetap utuh.
- [ ] **Mode Switch Cleanliness**: Berpindah antar semua 6 mode karir + Free Roam + Shop Garage tidak menyisakan ghost, audio loop, toast, marker merah, atau skyDome ganda.
- [ ] **Mobile & Desktop UI**: Tidak ada teks terpotong atau elemen saling menumpuk pada `.hud-top-center`, `#roam-compass`, `#toast`, `#roam-prompt`, dan kontrol sentuh.
