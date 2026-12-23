import * as THREE from 'three';

let cachedWaterNoiseTex: THREE.Texture | null = null;
let cachedCartoonWaterTex: THREE.Texture | null = null;
let cachedFluffyCloudTex: THREE.CanvasTexture | null = null;
const waterTextureLoader = new THREE.TextureLoader();

function getWaterNoiseTexture(): THREE.Texture {
  if (cachedWaterNoiseTex) return cachedWaterNoiseTex;
  const tex = waterTextureLoader.load(
    './assets/images/texture/smooth_monochrome__perlin_noise_diff_1k.jpg'
  );
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.anisotropy = 16;
  cachedWaterNoiseTex = tex;
  return tex;
}

function getFluffyCloudTexture(): THREE.CanvasTexture {
  if (cachedFluffyCloudTex) return cachedFluffyCloudTex;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  const img = ctx.createImageData(size, size);
  const data = img.data;

  // Helper to paint soft toroidal puffs into a single channel buffer
  const paintPuffs = (
    buf: Float32Array,
    seedInit: number,
    clusters: number,
    lobesPerCluster: number,
    minR: number,
    maxR: number,
    strength: number,
    stretchX = 1.0,
    stretchY = 1.0,
    yBias = 0.0
  ): void => {
    let seed = seedInit;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let c = 0; c < clusters; c++) {
      const cx = rand() * size;
      const cy = rand() * size;
      for (let l = 0; l < lobesPerCluster; l++) {
        const ang = rand() * Math.PI * 2;
        const spread = (l === 0 ? 0.0 : 0.25 + rand() * 0.75) * maxR;
        const lx = cx + Math.cos(ang) * spread * stretchX;
        const ly = cy + Math.sin(ang) * spread * stretchY + yBias * maxR;
        const r = minR + rand() * (maxR - minR);
        const rx = r * stretchX;
        const ry = r * stretchY;
        const amp = strength * (0.65 + rand() * 0.35);

        const minPx = Math.floor(lx - rx);
        const maxPx = Math.ceil(lx + rx);
        const minPy = Math.floor(ly - ry);
        const maxPy = Math.ceil(ly + ry);

        for (let py = minPy; py <= maxPy; py++) {
          const dy = (py - ly) / ry;
          const dy2 = dy * dy;
          if (dy2 >= 1.0) continue;
          const wy = ((py % size) + size) % size;
          const rowOff = wy * size;
          for (let px = minPx; px <= maxPx; px++) {
            const dx = (px - lx) / rx;
            const d2 = dx * dx + dy2;
            if (d2 >= 1.0) continue;
            const falloff = 1.0 - d2;
            const v = falloff * falloff * amp;
            const wx = ((px % size) + size) % size;
            const idx = rowOff + wx;
            if (v > buf[idx]) {
              buf[idx] = Math.min(1.0, buf[idx] * 0.45 + v);
            } else {
              buf[idx] = Math.min(1.0, buf[idx] + v * 0.35);
            }
          }
        }
      }
    }
  };

  const rBuf = new Float32Array(size * size);
  const gBuf = new Float32Array(size * size);
  const bBuf = new Float32Array(size * size);

  // R: Fluffy cotton cumulus clusters (rounded lobes, zero swirl)
  paintPuffs(rBuf, 101, 22, 6, 28, 62, 0.72, 1.15, 0.85, 0.0);
  paintPuffs(rBuf, 202, 34, 4, 14, 30, 0.55, 1.0, 0.9, 0.0);

  // G: Upper billow core for crisp 3-tone cumulus volume
  paintPuffs(gBuf, 101, 22, 6, 24, 54, 0.76, 1.1, 0.8, -0.22);
  paintPuffs(gBuf, 303, 28, 3, 12, 24, 0.52, 1.0, 0.85, -0.15);

  // B: High-altitude soft wispy cirrus streaks
  paintPuffs(bBuf, 404, 18, 5, 14, 34, 0.48, 2.2, 0.38, 0.0);

  for (let i = 0; i < size * size; i++) {
    const p = i * 4;
    data[p] = Math.round(THREE.MathUtils.clamp(rBuf[i], 0, 1) * 255);
    data[p + 1] = Math.round(THREE.MathUtils.clamp(gBuf[i], 0, 1) * 255);
    data[p + 2] = Math.round(THREE.MathUtils.clamp(bBuf[i], 0, 1) * 255);
    data[p + 3] = 255;
  }

  ctx.putImageData(img, 0, 0);
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.anisotropy = 8;
  cachedFluffyCloudTex = tex;
  return tex;
}

