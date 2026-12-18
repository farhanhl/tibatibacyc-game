# PRD: Optimasi Performa & Memori Three.js — Tiba-Tiba Cycling

Dokumen ini merangkum rencana optimasi arsitektur Three.js untuk **Tiba-Tiba Cycling** berdasarkan panduan [Utsubo — 100 Three.js Tips That Actually Improve Performance](https://www.utsubo.com/blog/threejs-best-practices-100-tips) dan audit kode repositori (`three@0.172.0`, Vite 6).

---

## 1. Baseline Audit

| Area | Kondisi Awal | Dampak | Referensi Utsubo |
| :--- | :--- | :--- | :--- |
| **Aset GLB** | 98 file `.glb` total **28,52 MB** tanpa Meshopt/quantization (`speed-bump.glb` **2,73 MB** dengan 3 PNG mentah 2,6 MB) | Loading awal lama & VRAM tinggi | Tip #21, #23, #24, #29 |
| **Bundle JS** | `dist/assets/index-*.js` tunggal **1.359 kB** (379 kB gzip) tanpa `manualChunks` | Parse JS berat saat boot | Tip #83, #84, #86 |
| **Draw Calls & Culling** | `InstancedMesh` di `polyMollyAssets.ts`, `city.ts`, dan `downhillWorld.ts` memakai `frustumCulled = false` | GPU tetap memproses ribuan instance di luar kamera | Tip #30, #31, #34, #36 |
| **Alokasi & Memori** | `StreetEvents` membuat `new THREE.Mesh` + `Vector3` tiap partikel; `animate()` membuat `Vector3` & `.clone()` per frame; `applyBikeLivery` meng-clone material tanpa cache | GC micro-stutter & kebocoran material GPU | Tip #37, #38, #39, #66 |
| **Shader & Kompilasi** | `renderer.compile()` blocking saat boot; fragment shader custom belum memakai `precision mediump float` | Freeze di 96% loading & beban ALU mobile | Tip #5, #43, #45 |
| **Post-Processing & Lifecycle** | `EffectComposer` + `UnrealBloomPass` dibuat sejak awal meski preset `ringan`; belum ada `webglcontextlost`, `setAnimationLoop`, atau profiler `?perf=1` | Layar hitam permanen saat context lost & boros framebuffer | Tip #41, #68, #74, #80, #94, #98, #100 |

---

## 2. Target KPI

- **Payload GLB**: Turun dari **28,52 MB** menjadi **< 10 MB** (khususnya `speed-bump.glb` turun dari 2,73 MB menjadi < 150 KB).
- **Vendor Splitting**: Memisahkan `vendor-three`, `vendor-peerjs`, dan `vendor-lucide` via `manualChunks`.
- **Zero-GC Frame Loop**: 0 alokasi `Vector3` / `Mesh` baru di dalam `animate()` dan `StreetEvents`.
- **Draw Calls**: Spatial chunking (180m) + `computeBoundingSphere()` + `frustumCulled = true` + `matrixAutoUpdate = false` pada semua `InstancedMesh` statis.
- **Stabilitas Mobile**: `compileAsync()`, lazy `EffectComposer` + adaptive DPR scaling, `webglcontextlost` recovery, `setAnimationLoop()`, dan `?perf=1` HUD.

---

## 3. Fase Implementasi

### Fase 1 (P0) — Kompresi GLB Meshopt, Code-Splitting, Lifecycle & Diagnostics
1. `scripts/optimize-glbs.mjs`: `dedup()` → `prune()` → WebP texture resize (≤ 512px) → `quantize()` → `meshopt({ level: 'medium' })`.
2. Registrasi `MeshoptDecoder` pada `GLTFLoader` di `src/polyMollyAssets.ts` dan bump versi `CacheStorage` di `src/assetCache.ts`.
3. Vendor `manualChunks` di `vite.config.ts`.
4. `await renderer.compileAsync()`, `renderer.setAnimationLoop()`, handler `webglcontextlost`/`webglcontextrestored` bilingual, dan overlay `?perf=1`.

### Fase 2 (P1) — Draw Call, Spatial Frustum Culling & Static Matrix Freezing
1. `src/polyMollyAssets.ts`: Pecah `InstancedMesh` berskala besar (> 220m) ke sel grid 180m × 180m dengan `computeBoundingBox()`, `computeBoundingSphere()`, `frustumCulled = true`, dan `matrixAutoUpdate = false`.
2. `src/city.ts` & `src/downhillWorld.ts`: Aktifkan `computeBoundingSphere()`, `frustumCulled = true`, dan `matrixAutoUpdate = false` pada semua `InstancedMesh` statis.

### Fase 3 (P1) — Zero-GC Particle Pooling & Material/GPU Disposal
1. `src/events.ts`: Ganti `particles: Particle[]` (`new THREE.Mesh`) dengan 4 `InstancedMesh` pre-warmed pool (`confettiRed`, `confettiWhite`, `splash`, `smoke`).
2. `src/bikeModels.ts`: Cache material livery berdasarkan `(origMat.uuid, targetHex)` di `liveryMatCache`.
3. `src/threeOpt.ts`: Sediakan `disposeObject3D()` (menutup `ImageBitmap` via `source.data.close?.()`) dan `freezeStaticObject()`.
4. `src/main.ts`: Hilangkan alokasi `new THREE.Vector3` & `.clone()` di dalam `animate()`.

### Fase 4 (P2) — Shader Mobile, Lazy Post-Processing & Adaptive DPR
1. `src/shaders.ts` & `src/freeroam.ts`: Tambahkan `precision mediump float;` dan kurangi branching pada fragment shader.
2. `src/main.ts`: Lazy-init `EffectComposer` + `UnrealBloomPass` hanya saat bloom aktif dan dispose saat preset turun ke `ringan`; tambah Adaptive DPR Monitor yang menurunkan/menaikkan DPR secara otomatis berdasarkan rolling FPS.

### Fase 5 (P3 — Roadmap Lanjutan)
- Migrasi ke `WebGPURenderer` + TSL (`three/webgpu`, `three/tsl`) setelah upgrade `three` ke rilis terbaru dan porting 3 custom GLSL shader ke node material TSL.
