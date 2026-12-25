import { useCallback, useEffect, useRef, useState } from 'react';
import { desktopClient } from './bridge/desktopClient.js';
import { TRANSLATIONS } from './i18n/translations.js';
import Sidebar from './components/Sidebar.jsx';
import StudioView from './components/StudioView.jsx';
import ListingPackView from './components/ListingPackView.jsx';
import GalleryView from './components/GalleryView.jsx';
import CollectionsView from './components/CollectionsView.jsx';
import LocalEngineView from './components/LocalEngineView.jsx';

const INITIAL_SETTINGS = {
  lang: 'th',
  renderEngine: 'offline',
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

export default function App() {
  const [activeTab, setActiveTab] = useState('studio');
  const [galleryFolderFilter, setGalleryFolderFilter] = useState('');
  const [settings, setSettings] = useState(INITIAL_SETTINGS);
  const [gpuInfo, setGpuInfo] = useState(null);
  const [comfyStatus, setComfyStatus] = useState(null);
  const [comfyProcess, setComfyProcess] = useState({ running: false, logs: [] });
  const [downloadStatus, setDownloadStatus] = useState({ active: false });
  const [catalog, setCatalog] = useState({ presets: [], downloadPacks: [] });
  const [scannedModels, setScannedModels] = useState({ unets: [], clips: [], vaes: [] });
  const [creations, setCreations] = useState([]);
  const [folders, setFolders] = useState([]);
  const [galleryDir, setGalleryDir] = useState('');

  const [isGenerating, setIsGenerating] = useState(false);
  const [progressLabel, setProgressLabel] = useState('');
  const [toast, setToast] = useState(null);
  const toastTimerRef = useRef(null);

  const lang = settings.lang === 'en' ? 'en' : 'th';
  const t = TRANSLATIONS[lang];

  const notify = useCallback((message, kind = 'info') => {
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    setToast({ message, kind });
    toastTimerRef.current = setTimeout(() => setToast(null), 4000);
  }, []);

  // Bootstrap from local disk & detect PC GPU
  useEffect(() => {
    let alive = true;
    desktopClient
      .bootstrap()
      .then((res) => {
        if (!alive || !res?.ok) return;
        if (res.settings) setSettings((s) => ({ ...s, ...res.settings }));
        if (res.gpu) setGpuInfo(res.gpu);
        if (res.library) {
          setCreations(res.library.creations || []);
          setFolders(res.library.folders || []);
          setGalleryDir(res.library.galleryDir || res.galleryDir || '');
        }
        if (res.comfyProcess) setComfyProcess(res.comfyProcess);
        if (res.downloadStatus) setDownloadStatus(res.downloadStatus);
        if (res.catalog) setCatalog(res.catalog);
      })
      .catch((err) => {
        notify(`${TRANSLATIONS.th.toasts.errorPrefix} ${err.message}`, 'error');
      });

    const unsubComfy = desktopClient.onComfyProgress((info) => {
      const stages = TRANSLATIONS[settings.lang === 'en' ? 'en' : 'th'].studio.comfyStages;
      if (info.stage === 'rendering' && info.elapsedSec) {
        setProgressLabel(`${stages.rendering} (${info.elapsedSec}s)`);
      } else if (stages[info.stage]) {
        setProgressLabel(stages[info.stage]);
      }
    });
    const unsubDl = desktopClient.onDownloadProgress((status) => {
      setDownloadStatus(status);
    });

    return () => {
      alive = false;
      unsubComfy?.();
      unsubDl?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Poll managed ComfyUI process / downloader status while active
  useEffect(() => {
    if (!comfyProcess?.running && !downloadStatus?.active) return;
    const id = setInterval(() => {
      desktopClient
        .getComfyStatus()
        .then((res) => {
          if (res?.comfyProcess) setComfyProcess(res.comfyProcess);
          if (res?.downloadStatus) setDownloadStatus(res.downloadStatus);
        })
        .catch(() => {});
    }, 1500);
    return () => clearInterval(id);
  }, [comfyProcess?.running, downloadStatus?.active]);

  const handleSaveSettings = async (patch, localOnly = false) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    if (localOnly) return;
    try {
      const res = await desktopClient.saveSettings(patch);
      if (res?.settings) setSettings(res.settings);
    } catch (err) {
      notify(`${t.toasts.errorPrefix} ${err.message}`, 'error');
    }
  };

  const handleToggleLang = () => {
    const nextLang = lang === 'th' ? 'en' : 'th';
    handleSaveSettings({ lang: nextLang });
  };

  const handleOpenFolder = async () => {
    const res = await desktopClient.openGalleryFolder(galleryDir);
    if (res?.ok) {
      notify(t.toasts.folderOpened, 'success');
    } else if (res?.browserMode) {
      notify(`${t.toasts.browserFolderHint} ${res.path || galleryDir}`, 'info');
    } else {
      notify(`${t.toasts.errorPrefix} ${res?.error || 'Could not open folder'}`, 'error');
    }
  };

  const handleRefreshGpu = async () => {
    try {
      const res = await desktopClient.getGpu();
      if (res?.gpu) setGpuInfo(res.gpu);
    } catch (err) {
      notify(`${t.toasts.errorPrefix} ${err.message}`, 'error');
    }
  };

  const handleTestComfy = async (urlOverride) => {
    const url = urlOverride || settings.comfyUrl;
    try {
      const res = await desktopClient.testComfy(url);
      setComfyStatus(res);
      if (res?.ok) {
        notify(t.toasts.connectedComfy, 'success');
      } else {
        notify(`${t.toasts.errorPrefix} ${res?.error || 'Connection failed'}`, 'error');
      }
      return res;
    } catch (err) {
      const fail = { ok: false, error: err?.message || 'Connection failed' };
      setComfyStatus(fail);
      notify(`${t.toasts.errorPrefix} ${fail.error}`, 'error');
      return fail;
    }
  };

  const handleScanModels = async (urlOverride) => {
    const url = urlOverride || settings.comfyUrl;
    try {
      const res = await desktopClient.scanComfyModels(url);
      if (res?.ok) {
        setScannedModels(res);
        notify(
          `${t.toasts.modelsFound} (${res.unets?.length || 0} UNET / ${res.clips?.length || 0} CLIP / ${res.vaes?.length || 0} VAE)`,
          'success'
        );
      } else {
        notify(`${t.toasts.errorPrefix} ${res?.error || 'Scan failed'}`, 'error');
      }
    } catch (err) {
      notify(`${t.toasts.errorPrefix} ${err.message}`, 'error');
    }
  };

  const handleLaunchComfy = async () => {
    try {
      const res = await desktopClient.launchComfy({
        comfyDir: settings.comfyDir,
        comfyPython: settings.comfyPython,
        comfyUrl: settings.comfyUrl,
      });
      if (res?.ok) {
        setComfyProcess(res);
        notify('ComfyUI starting...', 'info');
      } else {
        notify(`${t.toasts.errorPrefix} ${res?.error || 'Launch failed'}`, 'error');
      }
    } catch (err) {
      notify(`${t.toasts.errorPrefix} ${err.message}`, 'error');
    }
  };

  const handleStopComfy = async () => {
    const res = await desktopClient.stopComfy();
    if (res) setComfyProcess(res);
  };

  const handleStartDownload = async (packId) => {
    try {
      const res = await desktopClient.startModelDownload({
        packId,
        comfyDir: settings.comfyDir,
      });
      if (res?.status) setDownloadStatus(res.status);
      if (res?.ok === false) notify(`${t.toasts.errorPrefix} ${res.error}`, 'error');
    } catch (err) {
      notify(`${t.toasts.errorPrefix} ${err.message}`, 'error');
    }
  };

  const handleCancelDownload = async () => {
    const res = await desktopClient.cancelModelDownload();
    if (res?.status) setDownloadStatus(res.status);
  };

  const handleGenerateOffline = async (payload) => {
    const { silent, ...rest } = payload || {};
    if (!silent) {
      setIsGenerating(true);
      setProgressLabel('');
    }
    try {
      const res = await desktopClient.saveCreation(rest);
      if (!res?.ok) throw new Error(res?.error || 'Save failed');
      setCreations((prev) => [res.item, ...prev]);
      if (!silent) notify(t.toasts.savedDisk, 'success');
      return res.item;
    } catch (err) {
      notify(`${t.toasts.errorPrefix} ${err.message}`, 'error');
      return null;
    } finally {
      if (!silent) setIsGenerating(false);
    }
  };

  const handleGenerateComfy = async ({
    prompt,
    jewelryDataUrl,
    referenceDataUrl,
    aspectRatio,
    title,
    mode,
    gender,
    placement,
    sceneId,
    formatId,
    formatLabel,
    width,
    height,
    folderId,
    seedOverride,
    silent,
    applyWatermark,
    makeThumb,
  }) => {
    if (!silent) {
      setIsGenerating(true);
      setProgressLabel(t.studio.comfyStages.uploading);
    }
    try {
      const seedToUse =
        typeof seedOverride === 'number' && Number.isFinite(seedOverride) && seedOverride >= 0
          ? seedOverride
          : Number.isFinite(Number(settings.comfySeed))
            ? Number(settings.comfySeed)
            : -1;
      const res = await desktopClient.generateComfy({
        comfyUrl: settings.comfyUrl,
        preset: settings.comfyPreset,
        customJson: settings.comfyCustomJson,
        prompt,
        jewelryDataUrl,
        referenceDataUrl,
        aspectRatio,
        steps: Number(settings.comfySteps) || undefined,
        cfg: Number(settings.comfyCfg) || undefined,
        seed: seedToUse,
        unetName: settings.comfyUnet || undefined,
        clipName: settings.comfyClip || undefined,
        vaeName: settings.comfyVae || undefined,
      });
      if (!res?.ok) throw new Error(res?.error || 'ComfyUI generation failed');

      const finalDataUrl = applyWatermark ? await applyWatermark(res.imageDataUrl) : res.imageDataUrl;
      const thumbDataUrl = makeThumb ? await makeThumb(finalDataUrl) : undefined;

      const saved = await desktopClient.saveCreation({
        imageDataUrl: finalDataUrl,
        thumbDataUrl,
        beforeDataUrl: referenceDataUrl,
        title,
        mode,
        gender,
        placement,
        sceneId,
        formatId,
        formatLabel,
        ratio: aspectRatio,
        width,
        height,
        folderId: folderId || '',
        engineLabel: res.modelLabel || 'ComfyUI Local GPU',
        seedUsed: res.seedUsed,
      });
      if (!saved?.ok) throw new Error(saved?.error || 'Failed to save to disk');
      setCreations((prev) => [saved.item, ...prev]);
      if (!silent) notify(t.toasts.savedDisk, 'success');
      return saved.item;
    } catch (err) {
      notify(`${t.toasts.errorPrefix} ${err.message}`, 'error');
      return null;
    } finally {
      if (!silent) {
        setIsGenerating(false);
        setProgressLabel('');
      }
    }
  };

  const handleUpdateCreation = async (id, patch) => {
    try {
      const res = await desktopClient.updateCreation(id, patch);
      if (res?.ok && res.item) {
        setCreations((prev) => prev.map((c) => (c.id === id ? res.item : c)));
        return res.item;
      }
    } catch (err) {
      notify(`${t.toasts.errorPrefix} ${err.message}`, 'error');
    }
    return null;
  };

  const handleDeleteItems = async (ids) => {
    try {
      const res = await desktopClient.deleteCreations(ids);
      if (res?.ok) {
        const set = new Set(ids);
        setCreations((prev) => prev.filter((c) => !set.has(c.id)));
        notify(t.toasts.deleted, 'success');
      }
    } catch (err) {
      notify(`${t.toasts.errorPrefix} ${err.message}`, 'error');
    }
  };

  const handleCreateFolder = async (folder) => {
    const res = await desktopClient.saveFolder(folder);
    if (res?.ok && res.folder) {
      setFolders((prev) => [...prev, res.folder]);
      return res.folder;
    }
    return null;
  };

  const handleExportPack = async ({ packName, format = 'png', items = [] }) => {
    try {
      const res = await desktopClient.exportPack({ packName, format, items });
      if (res?.canceled) return res;
      if (res?.ok) {
        notify(`${t.pack.exportFolderToast} ${res.exportDir} (${res.count})`, 'success');
      } else {
        notify(`${t.toasts.errorPrefix} ${res?.error || 'Export failed'}`, 'error');
      }
      return res;
    } catch (err) {
      notify(`${t.toasts.errorPrefix} ${err.message}`, 'error');
      return { ok: false, error: err.message };
    }
  };

  const handleDeleteFolder = async (id) => {
    const res = await desktopClient.deleteFolder(id);
    if (res?.ok) {
      setFolders((prev) => prev.filter((f) => f.id !== id));
      setCreations((prev) => prev.map((c) => (c.folderId === id ? { ...c, folderId: '' } : c)));
    }
  };

  const handleBulkAssignFolder = async (folderId, pickedIds) => {
    const picked = new Set(pickedIds);
    for (const item of creations) {
      const shouldBeIn = picked.has(item.id);
      if (shouldBeIn && item.folderId !== folderId) {
        await handleUpdateCreation(item.id, { folderId });
      } else if (!shouldBeIn && item.folderId === folderId) {
        await handleUpdateCreation(item.id, { folderId: '' });
      }
    }
  };

  const handleExportImage = async (imageUrl, format = 'png', title = 'jewelry-photo') => {
    try {
      let dataUrl = imageUrl;
      if (!String(imageUrl).startsWith('data:') || format === 'jpg') {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        await new Promise((resolve, reject) => {
          img.onload = resolve;
          img.onerror = reject;
          img.src = imageUrl;
        });
        const c = document.createElement('canvas');
        c.width = img.naturalWidth || img.width;
        c.height = img.naturalHeight || img.height;
        const ctx = c.getContext('2d');
        if (format === 'jpg') {
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, c.width, c.height);
        }
        ctx.drawImage(img, 0, 0);
        dataUrl = c.toDataURL(format === 'jpg' ? 'image/jpeg' : 'image/png', 0.94);
      }
      const slug = String(title || 'jewelry')
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '')
        .slice(0, 32) || 'jewelry-studio';
      const res = await desktopClient.saveImage({
        dataUrl,
        defaultName: `${slug}.${format}`,
        format,
      });
      if (res?.ok) notify(t.toasts.exported, 'success');
    } catch (err) {
      notify(`${t.toasts.errorPrefix} ${err.message}`, 'error');
    }
  };

  return (
    <div className="app-shell">
      <Sidebar
        activeTab={activeTab}
        onSelectTab={(tab) => {
          setActiveTab(tab);
          if (tab !== 'gallery') setGalleryFolderFilter('');
        }}
        galleryCount={creations.length}
        collectionsCount={folders.length}
        gpuInfo={gpuInfo}
        comfyStatus={comfyStatus}
        lang={lang}
        onToggleLang={handleToggleLang}
        onOpenFolder={handleOpenFolder}
        t={t}
      />

      <main className="main-content">
        {activeTab === 'studio' && (
          <StudioView
            settings={settings}
            comfyStatus={comfyStatus}
            folders={folders}
            isGenerating={isGenerating}
            progressLabel={progressLabel}
            onSaveSettings={handleSaveSettings}
            onGoToEngine={() => setActiveTab('engine')}
            onGenerateOffline={handleGenerateOffline}
            onGenerateComfy={handleGenerateComfy}
            onAssignFolder={(id, folderId) => handleUpdateCreation(id, { folderId })}
            onExportImage={handleExportImage}
            onNotify={notify}
            t={t}
          />
        )}

        {activeTab === 'listing-pack' && (
          <ListingPackView
            settings={settings}
            comfyStatus={comfyStatus}
            folders={folders}
            onSaveSettings={handleSaveSettings}
            onGoToEngine={() => setActiveTab('engine')}
            onGenerateOffline={handleGenerateOffline}
            onGenerateComfy={handleGenerateComfy}
            onCreateFolder={handleCreateFolder}
            onExportImage={handleExportImage}
            onExportPack={handleExportPack}
            onOpenGalleryFiltered={(fid) => {
              setGalleryFolderFilter(fid);
              setActiveTab('gallery');
            }}
            onNotify={notify}
            t={t}
          />
        )}

        {activeTab === 'gallery' && (
          <GalleryView
            key={galleryFolderFilter || 'all'}
            creations={creations}
            folders={folders}
            lang={lang}
            initialFolderFilter={galleryFolderFilter}
            onToggleFavorite={(id, favorite) => handleUpdateCreation(id, { favorite })}
            onUpdateFolder={(id, folderId) => handleUpdateCreation(id, { folderId })}
            onDeleteItems={handleDeleteItems}
            onExportImage={handleExportImage}
            onOpenFolder={handleOpenFolder}
            t={t}
          />
        )}

        {activeTab === 'collections' && (
          <CollectionsView
            folders={folders}
            creations={creations}
            lang={lang}
            onCreateFolder={handleCreateFolder}
            onDeleteFolder={handleDeleteFolder}
            onBulkAssignFolder={handleBulkAssignFolder}
            onOpenGalleryFiltered={(fid) => {
              setGalleryFolderFilter(fid);
              setActiveTab('gallery');
            }}
            t={t}
          />
        )}

        {activeTab === 'engine' && (
          <LocalEngineView
            settings={settings}
            gpuInfo={gpuInfo}
            comfyStatus={comfyStatus}
            comfyProcess={comfyProcess}
            downloadStatus={downloadStatus}
            catalog={catalog}
            galleryDir={galleryDir}
            lang={lang}
            onSaveSettings={handleSaveSettings}
            onRefreshGpu={handleRefreshGpu}
            onTestComfy={handleTestComfy}
            onScanModels={handleScanModels}
            onLaunchComfy={handleLaunchComfy}
            onStopComfy={handleStopComfy}
            onStartDownload={handleStartDownload}
            onCancelDownload={handleCancelDownload}
            onOpenFolder={handleOpenFolder}
            scannedModels={scannedModels}
            t={t}
          />
        )}
      </main>

      {toast && (
        <div
          className={`toast ${toast.kind === 'error' ? 'error' : toast.kind === 'success' ? 'success' : ''}`}
          role="status"
        >
          <span>{toast.message}</span>
        </div>
      )}
    </div>
  );
}