export function createCitySkyMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.BackSide,
    depthWrite: false,
    uniforms: {
      uTime: { value: 0 },
      uZenith: { value: new THREE.Color('#2c74c2') },
      uMid: { value: new THREE.Color('#7ec4ea') },
      uHorizon: { value: new THREE.Color('#ffe1ad') },
      uSunColor: { value: new THREE.Color('#fff6d6') },
      uSunDir: { value: new THREE.Vector3(-0.58, 0.28, -0.76).normalize() },
      uCloudCover: { value: 0.20 },
      uNight: { value: 0.0 },
      uEvening: { value: 0.0 },
      uCloudNoise: { value: getFluffyCloudTexture() },
      uShaderQuality: WORLD_SHADER_UNIFORMS.uShaderQuality,
    },
    vertexShader: /* glsl */ `
      varying vec3 vDir;
      void main() {
        vDir = normalize(position);
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      uniform vec3 uZenith;
      uniform vec3 uMid;
      uniform vec3 uHorizon;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uCloudCover;
      uniform float uNight;
      uniform float uEvening;
      uniform float uShaderQuality;
      uniform sampler2D uCloudNoise;
      varying vec3 vDir;

      vec3 hash33(vec3 p) {
        p = vec3(
          dot(p, vec3(127.1, 311.7, 74.7)),
          dot(p, vec3(269.5, 183.3, 246.1)),
          dot(p, vec3(113.5, 271.9, 124.6))
        );
        return fract(sin(p) * 43758.5453123);
      }

      float sunRandom(in vec3 st) {
        return fract(sin(dot(st, vec3(12.9898, 78.233, 23.112))) * 12943.145);
      }

      float sunNoise(in vec3 pos, float time) {
        vec3 i_pos = floor(pos);
        vec3 f_pos = fract(pos);
        float i_time = floor(time * 0.2);
        float f_time = fract(time * 0.2);

        float aa = sunRandom(i_pos + i_time);
        float ab = sunRandom(i_pos + i_time + vec3(1.0, 0.0, 0.0));
        float ac = sunRandom(i_pos + i_time + vec3(0.0, 1.0, 0.0));
        float ad = sunRandom(i_pos + i_time + vec3(1.0, 1.0, 0.0));
        float ae = sunRandom(i_pos + i_time + vec3(0.0, 0.0, 1.0));
        float af = sunRandom(i_pos + i_time + vec3(1.0, 0.0, 1.0));
        float ag = sunRandom(i_pos + i_time + vec3(0.0, 1.0, 1.0));
        float ah = sunRandom(i_pos + i_time + vec3(1.0, 1.0, 1.0));

        float ba = sunRandom(i_pos + (i_time + 1.0));
        float bb = sunRandom(i_pos + (i_time + 1.0) + vec3(1.0, 0.0, 0.0));
        float bc = sunRandom(i_pos + (i_time + 1.0) + vec3(0.0, 1.0, 0.0));
        float bd = sunRandom(i_pos + (i_time + 1.0) + vec3(1.0, 1.0, 0.0));
        float be = sunRandom(i_pos + (i_time + 1.0) + vec3(0.0, 0.0, 1.0));
        float bf = sunRandom(i_pos + (i_time + 1.0) + vec3(1.0, 0.0, 1.0));
        float bg = sunRandom(i_pos + (i_time + 1.0) + vec3(0.0, 1.0, 1.0));
        float bh = sunRandom(i_pos + (i_time + 1.0) + vec3(1.0, 1.0, 1.0));

        vec3 t = smoothstep(0.0, 1.0, f_pos);
        float t_time = smoothstep(0.0, 1.0, f_time);

        return mix(
          mix(
            mix(mix(aa, ab, t.x), mix(ac, ad, t.x), t.y),
            mix(mix(ae, af, t.x), mix(ag, ah, t.x), t.y),
            t.z
          ),
          mix(
            mix(mix(ba, bb, t.x), mix(bc, bd, t.x), t.y),
            mix(mix(be, bf, t.x), mix(bg, bh, t.x), t.y),
            t.z
          ),
          t_time
        );
      }

      float sunFbm(in vec3 pos, in float sz, float time) {
        float v = 0.0;
        float a = 0.28;
        pos *= sz;
        vec3 angle = vec3(-0.001 * time, 0.0001 * time, 0.0004 * time);
        mat3 rotx = mat3(
          1.0, 0.0, 0.0,
          0.0, cos(angle.x), -sin(angle.x),
          0.0, sin(angle.x), cos(angle.x)
        );
        mat3 roty = mat3(
          cos(angle.y), 0.0, sin(angle.y),
          0.0, 1.0, 0.0,
          -sin(angle.y), 0.0, cos(angle.y)
        );
        mat3 rotz = mat3(
          cos(angle.z), -sin(angle.z), 0.0,
          sin(angle.z), cos(angle.z), 0.0,
          0.0, 0.0, 1.0
        );
        for (int i = 0; i < 4; ++i) {
          if (uShaderQuality < 1.5 && i >= 2) break;
          v += a * sunNoise(pos, time);
          pos = rotx * roty * rotz * pos * 2.0;
          a *= 0.72;
        }
        return v;
      }

      float starLayer(vec3 d, float scale, float threshold, float sizeBase, float time, out vec3 tint) {
        vec3 p = d * scale;
        vec3 id = floor(p);
        vec3 f = fract(p);
        vec3 rnd = hash33(id);
        tint = vec3(1.0);
        if (rnd.x < threshold) return 0.0;

        vec3 jitterPos = 0.16 + 0.68 * hash33(id + 17.3);
        float dist = length(f - jitterPos);
        float radius = sizeBase * (0.55 + 0.65 * rnd.y);
        float pt = smoothstep(radius, 0.0, dist);
        float twinkle = 0.62 + 0.38 * sin(time * (1.8 + rnd.z * 3.4) + rnd.y * 50.0);

        // Varied natural star colors (warm gold, pure white, cool blue-white)
        tint = rnd.z < 0.28
          ? vec3(1.0, 0.88, 0.68)
          : rnd.z > 0.72
            ? vec3(0.75, 0.88, 1.0)
            : vec3(0.97, 0.98, 1.0);
        return pt * twinkle * (0.55 + 0.65 * rnd.y);
      }

      void main() {
        vec3 dir = normalize(vDir);
        vec3 sunDirN = normalize(uSunDir);
        float h = clamp(dir.y, -0.15, 1.0);

        // 3-stop sky dome gradient
        vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.24, h));
        col = mix(col, uZenith, smoothstep(0.20, 0.86, h));

        // Atmospheric sunset / morning horizon scatter around sun azimuth
        float sunDot = max(dot(dir, sunDirN), 0.0);
        float horizonBand = 1.0 - smoothstep(0.0, 0.52, max(h, 0.0));
        float scatterAmt = (0.28 + uEvening * 0.52) * (1.0 - uNight * 0.9);
        col += mix(uSunColor, vec3(1.0, 0.54, 0.26), uEvening * 0.55) * pow(sunDot, 2.6) * horizonBand * scatterAmt;

        // Sangil Lee Realistic Sun: 3D fBm Plasma Surface + Inner/Outer Fresnel + pow(dot, 4) Glow
        float dayMask = 1.0 - smoothstep(0.05, 0.65, uNight);
        float sunAng = acos(clamp(sunDot, -1.0, 1.0));
        if (dayMask > 0.01 && sunAng < 0.16) {
          vec3 sunRef = abs(sunDirN.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
          vec3 sunRight = normalize(cross(sunRef, sunDirN));
          vec3 sunUp = cross(sunDirN, sunRight);
          vec2 p = vec2(dot(dir, sunRight), dot(dir, sunUp));

          float sunRadius = 0.034;
          float glowRadius = 0.14;
          float rGlow = length(p) / glowRadius;
          if (rGlow < 1.0) {
            float glowDot = sqrt(max(0.0, 1.0 - rGlow * rGlow));
            float glowIntensity = pow(glowDot, 4.0);
            vec3 glowCol = mix(vec3(1.0, 0.74, 0.26), vec3(1.0, 0.42, 0.12), uEvening);
            col += glowCol * glowIntensity * 1.15 * dayMask;
          }
          col += mix(uSunColor, vec3(1.0, 0.56, 0.24), uEvening * 0.65) * exp(-sunAng * 5.2) * 0.22 * dayMask;

          float r = length(p) / sunRadius;
          if (r < 1.0) {
            if (uShaderQuality < 0.5) {
              float coreFast = smoothstep(1.0, 0.35, r);
              vec3 fastLimb = mix(vec3(1.0, 0.65, 0.18), vec3(1.0, 0.36, 0.08), uEvening);
              vec3 fastCore = mix(vec3(1.0, 0.96, 0.86), vec3(1.0, 0.72, 0.34), uEvening * 0.75);
              col = mix(col, mix(fastLimb, fastCore, coreFast) * 1.4, smoothstep(1.0, 0.86, r) * dayMask);
            } else {
              float nz = sqrt(max(0.0, 1.0 - r * r));
              vec3 st = vec3(p / sunRadius, nz);

              vec3 q;
              q.x = sunFbm(st, 4.4, uTime);
              q.y = sunFbm(st + vec3(1.2, 3.2, 1.52), 4.4, uTime);
              q.z = sunFbm(st + vec3(0.02, 0.12, 0.152), 4.4, uTime);
              float n = sunFbm(st + q + vec3(1.82, 1.32, 1.09), 4.4, uTime);

              vec3 surfCol = mix(vec3(1.0, 0.4, 0.0), vec3(1.0, 1.0, 1.0), clamp(n * n * 1.35, 0.0, 1.0));
              surfCol = mix(surfCol, vec3(1.0, 0.0, 0.0), clamp(q.x * 0.65, 0.0, 0.65));
              surfCol *= 1.55;

              float fresnelInner = pow(clamp(0.2 + 0.7 * nz, 0.0, 1.0), 5.0);
              float fresnelOuter = pow(clamp(1.0 - nz, 0.0, 1.0), 2.0);
              vec3 fresnelCol = mix(vec3(1.0, 0.66, 0.16), vec3(1.0, 0.36, 0.06), uEvening) *
                (fresnelInner + fresnelOuter) * 0.85;

              float discMask = smoothstep(1.0, 0.88, r);
              col = mix(col, surfCol + fresnelCol, discMask * dayMask);
            }
          }
        } else if (dayMask > 0.01) {
          col += mix(uSunColor, vec3(1.0, 0.56, 0.24), uEvening * 0.65) * exp(-sunAng * 5.2) * 0.22 * dayMask;
        }

        // Night sky elements: Milky Way (Bima Sakti), Organic Stars, Crescent Moon, Shooting Star
        vec3 starAccum = vec3(0.0);
        if (uNight > 0.12) {
          float nightFade = smoothstep(0.12, 0.55, uNight);

          // 1. Crescent Moon along sunDirN
          vec3 moonRef = abs(sunDirN.y) < 0.92 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0);
          vec3 moonRight = normalize(cross(moonRef, sunDirN));
          vec3 moonUp = cross(sunDirN, moonRight);
          if (sunDot > 0.94) {
            vec2 m = vec2(dot(dir, moonRight), dot(dir, moonUp));
            float outerMoon = smoothstep(0.036, 0.031, length(m));
            float cutMoon = smoothstep(0.030, 0.025, length(m - vec2(0.014, 0.010)));
            float crescent = clamp(outerMoon - cutMoon, 0.0, 1.0);
            float earthshine = outerMoon * 0.08;
            col += vec3(0.94, 0.96, 1.0) * (crescent * 1.25 + earthshine) * nightFade;
          }
          col += vec3(0.55, 0.72, 0.98) * pow(sunDot, 16.0) * 0.24 * nightFade;

          if (dir.y > 0.02) {
            float skyFade = smoothstep(0.02, 0.26, dir.y) * nightFade;

            // 2. Subtle Milky Way / Nebula band across the night dome (HIGH only)
            if (uShaderQuality >= 1.5) {
              float mwBand = exp(-pow(dot(dir, normalize(vec3(0.45, 0.58, -0.68))) * 3.6, 2.0));
              vec2 mwTex = texture2D(uCloudNoise, dir.xz / (dir.y + 0.45) * 0.28 + vec2(0.22, 0.14)).rb;
              float mwDensity = mwBand * (0.45 + 0.55 * mwTex.x) * (0.75 + 0.25 * mwTex.y);
              vec3 mwCol = mix(vec3(0.14, 0.22, 0.46), vec3(0.32, 0.26, 0.52), mwTex.y);
              col += mwCol * mwDensity * 0.52 * skyFade;
            }

            // 3. Non-grid 3D jittered star layers (Layer 2 enabled on MID & HIGH)
            vec3 tint1;
            float s1 = starLayer(dir, 38.0, 0.86, 0.095, uTime, tint1);
            float s2 = 0.0;
            vec3 tint2 = vec3(1.0);
            if (uShaderQuality >= 0.5) {
              vec3 dirRot = vec3(
                dir.x * 0.82 - dir.z * 0.57,
                dir.y * 0.94 + dir.x * 0.34,
                dir.z * 0.82 + dir.x * 0.57
              );
              s2 = starLayer(dirRot, 84.0, 0.78, 0.085, uTime * 1.3 + 4.0, tint2);
            }
            starAccum = (tint1 * s1 * 1.1 + tint2 * s2 * 0.62) * skyFade;

            // 4. Periodic Shooting Star (HIGH only)
            float cyc = mod(uTime, 10.5);
            if (uShaderQuality >= 1.5 && cyc < 0.65 && dir.y > 0.18) {
              float tProg = cyc / 0.65;
              float slot = floor(uTime / 10.5);
              vec3 rndSlot = hash33(vec3(slot, slot * 1.7, 3.1));
              vec2 meteorStart = vec2((rndSlot.x - 0.5) * 1.1, 0.32 + rndSlot.y * 0.35);
              vec2 meteorDir = normalize(vec2(rndSlot.z > 0.5 ? 0.85 : -0.85, -0.45));
              vec2 skyProj = dir.xz / (dir.y + 0.55);
              vec2 head = meteorStart + meteorDir * (tProg * 0.75);
              vec2 rel = skyProj - head;
              float along = dot(rel, -meteorDir);
              float perp = abs(dot(rel, vec2(-meteorDir.y, meteorDir.x)));
              if (along > 0.0 && along < 0.24) {
                float tail = (1.0 - along / 0.24) * sin(tProg * 3.14159);
                float streak = smoothstep(0.0055, 0.0005, perp) * tail;
                starAccum += vec3(0.92, 0.96, 1.0) * streak * 1.8 * nightFade;
              }
            }
          }
        }

        // Fluffy Cartoon Cumulus + High Cirrus Clouds
        float cloudAlpha = 0.0;
        if (dir.y > 0.018) {
          vec2 cUv = dir.xz / (dir.y + 0.28) * 0.24 + vec2(uTime * 0.0026, uTime * 0.0011);

          // High wispy cirrus (MID & HIGH)
          if (uShaderQuality >= 0.5) {
            float cirrusN = texture2D(uCloudNoise, cUv * 0.85 + vec2(uTime * 0.0014, 0.0)).b;
            float cirrusAmt = cirrusN * smoothstep(0.02, 0.25, dir.y) * 0.28 * (1.0 - uNight * 0.82);
            col = mix(col, mix(vec3(0.96, 0.98, 1.0), uSunColor, 0.35), cirrusAmt);
          }

          // Layered puffy cumulus (LOW = 1 tap, MID/HIGH = 2 taps + directional self-shadow)
          vec4 c1 = texture2D(uCloudNoise, cUv);
          float density = c1.r;
          float coreVol = c1.g;
          float lit = clamp(coreVol * 0.65 + 0.35, 0.0, 1.0);
          if (uShaderQuality >= 0.5) {
            vec4 c2 = texture2D(uCloudNoise, cUv * 2.05 + vec2(0.37, 0.19));
            density = c1.r * 0.68 + c2.r * 0.32;
            coreVol = c1.g * 0.65 + c2.g * 0.35;
            vec2 sunStep = normalize(sunDirN.xz + vec2(0.001)) * 0.032;
            float sSample = texture2D(uCloudNoise, cUv + sunStep).r * 0.68 +
                            texture2D(uCloudNoise, (cUv + sunStep) * 2.05 + vec2(0.37, 0.19)).r * 0.32;
            lit = clamp((density - sSample) * 3.0 + coreVol * 0.55 + 0.28, 0.0, 1.0);
          }

          // Pagi (0.20) = few light clouds, Siang/Sore (0.62..0.66) = rich cumulus, Malam (0.12) = sparse
          float thresh = mix(0.68, 0.28, clamp(uCloudCover, 0.0, 1.0));
          float shape = smoothstep(thresh, thresh + 0.095, density);

          // Cloud color palettes: Day -> Sunset Glow (Sore) -> Night
          vec3 dayShadow = vec3(0.60, 0.74, 0.91);
          vec3 dayMid = mix(vec3(0.96, 0.98, 1.0), uSunColor, 0.18);
          vec3 dayTop = vec3(1.0, 0.995, 0.97);

          vec3 eveShadow = vec3(0.42, 0.28, 0.44);
          vec3 eveMid = vec3(0.99, 0.60, 0.39);
          vec3 eveTop = vec3(1.0, 0.85, 0.50);

          vec3 cShadow = mix(dayShadow, eveShadow, uEvening);
          vec3 cMid = mix(dayMid, eveMid, uEvening);
          vec3 cTop = mix(dayTop, eveTop, uEvening);

          cShadow = mix(cShadow, vec3(0.06, 0.10, 0.19), uNight);
          cMid = mix(cMid, vec3(0.11, 0.17, 0.29), uNight);
          cTop = mix(cTop, vec3(0.20, 0.28, 0.44), uNight);

          vec3 cloudCol = mix(cShadow, cMid, smoothstep(0.28, 0.46, lit));
          cloudCol = mix(cloudCol, cTop, smoothstep(0.62, 0.80, lit));

          // Sunset warm rim glow & silver-lining pouring through clouds
          float sunRim = pow(sunDot, 3.0) * (0.28 + uEvening * 0.68) * (1.0 - uNight * 0.75);
          cloudCol += mix(uSunColor, vec3(1.0, 0.72, 0.34), uEvening) * sunRim;

          float horizonFade = smoothstep(0.018, 0.19, dir.y);
          cloudAlpha = shape * horizonFade * clamp(0.40 + uCloudCover * 0.58, 0.0, 0.95);
          col = mix(col, cloudCol, cloudAlpha);
        }

        // Stars shine naturally between clouds, occluded behind thick clouds
        col += starAccum * (1.0 - cloudAlpha * 0.92);

        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function createRoadMaterial(trackLength: number): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uTrackLength: { value: trackLength },
      uSunColor: { value: new THREE.Color('#fff4d6') },
      uSunDir: { value: new THREE.Vector3(-0.58, 0.28, -0.76).normalize() },
      uWetness: { value: 0.0 },
      uNight: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vWorldPos;
      void main() {
        vUv = uv;
        vNormal = normalize(normalMatrix * normal);
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorldPos = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp;
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTrackLength;
      uniform vec3 uSunColor;
      uniform vec3 uSunDir;
      uniform float uWetness;
      uniform float uNight;
      varying vec2 vUv;
      varying vec3 vNormal;
      varying vec3 vWorldPos;

      float hash21(vec2 p) {
        p = fract(p * vec2(234.34, 435.345));
        p += dot(p, p + 34.23);
        return fract(p.x * p.y);
      }

      void main() {
        float distMeters = vUv.y;
        float x = vUv.x; // 0..1 across 18m width (0 = left, 1 = right)

        // Sunlit Indonesian asphalt (darkens slightly when wet)
        float grain = hash21(floor(vec2(x * 160.0, distMeters * 9.0)));
        vec3 asphalt = vec3(0.15, 0.17, 0.20) + (grain - 0.5) * 0.022;
        asphalt *= mix(1.0, 0.62, uWetness * 0.72);

        // Dedicated Green Bike Lane (Jalur Sepeda) on left side (0.03..0.24)
        float inBikeLane = step(0.03, x) * step(x, 0.24);
        vec3 bikeGreen = vec3(0.10, 0.52, 0.28) + (grain - 0.5) * 0.016;
        vec3 col = mix(asphalt, bikeGreen, inBikeLane * 0.94);

        // Crisp white edge & bike-lane separator lines
        float leftEdge = smoothstep(0.010, 0.003, abs(x - 0.03));
        float rightEdge = smoothstep(0.012, 0.004, abs(x - 0.965));
        float bikeBorder = smoothstep(0.014, 0.005, abs(x - 0.24));
        col = mix(col, vec3(0.95, 0.97, 0.99), clamp(leftEdge + rightEdge + bikeBorder, 0.0, 1.0));

        // Checkered Start/Finish line near s = 0
        float sWrap = min(distMeters, uTrackLength - distMeters);
        if (sWrap < 3.6) {
          float cx = floor(x * 18.0);
          float cz = floor(distMeters * 1.4);
          float checker = mod(cx + cz, 2.0);
          col = mix(vec3(0.12, 0.14, 0.18), vec3(0.97, 0.98, 1.0), checker);
        }

        // Morning sunlight sheen & wet-asphalt reflection
        vec3 N = normalize(vNormal);
        vec3 V = normalize(cameraPosition - vWorldPos);
        float fres = pow(1.0 - max(dot(N, V), 0.0), 3.6);
        col += uSunColor * fres * (0.1 + uWetness * 0.34);
        if (uWetness > 0.01) {
          float puddle = smoothstep(0.45, 0.85, hash21(floor(vec2(x * 18.0, distMeters * 0.45))));
          vec3 R = reflect(-V, N);
          float spec = pow(max(dot(R, normalize(uSunDir)), 0.0), 24.0);
          col += uSunColor * spec * (0.28 + puddle * 0.35) * uWetness;
          col = mix(col, vec3(0.55, 0.64, 0.74), puddle * fres * 0.35 * uWetness);
        }

        col *= mix(vec3(1.0), vec3(0.36, 0.42, 0.54), uNight);
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function createSidewalkMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide,
    uniforms: {
      uSunColor: { value: new THREE.Color('#fff4d6') },
      uNight: { value: 0.0 },
      uEvening: { value: 0.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform vec3 uSunColor;
      uniform float uNight;
      uniform float uEvening;
      varying vec2 vUv;

      void main() {
        float x = vUv.x; // 0 = inner road curb, 1 = outer edge (4m wide)
        float s = vUv.y; // meters along track

        // Solid stone mortar base (topped with 3D paving-tile.glb)
        vec3 paving = vec3(0.70, 0.67, 0.62);

        // Guiding Block Kuning (Yellow tactile strip at x: 0.24..0.34)
        float inGuide = step(0.24, x) * step(x, 0.34);
        float guideDots = 0.88 + 0.12 * sin(s * 24.0);
        paving = mix(paving, vec3(0.88, 0.69, 0.18) * guideDots, inGuide);

        // Kanstin Hitam-Putih on inner curb edge (x < 0.12)
        if (x < 0.12) {
          float stripe = step(0.5, fract(s * 0.42));
          paving = mix(vec3(0.14, 0.16, 0.20), vec3(0.94, 0.95, 0.97), stripe);
        }

        vec3 col = paving * mix(vec3(1.0), uSunColor, 0.12);
        vec3 lightTint = mix(vec3(1.0), vec3(0.86, 0.72, 0.60), uEvening);
        lightTint = mix(lightTint, vec3(0.24, 0.30, 0.42), uNight);
        col *= lightTint;
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
}

export function createBoostPadMaterial(): THREE.ShaderMaterial {
  return new THREE.ShaderMaterial({
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    uniforms: {
      uTime: { value: 0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform float uTime;
      varying vec2 vUv;

      void main() {
        float x = abs(vUv.x - 0.5) * 2.0;
        float chev = fract(vUv.y * 3.0 - uTime * 2.8 - x * 0.65);
        float bar = smoothstep(0.55, 0.85, chev) * (1.0 - smoothstep(0.85, 0.98, chev));
        float border = smoothstep(0.82, 0.98, x);
        float fade = smoothstep(0.0, 0.15, vUv.y) * smoothstep(1.0, 0.82, vUv.y);
        float alpha = (bar * 0.88 + border * 0.45 + 0.15) * fade;
        vec3 col = mix(vec3(0.83, 1.0, 0.23), vec3(0.3, 0.92, 1.0), border * 0.5);
        gl_FragColor = vec4(col * 1.2, alpha);
      }
    `,
  });
}

