import { app, BrowserWindow, dialog, ipcMain, shell } from 'electron';
import fs from 'node:fs/promises';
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
  saveCreationToDisk,
  saveFolder,
  saveSettings,
  scanComfyModels,
  startModelDownload,
  stopComfyProcess,
  testComfy,
  updateCreationMeta,
} from '../server/localBridge.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const APP_ROOT = path.resolve(__dirname, '..');

let mainWindow = null;

function getGalleryDir() {
  return path.join(getDataDir(), 'gallery');
}

function sendToWindow(channel, payload) {
  if (mainWindow && !mainWindow.isDestroyed() && !mainWindow.webContents.isDestroyed()) {
    mainWindow.webContents.send(channel, payload);
  }
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1380,
    height: 880,
    minWidth: 980,
    minHeight: 680,
    title: 'Jewelry Local Studio',
    backgroundColor: '#f7f6f2',
    autoHideMenuBar: true,
    show: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      webSecurity: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    mainWindow?.show();
  });

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (/^https:\/\//i.test(url)) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  const devUrl = process.env.VITE_DEV_URL;
  if (devUrl) {
    mainWindow.loadURL(devUrl);
  } else {
    mainWindow.loadFile(path.join(APP_ROOT, 'dist', 'index.html'));
  }

  mainWindow.on('closed', () => {
    mainWindow = null;
  });
}

