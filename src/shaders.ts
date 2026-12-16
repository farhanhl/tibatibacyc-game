import * as THREE from 'three';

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
      uCloudCover: { value: 0.45 },
      uNight: { value: 0.0 },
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
      varying vec3 vDir;

      float hash21(vec2 p) {
        p = fract(p * vec2(127.1, 311.7));
        p += dot(p, p + 34.2);
        return fract(p.x * p.y);
      }

      float noise(vec2 p) {
        vec2 i = floor(p);
        vec2 f = fract(p);
        vec2 u = f * f * (3.0 - 2.0 * f);
        return mix(
          mix(hash21(i), hash21(i + vec2(1.0, 0.0)), u.x),
          mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
          u.y
        );
      }

      void main() {
        vec3 dir = normalize(vDir);
        float h = clamp(dir.y, -0.15, 1.0);

        vec3 col = mix(uHorizon, uMid, smoothstep(-0.02, 0.24, h));
        col = mix(col, uZenith, smoothstep(0.22, 0.85, h));

        // Crisp 06:45 AM tropical sunrise disc + warm morning glow
        float sunDot = max(dot(dir, normalize(uSunDir)), 0.0);
        float halo = pow(sunDot, 5.0) * 0.28 + pow(sunDot, 36.0) * 0.45;
        float disc = smoothstep(0.9980, 0.9994, sunDot);
        col += uSunColor * (halo + disc * 1.4) * (1.0 - uNight * 0.85);

        // Soft sunlit morning clouds (denser in gerimis mode, darker at night)
        if (dir.y > 0.03) {
          vec2 cUv = dir.xz / (dir.y + 0.35) * 1.2 + vec2(uTime * 0.007, uTime * 0.003);
          float c = noise(cUv) * 0.58 + noise(cUv * 2.2) * 0.42;
          float threshLow = mix(0.52, 0.26, clamp((uCloudCover - 0.45) * 2.5, 0.0, 1.0));
          float mask = smoothstep(threshLow, 0.84, c) * smoothstep(0.03, 0.24, dir.y) * uCloudCover;
          vec3 cloudCol = mix(vec3(1.0, 0.98, 0.95), uSunColor, 0.32 + 0.28 * pow(sunDot, 2.0));
          cloudCol = mix(cloudCol, vec3(0.14, 0.19, 0.30), uNight);
          col = mix(col, cloudCol, clamp(mask, 0.0, 0.85));
        }

        // Starry night sky
        if (uNight > 0.2 && dir.y > 0.08) {
          vec2 starUv = dir.xz / (dir.y + 0.15) * 90.0;
          float s = hash21(floor(starUv));
          float star = smoothstep(0.994, 0.999, s) * uNight * smoothstep(0.08, 0.35, dir.y);
          col += vec3(0.88, 0.93, 1.0) * star;
        }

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

        // Painted bike-lane forward chevrons every 28m
        float chevM = mod(distMeters, 28.0);
        if (chevM < 2.4 && x > 0.09 && x < 0.18) {
          float cx = abs(x - 0.135) * 18.0;
          float chev = smoothstep(0.28, 0.05, abs((chevM * 0.7) - cx));
          col = mix(col, vec3(0.95, 0.98, 0.96), chev * 0.85);
        }

        // Dashed white motor-vehicle lane dividers (0.50 & 0.74)
        float dash = step(0.42, fract(distMeters * 0.09));
        float laneA = smoothstep(0.012, 0.004, abs(x - 0.50)) * dash;
        float laneB = smoothstep(0.011, 0.004, abs(x - 0.74)) * dash;
        col = mix(col, vec3(0.94, 0.96, 0.98), clamp(laneA * 0.9 + laneB * 0.78, 0.0, 1.0));

        // Crisp white lane direction dashes/markers every 75m in motor lanes
        float arrowM = mod(distMeters + 10.0, 75.0);
        if (arrowM < 3.0) {
          float a1 = smoothstep(0.012, 0.004, abs(x - 0.37));
          float a2 = smoothstep(0.012, 0.004, abs(x - 0.62));
          col = mix(col, vec3(0.94, 0.96, 0.98), clamp(a1 + a2, 0.0, 1.0) * 0.75);
        }

        // Zebra crosswalks every 360m
        float crossMod = mod(distMeters + 16.0, 360.0);
        if (crossMod < 3.8) {
          float zebra = step(0.48, fract(x * 14.0));
          col = mix(col, vec3(0.96, 0.97, 0.99), zebra * 0.88);
        }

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
      varying vec2 vUv;

      void main() {
        float x = vUv.x; // 0 = inner road curb, 1 = outer edge (4m wide)
        float s = vUv.y; // meters along track

        // Paving block tile grid (0.55m x 0.55m)
        float gx = abs(fract(x * 7.2) - 0.5);
        float gs = abs(fract(s * 1.8) - 0.5);
        float mortar = smoothstep(0.45, 0.49, max(gx, gs));
        vec3 paving = mix(vec3(0.76, 0.74, 0.69), vec3(0.64, 0.62, 0.58), mortar * 0.65);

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