let cachedPainterlyGrassTex: THREE.CanvasTexture | null = null;
let cachedGrassTuftTex: THREE.CanvasTexture | null = null;

export function getPainterlyGrassTexture(): THREE.CanvasTexture {
  if (cachedPainterlyGrassTex) return cachedPainterlyGrassTex;
  const size = 512;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;

  // Rich sunlit meadow base
  ctx.fillStyle = '#5b9a43';
  ctx.fillRect(0, 0, size, size);

  let seed = 1337;
  const rand = (): number => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };

  // Seamless toroidal soft patches (sunlit warm & cool shaded pockets)
  const drawWrappedDisc = (x: number, y: number, r: number, color: string, alpha: number): void => {
    ctx.globalAlpha = alpha;
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const cx = x + ox * size;
        const cy = y + oy * size;
        const grad = ctx.createRadialGradient(cx, cy, r * 0.1, cx, cy, r);
        grad.addColorStop(0, color);
        grad.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = grad;
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  };

  for (let i = 0; i < 34; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const r = 46 + rand() * 88;
    const warm = rand() > 0.44;
    const col = warm
      ? rand() > 0.5
        ? '#7fc050'
        : '#8ccc58'
      : rand() > 0.5
        ? '#3b7837'
        : '#46843f';
    drawWrappedDisc(x, y, r, col, 0.24 + rand() * 0.2);
  }

  // Fine painterly grass blade strokes (wrapped for seamless tiling)
  ctx.lineCap = 'round';
  for (let i = 0; i < 900; i++) {
    const x = rand() * size;
    const y = rand() * size;
    const len = 6 + rand() * 11;
    const tilt = (rand() - 0.5) * 4.5;
    const pick = rand();
    ctx.strokeStyle =
      pick > 0.65
        ? '#97d45c'
        : pick > 0.32
          ? '#6fb04a'
          : '#386f34';
    ctx.globalAlpha = 0.28 + rand() * 0.32;
    ctx.lineWidth = 1.2 + rand() * 1.4;
    for (let ox = -1; ox <= 1; ox++) {
      for (let oy = -1; oy <= 1; oy++) {
        const sx = x + ox * size;
        const sy = y + oy * size;
        if (sx < -20 || sx > size + 20 || sy < -20 || sy > size + 20) continue;
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(sx + tilt, sy - len);
        ctx.stroke();
      }
    }
  }

  // Subtle sunlit clover / dry straw specks
  ctx.globalAlpha = 0.32;
  for (let i = 0; i < 120; i++) {
    const x = rand() * size;
    const y = rand() * size;
    ctx.fillStyle = rand() > 0.3 ? '#b7e268' : '#d6df7e';
    ctx.beginPath();
    ctx.arc(x, y, 1.0 + rand() * 1.6, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 4;
  cachedPainterlyGrassTex = tex;
  return tex;
}

export function getGrassTuftTexture(): THREE.CanvasTexture {
  if (cachedGrassTuftTex) return cachedGrassTuftTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const blades = [
    { x: 22, tipX: 8, h: 68, w: 9 },
    { x: 36, tipX: 24, h: 92, w: 10 },
    { x: 50, tipX: 46, h: 108, w: 11 },
    { x: 64, tipX: 66, h: 116, w: 12 },
    { x: 78, tipX: 84, h: 104, w: 11 },
    { x: 92, tipX: 104, h: 88, w: 10 },
    { x: 106, tipX: 120, h: 64, w: 9 },
  ];

  for (const b of blades) {
    const grad = ctx.createLinearGradient(b.x, size, b.tipX, size - b.h);
    grad.addColorStop(0, '#3a6f30');
    grad.addColorStop(0.55, '#68ad44');
    grad.addColorStop(1, '#9cd45b');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(b.x - b.w * 0.5, size);
    ctx.quadraticCurveTo(b.x + (b.tipX - b.x) * 0.35, size - b.h * 0.55, b.tipX, size - b.h);
    ctx.quadraticCurveTo(b.x + (b.tipX - b.x) * 0.5 + b.w * 0.3, size - b.h * 0.45, b.x + b.w * 0.5, size);
    ctx.closePath();
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedGrassTuftTex = tex;
  return tex;
}

export function createProceduralSkyEnvMap(renderer: THREE.WebGLRenderer): THREE.Texture {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;

  const grad = ctx.createLinearGradient(0, 0, 0, 128);
  grad.addColorStop(0, '#4a9be8');
  grad.addColorStop(0.36, '#b4e0ff');
  grad.addColorStop(0.5, '#fff0cc');
  grad.addColorStop(0.56, '#628354');
  grad.addColorStop(1, '#3a5436');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 128);

  const sunGlow = ctx.createRadialGradient(84, 52, 2, 84, 52, 34);
  sunGlow.addColorStop(0, 'rgba(255, 248, 224, 0.95)');
  sunGlow.addColorStop(0.4, 'rgba(255, 232, 182, 0.42)');
  sunGlow.addColorStop(1, 'rgba(255, 232, 182, 0)');
  ctx.fillStyle = sunGlow;
  ctx.fillRect(40, 10, 90, 90);

  const equirect = new THREE.CanvasTexture(canvas);
  equirect.colorSpace = THREE.SRGBColorSpace;
  equirect.mapping = THREE.EquirectangularReflectionMapping;

  const envScene = new THREE.Scene();
  const sphereGeo = new THREE.SphereGeometry(10, 24, 16);
  const sphereMat = new THREE.MeshBasicMaterial({ map: equirect, side: THREE.BackSide });
  envScene.add(new THREE.Mesh(sphereGeo, sphereMat));

  const pmrem = new THREE.PMREMGenerator(renderer);
  const rt = pmrem.fromScene(envScene, 0.04);

  sphereGeo.dispose();
  sphereMat.dispose();
  equirect.dispose();
  pmrem.dispose();

  return rt.texture;
}

function getCartoonWaterTexture(): THREE.Texture {
  if (cachedCartoonWaterTex) return cachedCartoonWaterTex;
  const tex = waterTextureLoader.load('./assets/images/texture/water-tex-cartoon.jpg');
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(1, 1);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 16;
  cachedCartoonWaterTex = tex;
  return tex;
}

export interface CartoonWaterOptions {
  uvScale?: number;
  waterColor?: THREE.ColorRepresentation;
  waterAmt?: number;
  waterScale?: [number, number];
  waterSpeed?: [number, number];
  displacementScale?: [number, number];
  displacementSpeed?: [number, number];
  displacementHeight?: number;
  specularScale?: number;
  specularSpeed?: [number, number];
  specularBrightness?: number;
  specularMax?: number;
  specularPop?: number;
  foamMode?: 'none' | 'uv_y' | 'uv_x' | 'radial';
  foamWidth?: number;
  foamStrength?: number;
  side?: THREE.Side;
}

export function createCartoonWaterMaterial(opts: CartoonWaterOptions = {}): THREE.ShaderMaterial {
  const noiseTex = getWaterNoiseTexture();
  const waterTex = getCartoonWaterTexture();
  const foamModeInt =
    opts.foamMode === 'uv_y'
      ? 1
      : opts.foamMode === 'uv_x'
        ? 2
        : opts.foamMode === 'radial'
          ? 3
          : 0;

  return new THREE.ShaderMaterial({
    fog: true,
    side: opts.side ?? THREE.FrontSide,
    uniforms: {
      ...THREE.UniformsLib.fog,
      uTime: { value: 0 },
      uUvScale: { value: opts.uvScale ?? 0.032 },
      uNight: { value: 0 },
      uEvening: { value: 0 },
      uWaterImage: { value: waterTex },
      uDisplacement: { value: noiseTex },
      uSpecularMap: { value: noiseTex },
      uWaterColor: { value: new THREE.Color(opts.waterColor ?? 0x00aaff) },
      uWaterAmt: { value: opts.waterAmt ?? 0.469 },
      uWaterScale: { value: new THREE.Vector2(...(opts.waterScale ?? [2, 2])) },
      uWaterSpeed: { value: new THREE.Vector2(...(opts.waterSpeed ?? [-0.1662, -0.1702])) },
      uWaterDisplacementScale: { value: new THREE.Vector2(...(opts.displacementScale ?? [1, 1])) },
      uDisplacementSpeed: { value: new THREE.Vector2(...(opts.displacementSpeed ?? [-0.0708, 0.0683])) },
      uDisplacementHeight: { value: opts.displacementHeight ?? 0.21 },
      uSpecularScale: { value: opts.specularScale ?? 0.706 },
      uSpecularSpeed: { value: new THREE.Vector2(...(opts.specularSpeed ?? [0.0375, 0.0467])) },
      uSpecularBrightness: { value: opts.specularBrightness ?? 2.0 },
      uSpecularMax: { value: opts.specularMax ?? 0.303 },
      uSpecularPop: { value: opts.specularPop ?? 0.782 },
      uFoamMode: { value: foamModeInt },
      uFoamWidth: { value: opts.foamWidth ?? 0.065 },
      uFoamStrength: { value: opts.foamStrength ?? 0.85 },
      uShaderQuality: WORLD_SHADER_UNIFORMS.uShaderQuality,
    },
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      uniform float uUvScale;
      varying vec2 vWaterUv;
      varying vec2 vLocalUv;
      void main() {
        vec4 worldPos = modelMatrix * vec4(position, 1.0);
        vWaterUv = worldPos.xz * uUvScale;
        vLocalUv = uv;
        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }
    `,
    fragmentShader: /* glsl */ `
      #include <fog_pars_fragment>
      uniform float uTime;
      uniform float uNight;
      uniform float uEvening;
      uniform float uWaterAmt;
      uniform float uDisplacementHeight;
      uniform float uSpecularScale;
      uniform float uSpecularBrightness;
      uniform float uSpecularPop;
      uniform float uSpecularMax;
      uniform float uFoamMode;
      uniform float uFoamWidth;
      uniform float uFoamStrength;
      uniform float uShaderQuality;
      uniform sampler2D uWaterImage;
      uniform sampler2D uDisplacement;
      uniform sampler2D uSpecularMap;
      uniform vec2 uWaterScale;
      uniform vec2 uWaterSpeed;
      uniform vec2 uDisplacementSpeed;
      uniform vec2 uWaterDisplacementScale;
      uniform vec2 uSpecularSpeed;
      uniform vec3 uWaterColor;
      varying vec2 vWaterUv;
      varying vec2 vLocalUv;

      void main() {
        vec4 disp = texture2D(
          uDisplacement,
          vWaterUv * uWaterDisplacementScale + uTime * uDisplacementSpeed
        );
        vec2 warpedUv =
          (vWaterUv * uWaterScale + (length(disp.rgb) / 1.732) * uDisplacementHeight) +
          uTime * uWaterSpeed;

        vec3 baseWater = mix(texture2D(uWaterImage, warpedUv).rgb, uWaterColor, uWaterAmt);

        vec3 specular = vec3(0.0);
        float specNoiseDarken = 0.0;
        if (uShaderQuality >= 0.5) {
          vec3 specBase =
            texture2D(uSpecularMap, vWaterUv * uSpecularScale + uTime * uSpecularSpeed).rgb *
            texture2D(uSpecularMap, vWaterUv * uSpecularScale - uTime * uSpecularSpeed).rgb;

          specular = specBase;
          float specLen = length(specBase);
          if (specLen > uSpecularMax && specLen < uSpecularPop) {
            specular *= 0.0;
          }

          specNoiseDarken =
            (length(texture2D(uSpecularMap, vWaterUv * 0.25 - uTime * uSpecularSpeed * 0.5).rgb) / 1.732) *
            3.0 - 1.0;
          specNoiseDarken = clamp(specNoiseDarken, 0.0, 1.0);
          specular *= uSpecularBrightness * specNoiseDarken;
        }

        // Shoreline foam & shallow-to-deep depth tint (MID & HIGH)
        float foamMask = 0.0;
        float shallowMask = 0.0;
        if (uShaderQuality >= 0.5) {
          if (uFoamMode > 0.5) {
            float edgeDist = 1.0;
            if (uFoamMode < 1.5) {
              edgeDist = min(vLocalUv.y, 1.0 - vLocalUv.y);
            } else if (uFoamMode < 2.5) {
              edgeDist = min(vLocalUv.x, 1.0 - vLocalUv.x);
            } else {
              edgeDist = clamp(0.5 - length(vLocalUv - 0.5), 0.0, 0.5);
            }
            if (uShaderQuality >= 1.5) {
              shallowMask = 1.0 - smoothstep(0.0, uFoamWidth * 2.4, edgeDist);
            }
            float ripple = sin(edgeDist * 70.0 - uTime * 3.0 + disp.r * 5.2) * 0.5 + 0.5;
            float bandOuter = 1.0 - smoothstep(0.0, uFoamWidth * 0.42 + disp.r * uFoamWidth * 0.25, edgeDist);
            float bandInner = smoothstep(0.62, 0.85, ripple) * (1.0 - smoothstep(0.0, uFoamWidth, edgeDist));
            foamMask = clamp(bandOuter + bandInner * 0.65, 0.0, 1.0) * uFoamStrength;
          } else if (uShaderQuality >= 1.5) {
            // Open ocean subtle stylized wave-crest foam highlights (HIGH only)
            float crest = smoothstep(0.64, 0.80, disp.r) * smoothstep(0.32, 0.72, specNoiseDarken);
            foamMask = crest * uFoamStrength;
          }
        }

        vec3 shallowWater = mix(baseWater, vec3(0.24, 0.86, 0.96), 0.34);
        vec3 tintedWater = mix(baseWater * vec3(0.92, 0.97, 1.0), shallowWater, shallowMask);

        // Atmospheric time-of-day modulation (day -> sunset -> night)
        vec3 evenWater = mix(tintedWater, vec3(0.08, 0.36, 0.48), 0.35);
        vec3 nightWater = mix(tintedWater * 0.26, vec3(0.03, 0.14, 0.24), 0.55);
        vec3 finalWater = mix(tintedWater, evenWater, uEvening);
        finalWater = mix(finalWater, nightWater, uNight);

        vec3 foamTint = mix(vec3(0.95, 0.99, 1.0), vec3(1.0, 0.86, 0.72), uEvening);
        foamTint = mix(foamTint, vec3(0.36, 0.48, 0.66), uNight);

        vec3 specTint = mix(vec3(1.0), vec3(1.0, 0.80, 0.58), uEvening);
        specTint = mix(specTint, vec3(0.55, 0.72, 0.95), uNight);
        float specFade = mix(1.0, 0.75, uEvening) * mix(1.0, 0.32, uNight);

        vec3 outCol = mix(finalWater, foamTint, foamMask * 0.85) + specular * specTint * specFade;
        gl_FragColor = vec4(outCol, 1.0);
        #include <fog_fragment>
      }
    `,
  });
}

export const WORLD_SHADER_UNIFORMS = {
  uGlobalTime: { value: 0 },
  uWindStrength: { value: 1.0 },
  uGlobalWetness: { value: 0.0 },
  uGlobalCloudCover: { value: 0.25 },
  uGlobalNight: { value: 0.0 },
  uGlobalEvening: { value: 0.0 },
  uGlobalSkyTint: { value: new THREE.Color('#bfe6ff') },
  uCloudShadowMap: { value: null as THREE.Texture | null },
  uWaterNoiseMap: { value: null as THREE.Texture | null },
  uSpeedRatio: { value: 0.0 },
  uShaderQuality: { value: 1.0 },
};

export function setGlobalShaderQuality(tier: 0 | 1 | 2): void {
  WORLD_SHADER_UNIFORMS.uShaderQuality.value = tier;
}

function ensureWorldShaderTextures(): void {
  if (!WORLD_SHADER_UNIFORMS.uCloudShadowMap.value) {
    WORLD_SHADER_UNIFORMS.uCloudShadowMap.value = getFluffyCloudTexture();
  }
  if (!WORLD_SHADER_UNIFORMS.uWaterNoiseMap.value) {
    WORLD_SHADER_UNIFORMS.uWaterNoiseMap.value = getWaterNoiseTexture();
  }
}

export function updateWorldShaderUniforms(params: {
  time: number;
  windStrength: number;
  wetness: number;
  cloudCover: number;
  night: number;
  evening: number;
  skyTint: THREE.Color;
  speedRatio: number;
}): void {
  ensureWorldShaderTextures();
  WORLD_SHADER_UNIFORMS.uGlobalTime.value = params.time;
  WORLD_SHADER_UNIFORMS.uWindStrength.value = params.windStrength;
  WORLD_SHADER_UNIFORMS.uGlobalWetness.value = params.wetness;
  WORLD_SHADER_UNIFORMS.uGlobalCloudCover.value = params.cloudCover;
  WORLD_SHADER_UNIFORMS.uGlobalNight.value = params.night;
  WORLD_SHADER_UNIFORMS.uGlobalEvening.value = params.evening;
  WORLD_SHADER_UNIFORMS.uGlobalSkyTint.value.copy(params.skyTint);
  WORLD_SHADER_UNIFORMS.uSpeedRatio.value = params.speedRatio;
}

export function patchFoliageWindMaterial(
  mat: THREE.MeshStandardMaterial,
  amplitude = 0.12,
  minY = 0.25,
  heightScale = 3.0
): void {
  mat.customProgramCacheKey = () => `foliage-wind-${amplitude}-${minY}-${heightScale}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGlobalTime = WORLD_SHADER_UNIFORMS.uGlobalTime;
    shader.uniforms.uWindStrength = WORLD_SHADER_UNIFORMS.uWindStrength;
    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uGlobalTime;
        uniform float uWindStrength;`
      )
      .replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
        {
          vec4 wpWind = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wpWind = instanceMatrix * wpWind;
          #endif
          wpWind = modelMatrix * wpWind;
          float hFactor = clamp((transformed.y - ${minY.toFixed(3)}) / ${Math.max(0.1, heightScale).toFixed(3)}, 0.0, 1.0);
          float swayWeight = hFactor * hFactor;
          float phase = wpWind.x * 0.19 + wpWind.z * 0.23;
          float gust = sin(uGlobalTime * 1.65 + phase) + 0.42 * sin(uGlobalTime * 3.1 + phase * 1.7);
          float amp = ${amplitude.toFixed(3)} * uWindStrength * swayWeight;
          transformed.x += gust * amp;
          transformed.z += cos(uGlobalTime * 1.4 + phase * 0.9) * amp * 0.65;
        }`
      );
  };
  mat.needsUpdate = true;
}

export function patchAsphaltAndCloudMaterial(mat: THREE.MeshStandardMaterial): void {
  ensureWorldShaderTextures();
  mat.customProgramCacheKey = () => 'asphalt-puddle-cloud-v1';
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGlobalTime = WORLD_SHADER_UNIFORMS.uGlobalTime;
    shader.uniforms.uGlobalWetness = WORLD_SHADER_UNIFORMS.uGlobalWetness;
    shader.uniforms.uGlobalCloudCover = WORLD_SHADER_UNIFORMS.uGlobalCloudCover;
    shader.uniforms.uGlobalNight = WORLD_SHADER_UNIFORMS.uGlobalNight;
    shader.uniforms.uGlobalSkyTint = WORLD_SHADER_UNIFORMS.uGlobalSkyTint;
    shader.uniforms.uCloudShadowMap = WORLD_SHADER_UNIFORMS.uCloudShadowMap;
    shader.uniforms.uWaterNoiseMap = WORLD_SHADER_UNIFORMS.uWaterNoiseMap;
    shader.uniforms.uShaderQuality = WORLD_SHADER_UNIFORMS.uShaderQuality;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldPosCustom;`
      )
      .replace(
        '#include <project_vertex>',
        `{
          vec4 wpAsph = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wpAsph = instanceMatrix * wpAsph;
          #endif
          vWorldPosCustom = (modelMatrix * wpAsph).xyz;
        }
        #include <project_vertex>`
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform float uGlobalTime;
        uniform float uGlobalWetness;
        uniform float uGlobalCloudCover;
        uniform float uGlobalNight;
        uniform float uShaderQuality;
        uniform vec3 uGlobalSkyTint;
        uniform sampler2D uCloudShadowMap;
        uniform sampler2D uWaterNoiseMap;
        varying vec3 vWorldPosCustom;`
      )
      .replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        float puddleMask = 0.0;
        if (uShaderQuality >= 0.5) {
          float macroA = texture2D(uWaterNoiseMap, vWorldPosCustom.xz * 0.042).r;
          float macroB = texture2D(uWaterNoiseMap, vWorldPosCustom.xz * 0.17).r;
          float asphaltVar = mix(0.92, 1.08, macroA * 0.65 + macroB * 0.35);
          float puddleVal = texture2D(uWaterNoiseMap, vWorldPosCustom.xz * 0.028 + vec2(0.14, 0.29)).r;
          puddleMask = smoothstep(0.47, 0.63, puddleVal) * uGlobalWetness;
          diffuseColor.rgb *= asphaltVar * mix(1.0, 0.68, puddleMask * 0.75);
        }`
      )
      .replace(
        '#include <roughnessmap_fragment>',
        `#include <roughnessmap_fragment>
        if (uShaderQuality >= 0.5) {
          roughnessFactor = mix(roughnessFactor, 0.38, uGlobalWetness * 0.8);
          roughnessFactor = mix(roughnessFactor, 0.06, puddleMask);
        }`
      )
      .replace(
        '#include <dithering_fragment>',
        `if (uShaderQuality >= 0.5) {
          vec2 cloudUv = vWorldPosCustom.xz * 0.0021 + vec2(uGlobalTime * 0.0026, uGlobalTime * 0.0011);
          float cloudVal = texture2D(uCloudShadowMap, cloudUv).r;
          float cloudShade = smoothstep(0.45, 0.78, cloudVal) * clamp(uGlobalCloudCover * 1.25, 0.0, 1.0);
          float csMult = uShaderQuality >= 1.5 ? 0.22 : 0.16;
          gl_FragColor.rgb *= 1.0 - cloudShade * csMult * (1.0 - uGlobalNight * 0.9);
          if (puddleMask > 0.02) {
            float fresnel = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.0);
            vec3 puddleRefl = mix(uGlobalSkyTint * 0.42, vec3(0.14, 0.22, 0.36), uGlobalNight);
            gl_FragColor.rgb = mix(gl_FragColor.rgb, puddleRefl, puddleMask * (0.14 + 0.42 * fresnel));
          }
        }
        #include <dithering_fragment>`
      );
  };
  mat.needsUpdate = true;
}

