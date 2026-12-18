import * as THREE from 'three';
import { instantiatePolyStatic, loadPolyAsset, POLY_TREES } from './polyMollyAssets';
import { CityTrack, ROAD_HALF_WIDTH } from './track';
import { TrackSample } from './types';

export type CoffeeBrand = 'tuku' | 'mattea' | 'kopitagram';

export interface ShopFootprint {
  x: number;
  z: number;
  radius: number;
}

interface BrandPalette {
  title: string;
  sub: string;
  wallColor: string;
  trimColor: string;
  canopyColor: string;
  signBg: string;
  signFg: string;
  signAccent: string;
}

const BRANDS: Record<CoffeeBrand, BrandPalette> = {
  tuku: {
    title: 'TOKO KOPI TUKU',
    sub: 'TETANGGA TUKU · KOPI SUSU',
    wallColor: '#f3ebe0',
    trimColor: '#3a261c',
    canopyColor: '#8c5a3c',
    signBg: '#f6efe6',
    signFg: '#3a261c',
    signAccent: '#c45e32',
  },
  mattea: {
    title: 'MATTEA COFFEE',
    sub: 'MATCHA & ARTISAN BREW',
    wallColor: '#f3f5ef',
    trimColor: '#1f4232',
    canopyColor: '#2a5c45',
    signBg: '#1f4232',
    signFg: '#ffffff',
    signAccent: '#d4b46a',
  },
  kopitagram: {
    title: 'KOPITAGRAM',
    sub: 'NGGAK HARUS RIBET',
    wallColor: '#dcd8d0',
    trimColor: '#181a20',
    canopyColor: '#c83e37',
    signBg: '#14161c',
    signFg: '#ffffff',
    signAccent: '#e04d45',
  },
};

function createShopSignTexture(palette: BrandPalette): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 144;
  const ctx = canvas.getContext('2d')!;

  ctx.fillStyle = palette.signBg;
  ctx.fillRect(0, 0, 512, 144);

  // Border & accent bar
  ctx.strokeStyle = palette.signAccent;
  ctx.lineWidth = 6;
  ctx.strokeRect(8, 8, 496, 128);

  // Brand title
  ctx.fillStyle = palette.signFg;
  ctx.font = 'bold 46px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(palette.title, 256, 56);

  // Subtitle
  ctx.fillStyle = palette.signAccent;
  ctx.font = 'bold 20px sans-serif';
  ctx.fillText(palette.sub, 256, 104);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}

