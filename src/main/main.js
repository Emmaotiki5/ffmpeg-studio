'use strict';

const { app, BrowserWindow, ipcMain, dialog, shell, clipboard } = require('electron');
const path = require('path');
const { FfmpegService, buildCommand, suggestOutputPath } = require('./ffmpegService');

let mainWindow = null;
const ffmpegService = new FfmpegService();

const gotTheLock = app.requestSingleInstanceLock();
if (!gotTheLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.show();
      mainWindow.focus();
    }
  });
}

function createWindow() {
  mainWindow = new BrowserWindow({
    width: 1180,
    height: 790,
    minWidth: 920,
    minHeight: 620,
    backgroundColor: '#101016',
    titleBarStyle: 'hidden',
    titleBarOverlay: {
      color: '#101016',
      symbolColor: '#e8eaf2',
      height: 40,
    },
    show: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.js'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: false,
    },
  });

  mainWindow.loadFile(path.join(__dirname, '..', 'renderer', 'index.html'));
  mainWindow.on('closed', () => { mainWindow = null; });
}

ipcMain.handle('env:get', () => ffmpegService.getEnvironment());
ipcMain.handle('media:probe', (_e, filePath) => ffmpegService.probeMedia(filePath));
ipcMain.handle('cmd:preview', (_e, opts) => {
  const { command, args } = buildCommand(opts);
  return `${command} ${args.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ')}`;
});
ipcMain.handle('cmd:suggestOut', (_e, { inputPath, mode, opts }) => suggestOutputPath(inputPath, mode, opts));

ipcMain.handle('dialog:openMedia', async () => {
  const res = await dialog.showOpenDialog(mainWindow, {
    title: 'Select Media File',
    properties: ['openFile'],
    filters: [
      { name: 'Media Files', extensions: ['mp4', 'mkv', 'mov', 'avi', 'webm', 'wmv', 'flv', 'mp3', 'wav', 'flac', 'm4a', 'aac', 'ogg'] },
      { name: 'All Files', extensions: ['*'] },
    ],
  });
  if (res.canceled || !res.filePaths.length) return null;
  return res.filePaths[0];
});

ipcMain.handle('dialog:saveOutput', async (_e, defaultPath) => {
  const res = await dialog.showSaveDialog(mainWindow, {
    title: 'Save Output File As',
    defaultPath: defaultPath || 'output.mp4',
  });
  if (res.canceled || !res.filePath) return null;
  return res.filePath;
});

ipcMain.handle('job:start', (_e, opts) => {
  return ffmpegService.startJob(opts, (evt) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('job:event', evt);
    }
  });
});

ipcMain.handle('job:installFfmpeg', () => {
  return ffmpegService.installFfmpeg((evt) => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.webContents.send('job:event', evt);
    }
  });
});

ipcMain.handle('job:cancel', () => ffmpegService.cancel());
ipcMain.handle('shell:reveal', (_e, filePath) => {
  if (filePath) shell.showItemInFolder(filePath);
});
ipcMain.handle('clip:copy', (_e, text) => {
  clipboard.writeText(String(text ?? ''));
  return true;
});

app.whenReady().then(() => {
  createWindow();
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) createWindow();
  });
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') app.quit();
});