export function patchCloudShadowMaterial(
  mat: THREE.MeshStandardMaterial,
  grassMacro = false
): void {
  ensureWorldShaderTextures();
  mat.customProgramCacheKey = () => (grassMacro ? 'cloud-shadow-grass-v1' : 'cloud-shadow-v1');
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGlobalTime = WORLD_SHADER_UNIFORMS.uGlobalTime;
    shader.uniforms.uGlobalCloudCover = WORLD_SHADER_UNIFORMS.uGlobalCloudCover;
    shader.uniforms.uGlobalNight = WORLD_SHADER_UNIFORMS.uGlobalNight;
    shader.uniforms.uCloudShadowMap = WORLD_SHADER_UNIFORMS.uCloudShadowMap;
    shader.uniforms.uWaterNoiseMap = WORLD_SHADER_UNIFORMS.uWaterNoiseMap;
    shader.uniforms.uShaderQuality = WORLD_SHADER_UNIFORMS.uShaderQuality;

    shader.vertexShader = shader.vertexShader
      .replace(
        '#include <common>',
        `#include <common>
        varying vec3 vWorldPosCustom;`
      )
      .replace(
        '#include <project_vertex>',
        `{
          vec4 wpCloud = vec4(transformed, 1.0);
          #ifdef USE_INSTANCING
            wpCloud = instanceMatrix * wpCloud;
          #endif
          vWorldPosCustom = (modelMatrix * wpCloud).xyz;
        }
        #include <project_vertex>`
      );

    let frag = shader.fragmentShader.replace(
      '#include <common>',
      `#include <common>
      uniform float uGlobalTime;
      uniform float uGlobalCloudCover;
      uniform float uGlobalNight;
      uniform float uShaderQuality;
      uniform sampler2D uCloudShadowMap;
      uniform sampler2D uWaterNoiseMap;
      varying vec3 vWorldPosCustom;`
    );

    if (grassMacro) {
      frag = frag.replace(
        '#include <map_fragment>',
        `#include <map_fragment>
        if (uShaderQuality >= 0.5) {
          float gMacro = texture2D(uWaterNoiseMap, vWorldPosCustom.xz * 0.011).r;
          diffuseColor.rgb *= mix(vec3(0.88, 0.96, 0.86), vec3(1.08, 1.04, 0.86), gMacro);
        }`
      );
    }

    frag = frag.replace(
      '#include <dithering_fragment>',
      `if (uShaderQuality >= 0.5) {
        vec2 cloudUv = vWorldPosCustom.xz * 0.0021 + vec2(uGlobalTime * 0.0026, uGlobalTime * 0.0011);
        float cloudVal = texture2D(uCloudShadowMap, cloudUv).r;
        float cloudShade = smoothstep(0.45, 0.78, cloudVal) * clamp(uGlobalCloudCover * 1.25, 0.0, 1.0);
        float csMult = uShaderQuality >= 1.5 ? 0.24 : 0.18;
        gl_FragColor.rgb *= 1.0 - cloudShade * csMult * (1.0 - uGlobalNight * 0.9);
      }
      #include <dithering_fragment>`
    );

    shader.fragmentShader = frag;
  };
  mat.needsUpdate = true;
}

