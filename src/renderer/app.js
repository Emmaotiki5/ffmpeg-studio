'use strict';

const api = window.ffmpegStudio;
const state = {
  mode: 'convert',
  inputPath: '',
  outputPath: '',
  ffmpegAvailable: false,
  running: false,
  lastOutput: '',
};

const MODE_TITLES = {
  convert: 'Convert Media',
  compress: 'Compress Video',
  trim: 'Trim / Cut Media',
  gif: 'GIF Maker (Palette Optimized)',
  audio: 'Extract Audio',
};

function $(id) { return document.getElementById(id); }

function toast(msg, type = 'info') {
  const el = document.createElement('div');
  el.className = `toast ${type}`;
  el.textContent = msg;
  $('toastStack').appendChild(el);
  setTimeout(() => el.remove(), 3500);
}

function getOpts() {
  return {
    mode: state.mode,
    inputPath: state.inputPath || 'input.mp4',
    outputPath: $('outputPathInput').value.trim() || state.outputPath || 'output.mp4',
    format: $('convertFormat').value,
    preset: $('convertPreset').value,
    crf: Number($('compressCrf').value),
    scale: $('compressScale').value,
    startTime: state.mode === 'gif' ? $('gifStart').value : $('trimStart').value,
    duration: state.mode === 'gif' ? $('gifDuration').value : $('trimDuration').value,
    streamCopy: $('trimCopy').checked,
    gifFps: Number($('gifFps').value),
    gifWidth: Number($('gifWidth').value),
    audioFormat: $('audioFormat').value,
    audioBitrate: $('audioBitrate').value,
  };
}

async function refreshPreview() {
  const cmd = await api.previewCommand(getOpts());
  $('cmdPreview').textContent = cmd;
}

async function refreshSuggestedOutput() {
  if (!state.inputPath) {
    await refreshPreview();
    return;
  }
  const suggested = await api.suggestOutput(state.inputPath, state.mode, getOpts());
  state.outputPath = suggested;
  $('outputPathInput').value = suggested;
  await refreshPreview();
}

