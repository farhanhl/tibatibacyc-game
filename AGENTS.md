# Tiba-Tiba Cycling — Project Invariants & Agent Rules

Follow these rules whenever editing world geometry, 3D assets, UI, or gameplay in this repository.

## 1. Building & Prop Orientation (`+Z` Front Standard)
- **Universal front axis**: Every building, shop, warung, halte, booth, and utility model MUST have its front face pointing along local **`+Z`** (and for procedural `BoxGeometry`, the front facade material MUST be at index `4`).
- **Mandatory road-facing yaw**:
  - **Curved roads / Race Mode (`src/city.ts`, `src/coffeeshops.ts`, `src/indonesia.ts`)**:
    Compute `rotY = Math.atan2(roadX - bx, roadZ - bz)` or use `group.lookAt(roadX, y, roadZ)`.
    **NEVER** use `Math.atan2(tangent.x, tangent.z)` for buildings — that points them sideways along the road instead of facing the street.
  - **Grid roads / Free Roam (`src/freeroam.ts`)**:
    - Facing South (`+Z`): `rotY = 0`
    - Facing North (`-Z`): `rotY = Math.PI`
    - Facing East (`+X`): `rotY = Math.PI * 0.5`
    - Facing West (`-X`): `rotY = -Math.PI * 0.5`
- **New GLB front-axis normalization**:
  Before placing any new GLB from `public/assets/object/`, inspect its mesh/node bounds (`door`, `entrance`, `porch`, `window`, `counter`, `awning`). If its native front faces `-Z` or `±X`, register it in `POLY_FRONT_YAW_OFFSET` in `src/polyMollyAssets.ts` so `loadPolyAsset()` normalizes it to `+Z` globally rather than adding ad-hoc rotation offsets at call sites.
- **Verified GLB front-axis reference**:
  - Normalized to `+Z` via `POLY_FRONT_YAW_OFFSET`: `large-building.glb` (native `-Z`), `house.glb` (native `-Z`), `speed-bump.glb` (native bar along `Z`, normalized to `+Z` crossing front).
  - Native `+Z` front: `apartment.glb`, `convenience-store.glb`, `street-kiosk.glb`, `reed-market-stall.glb`, `factory.glb`, `ticket-booth.glb`, `hospital.glb`, `cape-cod-house.glb`, `cottage.glb`, `craftsman-house.glb`, `split-level-house.glb`, `mountain-hut.glb`, `mountain-restaurant.glb`, `bus-shelter.glb`, `carriage.glb`, `banana-boat.glb`, `speedboat.glb`, `boat.glb`, `street-bench.glb`, `traffic-cone.glb`, `traffic-light.glb`, `triangle-sign-board-warning.glb`, `rock-arch.glb`, `wind-sock.glb`, `amber-rock.glb`, `stone-pine.glb`, `pit-garage.glb`, `pit-garage-2.glb`, `truck.glb`, `plane.glb`, `crosswalk.glb`, `paving-tile.glb`, `curb-corner.glb`, `drain-cover.glb`, `ground-marking-line.glb`, `ground-marking-arrow.glb`, `ground-tile-dirt.glb`, `ground-tile-grass.glb`, `ground-tile-gravel.glb`, `ground-tile-sand.glb`, `ground-tile-water.glb`.
  - Dual-corner frontage (`+X` & `+Z`): `corner-apartement.glb`.

## 2. Zero-Overlap Layout & Footprint Registration
- Every landmark, building, warung, booth, or prop placed before streetscape/outskirts generation MUST register its collision/layout footprint immediately:
  - Free Roam (`src/freeroam.ts`): push to both `this.aabbs` and `this.circles`.
  - Race Mode (`src/city.ts`): push to `placedBuildings` / `shopZones`.
- Clearance helpers (`isClearOfLayout`, `isClearOfOutskirts`, `isClearOfBuildings`) MUST check **both** circular footprints and AABB/placed-building lists before spawning any ruko, tower, house, tree, or prop.
- Always rotate AABB half-extents (`hx`/`hz`) when `Math.abs(Math.sin(rotY)) > 0.5` so rectangular structures have accurate collision and clearance boxes.

## 3. Roads, Sidewalks & Indonesian Left-Hand Traffic
- Bike lanes (`jalur sepeda`) always sit on the **left** side of the travel direction.
- Sidewalks must connect seamlessly without gaps across intersections and corners; pedestrian/cyclist ground Y must align cleanly with the sidewalk surface so feet never sink.