function registerIpc() {
  ipcMain.handle('studio:bootstrap', async () => {
    const [settings, gpu, library] = await Promise.all([
      loadSettings(),
      detectSystemGpu(),
      listLibrary('dataUrl'),
    ]);
    return {
      ok: true,
      isElectron: true,
      dataDir: getDataDir(),
      galleryDir: library.galleryDir,
      settings,
      gpu,
      library,
      comfyProcess: getComfyProcessStatus(),
      downloadStatus: getModelDownloadStatus(),
      catalog: getCatalogInfo(),
    };
  });

  ipcMain.handle('studio:getGpu', async () => ({
    ok: true,
    gpu: await detectSystemGpu(),
  }));

  ipcMain.handle('studio:saveSettings', async (_event, patch) => ({
    ok: true,
    settings: await saveSettings(patch || {}),
  }));

  ipcMain.handle('studio:testComfy', async (_event, comfyUrl) => {
    try {
      return await testComfy(comfyUrl);
    } catch (err) {
      return { ok: false, error: err?.message || 'Cannot connect to ComfyUI' };
    }
  });

  ipcMain.handle('studio:scanComfyModels', async (_event, comfyUrl) => {
    try {
      return await scanComfyModels(comfyUrl);
    } catch (err) {
      return { ok: false, error: err?.message || 'Failed to scan models' };
    }
  });

  ipcMain.handle('studio:launchComfy', async (_event, payload) => {
    try {
      return await launchComfyProcess(payload || {});
    } catch (err) {
      return { ok: false, error: err?.message || 'Failed to launch ComfyUI' };
    }
  });

  ipcMain.handle('studio:stopComfy', async () => stopComfyProcess());

  ipcMain.handle('studio:getComfyStatus', async () => ({
    ok: true,
    comfyProcess: getComfyProcessStatus(),
    downloadStatus: getModelDownloadStatus(),
  }));

  ipcMain.handle('studio:startModelDownload', async (_event, payload) => {
    try {
      return await startModelDownload(payload || {}, (status) => {
        sendToWindow('studio:download-progress', status);
      });
    } catch (err) {
      return { ok: false, error: err?.message || 'Download failed' };
    }
  });

  ipcMain.handle('studio:cancelModelDownload', async () => ({
    ok: true,
    status: cancelModelDownload(),
  }));

  ipcMain.handle('studio:generateComfy', async (_event, payload) => {
    try {
      const result = await generateWithComfy({
        ...(payload || {}),
        onProgress: (info) => {
          sendToWindow('studio:comfy-progress', info);
        },
      });
      return { ok: true, ...result };
    } catch (err) {
      return { ok: false, error: err?.message || 'ComfyUI generation failed' };
    }
  });

  ipcMain.handle('studio:listLibrary', async () => ({
    ok: true,
    ...(await listLibrary('dataUrl')),
  }));

  ipcMain.handle('studio:saveCreation', async (_event, payload) => {
    try {
      const item = await saveCreationToDisk(payload || {}, 'dataUrl');
      return { ok: true, item };
    } catch (err) {
      return { ok: false, error: err?.message || 'Failed to save image' };
    }
  });

  ipcMain.handle('studio:updateCreation', async (_event, { id, patch }) => {
    try {
      const item = await updateCreationMeta(id, patch || {}, 'dataUrl');
      return { ok: true, item };
    } catch (err) {
      return { ok: false, error: err?.message || 'Failed to update item' };
    }
  });

  ipcMain.handle('studio:deleteCreations', async (_event, ids) =>
    deleteCreationsFromDisk(Array.isArray(ids) ? ids : [])
  );

  ipcMain.handle('studio:saveFolder', async (_event, folder) => ({
    ok: true,
    folder: await saveFolder(folder || {}),
  }));

  ipcMain.handle('studio:deleteFolder', async (_event, id) => deleteFolder(id));

  ipcMain.handle('studio:openGalleryFolder', async () => {
    const dir = getGalleryDir();
    await fs.mkdir(dir, { recursive: true });
    const errMsg = await shell.openPath(dir);
    return { ok: !errMsg, path: dir, error: errMsg || '' };
  });

  ipcMain.handle('studio:selectDirectory', async (_event, title) => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: title || 'Select Folder',
      properties: ['openDirectory'],
    });
    if (res.canceled || res.filePaths.length === 0) return { ok: false, canceled: true };
    return { ok: true, path: res.filePaths[0] };
  });

  ipcMain.handle('studio:selectImageFile', async (_event, title) => {
    const res = await dialog.showOpenDialog(mainWindow, {
      title: title || 'Select Image',
      properties: ['openFile'],
      filters: [{ name: 'Images', extensions: ['png', 'jpg', 'jpeg', 'webp'] }],
    });
    if (res.canceled || res.filePaths.length === 0) return { ok: false, canceled: true };
    const filePath = res.filePaths[0];
    const buf = await fs.readFile(filePath);
    const ext = path.extname(filePath).toLowerCase();
    const mime =
      ext === '.png' ? 'image/png' : ext === '.webp' ? 'image/webp' : 'image/jpeg';
    return {
      ok: true,
      filename: path.basename(filePath),
      path: filePath,
      dataUrl: `data:${mime};base64,${buf.toString('base64')}`,
    };
  });

  ipcMain.handle('studio:saveImageDialog', async (_event, { dataUrl, defaultName, format }) => {
    const ext = format === 'jpg' || format === 'jpeg' ? 'jpg' : 'png';
    const match = String(dataUrl || '').match(/^data:([^;]+);base64,(.+)$/);
    if (!match) return { ok: false, error: 'Invalid image data' };
    const safeName = defaultName || `jewelry-studio.${ext}`;
    const res = await dialog.showSaveDialog(mainWindow, {
      title: 'Save Jewelry Photo',
      defaultPath: path.join(getGalleryDir(), safeName),
      filters: [
        ext === 'jpg'
          ? { name: 'JPEG Image', extensions: ['jpg', 'jpeg'] }
          : { name: 'PNG Image', extensions: ['png'] },
      ],
    });
    if (res.canceled || !res.filePath) return { ok: false, canceled: true };
    await fs.writeFile(res.filePath, Buffer.from(match[2], 'base64'));
    return { ok: true, path: res.filePath };
  });

  ipcMain.handle('studio:exportPack', async (_event, payload) => {
    try {
      const res = await dialog.showOpenDialog(mainWindow, {
        title: 'Choose Folder to Export Listing Pack',
        properties: ['openDirectory', 'createDirectory'],
      });
      if (res.canceled || res.filePaths.length === 0) return { ok: false, canceled: true };
      const out = await exportPackToDir({
        ...(payload || {}),
        targetDir: res.filePaths[0],
      });
      if (out?.ok && out.exportDir) {
        shell.openPath(out.exportDir).catch(() => {});
      }
      return out;
    } catch (err) {
      return { ok: false, error: err?.message || 'Failed to export listing pack' };
    }
  });

  ipcMain.handle('studio:openExternal', async (_event, url) => {
    if (typeof url === 'string' && /^https:\/\//i.test(url)) {
      await shell.openExternal(url);
      return { ok: true };
    }
    return { ok: false };
  });
}

app.whenReady().then(() => {
  registerIpc();
  createWindow();

  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('before-quit', () => {
  stopComfyProcess().catch(() => {});
});

app.on('window-all-closed', () => {
  stopComfyProcess().catch(() => {});
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