export function patchFresnelRimMaterial(
  mat: THREE.MeshStandardMaterial,
  strength = 0.26
): void {
  mat.customProgramCacheKey = () => `fresnel-rim-${strength}`;
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uGlobalSkyTint = WORLD_SHADER_UNIFORMS.uGlobalSkyTint;
    shader.uniforms.uGlobalNight = WORLD_SHADER_UNIFORMS.uGlobalNight;
    shader.uniforms.uShaderQuality = WORLD_SHADER_UNIFORMS.uShaderQuality;
    shader.fragmentShader = shader.fragmentShader
      .replace(
        '#include <common>',
        `#include <common>
        uniform vec3 uGlobalSkyTint;
        uniform float uGlobalNight;
        uniform float uShaderQuality;`
      )
      .replace(
        '#include <dithering_fragment>',
        `if (uShaderQuality >= 0.5) {
          float fresnelRim = pow(1.0 - clamp(dot(normalize(normal), normalize(vViewPosition)), 0.0, 1.0), 3.2);
          vec3 rimTint = mix(uGlobalSkyTint, vec3(0.32, 0.48, 0.72), uGlobalNight);
          float qMult = uShaderQuality >= 1.5 ? 1.0 : 0.7;
          gl_FragColor.rgb += rimTint * fresnelRim * ${(strength).toFixed(3)} * qMult;
        }
        #include <dithering_fragment>`
      );
  };
  mat.needsUpdate = true;
}

