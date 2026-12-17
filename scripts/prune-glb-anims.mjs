import fs from 'node:fs';
import path from 'node:path';

const GLB_MAGIC = 0x46546c67;
const GLB_VERSION = 2;
const CHUNK_JSON = 0x4e4f534a;
const CHUNK_BIN = 0x004e4942;

const KEEP_BY_FOLDER = {
  cyclists: new Set(['idle', 'tpose', 'relaxed', 'wave', 'walk', 'run', 'drink', 'dance']),
  characters: new Set([
    'idle',
    'tpose',
    'relaxed',
    'wave',
    'walk',
    'jog',
    'sit',
    'drive_low',
    'talk',
    'dance',
    'drink',
    'eat',
    'carry',
  ]),
  mountain_characters: new Set([
    'idle',
    'tpose',
    'relaxed',
    'wave',
    'walk',
    'sit',
    'drink',
    'eat',
    'sit_drink',
    'sit_eat',
    'talk',
    'dance',
  ]),
};

function align4(n) {
  return (n + 3) & ~3;
}

function parseGlb(buf) {
  const magic = buf.readUInt32LE(0);
  const version = buf.readUInt32LE(4);
  if (magic !== GLB_MAGIC || version !== GLB_VERSION) {
    throw new Error(`Invalid GLB header: magic=0x${magic.toString(16)} version=${version}`);
  }
  const totalLen = buf.readUInt32LE(8);
  let offset = 12;
  let gltf = null;
  let bin = Buffer.alloc(0);
  while (offset + 8 <= totalLen) {
    const chunkLen = buf.readUInt32LE(offset);
    const chunkType = buf.readUInt32LE(offset + 4);
    const chunkData = buf.subarray(offset + 8, offset + 8 + chunkLen);
    if (chunkType === CHUNK_JSON) {
      gltf = JSON.parse(chunkData.toString('utf8'));
    } else if (chunkType === CHUNK_BIN) {
      bin = chunkData;
    }
    offset += 8 + chunkLen;
  }
  if (!gltf) throw new Error('Missing JSON chunk');
  return { gltf, bin };
}

