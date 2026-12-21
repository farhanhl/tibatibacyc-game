# Tiba-Tiba Cycling - Project Invariants & Agent Rules

Follow these rules whenever editing world geometry, 3D assets, UI, or gameplay in this repository.

## 1. Building & Prop Orientation (`+Z` Front Standard)
- **Universal front axis**: Every building, shop, warung, halte, booth, and utility model MUST have its front face pointing along local **`+Z`** (and for procedural `BoxGeometry`, the front facade material MUST be at index `4`).
- **Mandatory road-facing yaw**:
  - **Curved roads / Race Mode (`src/modes/race/city.ts`, `src/modes/race/coffeeshops.ts`, `src/modes/race/indonesia.ts`)**:
    Compute `rotY = Math.atan2(roadX - bx, roadZ - bz)` or use `group.lookAt(roadX, y, roadZ)`.
    **NEVER** use `Math.atan2(tangent.x, tangent.z)` for buildings - that points them sideways along the road instead of facing the street.
  - **Grid roads / Free Roam (`src/modes/freeroam/freeroam.ts`)**:
    - Facing South (`+Z`): `rotY = 0`
    - Facing North (`-Z`): `rotY = Math.PI`
    - Facing East (`+X`): `rotY = Math.PI * 0.5`
    - Facing West (`-X`): `rotY = -Math.PI * 0.5`
- **New GLB front-axis normalization**:
  Before placing any new GLB from `public/assets/object/`, inspect its mesh/node bounds (`door`, `entrance`, `porch`, `window`, `counter`, `awning`). If its native front faces `-Z` or `±X`, register it in `POLY_FRONT_YAW_OFFSET` in `src/assets/polyMollyAssets.ts` so `loadPolyAsset()` normalizes it to `+Z` globally rather than adding ad-hoc rotation offsets at call sites.
- **Verified GLB front-axis reference**:
  - Normalized to `+Z` via `POLY_FRONT_YAW_OFFSET`: `large-building.glb` (native `-Z`), `house.glb` (native `-Z`), `store.glb` (native `-Z`), `supreme-helmet.glb` (native `-Z`), `coffee-shop.glb` (native `+X`), `coffee-shop-multi-level.glb` (native `+X`), `gas-station.glb` (native `+X`), `april-mart.glb` (native `-X`), `speed-bump.glb` (native bar along `Z`, normalized to `+Z` crossing front).
  - Native `+Z` front: `apartment.glb`, `convenience-store.glb`, `mosque.glb`, `store-2.glb`, `street-kiosk.glb`, `reed-market-stall.glb`, `factory.glb`, `ticket-booth.glb`, `hospital.glb`, `cape-cod-house.glb`, `cottage.glb`, `craftsman-house.glb`, `split-level-house.glb`, `mountain-hut.glb`, `mountain-restaurant.glb`, `bus-shelter.glb`, `carriage.glb`, `crossing-bridge.glb`, `start-and-finish.glb`, `extinguisher-cart.glb`, `pit-data-station.glb`, `banana-boat.glb`, `speedboat.glb`, `boat.glb`, `street-bench.glb`, `street-lamp.glb`, `traffic-cone.glb`, `traffic-light.glb`, `triangle-sign-board-warning.glb`, `rock-arch.glb`, `wind-sock.glb`, `amber-rock.glb`, `stone-pine.glb`, `pit-garage.glb`, `pit-garage-2.glb`, `bus.glb`, `truck.glb`, `plane.glb`, `crosswalk.glb`, `paving-tile.glb`, `curb-corner.glb`, `drain-cover.glb`, `ground-marking-line.glb`, `ground-marking-arrow.glb`, `ground-tile-dirt.glb`, `ground-tile-grass.glb`, `ground-tile-gravel.glb`, `ground-tile-sand.glb`, `ground-tile-water.glb`, `helmet.glb`, `aero-helmet.glb`, `chill-helmet.glb`, `roller-cabinet.glb`, `toolbox.glb`, `oil-can.glb`, `tray-cart.glb`, `spanner-set.glb`, `nut-tray.glb`, `work-lamp.glb`.
  - Dual-corner frontage (`+X` & `+Z`): `corner-apartement.glb`.

