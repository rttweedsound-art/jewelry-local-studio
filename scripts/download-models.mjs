import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { MODEL_DOWNLOAD_PACKS } from '../server/comfyWorkflows.mjs';

const args = process.argv.slice(2);
const packId = args[0] || 'flux2-klein-4b';
const comfyDir = args[1] || process.env.COMFYUI_DIR || '';

if (!comfyDir) {
  console.log('Usage: npm run download-models -- <flux2-klein-4b|qwen-edit-2509> <path-to-ComfyUI>');
  console.log('\nAvailable packs:');
  for (const p of MODEL_DOWNLOAD_PACKS) {
    console.log(`  - ${p.id}: ${p.title} (${p.sizeNote})`);
  }
  process.exit(1);
}

const pack = MODEL_DOWNLOAD_PACKS.find((p) => p.id === packId);
if (!pack) {
  console.error(`Unknown pack: ${packId}`);
  process.exit(1);
}

console.log(`Downloading ${pack.title} into ${comfyDir}/models/ ...`);

for (const file of pack.files) {
  const dir = path.join(comfyDir, 'models', file.subdir);
  await fsp.mkdir(dir, { recursive: true });
  const target = path.join(dir, file.filename);
  if (fs.existsSync(target) && (await fsp.stat(target)).size > 1024 * 1024) {
    console.log(`  [skip] ${file.filename} already exists`);
    continue;
  }
  console.log(`  [get]  ${file.label}`);
  const res = await fetch(file.url, { redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status} for ${file.url}`);
  const total = Number(res.headers.get('content-length') || 0);
  let got = 0;
  let lastLog = 0;
  const part = `${target}.part`;
  const stream = Readable.fromWeb(res.body);
  stream.on('data', (chunk) => {
    got += chunk.length;
    if (Date.now() - lastLog > 1500 && total > 0) {
      lastLog = Date.now();
      process.stdout.write(`\r         ${((got / total) * 100).toFixed(1)}% (${(got / 1e9).toFixed(2)} / ${(total / 1e9).toFixed(2)} GB)`);
    }
  });
  await pipeline(stream, fs.createWriteStream(part));
  await fsp.rename(part, target);
  console.log(`\r         Done: ${file.filename}                      `);
}

console.log('\nAll model files ready!');
