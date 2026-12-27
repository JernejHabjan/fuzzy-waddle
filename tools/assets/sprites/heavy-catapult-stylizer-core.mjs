/**
 * Pure-JS pixel-art stylizer core for Heavy Catapult sprites (Issue #1016).
 * Shared between the Node CLI (`stylize-heavy-catapult.mjs`) and the interactive
 * HTML tuner (`tmp/heavy-catapult-tuner/index.html`) so preview === batch output.
 */

export const DEFAULT_PRESET = {
  // Grid & sharpness
  alphaThreshold: 105,
  pruneOrphans: true,
  pixelScale: 0.97,
  downscaleMode: "area",
  denoiseStrength: 1,
  sharpenStrength: 0.55,
  microContrast: 0.2,
  despeckle: true,

  // Tone & shading
  shades: 8,
  gamma: 1.0,
  contrast: 1.2,
  brightness: 0.0,
  saturation: 1.25,
  ditherStrength: 0.0,

  // 3-stop custom wood palette + original color preservation
  shadowColor: "#2e1c20",
  midColor: "#8f5c34",
  highlightColor: "#e8c484",
  preserveOriginalColor: 0.25,
  shadowCoolness: 0.2,

  // Material splits: cool iron/metal & pale hemp/rope highlights
  ironMix: 0.35,
  ironMaxLum: 0.95,
  ironColor: "#636b7d",
  ropeMix: 0.4,
  ropeMinLum: 0.72,
  ropeColor: "#dfd0ad",

  // Linework
  creaseStrength: 0.35,
  outlineThickness: 1,
  outlineMode: "outer",
  outlineColor: "#1e1214",
  tintedOutline: false
};

