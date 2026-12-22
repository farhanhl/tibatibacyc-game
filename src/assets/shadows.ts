import * as THREE from 'three';

let cachedShadowTex: THREE.CanvasTexture | null = null;

function getShadowTexture(): THREE.CanvasTexture {
  if (cachedShadowTex) return cachedShadowTex;
  const canvas = document.createElement('canvas');
  canvas.width = 64;
  canvas.height = 64;
  const ctx = canvas.getContext('2d')!;
  const grad = ctx.createRadialGradient(32, 32, 4, 32, 32, 30);
  grad.addColorStop(0, 'rgba(8, 12, 18, 0.92)');
  grad.addColorStop(0.55, 'rgba(8, 12, 18, 0.45)');
  grad.addColorStop(1, 'rgba(8, 12, 18, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedShadowTex = tex;
  return tex;
}

export function createContactShadowMaterial(opacity = 0.42): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map: getShadowTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
  });
}

let cachedCanopyShadowTex: THREE.CanvasTexture | null = null;

function getTreeCanopyShadowTexture(): THREE.CanvasTexture {
  if (cachedCanopyShadowTex) return cachedCanopyShadowTex;
  const size = 128;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d')!;
  ctx.clearRect(0, 0, size, size);

  const lobes: Array<[number, number, number, number]> = [
    [64, 64, 46, 0.56],
    [48, 52, 28, 0.36],
    [82, 54, 26, 0.34],
    [54, 80, 28, 0.35],
    [78, 78, 25, 0.32],
    [64, 42, 24, 0.28],
  ];
  for (const [cx, cy, r, a] of lobes) {
    const grad = ctx.createRadialGradient(cx, cy, r * 0.14, cx, cy, r);
    grad.addColorStop(0, `rgba(14, 30, 26, ${a})`);
    grad.addColorStop(0.65, `rgba(14, 30, 26, ${(a * 0.48).toFixed(2)})`);
    grad.addColorStop(1, 'rgba(14, 30, 26, 0)');
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();
  }

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  cachedCanopyShadowTex = tex;
  return tex;
}

export function createTreeCanopyShadowMaterial(opacity = 0.34): THREE.MeshBasicMaterial {
  return new THREE.MeshBasicMaterial({
    map: getTreeCanopyShadowTexture(),
    transparent: true,
    opacity,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -1,
  });
}
