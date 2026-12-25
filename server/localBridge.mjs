import { execFile, spawn } from 'node:child_process';
import fs from 'node:fs';
import fsp from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { promisify } from 'node:util';
import {
  LOCAL_WORKFLOW_PRESETS,
  MODEL_DOWNLOAD_PACKS,
  analyzeComfyWorkflow,
  getTemplateWorkflow,
  prepareComfyWorkflow,
} from './comfyWorkflows.mjs';

const execFileAsync = promisify(execFile);

export function getDataDir() {
  const override = process.env.JEWELRY_STUDIO_DATA_DIR;
  if (override && override.trim()) return path.resolve(override.trim());
  return path.join(os.homedir(), 'JewelryLocalStudio');
}

function getGalleryDir() {
  return path.join(getDataDir(), 'gallery');
}

function getLibraryPath() {
  return path.join(getDataDir(), 'library.json');
}

function getSettingsPath() {
  return path.join(getDataDir(), 'settings.json');
}

async function ensureDirs() {
  await fsp.mkdir(getGalleryDir(), { recursive: true });
}

const DEFAULT_SETTINGS = {
  lang: 'th',
  renderEngine: 'offline', // 'offline' | 'comfyui'
  comfyUrl: 'http://127.0.0.1:8188',
  comfyDir: '',
  comfyPython: '',
  comfyPreset: 'flux2-klein',
  comfySteps: 4,
  comfyCfg: 1.0,
  comfySeed: -1,
  comfyUnet: '',
  comfyClip: '',
  comfyVae: '',
  comfyCustomJson: '',
  watermarkEnabled: false,
  watermarkText: '',
  watermarkOpacity: 0.55,
  watermarkPosition: 'bottom-right',
};

const DEFAULT_FOLDERS = [
  { id: 'collection-default', name: 'Collection', nameTh: 'คอลเลกชัน', createdAt: 1 },
  { id: 'social-ads', name: 'Social Ads', nameTh: 'โพสต์โซเชียล', createdAt: 2 },
];

