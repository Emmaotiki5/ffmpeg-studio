'use strict';

const { spawn } = require('child_process');
const path = require('path');

function buildCommand(opts) {
  const {
    mode = 'convert',
    inputPath = 'input.mp4',
    outputPath = 'output.mp4',
    format = 'mp4',
    crf = 23,
    scale = 'original',
    preset = 'medium',
    startTime = '',
    duration = '',
    streamCopy = true,
    gifFps = 12,
    gifWidth = 480,
    audioFormat = 'mp3',
    audioBitrate = '192k',
  } = opts || {};

  const args = ['-y'];

  if ((mode === 'trim' || mode === 'gif') && startTime.trim()) {
    args.push('-ss', startTime.trim());
  }

  args.push('-i', inputPath);

  if ((mode === 'trim' || mode === 'gif') && duration.trim()) {
    args.push('-t', duration.trim());
  }

  if (mode === 'convert') {
    if (format === 'mp4') {
      args.push('-c:v', 'libx264', '-crf', '22', '-preset', preset, '-c:a', 'aac', '-b:a', '192k');
    } else if (format === 'mkv') {
      args.push('-c:v', 'libx264', '-crf', '20', '-preset', preset, '-c:a', 'copy');
    } else if (format === 'webm') {
      args.push('-c:v', 'libvpx-vp9', '-crf', '30', '-b:v', '0', '-c:a', 'libopus');
    } else if (format === 'mov') {
      args.push('-c:v', 'libx264', '-crf', '20', '-c:a', 'aac', '-b:a', '192k');
    } else if (format === 'mp3') {
      args.push('-vn', '-c:a', 'libmp3lame', '-b:a', audioBitrate);
    } else if (format === 'wav') {
      args.push('-vn', '-c:a', 'pcm_s16le');
    } else if (format === 'flac') {
      args.push('-vn', '-c:a', 'flac');
    }
  } else if (mode === 'compress') {
    if (scale && scale !== 'original') {
      args.push('-vf', `scale=-2:${scale}`);
    }
    args.push('-c:v', 'libx264', '-crf', String(crf), '-preset', preset, '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart');
  } else if (mode === 'trim') {
    if (streamCopy) {
      args.push('-c', 'copy');
    } else {
      args.push('-c:v', 'libx264', '-crf', '22', '-c:a', 'aac');
    }
  } else if (mode === 'gif') {
    const fps = Number(gifFps) || 12;
    const width = Number(gifWidth) || 480;
    const vf = `fps=${fps},scale=${width}:-1:flags=lanczos,split[s0][s1];[s0]palettegen[p];[s1][p]paletteuse`;
    args.push('-vf', vf, '-loop', '0');
  } else if (mode === 'audio') {
    args.push('-vn');
    if (audioFormat === 'mp3') args.push('-c:a', 'libmp3lame', '-b:a', audioBitrate);
    else if (audioFormat === 'm4a') args.push('-c:a', 'aac', '-b:a', audioBitrate);
    else if (audioFormat === 'wav') args.push('-c:a', 'pcm_s16le');
    else if (audioFormat === 'flac') args.push('-c:a', 'flac');
  }

  args.push(outputPath);
  return { command: 'ffmpeg', args };
}

function suggestOutputPath(inputPath, mode, opts = {}) {
  if (!inputPath) return '';
  const dir = path.dirname(inputPath);
  const base = path.basename(inputPath, path.extname(inputPath));
  let ext = 'mp4';
  let suffix = 'output';

  if (mode === 'convert') {
    ext = opts.format || 'mp4';
    suffix = 'converted';
  } else if (mode === 'compress') {
    ext = 'mp4';
    suffix = `compressed-crf${opts.crf || 24}`;
  } else if (mode === 'trim') {
    ext = path.extname(inputPath).replace('.', '') || 'mp4';
    suffix = 'trimmed';
  } else if (mode === 'gif') {
    ext = 'gif';
    suffix = 'clip';
  } else if (mode === 'audio') {
    ext = opts.audioFormat || 'mp3';
    suffix = 'audio';
  }
  return path.join(dir, `${base}-${suffix}.${ext}`);
}

class FfmpegService {
  constructor() {
    this.activeProcess = null;
  }