export const PRESETS = {
  "Natural Timber & Hemp": { ...DEFAULT_PRESET },

  "Razor-Sharp Fine Pixel": {
    ...DEFAULT_PRESET,
    pixelScale: 1.0,
    downscaleMode: "nearest",
    denoiseStrength: 0,
    sharpenStrength: 1.15,
    microContrast: 0.4,
    despeckle: false,
    shades: 8,
    preserveOriginalColor: 0.65,
    saturation: 1.3,
    contrast: 1.2,
    ironMix: 0.4,
    ropeMix: 0.2,
    creaseStrength: 0.35,
    outlineThickness: 1,
    tintedOutline: true
  },

  "Crisp Original Enhanced": {
    ...DEFAULT_PRESET,
    pixelScale: 1.0,
    downscaleMode: "crisp",
    denoiseStrength: 0,
    sharpenStrength: 0.9,
    microContrast: 0.3,
    shades: 8,
    preserveOriginalColor: 0.75,
    saturation: 1.35,
    contrast: 1.18,
    brightness: -0.02,
    gamma: 0.95,
    ironMix: 0.15,
    ropeMix: 0.15,
    creaseStrength: 0.3,
    outlineColor: "#1f1612",
    tintedOutline: true
  },

  "Ironclad Siege": {
    ...DEFAULT_PRESET,
    pixelScale: 1.0,
    downscaleMode: "crisp",
    denoiseStrength: 0,
    sharpenStrength: 0.95,
    microContrast: 0.35,
    shades: 7,
    shadowColor: "#1e1a24",
    midColor: "#63462f",
    highlightColor: "#b89668",
    preserveOriginalColor: 0.25,
    shadowCoolness: 0.4,
    ironMix: 0.65,
    ironMaxLum: 0.95,
    ironColor: "#5c6478",
    ropeMix: 0.35,
    ropeMinLum: 0.72,
    ropeColor: "#d8ccb2",
    creaseStrength: 0.42,
    outlineColor: "#16121a"
  },

  "Sunlit Golden Oak": {
    ...DEFAULT_PRESET,
    pixelScale: 1.0,
    downscaleMode: "crisp",
    denoiseStrength: 0,
    sharpenStrength: 0.75,
    microContrast: 0.25,
    shades: 8,
    shadowColor: "#331e18",
    midColor: "#9c6b34",
    highlightColor: "#ebd094",
    preserveOriginalColor: 0.3,
    saturation: 1.2,
    contrast: 1.15,
    brightness: 0.03,
    gamma: 0.92,
    shadowCoolness: 0.25,
    ironMix: 0.25,
    ropeMix: 0.4,
    ropeMinLum: 0.7,
    ropeColor: "#f0e2be",
    outlineColor: "#26150d"
  },

  "Weathered Ash & Steel": {
    ...DEFAULT_PRESET,
    pixelScale: 1.0,
    downscaleMode: "crisp",
    denoiseStrength: 0,
    sharpenStrength: 0.9,
    microContrast: 0.35,
    shades: 7,
    shadowColor: "#222126",
    midColor: "#6b5d4e",
    highlightColor: "#c4b69e",
    preserveOriginalColor: 0.4,
    saturation: 0.95,
    contrast: 1.22,
    brightness: 0.0,
    shadowCoolness: 0.35,
    ironMix: 0.55,
    ironMaxLum: 0.95,
    ironColor: "#626b7c",
    ropeMix: 0.3,
    ropeMinLum: 0.72,
    ropeColor: "#ddd5c4",
    creaseStrength: 0.38,
    outlineColor: "#18171c"
  },

  "LPC Catapult Match": {
    ...DEFAULT_PRESET,
    pixelScale: 0.84,
    downscaleMode: "area",
    denoiseStrength: 1,
    sharpenStrength: 0.4,
    microContrast: 0.15,
    despeckle: true,
    shades: 6,
    shadowColor: "#361a08",
    midColor: "#704325",
    highlightColor: "#ad7d4c",
    preserveOriginalColor: 0.15,
    saturation: 1.22,
    contrast: 1.16,
    brightness: -0.04,
    ironMix: 0.45,
    ironMaxLum: 0.9,
    ironColor: "#504d61",
    ropeMix: 0.25,
    ropeMinLum: 0.74,
    ropeColor: "#d4b98c",
    creaseStrength: 0.3,
    outlineColor: "#261206"
  },

  "Retro Bayer Dithered": {
    ...DEFAULT_PRESET,
    pixelScale: 0.92,
    downscaleMode: "crisp",
    denoiseStrength: 0,
    sharpenStrength: 0.7,
    microContrast: 0.25,
    shades: 6,
    ditherStrength: 0.45,
    preserveOriginalColor: 0.45,
    saturation: 1.18,
    contrast: 1.16,
    ironMix: 0.35,
    ropeMix: 0.35,
    despeckle: false,
    outlineColor: "#1f140e"
  },

  "Chunky Toy / RPG": {
    ...DEFAULT_PRESET,
    pixelScale: 0.62,
    downscaleMode: "area",
    denoiseStrength: 1,
    sharpenStrength: 0.5,
    microContrast: 0.2,
    despeckle: true,
    shades: 6,
    shadowColor: "#2e1c20",
    midColor: "#8f5c34",
    highlightColor: "#e8c484",
    preserveOriginalColor: 0.25,
    saturation: 1.25,
    contrast: 1.2,
    ironMix: 0.35,
    ropeMix: 0.4,
    creaseStrength: 0.35,
    outlineThickness: 1,
    outlineColor: "#1e1214"
  }
};

const BAYER_2X2 = [
  [-0.375, 0.125],
  [0.375, -0.125]
];

function clamp(v, lo, hi) {
  return v < lo ? lo : v > hi ? hi : v;
}

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function lerpRgb(c1, c2, t) {
  return [Math.round(lerp(c1[0], c2[0], t)), Math.round(lerp(c1[1], c2[1], t)), Math.round(lerp(c1[2], c2[2], t))];
}

