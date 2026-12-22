export type QualityClass = 'low' | 'medium' | 'high' | 'unknown';

export interface VideoFile {
  id: string;
  file: File;
  name: string;
  size: number;
  type: string;
  url: string;
  width?: number;
  height?: number;
  duration?: number;
  fps?: number;
  bitrate?: number;
  compressionEstimate?: 'low' | 'medium' | 'high';
  noiseEstimate?: 'low' | 'medium' | 'high';
  faceCountEstimate?: number;
  qualityClass?: QualityClass;
  thumbnailUrl?: string;
}

export type AppMode = 'simple' | 'advanced';

export type QualityMode = 'fast' | 'balanced' | 'professional' | 'extreme' | 'custom';

export type DenoiseModel = 'none' | 'fastdvdnet' | 'scunet';
export type FaceModel = 'none' | 'gfpgan' | 'codeformer';
export type EnhanceModel = 'realesrgan' | 'swinir' | 'bsrgan' | 'anime4k';
export type InterpolateFps = 'none' | 24 | 30 | 60 | 120;
export type VideoCodec = 'h264' | 'h265' | 'av1';

export interface UpscaleSettings {
  mode: AppMode;
  preset: string;
  quality: QualityMode;
  scale: number;
  customWidth?: number;
  customHeight?: number;
  denoiseModel: DenoiseModel;
  faceModel: FaceModel;
  enhanceModel: EnhanceModel;
  temporalConsistency: boolean;
  interpolateFps: InterpolateFps;
  reencodeCodec: VideoCodec;
}

export interface HardwareInfo {
  cpuModel: string;
  cores: number;
  memoryGB: number;
  gpuModel: string;
  vramGB: number;
  webGpuSupported: boolean;
  suggestedQuality: QualityMode;
}

export type ProcessingStatus =
  | 'idle'
  | 'analyzing'
  | 'processing'
  | 'reencoding'
  | 'exporting'
  | 'completed'
  | 'failed'
  | 'paused';

export interface ProcessingProgress {
  status: ProcessingStatus;
  currentFrame: number;
  totalFrames: number;
  percent: number;
  processingFps: number;
  etaSeconds: number;
  currentSegment: number;
  totalSegments: number;
  error?: string;
}