  runCapture(command, args, timeoutMs = 12000) {
    return new Promise((resolve) => {
      let stdout = '';
      let stderr = '';
      let done = false;
      let child;
      try {
        child = spawn(command, args, { windowsHide: true, shell: false });
      } catch (err) {
        resolve({ code: -1, stdout: '', stderr: err.message });
        return;
      }
      const timer = setTimeout(() => {
        if (!done) {
          done = true;
          try { child.kill(); } catch (_) {}
          resolve({ code: -1, stdout, stderr: stderr + '\nTimed out' });
        }
      }, timeoutMs);
      child.stdout.on('data', (c) => { stdout += c.toString('utf8'); });
      child.stderr.on('data', (c) => { stderr += c.toString('utf8'); });
      child.on('error', (err) => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          resolve({ code: -1, stdout, stderr: err.message });
        }
      });
      child.on('close', (code) => {
        if (!done) {
          done = true;
          clearTimeout(timer);
          resolve({ code: code ?? 0, stdout, stderr });
        }
      });
    });
  }

  async getEnvironment() {
    const [ff, fp] = await Promise.all([
      this.runCapture('ffmpeg', ['-version']),
      this.runCapture('ffprobe', ['-version']),
    ]);
    const ffVer = ff.code === 0 ? (ff.stdout.split('\n')[0] || '').replace(/^ffmpeg version\s+/i, '').split(' ')[0] : null;
    const fpVer = fp.code === 0 ? (fp.stdout.split('\n')[0] || '').replace(/^ffprobe version\s+/i, '').split(' ')[0] : null;
    return {
      ffmpeg: { available: ff.code === 0, version: ffVer },
      ffprobe: { available: fp.code === 0, version: fpVer },
    };
  }

  async probeMedia(filePath) {
    const res = await this.runCapture('ffprobe', [
      '-v', 'quiet',
      '-print_format', 'json',
      '-show_format',
      '-show_streams',
      filePath,
    ]);
    if (res.code !== 0 || !res.stdout.trim()) return null;
    try {
      const data = JSON.parse(res.stdout);
      const video = (data.streams || []).find((s) => s.codec_type === 'video');
      const audio = (data.streams || []).find((s) => s.codec_type === 'audio');
      return {
        durationSec: data.format && data.format.duration ? Number(data.format.duration) : 0,
        sizeBytes: data.format && data.format.size ? Number(data.format.size) : 0,
        formatName: data.format ? data.format.format_name : '',
        width: video ? video.width : null,
        height: video ? video.height : null,
        videoCodec: video ? video.codec_name : null,
        audioCodec: audio ? audio.codec_name : null,
      };
    } catch (_) {
      return null;
    }
  }

  startJob(opts, onEvent) {
    if (this.activeProcess) {
      throw new Error('An FFmpeg task is already running.');
    }
    const { command, args } = buildCommand(opts);
    onEvent({ type: 'start', command: `${command} ${args.map((a) => (/\s/.test(a) ? `"${a}"` : a)).join(' ')}` });

    const child = spawn(command, args, { windowsHide: true, shell: false });
    this.activeProcess = child;

    const handle = (chunk) => {
      const text = chunk.toString('utf8');
      onEvent({ type: 'log', text });
      const timeMatch = text.match(/time=(\d+:\d+:\d+\.\d+)/);
      const fpsMatch = text.match(/fps=\s*([\d.]+)/);
      const speedMatch = text.match(/speed=\s*([\d.]+x)/);
      if (timeMatch || fpsMatch || speedMatch) {
        onEvent({
          type: 'progress',
          time: timeMatch ? timeMatch[1] : null,
          fps: fpsMatch ? fpsMatch[1] : null,
          speed: speedMatch ? speedMatch[1] : null,
        });
      }
    };

    child.stdout.on('data', handle);
    child.stderr.on('data', handle);
    child.on('error', (err) => {
      this.activeProcess = null;
      onEvent({ type: 'done', success: false, code: -1, error: err.message });
    });
    child.on('close', (code) => {
      this.activeProcess = null;
      onEvent({ type: 'done', success: code === 0, code: code ?? 0, outputPath: opts.outputPath });
    });
    return { started: true };
  }

  installFfmpeg(onEvent) {
    if (this.activeProcess) throw new Error('Another task is already running.');
    const args = ['install', '--id', 'Gyan.FFmpeg', '--exact', '--accept-source-agreements', '--accept-package-agreements', '--disable-interactivity'];
    onEvent({ type: 'start', command: `winget ${args.join(' ')}` });
    const child = spawn('winget', args, { windowsHide: true, shell: false });
    this.activeProcess = child;
    const onData = (c) => onEvent({ type: 'log', text: c.toString('utf8') });
    child.stdout.on('data', onData);
    child.stderr.on('data', onData);
    child.on('error', (err) => {
      this.activeProcess = null;
      onEvent({ type: 'done', success: false, code: -1, error: err.message });
    });
    child.on('close', (code) => {
      this.activeProcess = null;
      onEvent({ type: 'done', success: code === 0, code: code ?? 0, installedFfmpeg: true });
    });
    return { started: true };
  }

  cancel() {
    if (!this.activeProcess) return false;
    try {
      this.activeProcess.kill();
      this.activeProcess = null;
      return true;
    } catch (_) {
      return false;
    }
  }
}

module.exports = { FfmpegService, buildCommand, suggestOutputPath };
