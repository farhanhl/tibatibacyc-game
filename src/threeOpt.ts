import * as THREE from 'three';

/**
 * Recursively disposes GPU geometries, materials, and textures under `root`,
 * including closing GLTF `ImageBitmap` sources to prevent VRAM leaks.
 */
export function disposeObject3D(root: THREE.Object3D): void {
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh || obj instanceof THREE.Points || obj instanceof THREE.Line)) return;
    obj.geometry?.dispose();
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (!mat) continue;
      for (const val of Object.values(mat as unknown as Record<string, unknown>)) {
        if (val && typeof val === 'object' && (val as THREE.Texture).isTexture) {
          const tex = val as THREE.Texture;
          const srcData = tex.source?.data as { close?: () => void } | undefined;
          srcData?.close?.();
          tex.dispose();
        }
      }
      mat.dispose();
    }
  });
}

/**
 * Freezes a static scene object's local matrix so Three.js skips per-frame recomputation.
 */
export function freezeStaticObject(obj: THREE.Object3D): void {
  obj.matrixAutoUpdate = false;
  obj.updateMatrix();
}
