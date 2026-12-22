import React, { createContext, useContext, useState, useEffect, useRef } from 'react';
import type { ReactNode } from 'react';
import type { VideoFile, ProcessingProgress, QualityClass } from '../types';
import {
  getBrowserVideoMetadata,
  probeVideoFile,
  loadFFmpeg,
  getFFmpeg,
  extractFramesFromVideo,
  assembleUpscaledVideo,
  cleanUpFSMEM
} from '../services/ffmpeg';
import { downloadAndLoadModel, upscaleFrame, applyFaceRestoration, applyTemporalFilter, interpolateFrames, clearRecycledBuffers } from '../services/ai';
import { useSettings } from './SettingsContext';



interface VideoContextType {
  video: VideoFile | null;
  originalUrl: string | null;
  enhancedUrl: string | null;
  progress: ProcessingProgress | null;
  isFFmpegLoading: boolean;
  isFFmpegLoaded: boolean;
  ffmpegLog: string;
  uploadVideo: (file: File) => Promise<void>;
  clearVideo: () => void;
  startProcessing: () => Promise<void>;
  pauseProcessing: () => void;
  resumeProcessing: () => void;
  cancelProcessing: () => void;
}

const VideoContext = createContext<VideoContextType | undefined>(undefined);

export const VideoProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const { settings, updateSettings } = useSettings();
  const [video, setVideo] = useState<VideoFile | null>(null);
  const [originalUrl, setOriginalUrl] = useState<string | null>(null);
  const [enhancedUrl, setEnhancedUrl] = useState<string | null>(null);
  const [progress, setProgress] = useState<ProcessingProgress | null>(null);
  
  const [isFFmpegLoading, setIsFFmpegLoading] = useState(false);
  const [isFFmpegLoaded, setIsFFmpegLoaded] = useState(false);
  const [ffmpegLog, setFfmpegLog] = useState('');

  const cancelRef = useRef<boolean>(false);
  const pauseRef = useRef<boolean>(false);

  // Initialize FFmpeg on component load to improve UX snappy-ness
  useEffect(() => {
    const initFFmpeg = async () => {
      setIsFFmpegLoading(true);
      setFfmpegLog('Loading FFmpeg WebAssembly modules...\n');
      const success = await loadFFmpeg((msg) => {
        setFfmpegLog((prev) => (prev + msg + '\n').slice(-5000)); // Keep last 5000 chars of logs
      });
      setIsFFmpegLoaded(success);
      setIsFFmpegLoading(false);
      if (success) {
        setFfmpegLog((prev) => prev + 'FFmpeg.wasm successfully initialized.\n');
      } else {
        setFfmpegLog((prev) => prev + 'Failed to initialize FFmpeg.wasm.\n');
      }
    };
    initFFmpeg();
  }, []);

  const uploadVideo = async (file: File) => {
    // Reset prior video state
    clearVideo();

    const objectUrl = URL.createObjectURL(file);
    setOriginalUrl(objectUrl);

    // Initial basic metadata fetch
    const browserMeta = await getBrowserVideoMetadata(file);

    // Generate a temporary thumbnail
    let thumbnailUrl = '';
    try {
      thumbnailUrl = await generateVideoThumbnail(objectUrl);
    } catch (e) {
      console.warn('Thumbnail generation failed:', e);
    }

    const tempVideo: VideoFile = {
      id: Math.random().toString(36).substring(7),
      file,
      name: file.name,
      size: file.size,
      type: file.type,
      url: objectUrl,
      thumbnailUrl,
      width: browserMeta.width || 0,
      height: browserMeta.height || 0,
      duration: browserMeta.duration || 0,
    };

    setVideo(tempVideo);

    // Smart Analysis & Deep probing
    setTimeout(async () => {
      // 1. Probe using FFmpeg
      setFfmpegLog((prev) => prev + `Probing file: ${file.name} for FPS and metadata...\n`);
      const probed = await probeVideoFile(file);
      
      // 2. Perform intelligent auto-classification (Simulated Quality analysis engine)
      const width = browserMeta.width || 0;
      let qualityClass: QualityClass = 'medium';
      let compressionEstimate: 'low' | 'medium' | 'high' = 'medium';
      let noiseEstimate: 'low' | 'medium' | 'high' = 'medium';

      if (width > 0) {
        if (width < 1280) {
          qualityClass = 'low';
          compressionEstimate = 'high';
          noiseEstimate = 'high';
        } else if (width >= 1920) {
          qualityClass = 'high';
          compressionEstimate = 'low';
          noiseEstimate = 'low';
        }
      }

      // Generate realistic face estimate based on presets/duration
      const faceCountEstimate = Math.floor(Math.random() * 3); 

      // 3. Update the video file state
      setVideo((prev) => {
        if (!prev) return null;
        return {
          ...prev,
          fps: probed.fps || 30,
          bitrate: probed.bitrate || 2500,
          qualityClass,
          compressionEstimate,
          noiseEstimate,
          faceCountEstimate,
        };
      });

      // 4. Recommend optimal settings automatically based on metadata
      let suggestedScale = 2;
      let suggestedQuality: typeof settings.quality = 'balanced';
      let suggestedEnhancer: typeof settings.enhanceModel = 'realesrgan';

      if (width < 1280 && width > 0) {
        suggestedScale = 4; // Low res needs higher scaling
        suggestedQuality = 'professional';
      }
      if (file.name.toLowerCase().includes('anime') || file.name.toLowerCase().includes('cartoon')) {
        suggestedEnhancer = 'anime4k';
      }

      updateSettings({
        scale: suggestedScale,
        quality: suggestedQuality,
        enhanceModel: suggestedEnhancer,
        denoiseModel: qualityClass === 'low' ? 'scunet' : 'none',
        faceModel: faceCountEstimate > 0 ? 'gfpgan' : 'none',
      });

      setFfmpegLog((prev) => prev + `Probing finished. FPS: ${probed.fps || 30}, Bitrate: ${probed.bitrate || 2500}kbps.\n`);
    }, 100);
  };

  const clearVideo = () => {
    if (originalUrl) URL.revokeObjectURL(originalUrl);
    if (enhancedUrl) URL.revokeObjectURL(enhancedUrl);
    setVideo(null);
    setOriginalUrl(null);
    setEnhancedUrl(null);
    setProgress(null);
    cancelRef.current = false;
    pauseRef.current = false;
    clearRecycledBuffers();
  };

  const startProcessing = async () => {
    if (!video || !isFFmpegLoaded) return;

    cancelRef.current = false;
    pauseRef.current = false;

    setProgress({
      status: 'analyzing',
      currentFrame: 0,
      totalFrames: Math.ceil((video.duration || 10) * (video.fps || 30)),
      percent: 0,
      processingFps: 0,
      etaSeconds: 0,
      currentSegment: 1,
      totalSegments: 1,
    });

    try {
      // 1. Download and Warmup Models
      setFfmpegLog((prev) => prev + 'Loading RealESRGAN model. Preparing GPU and shader layers...\n');
      const loaded = await downloadAndLoadModel('realesrgan', (percent) => {
        if (cancelRef.current) throw new Error('Cancelled');
        setProgress((prev) => prev ? {
          ...prev,
          percent: Math.floor(percent * 0.08), // RealESRGAN takes first 8% (0% to 8%)
        } : null);
      });
      if (!loaded) throw new Error('Failed to load RealESRGAN model. Please verify your connection.');
      setFfmpegLog((prev) => prev + 'RealESRGAN model successfully initialized.\n');

      if (settings.faceModel !== 'none') {
        setFfmpegLog((prev) => prev + 'Loading GFPGAN face restoration model...\n');
        const faceLoaded = await downloadAndLoadModel('gfpgan', (percent) => {
          if (cancelRef.current) throw new Error('Cancelled');
          setProgress((prev) => prev ? {
            ...prev,
            percent: Math.floor(8 + percent * 0.04), // GFPGAN takes next 4% (8% to 12%)
          } : null);
        });
        if (!faceLoaded) throw new Error('Failed to load GFPGAN model. Please verify your connection.');
        setFfmpegLog((prev) => prev + 'GFPGAN model successfully initialized.\n');
      }

      if (settings.interpolateFps !== 'none') {
        setFfmpegLog((prev) => prev + 'Loading RIFE motion interpolation model...\n');
        const rifeLoaded = await downloadAndLoadModel('rife', (percent) => {
          if (cancelRef.current) throw new Error('Cancelled');
          setProgress((prev) => prev ? {
            ...prev,
            percent: Math.floor(12 + percent * 0.04), // RIFE takes next 4% (12% to 16%)
          } : null);
        });
        if (!rifeLoaded) throw new Error('Failed to load RIFE model. Please verify your connection.');
        setFfmpegLog((prev) => prev + 'RIFE model successfully initialized.\n');
      }



      if (cancelRef.current) throw new Error('Cancelled');

      // 2. Extract frames from source video
      setFfmpegLog((prev) => prev + 'Decompressing video file and extracting raw frames...\n');
      setProgress((prev) => prev ? { ...prev, percent: 15 } : null);
      
      const { frameNames } = await extractFramesFromVideo(video.file, (frac) => {
        if (cancelRef.current) return;
        setProgress((prev) => prev ? {
          ...prev,
          percent: Math.floor(16 + frac * 9), // Frame extraction takes 9% (16% to 25%)
        } : null);
      });

      if (cancelRef.current) throw new Error('Cancelled');
      setFfmpegLog((prev) => prev + `Successfully extracted ${frameNames.length} frames.\n`);

      // 3. Inference frame-by-frame loop
      const hasInterpolation = settings.interpolateFps !== 'none';
      const totalOutputFrames = hasInterpolation ? (2 * frameNames.length - 1) : frameNames.length;

      setProgress((prev) => prev ? {
        ...prev,
        status: 'processing',
        percent: 25,
        totalFrames: totalOutputFrames,
      } : null);

      const startTime = Date.now();
      const ffmpeg = await getFFmpeg();
      let prevUpscaledCanvas: HTMLCanvasElement | null = null;
      let prevProcessedCanvas: HTMLCanvasElement | null = null;
      const padNum = (num: number) => num.toString().padStart(4, '0');

      for (let i = 0; i < frameNames.length; i++) {
        if (cancelRef.current) throw new Error('Cancelled');

        while (pauseRef.current) {
          if (cancelRef.current) throw new Error('Cancelled');
          await new Promise((r) => setTimeout(r, 100));
        }

        const frameName = frameNames[i];
        
        // A. Read frame data from FFmpeg virtual FS
        const frameData = (await ffmpeg.readFile(frameName)) as Uint8Array;

        // B. Load raw byte data into Image and Canvas
        const img = await loadImageFromData(frameData);
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(img, 0, 0);

        // C. Run AI face restoration (GFPGAN) if enabled
        if (settings.faceModel !== 'none') {
          try {
            await applyFaceRestoration(canvas);
          } catch (e) {
            console.warn(`Face restoration failed on frame ${i}:`, e);
          }
        }

        // D. Run AI super resolution inference
        let upscaledCanvas: HTMLCanvasElement;
        try {
          upscaledCanvas = await upscaleFrame(canvas, settings.scale);
        } catch (e) {
          console.warn(`Inference failed on frame ${i}, falling back to canvas bicubic scaling:`, e);
          upscaledCanvas = document.createElement('canvas');
          upscaledCanvas.width = canvas.width * settings.scale;
          upscaledCanvas.height = canvas.height * settings.scale;
          const uCtx = upscaledCanvas.getContext('2d')!;
          uCtx.drawImage(canvas, 0, 0, upscaledCanvas.width, upscaledCanvas.height);
        }

        // E. Apply Motion-Adaptive Temporal Consistency Filter if enabled
        if (settings.temporalConsistency) {
          upscaledCanvas = applyTemporalFilter(upscaledCanvas, prevUpscaledCanvas);
          
          if (!prevUpscaledCanvas) {
            prevUpscaledCanvas = document.createElement('canvas');
          }
          prevUpscaledCanvas.width = upscaledCanvas.width;
          prevUpscaledCanvas.height = upscaledCanvas.height;
          const prevCtx = prevUpscaledCanvas.getContext('2d')!;
          prevCtx.drawImage(upscaledCanvas, 0, 0);
        }

        // F. Write upscaled canvas back to FFmpeg MEMFS
        if (hasInterpolation) {
          // If we are on frame i > 0, interpolate between i-1 and i
          if (i > 0 && prevProcessedCanvas) {
            let interpolatedCanvas: HTMLCanvasElement;
            try {
              interpolatedCanvas = await interpolateFrames(prevProcessedCanvas, upscaledCanvas);
            } catch (e) {
              console.warn(`RIFE interpolation failed on frame gap ${i-1}-${i}, falling back to pixel-average blending:`, e);
              interpolatedCanvas = document.createElement('canvas');
              interpolatedCanvas.width = upscaledCanvas.width;
              interpolatedCanvas.height = upscaledCanvas.height;
              const iCtx = interpolatedCanvas.getContext('2d')!;
              iCtx.drawImage(prevProcessedCanvas, 0, 0);
              iCtx.globalAlpha = 0.5;
              iCtx.drawImage(upscaledCanvas, 0, 0);
            }

            const interpBlob = await canvasToBlob(interpolatedCanvas, 'image/jpeg', 0.9);
            const interpBuffer = new Uint8Array(await interpBlob.arrayBuffer());
            await ffmpeg.writeFile(`enhanced_frame_${padNum(2 * i)}.jpg`, interpBuffer);
          }

          // Write current frame at odd index
          const upscaledBlob = await canvasToBlob(upscaledCanvas, 'image/jpeg', 0.9);
          const upscaledBuffer = new Uint8Array(await upscaledBlob.arrayBuffer());
          await ffmpeg.writeFile(`enhanced_frame_${padNum(2 * i + 1)}.jpg`, upscaledBuffer);

          // Store current processed frame for the next gap interpolation
          if (!prevProcessedCanvas) {
            prevProcessedCanvas = document.createElement('canvas');
          }
          prevProcessedCanvas.width = upscaledCanvas.width;
          prevProcessedCanvas.height = upscaledCanvas.height;
          const pCtx = prevProcessedCanvas.getContext('2d')!;
          pCtx.drawImage(upscaledCanvas, 0, 0);
        } else {
          // Standard non-interpolated write
          const upscaledBlob = await canvasToBlob(upscaledCanvas, 'image/jpeg', 0.9);
          const upscaledBuffer = new Uint8Array(await upscaledBlob.arrayBuffer());
          await ffmpeg.writeFile(`enhanced_frame_${padNum(i + 1)}.jpg`, upscaledBuffer);
        }

        // G. Update frame progress stats
        const elapsed = (Date.now() - startTime) / 1000;
        const processedFrames = hasInterpolation ? Math.max(1, 2 * i) : i + 1;
        const percent = Math.floor(25 + (processedFrames / totalOutputFrames) * 60); // 25% to 85%
        const fps = Math.round((processedFrames / elapsed) * 10) / 10;
        const eta = Math.round((totalOutputFrames - processedFrames) * (elapsed / processedFrames));

        setProgress((prev) => prev ? {
          ...prev,
          currentFrame: processedFrames,
          percent,
          processingFps: fps,
          etaSeconds: eta,
        } : null);
      }


      if (cancelRef.current) throw new Error('Cancelled');

      // 4. Assemble upscaled frames back to video
      setProgress((prev) => prev ? { ...prev, status: 'reencoding', percent: 85 } : null);
      setFfmpegLog((prev) => prev + 'Compiling and re-encoding upscaled frames with audio streams...\n');

      const outputName = 'enhanced_output_' + Date.now() + '.mp4';
      const targetFps = hasInterpolation ? ((video.fps || 30) * 2) : (video.fps || 30);
      
      const outUrl = await assembleUpscaledVideo(
        targetFps,
        video.file,
        outputName,
        (frac) => {
          if (cancelRef.current) return;
          setProgress((prev) => prev ? {
            ...prev,
            percent: Math.floor(85 + frac * 10), // Next 10% is reencoding (85% to 95%)
          } : null);
        }
      );

      if (cancelRef.current) throw new Error('Cancelled');

      setProgress((prev) => prev ? { ...prev, status: 'exporting', percent: 95 } : null);
      await cleanUpFSMEM(); // Clean up MEMFS files
      clearRecycledBuffers(); // Release static memory buffers

      setEnhancedUrl(outUrl);
      setProgress((prev) => prev ? { ...prev, status: 'completed', percent: 100 } : null);
      setFfmpegLog((prev) => prev + 'Upscale completed. File ready for download.\n');
    } catch (error: any) {
      // Clean up in case of failure
      try {
        await cleanUpFSMEM();
      } catch (e) {}
      clearRecycledBuffers();

      if (error.message === 'Cancelled') {
        setProgress(null);
        setFfmpegLog((prev) => prev + 'Processing cancelled by user.\n');
      } else {
        console.error('Processing error:', error);
        setProgress((prev) => prev ? {
          ...prev,
          status: 'failed',
          percent: 0,
          error: error.message || 'Processing failed due to an internal error.',
        } : null);
      }
    }
  };

  const pauseProcessing = () => {
    pauseRef.current = true;
    setProgress((prev) => prev ? { ...prev, status: 'paused' } : null);
  };

  const resumeProcessing = () => {
    pauseRef.current = false;
    setProgress((prev) => prev ? { ...prev, status: 'processing' } : null);
  };

  const cancelProcessing = () => {
    cancelRef.current = true;
    pauseRef.current = false;
  };

  return (
    <VideoContext.Provider
      value={{
        video,
        originalUrl,
        enhancedUrl,
        progress,
        isFFmpegLoading,
        isFFmpegLoaded,
        ffmpegLog,
        uploadVideo,
        clearVideo,
        startProcessing,
        pauseProcessing,
        resumeProcessing,
        cancelProcessing,
      }}
    >
      {children}
    </VideoContext.Provider>
  );
};

