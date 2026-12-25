/**
 * Focal-aware cover crop rectangle so ears, hands, wrists, and pedestals
 * frame cleanly across 1:1, 9:16, 4:5, and 16:9 aspect ratios.
 */
export function computeCoverRect(canvasW, canvasH, imgW, imgH, focalX = 0.5, focalY = 0.5) {
  const scale = Math.max(canvasW / imgW, canvasH / imgH);
  const drawW = imgW * scale;
  const drawH = imgH * scale;

  let drawX = canvasW * 0.5 - focalX * drawW;
  let drawY = canvasH * 0.5 - focalY * drawH;

  drawX = Math.min(0, Math.max(canvasW - drawW, drawX));
  drawY = Math.min(0, Math.max(canvasH - drawH, drawY));

  return { drawX, drawY, drawW, drawH, scale };
}

function getOrCreateScratch(ref, w, h) {
  if (!ref.canvas) ref.canvas = document.createElement('canvas');
  if (ref.canvas.width !== w || ref.canvas.height !== h) {
    ref.canvas.width = w;
    ref.canvas.height = h;
  }
  const ctx = ref.canvas.getContext('2d');
  ctx.clearRect(0, 0, w, h);
  return { canvas: ref.canvas, ctx };
}

const shadowScratch = { canvas: null };
const jewelScratch = { canvas: null };
const reflScratch = { canvas: null };
const lobeScratch = { canvas: null };

export function computeJewelryGeometry(rect, jewelryCutout, transform) {
  const jw = jewelryCutout.width;
  const jh = jewelryCutout.height;
  const aspect = jw / Math.max(1, jh);
  const baseDim = Math.min(rect.drawW, rect.drawH);
  const maxSpan = baseDim * transform.scale;

  let targetW;
  let targetH;
  if (aspect >= 1) {
    targetW = maxSpan;
    targetH = maxSpan / aspect;
  } else {
    targetH = maxSpan;
    targetW = maxSpan * aspect;
  }

  const cx = rect.drawX + transform.nx * rect.drawW;
  const cy = rect.drawY + transform.ny * rect.drawH;

  return { cx, cy, targetW, targetH };
}

/**
 * Compute 2D affine matrix components for 3D Tilt (vertical foreshortening) and SkewX shear.
 */
function getTiltTransform(transform) {
  const tiltY = Math.max(-0.55, Math.min(0.55, Number(transform?.tiltY) || 0));
  const skewXDeg = Math.max(-35, Math.min(35, Number(transform?.skewX) || 0));
  const scaleY = Math.max(0.45, 1 - Math.abs(tiltY) * 0.72);
  const skewX = Math.tan((skewXDeg * Math.PI) / 180);
  const flipScaleX = transform?.flipX ? -1 : 1;
  return { scaleY, skewX, flipScaleX };
}

/**
 * Convert normalized canvas coordinates (0..1) into local jewelry space
 * (centered at 0,0, normalized by targetW / targetH) so occlusion brush strokes
 * follow the piece even when moved, scaled, tilted, or rotated.
 */
export function canvasNormToJewelryLocal(canvasNormX, canvasNormY, width, height, jewelryBox, transform) {
  if (!jewelryBox) return null;
  const px = canvasNormX * width - jewelryBox.cx;
  const py = canvasNormY * height - jewelryBox.cy;
  const rad = -(jewelryBox.rotation || 0);
  const cos = Math.cos(rad);
  const sin = Math.sin(rad);
  // Undo rotation
  const rx = px * cos - py * sin;
  const ry = px * sin + py * cos;
  const { scaleY, skewX, flipScaleX } = getTiltTransform(transform);
  // Undo ctx.transform(flipScaleX, 0, skewX * flipScaleX, scaleY, 0, 0)
  const uy = ry / scaleY;
  const ux = (rx - skewX * flipScaleX * uy) / flipScaleX;
  return {
    lx: ux / Math.max(1, jewelryBox.targetW),
    ly: uy / Math.max(1, jewelryBox.targetH),
  };
}