export function hexToRgb(hex) {
  const clean = String(hex || "#211510").replace(/^#/, "");
  const n = parseInt(clean.length === 3 ? clean.replace(/(.)/g, "$1$1") : clean, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const l = (max + min) * 0.5;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h;
  if (max === r) h = (g - b) / d + (g < b ? 6 : 0);
  else if (max === g) h = (b - r) / d + 2;
  else h = (r - g) / d + 4;
  return [h * 60, s, l];
}

function hslToRgb(h, s, l) {
  h = ((h % 360) + 360) % 360;
  s = clamp(s, 0, 1);
  l = clamp(l, 0, 1);
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = l - c * 0.5;
  let r, g, b;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return [
    Math.round(clamp((r + m) * 255, 0, 255)),
    Math.round(clamp((g + m) * 255, 0, 255)),
    Math.round(clamp((b + m) * 255, 0, 255))
  ];
}

function adjustSat(rgb, satMult) {
  if (Math.abs(satMult - 1) < 0.005) return rgb;
  const [h, s, l] = rgbToHsl(rgb[0], rgb[1], rgb[2]);
  return hslToRgb(h, clamp(s * satMult, 0, 1), l);
}

/**
 * Build wood, iron, and rope ramps from the 3-stop wood pickers + iron/rope base colors.
 */
export function buildRamps(opts) {
  const shades = Math.max(3, Math.min(12, Math.round(opts.shades ?? 7)));
  const satMult = opts.saturation ?? 1.12;
  const shadowCool = clamp(opts.shadowCoolness ?? 0.2, 0, 1);

  const shadowBase = hexToRgb(opts.shadowColor ?? "#2b1c14");
  const midBase = hexToRgb(opts.midColor ?? "#7a5330");
  const hiBase = hexToRgb(opts.highlightColor ?? "#d9b47a");
  const coolTint = [28, 26, 46];
  const shadowRgb = lerpRgb(shadowBase, coolTint, shadowCool * 0.45);

  const ironMid = hexToRgb(opts.ironColor ?? "#505668");
  const ironDark = [Math.round(ironMid[0] * 0.35), Math.round(ironMid[1] * 0.35), Math.round(ironMid[2] * 0.42)];
  const ironHi = [
    Math.min(255, Math.round(ironMid[0] * 1.6 + 22)),
    Math.min(255, Math.round(ironMid[1] * 1.6 + 22)),
    Math.min(255, Math.round(ironMid[2] * 1.65 + 26))
  ];

  const ropeHi = hexToRgb(opts.ropeColor ?? "#dfd0ad");
  const ropeDark = [Math.round(ropeHi[0] * 0.34), Math.round(ropeHi[1] * 0.3), Math.round(ropeHi[2] * 0.26)];
  const ropeMid = [Math.round(ropeHi[0] * 0.72), Math.round(ropeHi[1] * 0.68), Math.round(ropeHi[2] * 0.62)];

  const woodRamp = [];
  const ironRamp = [];
  const ropeRamp = [];

  for (let i = 0; i < shades; i++) {
    const t = shades === 1 ? 0.5 : i / (shades - 1);
    const wCol = t <= 0.5 ? lerpRgb(shadowRgb, midBase, t * 2) : lerpRgb(midBase, hiBase, (t - 0.5) * 2);
    woodRamp.push(adjustSat(wCol, satMult));

    const iCol = t <= 0.5 ? lerpRgb(ironDark, ironMid, t * 2) : lerpRgb(ironMid, ironHi, (t - 0.5) * 2);
    ironRamp.push(iCol);

    const rCol = t <= 0.5 ? lerpRgb(ropeDark, ropeMid, t * 2) : lerpRgb(ropeMid, ropeHi, (t - 0.5) * 2);
    ropeRamp.push(rCol);
  }
  return { woodRamp, ironRamp, ropeRamp };
}

function pruneOrphanPixels(alpha, w, h) {
  const out = new Uint8Array(alpha);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const idx = y * w + x;
      if (!alpha[idx]) continue;
      let n = 0;
      if (x > 0 && alpha[idx - 1]) n++;
      if (x + 1 < w && alpha[idx + 1]) n++;
      if (y > 0 && alpha[idx - w]) n++;
      if (y + 1 < h && alpha[idx + w]) n++;
      if (n <= 1) out[idx] = 0;
    }
  }
  return out;
}