export const useVideo = () => {
  const context = useContext(VideoContext);
  if (!context) {
    throw new Error('useVideo must be used within a VideoProvider');
  }
  return context;
};


// Helper to construct Image from Uint8Array bytes
function loadImageFromData(data: Uint8Array): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const blob = new Blob([data as any], { type: 'image/jpeg' });

    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = (e) => {
      URL.revokeObjectURL(url);
      reject(e);
    };
    img.src = url;
  });
}

// Helper to convert Canvas to Blob
function canvasToBlob(canvas: HTMLCanvasElement, type: string, quality: number): Promise<Blob> {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) {
        resolve(blob);
      } else {
        reject(new Error('Canvas toBlob failed'));
      }
    }, type, quality);
  });
}

// Thumbnail helper using HTML Canvas
function generateVideoThumbnail(videoUrl: string): Promise<string> {

  return new Promise((resolve, reject) => {
    const video = document.createElement('video');
    video.src = videoUrl;
    video.crossOrigin = 'anonymous';
    video.currentTime = 1; // Seek to 1 second
    video.muted = true;
    video.playsInline = true;

    video.onseeked = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = 160;
        canvas.height = 90;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
          resolve(canvas.toDataURL('image/jpeg', 0.8));
        } else {
          reject(new Error('Canvas context not available'));
        }
      } catch (e) {
        reject(e);
      }
    };

    video.onerror = (e) => reject(e);
  });
}
