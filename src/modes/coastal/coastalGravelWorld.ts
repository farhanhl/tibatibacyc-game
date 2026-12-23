import * as THREE from 'three';
import { CoastalGravelTrack } from './coastalGravelTrack';
import { createCartoonWaterMaterial, createCitySkyMaterial } from '../../assets/shaders';
import {
  attachPolyPhotographer,
  buildInstancedPolyModel,
  freezeStaticSubtree,
  instantiatePolyCharacter,
  instantiatePolyStatic,
  loadPolyAsset,
  POLY_ANIMALS,
  POLY_BUILDINGS,
  POLY_CHARACTERS,
  POLY_MOUNTAIN_CHARACTERS,
  POLY_TREES,
  POLY_UTILITIES,
  POLY_VEHICLES,
  POLY_WATERCRAFT,
  PolyCharacterInstance,
  PolyInstanceTransform,
} from '../../assets/polyMollyAssets';
import { CoastalSample, TimeOfDay } from '../../core/types';

function makeStartBannerTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const ctx = c.getContext('2d');
  if (ctx) {
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.strokeStyle = '#38bdf8';
    ctx.lineWidth = 8;
    ctx.strokeRect(8, 8, c.width - 16, c.height - 16);
    ctx.fillStyle = '#f8fafc';
    ctx.font = 'bold 46px Impact, "Arial Black", sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('COASTAL GRAVEL', c.width / 2, c.height / 2 - 12);
    ctx.fillStyle = '#fbbf24';
    ctx.font = 'bold 22px monospace';
    ctx.fillText('HARBOR PIER · 2.4 KM', c.width / 2, c.height / 2 + 28);
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeTrackSurfaceTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const ctx = c.getContext('2d');
  if (ctx) {
    // Neutral bright base so vertex colors (wood/asphalt/gravel/sand/water) stay true
    ctx.fillStyle = '#eceae4';
    ctx.fillRect(0, 0, 512, 512);

    // Subtle gravel / road grain
    for (let i = 0; i < 1800; i++) {
      const gx = (i * 97) % 512;
      const gy = (i * 53) % 512;
      ctx.fillStyle = i % 2 === 0 ? 'rgba(0,0,0,0.08)' : 'rgba(255,255,255,0.08)';
      ctx.fillRect(gx, gy, 3, 3);
    }

    // Subtle twin tire ruts
    ctx.fillStyle = 'rgba(0,0,0,0.07)';
    ctx.fillRect(145, 0, 44, 512);
    ctx.fillRect(323, 0, 44, 512);

    // Crisp left & right shoulder boundary lines
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(12, 0, 14, 512);
    ctx.fillRect(486, 0, 14, 512);

    // Dashed center racing guide line
    ctx.fillStyle = 'rgba(255,255,255,0.55)';
    for (let y = 16; y < 512; y += 64) {
      ctx.fillRect(251, y, 10, 34);
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

function makeCheckeredLineTexture(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 64;
  const ctx = c.getContext('2d');
  if (ctx) {
    for (let y = 0; y < 4; y++) {
      for (let x = 0; x < 16; x++) {
        ctx.fillStyle = (x + y) % 2 === 0 ? '#ffffff' : '#111827';
        ctx.fillRect(x * 16, y * 16, 16, 16);
      }
    }
  }
  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export class CoastalGravelWorld {
  public readonly group = new THREE.Group();
  public readonly skyDome: THREE.Mesh;
  public readonly skyMat: THREE.ShaderMaterial;

  private readonly track: CoastalGravelTrack;
  private readonly oceanMesh: THREE.Mesh;
  private readonly oceanMat: THREE.ShaderMaterial;
  private readonly windSocks: Array<{ group: THREE.Group; swivel?: THREE.Object3D }> = [];
  private readonly animatedChars: PolyCharacterInstance[] = [];
  private readonly wildlifeMeshes: Array<{ group: THREE.Group; baseS: number } | undefined> = [];
  private readonly boats: Array<{
    group: THREE.Group;
    cx: number;
    cz: number;
    rx: number;
    rz: number;
    speed: number;
    phase: number;
  }> = [];
  private planeGroup: THREE.Group | null = null;
  private planeProps: THREE.Object3D[] = [];
  private planePhase = 0;
  private photoFlashMesh: THREE.Mesh | null = null;
  private photoFlashTimer = 0;
  private readonly placedCircles: Array<{ x: number; z: number; r: number }> = [];
  private readonly trackSamples: Array<{ x: number; y: number; z: number; hw: number }> = [];
  private disposed = false;

  private readonly tmpSample: CoastalSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
    halfWidth: 4.6,
    surface: 'asphalt',
    sectorId: 0,
    bankAngle: 0,
    elevation: 0,
  };

  constructor(track: CoastalGravelTrack) {
    this.track = track;
    for (let i = 0; i < 180; i++) {
      this.track.sampleAt((i / 180) * this.track.length, this.tmpSample);
      this.trackSamples.push({
        x: this.tmpSample.pos.x,
        y: this.tmpSample.pos.y,
        z: this.tmpSample.pos.z,
        hw: this.tmpSample.halfWidth,
      });
    }
    this.skyMat = createCitySkyMaterial();
    this.skyDome = new THREE.Mesh(new THREE.SphereGeometry(1400, 24, 16), this.skyMat);
    this.skyDome.frustumCulled = false;
    this.group.add(this.skyDome);

    this.oceanMat = createCartoonWaterMaterial({
      uvScale: 0.016,
      waterColor: '#00aaff',
      waterAmt: 0.47,
      specularBrightness: 1.85,
      foamMode: 'none',
      foamStrength: 0.55,
    });
    this.oceanMesh = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), this.oceanMat);
    this.oceanMesh.rotation.x = -Math.PI / 2;
    this.oceanMesh.position.set(200, -0.45, 20);
    this.group.add(this.oceanMesh);

    this.buildIslandTerrain();
    this.buildTrackRibbon();
    this.buildWoodBridge();
    this.buildStartBanner();
    this.buildCurvedBarrierTape();
    void this.buildLandmarksAndScenery();
  }

  public getTerrainHeight(x: number, z: number): number {
    let minDistSq = Infinity;
    let nearest = this.trackSamples[0];
    for (let i = 0; i < this.trackSamples.length; i++) {
      const pt = this.trackSamples[i];
      const dx = x - pt.x;
      const dz = z - pt.z;
      const dSq = dx * dx + dz * dz;
      if (dSq < minDistSq) {
        minDistSq = dSq;
        nearest = pt;
      }
    }
    const d = Math.sqrt(minDistSq);
    const edgeDist = Math.max(0, d - (nearest.hw + 2.2));
    if (edgeDist <= 0) {
      return nearest.y - 0.08;
    }

    const bayDist = Math.hypot((x - 215) / 1.15, (z - 30) / 1.0);
    let baseY = -0.06;
    if (bayDist < 128 && d > nearest.hw + 12) {
      const bt = THREE.MathUtils.clamp((d - (nearest.hw + 12)) / 24, 0, 1);
      baseY = THREE.MathUtils.lerp(-0.06, -1.45, bt * bt * (3 - 2 * bt));
    } else if (d > 70 && bayDist > 165) {
      const ot = THREE.MathUtils.clamp((d - 70) / 65, 0, 1);
      baseY = THREE.MathUtils.lerp(-0.06, -1.8, ot * ot * (3 - 2 * ot));
    }

    const skirtW = Math.max(24, nearest.y * 3.2 + 18);
    const t = THREE.MathUtils.clamp(edgeDist / skirtW, 0, 1);
    const smooth = t * t * (3 - 2 * t);
    return THREE.MathUtils.lerp(nearest.y - 0.08, baseY, smooth);
  }

  private getMinFootprintHeight(cx: number, cz: number, radius: number): number {
    let minY = this.getTerrainHeight(cx, cz);
    for (const [ox, oz] of [
      [radius, 0],
      [-radius, 0],
      [0, radius],
      [0, -radius],
    ] as const) {
      minY = Math.min(minY, this.getTerrainHeight(cx + ox, cz + oz));
    }
    return minY;
  }

  private getGroundedNpcY(x: number, z: number): number {
    let maxY = this.getTerrainHeight(x, z);
    for (const [ox, oz] of [
      [0.3, 0],
      [-0.3, 0],
      [0, 0.3],
      [0, -0.3],
    ] as const) {
      maxY = Math.max(maxY, this.getTerrainHeight(x + ox, z + oz));
    }
    return maxY + 0.015;
  }

  private buildIslandTerrain(): void {
    const geo = new THREE.PlaneGeometry(1100, 1050, 150, 145);
    geo.rotateX(-Math.PI / 2);
    geo.translate(210, 0, 40);

    const posAttr = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(posAttr.count * 3);
    const cSeabed = new THREE.Color(0xb59e6d);
    const cSand = new THREE.Color(0xe7d2a7);
    const cGrass = new THREE.Color(0x647c47);
    const cMix = new THREE.Color();

    for (let i = 0; i < posAttr.count; i++) {
      const vx = posAttr.getX(i);
      const vz = posAttr.getZ(i);
      const vy = this.getTerrainHeight(vx, vz);
      posAttr.setY(i, vy);

      if (vy < -0.22) {
        const t = THREE.MathUtils.clamp((vy + 1.45) / 1.23, 0, 1);
        cMix.copy(cSeabed).lerp(cSand, t);
      } else if (vy < 0.85) {
        cMix.copy(cSand);
      } else {
        const t = THREE.MathUtils.clamp((vy - 0.85) / 2.35, 0, 1);
        cMix.copy(cSand).lerp(cGrass, t * t * (3 - 2 * t));
      }
      colors[i * 3] = cMix.r;
      colors[i * 3 + 1] = cMix.g;
      colors[i * 3 + 2] = cMix.b;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();

    const terrainMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.92,
      metalness: 0.02,
    });
    const terrainMesh = new THREE.Mesh(geo, terrainMat);
    terrainMesh.receiveShadow = true;
    this.group.add(terrainMesh);
  }

  private buildTrackRibbon(): void {
    const segs = 420;
    const cols = 4;
    const stride = cols + 1;
    const positions: number[] = [];
    const colors: number[] = [];
    const uvs: number[] = [];
    const indices: number[] = [];
    const s = this.tmpSample;
    const col = new THREE.Color();

    for (let i = 0; i <= segs; i++) {
      const dist = (i / segs) * this.track.length;
      this.track.sampleAt(dist, s);
      const hw = s.halfWidth;
      const bankOff = Math.sin(s.bankAngle) * hw * 0.45;

      for (let c = 0; c <= cols; c++) {
        const uLat = c / cols;
        const frac = -1 + uLat * 2;
        const lat = frac * hw;
        const surf = this.track.getSurfaceAt(dist, lat);

        if (surf === 'wood_pier') col.setHex(0x8b5a2b);
        else if (surf === 'asphalt') col.setHex(0x363d4b);
        else if (surf === 'sand') col.setHex(0xe2c78c);
        else if (surf === 'mud_water') col.setHex(0x1f6f78);
        else col.setHex(0xa89f91);

        positions.push(
          s.pos.x + s.right.x * lat,
          s.pos.y + bankOff * frac + 0.04,
          s.pos.z + s.right.z * lat
        );
        colors.push(col.r, col.g, col.b);
        uvs.push(uLat, dist / 7);
      }

      if (i < segs) {
        const r0 = i * stride;
        const r1 = (i + 1) * stride;
        for (let c = 0; c < cols; c++) {
          // +Y upward winding so track top surface renders cleanly
          indices.push(r0 + c, r0 + c + 1, r1 + c, r0 + c + 1, r1 + c + 1, r1 + c);
        }
      }
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
    geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
    geom.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
    geom.setIndex(indices);
    geom.computeVertexNormals();

    const mat = new THREE.MeshStandardMaterial({
      map: makeTrackSurfaceTexture(),
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.04,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.receiveShadow = true;
    this.group.add(mesh);

    // Trackside red/white guide bollards spaced along the circuit
    const bollardGeo = new THREE.CylinderGeometry(0.11, 0.13, 0.72, 8);
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.5 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.5 });
    const totalBollards = 68;
    for (let i = 0; i < totalBollards; i++) {
      this.track.sampleAt((i / totalBollards) * this.track.length, s);
      for (const side of [-1, 1] as const) {
        const bx = s.pos.x + s.right.x * side * (s.halfWidth + 0.45);
        const bz = s.pos.z + s.right.z * side * (s.halfWidth + 0.45);
        const by = this.getTerrainHeight(bx, bz);
        const post = new THREE.Mesh(bollardGeo, i % 2 === 0 ? redMat : whiteMat);
        post.position.set(bx, by + 0.30, bz);
        post.castShadow = true;
        this.group.add(post);
      }
    }
  }

  private buildWoodBridge(): void {
    const wb = this.track.woodBridge;
    const steps = 20;
    const plankMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.78 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x4b3621, roughness: 0.85 });
    const s = this.tmpSample;

    for (let i = 0; i < steps; i++) {
      const dist = wb.sStart + ((i + 0.5) / steps) * (wb.sEnd - wb.sStart);
      this.track.sampleAt(dist, s);
      const cx = s.pos.x + s.right.x * wb.latCenter;
      const cz = s.pos.z + s.right.z * wb.latCenter;
      const cy = s.pos.y + 0.42;
      const yaw = Math.atan2(s.tangent.x, s.tangent.z);

      const segLen = (wb.sEnd - wb.sStart) / steps + 0.15;
      const plank = new THREE.Mesh(new THREE.BoxGeometry(wb.halfWidth * 2, 0.12, segLen), plankMat);
      plank.position.set(cx, cy, cz);
      plank.rotation.y = yaw;
      plank.castShadow = true;
      plank.receiveShadow = true;
      this.group.add(plank);

      if (i % 4 === 0) {
        for (const side of [-1, 1]) {
          const px = cx + s.right.x * side * (wb.halfWidth - 0.1);
          const pz = cz + s.right.z * side * (wb.halfWidth - 0.1);
          const groundY = this.getTerrainHeight(px, pz) - 0.45;
          const pilingH = Math.max(0.9, cy - groundY);
          const post = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.09, pilingH, 8), postMat);
          post.position.set(px, (cy + groundY) * 0.5, pz);
          this.group.add(post);
        }
      }
    }

    // Approach & Exit Ramps (4.5m sloped planks rising from ground to +0.44m)
    const rampLen = 4.5;
    const rampSteps = 4;
    for (const endDir of [-1, 1] as const) {
      for (let k = 0; k < rampSteps; k++) {
        const u = (k + 0.5) / rampSteps; // 0 -> 1 from outer end to deck
        const dist = endDir < 0 ? wb.sStart - (1 - u) * rampLen : wb.sEnd + (1 - u) * rampLen;
        this.track.sampleAt(dist, s);
        const rx = s.pos.x + s.right.x * wb.latCenter;
        const rz = s.pos.z + s.right.z * wb.latCenter;
        const ry = s.pos.y + u * 0.42;
        const yaw = Math.atan2(s.tangent.x, s.tangent.z);
        const plank = new THREE.Mesh(
          new THREE.BoxGeometry(wb.halfWidth * 2, 0.12, rampLen / rampSteps + 0.12),
          plankMat
        );
        plank.position.set(rx, ry, rz);
        plank.rotation.order = 'YXZ';
        plank.rotation.y = yaw;
        plank.rotation.x = endDir * 0.095;
        this.group.add(plank);
      }
    }
  }

  private buildStartBanner(): void {
    const s = this.track.sampleAt(0, this.tmpSample);
    const yaw = Math.atan2(s.tangent.x, s.tangent.z);
    const archGroup = new THREE.Group();
    archGroup.position.copy(s.pos);
    archGroup.rotation.y = yaw;

    const lx = s.pos.x - s.right.x * 5.8;
    const lz = s.pos.z - s.right.z * 5.8;
    const rx = s.pos.x + s.right.x * 5.8;
    const rz = s.pos.z + s.right.z * 5.8;
    const archBaseY = Math.min(this.getTerrainHeight(lx, lz), this.getTerrainHeight(rx, rz), s.pos.y) - 0.15;
    const baseOffY = archBaseY - s.pos.y;

    void loadPolyAsset(POLY_UTILITIES.startAndFinish)
      .then((tpl) => {
        const inst = instantiatePolyStatic(tpl, 0.76);
        inst.group.position.y = baseOffY;
        inst.group.rotation.y = Math.PI;
        archGroup.add(inst.group);
      })
      .catch(() => {});

    const bannerTex = makeStartBannerTex();
    const bannerMat = new THREE.MeshStandardMaterial({
      map: bannerTex,
      roughness: 0.75,
      metalness: 0.04,
    });
    const banner = new THREE.Mesh(new THREE.BoxGeometry(9.2, 1.15, 0.22), bannerMat);
    banner.position.set(0, baseOffY + 6.18, 0);
    archGroup.add(banner);

    // Checkered Start/Finish Line across the track
    const checkMat = new THREE.MeshStandardMaterial({
      map: makeCheckeredLineTexture(),
      roughness: 0.65,
    });
    const checkLine = new THREE.Mesh(new THREE.PlaneGeometry(9.0, 1.8), checkMat);
    checkLine.rotation.x = -Math.PI / 2;
    checkLine.position.set(0, 0.06, 0);
    archGroup.add(checkLine);

    this.group.add(archGroup);
  }

  private buildCurvedBarrierTape(): void {
    const postGeo = new THREE.CylinderGeometry(0.055, 0.065, 1.10, 6);
    const postMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.55 });
    const tapeGeo = new THREE.BoxGeometry(0.06, 0.12, 1);
    const tapeMat = new THREE.MeshStandardMaterial({ color: 0xe11d48, roughness: 0.5 });
    const s = this.tmpSample;

    for (const side of [-1, 1] as const) {
      const anchors: THREE.Vector3[] = [];
      for (let dist = -24; dist <= 44; dist += 4.0) {
        this.track.sampleAt(dist, s);
        const offset = s.halfWidth + 0.75;
        const px = s.pos.x + s.right.x * side * offset;
        const pz = s.pos.z + s.right.z * side * offset;
        const groundY = this.getTerrainHeight(px, pz);

        const post = new THREE.Mesh(postGeo, postMat);
        post.position.set(px, groundY + 0.40, pz);
        post.castShadow = true;
        this.group.add(post);

        anchors.push(new THREE.Vector3(px, groundY + 0.84, pz));
      }

      for (let i = 0; i < anchors.length - 1; i++) {
        const p0 = anchors[i];
        const p1 = anchors[i + 1];
        const len = p0.distanceTo(p1);
        const tape = new THREE.Mesh(tapeGeo, tapeMat);
        tape.position.copy(p0).add(p1).multiplyScalar(0.5);
        tape.scale.set(1, 1, len);
        tape.lookAt(p1);
        this.group.add(tape);
      }
    }
  }

  private isClearOfTrackAndBuildings(x: number, z: number, radius: number): boolean {
    for (const c of this.placedCircles) {
      if (Math.hypot(x - c.x, z - c.z) < radius + c.r) return false;
    }
    const s = this.tmpSample;
    for (let i = 0; i < 120; i++) {
      this.track.sampleAt((i / 120) * this.track.length, s);
      if (Math.hypot(x - s.pos.x, z - s.pos.z) < s.halfWidth + radius + 2.0) return false;
    }
    return true;
  }

  private async buildLandmarksAndScenery(): Promise<void> {
    const s = this.tmpSample;

    // 1. Rock Arch at Coral Arch Climb (spanning across track, legs embedded into slope)
    try {
      const archTpl = await loadPolyAsset(POLY_UTILITIES.rockArch);
      if (!this.disposed) {
        this.track.sampleAt(this.track.rockArchS, s);
        const lx = s.pos.x - s.right.x * 5.2;
        const lz = s.pos.z - s.right.z * 5.2;
        const rx = s.pos.x + s.right.x * 5.2;
        const rz = s.pos.z + s.right.z * 5.2;
        const archY = Math.min(this.getTerrainHeight(lx, lz), this.getTerrainHeight(rx, rz), s.pos.y) - 0.85;
        const { group } = instantiatePolyStatic(archTpl, 1.32);
        group.position.set(s.pos.x, archY, s.pos.z);
        group.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
        this.group.add(group);
        this.placedCircles.push({ x: s.pos.x, z: s.pos.z, r: 9.0 });
      }
    } catch {}

    // 2. Beach Photographer near Rock Arch
    this.track.sampleAt(this.track.photoS, s);
    const px = s.pos.x + s.right.x * (s.halfWidth + 2.2);
    const pz = s.pos.z + s.right.z * (s.halfWidth + 2.2);
    const py = this.getGroundedNpcY(px, pz);
    const photoGroup = new THREE.Group();
    photoGroup.position.set(px, py, pz);
    photoGroup.lookAt(s.pos.x, py, s.pos.z);
    attachPolyPhotographer(photoGroup, POLY_MOUNTAIN_CHARACTERS.camperMan3, 0.96);

    const flash = new THREE.Mesh(
      new THREE.SphereGeometry(0.32, 8, 8),
      new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.9 })
    );
    flash.position.set(0, 1.45, 0.55);
    flash.visible = false;
    photoGroup.add(flash);
    this.photoFlashMesh = flash;
    this.group.add(photoGroup);

    // 3. Road-facing Harbor & Coastal Village Buildings (all +Z facing track, grounded with slope plinths)
    const buildingSpecs: ReadonlyArray<{ path: string; sRatio: number; side: -1 | 1; offset: number; radius: number }> = [
      { path: POLY_BUILDINGS.ticketBooth, sRatio: 0.015, side: 1, offset: 9.5, radius: 4.5 },
      { path: POLY_BUILDINGS.reedMarketStall, sRatio: 0.04, side: 1, offset: 10.2, radius: 4.0 },
      { path: POLY_BUILDINGS.cottage, sRatio: 0.82, side: 1, offset: 13.8, radius: 7.5 },
      { path: POLY_BUILDINGS.capeCod, sRatio: 0.855, side: -1, offset: 14.2, radius: 8.0 },
      { path: POLY_BUILDINGS.reedMarketStall, sRatio: 0.88, side: 1, offset: 10.5, radius: 4.0 },
      { path: POLY_BUILDINGS.craftsman, sRatio: 0.905, side: 1, offset: 14.5, radius: 8.0 },
      { path: POLY_BUILDINGS.splitLevel, sRatio: 0.935, side: -1, offset: 14.8, radius: 8.5 },
    ];
    const plinthMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.9 });
    await Promise.all(
      buildingSpecs.map(async (b) => {
        try {
          const tpl = await loadPolyAsset(b.path);
          if (this.disposed) return;
          this.track.sampleAt(this.track.length * b.sRatio, s);
          const bx = s.pos.x + s.right.x * b.side * b.offset;
          const bz = s.pos.z + s.right.z * b.side * b.offset;
          if (!this.isClearOfTrackAndBuildings(bx, bz, b.radius * 0.45)) return;
          const centerY = this.getTerrainHeight(bx, bz);
          const minCornerY = this.getMinFootprintHeight(bx, bz, Math.min(4.8, b.radius * 0.6));
          const by = Math.min(centerY, minCornerY + 0.35) - 0.12;
          const yaw = Math.atan2(s.pos.x - bx, s.pos.z - bz);

          const { group } = instantiatePolyStatic(tpl, 1.0);
          group.position.set(bx, by, bz);
          group.rotation.y = yaw;
          this.group.add(group);

          if (centerY - minCornerY > 0.25) {
            const plinthTop = by + 0.25;
            const plinthBot = minCornerY - 0.6;
            const plinthH = Math.max(0.6, plinthTop - plinthBot);
            const plinth = new THREE.Mesh(
              new THREE.BoxGeometry(b.radius * 1.25, plinthH, b.radius * 1.05),
              plinthMat
            );
            plinth.position.set(bx, (plinthTop + plinthBot) * 0.5, bz);
            plinth.rotation.y = yaw;
            plinth.receiveShadow = true;
            this.group.add(plinth);
          }
          this.placedCircles.push({ x: bx, z: bz, r: b.radius + 1.5 });
        } catch {}
      })
    );

    // 4. Wind Socks in Crosswind Zones (embedded cleanly into slope)
    try {
      const wsTpl = await loadPolyAsset(POLY_UTILITIES.windSock);
      if (!this.disposed) {
        for (const r of [0.22, 0.34, 0.66, 0.74]) {
          this.track.sampleAt(this.track.length * r, s);
          const wx = s.pos.x + s.right.x * (s.halfWidth + 2.4);
          const wz = s.pos.z + s.right.z * (s.halfWidth + 2.4);
          const wy = this.getMinFootprintHeight(wx, wz, 0.9) - 0.12;
          const { group } = instantiatePolyStatic(wsTpl, 0.9);
          group.position.set(wx, wy, wz);
          const swivel = group.getObjectByName('swivel');
          this.group.add(group);
          this.windSocks.push({ group, swivel });
          this.placedCircles.push({ x: wx, z: wz, r: 2.0 });
        }
      }
    } catch {}

    // 5. Harbor Boats (moored + cruising)
    const boatSpecs: ReadonlyArray<{
      path: string;
      cx: number;
      cz: number;
      rx: number;
      rz: number;
      speed: number;
      phase: number;
    }> = [
      { path: POLY_WATERCRAFT.speedboat, cx: 190, cz: -40, rx: 85, rz: 65, speed: 0.22, phase: 0 },
      { path: POLY_WATERCRAFT.bananaBoat, cx: 230, cz: 50, rx: 60, rz: 45, speed: 0.18, phase: 2.1 },
      { path: POLY_WATERCRAFT.boat, cx: 35, cz: 130, rx: 0, rz: 0, speed: 0, phase: 0.5 },
    ];
    for (const bs of boatSpecs) {
      try {
        const tpl = await loadPolyAsset(bs.path);
        if (this.disposed) return;
        const { group } = instantiatePolyStatic(tpl, 1.0);
        group.position.set(bs.cx, -0.32, bs.cz);
        this.group.add(group);
        this.boats.push({ group, cx: bs.cx, cz: bs.cz, rx: bs.rx, rz: bs.rz, speed: bs.speed, phase: bs.phase });
      } catch {}
    }

    // 6. Circling Bush Plane over the Bay
    try {
      const planeTpl = await loadPolyAsset(POLY_VEHICLES.plane);
      if (!this.disposed) {
        const { group } = instantiatePolyStatic(planeTpl, 1.0);
        group.position.set(220, 75, 0);
        group.traverse((obj) => {
          if (/^prop_/i.test(obj.name)) this.planeProps.push(obj);
        });
        this.group.add(group);
        this.planeGroup = group;
      }
    } catch {}

    // 7. Crowded Start/Finish Spectators, Referee & Basking Crocodiles
    const npcSpecs: ReadonlyArray<{ path: string; clip: string; sPos: number; side: -1 | 1; offset: number }> = [
      // Start/Finish Harbor Pier Crowd (strictly outside barrier tape at offset >= 6.1m)
      { path: POLY_CHARACTERS.referee, clip: 'idle', sPos: 10, side: 1, offset: 6.2 },
      { path: POLY_CHARACTERS.deckhand, clip: 'wave', sPos: 16, side: 1, offset: 6.4 },
      { path: POLY_CHARACTERS.femaleTraveller, clip: 'dance', sPos: 22, side: 1, offset: 6.2 },
      { path: POLY_CHARACTERS.arcadeTeen, clip: 'wave', sPos: 28, side: 1, offset: 6.6 },
      { path: POLY_CHARACTERS.gymMember, clip: 'dance', sPos: 35, side: 1, offset: 6.3 },
      { path: POLY_MOUNTAIN_CHARACTERS.camperWoman1, clip: 'wave', sPos: 41, side: 1, offset: 6.5 },
      { path: POLY_CHARACTERS.studentF, clip: 'wave', sPos: 4, side: 1, offset: 6.4 },
      { path: POLY_CHARACTERS.maleTraveller, clip: 'talk', sPos: -4, side: 1, offset: 6.2 },
      { path: POLY_CHARACTERS.suburbanMom, clip: 'wave', sPos: -12, side: 1, offset: 6.5 },
      { path: POLY_CHARACTERS.jogger, clip: 'dance', sPos: 14, side: -1, offset: 6.2 },
      { path: POLY_CHARACTERS.maleTraveller, clip: 'wave', sPos: 20, side: -1, offset: 6.5 },
      { path: POLY_MOUNTAIN_CHARACTERS.camperWoman2, clip: 'wave', sPos: 26, side: -1, offset: 6.2 },
      { path: POLY_MOUNTAIN_CHARACTERS.camperMan1, clip: 'dance', sPos: 33, side: -1, offset: 6.4 },
      { path: POLY_MOUNTAIN_CHARACTERS.camperMan2, clip: 'wave', sPos: 40, side: -1, offset: 6.3 },
      { path: POLY_CHARACTERS.deckhand, clip: 'talk', sPos: 2, side: -1, offset: 6.3 },
      { path: POLY_CHARACTERS.femaleTraveller, clip: 'wave', sPos: -8, side: -1, offset: 6.4 },
      // Mid-course cheering fans
      { path: POLY_CHARACTERS.maleTraveller, clip: 'wave', sPos: this.track.length * 0.20, side: 1, offset: 6.8 },
      { path: POLY_MOUNTAIN_CHARACTERS.camperWoman1, clip: 'wave', sPos: this.track.length * 0.87, side: -1, offset: 6.5 },
    ];
    for (const ns of npcSpecs) {
      try {
        const tpl = await loadPolyAsset(ns.path);
        if (this.disposed) return;
        this.track.sampleAt(ns.sPos, s);
        const nx = s.pos.x + s.right.x * ns.side * ns.offset;
        const nz = s.pos.z + s.right.z * ns.side * ns.offset;
        const ny = this.getGroundedNpcY(nx, nz);
        const inst = instantiatePolyCharacter(tpl, ns.clip, 0.98, 1.0);
        inst.group.position.set(nx, ny, nz);
        inst.group.lookAt(s.pos.x, ny, s.pos.z);
        this.group.add(inst.group);
        this.animatedChars.push(inst);
      } catch {}
    }

    // Harbor Pit Props (bike-rack & street-bench) at Start/Finish
    for (const propSpec of [
      { path: POLY_UTILITIES.bikeRack, sPos: 24, side: -1 as const, offset: 8.2 },
      { path: POLY_UTILITIES.streetBench, sPos: 30, side: 1 as const, offset: 7.8 },
    ]) {
      try {
        const tpl = await loadPolyAsset(propSpec.path);
        if (this.disposed) return;
        this.track.sampleAt(propSpec.sPos, s);
        const px = s.pos.x + s.right.x * propSpec.side * propSpec.offset;
        const pz = s.pos.z + s.right.z * propSpec.side * propSpec.offset;
        const py = this.getMinFootprintHeight(px, pz, 1.0) - 0.04;
        const { group } = instantiatePolyStatic(tpl, 1.0);
        group.position.set(px, py, pz);
        group.rotation.y = Math.atan2(s.pos.x - px, s.pos.z - pz);
        this.group.add(group);
        this.placedCircles.push({ x: px, z: pz, r: 2.5 });
      } catch {}
    }

    try {
      const crocTpl = await loadPolyAsset(POLY_ANIMALS.crocodile);
      if (!this.disposed) {
        for (const c of this.track.crocodiles) {
          this.track.sampleAt(c.s, s);
          const cx = s.pos.x + s.right.x * c.lat;
          const cz = s.pos.z + s.right.z * c.lat;
          const cy = Math.max(-0.26, this.getTerrainHeight(cx, cz)) - 0.05;
          const { group } = instantiatePolyStatic(crocTpl, 1.2);
          group.position.set(cx, cy, cz);
          group.rotation.y = c.yaw;
          this.group.add(group);
        }
      }
    } catch {}

    // 8. Crossing Wildlife (dog, chicken, pig) — fixed-slot indexing
    for (let wi = 0; wi < this.track.wildlife.length; wi++) {
      const w = this.track.wildlife[wi];
      try {
        const path =
          w.kind === 'dog' ? POLY_ANIMALS.dog : w.kind === 'chicken' ? POLY_ANIMALS.chicken : POLY_ANIMALS.pig;
        const tpl = await loadPolyAsset(path);
        if (this.disposed) return;
        const { group } = instantiatePolyStatic(tpl, 1.05);
        this.group.add(group);
        this.wildlifeMeshes[wi] = { group, baseS: w.s };
      } catch {}
    }

    // 9. Driftwood Logs (dead-tree.glb)
    try {
      const logTpl = await loadPolyAsset(POLY_TREES.deadTree);
      if (!this.disposed) {
        for (const log of this.track.driftwoodLogs) {
          this.track.sampleAt(log.s, s);
          const lx = s.pos.x + s.right.x * log.lat;
          const lz = s.pos.z + s.right.z * log.lat;
          const ly = s.pos.y + Math.sin(s.bankAngle) * log.lat * 0.45 + 0.06;
          const pivot = new THREE.Group();
          pivot.position.set(lx, ly, lz);
          pivot.rotation.y = Math.atan2(s.tangent.x, s.tangent.z);
          pivot.rotation.z = Math.PI * 0.5;
          const { group } = instantiatePolyStatic(logTpl, 0.35);
          // dead-tree.glb has base pivot at Y=0..6.88; shift by half-length so mesh centers on log.lat
          group.position.y = -1.204;
          pivot.add(group);
          this.group.add(pivot);
        }
      }
    } catch {}

    // 10. Instanced Coconut Palms & Coastal Rocks (grounded to terrain height & zero overlap)
    const cocoTransforms: PolyInstanceTransform[] = [];
    const palmTransforms: PolyInstanceTransform[] = [];
    const rockTransforms: PolyInstanceTransform[] = [];
    for (let i = 0; i < 160; i++) {
      const dist = (i / 160) * this.track.length;
      this.track.sampleAt(dist, s);
      const side = i % 2 === 0 ? 1 : -1;
      const offset = s.halfWidth + 5.5 + ((i * 37) % 16);
      const tx = s.pos.x + s.right.x * side * offset;
      const tz = s.pos.z + s.right.z * side * offset;
      const ty = this.getTerrainHeight(tx, tz);
      if (ty < -0.05) continue;
      if (!this.isClearOfTrackAndBuildings(tx, tz, 3.2)) continue;

      const tSpec: PolyInstanceTransform = {
        x: tx,
        y: ty - 0.14,
        z: tz,
        rotY: ((i * 53) % 314) / 100,
        scale: 0.85 + ((i * 19) % 35) / 100,
      };
      if (i % 3 === 0) rockTransforms.push(tSpec);
      else if (i % 2 === 0) cocoTransforms.push(tSpec);
      else palmTransforms.push(tSpec);
      this.placedCircles.push({ x: tx, z: tz, r: 2.4 });
    }
    buildInstancedPolyModel(POLY_TREES.coconutPalm, cocoTransforms, this.group);
    buildInstancedPolyModel(POLY_TREES.palm, palmTransforms, this.group);
    buildInstancedPolyModel(POLY_UTILITIES.amberRock, rockTransforms, this.group);

    const dynamicExclude = new Set<THREE.Object3D>([this.skyDome]);
    if (this.photoFlashMesh) dynamicExclude.add(this.photoFlashMesh);
    if (this.planeGroup) dynamicExclude.add(this.planeGroup);
    for (const b of this.boats) dynamicExclude.add(b.group);
    for (const ws of this.windSocks) dynamicExclude.add(ws.group);
    for (const wm of this.wildlifeMeshes) if (wm) dynamicExclude.add(wm.group);
    for (const ch of this.animatedChars) dynamicExclude.add(ch.group);
    for (const child of this.group.children) {
      freezeStaticSubtree(child, dynamicExclude);
    }
  }

  public triggerPhotoFlash(): void {
    this.photoFlashTimer = 0.2;
    if (this.photoFlashMesh) this.photoFlashMesh.visible = true;
  }

  public setAtmosphereLevels(nightLevel: number, eveningLevel: number): void {
    const nl = THREE.MathUtils.clamp(nightLevel, 0, 1);
    const el = THREE.MathUtils.clamp(eveningLevel, 0, 1);
    this.oceanMat.uniforms.uNight.value = nl;
    this.oceanMat.uniforms.uEvening.value = el;
  }

  public setTimeOfDay(tod: TimeOfDay): void {
    this.setAtmosphereLevels(tod === 'malam' ? 1 : 0, tod === 'sore' ? 1 : 0);
  }

  public reset(): void {
    this.photoFlashTimer = 0;
    if (this.photoFlashMesh) this.photoFlashMesh.visible = false;
    for (const lg of this.track.driftwoodLogs) {
      lg.hitCooldown = 0;
      lg.clearCooldown = 0;
    }
    for (const w of this.track.wildlife) {
      w.hitCooldown = 0;
      w.dodgeCooldown = 0;
    }
  }

  public update(
    dt: number,
    elapsed: number,
    windDir: number,
    windSpeedKmh: number,
    viewX?: number,
    viewZ?: number,
    cullDist = 120
  ): void {
    this.oceanMat.uniforms.uTime.value = elapsed;
    if (this.photoFlashTimer > 0) {
      this.photoFlashTimer = Math.max(0, this.photoFlashTimer - dt);
      if (this.photoFlashTimer === 0 && this.photoFlashMesh) {
        this.photoFlashMesh.visible = false;
      }
    }

    const cullSq = cullDist * cullDist;
    const hasView = viewX !== undefined && viewZ !== undefined;
    for (const ch of this.animatedChars) {
      if (hasView) {
        const dx = ch.group.position.x - viewX!;
        const dz = ch.group.position.z - viewZ!;
        if (dx * dx + dz * dz > cullSq) continue;
      }
      ch.mixer.update(dt);
    }

    for (const ws of this.windSocks) {
      if (ws.swivel) {
        ws.swivel.rotation.y = (windDir > 0 ? 0.5 : -0.5) + Math.sin(elapsed * 4.5) * 0.12 * (windSpeedKmh / 25);
      }
    }

    for (const b of this.boats) {
      if (b.speed > 0) {
        const ang = elapsed * b.speed + b.phase;
        const bx = b.cx + Math.cos(ang) * b.rx;
        const bz = b.cz + Math.sin(ang) * b.rz;
        const nx = b.cx + Math.cos(ang + 0.05) * b.rx;
        const nz = b.cz + Math.sin(ang + 0.05) * b.rz;
        b.group.position.set(bx, -0.32 + Math.sin(elapsed * 2.2 + b.phase) * 0.06, bz);
        b.group.lookAt(nx, -0.32, nz);
      } else {
        b.group.position.y = -0.32 + Math.sin(elapsed * 1.8 + b.phase) * 0.05;
      }
    }

    if (this.planeGroup) {
      this.planePhase += dt * 0.18;
      const px = 220 + Math.cos(this.planePhase) * 210;
      const pz = 20 + Math.sin(this.planePhase) * 180;
      const nx = 220 + Math.cos(this.planePhase + 0.05) * 210;
      const nz = 20 + Math.sin(this.planePhase + 0.05) * 180;
      this.planeGroup.position.set(px, 72 + Math.sin(this.planePhase * 2) * 4, pz);
      this.planeGroup.lookAt(nx, this.planeGroup.position.y, nz);
      for (const prop of this.planeProps) {
        prop.rotation.z += dt * 28;
      }
    }

    const s = this.tmpSample;
    for (let i = 0; i < this.wildlifeMeshes.length; i++) {
      const w = this.track.wildlife[i];
      const wm = this.wildlifeMeshes[i];
      if (!w || !wm) continue;
      this.track.sampleAt(w.s, s);
      wm.group.position.set(
        s.pos.x + s.right.x * w.lat,
        s.pos.y + Math.sin(s.bankAngle) * w.lat * 0.45 + 0.05,
        s.pos.z + s.right.z * w.lat
      );
      const tx = wm.group.position.x + s.right.x * w.dir;
      const tz = wm.group.position.z + s.right.z * w.dir;
      wm.group.lookAt(tx, wm.group.position.y, tz);
    }
  }

  public dispose(): void {
    this.disposed = true;
  }
}
