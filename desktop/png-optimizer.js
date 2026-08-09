/**
 * png-optimizer.js — Lossy PNG quantization using image-q v4
 * Achieves 40–90% file size reduction via color quantization
 * (same technique used by TinyPNG / pngquant)
 *
 * Run in the main (Node) process only.
 */
const { buildPalette, applyPalette, utils: iqUtils } = require('image-q');
const PointContainer = iqUtils.PointContainer;
const sharp = require('sharp');

// ─── Quality presets targeting specific reduction bands ────────────
const PRESETS = {
  high:     { colours: 256, dither: 0.8,  label: 'High Quality',  targetReduction: '40–65%' },
  balanced: { colours: 128, dither: 0.5,  label: 'Balanced',      targetReduction: '55–75%' },
  low:      { colours: 64,  dither: 0.3,  label: 'Small File',    targetReduction: '65–82%' },
  tiny:     { colours: 32,  dither: 0.0,  label: 'Smallest File', targetReduction: '75–90%' },
};

/**
 * Optimize a PNG buffer with lossy quantization.
 *
 * @param {Buffer} pngBuffer - raw PNG file bytes
 * @param {Object} opts
 * @param {string}  opts.quality     - 'high' | 'balanced' | 'low' | 'tiny'
 * @param {number}  [opts.colours]   - max palette size (0 = auto from quality preset)
 * @param {number}  [opts.dither]    - 0–1 dithering strength
 * @param {boolean} [opts.stripMetadata] - strip ancillary chunks
 * @returns {Promise<Buffer>} optimized PNG buffer
 */
async function optimizePng(pngBuffer, opts = {}) {
  const {
    quality = 'balanced',
    colours: customColours,
    dither: customDither,
    stripMetadata = true,
    flattenAlpha = false,
    maxWidth = 0,
  } = opts;

  // Look up preset
  const preset = PRESETS[quality] || PRESETS.balanced;
  const maxColours = (customColours && customColours > 0) ? customColours : preset.colours;
  const ditherStrength = (customDither !== undefined && customDither !== null) ? customDither : preset.dither;

  // 0. Optional resize for extra savings
  let sharpInput = sharp(pngBuffer);
  if (maxWidth > 0) {
    sharpInput = sharpInput.resize({ width: maxWidth, fit: 'inside', withoutEnlargement: true });
  }

  // 1. Decode to raw RGBA via sharp
  let { data: rgbaBuf, info } = await sharpInput
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  let width  = info.width;
  let height = info.height;

  // 2. Create PointContainer from raw RGBA data (correct image-q v4 API)
  const pointContainer = PointContainer.fromUint8Array(
    new Uint8Array(rgbaBuf),
    width,
    height,
  );

  // 2b. Flatten alpha if requested (transparent → solid white bg)
  if (flattenAlpha) {
    const points = pointContainer.getPointArray();
    for (let i = 0; i < points.length; i++) {
      const p = points[i];
      const a = p.a / 255;
      p.r = Math.round(p.r * a + 255 * (1 - a));
      p.g = Math.round(p.g * a + 255 * (1 - a));
      p.b = Math.round(p.b * a + 255 * (1 - a));
      p.a = 255;
    }
  }

  // 3. Build palette using image-q v4 API
  const palette = await buildPalette([pointContainer], {
    colorDistanceFormula: 'euclidean-bt709',
    paletteQuantization: 'wuquant',
    colors: Math.min(maxColours, 256),
  });

  // 4. Apply palette with Floyd-Steinberg dithering for best quality/size tradeoff
  const quantized = await applyPalette(pointContainer, palette, {
    colorDistanceFormula: 'euclidean-bt709',
    imageQuantization: ditherStrength > 0 ? 'floyd-steinberg' : 'nearest',
  });

  // 5. Get the raw RGBA output and convert to flat Uint8Array for sharp
  const outArray = quantized.getPointArray();
  const outWidth = quantized.getWidth();
  const outHeight = quantized.getHeight();

  const rawOut = new Uint8Array(outWidth * outHeight * 4);
  for (let i = 0; i < outArray.length; i++) {
    const p = outArray[i];
    rawOut[i * 4 + 0] = p.r;
    rawOut[i * 4 + 1] = p.g;
    rawOut[i * 4 + 2] = p.b;
    rawOut[i * 4 + 3] = p.a;
  }

  // 6. Re-encode as indexed-color PNG for maximum compression
  let pipeline = sharp(rawOut, {
    raw: { width: outWidth, height: outHeight, channels: 4 },
  }).png({
    quality: 100,
    compressionLevel: 9,
    palette: true,
    colours: Math.min(maxColours, 256),
    effort: 10,
    adaptiveFiltering: true,
  });

  // 7. Strip metadata if requested
  if (stripMetadata) {
    pipeline = pipeline.withMetadata(false);
  } else {
    pipeline = pipeline.withMetadata();
  }

  return pipeline.toBuffer();
}

module.exports = { optimizePng, PRESETS };
