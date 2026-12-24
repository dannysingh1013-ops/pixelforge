import { buildPalette, applyPalette, utils } from 'image-q';
import { encode } from 'fast-png';

import initOxipng, { optimise, optimise_raw } from '@jsquash/oxipng/codec/pkg/squoosh_oxipng.js';

// Reuse nearly identical neighboring rows inside smooth spans. Keep detail
// wherever the change exceeds three channel levels or alpha changes.
function tinyGradientPixels(original, width, height, rows = 4, tolerance = 3) {
  const rgba = new Uint8ClampedArray(original);
  const stride = width * 4;
  for (let y = 1; y < height; y++) {
    if (y % rows === 0) continue;
    for (let k = y * stride; k < (y + 1) * stride; k += 4) {
      const above = k - stride;
      if (rgba[k + 3] !== rgba[above + 3]) continue;
      if (Math.abs(original[k] - rgba[above]) <= tolerance &&
          Math.abs(original[k + 1] - rgba[above + 1]) <= tolerance &&
          Math.abs(original[k + 2] - rgba[above + 2]) <= tolerance) {
        rgba[k] = rgba[above];
        rgba[k + 1] = rgba[above + 1];
        rgba[k + 2] = rgba[above + 2];
      }
    }
  }
  return rgba;
}

// PNG compresses repeated pixels efficiently. Try nearby reconstructed
// colors only inside a bounded RGB error, always keeping source alpha.
function compactSpans(original, width, tolerance) {
  const data = new Uint8ClampedArray(original);
  const stride = width * 4;
  for (let k = 0; k < data.length; k += 4) {
    const left = k % stride ? k - 4 : -1;
    const above = k - stride;
    let best = -1;
    let distance = tolerance + 1;
    for (let side = 0; side < 2; side++) {
      const j = side ? left : above;
      if (j < 0 || data[j + 3] !== original[k + 3]) continue;
      const error = Math.max(Math.abs(data[j] - original[k]),
        Math.abs(data[j + 1] - original[k + 1]), Math.abs(data[j + 2] - original[k + 2]));
      if (error < distance) { distance = error; best = j; }
    }
    for (let c = 0; c < 3; c++) {
      const v = original[k + c];
      data[k + c] = best >= 0 ? data[best + c] : Math.round(v / (2 * tolerance)) * (2 * tolerance);
    }
  }
  return data;
}

async function finish(encoded, colors, original, width, height, sourceBytes) {
  let output = encoded;
  if (colors <= 64) {
    try {
      await initOxipng('/media/pixelpress-oxipng.wasm');
      const tiny = colors <= 32;
      const budget = sourceBytes * (tiny ? 0.20 : 0.30);
      // Try the two useful candidates first. The earlier exhaustive pass
      // repeatedly deflated the same artwork even after a suitable result.
      const smooth = tinyGradientPixels(original, width, height, 16, 5);
      const ramp = optimise_raw(smooth, width, height, 2, false, false);
      if (ramp.length < output.length) output = ramp;
      if (output.length > budget) {
        const spans = compactSpans(original, width, tiny ? 10 : 6);
        const candidate = optimise_raw(spans, width, height, 3, false, false);
        if (candidate.length < output.length) output = candidate;
      }
      if (output === encoded) {
        const compact = optimise(encoded, 2, false, false);
        if (compact.length < output.length) output = compact;
      }
    } catch (error) {
      console.warn('Using the standard PNG export.', error);
    }
  }
  self.postMessage({ output }, [output.buffer]);
}

self.onmessage = async ({ data: { pixels, width, height, colors, dither, preserveAlpha, sourceBytes } }) => {
  try {
    if (colors === 32 && dither === 0 && preserveAlpha) {
      // Tiny's gradient candidates operate on source RGB directly. Avoid
      // building a palette that would be discarded on detailed artwork.
      const original = new Uint8Array(pixels);
      const fallback = encode({width, height, channels: 4, depth: 8, data: original}, {zlib: {level: 3}});
      await finish(fallback, colors, original, width, height, sourceBytes);
      return;
    }
    const container = utils.PointContainer.fromUint8Array(new Uint8Array(pixels), width, height);
    const colorDistanceFormula = 'euclidean-bt709';
    const palette = await buildPalette([container], {
      colors, colorDistanceFormula, paletteQuantization: 'wuquant'
    });
    const quantized = await applyPalette(container, palette, {
      colorDistanceFormula, imageQuantization: 'nearest'
    });
    const original = new Uint8Array(pixels);
    const mapped = quantized.toUint8Array();
    // Keep indexed PNG for artwork its palette can represent accurately.
    // Switch to truecolor when shadows, antialiased edges or alpha need it.
    const step = colors >= 256 ? 2 : colors >= 128 ? 3 : colors >= 64 ? 4 : 6;
    let needsTruecolor = false;
    for (let i = 0; i < original.length; i++) {
      const tolerance = i % 4 === 3 && preserveAlpha ? 0 : Math.floor(step / 2);
      if (Math.abs(mapped[i] - original[i]) > tolerance) {
        needsTruecolor = true;
        break;
      }
    }
    if (needsTruecolor) {
      // Carry a fraction of rounding error along each scanline. Limiting the
      // correction avoids the repeating dot grid of ordered dithering.
      for (let y = 0; y < height; y++) {
        const carry = [0, 0, 0];
        for (let x = 0; x < width; x++) {
          const offset = 4 * (y * width + (y % 2 ? width - 1 - x : x));
          for (let channel = 0; channel < 3; channel++) {
            const value = original[offset + channel];
            const adjusted = value + carry[channel] * dither * 0.5;
            const rounded = Math.max(0, Math.min(255, step * Math.round(adjusted / step)));
            mapped[offset + channel] = value === 0 || value === 255 ? value : rounded;
            carry[channel] = adjusted - mapped[offset + channel];
          }
          const alpha = original[offset + 3];
          mapped[offset + 3] = preserveAlpha ? alpha : Math.min(255, step * Math.round(alpha / step));
        }
      }
      const output = encode({width, height, channels: 4, depth: 8, data: mapped}, {zlib: {level: 9}});
      await finish(output, colors, original, width, height, sourceBytes);
      return;
    }
    // PNG stores palette alpha values as a prefix, with opaque entries last.
    const entries = palette.getPointContainer().getPointArray().slice().sort((a,b) => a.a - b.a);
    const indices = new Map(entries.map((point, index) => [point.uint32, index]));
    const output = encode({
      width, height, channels: 1, depth: 8,
      palette: entries.map(p => [p.r, p.g, p.b, p.a]),
      data: Uint8Array.from(quantized.getPointArray(), p => indices.get(p.uint32))
    }, { zlib: { level: 9 } });
    await finish(output, colors, original, width, height, sourceBytes);
  } catch (error) {
    self.postMessage({ error: error.message });
  }
};