function fmtDuration(sec) {
  if (!sec || !Number.isFinite(sec)) return '';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

async function setInputFile(filePath) {
  if (!filePath) return;
  state.inputPath = filePath;
  const name = filePath.split(/[\\/]/).pop();
  $('inputName').textContent = name;
  $('inputMeta').textContent = filePath;
  $('revealBtn').classList.add('hidden');
  await refreshSuggestedOutput();

  const meta = await api.probeMedia(filePath);
  if (meta) {
    const parts = [];
    if (meta.width && meta.height) parts.push(`${meta.width}×${meta.height}`);
    if (meta.durationSec) parts.push(fmtDuration(meta.durationSec));
    if (meta.sizeBytes) parts.push(`${(meta.sizeBytes / (1024 * 1024)).toFixed(1)} MB`);
    if (meta.videoCodec) parts.push(meta.videoCodec.toUpperCase());
    if (parts.length) $('inputMeta').textContent = parts.join(' • ');
  }
}

async function checkEnv() {
  const env = await api.getEnvironment();
  const pill = $('envPill');
  const installBtn = $('installFfmpegBtn');
  state.ffmpegAvailable = env.ffmpeg.available;

  if (env.ffmpeg.available) {
    pill.className = 'env-pill ok';
    pill.textContent = `FFmpeg ${env.ffmpeg.version || 'ready'}`;
    installBtn.classList.add('hidden');
  } else {
    pill.className = 'env-pill missing';
    pill.textContent = 'FFmpeg not found';
    installBtn.classList.remove('hidden');
  }
}

function switchMode(mode) {
  state.mode = mode;
  document.querySelectorAll('.mode-btn').forEach((b) => b.classList.toggle('active', b.dataset.mode === mode));
  document.querySelectorAll('.mode-fields').forEach((p) => p.classList.toggle('hidden', p.dataset.panel !== mode));
  $('modeTitle').textContent = MODE_TITLES[mode] || 'Convert Media';
  refreshSuggestedOutput();
}

function wireEvents() {
  document.querySelectorAll('.mode-btn').forEach((btn) => {
    btn.addEventListener('click', () => switchMode(btn.dataset.mode));
  });

  $('browseInputBtn').addEventListener('click', async () => {
    const f = await api.pickInput();
    if (f) setInputFile(f);
  });

  $('browseOutputBtn').addEventListener('click', async () => {
    const f = await api.pickOutput($('outputPathInput').value || state.outputPath);
    if (f) {
      state.outputPath = f;
      $('outputPathInput').value = f;
      refreshPreview();
    }
  });

  // Drag & drop
  const dz = $('dropzone');
  dz.addEventListener('dragover', (e) => { e.preventDefault(); dz.classList.add('dragover'); });
  dz.addEventListener('dragleave', () => dz.classList.remove('dragover'));
  dz.addEventListener('drop', (e) => {
    e.preventDefault();
    dz.classList.remove('dragover');
    const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
    if (file && file.path) setInputFile(file.path);
  });

  // Reactive inputs
  ['convertFormat', 'convertPreset', 'compressScale', 'audioFormat', 'audioBitrate', 'trimCopy'].forEach((id) => {
    $(id).addEventListener('change', refreshSuggestedOutput);
  });
  ['trimStart', 'trimDuration', 'gifStart', 'gifDuration', 'gifFps', 'gifWidth', 'outputPathInput'].forEach((id) => {
    $(id).addEventListener('input', refreshPreview);
  });
  $('compressCrf').addEventListener('input', (e) => {
    $('crfValue').textContent = e.target.value;
    refreshSuggestedOutput();
  });

  $('copyCmdBtn').addEventListener('click', async () => {
    await api.copyText($('cmdPreview').textContent);
    toast('Command copied to clipboard', 'ok');
  });

  $('clearLogBtn').addEventListener('click', () => { $('consoleLog').textContent = ''; });
  $('revealBtn').addEventListener('click', () => {
    if (state.lastOutput) api.revealFile(state.lastOutput);
  });

  $('runBtn').addEventListener('click', async () => {
    if (!state.inputPath) return toast('Please choose an input media file first.', 'err');
    if (!state.ffmpegAvailable) return toast('Install FFmpeg first using the button in the titlebar.', 'err');
    try {
      await api.startJob(getOpts());
    } catch (err) {
      toast(err.message, 'err');
    }
  });

  $('installFfmpegBtn').addEventListener('click', async () => {
    try {
      toast('Installing Gyan.FFmpeg via WinGet…', 'info');
      await api.installFfmpeg();
    } catch (err) {
      toast(err.message, 'err');
    }
  });

  $('cancelBtn').addEventListener('click', () => api.cancelJob());

  api.onJobEvent((evt) => {
    if (evt.type === 'start') {
      state.running = true;
      $('runBtn').disabled = true;
      $('cancelBtn').classList.remove('hidden');
      $('revealBtn').classList.add('hidden');
      $('progressMetrics').textContent = 'Running…';
      $('consoleLog').textContent = `> ${evt.command}\n\n`;
    } else if (evt.type === 'log') {
      const log = $('consoleLog');
      log.textContent += evt.text;
      log.scrollTop = log.scrollHeight;
    } else if (evt.type === 'progress') {
      const parts = [];
      if (evt.time) parts.push(`time ${evt.time}`);
      if (evt.fps) parts.push(`${evt.fps} fps`);
      if (evt.speed) parts.push(evt.speed);
      if (parts.length) $('progressMetrics').textContent = parts.join(' • ');
    } else if (evt.type === 'done') {
      state.running = false;
      $('runBtn').disabled = false;
      $('cancelBtn').classList.add('hidden');
      if (evt.success) {
        $('progressMetrics').textContent = 'Completed successfully';
        toast(evt.installedFfmpeg ? 'FFmpeg installed! Restart app if PATH has not updated.' : 'Processing complete!', 'ok');
        if (evt.outputPath) {
          state.lastOutput = evt.outputPath;
          $('revealBtn').classList.remove('hidden');
        }
        if (evt.installedFfmpeg) checkEnv();
      } else {
        $('progressMetrics').textContent = `Failed (code ${evt.code})`;
        toast(evt.error || `Exited with code ${evt.code}`, 'err');
      }
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  wireEvents();
  checkEnv();
  refreshPreview();
});
