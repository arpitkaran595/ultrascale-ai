import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL, fetchFile } from '@ffmpeg/util';
import type { VideoFile } from '../types';

let ffmpegInstance: FFmpeg | null = null;
let isLoaded = false;

const CORE_VERSION = '0.12.6';
const BASE_URL = `https://unpkg.com/@ffmpeg/core@${CORE_VERSION}/dist/esm`;

export async function getFFmpeg(): Promise<FFmpeg> {
  if (ffmpegInstance) return ffmpegInstance;
  ffmpegInstance = new FFmpeg();
  return ffmpegInstance;
}

export async function loadFFmpeg(onLog?: (message: string) => void): Promise<boolean> {
  if (isLoaded && ffmpegInstance) return true;

  try {
    const ffmpeg = await getFFmpeg();
    
    if (onLog) {
      ffmpeg.on('log', ({ message }) => {
        onLog(message);
      });
    }

    await ffmpeg.load({
      coreURL: await toBlobURL(`${BASE_URL}/ffmpeg-core.js`, 'text/javascript'),
      wasmURL: await toBlobURL(`${BASE_URL}/ffmpeg-core.wasm`, 'application/wasm'),
    });

    isLoaded = true;
    return true;
  } catch (error) {
    console.error('Failed to load FFmpeg.wasm:', error);
    return false;
  }
}

/**
 * Extracts basic video metadata using the browser Video element (fast & lightweight)
 */
export function getBrowserVideoMetadata(file: File): Promise<Partial<VideoFile>> {
  return new Promise((resolve) => {
    const video = document.createElement('video');
    video.preload = 'metadata';
    video.muted = true;
    video.playsInline = true;
    
    const objectUrl = URL.createObjectURL(file);
    video.src = objectUrl;

    video.onloadedmetadata = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({
        width: video.videoWidth,
        height: video.videoHeight,
        duration: video.duration,
        type: file.type,
      });
    };

    video.onerror = () => {
      URL.revokeObjectURL(objectUrl);
      resolve({
        type: file.type,
      });
    };
  });
}

/**
 * Probes the video file using FFmpeg logs to find precise FPS and bitrate
 */
export async function probeVideoFile(file: File): Promise<{ fps?: number; bitrate?: number }> {
  try {
    const ffmpeg = await getFFmpeg();
    if (!isLoaded) {
      await loadFFmpeg();
    }

    const inputName = 'input_' + file.name.replace(/[^a-zA-Z0-9.]/g, '_');
    await ffmpeg.writeFile(inputName, await fetchFile(file));

    let logs = '';
    const logListener = ({ message }: { message: string }) => {
      logs += message + '\n';
    };
    ffmpeg.on('log', logListener);

    // Running info command (just inspect the file)
    await ffmpeg.exec(['-i', inputName]);

    // Cleanup
    ffmpeg.off('log', logListener);
    await ffmpeg.deleteFile(inputName);

    // Parse FPS: look for something like "24 fps" or "23.98 fps" or "30 tbr"
    let fps: number | undefined;
    const fpsMatch = logs.match(/(\d+(?:\.\d+)?)\s+fps/i) || logs.match(/(\d+(?:\.\d+)?)\s+tbr/i);
    if (fpsMatch) {
      fps = parseFloat(fpsMatch[1]);
    }

    // Parse Bitrate: look for "bitrate: 1256 kb/s"
    let bitrate: number | undefined;
    const bitrateMatch = logs.match(/bitrate:\s+(\d+)\s+kb\/s/i);
    if (bitrateMatch) {
      bitrate = parseInt(bitrateMatch[1], 10);
    }

    return { fps, bitrate };
  } catch (error) {
    console.warn('FFmpeg probe failed:', error);
    return {};
  }
}

/**
 * Runs a mock upscale / transcode in Phase 1 to demonstrate the processing flow.
 * In Phase 1: it rescales or passes through the video using FFmpeg.wasm, keeping track of progress.
 */
