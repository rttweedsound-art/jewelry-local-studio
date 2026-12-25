import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Download,
  FolderPlus,
  Gem,
  MoveHorizontal,
  SlidersHorizontal,
  Sparkles,
} from 'lucide-react';
import {
  canvasNormToJewelryLocal,
  renderStudioComposition,
} from '../engine/compositor.js';

export function BeforeAfterCompare({ beforeUrl, afterUrl, aspectStyle, t }) {
  const [split, setSplit] = useState(50);
  const boxRef = useRef(null);
  const draggingRef = useRef(false);

  const updateFromClientX = (clientX) => {
    const rect = boxRef.current?.getBoundingClientRect();
    if (!rect || rect.width <= 0) return;
    const pct = Math.max(2, Math.min(98, ((clientX - rect.left) / rect.width) * 100));
    setSplit(pct);
  };

  return (
    <div
      ref={boxRef}
      className="compare-box"
      style={aspectStyle}
      onPointerDown={(e) => {
        draggingRef.current = true;
        e.currentTarget.setPointerCapture(e.pointerId);
        updateFromClientX(e.clientX);
      }}
      onPointerMove={(e) => {
        if (!draggingRef.current) return;
        updateFromClientX(e.clientX);
      }}
      onPointerUp={(e) => {
        draggingRef.current = false;
        e.currentTarget.releasePointerCapture(e.pointerId);
      }}
    >
      <img src={beforeUrl || afterUrl} alt={t.studio.compareBefore} />
      <div
        className="compare-after-layer"
        style={{ clipPath: `inset(0 0 0 ${split}%)` }}
      >
        <img src={afterUrl} alt={t.studio.compareAfter} />
      </div>
      <div className="compare-divider" style={{ left: `${split}%` }}>
        <div className="compare-knob">
          <MoveHorizontal size={16} />
        </div>
      </div>
      <span className="compare-label left">{t.studio.compareBefore}</span>
      <span className="compare-label right">{t.studio.compareAfter}</span>
    </div>
  );
}

