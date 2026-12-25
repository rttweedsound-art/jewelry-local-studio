function colorDist(r1, g1, b1, r2, g2, b2) {
  const rmean = (r1 + r2) * 0.5;
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt(
    (((512 + rmean) * dr * dr) >> 8) + 4 * dg * dg + (((767 - rmean) * db * db) >> 8)
  );
}

function sampleCornerBackground(data, w, h) {
  const rs = [];
  const gs = [];
  const bs = [];
  const patch = Math.max(2, Math.min(6, Math.floor(Math.min(w, h) * 0.02)));
  const corners = [
    [0, 0],
    [w - patch, 0],
    [0, h - patch],
    [w - patch, h - patch],
  ];

  for (const [cx, cy] of corners) {
    for (let y = cy; y < cy + patch; y++) {
      for (let x = cx; x < cx + patch; x++) {
        const idx = (y * w + x) * 4;
        if (data[idx + 3] > 200) {
          rs.push(data[idx]);
          gs.push(data[idx + 1]);
          bs.push(data[idx + 2]);
        }
      }
    }
  }

  if (rs.length === 0) return [255, 255, 255];
  rs.sort((a, b) => a - b);
  gs.sort((a, b) => a - b);
  bs.sort((a, b) => a - b);
  const mid = Math.floor(rs.length / 2);
  return [rs[mid], gs[mid], bs[mid]];
}

function measureTransparentRatio(data, w, h) {
  const step = Math.max(1, Math.floor((w * h) / 12000));
  let total = 0;
  let transparent = 0;
  for (let i = 3; i < data.length; i += 4 * step) {
    total++;
    if (data[i] < 120) transparent++;
  }
  return total > 0 ? transparent / total : 0;
}

function cropToAlphaBounds(srcCanvas, padding = 8) {
  const w = srcCanvas.width;
  const h = srcCanvas.height;
  const ctx = srcCanvas.getContext('2d', { willReadFrequently: true });
  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;

  let minX = w;
  let minY = h;
  let maxX = 0;
  let maxY = 0;
  let found = false;

  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const a = data[(y * w + x) * 4 + 3];
      if (a > 14) {
        found = true;
        if (x < minX) minX = x;
        if (x > maxX) maxX = x;
        if (y < minY) minY = y;
        if (y > maxY) maxY = y;
      }
    }
  }

  if (!found) {
    return {
      canvas: srcCanvas,
      width: w,
      height: h,
      bounds: { x: 0, y: 0, w, h },
      origWidth: w,
      origHeight: h,
    };
  }

  const x0 = Math.max(0, minX - padding);
  const y0 = Math.max(0, minY - padding);
  const x1 = Math.min(w - 1, maxX + padding);
  const y1 = Math.min(h - 1, maxY + padding);
  const cw = Math.max(1, x1 - x0 + 1);
  const ch = Math.max(1, y1 - y0 + 1);

  const out = document.createElement('canvas');
  out.width = cw;
  out.height = ch;
  out.getContext('2d').drawImage(srcCanvas, x0, y0, cw, ch, 0, 0, cw, ch);

  return {
    canvas: out,
    width: cw,
    height: ch,
    bounds: { x: x0, y: y0, w: cw, h: ch },
    origWidth: w,
    origHeight: h,
  };
}

function localGradient(data, w, h, x, y) {
  const idx = (y * w + x) * 4;
  const lum = data[idx] * 0.299 + data[idx + 1] * 0.587 + data[idx + 2] * 0.114;
  let maxDiff = 0;
  const nbs = [
    [x - 1, y],
    [x + 1, y],
    [x, y - 1],
    [x, y + 1],
  ];
  for (const [nx, ny] of nbs) {
    if (nx < 0 || nx >= w || ny < 0 || ny >= h) continue;
    const ni = (ny * w + nx) * 4;
    const nl = data[ni] * 0.299 + data[ni + 1] * 0.587 + data[ni + 2] * 0.114;
    const d = Math.abs(nl - lum);
    if (d > maxDiff) maxDiff = d;
  }
  return maxDiff;
}

/**
 * Smart local border-seeded BFS cutout with flat inner-hole removal
 * (protects faceted diamonds and bright metal highlights), edge feathering,
 * fringe decontamination, and manual Magic Eraser click points.
 */
