import fs from 'node:fs';
import path from 'node:path';
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { dedup, meshopt, prune, quantize, textureCompress } from '@gltf-transform/functions';
import { MeshoptEncoder } from 'meshoptimizer';
import sharp from 'sharp';

const ROOT_DIR = path.resolve(process.cwd(), 'public/assets/object');
const FORCE = process.argv.includes('--force');

function collectGlbFiles(dir) {
  const out = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...collectGlbFiles(full));
    } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.glb')) {
      out.push(full);
    }
  }
  return out;
}

async function main() {
  if (!fs.existsSync(ROOT_DIR)) {
    console.error('Missing directory:', ROOT_DIR);
    process.exit(1);
  }

  await MeshoptEncoder.ready;
  const io = new NodeIO()
    .registerExtensions(ALL_EXTENSIONS)
    .registerDependencies({ 'meshopt.encoder': MeshoptEncoder });

  const files = collectGlbFiles(ROOT_DIR);
  let totalBefore = 0;
  let totalAfter = 0;
  let optimizedCount = 0;
  let skippedCount = 0;
  const afterSizes = [];

  for (const file of files) {
    const rel = path.relative(ROOT_DIR, file);
    const beforeBytes = fs.statSync(file).size;
    totalBefore += beforeBytes;

    try {
      const doc = await io.read(file);
      const alreadyMeshopt = doc
        .getRoot()
        .listExtensionsUsed()
        .some((ext) => ext.extensionName === 'EXT_meshopt_compression');

      if (alreadyMeshopt && !FORCE) {
        totalAfter += beforeBytes;
        afterSizes.push({ rel, kb: beforeBytes / 1024 });
        skippedCount++;
        continue;
      }

      await doc.transform(dedup(), prune());

      if (doc.getRoot().listTextures().length > 0) {
        try {
          await doc.transform(
            textureCompress({
              encoder: sharp,
              targetFormat: 'webp',
              resize: [512, 512],
              quality: 82,
            })
          );
        } catch (texErr) {
          console.warn(`[warn] textureCompress skipped on ${rel}:`, texErr instanceof Error ? texErr.message : texErr);
        }
      }

      await doc.transform(
        quantize(),
        meshopt({ encoder: MeshoptEncoder, level: 'medium' })
      );

      const outBin = await io.writeBinary(doc);
      if (outBin.byteLength < beforeBytes || FORCE) {
        fs.writeFileSync(file, outBin);
        totalAfter += outBin.byteLength;
        afterSizes.push({ rel, kb: outBin.byteLength / 1024 });
        optimizedCount++;
      } else {
        totalAfter += beforeBytes;
        afterSizes.push({ rel, kb: beforeBytes / 1024 });
      }
    } catch (err) {
      console.error(`[error] failed ${rel}:`, err instanceof Error ? err.message : err);
      totalAfter += beforeBytes;
      afterSizes.push({ rel, kb: beforeBytes / 1024 });
    }
  }

  afterSizes.sort((a, b) => b.kb - a.kb);
  const beforeMB = (totalBefore / (1024 * 1024)).toFixed(2);
  const afterMB = (totalAfter / (1024 * 1024)).toFixed(2);
  const savedPct = totalBefore > 0 ? (((totalBefore - totalAfter) / totalBefore) * 100).toFixed(1) : '0.0';

  console.log(`Processed ${files.length} GLBs (optimized: ${optimizedCount}, skipped: ${skippedCount})`);
  console.log(`Total size: ${beforeMB} MB -> ${afterMB} MB (-${savedPct}%)`);
  console.log('Top 5 largest remaining:');
  for (const item of afterSizes.slice(0, 5)) {
    console.log(`  - ${item.rel}: ${item.kb.toFixed(1)} KB`);
  }
}

void main();
