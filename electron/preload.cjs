const { contextBridge, ipcRenderer } = require('electron');

function subscribe(channel, callback) {
  if (typeof callback !== 'function') return () => {};
  const handler = (_event, data) => callback(data);
  ipcRenderer.on(channel, handler);
  return () => {
    ipcRenderer.removeListener(channel, handler);
  };
}

contextBridge.exposeInMainWorld('desktopAPI', {
  isElectron: true,
  bootstrap: () => ipcRenderer.invoke('studio:bootstrap'),
  getGpu: () => ipcRenderer.invoke('studio:getGpu'),
  saveSettings: (patch) => ipcRenderer.invoke('studio:saveSettings', patch),
  testComfy: (comfyUrl) => ipcRenderer.invoke('studio:testComfy', comfyUrl),
  scanComfyModels: (comfyUrl) => ipcRenderer.invoke('studio:scanComfyModels', comfyUrl),
  launchComfy: (payload) => ipcRenderer.invoke('studio:launchComfy', payload),
  stopComfy: () => ipcRenderer.invoke('studio:stopComfy'),
  getComfyStatus: () => ipcRenderer.invoke('studio:getComfyStatus'),
  startModelDownload: (payload) => ipcRenderer.invoke('studio:startModelDownload', payload),
  cancelModelDownload: () => ipcRenderer.invoke('studio:cancelModelDownload'),
  generateComfy: (payload) => ipcRenderer.invoke('studio:generateComfy', payload),
  listLibrary: () => ipcRenderer.invoke('studio:listLibrary'),
  saveCreation: (payload) => ipcRenderer.invoke('studio:saveCreation', payload),
  updateCreation: (id, patch) => ipcRenderer.invoke('studio:updateCreation', { id, patch }),
  deleteCreations: (ids) => ipcRenderer.invoke('studio:deleteCreations', ids),
  saveFolder: (folder) => ipcRenderer.invoke('studio:saveFolder', folder),
  deleteFolder: (id) => ipcRenderer.invoke('studio:deleteFolder', id),
  openGalleryFolder: () => ipcRenderer.invoke('studio:openGalleryFolder'),
  selectDirectory: (title) => ipcRenderer.invoke('studio:selectDirectory', title),
  selectImageFile: (title) => ipcRenderer.invoke('studio:selectImageFile', title),
  saveImageDialog: (opts) => ipcRenderer.invoke('studio:saveImageDialog', opts),
  exportPack: (payload) => ipcRenderer.invoke('studio:exportPack', payload),
  openExternal: (url) => ipcRenderer.invoke('studio:openExternal', url),
  onComfyProgress: (cb) => subscribe('studio:comfy-progress', cb),
  onDownloadProgress: (cb) => subscribe('studio:download-progress', cb),
});
