import http from 'node:http';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  cancelModelDownload,
  deleteCreationsFromDisk,
  deleteFolder,
  detectSystemGpu,
  exportPackToDir,
  generateWithComfy,
  getCatalogInfo,
  getComfyProcessStatus,
  getDataDir,
  getModelDownloadStatus,
  launchComfyProcess,
  listLibrary,
  loadSettings,
  readMediaFile,
  saveCreationToDisk,
  saveFolder,
  saveSettings,
  scanComfyModels,
  startModelDownload,
  stopComfyProcess,
  testComfy,
  updateCreationMeta,
} from './localBridge.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DIST_DIR = path.resolve(__dirname, '..', 'dist');

function readJson(req) {
  return new Promise((resolve, reject) => {
    let raw = '';
    req.on('data', (chunk) => {
      raw += chunk;
      if (raw.length > 40 * 1024 * 1024) {
        reject(new Error('Request payload too large'));
        req.destroy();
      }
    });
    req.on('end', () => {
      try {
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, payload, status = 200) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(payload));
}

export async function handleLocalApiRequest(req, res) {
  const url = new URL(req.url || '/', 'http://127.0.0.1');
  const route = url.pathname;

  try {
    if (route === '/local-api/bootstrap' && req.method === 'GET') {
      const [settings, gpu, library] = await Promise.all([
        loadSettings(),
        detectSystemGpu(),
        listLibrary('http'),
      ]);
      sendJson(res, {
        ok: true,
        dataDir: getDataDir(),
        galleryDir: library.galleryDir,
        settings,
        gpu,
        library,
        comfyProcess: getComfyProcessStatus(),
        downloadStatus: getModelDownloadStatus(),
        catalog: getCatalogInfo(),
      });
      return true;
    }

    if (route === '/local-api/gpu' && req.method === 'GET') {
      sendJson(res, { ok: true, gpu: await detectSystemGpu() });
      return true;
    }

    if (route === '/local-api/settings' && req.method === 'POST') {
      const body = await readJson(req);
      const settings = await saveSettings(body);
      sendJson(res, { ok: true, settings });
      return true;
    }

    if (route === '/local-api/comfy/test' && req.method === 'POST') {
      const body = await readJson(req);
      const result = await testComfy(body.comfyUrl);
      sendJson(res, result);
      return true;
    }

    if (route === '/local-api/comfy/models' && req.method === 'POST') {
      const body = await readJson(req);
      const result = await scanComfyModels(body.comfyUrl);
      sendJson(res, result);
      return true;
    }

    if (route === '/local-api/comfy/launch' && req.method === 'POST') {
      const body = await readJson(req);
      const result = await launchComfyProcess(body);
      sendJson(res, result);
      return true;
    }

    if (route === '/local-api/comfy/stop' && req.method === 'POST') {
      sendJson(res, await stopComfyProcess());
      return true;
    }

    if (route === '/local-api/comfy/status' && req.method === 'GET') {
      sendJson(res, {
        ok: true,
        comfyProcess: getComfyProcessStatus(),
        downloadStatus: getModelDownloadStatus(),
      });
      return true;
    }

    if (route === '/local-api/comfy/download' && req.method === 'POST') {
      const body = await readJson(req);
      if (body.action === 'cancel') {
        sendJson(res, { ok: true, status: cancelModelDownload() });
      } else {
        sendJson(res, await startModelDownload(body));
      }
      return true;
    }

    if (route === '/local-api/comfy/generate' && req.method === 'POST') {
      const body = await readJson(req);
      const result = await generateWithComfy(body);
      sendJson(res, { ok: true, ...result });
      return true;
    }

    if (route === '/local-api/library' && req.method === 'GET') {
      sendJson(res, { ok: true, ...(await listLibrary('http')) });
      return true;
    }

    if (route === '/local-api/library/save' && req.method === 'POST') {
      const body = await readJson(req);
      const item = await saveCreationToDisk(body, 'http');
      sendJson(res, { ok: true, item });
      return true;
    }

    if (route === '/local-api/library/update' && req.method === 'POST') {
      const body = await readJson(req);
      const item = await updateCreationMeta(body.id, body.patch || {}, 'http');
      sendJson(res, { ok: true, item });
      return true;
    }

    if (route === '/local-api/library/delete' && req.method === 'POST') {
      const body = await readJson(req);
      sendJson(res, await deleteCreationsFromDisk(body.ids || []));
      return true;
    }

    if (route === '/local-api/folders/save' && req.method === 'POST') {
      const body = await readJson(req);
      sendJson(res, { ok: true, folder: await saveFolder(body) });
      return true;
    }

    if (route === '/local-api/folders/delete' && req.method === 'POST') {
      const body = await readJson(req);
      sendJson(res, await deleteFolder(body.id));
      return true;
    }

    if (route === '/local-api/export-pack' && req.method === 'POST') {
      const body = await readJson(req);
      sendJson(res, await exportPackToDir(body));
      return true;
    }

    if (route.startsWith('/local-api/media/') && req.method === 'GET') {
      const fname = decodeURIComponent(route.slice('/local-api/media/'.length));
      const media = await readMediaFile(fname);
      if (!media) {
        sendJson(res, { error: 'File not found' }, 404);
        return true;
      }
      res.statusCode = 200;
      res.setHeader('Content-Type', media.mime);
      res.setHeader('Cache-Control', 'public, max-age=3600');
      res.end(media.buffer);
      return true;
    }

    if (route.startsWith('/local-api/')) {
      sendJson(res, { error: `Unknown local API route: ${route}` }, 404);
      return true;
    }

    return false;
  } catch (err) {
    sendJson(res, { ok: false, error: err?.message || 'Local server error' }, 500);
    return true;
  }
}

function contentTypeFor(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  const map = {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.mjs': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.png': 'image/png',
    '.jpg': 'image/jpeg',
    '.jpeg': 'image/jpeg',
    '.webp': 'image/webp',
    '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon',
  };
  return map[ext] || 'application/octet-stream';
}

// Run standalone HTTP server when executed directly
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  const PORT = Number(process.env.PORT || 4173);
  const server = http.createServer(async (req, res) => {
    const handled = await handleLocalApiRequest(req, res);
    if (handled) return;

    const urlPath = (req.url || '/').split('?')[0];
    let target = path.join(DIST_DIR, urlPath === '/' ? 'index.html' : urlPath);
    if (!target.startsWith(DIST_DIR)) {
      res.statusCode = 403;
      res.end('Forbidden');
      return;
    }
    if (!fs.existsSync(target) || fs.statSync(target).isDirectory()) {
      target = path.join(DIST_DIR, 'index.html');
    }
    try {
      const data = await fsp.readFile(target);
      res.statusCode = 200;
      res.setHeader('Content-Type', contentTypeFor(target));
      res.end(data);
    } catch {
      res.statusCode = 404;
      res.end('Run npm run build first');
    }
  });

  server.listen(PORT, '127.0.0.1', () => {
    console.log(`\n  Jewelry Local Studio running locally at http://127.0.0.1:${PORT}`);
    console.log(`  Gallery saved on disk at: ${path.join(getDataDir(), 'gallery')}\n`);
  });
}