export async function loadSettings() {
  await ensureDirs();
  try {
    const raw = await fsp.readFile(getSettingsPath(), 'utf8');
    const parsed = JSON.parse(raw);
    return { ...DEFAULT_SETTINGS, ...parsed };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export async function saveSettings(patch = {}) {
  const current = await loadSettings();
  const next = { ...current, ...patch };
  await fsp.writeFile(getSettingsPath(), JSON.stringify(next, null, 2), 'utf8');
  return next;
}

function normalizeLocalUrl(raw) {
  let trimmed = String(raw || 'http://127.0.0.1:8188').trim();
  if (!trimmed) trimmed = 'http://127.0.0.1:8188';
  if (!/^https?:\/\//i.test(trimmed)) trimmed = `http://${trimmed}`;
  const parsed = new URL(trimmed);
  parsed.hash = '';
  return parsed.toString().replace(/\/+$/, '');
}

export async function detectSystemGpu() {
  const platform = process.platform;
  const arch = process.arch;
  const systemRamGb = Number((os.totalmem() / 1024 ** 3).toFixed(1));
  const cpuModel = os.cpus()?.[0]?.model || 'CPU';

  // Try NVIDIA GPU via nvidia-smi
  try {
    const { stdout } = await execFileAsync(
      'nvidia-smi',
      ['--query-gpu=name,memory.total,memory.free', '--format=csv,noheader,nounits'],
      { timeout: 2500 }
    );
    const line = stdout.trim().split(/\r?\n/)[0];
    if (line) {
      const [nameRaw, totalRaw, freeRaw] = line.split(',').map((s) => s.trim());
      const vramTotalGb = Number((Number(totalRaw) / 1024).toFixed(1));
      const vramFreeGb = Number((Number(freeRaw) / 1024).toFixed(1));
      const recommendedPreset = vramTotalGb >= 14 ? 'qwen-edit-2509' : 'flux2-klein';
      return {
        detected: true,
        vendor: 'NVIDIA',
        name: nameRaw || 'NVIDIA GPU',
        vramTotalGb: Number.isFinite(vramTotalGb) ? vramTotalGb : null,
        vramFreeGb: Number.isFinite(vramFreeGb) ? vramFreeGb : null,
        systemRamGb,
        cpuModel,
        platform,
        arch,
        recommendedPreset,
      };
    }
  } catch {
    // nvidia-smi not installed or no NVIDIA GPU
  }

  // Try macOS Apple Silicon / Metal GPU
  if (platform === 'darwin') {
    try {
      const { stdout } = await execFileAsync('system_profiler', ['SPDisplaysDataType'], {
        timeout: 3000,
      });
      const chipMatch = stdout.match(/Chipset Model:\s*(.+)/i);
      const name = chipMatch ? chipMatch[1].trim() : 'Apple GPU (Metal)';
      return {
        detected: true,
        vendor: 'Apple',
        name,
        vramTotalGb: systemRamGb,
        vramFreeGb: null,
        systemRamGb,
        cpuModel,
        platform,
        arch,
        recommendedPreset: systemRamGb >= 24 ? 'flux2-klein' : 'offline',
      };
    } catch {
      // Fallback below
    }
  }

  return {
    detected: false,
    vendor: 'CPU',
    name: cpuModel,
    vramTotalGb: null,
    vramFreeGb: null,
    systemRamGb,
    cpuModel,
    platform,
    arch,
    recommendedPreset: 'offline',
  };
}

function summarizeSystemStats(stats) {
  const version = stats?.system?.comfyui_version || stats?.system?.version || 'ComfyUI';
  const dev = Array.isArray(stats?.devices) ? stats.devices[0] : null;
  const gpuName = dev?.name || dev?.type || 'Local Compute';
  const vramGb =
    typeof dev?.vram_total === 'number' && dev.vram_total > 0
      ? Number((dev.vram_total / 1024 ** 3).toFixed(1))
      : null;
  const vramFreeGb =
    typeof dev?.vram_free === 'number' && dev.vram_free > 0
      ? Number((dev.vram_free / 1024 ** 3).toFixed(1))
      : null;
  return { comfyVersion: version, gpuName, vramGb, vramFreeGb };
}

export async function testComfy(comfyUrl) {
  const url = normalizeLocalUrl(comfyUrl);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 6000);
  try {
    const res = await fetch(`${url}/system_stats`, {
      method: 'GET',
      signal: controller.signal,
    });
    if (!res.ok) throw new Error(`ComfyUI responded with HTTP ${res.status}`);
    const stats = await res.json();
    return { ok: true, url, ...summarizeSystemStats(stats) };
  } finally {
    clearTimeout(timer);
  }
}

function extractComboList(infoJson, nodeKey, inputKey) {
  const spec = infoJson?.[nodeKey]?.input?.required?.[inputKey];
  if (Array.isArray(spec) && Array.isArray(spec[0])) {
    return spec[0].filter((x) => typeof x === 'string');
  }
  return [];
}

export async function scanComfyModels(comfyUrl) {
  const url = normalizeLocalUrl(comfyUrl);
  const fetchOne = async (nodeName) => {
    try {
      const res = await fetch(`${url}/object_info/${encodeURIComponent(nodeName)}`);
      if (!res.ok) return {};
      return await res.json();
    } catch {
      return {};
    }
  };
  const [unetInfo, clipInfo, vaeInfo, ckptInfo] = await Promise.all([
    fetchOne('UNETLoader'),
    fetchOne('CLIPLoader'),
    fetchOne('VAELoader'),
    fetchOne('CheckpointLoaderSimple'),
  ]);
  return {
    ok: true,
    unets: extractComboList(unetInfo, 'UNETLoader', 'unet_name'),
    clips: extractComboList(clipInfo, 'CLIPLoader', 'clip_name'),
    vaes: extractComboList(vaeInfo, 'VAELoader', 'vae_name'),
    checkpoints: extractComboList(ckptInfo, 'CheckpointLoaderSimple', 'ckpt_name'),
  };
}

// ---------- Managed ComfyUI Child Process ----------
let comfyProc = null;
let comfyLogs = [];
let comfyProcStartedAt = null;
let comfyProcDir = '';

function pushComfyLog(chunk) {
  const lines = String(chunk || '')
    .split(/\r?\n/)
    .filter((l) => l.length > 0);
  comfyLogs.push(...lines);
  if (comfyLogs.length > 140) comfyLogs = comfyLogs.slice(-140);
}

export function getComfyProcessStatus() {
  return {
    running: Boolean(comfyProc && comfyProc.exitCode === null),
    pid: comfyProc?.pid || null,
    startedAt: comfyProcStartedAt,
    comfyDir: comfyProcDir,
    logs: comfyLogs.slice(-80),
  };
}

export async function launchComfyProcess({ comfyDir, comfyPython, comfyUrl } = {}) {
  if (comfyProc && comfyProc.exitCode === null) {
    return { ok: true, alreadyRunning: true, ...getComfyProcessStatus() };
  }
  const cleanDir = String(comfyDir || '').trim();
  if (!cleanDir) throw new Error('กรุณาระบุโฟลเดอร์ที่ติดตั้ง ComfyUI ก่อนกดเริ่ม');

  const mainPy = path.join(cleanDir, 'main.py');
  if (!fs.existsSync(mainPy)) {
    throw new Error(`ไม่พบไฟล์ main.py ในโฟลเดอร์: ${cleanDir}`);
  }

  let port = '8188';
  try {
    const u = new URL(normalizeLocalUrl(comfyUrl));
    port = u.port || (u.protocol === 'https:' ? '443' : '8188');
  } catch {
    port = '8188';
  }

  const candidates = [];
  if (comfyPython && String(comfyPython).trim()) {
    candidates.push(String(comfyPython).trim());
  }
  // Common portable / venv locations
  candidates.push(
    path.join(cleanDir, 'venv', 'Scripts', 'python.exe'),
    path.join(cleanDir, '.venv', 'Scripts', 'python.exe'),
    path.resolve(cleanDir, '..', 'python_embeded', 'python.exe'),
    path.join(cleanDir, 'venv', 'bin', 'python'),
    path.join(cleanDir, '.venv', 'bin', 'python'),
    process.platform === 'win32' ? 'python' : 'python3'
  );

  const pythonExe = candidates.find((p) => p === 'python' || p === 'python3' || fs.existsSync(p));
  comfyLogs = [];
  comfyProcDir = cleanDir;
  comfyProcStartedAt = Date.now();
  pushComfyLog(`[Launcher] Starting ComfyUI with ${pythonExe} main.py --listen 127.0.0.1 --port ${port}`);

  comfyProc = spawn(
    pythonExe,
    ['main.py', '--listen', '127.0.0.1', '--port', port, '--enable-cors-header', '*'],
    {
      cwd: cleanDir,
      stdio: ['ignore', 'pipe', 'pipe'],
      windowsHide: false,
    }
  );
  comfyProc.stdout.on('data', pushComfyLog);
  comfyProc.stderr.on('data', pushComfyLog);
  comfyProc.on('exit', (code) => {
    pushComfyLog(`[Launcher] ComfyUI exited with code ${code}`);
    comfyProc = null;
  });
  comfyProc.on('error', (err) => {
    pushComfyLog(`[Launcher] Failed to start: ${err.message}`);
    comfyProc = null;
  });

  return { ok: true, ...getComfyProcessStatus() };
}

export async function stopComfyProcess() {
  if (!comfyProc || comfyProc.exitCode !== null) {
    comfyProc = null;
    return { ok: true, running: false, logs: comfyLogs.slice(-80) };
  }
  const proc = comfyProc;
  comfyProc = null;
  try {
    proc.kill('SIGTERM');
    setTimeout(() => {
      try {
        if (proc.exitCode === null) proc.kill('SIGKILL');
      } catch {
        // already exited
      }
    }, 3000);
  } catch {
    // ignore
  }
  pushComfyLog('[Launcher] Stopped ComfyUI process');
  return { ok: true, running: false, logs: comfyLogs.slice(-80) };
}

// ---------- Open-Weight Model Downloader ----------
let downloadState = {
  active: false,
  packId: '',
  currentFile: '',
  fileIndex: 0,
  totalFiles: 0,
  bytesDownloaded: 0,
  bytesTotal: 0,
  percent: 0,
  error: '',
  done: false,
};
let downloadAbort = null;

export function getModelDownloadStatus() {
  return { ...downloadState };
}

export function cancelModelDownload() {
  if (downloadAbort) {
    downloadAbort.abort();
    downloadAbort = null;
  }
  downloadState = { ...downloadState, active: false, error: 'Cancelled by user' };
  return { ...downloadState };
}

export async function startModelDownload({ packId, comfyDir }, onProgress) {
  if (downloadState.active) {
    throw new Error('กำลังดาวน์โหลดไฟล์โมเดลอยู่ กรุณารอสักครู่หรือกดยกเลิกก่อน');
  }
  const pack = MODEL_DOWNLOAD_PACKS.find((p) => p.id === packId);
  if (!pack) throw new Error(`Unknown model pack: ${packId}`);
  const cleanDir = String(comfyDir || '').trim();
  if (!cleanDir) throw new Error('กรุณาระบุโฟลเดอร์ ComfyUI ก่อนดาวน์โหลดโมเดล');

  const controller = new AbortController();
  downloadAbort = controller;
  downloadState = {
    active: true,
    packId: pack.id,
    currentFile: '',
    fileIndex: 0,
    totalFiles: pack.files.length,
    bytesDownloaded: 0,
    bytesTotal: 0,
    percent: 0,
    error: '',
    done: false,
  };
  onProgress?.({ ...downloadState });

  (async () => {
    try {
      for (let i = 0; i < pack.files.length; i++) {
        const file = pack.files[i];
        const targetDir = path.join(cleanDir, 'models', file.subdir);
        await fsp.mkdir(targetDir, { recursive: true });
        const targetPath = path.join(targetDir, file.filename);
        if (fs.existsSync(targetPath)) {
          const stat = await fsp.stat(targetPath);
          if (stat.size > 1024 * 1024) {
            downloadState = {
              ...downloadState,
              fileIndex: i + 1,
              currentFile: `${file.filename} (มีอยู่แล้ว)`,
              percent: Math.round(((i + 1) / pack.files.length) * 100),
            };
            onProgress?.({ ...downloadState });
            continue;
          }
        }

        downloadState = {
          ...downloadState,
          fileIndex: i + 1,
          currentFile: file.filename,
          bytesDownloaded: 0,
          bytesTotal: 0,
        };
        onProgress?.({ ...downloadState });

        const res = await fetch(file.url, { signal: controller.signal, redirect: 'follow' });
        if (!res.ok) throw new Error(`Download failed (${res.status}) for ${file.filename}`);
        const total = Number(res.headers.get('content-length') || 0);
        let received = 0;
        const partPath = `${targetPath}.part`;
        const ws = fs.createWriteStream(partPath);

        const reader = Readable.fromWeb(res.body);
        reader.on('data', (chunk) => {
          received += chunk.length;
          const filePct = total > 0 ? received / total : 0;
          downloadState = {
            ...downloadState,
            bytesDownloaded: received,
            bytesTotal: total,
            percent: Math.min(99, Math.round(((i + filePct) / pack.files.length) * 100)),
          };
          onProgress?.({ ...downloadState });
        });

        await pipeline(reader, ws);
        await fsp.rename(partPath, targetPath);
      }

      downloadState = {
        ...downloadState,
        active: false,
        done: true,
        percent: 100,
        currentFile: 'Complete',
      };
      onProgress?.({ ...downloadState });
    } catch (err) {
      downloadState = {
        ...downloadState,
        active: false,
        error: err?.name === 'AbortError' ? 'Cancelled' : err?.message || 'Download error',
      };
      onProgress?.({ ...downloadState });
    } finally {
      downloadAbort = null;
    }
  })();

  return { ok: true, status: { ...downloadState } };
}

// ---------- ComfyUI Generation Engine (Direct Node HTTP, Zero CORS) ----------
function parseDataUrl(dataUrl) {
  const m = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/);
  if (!m) return null;
  return { mimeType: m[1], base64: m[2] };
}

function extFromMime(mime) {
  if (mime === 'image/png') return 'png';
  if (mime === 'image/webp') return 'webp';
  return 'jpg';
}

function formatComfyNodeErrors(payload) {
  if (!payload || typeof payload !== 'object') return '';
  const parts = [];
  if (payload.error?.message) parts.push(payload.error.message);
  else if (typeof payload.error === 'string') parts.push(payload.error);
  if (payload.node_errors && typeof payload.node_errors === 'object') {
    for (const [nodeId, errObj] of Object.entries(payload.node_errors)) {
      const cls = errObj?.class_type || `Node ${nodeId}`;
      const details = (errObj?.errors || [])
        .map((e) => e?.message || e?.details || JSON.stringify(e))
        .filter(Boolean)
        .join('; ');
      if (details) parts.push(`${cls} (#${nodeId}): ${details}`);
    }
  }
  return parts.join(' | ').slice(0, 420);
}

function extractExecutionError(entry) {
  const messages = entry?.status?.messages;
  if (!Array.isArray(messages)) return 'ComfyUI execution failed';
  for (const item of messages) {
    if (Array.isArray(item) && item[0] === 'execution_error' && item[1]) {
      const info = item[1];
      const where = info.node_type ? `${info.node_type}: ` : '';
      return `${where}${info.exception_message || info.exception_type || 'Execution error'}`.slice(0, 360);
    }
  }
  return 'ComfyUI execution failed';
}

function findOutputImageInfo(entry) {
  const outputs = entry?.outputs;
  if (!outputs || typeof outputs !== 'object') return null;
  let tempImg = null;
  for (const nodeOut of Object.values(outputs)) {
    const images = nodeOut?.images;
    if (!Array.isArray(images)) continue;
    for (const img of images) {
      if (!img?.filename) continue;
      if (img.type === 'output' || !img.type) return img;
      if (!tempImg && img.type === 'temp') tempImg = img;
    }
  }
  return tempImg;
}

export async function generateWithComfy({
  comfyUrl,
  preset = 'flux2-klein',
  customJson = '',
  prompt,
  jewelryDataUrl,
  referenceDataUrl,
  aspectRatio = '1:1',
  steps,
  cfg,
  seed,
  unetName,
  clipName,
  vaeName,
  onProgress,
}) {
  const url = normalizeLocalUrl(comfyUrl);
  const activeWorkflowInput =
    customJson && customJson.trim() ? customJson.trim() : getTemplateWorkflow(preset);
  const analysis = analyzeComfyWorkflow(activeWorkflowInput);
  if (!analysis.valid) throw new Error(analysis.errorMessage);

  const jewel = parseDataUrl(jewelryDataUrl);
  if (!jewel) throw new Error('Invalid jewelry image');
  const ref = parseDataUrl(referenceDataUrl);

  const uploadImg = async (parsed, prefix) => {
    const buf = Buffer.from(parsed.base64, 'base64');
    const fname = `${prefix}.${extFromMime(parsed.mimeType)}`;
    const form = new FormData();
    form.append('image', new Blob([buf], { type: parsed.mimeType }), fname);
    form.append('overwrite', 'true');
    const res = await fetch(`${url}/upload/image`, { method: 'POST', body: form });
    if (!res.ok) {
      const txt = await res.text().catch(() => '');
      throw new Error(txt || `Upload failed (${res.status})`);
    }
    const json = await res.json();
    return json?.name || fname;
  };

  onProgress?.({ stage: 'uploading' });
  const jewelryFilename = await uploadImg(jewel, 'jewelry_local_input');
  const referenceFilename = ref ? await uploadImg(ref, 'jewelry_local_ref') : jewelryFilename;

  const { workflow, seedUsed } = prepareComfyWorkflow(activeWorkflowInput, {
    jewelryFilename,
    referenceFilename,
    prompt,
    aspectRatio,
    seed,
    steps,
    cfg,
    unetName,
    clipName,
    vaeName,
  });

  onProgress?.({ stage: 'queueing' });
  const clientId = `jls-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
  const queueRes = await fetch(`${url}/prompt`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ prompt: workflow, client_id: clientId }),
  });
  const queueJson = await queueRes.json().catch(() => ({}));
  if (!queueRes.ok) {
    throw new Error(formatComfyNodeErrors(queueJson) || `ComfyUI queue error (${queueRes.status})`);
  }
  const promptId = queueJson?.prompt_id;
  if (!promptId) throw new Error('ComfyUI did not return prompt_id');

  const startMs = Date.now();
  const maxWaitMs = 300000;
  let completedEntry = null;

  while (Date.now() - startMs < maxWaitMs) {
    const elapsedSec = Math.max(1, Math.round((Date.now() - startMs) / 1000));
    onProgress?.({ stage: 'rendering', elapsedSec, promptId });
    await new Promise((r) => setTimeout(r, 1200));
    const histRes = await fetch(`${url}/history/${encodeURIComponent(promptId)}`);
    if (!histRes.ok) continue;
    const histJson = await histRes.json().catch(() => ({}));
    const entry = histJson?.[promptId];
    if (entry) {
      if (entry.status?.status_str === 'error') {
        throw new Error(extractExecutionError(entry));
      }
      if (entry.status?.completed || (entry.outputs && Object.keys(entry.outputs).length > 0)) {
        completedEntry = entry;
        break;
      }
    }
  }

  if (!completedEntry) throw new Error('Timed out waiting for ComfyUI render (300s)');
  const outputImg = findOutputImageInfo(completedEntry);
  if (!outputImg) throw new Error('ComfyUI completed without an output image (add SaveImage node)');

  onProgress?.({ stage: 'fetching', promptId });
  const params = new URLSearchParams({
    filename: outputImg.filename,
    subfolder: outputImg.subfolder || '',
    type: outputImg.type || 'output',
  });
  const viewRes = await fetch(`${url}/view?${params.toString()}`);
  if (!viewRes.ok) throw new Error(`Failed to fetch output image (${viewRes.status})`);
  const ct = (viewRes.headers.get('content-type') || 'image/png').split(';')[0];
  const arr = await viewRes.arrayBuffer();
  const imageDataUrl = `data:${ct};base64,${Buffer.from(arr).toString('base64')}`;

  const presetMeta = LOCAL_WORKFLOW_PRESETS.find((p) => p.id === preset);
  return {
    imageDataUrl,
    modelLabel: customJson?.trim() ? 'ComfyUI · Custom' : `ComfyUI · ${presetMeta?.shortLabel || preset}`,
    seedUsed,
    promptId,
  };
}

// ---------- Real Local Disk Gallery & Collections ----------
async function readLibraryRaw() {
  await ensureDirs();
  try {
    const raw = await fsp.readFile(getLibraryPath(), 'utf8');
    const parsed = JSON.parse(raw);
    return {
      creations: Array.isArray(parsed.creations) ? parsed.creations : [],
      folders:
        Array.isArray(parsed.folders) && parsed.folders.length > 0
          ? parsed.folders
          : [...DEFAULT_FOLDERS],
    };
  } catch {
    const seed = { creations: [], folders: [...DEFAULT_FOLDERS] };
    await fsp.writeFile(getLibraryPath(), JSON.stringify(seed, null, 2), 'utf8');
    return seed;
  }
}

async function writeLibraryRaw(data) {
  await ensureDirs();
  await fsp.writeFile(getLibraryPath(), JSON.stringify(data, null, 2), 'utf8');
}

function safeBasename(name) {
  return path.basename(String(name || '')).replace(/[^a-zA-Z0-9._-]/g, '_');
}

export async function readMediaFile(filename) {
  const safe = safeBasename(filename);
  const full = path.join(getGalleryDir(), safe);
  if (!fs.existsSync(full)) return null;
  const buf = await fsp.readFile(full);
  const ext = path.extname(safe).toLowerCase();
  const mime =
    ext === '.jpg' || ext === '.jpeg'
      ? 'image/jpeg'
      : ext === '.webp'
        ? 'image/webp'
        : ext === '.svg'
          ? 'image/svg+xml'
          : 'image/png';
  return { buffer: buf, mime, fullPath: full };
}

async function hydrateCreation(item, mode = 'http') {
  const out = { ...item };
  if (mode === 'dataUrl') {
    const readAsData = async (fname) => {
      if (!fname) return '';
      const media = await readMediaFile(fname);
      if (!media) return '';
      return `data:${media.mime};base64,${media.buffer.toString('base64')}`;
    };
    out.imageUrl = await readAsData(item.fileName);
    out.thumbUrl = item.thumbName ? await readAsData(item.thumbName) : out.imageUrl;
    out.beforeUrl = item.beforeName ? await readAsData(item.beforeName) : '';
  } else {
    out.imageUrl = item.fileName ? `/local-api/media/${encodeURIComponent(item.fileName)}` : '';
    out.thumbUrl = item.thumbName
      ? `/local-api/media/${encodeURIComponent(item.thumbName)}`
      : out.imageUrl;
    out.beforeUrl = item.beforeName ? `/local-api/media/${encodeURIComponent(item.beforeName)}` : '';
  }
  out.diskPath = item.fileName ? path.join(getGalleryDir(), safeBasename(item.fileName)) : '';
  return out;
}

export async function listLibrary(urlMode = 'http') {
  const raw = await readLibraryRaw();
  const creations = await Promise.all(
    raw.creations
      .slice()
      .sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0))
      .map((item) => hydrateCreation(item, urlMode))
  );
  return {
    dataDir: getDataDir(),
    galleryDir: getGalleryDir(),
    creations,
    folders: raw.folders,
  };
}

export async function saveCreationToDisk(payload, urlMode = 'http') {
  await ensureDirs();
  const raw = await readLibraryRaw();
  const id = payload.id || `shot-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;

  const mainParsed = parseDataUrl(payload.imageDataUrl);
  if (!mainParsed) throw new Error('Invalid output image data');
  const mainExt = extFromMime(mainParsed.mimeType);
  const fileName = `${id}.${mainExt}`;
  await fsp.writeFile(path.join(getGalleryDir(), fileName), Buffer.from(mainParsed.base64, 'base64'));

  let thumbName = '';
  const thumbParsed = parseDataUrl(payload.thumbDataUrl);
  if (thumbParsed) {
    thumbName = `${id}.thumb.${extFromMime(thumbParsed.mimeType)}`;
    await fsp.writeFile(path.join(getGalleryDir(), thumbName), Buffer.from(thumbParsed.base64, 'base64'));
  }

  let beforeName = '';
  const beforeParsed = parseDataUrl(payload.beforeDataUrl);
  if (beforeParsed) {
    beforeName = `${id}.before.${extFromMime(beforeParsed.mimeType)}`;
    await fsp.writeFile(path.join(getGalleryDir(), beforeName), Buffer.from(beforeParsed.base64, 'base64'));
  }

  const record = {
    id,
    title: String(payload.title || 'Jewelry Photo'),
    mode: payload.mode || 'model',
    gender: payload.gender || '',
    placement: payload.placement || '',
    sceneId: payload.sceneId || '',
    formatId: payload.formatId || 'ig-post',
    formatLabel: payload.formatLabel || 'IG Post',
    ratio: payload.ratio || '1:1',
    width: Number(payload.width) || 1080,
    height: Number(payload.height) || 1080,
    engineLabel: String(payload.engineLabel || 'Offline Studio Pro'),
    seedUsed: payload.seedUsed ?? null,
    fileName,
    thumbName,
    beforeName,
    folderId: payload.folderId || '',
    favorite: Boolean(payload.favorite),
    createdAt: payload.createdAt || Date.now(),
  };

  raw.creations.unshift(record);
  await writeLibraryRaw(raw);
  return hydrateCreation(record, urlMode);
}

export async function updateCreationMeta(id, patch, urlMode = 'http') {
  const raw = await readLibraryRaw();
  const idx = raw.creations.findIndex((c) => c.id === id);
  if (idx === -1) return null;
  const allowed = {};
  if (typeof patch.folderId === 'string') allowed.folderId = patch.folderId;
  if (typeof patch.favorite === 'boolean') allowed.favorite = patch.favorite;
  if (typeof patch.title === 'string') allowed.title = patch.title;
  raw.creations[idx] = { ...raw.creations[idx], ...allowed };
  await writeLibraryRaw(raw);
  return hydrateCreation(raw.creations[idx], urlMode);
}

export async function deleteCreationsFromDisk(ids = []) {
  const idSet = new Set(ids);
  const raw = await readLibraryRaw();
  const removed = raw.creations.filter((c) => idSet.has(c.id));
  raw.creations = raw.creations.filter((c) => !idSet.has(c.id));
  await writeLibraryRaw(raw);

  for (const item of removed) {
    for (const f of [item.fileName, item.thumbName, item.beforeName]) {
      if (!f) continue;
      const full = path.join(getGalleryDir(), safeBasename(f));
      try {
        await fsp.unlink(full);
      } catch {
        // already removed
      }
    }
  }
  return { ok: true, deletedCount: removed.length };
}

export async function saveFolder(folder) {
  const raw = await readLibraryRaw();
  const idx = raw.folders.findIndex((f) => f.id === folder.id);
  const clean = {
    id: folder.id || `fld-${Date.now()}`,
    name: String(folder.name || 'Collection').trim() || 'Collection',
    nameTh: String(folder.nameTh || folder.name || 'คอลเลกชัน').trim() || 'คอลเลกชัน',
    createdAt: folder.createdAt || Date.now(),
  };
  if (idx >= 0) raw.folders[idx] = clean;
  else raw.folders.push(clean);
  await writeLibraryRaw(raw);
  return clean;
}

export async function deleteFolder(folderId) {
  const raw = await readLibraryRaw();
  raw.folders = raw.folders.filter((f) => f.id !== folderId);
  raw.creations = raw.creations.map((c) => (c.folderId === folderId ? { ...c, folderId: '' } : c));
  await writeLibraryRaw(raw);
  return { ok: true };
}

export async function exportPackToDir({ targetDir, packName = 'jewelry-pack', format = 'png', items = [] } = {}) {
  const ext = format === 'jpg' || format === 'jpeg' ? 'jpg' : 'png';
  const slug =
    String(packName || 'jewelry-pack')
      .toLowerCase()
      .replace(/[^a-z0-9ก-๙]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 48) || 'jewelry-pack';

  const exportDir =
    targetDir && String(targetDir).trim()
      ? path.join(path.resolve(String(targetDir).trim()), slug)
      : path.join(getDataDir(), 'exports', `${slug}-${Date.now()}`);

  await fsp.mkdir(exportDir, { recursive: true });
  const files = [];

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const parsed = parseDataUrl(item?.dataUrl);
    if (!parsed) continue;
    const rawBase = String(item?.baseName || `image-${String(i + 1).padStart(2, '0')}`).replace(
      /\.(png|jpe?g|webp)$/i,
      ''
    );
    const safeBase = safeBasename(rawBase).replace(/\.+/g, '-') || `image-${i + 1}`;
    const fileName = `${safeBase}.${ext}`;
    const fullPath = path.join(exportDir, fileName);
    await fsp.writeFile(fullPath, Buffer.from(parsed.base64, 'base64'));
    files.push(fullPath);
  }

  return { ok: true, exportDir, count: files.length, files };
}

export function getCatalogInfo() {
  return {
    presets: LOCAL_WORKFLOW_PRESETS,
    downloadPacks: MODEL_DOWNLOAD_PACKS,
  };
}
