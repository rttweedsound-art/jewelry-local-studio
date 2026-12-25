import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Brush,
  ChevronDown,
  ChevronUp,
  Cpu,
  Eraser,
  FlipHorizontal2,
  ImagePlus,
  RotateCcw,
  Sliders,
  Sparkles,
  Undo2,
  Upload,
} from 'lucide-react';
import {
  MODEL_PRESETS,
  OUTPUT_FORMATS,
  PLACEMENT_IDS,
  SAMPLE_JEWELRY,
  SCENE_PRESETS,
  buildLocalJewelryPrompt,
} from '../data/presets.js';
import { processJewelryCutout } from '../engine/cutout.js';
import { renderStudioComposition } from '../engine/compositor.js';
import DesktopStage from './DesktopStage.jsx';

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
  const ctx = c.getContext('2d');
  ctx.drawImage(img, 0, 0, c.width, c.height);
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

export default function StudioView({
  settings,
  comfyStatus,
  folders,
  isGenerating,
  progressLabel,
  onSaveSettings,
  onGoToEngine,
  onGenerateOffline,
  onGenerateComfy,
  onAssignFolder,
  onExportImage,
  onNotify,
  t,
}) {
  const fileInputRef = useRef(null);
  const customBaseInputRef = useRef(null);

  const [dragOver, setDragOver] = useState(false);
  const [jewelrySrc, setJewelrySrc] = useState(SAMPLE_JEWELRY[2].src); // default ring sample for instant wow
  const [jewelryTitle, setJewelryTitle] = useState(SAMPLE_JEWELRY[2].promptLabel);
  const [selectedSampleId, setSelectedSampleId] = useState(SAMPLE_JEWELRY[2].id);
  const [jewelryImg, setJewelryImg] = useState(null);

  const [mode, setMode] = useState('model'); // 'model' | 'scene'
  const [gender, setGender] = useState('female');
  const [modelPose, setModelPose] = useState('primary'); // 'primary' | 'alt'
  const [placement, setPlacement] = useState('hand');
  const [sceneId, setSceneId] = useState('pure-white');
  const [customBaseSrc, setCustomBaseSrc] = useState('');
  const [baseImg, setBaseImg] = useState(null);

  const modelPresetKey = (g, p, pose) => (pose === 'alt' ? `${g}_${p}_alt` : `${g}_${p}`);

  const [formatId, setFormatId] = useState('ig-post');
  const [stageTab, setStageTab] = useState('preview');
  const [lastResult, setLastResult] = useState(null);
  const [fineTuneOpen, setFineTuneOpen] = useState(true);

  const [transform, setTransform] = useState({
    nx: MODEL_PRESETS.female_hand.anchorX,
    ny: MODEL_PRESETS.female_hand.anchorY,
    scale: MODEL_PRESETS.female_hand.defaultScale,
    rotation: MODEL_PRESETS.female_hand.defaultRotation,
    tiltY: 0,
    skewX: 0,
    flipX: false,
  });

  const [cutoutOpts, setCutoutOpts] = useState({
    enabled: true,
    forceRecutout: false,
    threshold: 34,
    feather: 1.4,
    removeInnerHoles: true,
    manualErasePoints: [],
  });

  const [effects, setEffects] = useState({
    shadow: 0.85,
    reflection: 0.9,
    brilliance: 1.06,
    warmth: 0,
    wrapBlend: true,
    wrapCutoff: 0.92,
    hoopThroughLobe: true,
  });

  const [occlusionStrokes, setOcclusionStrokes] = useState([]);
  const [brushMode, setBrushMode] = useState(false);
  const [brushRadius, setBrushRadius] = useState(0.08);
  const [magicEraserMode, setMagicEraserMode] = useState(false);

  const [customPrompt, setCustomPrompt] = useState('');
  const [customNote, setCustomNote] = useState('');

  const activeFormat = useMemo(
    () => OUTPUT_FORMATS.find((f) => f.id === formatId) || OUTPUT_FORMATS[0],
    [formatId]
  );

  const activePreset = useMemo(() => {
    if (customBaseSrc) {
      return {
        id: 'custom',
        placement,
        anchorX: 0.5,
        anchorY: 0.5,
        focalX: 0.5,
        focalY: 0.5,
        defaultScale: 0.28,
        defaultRotation: 0,
        shadowColor: 'rgba(36, 26, 18, 0.5)',
        shadowOffsetX: 4,
        shadowOffsetY: 10,
        shadowBlur: 14,
        shadowOpacity: 0.52,
        warmth: 2,
        reflection: mode === 'scene' ? 0.14 : 0,
      };
    }
    if (mode === 'model') {
      const k = modelPresetKey(gender, placement, modelPose);
      return MODEL_PRESETS[k] || MODEL_PRESETS[`${gender}_${placement}`] || MODEL_PRESETS.female_hand;
    }
    return SCENE_PRESETS.find((s) => s.id === sceneId) || SCENE_PRESETS[0];
  }, [customBaseSrc, mode, gender, modelPose, placement, sceneId]);

  const autoPrompt = useMemo(
    () =>
      buildLocalJewelryPrompt({
        mode,
        gender,
        placement,
        sceneId: customBaseSrc ? 'custom' : sceneId,
        formatRatio: activeFormat.ratio,
        hoopThroughLobe: effects.hoopThroughLobe,
        pieceLabel: jewelryTitle || 'fine jewelry piece',
        customNote,
      }),
    [mode, gender, placement, sceneId, customBaseSrc, activeFormat.ratio, effects.hoopThroughLobe, jewelryTitle, customNote]
  );

  const effectivePrompt = customPrompt.trim() ? customPrompt : autoPrompt;

  // Load jewelry image
  useEffect(() => {
    if (!jewelrySrc) {
      setJewelryImg(null);
      return;
    }
    let alive = true;
    loadHtmlImage(jewelrySrc)
      .then((img) => {
        if (alive) setJewelryImg(img);
      })
      .catch(() => {
        if (alive) setJewelryImg(null);
      });
    return () => {
      alive = false;
    };
  }, [jewelrySrc]);

  // Load base model or studio backdrop image
  useEffect(() => {
    const src = customBaseSrc || activePreset?.src;
    if (!src) return;
    let alive = true;
    loadHtmlImage(src)
      .then((img) => {
        if (alive) setBaseImg(img);
      })
      .catch(() => {
        if (alive) setBaseImg(null);
      });
    return () => {
      alive = false;
    };
  }, [customBaseSrc, activePreset?.src]);

  // Compute smart cutout whenever jewelry image or cutout options change
  const jewelryCutout = useMemo(() => {
    if (!jewelryImg) return null;
    try {
      return processJewelryCutout(jewelryImg, cutoutOpts);
    } catch {
      return null;
    }
  }, [jewelryImg, cutoutOpts]);

  const resetTransformToPreset = (presetObj = activePreset) => {
    setTransform({
      nx: presetObj?.anchorX ?? 0.5,
      ny: presetObj?.anchorY ?? 0.5,
      scale: presetObj?.defaultScale ?? 0.25,
      rotation: presetObj?.defaultRotation ?? 0,
      tiltY: 0,
      skewX: 0,
      flipX: false,
    });
  };

  const applySample = (sample) => {
    setSelectedSampleId(sample.id);
    setJewelrySrc(sample.src);
    setJewelryTitle(sample.promptLabel);
    setCutoutOpts((o) => ({ ...o, manualErasePoints: [], forceRecutout: false }));
    setOcclusionStrokes([]);
    setMode('model');
    setPlacement(sample.recommendedPlacement);
    setCustomBaseSrc('');
    setEffects((e) => ({
      ...e,
      hoopThroughLobe: sample.recommendedHoopThroughLobe,
      wrapCutoff: sample.recommendedPlacement === 'hand' ? 0.92 : 0.98,
    }));
    const nextPreset =
      MODEL_PRESETS[modelPresetKey(gender, sample.recommendedPlacement, modelPose)] ||
      MODEL_PRESETS[`${gender}_${sample.recommendedPlacement}`];
    if (nextPreset) resetTransformToPreset(nextPreset);
    setStageTab('preview');
  };

  const handleJewelryFile = (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      setSelectedSampleId('');
      setJewelrySrc(String(reader.result || ''));
      setJewelryTitle(file.name.replace(/\.[^.]+$/, ''));
      setCutoutOpts((o) => ({ ...o, manualErasePoints: [], forceRecutout: false }));
      setOcclusionStrokes([]);
      setStageTab('preview');
    };
    reader.readAsDataURL(file);
  };

  const handleCustomBaseFile = (file) => {
    if (!file || !file.type.startsWith('image/')) return;
    const reader = new FileReader();
    reader.onload = () => {
      setCustomBaseSrc(String(reader.result || ''));
      setStageTab('preview');
    };
    reader.readAsDataURL(file);
  };

  const handleModeSwitch = (nextMode) => {
    setMode(nextMode);
    setCustomBaseSrc('');
    const p =
      nextMode === 'model'
        ? MODEL_PRESETS[modelPresetKey(gender, placement, modelPose)] ||
          MODEL_PRESETS[`${gender}_${placement}`]
        : SCENE_PRESETS.find((s) => s.id === sceneId) || SCENE_PRESETS[0];
    resetTransformToPreset(p);
    setStageTab('preview');
  };

  const handleGenderSwitch = (nextGender) => {
    setGender(nextGender);
    setCustomBaseSrc('');
    const p =
      MODEL_PRESETS[modelPresetKey(nextGender, placement, modelPose)] ||
      MODEL_PRESETS[`${nextGender}_${placement}`];
    resetTransformToPreset(p);
  };

  const handlePoseSwitch = (nextPose) => {
    setModelPose(nextPose);
    setCustomBaseSrc('');
    const p =
      MODEL_PRESETS[modelPresetKey(gender, placement, nextPose)] ||
      MODEL_PRESETS[`${gender}_${placement}`];
    resetTransformToPreset(p);
  };

  const handlePlacementSwitch = (nextPlacement) => {
    setPlacement(nextPlacement);
    setCustomBaseSrc('');
    const p =
      MODEL_PRESETS[modelPresetKey(gender, nextPlacement, modelPose)] ||
      MODEL_PRESETS[`${gender}_${nextPlacement}`];
    resetTransformToPreset(p);
  };

  const handleSceneSwitch = (nextSceneId) => {
    setSceneId(nextSceneId);
    setCustomBaseSrc('');
    const p = SCENE_PRESETS.find((s) => s.id === nextSceneId);
    if (p) resetTransformToPreset(p);
  };

  const handleOcclusionStrokeAdd = (stroke, isNew) => {
    if (isNew) {
      setOcclusionStrokes((prev) => [...prev, stroke]);
    } else {
      setOcclusionStrokes((prev) => {
        if (prev.length === 0) return [stroke];
        const copy = prev.slice();
        copy[copy.length - 1] = stroke;
        return copy;
      });
    }
  };

  const watermark = useMemo(
    () => ({
      enabled: Boolean(settings.watermarkEnabled),
      text: settings.watermarkText || '',
      opacity: settings.watermarkOpacity ?? 0.55,
      position: settings.watermarkPosition || 'bottom-right',
    }),
    [settings.watermarkEnabled, settings.watermarkText, settings.watermarkOpacity, settings.watermarkPosition]
  );

  const handleRunRender = async () => {
    if (!jewelryImg || !baseImg) {
      onNotify(t.studio.noJewelryTitle, 'error');
      return;
    }

    if (settings.renderEngine === 'comfyui') {
      if (!comfyStatus?.ok) {
        onNotify(t.studio.comfyNeedConnect, 'error');
        return;
      }
      const jewelryDataUrl = imageToDataUrl(jewelryImg, 1280, 'image/png');
      const referenceDataUrl = imageToDataUrl(baseImg, 1280, 'image/jpeg');
      const res = await onGenerateComfy({
        prompt: effectivePrompt,
        jewelryDataUrl,
        referenceDataUrl,
        aspectRatio: activeFormat.ratio,
        title: jewelryTitle || 'Jewelry 3D',
        mode,
        gender,
        placement,
        sceneId: customBaseSrc ? 'custom' : sceneId,
        formatId: activeFormat.id,
        formatLabel: activeFormat.label,
        width: activeFormat.width,
        height: activeFormat.height,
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
      if (res) {
        setLastResult(res);
        setStageTab('result');
      }
      return;
    }

    // Instant Offline Pro: full-res local canvas composition
    const outCanvas = document.createElement('canvas');
    renderStudioComposition(outCanvas, {
      width: activeFormat.width,
      height: activeFormat.height,
      baseImage: baseImg,
      jewelryCutout,
      mode,
      preset: activePreset,
      transform,
      effects,
      occlusionStrokes,
      watermark,
    });
    const imageDataUrl = outCanvas.toDataURL('image/png');
    const thumbDataUrl = makeThumbDataUrl(outCanvas);
    const beforeCanvas = document.createElement('canvas');
    renderStudioComposition(beforeCanvas, {
      width: Math.min(1080, activeFormat.width),
      height: Math.round((Math.min(1080, activeFormat.width) * activeFormat.height) / activeFormat.width),
      baseImage: baseImg,
      jewelryCutout: null,
      mode,
      preset: activePreset,
      transform,
      effects,
    });
    const beforeDataUrl = beforeCanvas.toDataURL('image/jpeg', 0.85);

    const saved = await onGenerateOffline({
      imageDataUrl,
      thumbDataUrl,
      beforeDataUrl,
      title: jewelryTitle || 'Jewelry Studio',
      mode,
      gender,
      placement,
      sceneId: customBaseSrc ? 'custom' : sceneId,
      formatId: activeFormat.id,
      formatLabel: activeFormat.label,
      ratio: activeFormat.ratio,
      width: activeFormat.width,
      height: activeFormat.height,
      engineLabel: 'Offline Studio Pro',
    });
    if (saved) {
      setLastResult(saved);
      setStageTab('result');
    }
  };

  return (
    <div className="studio-layout">
      {/* Left Inspector Controls */}
      <aside className="studio-controls">
        {/* 1. Upload Jewelry & Samples */}
        <div className="control-card">
          <div className="section-label">
            <span>{t.studio.uploadTitle}</span>
          </div>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            style={{ display: 'none' }}
            onChange={(e) => handleJewelryFile(e.target.files?.[0])}
          />
          <div
            className={`dropzone ${dragOver ? 'drag-over' : ''}`}
            onClick={() => fileInputRef.current?.click()}
            onDragOver={(e) => {
              e.preventDefault();
              setDragOver(true);
            }}
            onDragLeave={() => setDragOver(false)}
            onDrop={(e) => {
              e.preventDefault();
              setDragOver(false);
              handleJewelryFile(e.dataTransfer.files?.[0]);
            }}
          >
            <div className="dropzone-thumb">
              {jewelrySrc ? <img src={jewelrySrc} alt="" /> : <Upload size={20} />}
            </div>
            <div className="dropzone-info">
              <div className="dropzone-title">{jewelryTitle || t.studio.uploadTitle}</div>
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
                <span style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', width: '100%', textAlign: 'center' }}>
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
        </div>

        {/* 2. Mode, Models, Scenes & Custom Backdrop */}
        <div className="control-card">
          <div className="section-label">
            <span>{t.studio.modeLabel}</span>
          </div>
          <div className="segmented">
            <button
              type="button"
              className={`seg-btn ${mode === 'model' ? 'active' : ''}`}
              onClick={() => handleModeSwitch('model')}
            >
              {t.studio.modeModel}
            </button>
            <button
              type="button"
              className={`seg-btn ${mode === 'scene' ? 'active' : ''}`}
              onClick={() => handleModeSwitch('scene')}
            >
              {t.studio.modeScene}
            </button>
          </div>

          {mode === 'model' ? (
            <>
              <div className="segmented">
                <button
                  type="button"
                  className={`seg-btn ${gender === 'female' ? 'active' : ''}`}
                  onClick={() => handleGenderSwitch('female')}
                >
                  {t.studio.genderFemale}
                </button>
                <button
                  type="button"
                  className={`seg-btn ${gender === 'male' ? 'active' : ''}`}
                  onClick={() => handleGenderSwitch('male')}
                >
                  {t.studio.genderMale}
                </button>
              </div>
              <div className="segmented">
                <button
                  type="button"
                  className={`seg-btn ${modelPose === 'primary' ? 'active' : ''}`}
                  onClick={() => handlePoseSwitch('primary')}
                >
                  {t.studio.pose1}
                </button>
                <button
                  type="button"
                  className={`seg-btn ${modelPose === 'alt' ? 'active' : ''}`}
                  onClick={() => handlePoseSwitch('alt')}
                >
                  {t.studio.pose2}
                </button>
              </div>
              <div className="thumb-grid">
                {PLACEMENT_IDS.map((pid) => {
                  const preset =
                    MODEL_PRESETS[modelPresetKey(gender, pid, modelPose)] ||
                    MODEL_PRESETS[`${gender}_${pid}`];
                  const isActive = !customBaseSrc && placement === pid;
                  return (
                    <button
                      key={pid}
                      type="button"
                      className={`preset-tile ${isActive ? 'active' : ''}`}
                      onClick={() => handlePlacementSwitch(pid)}
                    >
                      <img src={preset.src} alt={pid} />
                      <span>{t.placements[pid]}</span>
                    </button>
                  );
                })}
              </div>
            </>
          ) : (
            <div className="thumb-grid scenes">
              {SCENE_PRESETS.map((scene) => {
                const isActive = !customBaseSrc && sceneId === scene.id;
                return (
                  <button
                    key={scene.id}
                    type="button"
                    className={`preset-tile ${isActive ? 'active' : ''}`}
                    onClick={() => handleSceneSwitch(scene.id)}
                  >
                    <img src={scene.src} alt={scene.id} />
                    <span>{t.scenes[scene.id] || scene.id}</span>
                  </button>
                );
              })}
            </div>
          )}

          <input
            ref={customBaseInputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp"
            style={{ display: 'none' }}
            onChange={(e) => handleCustomBaseFile(e.target.files?.[0])}
          />
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              className="btn btn-sm"
              style={{ flex: 1 }}
              onClick={() => customBaseInputRef.current?.click()}
            >
              <ImagePlus size={14} />
              <span>{customBaseSrc ? t.studio.customBaseActive : t.studio.customBase}</span>
            </button>
            {customBaseSrc && (
              <button type="button" className="btn btn-sm" onClick={() => setCustomBaseSrc('')}>
                {t.studio.clearCustomBase}
              </button>
            )}
          </div>
        </div>

        {/* 3. Output Format */}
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
                title={`${fmt.width}×${fmt.height}`}
              >
                {fmt.id === 'hires-catalog' ? '2K' : fmt.ratio}
              </button>
            ))}
          </div>
        </div>

        {/* 4. Local Engine Switcher */}
        <div className="control-card">
          <div className="section-label">
            <span>{t.studio.engineLabel}</span>
          </div>
          <div className="engine-options">
            <button
              type="button"
              className={`engine-card ${settings.renderEngine !== 'comfyui' ? 'active' : ''}`}
              onClick={() => onSaveSettings({ renderEngine: 'offline' })}
            >
              <div className="engine-card-icon">
                <Sliders size={16} />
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
                <Cpu size={16} />
              </div>
              <div>
                <div className="engine-card-title">{t.studio.engineComfy}</div>
                <div className="engine-card-desc">{t.studio.engineComfyDesc}</div>
              </div>
            </button>
          </div>

          {settings.renderEngine === 'comfyui' && (
            <>
              {!comfyStatus?.ok && (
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

              <div>
                <div className="slider-head" style={{ marginBottom: '4px' }}>
                  <span>{t.studio.promptLabel}</span>
                  {customPrompt && (
                    <button
                      type="button"
                      style={{ background: 'none', border: 'none', padding: 0, fontSize: '11px', color: 'var(--gold)', fontWeight: 600 }}
                      onClick={() => setCustomPrompt('')}
                    >
                      {t.studio.promptReset}
                    </button>
                  )}
                </div>
                <textarea
                  className="textarea"
                  value={effectivePrompt}
                  onChange={(e) => setCustomPrompt(e.target.value)}
                />
                <input
                  className="input"
                  style={{ marginTop: '6px', fontSize: '12px' }}
                  placeholder={t.studio.promptNotePlaceholder}
                  value={customNote}
                  onChange={(e) => setCustomNote(e.target.value)}
                />
              </div>

              <div className="field-grid-3">
                <div>
                  <label className="field-label">{t.studio.steps}</label>
                  <input
                    className="input"
                    type="number"
                    min="1"
                    max="60"
                    value={settings.comfySteps ?? 4}
                    onChange={(e) => onSaveSettings({ comfySteps: Number(e.target.value) || 4 }, true)}
                  />
                </div>
                <div>
                  <label className="field-label">{t.studio.cfg}</label>
                  <input
                    className="input"
                    type="number"
                    step="0.5"
                    min="0.5"
                    max="15"
                    value={settings.comfyCfg ?? 1.0}
                    onChange={(e) => onSaveSettings({ comfyCfg: Number(e.target.value) || 1.0 }, true)}
                  />
                </div>
                <div>
                  <label className="field-label">{t.studio.seed}</label>
                  <input
                    className="input"
                    type="number"
                    value={settings.comfySeed ?? -1}
                    onChange={(e) => onSaveSettings({ comfySeed: Number(e.target.value) }, true)}
                  />
                </div>
              </div>
            </>
          )}

          <button
            type="button"
            className={`btn btn-block ${settings.renderEngine === 'comfyui' ? 'btn-gold' : 'btn-primary'}`}
            onClick={handleRunRender}
            disabled={isGenerating || !jewelryImg || !baseImg}
          >
            <Sparkles size={16} />
            <span>
              {isGenerating
                ? t.studio.generating
                : settings.renderEngine === 'comfyui'
                  ? t.studio.generateComfy
                  : t.studio.generateOffline}
            </span>
          </button>
        </div>

        {/* 5. Fine-Tune Accordion (Offline Pro Tools) */}
        <button
          type="button"
          className="accordion-toggle"
          onClick={() => setFineTuneOpen((v) => !v)}
        >
          <span>{t.studio.fineTune}</span>
          {fineTuneOpen ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>

        {fineTuneOpen && (
          <div className="accordion-body">
            {/* Position, Scale, Rotation & 3D Tilt/Skew */}
            <div className="sub-group">
              <div className="sub-title">
                <span>{t.studio.posSection}</span>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button
                    type="button"
                    className="btn btn-sm btn-icon"
                    onClick={() => setTransform((tr) => ({ ...tr, flipX: !tr.flipX }))}
                    title={t.studio.flipH}
                  >
                    <FlipHorizontal2 size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-sm btn-icon"
                    onClick={() => resetTransformToPreset()}
                    title={t.studio.resetPos}
                  >
                    <RotateCcw size={13} />
                  </button>
                </div>
              </div>

              <div className="slider-row">
                <div className="slider-head">
                  <span>{t.studio.scale}</span>
                  <span className="slider-val">{Math.round(transform.scale * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.06"
                  max="0.9"
                  step="0.005"
                  value={transform.scale}
                  onChange={(e) => setTransform((tr) => ({ ...tr, scale: Number(e.target.value) }))}
                />
              </div>

              <div className="slider-row">
                <div className="slider-head">
                  <span>{t.studio.rotate}</span>
                  <span className="slider-val">{Math.round(transform.rotation)}°</span>
                </div>
                <input
                  type="range"
                  min="-180"
                  max="180"
                  step="1"
                  value={transform.rotation}
                  onChange={(e) => setTransform((tr) => ({ ...tr, rotation: Number(e.target.value) }))}
                />
              </div>

              <div className="slider-row">
                <div className="slider-head">
                  <span>{t.studio.tiltY}</span>
                  <span className="slider-val">{Math.round((transform.tiltY || 0) * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="-0.5"
                  max="0.5"
                  step="0.02"
                  value={transform.tiltY || 0}
                  onChange={(e) => setTransform((tr) => ({ ...tr, tiltY: Number(e.target.value) }))}
                />
              </div>

              <div className="slider-row">
                <div className="slider-head">
                  <span>{t.studio.skewX}</span>
                  <span className="slider-val">{Math.round(transform.skewX || 0)}°</span>
                </div>
                <input
                  type="range"
                  min="-30"
                  max="30"
                  step="1"
                  value={transform.skewX || 0}
                  onChange={(e) => setTransform((tr) => ({ ...tr, skewX: Number(e.target.value) }))}
                />
              </div>
            </div>

            {/* Smart Cutout + Magic Eraser */}
            <div className="sub-group">
              <div className="sub-title">
                <span>{t.studio.cutoutSection}</span>
              </div>
              <label className="check-row">
                <span>{t.studio.cutoutToggle}</span>
                <input
                  type="checkbox"
                  checked={cutoutOpts.enabled}
                  onChange={(e) => setCutoutOpts((o) => ({ ...o, enabled: e.target.checked }))}
                />
              </label>
              <label className="check-row">
                <span>{t.studio.cutoutInner}</span>
                <input
                  type="checkbox"
                  checked={cutoutOpts.removeInnerHoles}
                  onChange={(e) =>
                    setCutoutOpts((o) => ({ ...o, removeInnerHoles: e.target.checked }))
                  }
                />
              </label>
              <label className="check-row">
                <span>{t.studio.cutoutForce}</span>
                <input
                  type="checkbox"
                  checked={cutoutOpts.forceRecutout}
                  onChange={(e) =>
                    setCutoutOpts((o) => ({ ...o, forceRecutout: e.target.checked }))
                  }
                />
              </label>
              <div className="slider-row">
                <div className="slider-head">
                  <span>{t.studio.cutoutThreshold}</span>
                  <span className="slider-val">{cutoutOpts.threshold}</span>
                </div>
                <input
                  type="range"
                  min="10"
                  max="80"
                  step="1"
                  value={cutoutOpts.threshold}
                  onChange={(e) =>
                    setCutoutOpts((o) => ({ ...o, threshold: Number(e.target.value) }))
                  }
                />
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${magicEraserMode ? 'btn-primary' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => {
                    setMagicEraserMode((v) => !v);
                    setBrushMode(false);
                  }}
                >
                  <Eraser size={13} />
                  <span>{t.studio.magicEraser}</span>
                </button>
                {cutoutOpts.manualErasePoints.length > 0 && (
                  <button
                    type="button"
                    className="btn btn-sm btn-icon"
                    onClick={() =>
                      setCutoutOpts((o) => ({
                        ...o,
                        manualErasePoints: o.manualErasePoints.slice(0, -1),
                      }))
                    }
                    title={t.studio.undoErase}
                  >
                    <Undo2 size={13} />
                  </button>
                )}
              </div>
            </div>

            {/* Manual Occlusion Brush */}
            <div className="sub-group">
              <div className="sub-title">
                <span>{t.studio.occlusionSection}</span>
              </div>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  className={`btn btn-sm ${brushMode ? 'btn-primary' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => {
                    setBrushMode((v) => !v);
                    setMagicEraserMode(false);
                  }}
                >
                  <Brush size={13} />
                  <span>{t.studio.occlusionBrush}</span>
                </button>
                {occlusionStrokes.length > 0 && (
                  <>
                    <button
                      type="button"
                      className="btn btn-sm btn-icon"
                      onClick={() => setOcclusionStrokes((s) => s.slice(0, -1))}
                      title={t.studio.undoStroke}
                    >
                      <Undo2 size={13} />
                    </button>
                    <button
                      type="button"
                      className="btn btn-sm"
                      onClick={() => setOcclusionStrokes([])}
                    >
                      {t.studio.clearStrokes}
                    </button>
                  </>
                )}
              </div>
              {brushMode && (
                <div className="slider-row">
                  <div className="slider-head">
                    <span>{t.studio.brushSize}</span>
                    <span className="slider-val">{Math.round(brushRadius * 100)}</span>
                  </div>
                  <input
                    type="range"
                    min="0.03"
                    max="0.22"
                    step="0.01"
                    value={brushRadius}
                    onChange={(e) => setBrushRadius(Number(e.target.value))}
                  />
                </div>
              )}
              <div className="tool-hint">{t.studio.occlusionHint}</div>
            </div>

            {/* Lighting, Shadows & Wrap Blend */}
            <div className="sub-group">
              <div className="sub-title">
                <span>{t.studio.lightingSection}</span>
              </div>
              <div className="slider-row">
                <div className="slider-head">
                  <span>{t.studio.shadow}</span>
                  <span className="slider-val">{Math.round(effects.shadow * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="1.4"
                  step="0.05"
                  value={effects.shadow}
                  onChange={(e) => setEffects((ef) => ({ ...ef, shadow: Number(e.target.value) }))}
                />
              </div>
              {mode === 'scene' && (
                <div className="slider-row">
                  <div className="slider-head">
                    <span>{t.studio.reflection}</span>
                    <span className="slider-val">{Math.round(effects.reflection * 100)}%</span>
                  </div>
                  <input
                    type="range"
                    min="0"
                    max="1.6"
                    step="0.05"
                    value={effects.reflection}
                    onChange={(e) =>
                      setEffects((ef) => ({ ...ef, reflection: Number(e.target.value) }))
                    }
                  />
                </div>
              )}
              <div className="slider-row">
                <div className="slider-head">
                  <span>{t.studio.brilliance}</span>
                  <span className="slider-val">{Math.round(effects.brilliance * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.6"
                  max="1.5"
                  step="0.02"
                  value={effects.brilliance}
                  onChange={(e) =>
                    setEffects((ef) => ({ ...ef, brilliance: Number(e.target.value) }))
                  }
                />
              </div>
              <div className="slider-row">
                <div className="slider-head">
                  <span>{t.studio.warmth}</span>
                  <span className="slider-val">{effects.warmth}</span>
                </div>
                <input
                  type="range"
                  min="-20"
                  max="25"
                  step="1"
                  value={effects.warmth}
                  onChange={(e) => setEffects((ef) => ({ ...ef, warmth: Number(e.target.value) }))}
                />
              </div>
              {mode === 'model' && (placement === 'hand' || placement === 'wrist') && (
                <>
                  <label className="check-row">
                    <span>{t.studio.wrapBlend}</span>
                    <input
                      type="checkbox"
                      checked={effects.wrapBlend}
                      onChange={(e) =>
                        setEffects((ef) => ({ ...ef, wrapBlend: e.target.checked }))
                      }
                    />
                  </label>
                  <div className="slider-row">
                    <div className="slider-head">
                      <span>{t.studio.wrapCutoff}</span>
                      <span className="slider-val">{Math.round(effects.wrapCutoff * 100)}%</span>
                    </div>
                    <input
                      type="range"
                      min="0.45"
                      max="1"
                      step="0.01"
                      value={effects.wrapCutoff}
                      onChange={(e) =>
                        setEffects((ef) => ({ ...ef, wrapCutoff: Number(e.target.value) }))
                      }
                    />
                  </div>
                </>
              )}
              {(placement === 'ear' || sceneId === 'ear-stand') && (
                <label className="check-row">
                  <span>{t.studio.hoopThroughLobe}</span>
                  <input
                    type="checkbox"
                    checked={effects.hoopThroughLobe}
                    onChange={(e) =>
                      setEffects((ef) => ({ ...ef, hoopThroughLobe: e.target.checked }))
                    }
                  />
                </label>
              )}
            </div>

            {/* Optional Personal Shop Watermark */}
            <div className="sub-group">
              <div className="sub-title">
                <span>{t.studio.watermarkSection}</span>
              </div>
              <label className="check-row">
                <span>{t.studio.watermarkEnable}</span>
                <input
                  type="checkbox"
                  checked={Boolean(settings.watermarkEnabled)}
                  onChange={(e) => onSaveSettings({ watermarkEnabled: e.target.checked }, true)}
                />
              </label>
              {settings.watermarkEnabled && (
                <>
                  <input
                    className="input"
                    placeholder="My Jewelry Shop"
                    value={settings.watermarkText || ''}
                    onChange={(e) => onSaveSettings({ watermarkText: e.target.value }, true)}
                    onBlur={(e) => onSaveSettings({ watermarkText: e.target.value })}
                  />
                  <div className="field-grid-2">
                    <select
                      className="select"
                      value={settings.watermarkPosition || 'bottom-right'}
                      onChange={(e) => onSaveSettings({ watermarkPosition: e.target.value }, true)}
                    >
                      <option value="bottom-right">{t.studio.posBottomRight}</option>
                      <option value="bottom-left">{t.studio.posBottomLeft}</option>
                      <option value="top-right">{t.studio.posTopRight}</option>
                      <option value="top-left">{t.studio.posTopLeft}</option>
                      <option value="center">{t.studio.posCenter}</option>
                    </select>
                    <input
                      type="range"
                      min="0.15"
                      max="1"
                      step="0.05"
                      value={settings.watermarkOpacity ?? 0.55}
                      onChange={(e) =>
                        onSaveSettings({ watermarkOpacity: Number(e.target.value) }, true)
                      }
                    />
                  </div>
                </>
              )}
            </div>
          </div>
        )}
      </aside>

      {/* Right Stage Viewport */}
      <DesktopStage
        stageTab={stageTab}
        onStageTabChange={setStageTab}
        format={activeFormat}
        baseImage={baseImg}
        jewelryCutout={jewelryCutout}
        hasJewelry={Boolean(jewelryImg)}
        mode={mode}
        preset={activePreset}
        transform={transform}
        onTransformChange={setTransform}
        effects={effects}
        occlusionStrokes={occlusionStrokes}
        onOcclusionStrokeAdd={handleOcclusionStrokeAdd}
        brushMode={brushMode}
        brushRadius={brushRadius}
        magicEraserMode={magicEraserMode}
        onMagicErasePoint={(pt) =>
          setCutoutOpts((o) => ({
            ...o,
            manualErasePoints: [...o.manualErasePoints, pt],
          }))
        }
        watermark={watermark}
        isGenerating={isGenerating}
        progressLabel={progressLabel}
        lastResult={lastResult}
        folders={folders}
        onAssignFolder={async (id, fid) => {
          const updated = await onAssignFolder(id, fid);
          if (updated) setLastResult(updated);
        }}
        onExportImage={onExportImage}
        t={t}
      />
    </div>
  );
}