export default function DesktopStage({
  stageTab,
  onStageTabChange,
  format,
  baseImage,
  jewelryCutout,
  hasJewelry,
  mode,
  preset,
  transform,
  onTransformChange,
  effects,
  occlusionStrokes,
  onOcclusionStrokeAdd,
  brushMode,
  brushRadius,
  magicEraserMode,
  onMagicErasePoint,
  watermark,
  isGenerating,
  progressLabel,
  lastResult,
  folders,
  onAssignFolder,
  onExportImage,
  t,
}) {
  const viewportRef = useRef(null);
  const canvasRef = useRef(null);
  const renderMetaRef = useRef(null);
  const dragRef = useRef(null);
  const activeStrokeRef = useRef(null);
  const [boxSize, setBoxSize] = useState({ width: 520, height: 520 });
  const [isDragging, setIsDragging] = useState(false);

  // Fit canvas frame cleanly inside viewport maintaining exact output aspect ratio
  useEffect(() => {
    const el = viewportRef.current;
    if (!el) return;
    const recalc = () => {
      const availW = Math.max(240, el.clientWidth - 44);
      const availH = Math.max(240, el.clientHeight - 44);
      const ratio = format.width / format.height;
      let w = availW;
      let h = w / ratio;
      if (h > availH) {
        h = availH;
        w = h * ratio;
      }
      setBoxSize({ width: Math.round(w), height: Math.round(h) });
    };
    recalc();
    const obs = new ResizeObserver(recalc);
    obs.observe(el);
    return () => obs.disconnect();
  }, [format.width, format.height]);

  // Live render on canvas
  useEffect(() => {
    if (stageTab !== 'preview' || !canvasRef.current || !baseImage) return;
    const previewW = Math.min(1080, format.width);
    const previewH = Math.round((previewW * format.height) / format.width);
    renderMetaRef.current = renderStudioComposition(canvasRef.current, {
      width: previewW,
      height: previewH,
      baseImage,
      jewelryCutout,
      mode,
      preset,
      transform,
      effects,
      occlusionStrokes,
      watermark,
    });
  }, [
    stageTab,
    format,
    baseImage,
    jewelryCutout,
    mode,
    preset,
    transform,
    effects,
    occlusionStrokes,
    watermark,
  ]);

  const getCanvasNorm = (clientX, clientY) => {
    const rect = canvasRef.current?.getBoundingClientRect();
    if (!rect || rect.width === 0 || rect.height === 0) return null;
    return {
      nx: (clientX - rect.left) / rect.width,
      ny: (clientY - rect.top) / rect.height,
    };
  };

  const handlePointerDown = (e) => {
    if (!jewelryCutout?.canvas || !renderMetaRef.current) return;
    const pt = getCanvasNorm(e.clientX, e.clientY);
    if (!pt) return;
    const { rect, jewelryBox } = renderMetaRef.current;
    const canvasW = canvasRef.current.width;
    const canvasH = canvasRef.current.height;

    if (magicEraserMode) {
      const local = canvasNormToJewelryLocal(pt.nx, pt.ny, canvasW, canvasH, jewelryBox, transform);
      if (local && Math.abs(local.lx) <= 0.55 && Math.abs(local.ly) <= 0.55) {
        onMagicErasePoint({ nx: local.lx + 0.5, ny: local.ly + 0.5 });
      }
      return;
    }

    if (brushMode) {
      const local = canvasNormToJewelryLocal(pt.nx, pt.ny, canvasW, canvasH, jewelryBox, transform);
      if (!local) return;
      e.currentTarget.setPointerCapture(e.pointerId);
      activeStrokeRef.current = {
        points: [local],
        radius: brushRadius,
        strength: 0.9,
      };
      onOcclusionStrokeAdd(activeStrokeRef.current, true);
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragRef.current = {
      startClientX: e.clientX,
      startClientY: e.clientY,
      origNx: transform.nx,
      origNy: transform.ny,
      drawW: rect.drawW,
      drawH: rect.drawH,
      canvasW,
      canvasH,
      dispW: canvasRef.current.getBoundingClientRect().width,
      dispH: canvasRef.current.getBoundingClientRect().height,
    };
  };

  const handlePointerMove = (e) => {
    if (brushMode && activeStrokeRef.current && renderMetaRef.current) {
      const pt = getCanvasNorm(e.clientX, e.clientY);
      if (!pt) return;
      const local = canvasNormToJewelryLocal(
        pt.nx,
        pt.ny,
        canvasRef.current.width,
        canvasRef.current.height,
        renderMetaRef.current.jewelryBox,
        transform
      );
      if (!local) return;
      activeStrokeRef.current = {
        ...activeStrokeRef.current,
        points: [...activeStrokeRef.current.points, local],
      };
      onOcclusionStrokeAdd(activeStrokeRef.current, false);
      return;
    }

    if (!dragRef.current) return;
    const d = dragRef.current;
    const dxCanvas = ((e.clientX - d.startClientX) / d.dispW) * d.canvasW;
    const dyCanvas = ((e.clientY - d.startClientY) / d.dispH) * d.canvasH;
    const nextNx = Math.max(0.05, Math.min(0.95, d.origNx + dxCanvas / Math.max(1, d.drawW)));
    const nextNy = Math.max(0.05, Math.min(0.95, d.origNy + dyCanvas / Math.max(1, d.drawH)));
    onTransformChange({ ...transform, nx: nextNx, ny: nextNy });
  };

  const handlePointerUp = (e) => {
    if (activeStrokeRef.current) {
      activeStrokeRef.current = null;
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
      return;
    }
    if (dragRef.current) {
      dragRef.current = null;
      setIsDragging(false);
      try {
        e.currentTarget.releasePointerCapture(e.pointerId);
      } catch {
        // ignore
      }
    }
  };

  const canvasCursor = magicEraserMode || brushMode
    ? 'cursor-crosshair'
    : isDragging
      ? 'cursor-grabbing'
      : 'cursor-grab';

  const frameStyle = { width: `${boxSize.width}px`, height: `${boxSize.height}px` };

  return (
    <section className="stage-pane">
      <div className="stage-topbar">
        <div className="stage-tabs">
          <button
            type="button"
            className={`stage-tab ${stageTab === 'preview' ? 'active' : ''}`}
            onClick={() => onStageTabChange('preview')}
          >
            <SlidersHorizontal size={14} />
            <span>{t.studio.tabPreview}</span>
          </button>
          <button
            type="button"
            className={`stage-tab ${stageTab === 'result' ? 'active' : ''}`}
            onClick={() => onStageTabChange('result')}
            disabled={!lastResult}
          >
            <Sparkles size={14} />
            <span>{t.studio.tabResult}</span>
          </button>
        </div>

        <div className="stage-actions">
          {lastResult && (
            <>
              <span className="badge-saved">
                <CheckCircle2 size={13} />
                {t.studio.savedBadge}
              </span>
              <select
                className="select"
                style={{ width: 'auto', padding: '5px 8px', fontSize: '12px' }}
                value={lastResult.folderId || ''}
                onChange={(e) => onAssignFolder(lastResult.id, e.target.value)}
                aria-label={t.studio.assignCollection}
              >
                <option value="">{t.gallery.folderNone}</option>
                {folders.map((f) => (
                  <option key={f.id} value={f.id}>
                    {f.nameTh || f.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onExportImage(lastResult.imageUrl, 'png', lastResult.title)}
              >
                <Download size={14} />
                <span>{t.studio.savePng}</span>
              </button>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => onExportImage(lastResult.imageUrl, 'jpg', lastResult.title)}
              >
                <FolderPlus size={14} />
                <span>{t.studio.saveJpg}</span>
              </button>
            </>
          )}
        </div>
      </div>

      <div className="stage-viewport" ref={viewportRef}>
        {stageTab === 'result' && lastResult ? (
          <BeforeAfterCompare
            beforeUrl={lastResult.beforeUrl || lastResult.imageUrl}
            afterUrl={lastResult.imageUrl}
            aspectStyle={frameStyle}
            t={t}
          />
        ) : !baseImage ? (
          <div className="empty-stage">
            <div className="empty-icon">
              <Gem size={26} />
            </div>
            <strong>{t.studio.noJewelryTitle}</strong>
            <span>{t.studio.noJewelryDesc}</span>
          </div>
        ) : (
          <div className="canvas-frame" style={frameStyle}>
            <canvas
              ref={canvasRef}
              className={`stage-canvas ${canvasCursor}`}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
            />
            {!hasJewelry && (
              <div className="render-overlay" style={{ background: 'rgba(247,246,242,0.52)' }}>
                <div className="empty-icon">
                  <Gem size={24} />
                </div>
                <strong>{t.studio.noJewelryTitle}</strong>
                <span style={{ fontSize: '12.5px', color: 'var(--ink-secondary)' }}>
                  {t.studio.noJewelryDesc}
                </span>
              </div>
            )}
          </div>
        )}

        {isGenerating && (
          <div className="render-overlay">
            <div className="spinner" />
            <div style={{ fontWeight: 700, fontSize: '15px' }}>{t.studio.generating}</div>
            {progressLabel && (
              <div style={{ fontSize: '12.5px', color: 'var(--ink-secondary)' }}>
                {progressLabel}
              </div>
            )}
          </div>
        )}
      </div>

      <div className="stage-footer-bar">
        <span>
          {brushMode
            ? t.studio.occlusionHint
            : magicEraserMode
              ? t.studio.magicEraserHint
              : t.studio.stageHint}
        </span>
        <span>
          {format.label} · {format.ratio} ({format.width}×{format.height})
        </span>
      </div>
    </section>
  );
}