## 2. Zero-Overlap Layout & Footprint Registration
- Every landmark, building, warung, booth, or prop placed before streetscape/outskirts generation MUST register its collision/layout footprint immediately:
  - Free Roam (`src/modes/freeroam/freeroam.ts`): push to both `this.aabbs` and `this.circles`.
  - Race Mode (`src/modes/race/city.ts`): push to `placedBuildings` / `shopZones`.
- Clearance helpers (`isClearOfLayout`, `isClearOfOutskirts`, `isClearOfBuildings`) MUST check **both** circular footprints and AABB/placed-building lists before spawning any ruko, tower, house, tree, or prop.
- Always rotate AABB half-extents (`hx`/`hz`) when `Math.abs(Math.sin(rotY)) > 0.5` so rectangular structures have accurate collision and clearance boxes.

## 3. Roads, Sidewalks & Indonesian Left-Hand Traffic
- Bike lanes (`jalur sepeda`) always sit on the **left** side of the travel direction.
- Sidewalks must connect seamlessly without gaps across intersections and corners; pedestrian/cyclist ground Y must align cleanly with the sidewalk surface so feet never sink.

## 4. 3D Asset Pipeline & Performance
- Use PolyMolly GLBs from `public/assets/object/` exclusively - do not reintroduce legacy procedural NPCs, trees, animals, or old gerobaks.
- **Every new `.glb` added to `public/assets/object/` MUST be optimized before use**:
  1. **Animation & binary pruning**: Inspect every new `.glb` for animations, unused accessors/bufferViews, and file size. Strip unused animation clips from characters/cyclists (and any static GLB that ships unneeded animations) using `node scripts/prune-glb-anims.mjs` (updating `KEEP_BY_FOLDER` if adding a new animated folder).
  2. **Draw-call reduction & collider stripping**: Ensure `loadPolyAsset()` hides `col_*` collider meshes, merges multi-part `SkinnedMesh` characters, and batches repeated static models through `buildInstancedPolyModel()` (which merges sub-meshes per material into minimal `InstancedMesh` draw calls).
  3. **Preloading & persistent caching**: Register every new GLB in `src/assets/polyMollyAssets.ts` (`POLY_BUILDINGS`, `POLY_UTILITIES`, `POLY_WATERCRAFT`, etc.), spread it into `ALL_POLY_ASSET_PATHS`, and add it **only** to the specific mode manifest(s) that actually use it (`RACE_POLY_ASSET_PATHS`, `FREEROAM_POLY_ASSET_PATHS`, `COURIER_POLY_ASSET_PATHS`, `DOWNHILL_POLY_ASSET_PATHS`, `COASTAL_POLY_ASSET_PATHS`, or `GARAGE_POLY_ASSET_PATHS`) - never bloat `BOOT_POLY_ASSET_PATHS` with assets from other modes. All GLBs participate in persistent `CacheStorage` caching (`src/assetCache.ts` + `vercel.json` immutable 1-year cache headers).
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
- **Supported languages**: Every user-facing text in the game MUST support both **English (`en`, default)** and **Indonesian (`id`)** via `src/core/i18n.ts`.
- **No hardcoded UI strings**: Never add raw user-facing English or Indonesian strings directly in `index.html`, `src/main.ts`, `src/ui/hud.ts`, `src/modes/freeroam/freeroam.ts`, `src/modes/freeroam/multiplayer.ts`, `src/modes/race/race.ts`, `src/modes/downhill/downhillSim.ts`, or any new UI/gameplay module.
  - For static HTML elements in `index.html`, set the English default text and attach `data-i18n` / `data-i18n-html` / `data-i18n-placeholder` / `data-i18n-title` / `data-i18n-aria` pointing to a key in `src/core/i18n.ts`.
  - For dynamic TS strings (toasts, prompts, modals, HUD labels, errors, zone/sector/mission/spot names), use `t(key, params)` or the `localize*` helpers in `src/core/i18n.ts`.