function drawWatermark(ctx, width, height, watermark) {
  if (!watermark?.enabled || !String(watermark.text || '').trim()) return;
  const text = String(watermark.text).trim();
  const opacity = Math.max(0.1, Math.min(1, Number(watermark.opacity ?? 0.55)));
  const pos = watermark.position || 'bottom-right';
  const baseSize = Math.max(14, Math.round(Math.min(width, height) * 0.032));
  const pad = Math.round(Math.min(width, height) * 0.042);

  ctx.save();
  ctx.globalAlpha = opacity;
  ctx.font = `600 ${baseSize}px -apple-system, BlinkMacSystemFont, "Segoe UI", system-ui, sans-serif`;
  ctx.textBaseline = 'middle';

  let x = width - pad;
  let y = height - pad;
  ctx.textAlign = 'right';

  if (pos === 'bottom-left') {
    x = pad;
    y = height - pad;
    ctx.textAlign = 'left';
  } else if (pos === 'top-right') {
    x = width - pad;
    y = pad;
    ctx.textAlign = 'right';
  } else if (pos === 'top-left') {
    x = pad;
    y = pad;
    ctx.textAlign = 'left';
  } else if (pos === 'center') {
    x = width * 0.5;
    y = height * 0.5;
    ctx.textAlign = 'center';
  }

  ctx.shadowColor = 'rgba(0, 0, 0, 0.42)';
  ctx.shadowBlur = Math.max(3, Math.round(baseSize * 0.25));
  ctx.shadowOffsetY = 1;
  ctx.fillStyle = '#ffffff';
  ctx.fillText(text, x, y);
  ctx.restore();
}

/**
 * Render photorealistic offline studio composition with:
 * - Smart cutout silhouette masking before shadows/reflections
 * - 3D perspective tilt (tiltY foreshortening & skewX shear)
 * - Cylindrical wrap shading & lobe occlusion
 * - Manual occlusion brush strokes (destination-out tucking behind skin/fingers)
 * - Optional personal shop watermark
 */
