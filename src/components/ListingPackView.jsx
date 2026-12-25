import { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Cpu,
  Download,
  FolderOpen,
  LayoutGrid,
  RefreshCw,
  Sliders,
  Sparkles,
  Square,
  Upload,
  X,
} from 'lucide-react';
import {
  MODEL_PRESETS,
  OUTPUT_FORMATS,
  PLACEMENT_IDS,
  SAMPLE_JEWELRY,
  SCENE_PRESETS,
} from '../data/presets.js';
import {
  DEFAULT_PACK_SLOTS,
  buildListingSlotPrompt,
  getPresetForSlot,
  resolveModelKey,
} from '../data/listingPack.js';
import { processJewelryCutout } from '../engine/cutout.js';
import { renderStudioComposition } from '../engine/compositor.js';
import { BeforeAfterCompare } from './DesktopStage.jsx';

function loadHtmlImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load image: ${src}`));
    img.src = src;
  });
}

function imageToDataUrl(img, maxDim = 1280, mime = 'image/png') {
  const w = img.naturalWidth || img.width || 1024;
  const h = img.naturalHeight || img.height || 1024;
  const scale = Math.min(1, maxDim / Math.max(w, h));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w * scale));
  c.height = Math.max(1, Math.round(h * scale));
  c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL(mime, 0.92);
}

function applyWatermarkToDataUrl(dataUrl, watermark) {
  if (!watermark?.enabled || !String(watermark.text || '').trim()) return Promise.resolve(dataUrl);
  return loadHtmlImage(dataUrl).then((img) => {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const ctx = c.getContext('2d');
    ctx.drawImage(img, 0, 0);
    const size = Math.max(14, Math.round(Math.min(c.width, c.height) * 0.032));
    const pad = Math.round(Math.min(c.width, c.height) * 0.042);
    ctx.globalAlpha = Math.max(0.1, Math.min(1, Number(watermark.opacity ?? 0.55)));
    ctx.font = `600 ${size}px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`;
    ctx.textBaseline = 'middle';
    let x = c.width - pad;
    let y = c.height - pad;
    ctx.textAlign = 'right';
    if (watermark.position === 'bottom-left') {
      x = pad;
      ctx.textAlign = 'left';
    } else if (watermark.position === 'top-right') {
      y = pad;
    } else if (watermark.position === 'top-left') {
      x = pad;
      y = pad;
      ctx.textAlign = 'left';
    } else if (watermark.position === 'center') {
      x = c.width * 0.5;
      y = c.height * 0.5;
      ctx.textAlign = 'center';
    }
    ctx.shadowColor = 'rgba(0,0,0,0.42)';
    ctx.shadowBlur = Math.max(3, Math.round(size * 0.25));
    ctx.fillStyle = '#ffffff';
    ctx.fillText(String(watermark.text).trim(), x, y);
    return c.toDataURL('image/png');
  });
}

function makeThumbDataUrl(sourceCanvas, maxDim = 420) {
  const scale = Math.min(1, maxDim / Math.max(sourceCanvas.width, sourceCanvas.height));
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(sourceCanvas.width * scale));
  c.height = Math.max(1, Math.round(sourceCanvas.height * scale));
  c.getContext('2d').drawImage(sourceCanvas, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
}

function getSlotLabel(slot, t) {
  const keys = slot.labelKey.split('.');
  let cur = t;
  for (const k of keys) cur = cur?.[k];
  return typeof cur === 'string' ? cur : slot.id;
}

function convertDataUrlFormat(src, format = 'png') {
  return loadHtmlImage(src).then((img) => {
    const c = document.createElement('canvas');
    c.width = img.naturalWidth || img.width;
    c.height = img.naturalHeight || img.height;
    const ctx = c.getContext('2d');
    if (format === 'jpg') {
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(0, 0, c.width, c.height);
    }
    ctx.drawImage(img, 0, 0);
    return c.toDataURL(format === 'jpg' ? 'image/jpeg' : 'image/png', 0.94);
  });
}

export default function ListingPackView({
  settings,
  comfyStatus,
  onSaveSettings,
  onGoToEngine,
  onGenerateOffline,
  onGenerateComfy,
  onCreateFolder,
  onExportImage,
  onExportPack,
  onOpenGalleryFiltered,
  onNotify,
  t,
}) {
  const fileRefs = [useRef(null), useRef(null), useRef(null)];
  const cancelRef = useRef(false);

  const [selectedSampleId, setSelectedSampleId] = useState(SAMPLE_JEWELRY[2].id);
  const [photos, setPhotos] = useState([
    { src: SAMPLE_JEWELRY[2].src, name: 'ring-main.png' },
    null,
    null,
  ]);
  const [productName, setProductName] = useState(SAMPLE_JEWELRY[2].promptLabel);
  const [placement, setPlacement] = useState('hand');
  const [modelStyle, setModelStyle] = useState('female-pair');
  const [formatId, setFormatId] = useState('ig-post');
  const [customNote, setCustomNote] = useState('');
  const [autoCollection, setAutoCollection] = useState(true);

  const [slots, setSlots] = useState(() => DEFAULT_PACK_SLOTS('hand', 'female-pair'));
  const [loadedImgs, setLoadedImgs] = useState([null, null, null]);
  const [baseImgCache, setBaseImgCache] = useState({});
  const [previewUrls, setPreviewUrls] = useState({});
  const [slotResults, setSlotResults] = useState({});
  const [activeFolderId, setActiveFolderId] = useState('');

  const [isRunning, setIsRunning] = useState(false);
  const [runningSlotId, setRunningSlotId] = useState('');
  const [runProgress, setRunProgress] = useState({ current: 0, total: 0 });
  const [lightboxSlot, setLightboxSlot] = useState(null);

  const activeFormat = useMemo(
    () => OUTPUT_FORMATS.find((f) => f.id === formatId) || OUTPUT_FORMATS[0],
    [formatId]
  );

  const watermark = useMemo(
    () => ({
      enabled: Boolean(settings.watermarkEnabled),
      text: settings.watermarkText || '',
      opacity: settings.watermarkOpacity ?? 0.55,
      position: settings.watermarkPosition || 'bottom-right',
    }),
    [
      settings.watermarkEnabled,
      settings.watermarkText,
      settings.watermarkOpacity,
      settings.watermarkPosition,
    ]
  );

  // Sync slots whenever jewelry category or model style changes (preserve scene choices if still valid)
  const applyPlacementOrStyle = (nextPlacement, nextStyle) => {
    setPlacement(nextPlacement);
    setModelStyle(nextStyle);
    const fresh = DEFAULT_PACK_SLOTS(nextPlacement, nextStyle);
    setSlots((prev) =>
      fresh.map((f) => {
        const old = prev.find((p) => p.id === f.id);
        return old ? { ...f, enabled: old.enabled } : f;
      })
    );
    setSlotResults({});
  };

  // Load up to 3 uploaded product images
  useEffect(() => {
    let alive = true;
    Promise.all(
      photos.map((p) =>
        p?.src ? loadHtmlImage(p.src).catch(() => null) : Promise.resolve(null)
      )
    ).then((imgs) => {
      if (alive) setLoadedImgs(imgs);
    });
    return () => {
      alive = false;
    };
  }, [photos]);

  // Compute smart cutouts for each uploaded photo
  const cutouts = useMemo(
    () =>
      loadedImgs.map((img) => {
        if (!img) return null;
        try {
          return processJewelryCutout(img, {
            enabled: true,
            threshold: 34,
            feather: 1.4,
            removeInnerHoles: true,
          });
        } catch {
          return null;
        }
      }),
    [loadedImgs]
  );

  // Load base scene / model images referenced by current 5 slots
  useEffect(() => {
    let alive = true;
    const needed = slots.map((slot) => getPresetForSlot(slot, placement, modelStyle));
    const uniqueSrcs = Array.from(new Set(needed.map((p) => p?.src).filter(Boolean)));
    const missing = uniqueSrcs.filter((s) => !baseImgCache[s]);
    if (missing.length === 0) return undefined;

    Promise.all(missing.map((s) => loadHtmlImage(s).then((im) => [s, im]).catch(() => null))).then(
      (entries) => {
        if (!alive) return;
        const patch = {};
        for (const entry of entries) {
          if (entry) patch[entry[0]] = entry[1];
        }
        if (Object.keys(patch).length > 0) {
          setBaseImgCache((prev) => ({ ...prev, ...patch }));
        }
      }
    );
    return () => {
      alive = false;
    };
  }, [slots, placement, modelStyle, baseImgCache]);

  const buildSlotRenderConfig = (slot, targetWidth, targetHeight) => {
    const preset = getPresetForSlot(slot, placement, modelStyle);
    const srcIdx =
      cutouts[slot.sourcePhotoIndex] && loadedImgs[slot.sourcePhotoIndex]
        ? slot.sourcePhotoIndex
        : 0;
    const ov = slot.offlineOverrides || {};
    const transform = {
      nx: preset?.anchorX ?? 0.5,
      ny: preset?.anchorY ?? 0.5,
      scale: (preset?.defaultScale ?? 0.25) * (ov.scaleMul ?? 1.0),
      rotation: (preset?.defaultRotation ?? 0) + (ov.rotOffset ?? 0),
      tiltY: ov.tiltY ?? 0,
      skewX: ov.skewX ?? 0,
      flipX: false,
    };
    const effects = {
      shadow: 0.85,
      reflection: 0.9,
      brilliance: 1.06,
      warmth: 0,
      wrapBlend: true,
      wrapCutoff: placement === 'hand' ? 0.92 : 0.98,
      hoopThroughLobe: placement === 'ear',
    };
    return {
      preset,
      baseImg: baseImgCache[preset?.src],
      jewelryImg: loadedImgs[srcIdx],
      jewelryCutout: cutouts[srcIdx],
      usedPhotoNum: srcIdx + 1,
      transform,
      effects,
      width: targetWidth,
      height: targetHeight,
    };
  };

  // Render live compact previews (460px) for all 5 contact-sheet cards
  useEffect(() => {
    const next = {};
    const prevW = 460;
    const prevH = Math.round((prevW * activeFormat.height) / activeFormat.width);
    const scratch = document.createElement('canvas');

    for (const slot of slots) {
      const cfg = buildSlotRenderConfig(slot, prevW, prevH);
      if (!cfg.baseImg) continue;
      renderStudioComposition(scratch, {
        width: prevW,
        height: prevH,
        baseImage: cfg.baseImg,
        jewelryCutout: cfg.jewelryCutout,
        mode: slot.group === 'model' ? 'model' : 'scene',
        preset: cfg.preset,
        transform: cfg.transform,
        effects: cfg.effects,
        watermark,
      });
      next[slot.id] = scratch.toDataURL('image/jpeg', 0.84);
    }
    setPreviewUrls(next);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slots, placement, modelStyle, activeFormat, loadedImgs, cutouts, baseImgCache, watermark]);

  const handlePhotoUpload = (index, file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      const data = String(reader.result || '');
      if (index === 0) {
        setSelectedSampleId('');
        setProductName(file.name.replace(/\.[^.]+$/, ''));
      }
      setPhotos((prev) => {
        const copy = prev.slice();
        copy[index] = { src: data, name: file.name };
        return copy;
      });
      setSlotResults({});
    };
    reader.readAsDataURL(file);
  };

  const handleClearExtraPhoto = (index, e) => {
    e.stopPropagation();
    setPhotos((prev) => {
      const copy = prev.slice();
      copy[index] = null;
      return copy;
    });
  };

  const applySample = (sample) => {
    setSelectedSampleId(sample.id);
    setPhotos([{ src: sample.src, name: `${sample.id}.png` }, null, null]);
    setProductName(sample.promptLabel);
    applyPlacementOrStyle(sample.recommendedPlacement, modelStyle);
  };

  const applyQuickPreset = (kind) => {
    setSlots((prev) =>
      prev.map((slot) => {
        if (kind === 'full5') return { ...slot, enabled: true };
        if (kind === 'models2') return { ...slot, enabled: slot.group === 'model' };
        return { ...slot, enabled: slot.group === 'product' };
      })
    );
  };

  const renderSingleSlot = async (slot, slotIndex, folderId, seedBase) => {
    const cfg = buildSlotRenderConfig(slot, activeFormat.width, activeFormat.height);
    if (!cfg.baseImg || !cfg.jewelryImg) return null;

    const slotLabel = getSlotLabel(slot, t);
    const title = `${productName || 'Jewelry'} · ${slot.slotNumber}`;

    if (settings.renderEngine === 'comfyui') {
      const modelKey =
        slot.group === 'model'
          ? slot.modelKey || resolveModelKey(placement, modelStyle, slot.id)
          : '';
      const gender = modelKey.startsWith('male_') ? 'male' : 'female';
      const prompt = buildListingSlotPrompt({
        slot,
        placement,
        gender,
        sceneId: slot.sceneId,
        formatRatio: activeFormat.ratio,
        hoopThroughLobe: placement === 'ear',
        pieceLabel: productName || 'fine jewelry piece',
        customNote,
      });

      const jewelryDataUrl = imageToDataUrl(cfg.jewelryImg, 1280, 'image/png');
      const referenceDataUrl = imageToDataUrl(cfg.baseImg, 1280, 'image/jpeg');
      const seedOverride =
        Number.isFinite(seedBase) && seedBase >= 0 ? seedBase + slotIndex : undefined;

      return onGenerateComfy({
        prompt,
        jewelryDataUrl,
        referenceDataUrl,
        aspectRatio: activeFormat.ratio,
        title,
        mode: slot.group === 'model' ? 'model' : 'scene',
        gender,
        placement,
        sceneId: slot.sceneId || '',
        formatId: activeFormat.id,
        formatLabel: activeFormat.label,
        width: activeFormat.width,
        height: activeFormat.height,
        folderId,
        seedOverride,
        silent: true,
        applyWatermark: (url) => applyWatermarkToDataUrl(url, watermark),
        makeThumb: async (url) => {
          const im = await loadHtmlImage(url);
          const c = document.createElement('canvas');
          c.width = im.naturalWidth || im.width;
          c.height = im.naturalHeight || im.height;
          c.getContext('2d').drawImage(im, 0, 0);
          return makeThumbDataUrl(c);
        },
      });
    }

    // Instant Offline Pro full-res composition
    const outCanvas = document.createElement('canvas');
    renderStudioComposition(outCanvas, {
      width: activeFormat.width,
      height: activeFormat.height,
      baseImage: cfg.baseImg,
      jewelryCutout: cfg.jewelryCutout,
      mode: slot.group === 'model' ? 'model' : 'scene',
      preset: cfg.preset,
      transform: cfg.transform,
      effects: cfg.effects,
      watermark,
    });
    const imageDataUrl = outCanvas.toDataURL('image/png');
    const thumbDataUrl = makeThumbDataUrl(outCanvas);

    const beforeCanvas = document.createElement('canvas');
    const bW = Math.min(1080, activeFormat.width);
    const bH = Math.round((bW * activeFormat.height) / activeFormat.width);
    renderStudioComposition(beforeCanvas, {
      width: bW,
      height: bH,
      baseImage: cfg.baseImg,
      jewelryCutout: null,
      mode: slot.group === 'model' ? 'model' : 'scene',
      preset: cfg.preset,
      transform: cfg.transform,
      effects: cfg.effects,
    });
    const beforeDataUrl = beforeCanvas.toDataURL('image/jpeg', 0.85);

    return onGenerateOffline({
      imageDataUrl,
      thumbDataUrl,
      beforeDataUrl,
      title: `${title} (${slotLabel})`,
      mode: slot.group === 'model' ? 'model' : 'scene',
      gender: slot.modelKey?.startsWith('male_') ? 'male' : 'female',
      placement,
      sceneId: slot.sceneId || '',
      formatId: activeFormat.id,
      formatLabel: activeFormat.label,
      ratio: activeFormat.ratio,
      width: activeFormat.width,
      height: activeFormat.height,
      engineLabel: 'Offline Studio Pro',
      folderId,
      silent: true,
    });
  };

  const ensureFolderId = async () => {
    if (!autoCollection) return '';
    if (activeFolderId) return activeFolderId;
    const cleanName = (productName || 'Jewelry Listing').trim().slice(0, 36);
    const created = await onCreateFolder({
      name: `Listing · ${cleanName}`,
      nameTh: `ชุดภาพ · ${cleanName}`,
    });
    if (created?.id) {
      setActiveFolderId(created.id);
      return created.id;
    }
    return '';
  };

  const handleGeneratePack = async () => {
    if (!loadedImgs[0]) {
      onNotify(t.studio.noJewelryTitle, 'error');
      return;
    }
    const targetSlots = slots.filter((s) => s.enabled);
    if (targetSlots.length === 0) {
      onNotify(t.pack.emptySelectWarn, 'error');
      return;
    }
    if (settings.renderEngine === 'comfyui' && !comfyStatus?.ok) {
      onNotify(t.studio.comfyNeedConnect, 'error');
      return;
    }

    cancelRef.current = false;
    setIsRunning(true);
    setRunProgress({ current: 0, total: targetSlots.length });

    const folderId = await ensureFolderId();
    const rawSeed = Number(settings.comfySeed);
    const seedBase = Number.isFinite(rawSeed) && rawSeed >= 0 ? Math.floor(rawSeed) : -1;
    let doneCount = 0;

    for (let i = 0; i < targetSlots.length; i++) {
      if (cancelRef.current) {
        onNotify(t.pack.packCancelledToast, 'info');
        break;
      }
      const slot = targetSlots[i];
      setRunningSlotId(slot.id);
      setRunProgress({ current: i + 1, total: targetSlots.length });

      const saved = await renderSingleSlot(slot, i, folderId, seedBase);
      if (saved) {
        doneCount++;
        setSlotResults((prev) => ({ ...prev, [slot.id]: saved }));
      }
    }

    setRunningSlotId('');
    setIsRunning(false);
    if (!cancelRef.current && doneCount > 0) {
      onNotify(`${t.pack.packCompleteToast} ${doneCount}/${targetSlots.length}`, 'success');
    }
  };

  const handleRerollSlot = async (slot, idx) => {
    if (!loadedImgs[0]) return;
    if (settings.renderEngine === 'comfyui' && !comfyStatus?.ok) {
      onNotify(t.studio.comfyNeedConnect, 'error');
      return;
    }
    setIsRunning(true);
    setRunningSlotId(slot.id);
    setRunProgress({ current: 1, total: 1 });
    try {
      const folderId = activeFolderId || (await ensureFolderId());
      const saved = await renderSingleSlot(slot, idx, folderId, -1);
      if (saved) {
        setSlotResults((prev) => ({ ...prev, [slot.id]: saved }));
        onNotify(`${t.pack.packCompleteToast} ${slot.slotNumber}`, 'success');
      }
    } finally {
      setRunningSlotId('');
      setIsRunning(false);
    }
  };

  const generatedList = slots.filter((s) => Boolean(slotResults[s.id]));

  const handleExportAll = async (format = 'png') => {
    if (generatedList.length === 0) return;
    try {
      const items = [];
      for (const slot of generatedList) {
        const res = slotResults[slot.id];
        const dataUrl = await convertDataUrlFormat(res.imageUrl, format);
        items.push({ baseName: slot.exportFileBase, dataUrl });
      }
      await onExportPack({
        packName: productName || 'jewelry-listing-pack',
        format,
        items,
      });
    } catch (err) {
      onNotify(`${t.toasts.errorPrefix} ${err.message}`, 'error');
    }
  };

  const productSlots = slots.filter((s) => s.group === 'product');
  const modelSlots = slots.filter((s) => s.group === 'model');

  const renderShotCard = (slot, globalIndex) => {
    const result = slotResults[slot.id];
    const displayUrl = result?.imageUrl || previewUrls[slot.id] || '';
    const isBusy = runningSlotId === slot.id;
    const isComfy = result && String(result.engineLabel || '').toLowerCase().includes('comfy');
    const srcUsedIdx = loadedImgs[slot.sourcePhotoIndex] ? slot.sourcePhotoIndex : 0;

    return (
      <div
        key={slot.id}
        className={`pack-shot-card ${!slot.enabled ? 'disabled' : ''} ${result ? 'done' : ''}`}
      >
        <div
          className="pack-shot-img-wrap"
          onClick={() => {
            if (result || displayUrl) setLightboxSlot({ slot, result, previewUrl: displayUrl });
          }}
        >
          {displayUrl && <img src={displayUrl} alt={getSlotLabel(slot, t)} />}
          <span className="pack-slot-num">{slot.slotNumber}</span>
          <span className={`pack-shot-badge ${result ? (isComfy ? 'comfy' : 'saved') : ''}`}>
            {result ? (isComfy ? 'GPU 3D' : t.pack.savedBadge) : t.pack.previewBadge}
          </span>
          {isBusy && (
            <div className="pack-shot-loading">
              <div className="spinner" />
              <span>{t.studio.generating}</span>
            </div>
          )}
        </div>

        <div className="pack-shot-meta">
          <div className="pack-shot-title" title={getSlotLabel(slot, t)}>
            {getSlotLabel(slot, t)}
          </div>
          <div className="pack-shot-sub">
            <span>
              {slot.group === 'model'
                ? MODEL_PRESETS[slot.modelKey]?.pose === 'alt'
                  ? t.studio.pose2
                  : t.studio.pose1
                : t.scenes[slot.sceneId] || slot.sceneId}
            </span>
            <span>
              {t.pack.photoTag} #{srcUsedIdx + 1}
            </span>
          </div>
          <div className="pack-shot-actions">
            <button
              type="button"
              className="btn btn-sm"
              style={{ flex: 1 }}
              disabled={isRunning || !loadedImgs[0]}
              onClick={() => handleRerollSlot(slot, globalIndex)}
            >
              <RefreshCw size={12} />
              <span>{t.pack.reroll}</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={!result}
              onClick={() =>
                onExportImage(result.imageUrl, 'png', `${productName}-${slot.exportFileBase}`)
              }
            >
              <Download size={12} />
              <span>{t.pack.exportOne}</span>
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="pack-layout">
      {/* Left Inspector Controls */}
      <aside className="studio-controls">
        {/* 1. Primary + 2 Optional Extra Angle Photos */}
        <div className="control-card">
          <div className="section-label">
            <span>{t.pack.primaryPhoto}</span>
          </div>
          <input
            ref={fileRefs[0]}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            style={{ display: 'none' }}
            onChange={(e) => handlePhotoUpload(0, e.target.files?.[0])}
          />
          <div className="dropzone" onClick={() => fileRefs[0].current?.click()}>
            <div className="dropzone-thumb">
              {photos[0]?.src ? <img src={photos[0].src} alt="" /> : <Upload size={20} />}
            </div>
            <div className="dropzone-info">
              <div className="dropzone-title">{photos[0]?.name || t.pack.primaryPhoto}</div>
              <div className="dropzone-hint">{t.studio.uploadHint}</div>
            </div>
          </div>

          <div className="sample-strip">
            {SAMPLE_JEWELRY.map((s) => (
              <button
                key={s.id}
                type="button"
                className={`sample-chip ${selectedSampleId === s.id ? 'active' : ''}`}
                onClick={() => applySample(s)}
              >
                <img src={s.src} alt={s.id} />
                <span>
                  {s.id === 'hoop'
                    ? 'Hoop'
                    : s.id === 'necklace'
                      ? 'Neck'
                      : s.id === 'ring'
                        ? 'Ring'
                        : 'Cuff'}
                </span>
              </button>
            ))}
          </div>

          <div className="section-label" style={{ marginTop: '2px' }}>
            <span>{t.pack.extraPhotos}</span>
          </div>
          <div className="extra-photo-strip">
            {[1, 2].map((idx) => (
              <div key={idx}>
                <input
                  ref={fileRefs[idx]}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  style={{ display: 'none' }}
                  onChange={(e) => handlePhotoUpload(idx, e.target.files?.[0])}
                />
                <div
                  className="extra-photo-slot"
                  onClick={() => fileRefs[idx].current?.click()}
                >
                  {photos[idx]?.src ? (
                    <>
                      <img src={photos[idx].src} alt="" />
                      <span
                        style={{
                          fontSize: '11px',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {photos[idx].name}
                      </span>
                      <button
                        type="button"
                        className="extra-photo-clear"
                        onClick={(e) => handleClearExtraPhoto(idx, e)}
                        aria-label="Clear"
                      >
                        ×
                      </button>
                    </>
                  ) : (
                    <>
                      <Upload size={14} style={{ color: 'var(--ink-muted)' }} />
                      <span style={{ fontSize: '11.5px', color: 'var(--ink-secondary)' }}>
                        {idx === 1 ? t.pack.extraPhoto2 : t.pack.extraPhoto3}
                      </span>
                    </>
                  )}
                </div>
              </div>
            ))}
          </div>
          <div className="tool-hint">{t.pack.extraHint}</div>

          <div>
            <label className="field-label">{t.pack.productName}</label>
            <input
              className="input"
              placeholder={t.pack.productNamePlaceholder}
              value={productName}
              onChange={(e) => setProductName(e.target.value)}
            />
          </div>
        </div>

        {/* 2. Category, Model Pair Style & Quick Presets */}
        <div className="control-card">
          <div className="section-label">
            <span>{t.pack.categoryLabel}</span>
          </div>
          <div className="segmented cols-4">
            {PLACEMENT_IDS.map((pid) => (
              <button
                key={pid}
                type="button"
                className={`seg-btn ${placement === pid ? 'active' : ''}`}
                onClick={() => applyPlacementOrStyle(pid, modelStyle)}
              >
                {t.placements[pid]}
              </button>
            ))}
          </div>

          <div className="section-label" style={{ marginTop: '4px' }}>
            <span>{t.pack.modelStyleLabel}</span>
          </div>
          <div className="segmented cols-3">
            {[
              ['female-pair', t.pack.styleFemalePair],
              ['male-pair', t.pack.styleMalePair],
              ['unisex', t.pack.styleUnisex],
            ].map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`seg-btn ${modelStyle === id ? 'active' : ''}`}
                onClick={() => applyPlacementOrStyle(placement, id)}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="section-label" style={{ marginTop: '4px' }}>
            <span>{t.pack.quickPresetLabel}</span>
          </div>
          <div className="chip-row">
            <button type="button" className="btn btn-sm" onClick={() => applyQuickPreset('full5')}>
              {t.pack.presetFull5}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => applyQuickPreset('models2')}>
              {t.pack.presetModels2}
            </button>
            <button type="button" className="btn btn-sm" onClick={() => applyQuickPreset('products3')}>
              {t.pack.presetProducts3}
            </button>
          </div>
        </div>

        {/* 3. Interactive 5-Slot Checklist */}
        <div className="control-card">
          <div className="section-label">
            <span>{t.pack.groupProductsTitle}</span>
          </div>
          <div className="pack-slot-list">
            {productSlots.map((slot) => (
              <div key={slot.id} className="pack-slot-row">
                <input
                  type="checkbox"
                  checked={slot.enabled}
                  onChange={(e) =>
                    setSlots((prev) =>
                      prev.map((s) => (s.id === slot.id ? { ...s, enabled: e.target.checked } : s))
                    )
                  }
                />
                <span style={{ fontWeight: 700, fontSize: '11px', color: 'var(--ink-muted)' }}>
                  {slot.slotNumber}
                </span>
                <select
                  className="select"
                  style={{ padding: '4px 6px', fontSize: '11.5px', flex: 1 }}
                  value={slot.sceneId}
                  onChange={(e) =>
                    setSlots((prev) =>
                      prev.map((s) => (s.id === slot.id ? { ...s, sceneId: e.target.value } : s))
                    )
                  }
                >
                  {SCENE_PRESETS.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {t.scenes[sc.id] || sc.id}
                    </option>
                  ))}
                </select>
              </div>
            ))}
          </div>

          <div className="section-label" style={{ marginTop: '6px' }}>
            <span>{t.pack.groupModelsTitle}</span>
          </div>
          <div className="pack-slot-list">
            {modelSlots.map((slot) => {
              const mp = MODEL_PRESETS[slot.modelKey];
              return (
                <div key={slot.id} className="pack-slot-row">
                  <input
                    type="checkbox"
                    checked={slot.enabled}
                    onChange={(e) =>
                      setSlots((prev) =>
                        prev.map((s) =>
                          s.id === slot.id ? { ...s, enabled: e.target.checked } : s
                        )
                      )
                    }
                  />
                  <span style={{ fontWeight: 700, fontSize: '11px', color: 'var(--ink-muted)' }}>
                    {slot.slotNumber}
                  </span>
                  {mp?.src && <img src={mp.src} alt="" className="pack-slot-mini-thumb" />}
                  <span
                    style={{
                      fontSize: '11.5px',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}
                  >
                    {getSlotLabel(slot, t)}
                  </span>
                </div>
              );
            })}
          </div>
        </div>

        {/* 4. Format, Engine & Generate Pack */}
        <div className="control-card">
          <div className="section-label">
            <span>{t.studio.formatLabel}</span>
          </div>
          <div className="segmented cols-4">
            {OUTPUT_FORMATS.map((fmt) => (
              <button
                key={fmt.id}
                type="button"
                className={`seg-btn ${formatId === fmt.id ? 'active' : ''}`}
                onClick={() => setFormatId(fmt.id)}
              >
                {fmt.id === 'hires-catalog' ? '2K' : fmt.ratio}
              </button>
            ))}
          </div>

          <div className="engine-options" style={{ marginTop: '4px' }}>
            <button
              type="button"
              className={`engine-card ${settings.renderEngine !== 'comfyui' ? 'active' : ''}`}
              onClick={() => onSaveSettings({ renderEngine: 'offline' })}
            >
              <div className="engine-card-icon">
                <Sliders size={15} />
              </div>
              <div>
                <div className="engine-card-title">{t.studio.engineOffline}</div>
                <div className="engine-card-desc">{t.studio.engineOfflineDesc}</div>
              </div>
            </button>
            <button
              type="button"
              className={`engine-card comfy ${settings.renderEngine === 'comfyui' ? 'active' : ''}`}
              onClick={() => onSaveSettings({ renderEngine: 'comfyui' })}
            >
              <div className="engine-card-icon">
                <Cpu size={15} />
              </div>
              <div>
                <div className="engine-card-title">{t.studio.engineComfy}</div>
                <div className="engine-card-desc">{t.studio.engineComfyDesc}</div>
              </div>
            </button>
          </div>

          {settings.renderEngine === 'comfyui' && !comfyStatus?.ok && (
            <div className="inline-warn">
              <span>
                {t.studio.comfyNeedConnect}{' '}
                <button
                  type="button"
                  onClick={onGoToEngine}
                  style={{
                    background: 'none',
                    border: 'none',
                    padding: 0,
                    color: 'inherit',
                    fontWeight: 700,
                    textDecoration: 'underline',
                  }}
                >
                  {t.nav.engine}
                </button>
              </span>
            </div>
          )}

          {settings.renderEngine === 'comfyui' && (
            <input
              className="input"
              placeholder={t.studio.promptNotePlaceholder}
              value={customNote}
              onChange={(e) => setCustomNote(e.target.value)}
            />
          )}

          <label className="check-row">
            <span>{t.pack.autoCollection}</span>
            <input
              type="checkbox"
              checked={autoCollection}
              onChange={(e) => setAutoCollection(e.target.checked)}
            />
          </label>

          {isRunning && runProgress.total > 0 && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
              <div style={{ fontSize: '12px', fontWeight: 600 }}>
                {t.pack.renderingProgress} {runProgress.current}/{runProgress.total}
              </div>
              <div className="progress-bar">
                <div
                  className="progress-fill"
                  style={{ width: `${Math.round((runProgress.current / runProgress.total) * 100)}%` }}
                />
              </div>
            </div>
          )}

          {!isRunning ? (
            <button
              type="button"
              className={`btn btn-block ${settings.renderEngine === 'comfyui' ? 'btn-gold' : 'btn-primary'}`}
              onClick={handleGeneratePack}
              disabled={!loadedImgs[0]}
            >
              <Sparkles size={16} />
              <span>
                {t.pack.generateBtn} ({slots.filter((s) => s.enabled).length})
              </span>
            </button>
          ) : (
            <button
              type="button"
              className="btn btn-danger btn-block"
              onClick={() => {
                cancelRef.current = true;
              }}
            >
              <Square size={14} />
              <span>{t.pack.cancelBtn}</span>
            </button>
          )}
        </div>
      </aside>

      {/* Right Contact-Sheet Stage */}
      <section className="pack-contact-sheet">
        <div className="pack-topbar">
          <div>
            <h1 className="page-title" style={{ display: 'flex', alignItems: 'center', gap: '9px' }}>
              <LayoutGrid size={21} style={{ color: 'var(--gold)' }} />
              {t.pack.title}
            </h1>
            <p className="page-subtitle">{t.pack.subtitle}</p>
          </div>
          <div className="pack-topbar-actions">
            {generatedList.length > 0 && (
              <span className="badge-saved">
                <CheckCircle2 size={13} />
                {generatedList.length}/5
              </span>
            )}
            <button
              type="button"
              className="btn btn-sm btn-primary"
              disabled={generatedList.length === 0 || isRunning}
              onClick={() => handleExportAll('png')}
            >
              <Download size={14} />
              <span>{t.pack.exportAllPng}</span>
            </button>
            <button
              type="button"
              className="btn btn-sm"
              disabled={generatedList.length === 0 || isRunning}
              onClick={() => handleExportAll('jpg')}
            >
              <Download size={14} />
              <span>{t.pack.exportAllJpg}</span>
            </button>
            {activeFolderId && (
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onOpenGalleryFiltered(activeFolderId)}
              >
                <FolderOpen size={14} />
                <span>{t.pack.openInGallery}</span>
              </button>
            )}
          </div>
        </div>

        {/* Row 1: 3 Normal Product Images */}
        <div className="pack-row-section">
          <div className="pack-row-header">
            <div className="pack-row-title">{t.pack.groupProductsTitle}</div>
            <div className="pack-row-sub">{t.pack.groupProductsSub}</div>
          </div>
          <div className="pack-grid-3">
            {productSlots.map((slot, idx) => renderShotCard(slot, idx))}
          </div>
        </div>

        {/* Row 2: 2 Human Model Worn Photos */}
        <div className="pack-row-section">
          <div className="pack-row-header">
            <div className="pack-row-title">{t.pack.groupModelsTitle}</div>
            <div className="pack-row-sub">{t.pack.groupModelsSub}</div>
          </div>
          <div className="pack-grid-2">
            {modelSlots.map((slot, idx) => renderShotCard(slot, productSlots.length + idx))}
          </div>
        </div>
      </section>

      {lightboxSlot && (
        <div className="modal-backdrop" onClick={() => setLightboxSlot(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <div className="modal-head">
              <strong>
                {lightboxSlot.slot.slotNumber} · {getSlotLabel(lightboxSlot.slot, t)}
              </strong>
              <button
                type="button"
                className="btn btn-sm btn-icon"
                onClick={() => setLightboxSlot(null)}
              >
                <X size={16} />
              </button>
            </div>
            <div
              className="modal-body"
              style={{ display: 'flex', justifyContent: 'center' }}
            >
              <BeforeAfterCompare
                beforeUrl={lightboxSlot.result?.beforeUrl || lightboxSlot.previewUrl}
                afterUrl={lightboxSlot.result?.imageUrl || lightboxSlot.previewUrl}
                aspectStyle={{
                  width: 'min(100%, 600px)',
                  aspectRatio: `${activeFormat.width} / ${activeFormat.height}`,
                  maxHeight: '68vh',
                }}
                t={t}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