export function createCinematicGradeShader(): {
  uniforms: {
    tDiffuse: { value: THREE.Texture | null };
    uGlobalEvening: { value: number };
    uGlobalNight: { value: number };
    uSpeedRatio: { value: number };
    uShaderQuality: { value: number };
    uGradeEnabled: { value: number };
  };
  vertexShader: string;
  fragmentShader: string;
} {
  return {
    uniforms: {
      tDiffuse: { value: null },
      uGlobalEvening: WORLD_SHADER_UNIFORMS.uGlobalEvening,
      uGlobalNight: WORLD_SHADER_UNIFORMS.uGlobalNight,
      uSpeedRatio: WORLD_SHADER_UNIFORMS.uSpeedRatio,
      uShaderQuality: WORLD_SHADER_UNIFORMS.uShaderQuality,
      uGradeEnabled: { value: 1.0 },
    },
    vertexShader: /* glsl */ `
      varying vec2 vUv;
      void main() {
        vUv = uv;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: /* glsl */ `
      uniform sampler2D tDiffuse;
      uniform float uGlobalEvening;
      uniform float uGlobalNight;
      uniform float uSpeedRatio;
      uniform float uShaderQuality;
      uniform float uGradeEnabled;
      varying vec2 vUv;

      void main() {
        vec3 col = texture2D(tDiffuse, vUv).rgb;

        if (uGradeEnabled > 0.5) {
          vec2 centered = vUv - 0.5;
          float dist = length(centered);

          // Lightweight outer-edge radial speed blur when sprinting / descending fast (HIGH only)
          float blurAmt = uShaderQuality >= 1.5
            ? smoothstep(0.32, 0.85, dist) * smoothstep(0.35, 1.0, uSpeedRatio) * 0.012
            : 0.0;
          if (blurAmt > 0.0005) {
            vec2 dir = centered * blurAmt;
            vec3 s1 = texture2D(tDiffuse, vUv - dir * 0.5).rgb;
            vec3 s2 = texture2D(tDiffuse, vUv - dir).rgb;
            vec3 s3 = texture2D(tDiffuse, vUv + dir * 0.5).rgb;
            col = col * 0.40 + (s1 + s2 + s3) * 0.20;
          }

          // Subtle filmic contrast & vibrancy (HDR-safe: never invert values > 1.0)
          float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
          col = max(mix(vec3(luma), col, 1.08), vec3(0.0));
          vec3 c01 = clamp(col, 0.0, 1.0);
          vec3 curved = c01 * c01 * (3.0 - 2.0 * c01);
          col = max(col + (curved - c01) * 0.14, vec3(0.0));

          // Time-of-day grading (golden sunset warmth / cool night shadows)
          col = mix(col, col * vec3(1.05, 0.99, 0.93), uGlobalEvening * 0.45);
          col = mix(col, col * vec3(0.93, 0.98, 1.06), uGlobalNight * 0.35);

          // Subtle vignette (tightens slightly at high speed)
          float vigStrength = mix(0.11, 0.26, uSpeedRatio);
          float vig = 1.0 - smoothstep(0.44, 0.96, dist) * vigStrength;
          col *= vig;
        }

        gl_FragColor = vec4(col, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }
    `,
  };
}