- **1:1 parity & verification**: Whenever adding or updating any translation key in `src/core/i18n.ts`, add both `EN` and `ID` entries (enforced by `Record<TranslationKey, string>`) and verify `tsc --noEmit && vite build` passes cleanly.

## 8. Mode-Scoped Lazy Asset Loading & Atomic Mode Switching
- **On-demand loading only**: Startup (`BOOT_POLY_ASSET_PATHS`) loads ONLY Core + Road Race (title backdrop) assets. Every other mode (`freeroam`, `courier`, `downhill`, `coastal_gravel`, `shop_garage`) MUST declare its own manifest in `src/assets/polyMollyAssets.ts` and preload only its unloaded assets (`getUnloadedPolyAssets`) when the user selects that mode.
- **Prepare before switching (Atomic Commit)**: Never mutate `gameMode`, HUD state, or world visibility until the target mode's assets are preloaded, its world is fully constructed off-screen (`group.visible = false` before `scene.add(...)`), and its atmosphere/minimap/meshes are initialized without error. Route every mode entry point through `prepareAndSwitchMode()` with the global `modeSwitching` lock and clean rollback on error so two worlds can never overlap and the UI can never desync.
- **Shared sky & atmosphere compatibility**: Any outdoor world passed to `weather.applyAtmosphere()` MUST use `createCitySkyMaterial()` (or compatible uniforms), and `applyAtmosphere()` must defensively guard uniform writes so missing shader uniforms can never throw during mode switches or time-of-day toggles.

## 9. Terrain Grounding, Slope Foundations & Connected Barriers/Ropes
- **Universal terrain grounding (zero floating / zero sunken objects)**:
  - Track splines MUST clamp minimum elevation above base terrain/water and derive `tangent`/`slope` from the clamped curve so roads and wheels can never sink under sand/ground.
  - Worlds with hills/slopes MUST generate their terrain mesh from a shared analytic query (`getTerrainHeight(x, z)` / `sampleTerrainPos(s, lat)`) and ground every building, tree, rock, windsock, bollard, arch, and NPC to its own `(x, z)` terrain height (never reuse track centerline `s.pos.y` for off-track objects).
  - Wide structures on slopes (buildings, arches, windsock pads) MUST sample multiple footprint corners and embed to `minCornerY` (adding a foundation plinth on steep slopes); NPCs on slopes MUST use multi-point max ground probing so feet never sink; urban props/NPCs MUST distinguish sidewalk Y vs grass Y.
  - Register building/landmark footprints BEFORE scattering trees or props so nothing spawns inside doorways or on roads.
- **Connected, curve-following barriers, ropes & tapes (`tali / pita / pagar`)**:
  - **NEVER** place long straight `BoxGeometry` rails/tapes along curved tracks or attach floating tape planks to isolated posts.
  - Every barrier tape, rope, or fence MUST be constructed **post-to-post** following the curve and slope: ground every post into terrain (`bottom <= groundY - 0.10`), and connect each span strictly between consecutive same-side posts `(p0, p1)` using exact 3D midpoint `(p0 + p1) * 0.5`, exact 3D length `p0.distanceTo(p1)`, and 3D `lookAt(p1)` orientation (matching both yaw and pitch).

## 10. `src/` Folder Structure (Category-per-Folder)
Never dump new `.ts` files flat into `src/`. Only `main.ts` (entry point) and `style.css` live at the `src/` root. Place every module in the category folder below and import with relative paths (`../core/types`, `../../assets/polyMollyAssets`, etc.):