function pruneGlb(filePath, allowedAnims) {
  const raw = fs.readFileSync(filePath);
  const { gltf, bin } = parseGlb(raw);
  const beforeSize = raw.length;

  const origAnims = gltf.animations || [];
  const keptAnims = origAnims.filter((a) => allowedAnims.has(a.name));
  gltf.animations = keptAnims;

  // Collect all still-referenced accessors
  const usedAcc = new Set();
  for (const m of gltf.meshes || []) {
    for (const p of m.primitives || []) {
      if (p.indices !== undefined) usedAcc.add(p.indices);
      for (const v of Object.values(p.attributes || {})) usedAcc.add(v);
      for (const t of p.targets || []) {
        for (const v of Object.values(t)) usedAcc.add(v);
      }
    }
  }
  for (const s of gltf.skins || []) {
    if (s.inverseBindMatrices !== undefined) usedAcc.add(s.inverseBindMatrices);
  }
  for (const a of keptAnims) {
    for (const samp of a.samplers || []) {
      if (samp.input !== undefined) usedAcc.add(samp.input);
      if (samp.output !== undefined) usedAcc.add(samp.output);
    }
  }

  const origAccessors = gltf.accessors || [];
  const accMap = new Map();
  const newAccessors = [];
  for (let i = 0; i < origAccessors.length; i++) {
    if (usedAcc.has(i)) {
      accMap.set(i, newAccessors.length);
      newAccessors.push({ ...origAccessors[i] });
    }
  }

  // Remap accessor indices
  for (const m of gltf.meshes || []) {
    for (const p of m.primitives || []) {
      if (p.indices !== undefined) p.indices = accMap.get(p.indices);
      for (const k of Object.keys(p.attributes || {})) {
        p.attributes[k] = accMap.get(p.attributes[k]);
      }
      for (const t of p.targets || []) {
        for (const k of Object.keys(t)) {
          t[k] = accMap.get(t[k]);
        }
      }
    }
  }
  for (const s of gltf.skins || []) {
    if (s.inverseBindMatrices !== undefined) {
      s.inverseBindMatrices = accMap.get(s.inverseBindMatrices);
    }
  }
  for (const a of keptAnims) {
    for (const samp of a.samplers || []) {
      if (samp.input !== undefined) samp.input = accMap.get(samp.input);
      if (samp.output !== undefined) samp.output = accMap.get(samp.output);
    }
  }
  gltf.accessors = newAccessors;

  // Collect all still-referenced bufferViews
  const usedBV = new Set();
  for (const acc of newAccessors) {
    if (acc.bufferView !== undefined) usedBV.add(acc.bufferView);
    if (acc.sparse?.indices?.bufferView !== undefined) usedBV.add(acc.sparse.indices.bufferView);
    if (acc.sparse?.values?.bufferView !== undefined) usedBV.add(acc.sparse.values.bufferView);
  }
  for (const img of gltf.images || []) {
    if (img.bufferView !== undefined) usedBV.add(img.bufferView);
  }

  const origBVs = gltf.bufferViews || [];
  const bvMap = new Map();
  const newBVs = [];
  const binChunks = [];
  let binCursor = 0;

  for (let i = 0; i < origBVs.length; i++) {
    if (!usedBV.has(i)) continue;
    const bv = { ...origBVs[i] };
    const srcOff = bv.byteOffset || 0;
    const slice = bin.subarray(srcOff, srcOff + bv.byteLength);
    const paddedLen = align4(bv.byteLength);
    const paddedBuf = Buffer.alloc(paddedLen);
    slice.copy(paddedBuf);
    bv.byteOffset = binCursor;
    bvMap.set(i, newBVs.length);
    newBVs.push(bv);
    binChunks.push(paddedBuf);
    binCursor += paddedLen;
  }

  for (const acc of newAccessors) {
    if (acc.bufferView !== undefined) acc.bufferView = bvMap.get(acc.bufferView);
    if (acc.sparse?.indices?.bufferView !== undefined) {
      acc.sparse.indices.bufferView = bvMap.get(acc.sparse.indices.bufferView);
    }
    if (acc.sparse?.values?.bufferView !== undefined) {
      acc.sparse.values.bufferView = bvMap.get(acc.sparse.values.bufferView);
    }
  }
  for (const img of gltf.images || []) {
    if (img.bufferView !== undefined) img.bufferView = bvMap.get(img.bufferView);
  }
  gltf.bufferViews = newBVs;

  const newBin = Buffer.concat(binChunks);
  if (gltf.buffers && gltf.buffers[0]) {
    gltf.buffers[0].byteLength = newBin.length;
  }

  const jsonStr = JSON.stringify(gltf);
  const jsonRaw = Buffer.from(jsonStr, 'utf8');
  const jsonPaddedLen = align4(jsonRaw.length);
  const jsonBuf = Buffer.alloc(jsonPaddedLen, 0x20);
  jsonRaw.copy(jsonBuf);

  const totalLen = 12 + 8 + jsonPaddedLen + 8 + newBin.length;
  const out = Buffer.alloc(totalLen);
  out.writeUInt32LE(GLB_MAGIC, 0);
  out.writeUInt32LE(GLB_VERSION, 4);
  out.writeUInt32LE(totalLen, 8);
  out.writeUInt32LE(jsonPaddedLen, 12);
  out.writeUInt32LE(CHUNK_JSON, 16);
  jsonBuf.copy(out, 20);

  const binHeaderOff = 20 + jsonPaddedLen;
  out.writeUInt32LE(newBin.length, binHeaderOff);
  out.writeUInt32LE(CHUNK_BIN, binHeaderOff + 4);
  newBin.copy(out, binHeaderOff + 8);

  // Validate before overwriting
  const check = parseGlb(out);
  for (const acc of check.gltf.accessors || []) {
    if (acc.bufferView >= check.gltf.bufferViews.length) {
      throw new Error(`Invalid bufferView index in ${filePath}`);
    }
  }
  for (const a of check.gltf.animations || []) {
    for (const s of a.samplers || []) {
      if (s.input >= check.gltf.accessors.length || s.output >= check.gltf.accessors.length) {
        throw new Error(`Invalid accessor index in animation ${a.name} of ${filePath}`);
      }
    }
  }

  fs.writeFileSync(filePath, out);
  return { beforeSize, afterSize: out.length, beforeAnims: origAnims.length, afterAnims: keptAnims.length };
}

let totalBefore = 0;
let totalAfter = 0;

for (const [folder, allowed] of Object.entries(KEEP_BY_FOLDER)) {
  const dir = path.join('public', 'assets', 'object', folder);
  for (const file of fs.readdirSync(dir)) {
    if (!file.endsWith('.glb')) continue;
    const full = path.join(dir, file);
    const res = pruneGlb(full, allowed);
    totalBefore += res.beforeSize;
    totalAfter += res.afterSize;
    console.log(
      `${folder}/${file}: ${(res.beforeSize / 1024).toFixed(0)}KB -> ${(res.afterSize / 1024).toFixed(0)}KB (${res.beforeAnims} -> ${res.afterAnims} anims)`
    );
  }
}

console.log(
  `TOTAL: ${(totalBefore / 1024 / 1024).toFixed(2)} MB -> ${(totalAfter / 1024 / 1024).toFixed(2)} MB (saved ${((totalBefore - totalAfter) / 1024 / 1024).toFixed(2)} MB)`
);