function downsampleNearestRgba(rgba, srcW, srcH, dstW, dstH) {
  const out = new Uint8ClampedArray(dstW * dstH * 4);
  for (let dy = 0; dy < dstH; dy++) {
    const sy = Math.min(srcH - 1, Math.floor(((dy + 0.5) * srcH) / dstH));
    for (let dx = 0; dx < dstW; dx++) {
      const sx = Math.min(srcW - 1, Math.floor(((dx + 0.5) * srcW) / dstW));
      const si = (sy * srcW + sx) * 4;
      const di = (dy * dstW + dx) * 4;
      out[di] = rgba[si];
      out[di + 1] = rgba[si + 1];
      out[di + 2] = rgba[si + 2];
      out[di + 3] = rgba[si + 3];
    }
  }
  return out;
}

/** Alpha-aware 3x3 unsharp mask to bring out fine ropes, gears, bolts, and beam edges. */
function sharpenRgba(rgba, w, h, amount) {
  if (amount <= 0.005) return rgba;
  const out = new Uint8ClampedArray(rgba);
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const ci = (y * w + x) * 4;
      if (rgba[ci + 3] === 0) continue;
      let rs = 0,
        gs = 0,
        bs = 0,
        ws = 0;
      for (let oy = -1; oy <= 1; oy++) {
        const ny = y + oy;
        if (ny < 0 || ny >= h) continue;
        for (let ox = -1; ox <= 1; ox++) {
          if (ox === 0 && oy === 0) continue;
          const nx = x + ox;
          if (nx < 0 || nx >= w) continue;
          const ni = (ny * w + nx) * 4;
          if (rgba[ni + 3] === 0) continue;
          const wt = ox === 0 || oy === 0 ? 1.0 : 0.5;
          rs += rgba[ni] * wt;
          gs += rgba[ni + 1] * wt;
          bs += rgba[ni + 2] * wt;
          ws += wt;
        }
      }
      if (ws > 0) {
        const ar = rs / ws;
        const ag = gs / ws;
        const ab = bs / ws;
        out[ci] = Math.round(clamp(rgba[ci] + (rgba[ci] - ar) * amount, 0, 255));
        out[ci + 1] = Math.round(clamp(rgba[ci + 1] + (rgba[ci + 1] - ag) * amount, 0, 255));
        out[ci + 2] = Math.round(clamp(rgba[ci + 2] + (rgba[ci + 2] - ab) * amount, 0, 255));
      }
    }
  }
  return out;
}

function downsampleRgba(rgba, srcW, srcH, dstW, dstH) {
  const out = new Uint8ClampedArray(dstW * dstH * 4);
  const scaleX = srcW / dstW;
  const scaleY = srcH / dstH;
  for (let dy = 0; dy < dstH; dy++) {
    const y0 = dy * scaleY;
    const y1 = Math.min(srcH, (dy + 1) * scaleY);
    const iy0 = Math.floor(y0);
    const iy1 = Math.ceil(y1);
    for (let dx = 0; dx < dstW; dx++) {
      const x0 = dx * scaleX;
      const x1 = Math.min(srcW, (dx + 1) * scaleX);
      const ix0 = Math.floor(x0);
      const ix1 = Math.ceil(x1);
      let rSum = 0,
        gSum = 0,
        bSum = 0,
        opaqueW = 0,
        totalW = 0;
      for (let sy = iy0; sy < iy1; sy++) {
        const wy = Math.min(sy + 1, y1) - Math.max(sy, y0);
        if (wy <= 0) continue;
        for (let sx = ix0; sx < ix1; sx++) {
          const wx = Math.min(sx + 1, x1) - Math.max(sx, x0);
          if (wx <= 0) continue;
          const weight = wx * wy;
          totalW += weight;
          const si = (sy * srcW + sx) * 4;
          if (rgba[si + 3] > 0) {
            rSum += rgba[si] * weight;
            gSum += rgba[si + 1] * weight;
            bSum += rgba[si + 2] * weight;
            opaqueW += weight;
          }
        }
      }
      const di = (dy * dstW + dx) * 4;
      if (totalW > 0 && opaqueW / totalW >= 0.45) {
        out[di] = Math.round(rSum / opaqueW);
        out[di + 1] = Math.round(gSum / opaqueW);
        out[di + 2] = Math.round(bSum / opaqueW);
        out[di + 3] = 255;
      }
    }
  }
  return out;
}