export function renderStudioComposition(targetCanvas, state) {
  const {
    width,
    height,
    baseImage,
    jewelryCutout,
    mode,
    preset,
    transform,
    effects,
    occlusionStrokes = [],
    watermark = null,
  } = state;
  if (!targetCanvas || !baseImage) return null;

  if (targetCanvas.width !== width || targetCanvas.height !== height) {
    targetCanvas.width = width;
    targetCanvas.height = height;
  }

  const ctx = targetCanvas.getContext('2d');
  ctx.clearRect(0, 0, width, height);

  const imgW = baseImage.naturalWidth || baseImage.width || 1024;
  const imgH = baseImage.naturalHeight || baseImage.height || 1024;
  const rect = computeCoverRect(
    width,
    height,
    imgW,
    imgH,
    preset?.focalX ?? 0.5,
    preset?.focalY ?? 0.5
  );

  // 1. Base portrait or studio backdrop
  ctx.save();
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(baseImage, rect.drawX, rect.drawY, rect.drawW, rect.drawH);
  ctx.restore();

  if (!jewelryCutout?.canvas) {
    drawWatermark(ctx, width, height, watermark);
    return { rect, jewelryBox: null };
  }

  const { cx, cy, targetW, targetH } = computeJewelryGeometry(rect, jewelryCutout, transform);
  const rad = ((transform.rotation || 0) * Math.PI) / 180;
  const { scaleY, skewX, flipScaleX } = getTiltTransform(transform);
  const scaleFactor = Math.min(width, height) / 1080;

  const isHandOrWristWrap =
    mode === 'model' &&
    (preset?.placement === 'hand' || preset?.placement === 'wrist') &&
    Boolean(effects?.wrapBlend);

  // 2. Color-graded + wrap-masked + occlusion-brushed jewelry silhouette
  const jPad = 16;
  const jw = Math.max(8, Math.ceil(targetW + jPad * 2));
  const jh = Math.max(8, Math.ceil(targetH + jPad * 2));
  const { canvas: jc, ctx: jctx } = getOrCreateScratch(jewelScratch, jw, jh);

  const warmthVal = (effects?.warmth ?? 0) + (preset?.warmth ?? 0);
  const brilliance = effects?.brilliance ?? 1.05;
  const brightness = 0.94 + brilliance * 0.08;
  const contrast = 0.96 + brilliance * 0.12;
  const saturate = 0.95 + brilliance * 0.08 + Math.max(0, warmthVal * 0.008);
  const sepia = Math.max(0, Math.min(0.28, warmthVal * 0.01));
  const hueShift = warmthVal < 0 ? warmthVal * 0.4 : 0;

  jctx.save();
  jctx.imageSmoothingEnabled = true;
  jctx.imageSmoothingQuality = 'high';
  jctx.filter = `brightness(${brightness.toFixed(3)}) contrast(${contrast.toFixed(3)}) saturate(${saturate.toFixed(3)}) sepia(${sepia.toFixed(3)}) hue-rotate(${hueShift.toFixed(1)}deg)`;
  jctx.drawImage(jewelryCutout.canvas, jPad, jPad, targetW, targetH);
  jctx.restore();

  if (preset?.ambientTint) {
    jctx.save();
    jctx.globalCompositeOperation = 'source-atop';
    jctx.fillStyle = preset.ambientTint;
    jctx.fillRect(0, 0, jw, jh);
    jctx.restore();
  }

  if (isHandOrWristWrap) {
    jctx.save();
    jctx.globalCompositeOperation = 'source-atop';
    const wrapGrad = jctx.createLinearGradient(jPad, 0, jPad + targetW, 0);
    wrapGrad.addColorStop(0, 'rgba(38, 22, 12, 0.48)');
    wrapGrad.addColorStop(0.18, 'rgba(38, 22, 12, 0.12)');
    wrapGrad.addColorStop(0.5, 'rgba(255, 248, 236, 0.12)');
    wrapGrad.addColorStop(0.82, 'rgba(38, 22, 12, 0.12)');
    wrapGrad.addColorStop(1, 'rgba(38, 22, 12, 0.48)');
    jctx.fillStyle = wrapGrad;
    jctx.fillRect(jPad, jPad, targetW, targetH);
    jctx.restore();

    jctx.save();
    jctx.globalCompositeOperation = 'destination-in';
    const sideMask = jctx.createLinearGradient(jPad, 0, jPad + targetW, 0);
    sideMask.addColorStop(0, 'rgba(255,255,255,0)');
    sideMask.addColorStop(0.06, 'rgba(255,255,255,0.92)');
    sideMask.addColorStop(0.11, 'rgba(255,255,255,1)');
    sideMask.addColorStop(0.89, 'rgba(255,255,255,1)');
    sideMask.addColorStop(0.94, 'rgba(255,255,255,0.92)');
    sideMask.addColorStop(1, 'rgba(255,255,255,0)');
    jctx.fillStyle = sideMask;
    jctx.fillRect(0, 0, jw, jh);
    jctx.restore();

    const wrapCutoff = Number.isFinite(effects?.wrapCutoff) ? effects.wrapCutoff : 0.98;
    if (wrapCutoff < 0.98) {
      const fadeStart = Math.max(0.25, Math.min(0.96, wrapCutoff));
      const fadeEnd = Math.min(1, fadeStart + 0.14);
      jctx.save();
      jctx.globalCompositeOperation = 'destination-in';
      const wrapMask = jctx.createLinearGradient(0, jPad, 0, jPad + targetH);
      wrapMask.addColorStop(0, 'rgba(255,255,255,1)');
      wrapMask.addColorStop(fadeStart, 'rgba(255,255,255,1)');
      wrapMask.addColorStop(fadeEnd, 'rgba(255,255,255,0)');
      wrapMask.addColorStop(1, 'rgba(255,255,255,0)');
      jctx.fillStyle = wrapMask;
      jctx.fillRect(0, 0, jw, jh);
      jctx.restore();
    }
  }

  if (
    (mode === 'model' && preset?.placement === 'neck') ||
    (mode === 'scene' && preset?.id === 'bust-stand')
  ) {
    jctx.save();
    jctx.globalCompositeOperation = 'destination-in';
    const neckMask = jctx.createLinearGradient(0, jPad, 0, jPad + targetH);
    neckMask.addColorStop(0, 'rgba(255,255,255,0)');
    neckMask.addColorStop(0.22, 'rgba(255,255,255,0.62)');
    neckMask.addColorStop(0.38, 'rgba(255,255,255,1)');
    neckMask.addColorStop(1, 'rgba(255,255,255,1)');
    jctx.fillStyle = neckMask;
    jctx.fillRect(0, 0, jw, jh);
    jctx.restore();
  }

  // Manual Occlusion Brush: softly erase tucked portions of the jewelry band/hoop
  if (Array.isArray(occlusionStrokes) && occlusionStrokes.length > 0) {
    jctx.save();
    jctx.globalCompositeOperation = 'destination-out';
    jctx.lineCap = 'round';
    jctx.lineJoin = 'round';
    const jCenterX = jPad + targetW * 0.5;
    const jCenterY = jPad + targetH * 0.5;
    const baseSpan = Math.max(targetW, targetH);

    for (const stroke of occlusionStrokes) {
      const pts = stroke?.points;
      if (!Array.isArray(pts) || pts.length === 0) continue;
      const radiusPx = Math.max(3, (Number(stroke.radius) || 0.08) * baseSpan);
      const softness = Math.max(0.2, Math.min(1, Number(stroke.strength ?? 0.92)));
      jctx.strokeStyle = `rgba(0,0,0,${softness})`;
      jctx.fillStyle = `rgba(0,0,0,${softness})`;
      jctx.lineWidth = radiusPx * 2;

      if (pts.length === 1) {
        jctx.beginPath();
        jctx.arc(jCenterX + pts[0].lx * targetW, jCenterY + pts[0].ly * targetH, radiusPx, 0, Math.PI * 2);
        jctx.fill();
      } else {
        jctx.beginPath();
        jctx.moveTo(jCenterX + pts[0].lx * targetW, jCenterY + pts[0].ly * targetH);
        for (let i = 1; i < pts.length; i++) {
          jctx.lineTo(jCenterX + pts[i].lx * targetW, jCenterY + pts[i].ly * targetH);
        }
        jctx.stroke();
      }
    }
    jctx.restore();
  }

  // 3. Surface reflection (Studio Scene mode)
  const reflAmt = (effects?.reflection ?? 1) * (preset?.reflection ?? 0);
  if (mode === 'scene' && reflAmt > 0.01) {
    const pad = Math.ceil(Math.max(targetW, targetH) * 0.45);
    const sw = Math.max(16, Math.ceil(targetW + pad));
    const sh = Math.max(16, Math.ceil(targetH + pad));
    const { canvas: rc, ctx: rctx } = getOrCreateScratch(reflScratch, sw, sh);

    rctx.save();
    rctx.translate(sw * 0.5, sh * 0.5);
    rctx.rotate(-rad);
    rctx.transform(flipScaleX, 0, -skewX * flipScaleX, -0.78 * scaleY, 0, 0);
    rctx.drawImage(jc, jPad, jPad, targetW, targetH, -targetW * 0.5, -targetH * 0.5, targetW, targetH);
    rctx.restore();

    rctx.save();
    rctx.globalCompositeOperation = 'destination-in';
    const grad = rctx.createLinearGradient(0, sh * 0.08, 0, sh * 0.92);
    grad.addColorStop(0, 'rgba(255,255,255,0.68)');
    grad.addColorStop(0.55, 'rgba(255,255,255,0.18)');
    grad.addColorStop(1, 'rgba(255,255,255,0)');
    rctx.fillStyle = grad;
    rctx.fillRect(0, 0, sw, sh);
    rctx.restore();

    ctx.save();
    ctx.globalAlpha = Math.min(0.45, reflAmt);
    ctx.filter = `blur(${Math.max(1, 2.2 * scaleFactor).toFixed(1)}px)`;
    ctx.drawImage(rc, cx - sw * 0.5, cy + targetH * scaleY * 0.72 - sh * 0.5);
    ctx.restore();
  }

  // 4. Directional cast shadow + contact AO
  const shadowStrength = (effects?.shadow ?? 0.85) * (preset?.shadowOpacity ?? 0.5);
  if (shadowStrength > 0.01) {
    const pad = Math.ceil(Math.max(targetW, targetH) * 0.55 + 48 * scaleFactor);
    const sw = Math.max(16, Math.ceil(targetW + pad));
    const sh = Math.max(16, Math.ceil(targetH + pad));
    const { canvas: sc, ctx: sctx } = getOrCreateScratch(shadowScratch, sw, sh);

    sctx.save();
    sctx.translate(sw * 0.5, sh * 0.5);
    sctx.rotate(rad);
    sctx.transform(flipScaleX, 0, skewX * flipScaleX, scaleY, 0, 0);
    sctx.drawImage(jc, jPad, jPad, targetW, targetH, -targetW * 0.5, -targetH * 0.5, targetW, targetH);
    sctx.restore();

    sctx.save();
    sctx.globalCompositeOperation = 'source-in';
    sctx.fillStyle = preset?.shadowColor || 'rgba(30, 20, 12, 0.55)';
    sctx.fillRect(0, 0, sw, sh);
    sctx.restore();

    const ox = (preset?.shadowOffsetX ?? 0) * scaleFactor;
    const oy = (preset?.shadowOffsetY ?? 10) * scaleFactor;
    const blur = Math.max(2, (preset?.shadowBlur ?? 14) * scaleFactor);

    ctx.save();
    ctx.globalCompositeOperation = 'multiply';
    ctx.globalAlpha = Math.min(0.85, shadowStrength * 0.82);
    ctx.filter = `blur(${blur.toFixed(1)}px)`;
    ctx.drawImage(sc, cx + ox - sw * 0.5, cy + oy - sh * 0.5);
    ctx.restore();

    if (mode === 'scene') {
      const groundY = cy + targetH * scaleY * 0.44;
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = Math.min(0.65, shadowStrength * 0.72);
      const aoGrad = ctx.createRadialGradient(
        cx + ox * 0.35,
        groundY,
        targetW * 0.05,
        cx + ox * 0.35,
        groundY,
        targetW * 0.48
      );
      aoGrad.addColorStop(0, preset?.shadowColor || 'rgba(20, 14, 10, 0.65)');
      aoGrad.addColorStop(1, 'rgba(0, 0, 0, 0)');
      ctx.translate(cx + ox * 0.35, groundY);
      ctx.scale(1, 0.22);
      ctx.fillStyle = aoGrad;
      ctx.beginPath();
      ctx.arc(0, 0, targetW * 0.48, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    } else {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = Math.min(0.48, shadowStrength * 0.46);
      ctx.filter = `blur(${Math.max(1.5, blur * 0.34).toFixed(1)}px)`;
      ctx.drawImage(sc, cx + ox * 0.32 - sw * 0.5, cy + oy * 0.32 - sh * 0.5);
      ctx.restore();
    }

    if (isHandOrWristWrap) {
      ctx.save();
      ctx.globalCompositeOperation = 'multiply';
      ctx.globalAlpha = Math.min(0.55, shadowStrength * 0.68);
      ctx.translate(cx + ox * 0.15, cy + oy * 0.25);
      ctx.rotate(rad);
      const bandOffsetY =
        (preset.placement === 'hand' ? targetH * 0.08 : targetH * 0.04) * scaleY;
      const bandRx = targetW * 0.47;
      const bandRy = Math.max(
        2.5,
        (preset.placement === 'hand' ? targetH * 0.16 : targetH * 0.22) * scaleY
      );
      const cg = ctx.createRadialGradient(0, bandOffsetY, bandRy * 0.15, 0, bandOffsetY, bandRx);
      cg.addColorStop(0, preset?.shadowColor || 'rgba(42, 24, 12, 0.62)');
      cg.addColorStop(0.62, 'rgba(42, 24, 12, 0.22)');
      cg.addColorStop(1, 'rgba(42, 24, 12, 0)');
      ctx.translate(0, bandOffsetY);
      ctx.scale(1, bandRy / Math.max(1, bandRx));
      ctx.fillStyle = cg;
      ctx.beginPath();
      ctx.arc(0, 0, bandRx, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }
  }

  // 5. Final color-graded, tilted, skew-mapped, wrap-masked & brushed jewelry piece
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rad);
  ctx.transform(flipScaleX, 0, skewX * flipScaleX, scaleY, 0, 0);
  ctx.drawImage(jc, -jw * 0.5, -jh * 0.5);
  ctx.restore();

  // 6. Through-the-Lobe Hoop Occlusion
  if (
    ((mode === 'model' && preset?.placement === 'ear') ||
      (mode === 'scene' && preset?.id === 'ear-stand')) &&
    effects?.hoopThroughLobe &&
    preset?.lobeClip
  ) {
    const clip = preset.lobeClip;
    const lcX = rect.drawX + clip.cx * rect.drawW;
    const lcY = rect.drawY + clip.cy * rect.drawH;
    const rx = clip.rx * rect.drawW;
    const ry = clip.ry * rect.drawH;
    const pierceX = rect.drawX + clip.pierceX * rect.drawW;
    const pierceY = rect.drawY + clip.pierceY * rect.drawH;

    const { canvas: lc, ctx: lctx } = getOrCreateScratch(lobeScratch, width, height);
    lctx.save();
    lctx.translate(lcX, lcY);
    lctx.rotate(clip.angle || 0);
    const maskGrad = lctx.createRadialGradient(
      0,
      0,
      Math.min(rx, ry) * 0.32,
      0,
      0,
      Math.max(rx, ry) * 1.15
    );
    maskGrad.addColorStop(0, 'rgba(255,255,255,1)');
    maskGrad.addColorStop(0.68, 'rgba(255,255,255,0.92)');
    maskGrad.addColorStop(1, 'rgba(255,255,255,0)');
    lctx.scale(rx / Math.max(rx, ry), ry / Math.max(rx, ry));
    lctx.fillStyle = maskGrad;
    lctx.beginPath();
    lctx.arc(0, 0, Math.max(rx, ry) * 1.15, 0, Math.PI * 2);
    lctx.fill();
    lctx.restore();

    lctx.save();
    lctx.globalCompositeOperation = 'source-in';
    lctx.drawImage(baseImage, rect.drawX, rect.drawY, rect.drawW, rect.drawH);
    lctx.restore();

    ctx.save();
    ctx.drawImage(lc, 0, 0);
    ctx.restore();

    ctx.save();
    const holeGrad = ctx.createRadialGradient(
      pierceX,
      pierceY,
      0,
      pierceX,
      pierceY,
      Math.max(4, 7.5 * scaleFactor)
    );
    holeGrad.addColorStop(0, 'rgba(42, 22, 12, 0.72)');
    holeGrad.addColorStop(0.55, 'rgba(42, 22, 12, 0.25)');
    holeGrad.addColorStop(1, 'rgba(42, 22, 12, 0)');
    ctx.fillStyle = holeGrad;
    ctx.beginPath();
    ctx.arc(pierceX, pierceY, Math.max(4, 7.5 * scaleFactor), 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  // 7. Environmental scene finish
  if (mode === 'scene') {
    if (preset?.finish === 'vignette') {
      ctx.save();
      const vg = ctx.createRadialGradient(
        width * 0.5,
        height * 0.44,
        Math.min(width, height) * 0.24,
        width * 0.5,
        height * 0.5,
        Math.max(width, height) * 0.75
      );
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(0,0,0,0.28)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    } else if (preset?.finish === 'dappled') {
      ctx.save();
      ctx.globalCompositeOperation = 'soft-light';
      ctx.globalAlpha = 0.22;
      const dg = ctx.createLinearGradient(0, 0, width, height);
      dg.addColorStop(0, 'rgba(255, 232, 178, 0.8)');
      dg.addColorStop(0.5, 'rgba(110, 92, 58, 0.3)');
      dg.addColorStop(1, 'rgba(255, 226, 160, 0.7)');
      ctx.fillStyle = dg;
      ctx.fillRect(0, 0, width, height);
      ctx.restore();
    }
  }

  // 8. Optional personal shop watermark
  drawWatermark(ctx, width, height, watermark);

  return {
    rect,
    jewelryBox: { cx, cy, targetW, targetH, rotation: rad },
  };
}