| Folder | Contents |
| :--- | :--- |
| `src/core/` | Shared foundations with no mode logic: `types.ts`, `i18n.ts`, `input.ts`, `progression.ts` (save/unlock), `ghost.ts`, `icons.ts`, `collision.ts`, `firebase.ts`, `auth.ts`, `cloudSave.ts` |
| `src/audio/` | `audio.ts` and any new audio/BGM/SFX code |
| `src/ui/` | `hud.ts` and any new HUD/menu/modal UI modules |
| `src/assets/` | GLB/asset pipeline & rendering helpers: `assetCache.ts`, `polyMollyAssets.ts`, `bikeModels.ts`, `shaders.ts`, `shadows.ts` |
| `src/entities/` | Reusable actors/vehicles: `cyclist.ts`, `vehicles.ts` |
| `src/systems/` | Cross-mode runtime systems: `anomaly.ts`, `events.ts`, `traffic.ts` |
| `src/modes/race/` | Road Race: `race.ts`, `track.ts`, `city.ts`, `coffeeshops.ts`, `indonesia.ts` |
| `src/modes/freeroam/` | Free Roam: `freeroam.ts`, `multiplayer.ts` |
| `src/modes/downhill/` | Downhill: `downhillSim.ts`, `downhillTrack.ts`, `downhillWorld.ts` |
| `src/modes/coastal/` | Coastal Gravel: `coastalGravelSim.ts`, `coastalGravelTrack.ts`, `coastalGravelWorld.ts` |
| `src/modes/career/` | City careers: `courierSim.ts`, `bikeToWorkSim.ts`, `koplingSim.ts` |
| `src/modes/garage/` | Shop Garage: `garageWorld.ts` |
| `src/admin/` | Super Admin Dashboard (`/admin` multi-page entry): `main.ts`, `data.ts`, `admin.css` |

- **New game mode** → create `src/modes/<mode>/` (sim, track, world files together); never add it to `core/`.
- **Dependency direction**: `core` and `assets` should not import from `modes/*`, `ui`, `audio`, `entities`, or `systems`; `entities`/`systems`/`audio`/`ui` may import `core` + `assets`; `modes/*` may import everything above. Do NOT add new cross-mode imports (`modes/a` → `modes/b`); put shared code in `core`/`systems`/`entities` instead.
  - **Known legacy exceptions (move to `core/` when touched, do not copy the pattern)**: `core/input.ts` → `modes/race/race` (`RaceInput`); `modes/{downhill,coastal,freeroam}` → `modes/race/race` (`RaceInput`); `modes/{downhill,freeroam}` → `modes/race/city` (`buildHorizonHillsRing`); `modes/career/*` → `modes/freeroam/freeroam` (`FreeRoamWorld`).
- **Moving files**: use `git mv` to preserve history, then fix every relative import and verify with `npm run build`. Update the paths in this file when a module moves.

## 11. Collision Precision & Shared Geometry Helpers
- **Derive colliders from actual scaled/rotated GLB bounds**: Never guess oversized circle colliders on top of rectangular buildings, stalls, shelters, or props. Compute rotated half-extents (`getPolyFootprintHalfExtents` / `ObbCollider` + `resolveCircleVsObb` from `src/core/collision.ts`) from measured GLB dimensions after scale & yaw.
- **Shared collision helpers (`src/core/collision.ts`)**: Use `wrapTrackDelta` / `wrapTrackAbsDist` for all circular track distance checks across `s = 0`, `obbIntersectsCircle` / `resolveCircleVsObb` for rotated obstacles (Tugu, benches, parked vehicles, fallen logs), and `SpatialCircleGrid` for high-count static city/forest props.
- **Realistic `hopY` clearance & sub-stepping**: Match bunnyhop clear thresholds (`hopY`) to actual visual obstacle height (never allow jumping through cars/buses or tall rocks). Keep fixed-timestep sub-stepping (`<= 1/120s` or `<= 0.45m/substep`) in all high-speed simulations.
- **Elevation-aware markers & NPCs**: Ground all career markers, hotspots, and NPCs to actual surface elevation (`isOnSidewalk(x, z) ? 0.22 : 0.05` or terrain height) and guard ground-level triggers with `!onFlyover`.
