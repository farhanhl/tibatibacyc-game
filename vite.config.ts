import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path, { resolve } from 'node:path';
import { defineConfig, Plugin } from 'vite';

const ASSET_EXTS = new Set(['.glb', '.mp3', '.ogg', '.webp', '.png', '.jpg', '.jpeg', '.svg', '.wasm', '.js']);
const ASSET_ROOT_DIRS = ['assets', 'models', 'draco'];

function buildAssetManifest(publicDir: string): { version: string; files: Record<string, string> } {
  const files: Record<string, string> = {};
  const walk = (absDir: string): void => {
    if (!fs.existsSync(absDir)) return;
    for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
      const full = path.join(absDir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (entry.isFile() && ASSET_EXTS.has(path.extname(entry.name).toLowerCase())) {
        const rel = '/' + path.relative(publicDir, full).split(path.sep).join('/');
        const hash = createHash('sha256').update(fs.readFileSync(full)).digest('hex').slice(0, 8);
        files[rel] = hash;
      }
    }
  };

  for (const sub of ASSET_ROOT_DIRS) {
    walk(path.join(publicDir, sub));
  }

  const sortedKeys = Object.keys(files).sort();
  const sortedFiles: Record<string, string> = {};
  const combined = createHash('sha256');
  for (const k of sortedKeys) {
    sortedFiles[k] = files[k];
    combined.update(`${k}:${files[k]};`);
  }

  return {
    version: combined.digest('hex').slice(0, 12),
    files: sortedFiles,
  };
}

function assetManifestPlugin(): Plugin {
  const rootDir = __dirname;
  const publicDir = resolve(rootDir, 'public');
  let outDir = resolve(rootDir, 'dist');

  return {
    name: 'tibatiba-asset-manifest',
    configResolved(config) {
      outDir = resolve(config.root, config.build.outDir);
    },
    configureServer(server) {
      server.middlewares.use('/asset-manifest.json', (_req, res) => {
        const manifest = buildAssetManifest(publicDir);
        res.statusCode = 200;
        res.setHeader('Content-Type', 'application/json; charset=utf-8');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(manifest));
      });
    },
    closeBundle() {
      if (!fs.existsSync(outDir)) return;
      const manifest = buildAssetManifest(publicDir);
      fs.writeFileSync(resolve(outDir, 'asset-manifest.json'), JSON.stringify(manifest));
    },
  };
}

export default defineConfig({
  plugins: [assetManifestPlugin()],
  build: {
    rollupOptions: {
      input: {
        main: resolve(__dirname, 'index.html'),
        admin: resolve(__dirname, 'admin.html'),
      },
    },
  },
});
