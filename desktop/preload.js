/**
 * preload.js — Secure bridge between renderer and main process.
 * Uses contextBridge + ipcRenderer (contextIsolation: true).
 */
const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  // File selection
  openFiles: () => ipcRenderer.send('open-files'),

  // Receive file batch from main process after dialog
  onFilesBatch: (callback) => {
    ipcRenderer.on('files-batch', (_event, fileList) => callback(fileList));
  },

  // Image compression via sharp in main process
  compressImage: (opts) => ipcRenderer.invoke('compress-image', opts),

  // Save dialog
  dialogSave: (opts) => ipcRenderer.invoke('dialog-save', opts),

  // Write arbitrary bytes to disk
  writeFile: (filePath, data) => ipcRenderer.invoke('write-file', filePath, data),


});
