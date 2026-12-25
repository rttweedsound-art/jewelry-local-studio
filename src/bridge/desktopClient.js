const api = typeof window !== 'undefined' ? window.desktopAPI : null;

export const isElectronApp = Boolean(api?.isElectron);

async function httpJson(url, options = {}) {
  const res = await fetch(url, {
    headers: { 'Content-Type': 'application/json', ...(options.headers || {}) },
    ...options,
  });
  const json = await res.json().catch(() => ({}));
  if (!res.ok && json.ok !== false) {
    throw new Error(json.error || `HTTP ${res.status}`);
  }
  return json;
}

function triggerBrowserDownload(dataUrl, filename) {
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
}

function pickFileViaBrowser(accept = 'image/*') {
  return new Promise((resolve) => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.onchange = () => {
      const file = input.files?.[0];
      if (!file) {
        resolve({ ok: false, canceled: true });
        return;
      }
      const reader = new FileReader();
      reader.onload = () => {
        resolve({
          ok: true,
          filename: file.name,
          path: file.name,
          dataUrl: String(reader.result || ''),
        });
      };
      reader.onerror = () => resolve({ ok: false, error: 'Failed to read file' });
      reader.readAsDataURL(file);
    };
    input.click();
  });
}

export const desktopClient = {
  isElectron: isElectronApp,

  async bootstrap() {
    if (api) return api.bootstrap();
    return httpJson('/local-api/bootstrap');
  },

  async getGpu() {
    if (api) return api.getGpu();
    return httpJson('/local-api/gpu');
  },

  async saveSettings(patch) {
    if (api) return api.saveSettings(patch);
    return httpJson('/local-api/settings', {
      method: 'POST',
      body: JSON.stringify(patch || {}),
    });
  },

  async testComfy(comfyUrl) {
    if (api) return api.testComfy(comfyUrl);
    return httpJson('/local-api/comfy/test', {
      method: 'POST',
      body: JSON.stringify({ comfyUrl }),
    });
  },

  async scanComfyModels(comfyUrl) {
    if (api) return api.scanComfyModels(comfyUrl);
    return httpJson('/local-api/comfy/models', {
      method: 'POST',
      body: JSON.stringify({ comfyUrl }),
    });
  },

  async launchComfy(payload) {
    if (api) return api.launchComfy(payload);
    return httpJson('/local-api/comfy/launch', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  },

  async stopComfy() {
    if (api) return api.stopComfy();
    return httpJson('/local-api/comfy/stop', { method: 'POST' });
  },

  async getComfyStatus() {
    if (api) return api.getComfyStatus();
    return httpJson('/local-api/comfy/status');
  },

  async startModelDownload(payload) {
    if (api) return api.startModelDownload(payload);
    return httpJson('/local-api/comfy/download', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  },

  async cancelModelDownload() {
    if (api) return api.cancelModelDownload();
    return httpJson('/local-api/comfy/download', {
      method: 'POST',
      body: JSON.stringify({ action: 'cancel' }),
    });
  },

  async generateComfy(payload) {
    if (api) return api.generateComfy(payload);
    return httpJson('/local-api/comfy/generate', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  },

  async listLibrary() {
    if (api) return api.listLibrary();
    return httpJson('/local-api/library');
  },

  async saveCreation(payload) {
    if (api) return api.saveCreation(payload);
    return httpJson('/local-api/library/save', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  },

  async updateCreation(id, patch) {
    if (api) return api.updateCreation(id, patch);
    return httpJson('/local-api/library/update', {
      method: 'POST',
      body: JSON.stringify({ id, patch }),
    });
  },

  async deleteCreations(ids) {
    if (api) return api.deleteCreations(ids);
    return httpJson('/local-api/library/delete', {
      method: 'POST',
      body: JSON.stringify({ ids }),
    });
  },

  async saveFolder(folder) {
    if (api) return api.saveFolder(folder);
    return httpJson('/local-api/folders/save', {
      method: 'POST',
      body: JSON.stringify(folder || {}),
    });
  },

  async deleteFolder(id) {
    if (api) return api.deleteFolder(id);
    return httpJson('/local-api/folders/delete', {
      method: 'POST',
      body: JSON.stringify({ id }),
    });
  },

  async openGalleryFolder(knownPath = '') {
    if (api) return api.openGalleryFolder();
    return { ok: false, path: knownPath, browserMode: true };
  },

  async selectDirectory(title) {
    if (api) return api.selectDirectory(title);
    return { ok: false, browserMode: true };
  },

  async selectImageFile(title) {
    if (api) return api.selectImageFile(title);
    return pickFileViaBrowser('image/png,image/jpeg,image/webp');
  },

  async saveImage({ dataUrl, defaultName, format = 'png' }) {
    if (api) return api.saveImageDialog({ dataUrl, defaultName, format });
    triggerBrowserDownload(dataUrl, defaultName || `jewelry-studio.${format}`);
    return { ok: true, browserMode: true };
  },

  async exportPack(payload) {
    if (api?.exportPack) return api.exportPack(payload);
    return httpJson('/local-api/export-pack', {
      method: 'POST',
      body: JSON.stringify(payload || {}),
    });
  },

  async openExternal(url) {
    if (api) return api.openExternal(url);
    window.open(url, '_blank', 'noopener,noreferrer');
    return { ok: true };
  },

  onComfyProgress(cb) {
    if (api?.onComfyProgress) return api.onComfyProgress(cb);
    return () => {};
  },

  onDownloadProgress(cb) {
    if (api?.onDownloadProgress) return api.onDownloadProgress(cb);
    return () => {};
  },
};