function edgePreservingDenoise(rgba, w, h, passes) {
  let cur = new Uint8ClampedArray(rgba);
  for (let p = 0; p < passes; p++) {
    const next = new Uint8ClampedArray(cur);
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const ci = (y * w + x) * 4;
        if (cur[ci + 3] === 0) continue;
        const cr = cur[ci],
          cg = cur[ci + 1],
          cb = cur[ci + 2];
        const cl = 0.299 * cr + 0.587 * cg + 0.114 * cb;
        let rs = cr * 2,
          gs = cg * 2,
          bs = cb * 2,
          ws = 2;
        for (let oy = -1; oy <= 1; oy++) {
          const ny = y + oy;
          if (ny < 0 || ny >= h) continue;
          for (let ox = -1; ox <= 1; ox++) {
            if (ox === 0 && oy === 0) continue;
            const nx = x + ox;
            if (nx < 0 || nx >= w) continue;
            const ni = (ny * w + nx) * 4;
            if (cur[ni + 3] === 0) continue;
            const nl = 0.299 * cur[ni] + 0.587 * cur[ni + 1] + 0.114 * cur[ni + 2];
            const diff = Math.abs(nl - cl);
            if (diff < 34) {
              const weight = (1 - diff / 34) * (ox === 0 || oy === 0 ? 1.0 : 0.65);
              rs += cur[ni] * weight;
              gs += cur[ni + 1] * weight;
              bs += cur[ni + 2] * weight;
              ws += weight;
            }
          }
        }
        next[ci] = Math.round(rs / ws);
        next[ci + 1] = Math.round(gs / ws);
        next[ci + 2] = Math.round(bs / ws);
      }
    }
    cur = next;
  }
  return cur;
}

/** Majority-smooth a binary mask so iron/rope material splits form clean clusters instead of 1px dots. */
function smoothMaterialMask(mask, alphaMask, w, h) {
  const out = new Uint8Array(mask);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const i = y * w + x;
      if (!alphaMask[i]) continue;
      let count = 0;
      for (let oy = -1; oy <= 1; oy++) {
        for (let ox = -1; ox <= 1; ox++) {
          if (mask[(y + oy) * w + (x + ox)]) count++;
        }
      }
      out[i] = count >= 5 ? 1 : 0;
    }
  }
  return out;
}

/**
 * Stylize a raw RGBA Uint8ClampedArray (width x height) into crisp pixel art.
 * Optional targetWidth/targetHeight lets 2x pristine sources (309x282) output directly
 * at the repo's exact sprite dimensions (155x141).
 */