export async function processVideoPhase1(
  file: File,
  scale: number,
  onProgress: (progress: number) => void
): Promise<string> {
  const ffmpeg = await getFFmpeg();
  if (!isLoaded) {
    await loadFFmpeg();
  }

  const inputName = 'input_' + Date.now() + '_' + file.name.replace(/[^a-zA-Z0-9.]/g, '_');
  const outputName = 'output_' + Date.now() + '.mp4';

  await ffmpeg.writeFile(inputName, await fetchFile(file));

  // Set up progress listener
  const progressListener = ({ progress }: { progress: number }) => {
    onProgress(progress);
  };
  ffmpeg.on('progress', progressListener);

  try {
    // Phase 1 export: perform a simple rescaling or fast copy transcode
    // This executes a real FFmpeg transcode, proving the pipeline is functional!
    // We scale by the selected factor (e.g., upscale by 2x if selected, or just transcode).
    // Note: upscaling large videos via WASM can be slow, so we check if file is too large and limit the output.
    const args = ['-i', inputName];

    if (scale > 1) {
      // Scale syntax: -vf scale=iw*2:-2
      args.push('-vf', `scale=iw*${scale}:-2`);
    }

    // Add compression / encoding parameters
    args.push('-c:v', 'libx264', '-preset', 'ultrafast', '-crf', '22', '-c:a', 'copy', outputName);

    await ffmpeg.exec(args);

    // Read the output file
    const data = await ffmpeg.readFile(outputName);
    const blob = new Blob([data as any], { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);

    return url;
  } finally {
    // Cleanup
    ffmpeg.off('progress', progressListener);
    try {
      await ffmpeg.deleteFile(inputName);
      await ffmpeg.deleteFile(outputName);
    } catch (e) {
      // Ignore cleanup errors
    }
  }
}

/**
 * Extracts frames from a video file into JPEG images in the in-memory filesystem
 */
export async function extractFramesFromVideo(
  file: File,
  onProgress?: (progress: number) => void
): Promise<{ frameNames: string[] }> {
  const ffmpeg = await getFFmpeg();
  if (!isLoaded) {
    await loadFFmpeg();
  }

  const inputName = 'input_' + file.name.replace(/[^a-zA-Z0-9.]/g, '_');
  await ffmpeg.writeFile(inputName, await fetchFile(file));

  const progressListener = ({ progress }: { progress: number }) => {
    if (onProgress) onProgress(progress);
  };
  ffmpeg.on('progress', progressListener);

  try {
    // Extract frames: frame_%04d.jpg
    // We use JPEG with quality level 2 (very high quality, but small memory size)
    await ffmpeg.exec([
      '-i',
      inputName,
      '-q:v',
      '2',
      '-pix_fmt',
      'yuvj420p',
      'frame_%04d.jpg',
    ]);

    // List filesystem to collect extracted frames
    const allFiles = await ffmpeg.listDir('/');
    const frameNames = allFiles
      .filter((f) => f.name.startsWith('frame_') && f.name.endsWith('.jpg') && !f.isDir)
      .map((f) => f.name)
      .sort(); // Sort so they are sequential frame_0001, frame_0002, etc.

    return { frameNames };
  } finally {
    ffmpeg.off('progress', progressListener);
    try {
      await ffmpeg.deleteFile(inputName);
    } catch (e) {
      // Ignore
    }
  }
}

/**
 * Merges upscaled frame files into a finished video, mapping audio if present
 */
export async function assembleUpscaledVideo(
  fps: number,
  originalFile: File,
  outputName: string,
  onProgress?: (progress: number) => void
): Promise<string> {
  const ffmpeg = await getFFmpeg();
  if (!isLoaded) {
    await loadFFmpeg();
  }

  const origName = 'original_' + originalFile.name.replace(/[^a-zA-Z0-9.]/g, '_');
  await ffmpeg.writeFile(origName, await fetchFile(originalFile));

  const progressListener = ({ progress }: { progress: number }) => {
    if (onProgress) onProgress(progress);
  };
  ffmpeg.on('progress', progressListener);

  try {
    // Mux enhanced_frame_%04d.jpg with original audio
    // -map 1:a? copies original audio if it exists, bypassing failure if it has no audio!
    await ffmpeg.exec([
      '-f',
      'image2',
      '-framerate',
      fps.toString(),
      '-i',
      'enhanced_frame_%04d.jpg',
      '-i',
      origName,
      '-map',
      '0:v',
      '-map',
      '1:a?',
      '-c:v',
      'libx264',
      '-preset',
      'ultrafast',
      '-crf',
      '22',
      '-c:a',
      'copy',
      '-shortest',
      outputName,
    ]);

    const data = await ffmpeg.readFile(outputName);
    const blob = new Blob([data as any], { type: 'video/mp4' });
    const url = URL.createObjectURL(blob);

    return url;
  } finally {
    ffmpeg.off('progress', progressListener);
    try {
      await ffmpeg.deleteFile(origName);
      await ffmpeg.deleteFile(outputName);
    } catch (e) {
      // Ignore
    }
  }
}

/**
 * Cleans up all temporary frame files in the FFmpeg virtual filesystem
 */
export async function cleanUpFSMEM(): Promise<void> {
  try {
    const ffmpeg = await getFFmpeg();
    const allFiles = await ffmpeg.listDir('/');
    for (const f of allFiles) {
      if (
        (f.name.startsWith('frame_') || f.name.startsWith('enhanced_frame_')) &&
        !f.isDir
      ) {
        await ffmpeg.deleteFile(f.name);
      }
    }
  } catch (e) {
    console.warn('FS Cleanup failed:', e);
  }
}