export function processJewelryCutout(imageEl, options = {}) {
  const {
    enabled = true,
    forceRecutout = false,
    threshold = 34,
    feather = 1.4,
    removeInnerHoles = true,
    manualErasePoints = [],
  } = options;

  const MAX_DIM = 1400;
  const natW = imageEl.naturalWidth || imageEl.width || 1024;
  const natH = imageEl.naturalHeight || imageEl.height || 1024;
  const scale = Math.min(1, MAX_DIM / Math.max(natW, natH));
  const w = Math.max(1, Math.round(natW * scale));
  const h = Math.max(1, Math.round(natH * scale));

  const work = document.createElement('canvas');
  work.width = w;
  work.height = h;
  const ctx = work.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(imageEl, 0, 0, w, h);

  const img = ctx.getImageData(0, 0, w, h);
  const data = img.data;
  const transparentRatio = measureTransparentRatio(data, w, h);
  const hasNativeAlpha = transparentRatio > 0.05;

  if (hasNativeAlpha && !forceRecutout && manualErasePoints.length === 0) {
    return {
      ...cropToAlphaBounds(work, 10),
      hasNativeAlpha: true,
      cutoutApplied: false,
    };
  }

  if (!enabled && manualErasePoints.length === 0) {
    return {
      ...cropToAlphaBounds(work, 0),
      hasNativeAlpha,
      cutoutApplied: false,
    };
  }

  const visited = new Uint8Array(w * h);
  const removed = new Uint8Array(w * h);
  const queue = new Int32Array(w * h);

  const [bgR, bgG, bgB] = sampleCornerBackground(data, w, h);

  if (enabled && (!hasNativeAlpha || forceRecutout)) {
    const outerLimit = threshold * 2.15;
    let head = 0;
    let tail = 0;

    const trySeed = (x, y) => {
      const p = y * w + x;
      if (visited[p]) return;
      const idx = p * 4;
      if (data[idx + 3] < 40) {
        visited[p] = 1;
        removed[p] = 1;
        queue[tail++] = p;
        return;
      }
      if (colorDist(data[idx], data[idx + 1], data[idx + 2], bgR, bgG, bgB) <= outerLimit) {
        visited[p] = 1;
        removed[p] = 1;
        queue[tail++] = p;
      }
    };

    for (let x = 0; x < w; x++) {
      trySeed(x, 0);
      trySeed(x, h - 1);
    }
    for (let y = 0; y < h; y++) {
      trySeed(0, y);
      trySeed(w - 1, y);
    }

    while (head < tail) {
      const p = queue[head++];
      const x = p % w;
      const y = (p - x) / w;
      const nbs = [];
      if (x > 0) nbs.push(p - 1);
      if (x < w - 1) nbs.push(p + 1);
      if (y > 0) nbs.push(p - w);
      if (y < h - 1) nbs.push(p + w);

      for (const np of nbs) {
        if (visited[np]) continue;
        const ni = np * 4;
        if (data[ni + 3] < 40) {
          visited[np] = 1;
          removed[np] = 1;
          queue[tail++] = np;
          continue;
        }
        const d = colorDist(data[ni], data[ni + 1], data[ni + 2], bgR, bgG, bgB);
        if (d <= outerLimit) {
          visited[np] = 1;
          removed[np] = 1;
          queue[tail++] = np;
        }
      }
    }

    if (removeInnerHoles) {
      const innerLimit = threshold * 1.45;
      const checked = new Uint8Array(w * h);
      for (let y = 2; y < h - 2; y += 2) {
        for (let x = 2; x < w - 2; x += 2) {
          const p = y * w + x;
          if (removed[p] || checked[p]) continue;
          const idx = p * 4;
          if (data[idx + 3] < 80) continue;
          const d = colorDist(data[idx], data[idx + 1], data[idx + 2], bgR, bgG, bgB);
          if (d > innerLimit) continue;
          if (localGradient(data, w, h, x, y) > 10) continue;

          const comp = [];
          let ch = 0;
          checked[p] = 1;
          comp.push(p);
          let lowGradCount = 0;

          while (ch < comp.length) {
            const cp = comp[ch++];
            const cx = cp % w;
            const cy = (cp - cx) / w;
            if (localGradient(data, w, h, cx, cy) <= 12) lowGradCount++;

            const nbs = [];
            if (cx > 0) nbs.push(cp - 1);
            if (cx < w - 1) nbs.push(cp + 1);
            if (cy > 0) nbs.push(cp - w);
            if (cy < h - 1) nbs.push(cp + w);

            for (const np of nbs) {
              if (removed[np] || checked[np]) continue;
              const ni = np * 4;
              if (data[ni + 3] < 80) continue;
              const nd = colorDist(data[ni], data[ni + 1], data[ni + 2], bgR, bgG, bgB);
              if (nd <= innerLimit * 1.12) {
                checked[np] = 1;
                comp.push(np);
              }
            }
          }

          if (comp.length >= 36 && lowGradCount / comp.length > 0.65) {
            for (const cp of comp) removed[cp] = 1;
          }
        }
      }
    }
  }

  if (manualErasePoints.length > 0) {
    const eraseLimit = threshold * 1.85;
    for (const pt of manualErasePoints) {
      const sx = Math.max(0, Math.min(w - 1, Math.round(pt.nx * (w - 1))));
      const sy = Math.max(0, Math.min(h - 1, Math.round(pt.ny * (h - 1))));
      const seedP = sy * w + sx;
      const si = seedP * 4;
      const tr = data[si];
      const tg = data[si + 1];
      const tb = data[si + 2];

      let head = 0;
      let tail = 0;
      const seen = new Uint8Array(w * h);
      seen[seedP] = 1;
      removed[seedP] = 1;
      queue[tail++] = seedP;

      while (head < tail) {
        const cp = queue[head++];
        const cx = cp % w;
        const cy = (cp - cx) / w;
        const nbs = [];
        if (cx > 0) nbs.push(cp - 1);
        if (cx < w - 1) nbs.push(cp + 1);
        if (cy > 0) nbs.push(cp - w);
        if (cy < h - 1) nbs.push(cp + w);

        for (const np of nbs) {
          if (seen[np]) continue;
          const ni = np * 4;
          if (data[ni + 3] < 40) continue;
          const nd = colorDist(data[ni], data[ni + 1], data[ni + 2], tr, tg, tb);
          if (nd <= eraseLimit) {
            seen[np] = 1;
            removed[np] = 1;
            queue[tail++] = np;
          }
        }
      }
    }
  }

  for (let p = 0; p < w * h; p++) {
    if (removed[p]) data[p * 4 + 3] = 0;
  }

  if (feather > 0) {
    const outAlpha = new Uint8ClampedArray(w * h);
    for (let p = 0; p < w * h; p++) outAlpha[p] = data[p * 4 + 3];

    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const p = y * w + x;
        if (removed[p]) continue;
        let remN = 0;
        let frR = 0;
        let frG = 0;
        let frB = 0;
        let fgCount = 0;

        for (let dy = -1; dy <= 1; dy++) {
          for (let dx = -1; dx <= 1; dx++) {
            if (dx === 0 && dy === 0) continue;
            const np = (y + dy) * w + (x + dx);
            if (removed[np]) {
              remN++;
            } else {
              const ni = np * 4;
              if (data[ni + 3] > 200) {
                frR += data[ni];
                frG += data[ni + 1];
                frB += data[ni + 2];
                fgCount++;
              }
            }
          }
        }

        if (remN > 0) {
          const softFactor = Math.max(0.18, 1 - (remN / 8) * Math.min(0.95, feather * 0.42));
          outAlpha[p] = Math.round(data[p * 4 + 3] * softFactor);

          const idx = p * 4;
          const dBg = colorDist(data[idx], data[idx + 1], data[idx + 2], bgR, bgG, bgB);
          if (fgCount > 0 && dBg < threshold * 2.8) {
            const blend = 0.65;
            data[idx] = Math.round(data[idx] * (1 - blend) + (frR / fgCount) * blend);
            data[idx + 1] = Math.round(data[idx + 1] * (1 - blend) + (frG / fgCount) * blend);
            data[idx + 2] = Math.round(data[idx + 2] * (1 - blend) + (frB / fgCount) * blend);
          }
        }
      }
    }

    for (let p = 0; p < w * h; p++) {
      data[p * 4 + 3] = outAlpha[p];
    }
  }

  ctx.putImageData(img, 0, 0);

  return {
    ...cropToAlphaBounds(work, 10),
    hasNativeAlpha,
    cutoutApplied: true,
  };
}