## 4. 3D Asset Pipeline & Performance
- Use PolyMolly GLBs from `public/assets/object/` exclusively — do not reintroduce legacy procedural NPCs, trees, animals, or old gerobaks.
- **Every new `.glb` added to `public/assets/object/` MUST be optimized before use**:
  1. **Animation, binary & Meshopt compression**: Inspect every new `.glb` for animations, unused accessors/bufferViews, and file size. Strip unused animation clips using `node scripts/prune-glb-anims.mjs` (updating `KEEP_BY_FOLDER` if adding a new animated folder), then run `node scripts/optimize-glbs.mjs` (`dedup`, `prune`, WebP texture resize `<= 512px`, `quantize`, `meshopt` medium). Always keep `MeshoptDecoder` registered on `GLTFLoader` in `src/polyMollyAssets.ts`.
  2. **Draw-call reduction & collider stripping**: Ensure `loadPolyAsset()` hides `col_*` collider meshes, merges multi-part `SkinnedMesh` characters, and batches repeated static models through `buildInstancedPolyModel()` (which merges sub-meshes per material into minimal `InstancedMesh` draw calls with spatial chunking & frustum culling). Because quantized/Meshopt GLBs store `POSITION`/`NORMAL`/`TEXCOORD_0` as normalized integer attributes (`Int16`/`Uint16`), any code baking `mesh.matrixWorld` via `BufferGeometry.applyMatrix4()` MUST dequantize attributes to `Float32Array` first (`cloneBakedGeometry()` in `src/polyMollyAssets.ts`) to prevent `Int16` overflow.
  3. **Preloading & persistent caching**: Register every new GLB in `src/polyMollyAssets.ts` (`POLY_BUILDINGS`, `POLY_UTILITIES`, `POLY_WATERCRAFT`, etc.) and spread it into `ALL_POLY_ASSET_PATHS` so it participates in startup preloading and persistent `CacheStorage` caching (`src/assetCache.ts` + `vercel.json` immutable 1-year cache headers). Whenever existing GLBs are bulk-recompressed, bump the `CacheStorage` version in `src/assetCache.ts` and clean older cache buckets.
  4. **Seated drivers**: All vehicles and motorcycles must have matching seated drivers (`attachSeatedPolyCharacter`).

## 5. Free Roam Interactions, Props & Responsive UI
- Interactive Free Roam spots use pulsing GTA-style red ring+cylinder markers (`addInteractionMarker`) placed in front of the entrance at the sidewalk edge (`radius: 2.3–2.7m`).
- Gerobak (`carriage.glb`) must remain clean without floating text signboards.
- Mobile & Garage UI rules:
  - Keep `flex-shrink: 0` on scrollable `.garage-card` children so items never collapse.
  - Keep mobile input font sizes `>= 16px` to prevent browser auto-zoom.
  - Keep the loading logo circular (`border-radius: 50%`) and garage action buttons static (never floating over the 3D cyclist preview).

## 6. Build & Git Hygiene
- Always verify changes with `npm run build` (`tsc --noEmit && vite build`) after edits.
- Never commit or push to GitHub unless explicitly requested by the user.

## 7. Bilingual Localization Standard (EN Default + ID)
- **Supported languages**: Every user-facing text in the game MUST support both **English (`en`, default)** and **Indonesian (`id`)** via `src/i18n.ts`.
- **No hardcoded UI strings**: Never add raw user-facing English or Indonesian strings directly in `index.html`, `src/main.ts`, `src/hud.ts`, `src/freeroam.ts`, `src/multiplayer.ts`, `src/race.ts`, `src/downhillSim.ts`, or any new UI/gameplay module.
  - For static HTML elements in `index.html`, set the English default text and attach `data-i18n` / `data-i18n-html` / `data-i18n-placeholder` / `data-i18n-title` / `data-i18n-aria` pointing to a key in `src/i18n.ts`.
  - For dynamic TS strings (toasts, prompts, modals, HUD labels, errors, zone/sector/mission/spot names), use `t(key, params)` or the `localize*` helpers in `src/i18n.ts`.
- **1:1 parity & verification**: Whenever adding or updating any translation key in `src/i18n.ts`, add both `EN` and `ID` entries (enforced by `Record<TranslationKey, string>`) and verify `tsc --noEmit && vite build` passes cleanly.

## 8. Three.js Runtime Performance & Memory Invariants
- **Draw-call budget & spatial culling**: Target `<= 120` draw calls on mobile (`?perf=1` diagnostics overlay). All static `InstancedMesh` batches (including `buildInstancedPolyModel()`, `src/city.ts`, and `src/downhillWorld.ts`) MUST call `computeBoundingSphere()`, enable `frustumCulled = true`, and freeze transforms (`matrixAutoUpdate = false; updateMatrix()`). Large city-wide batches (`> 220m` span) MUST be spatially bucketed into `180m` grid cells.
- **Zero-GC render loop**: NEVER allocate `new THREE.Vector3()`, `.clone()`, or `new THREE.Mesh()` inside `animate()`, `update()`, or `step()` loops. Reuse hoisted scratch vectors and pre-warmed `InstancedMesh` pools (`StreetEvents`, `DownhillWorld.dustPool`).
- **GPU memory & material hygiene**: Cache tinted/shared materials instead of cloning per click (`applyBikeLivery` in `src/bikeModels.ts`). Always dispose removed dynamic meshes/textures via `disposeObject3D()` in `src/threeOpt.ts` (including `tex.source?.data?.close?.()` for `ImageBitmap` textures).
- **Shaders & post-processing**: Do NOT force `precision mediump float;` on custom fragment shaders that use world-space coordinates, long track distances, `uTime`, or `hash21` constants that overflow `fp16` on mobile GPUs; avoid unnecessary `if` divergence, warm up shaders with `await renderer.compileAsync()` at boot, lazy-initialize `EffectComposer` only when bloom is active, and dispose render targets when disabled.
- **Lifecycle & build hygiene**: Use `renderer.setAnimationLoop()`, preserve `webglcontextlost`/`webglcontextrestored` recovery handlers, maintain vendor `manualChunks` (`three`, `peerjs`, `lucide`) in `vite.config.ts`, and verify changes with `?perf=1` and `npm run build`.