export function buildCoffeeShops(scene: THREE.Object3D, track: CityTrack): ShopFootprint[] {
  const footprints: ShopFootprint[] = [];
  const sample: TrackSample = {
    pos: new THREE.Vector3(),
    tangent: new THREE.Vector3(),
    right: new THREE.Vector3(),
    up: new THREE.Vector3(),
    slope: 0,
  };

  const placements: Array<{ ratio: number; side: -1 | 1; brand: CoffeeBrand }> = [
    { ratio: 0.045, side: -1, brand: 'tuku' },
    { ratio: 0.115, side: 1, brand: 'mattea' },
    { ratio: 0.205, side: -1, brand: 'kopitagram' },
    { ratio: 0.72, side: 1, brand: 'tuku' },
    { ratio: 0.805, side: -1, brand: 'mattea' },
    { ratio: 0.895, side: 1, brand: 'kopitagram' },
  ];

  // Shared patio materials
  const glassMat = new THREE.MeshStandardMaterial({
    color: 0x3b536b,
    emissive: 0xffd7a3,
    emissiveIntensity: 0.32,
    roughness: 0.15,
    metalness: 0.5,
  });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x7c5338, roughness: 0.72 });
  const plantPotMat = new THREE.MeshStandardMaterial({ color: 0xb85c38, roughness: 0.8 });
  const bikeMat = new THREE.MeshStandardMaterial({ color: 0x20242c, roughness: 0.4, metalness: 0.5 });

  // Cache sign textures per brand
  const signMaterials: Record<CoffeeBrand, THREE.MeshStandardMaterial> = {
    tuku: new THREE.MeshStandardMaterial({ map: createShopSignTexture(BRANDS.tuku), roughness: 0.78, metalness: 0.04 }),
    mattea: new THREE.MeshStandardMaterial({ map: createShopSignTexture(BRANDS.mattea), roughness: 0.78, metalness: 0.04 }),
    kopitagram: new THREE.MeshStandardMaterial({ map: createShopSignTexture(BRANDS.kopitagram), roughness: 0.78, metalness: 0.04 }),
  };

  for (const p of placements) {
    const s = p.ratio * track.length;
    track.sampleTrack(s, sample);
    if (sample.pos.y > 1.0) continue;

    const palette = BRANDS[p.brand];
    const shopGroup = new THREE.Group();

    // Position shop cleanly behind outer sidewalk edge (ROAD_HALF_WIDTH + 4.0m sidewalk + 4.6m depth)
    const offset = ROAD_HALF_WIDTH + 8.6;
    shopGroup.position.set(
      sample.pos.x + sample.right.x * p.side * offset,
      -0.35,
      sample.pos.z + sample.right.z * p.side * offset
    );

    // Orient +Z of shopGroup toward the road centerline (strictly horizontal)
    const roadTarget = sample.pos.clone();
    roadTarget.y = -0.35;
    shopGroup.lookAt(roadTarget);

    const wallMat = new THREE.MeshStandardMaterial({ color: palette.wallColor, roughness: 0.78 });
    const trimMat = new THREE.MeshStandardMaterial({ color: palette.trimColor, roughness: 0.55 });
    const canopyMat = new THREE.MeshStandardMaterial({ color: palette.canopyColor, roughness: 0.6 });

    // Main cafe building (width 11m along street, height 5.2m, depth 7.6m, bottom flush on ground)
    const mainBody = new THREE.Mesh(new THREE.BoxGeometry(11.0, 5.2, 7.6), wallMat);
    mainBody.position.set(0, 2.6, 0);
    shopGroup.add(mainBody);

    // Roof fascia trim
    const roof = new THREE.Mesh(new THREE.BoxGeometry(11.4, 0.55, 8.0), trimMat);
    roof.position.set(0, 5.35, 0);
    shopGroup.add(roof);

    // Glass storefront window facing road (+Z)
    const windowMesh = new THREE.Mesh(new THREE.BoxGeometry(8.6, 2.6, 0.2), glassMat);
    windowMesh.position.set(0, 1.85, 3.82);
    shopGroup.add(windowMesh);

    // Awning / Canopy jutting toward sidewalk
    const canopy = new THREE.Mesh(new THREE.BoxGeometry(10.4, 0.22, 2.4), canopyMat);
    canopy.position.set(0, 3.45, 4.9);
    canopy.rotation.x = 0.14;
    shopGroup.add(canopy);

    // Crisp Brand Fascia Signboard above canopy
    const signBoard = new THREE.Mesh(
      new THREE.PlaneGeometry(7.8, 1.42),
      signMaterials[p.brand]
    );
    signBoard.position.set(0, 4.35, 4.04);
    shopGroup.add(signBoard);

    // Patio deck slab connecting shop to sidewalk
    const patio = new THREE.Mesh(
      new THREE.BoxGeometry(11.0, 0.54, 2.2),
      new THREE.MeshStandardMaterial({ color: 0xb9b0a2, roughness: 0.88 })
    );
    patio.position.set(0, 0.27, 4.8);
    shopGroup.add(patio);

    // Outdoor Ngopi Tables + Stools
    for (const tx of [-2.8, 0.2, 3.2]) {
      const tableTop = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.55, 0.08, 12), woodMat);
      tableTop.position.set(tx, 1.22, 5.05);
      const tableLeg = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.08, 0.72, 6), trimMat);
      tableLeg.position.set(tx, 0.84, 5.05);
      shopGroup.add(tableTop, tableLeg);

      for (const sx of [-0.65, 0.65]) {
        const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.44, 8), woodMat);
        stool.position.set(tx + sx, 0.74, 5.05);
        shopGroup.add(stool);
      }
    }

    // Potted tropical PolyMolly plants flanking entrance
    for (const px of [-4.8, 4.8]) {
      const pot = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.24, 0.5, 8), plantPotMat);
      pot.position.set(px, 0.75, 4.8);
      shopGroup.add(pot);
      void loadPolyAsset(POLY_TREES.bush)
        .then((tpl) => {
          const inst = instantiatePolyStatic(tpl, 0.55);
          inst.group.position.set(px, 0.98, 4.8);
          shopGroup.add(inst.group);
        })
        .catch(() => {});
    }

    // Mini Bike Rack with 2 parked bicycles
    const rack = new THREE.Mesh(new THREE.BoxGeometry(1.9, 0.12, 0.5), trimMat);
    rack.position.set(-4.0, 0.6, 5.45);
    shopGroup.add(rack);
    for (const bx of [-4.45, -3.55]) {
      const w1 = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.04, 6, 14), bikeMat);
      w1.rotation.y = Math.PI / 2;
      w1.position.set(bx, 0.82, 5.25);
      const w2 = w1.clone();
      w2.position.set(bx, 0.82, 5.75);
      const frame = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.36, 0.68), canopyMat);
      frame.position.set(bx, 0.98, 5.5);
      shopGroup.add(w1, w2, frame);
    }

    scene.add(shopGroup);
    footprints.push({ x: shopGroup.position.x, z: shopGroup.position.z, radius: 13.5 });
  }

  return footprints;
}