export function stylizeRgba(srcRgba, width, height, rawOpts = {}, targetWidth = width, targetHeight = height) {
  const opts = { ...DEFAULT_PRESET, ...rawOpts };
  const alphaThresh = clamp(Math.round(opts.alphaThreshold ?? 105), 1, 254);

  // 1. Binary alpha mask on source
  let alpha = new Uint8Array(width * height);
  const cleaned = new Uint8ClampedArray(width * height * 4);
  for (let i = 0, p = 0; i < width * height; i++, p += 4) {
    if (srcRgba[p + 3] >= alphaThresh) {
      alpha[i] = 1;
      cleaned[p] = srcRgba[p];
      cleaned[p + 1] = srcRgba[p + 1];
      cleaned[p + 2] = srcRgba[p + 2];
      cleaned[p + 3] = 255;
    }
  }
  if (opts.pruneOrphans) {
    alpha = pruneOrphanPixels(alpha, width, height);
    for (let i = 0, p = 0; i < width * height; i++, p += 4) {
      if (!alpha[i]) cleaned[p + 3] = 0;
    }
  }

  // 2. Virtual pixel-grid downscale relative to target dimensions
  const pixelScale = clamp(opts.pixelScale ?? 1.0, 0.35, 1.0);
  const workW = pixelScale < 0.995 || targetWidth !== width ? Math.max(8, Math.round(targetWidth * pixelScale)) : width;
  const workH =
    pixelScale < 0.995 || targetHeight !== height ? Math.max(8, Math.round(targetHeight * pixelScale)) : height;
  const downscaleMode = opts.downscaleMode || "crisp";
  let work;
  if (workW === width && workH === height) {
    work = cleaned;
  } else if (downscaleMode === "nearest") {
    work = downsampleNearestRgba(cleaned, width, height, workW, workH);
  } else {
    work = downsampleRgba(cleaned, width, height, workW, workH);
    if (downscaleMode === "crisp") {
      // Crisp mode: subtle pre-sharpen right after area downscale to recover fine edges
      work = sharpenRgba(work, workW, workH, 0.45);
    }
  }

  // 3. Optional edge-preserving denoise and/or unsharp mask
  const denoisePasses = clamp(Math.round(opts.denoiseStrength ?? 0), 0, 3);
  if (denoisePasses > 0) {
    work = edgePreservingDenoise(work, workW, workH, denoisePasses);
  }
  const sharpenAmt = clamp(opts.sharpenStrength ?? 0.8, 0, 2.5);
  if (sharpenAmt > 0.005) {
    work = sharpenRgba(work, workW, workH, sharpenAmt);
  }

  // 4. Compute luminance & saturation stats on working grid
  const lumGrid = new Float32Array(workW * workH);
  const satGrid = new Float32Array(workW * workH);
  const workAlpha = new Uint8Array(workW * workH);
  let lumMin = 1,
    lumMax = 0;
  for (let i = 0, p = 0; i < workW * workH; i++, p += 4) {
    if (work[p + 3] === 0) {
      lumGrid[i] = -1;
      continue;
    }
    workAlpha[i] = 1;
    const [, s] = rgbToHsl(work[p], work[p + 1], work[p + 2]);
    const y = (0.299 * work[p] + 0.587 * work[p + 1] + 0.114 * work[p + 2]) / 255;
    lumGrid[i] = y;
    satGrid[i] = s;
    if (y < lumMin) lumMin = y;
    if (y > lumMax) lumMax = y;
  }
  const lumSpan = Math.max(0.15, lumMax - lumMin);

  // 5. Build smoothed iron & rope masks (avoids stray 1px colored speckles)
  const ironMix = clamp(opts.ironMix ?? 0.45, 0, 1);
  const ironMaxLum = clamp(opts.ironMaxLum ?? 0.95, 0.15, 1.0);
  const ropeMix = clamp(opts.ropeMix ?? 0.25, 0, 1);
  const ropeMinLum = clamp(opts.ropeMinLum ?? 0.72, 0.4, 0.95);

  let ironMask = new Uint8Array(workW * workH);
  let ropeMask = new Uint8Array(workW * workH);
  if (ironMix > 0.01) {
    const satCutoff = 0.06 + ironMix * 0.2;
    for (let i = 0; i < workW * workH; i++) {
      if (!workAlpha[i]) continue;
      const normL = (lumGrid[i] - lumMin) / lumSpan;
      if (satGrid[i] < satCutoff && normL <= ironMaxLum) ironMask[i] = 1;
    }
    ironMask = smoothMaterialMask(ironMask, workAlpha, workW, workH);
  }
  if (ropeMix > 0.01) {
    for (let i = 0; i < workW * workH; i++) {
      if (!workAlpha[i] || ironMask[i]) continue;
      const normL = (lumGrid[i] - lumMin) / lumSpan;
      if (normL >= ropeMinLum && satGrid[i] < 0.38) ropeMask[i] = 1;
    }
    ropeMask = smoothMaterialMask(ropeMask, workAlpha, workW, workH);
  }

  // 6. Quantize with wood/iron/rope ramps + optional original-color preservation & Bayer dither
  const { woodRamp, ironRamp, ropeRamp } = buildRamps(opts);
  const shades = woodRamp.length;
  const gamma = clamp(opts.gamma ?? 1.0, 0.5, 1.8);
  const contrast = opts.contrast ?? 1.15;
  const brightness = opts.brightness ?? 0.0;
  const satMult = opts.saturation ?? 1.12;
  const preserveOrig = clamp(opts.preserveOriginalColor ?? 0.4, 0, 1);
  const creaseStrength = clamp(opts.creaseStrength ?? 0.32, 0, 1);
  const microContrast = clamp(opts.microContrast ?? 0.25, 0, 1.2);
  const ditherStrength = clamp(opts.ditherStrength ?? 0, 0, 1);

  const qIndex = new Int16Array(workW * workH).fill(-1);
  const qMat = new Uint8Array(workW * workH); // 0=wood, 1=iron, 2=rope
  const origQuant = new Uint8ClampedArray(workW * workH * 3);

  for (let y = 0; y < workH; y++) {
    for (let x = 0; x < workW; x++) {
      const i = y * workW + x;
      const baseL = lumGrid[i];
      if (baseL < 0) continue;

      let normL = clamp((baseL - lumMin) / lumSpan, 0, 1);
      normL = Math.pow(normL, gamma);
      normL = clamp((normL - 0.5) * contrast + 0.5 + brightness, 0, 1);

      if (microContrast > 0.005 || creaseStrength > 0) {
        let maxDrop = 0;
        let nSum = 0;
        let nCnt = 0;
        const sampleN = (ni) => {
          const nl = lumGrid[ni];
          if (nl >= 0) {
            maxDrop = Math.max(maxDrop, nl - baseL);
            nSum += nl;
            nCnt++;
          }
        };
        if (x > 0) sampleN(i - 1);
        if (x + 1 < workW) sampleN(i + 1);
        if (y > 0) sampleN(i - workW);
        if (y + 1 < workH) sampleN(i + workW);
        if (microContrast > 0.005 && nCnt > 0) {
          const localDiff = (baseL - nSum / nCnt) / lumSpan;
          normL = clamp(normL + localDiff * microContrast * 1.6, 0, 1);
        }
        if (creaseStrength > 0 && maxDrop > 0.14) {
          normL = clamp(normL - maxDrop * creaseStrength * 1.4, 0, 1);
        }
      }

      let scaled = normL * (shades - 1);
      if (ditherStrength > 0) {
        scaled += BAYER_2X2[y & 1][x & 1] * ditherStrength;
      }
      const idx = Math.min(shades - 1, Math.max(0, Math.round(scaled)));
      qIndex[i] = idx;
      qMat[i] = ironMask[i] ? 1 : ropeMask[i] ? 2 : 0;

      // Also compute quantized original-hue color at the same luminance step
      if (preserveOrig > 0.005) {
        const p = i * 4;
        const [oh, os] = rgbToHsl(work[p], work[p + 1], work[p + 2]);
        const targetL = clamp(0.11 + (idx / Math.max(1, shades - 1)) * 0.72, 0.06, 0.92);
        const oRgb = hslToRgb(oh, clamp(os * satMult, 0, 0.9), targetL);
        origQuant[i * 3] = oRgb[0];
        origQuant[i * 3 + 1] = oRgb[1];
        origQuant[i * 3 + 2] = oRgb[2];
      }
    }
  }

  // 7. Optional 1px despeckle
  if (opts.despeckle) {
    const copyIdx = new Int16Array(qIndex);
    const copyMat = new Uint8Array(qMat);
    for (let y = 1; y < workH - 1; y++) {
      for (let x = 1; x < workW - 1; x++) {
        const i = y * workW + x;
        const c = copyIdx[i];
        if (c < 0) continue;
        const n1 = copyIdx[i - 1],
          n2 = copyIdx[i + 1],
          n3 = copyIdx[i - workW],
          n4 = copyIdx[i + workW];
        if (n1 >= 0 && n1 === n2 && n1 === n3 && n1 === n4 && n1 !== c) {
          qIndex[i] = n1;
          qMat[i] = copyMat[i - 1];
        }
      }
    }
  }

  // Write final colors to working buffer
  for (let i = 0, p = 0; i < workW * workH; i++, p += 4) {
    const idx = qIndex[i];
    if (idx < 0) {
      work[p + 3] = 0;
      continue;
    }
    const mat = qMat[i];
    let rgb = woodRamp[idx];
    if (mat === 1) rgb = lerpRgb(rgb, ironRamp[idx], Math.min(1, 0.55 + ironMix * 0.45));
    else if (mat === 2) rgb = lerpRgb(rgb, ropeRamp[idx], Math.min(1, 0.45 + ropeMix * 0.55));

    if (preserveOrig > 0.005) {
      rgb = lerpRgb(rgb, [origQuant[i * 3], origQuant[i * 3 + 1], origQuant[i * 3 + 2]], preserveOrig);
    }
    work[p] = rgb[0];
    work[p + 1] = rgb[1];
    work[p + 2] = rgb[2];
    work[p + 3] = 255;
  }

  // 8. Nearest-neighbor upscale back to target dimensions
  const outW = targetWidth;
  const outH = targetHeight;
  const out = new Uint8ClampedArray(outW * outH * 4);
  if (workW === outW && workH === outH) {
    out.set(work);
  } else {
    for (let y = 0; y < outH; y++) {
      const sy = Math.min(workH - 1, Math.floor((y * workH) / outH));
      for (let x = 0; x < outW; x++) {
        const sx = Math.min(workW - 1, Math.floor((x * workW) / outW));
        const si = (sy * workW + sx) * 4;
        const di = (y * outW + x) * 4;
        out[di] = work[si];
        out[di + 1] = work[si + 1];
        out[di + 2] = work[si + 2];
        out[di + 3] = work[si + 3];
      }
    }
  }

  // 9. Crisp dark pixel-art outline (flat or auto-tinted from neighbor)
  const outlineThickness = clamp(Math.round(opts.outlineThickness ?? 1), 0, 2);
  if (outlineThickness > 0) {
    const [or, og, ob] = hexToRgb(opts.outlineColor);
    const mode = opts.outlineMode === "inner" ? "inner" : "outer";
    const tinted = !!opts.tintedOutline;
    for (let step = 0; step < outlineThickness; step++) {
      const snap = new Uint8ClampedArray(out);
      for (let y = 0; y < outH; y++) {
        for (let x = 0; x < outW; x++) {
          const i = y * outW + x;
          const p = i * 4;
          if (mode === "outer") {
            if (snap[p + 3] > 0) continue;
            let nr = 0,
              ng = 0,
              nb = 0,
              nc = 0;
            const check = (nx, ny) => {
              const np = (ny * outW + nx) * 4;
              if (snap[np + 3] > 0) {
                nr += snap[np];
                ng += snap[np + 1];
                nb += snap[np + 2];
                nc++;
              }
            };
            if (x > 0) check(x - 1, y);
            if (x + 1 < outW) check(x + 1, y);
            if (y > 0) check(x, y - 1);
            if (y + 1 < outH) check(x, y + 1);
            if (nc > 0) {
              if (tinted) {
                out[p] = Math.round((nr / nc) * 0.28 + or * 0.45);
                out[p + 1] = Math.round((ng / nc) * 0.28 + og * 0.45);
                out[p + 2] = Math.round((nb / nc) * 0.28 + ob * 0.45);
              } else {
                out[p] = or;
                out[p + 1] = og;
                out[p + 2] = ob;
              }
              out[p + 3] = 255;
            }
          } else {
            if (snap[p + 3] === 0) continue;
            const edge =
              x === 0 ||
              x === outW - 1 ||
              y === 0 ||
              y === outH - 1 ||
              snap[p - 4 + 3] === 0 ||
              snap[p + 4 + 3] === 0 ||
              snap[p - outW * 4 + 3] === 0 ||
              snap[p + outW * 4 + 3] === 0;
            if (edge) {
              if (tinted) {
                out[p] = Math.round(snap[p] * 0.28 + or * 0.45);
                out[p + 1] = Math.round(snap[p + 1] * 0.28 + og * 0.45);
                out[p + 2] = Math.round(snap[p + 2] * 0.28 + ob * 0.45);
              } else {
                out[p] = or;
                out[p + 1] = og;
                out[p + 2] = ob;
              }
              out[p + 3] = 255;
            }
          }
        }
      }
    }
  }

  return out;
}
