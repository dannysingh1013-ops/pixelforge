/**
 * main.js — Electron main process for Pixelforge
 */
const { app, BrowserWindow, ipcMain, dialog } = require('electron');
const path = require('path');
const fs = require('fs');
const sharp = require('sharp');
const { optimizePng } = require('./png-optimizer');

let mainWindow = null;

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1100,
    height: 750,
    minWidth: 800,
    minHeight: 600,
    backgroundColor: '#0a0a0f',
    titleBarStyle: 'hidden',
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
    icon: path.join(__dirname, 'pixelforge-icon.png'),
  });

  mainWindow.loadFile('index.html');
}

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});

/* ------------------------------------------------------------------ */
/*  IPC Handlers                                                       */
/* ------------------------------------------------------------------ */

// --- Open files dialog ---
ipcMain.on('open-files', async () => {
  const result = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Images',
    properties: ['openFile', 'multiSelections'],
    filters: [
      { name: 'Images', extensions: ['jpg', 'jpeg', 'png', 'gif', 'webp', 'svg', 'bmp', 'avif'] },
    ],
  });

  if (result.canceled || !result.filePaths.length) return;

  const files = [];
  for (const filePath of result.filePaths) {
    const stat = fs.statSync(filePath);
    const ext = path.extname(filePath).toLowerCase().replace('.', '');
    const mimeMap = {
      jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png',
      gif: 'image/gif', webp: 'image/webp', svg: 'image/svg+xml',
      bmp: 'image/bmp', avif: 'image/avif',
    };
    const mimeType = mimeMap[ext] || 'application/octet-stream';
    const buf = fs.readFileSync(filePath);
    const dataUrl = `data:${mimeType};base64,${buf.toString('base64')}`;
    files.push({
      name: path.basename(filePath),
      data: dataUrl,
      size: stat.size,
      type: mimeType,
    });
  }

  mainWindow.webContents.send('files-batch', files);
});

// --- Compress image (sharp in main process) ---
ipcMain.handle('compress-image', async (_event, opts) => {
  try {
    const {
      data,            // <-- renderer sends "data", not "dataUrl"
      format,
      quality,
      stripMetadata,
      progressiveJpeg,
      pngOptimize,
      pngOptions,      // <-- renderer sends a sub-object
      enhance,
      enhanceOptions,
    } = opts;

    // Decode base64 data URL to buffer
    const base64 = data.split(',')[1];
    const inputBuffer = Buffer.from(base64, 'base64');

    // Detect source format from data URL
    const mimeMatch = data.match(/data:(image\/[\w+]+)/);
    const sourceMime = mimeMatch ? mimeMatch[1] : 'image/jpeg';
    const sourceFormat = sourceMime.split('/')[1].replace('jpeg', 'jpeg');

    let outputFormat = format === 'original' ? sourceFormat : format;
    if (outputFormat === 'original') outputFormat = 'jpeg';

    let outputBuffer;

    // PNG lossy quantization
    if (outputFormat === 'png' && pngOptimize) {
      outputBuffer = await optimizePng(inputBuffer, {
        quality: (pngOptions && pngOptions.quality) || 'balanced',
        colours: (pngOptions && pngOptions.colours) || 128,
        dither: (pngOptions && typeof pngOptions.dither === 'number') ? pngOptions.dither : 0.5,
        stripMetadata: pngOptions ? (pngOptions.stripMetadata !== false) : true,
        flattenAlpha: pngOptions ? !!pngOptions.flattenAlpha : false,
        maxWidth: (pngOptions && pngOptions.maxWidth) || 0,
      });
    } else {
      // Sharp pipeline for all formats
      let pipeline = sharp(inputBuffer);

      switch (outputFormat) {
        case 'jpeg':
        case 'jpg':
          pipeline = pipeline.jpeg({
            quality: quality || 85,
            progressive: progressiveJpeg || false,
            mozjpeg: true,
          });
          break;
        case 'png':
          pipeline = pipeline.png({
            quality: quality || 85,
            compressionLevel: 9,
            adaptiveFiltering: true,
          });
          break;
        case 'webp':
          pipeline = pipeline.webp({
            quality: quality || 85,
            lossless: false,
            effort: 6,
          });
          break;
        case 'avif':
          pipeline = pipeline.avif({
            quality: quality || 85,
            effort: 6,
          });
          break;
        default:
          pipeline = pipeline.jpeg({
            quality: quality || 85,
            mozjpeg: true,
          });
      }

      if (stripMetadata) {
        pipeline = pipeline.withMetadata(false);
      }

      outputBuffer = await pipeline.toBuffer();
    }

    // Get output metadata
    const outMeta = await sharp(outputBuffer).metadata();
    const b64 = outputBuffer.toString('base64');
    const outMime = `image/${outputFormat === 'jpg' ? 'jpeg' : outputFormat}`;

    return {
      success: true,
      outputBase64: `data:${outMime};base64,${b64}`,
      metadata: {
        outputSize: outputBuffer.length,
        width: outMeta.width || 0,
        height: outMeta.height || 0,
        quality: quality || 85,
        originalSize: inputBuffer.length,
        compressionRatio: inputBuffer.length > 0
          ? ((1 - outputBuffer.length / inputBuffer.length) * 100).toFixed(1) + '%'
          : '0%',
      },
    };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

// --- Save dialog ---
ipcMain.handle('dialog-save', async (_event, opts) => {
  // Renderer sends { suggestedName, ext }
  const suggestedName = (opts && opts.suggestedName) || 'optimized-image';
  const ext = (opts && opts.ext) || 'jpg';

  const result = await dialog.showSaveDialog(mainWindow, {
    title: 'Save Optimized Image',
    defaultPath: suggestedName,
    filters: [
      { name: `${ext.toUpperCase()} Files`, extensions: [ext] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });

  if (result.canceled) return { canceled: true };
  return { filePath: result.filePath };
});

// --- Write file to disk ---
ipcMain.handle('write-file', async (_event, filePath, data) => {
  try {
    // Renderer sends Array.from(Uint8Array), which Buffer.from handles
    const buf = Buffer.from(data);
    fs.writeFileSync(filePath, buf);
    return { success: true };
  } catch (err) {
    return { success: false, error: err.message };
  }
});

