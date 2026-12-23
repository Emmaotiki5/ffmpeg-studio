'use strict';

const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('ffmpegStudio', {
  getEnvironment: () => ipcRenderer.invoke('env:get'),
  probeMedia: (filePath) => ipcRenderer.invoke('media:probe', filePath),
  previewCommand: (opts) => ipcRenderer.invoke('cmd:preview', opts),
  suggestOutput: (inputPath, mode, opts) => ipcRenderer.invoke('cmd:suggestOut', { inputPath, mode, opts }),
  pickInput: () => ipcRenderer.invoke('dialog:openMedia'),
  pickOutput: (defaultPath) => ipcRenderer.invoke('dialog:saveOutput', defaultPath),
  startJob: (opts) => ipcRenderer.invoke('job:start', opts),
  installFfmpeg: () => ipcRenderer.invoke('job:installFfmpeg'),
  cancelJob: () => ipcRenderer.invoke('job:cancel'),
  revealFile: (filePath) => ipcRenderer.invoke('shell:reveal', filePath),
  copyText: (text) => ipcRenderer.invoke('clip:copy', text),
  onJobEvent: (cb) => {
    const listener = (_e, data) => cb(data);
    ipcRenderer.on('job:event', listener);
    return () => ipcRenderer.removeListener('job:event', listener);
  },
});
