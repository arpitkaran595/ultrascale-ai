import React, { createContext, useContext, useState } from 'react';
import type { ReactNode } from 'react';
import type { UpscaleSettings, AppMode } from '../types';


export interface Preset {
  name: string;
  description: string;
  settings: Partial<UpscaleSettings>;
}

export const PRESETS: Preset[] = [
  {
    name: 'YouTube 4K',
    description: 'Optimize for YouTube upload with 4K resolution and Balanced speed.',
    settings: {
      scale: 4,
      quality: 'balanced',
      enhanceModel: 'realesrgan',
      reencodeCodec: 'h264',
    },
  },
  {
    name: 'Instagram Reels',
    description: 'Fast upscaling to 1080p for mobile vertical format.',
    settings: {
      scale: 2,
      quality: 'fast',
      enhanceModel: 'anime4k', // Fast bilinear/bicubic shaders
      reencodeCodec: 'h264',
    },
  },
  {
    name: 'TikTok Quality',
    description: 'Fast enhancement with temporal consistency to reduce noise.',
    settings: {
      scale: 2,
      quality: 'fast',
      enhanceModel: 'realesrgan',
      temporalConsistency: true,
      reencodeCodec: 'h264',
    },
  },
  {
    name: 'Netflix Quality',
    description: 'Maximum resolution enhancement using SwinIR with H265 compression.',
    settings: {
      scale: 4,
      quality: 'extreme',
      enhanceModel: 'swinir',
      reencodeCodec: 'h265',
    },
  },
  {
    name: 'Archive Restoration',
    description: 'Heavy denoising with face restoration for historical footage.',
    settings: {
      scale: 2,
      quality: 'professional',
      denoiseModel: 'scunet',
      faceModel: 'gfpgan',
      enhanceModel: 'bsrgan',
      temporalConsistency: true,
      reencodeCodec: 'h264',
    },
  },
  {
    name: 'Anime & Cartoons',
    description: 'Optimized for lines and flat colors using Anime4K shaders.',
    settings: {
      scale: 4,
      quality: 'balanced',
      enhanceModel: 'anime4k',
      reencodeCodec: 'h264',
    },
  },
  {
    name: 'Gaming Videos',
    description: 'High FPS interpolation with sharp detail recovery.',
    settings: {
      scale: 2,
      quality: 'balanced',
      enhanceModel: 'realesrgan',
      interpolateFps: 60,
      reencodeCodec: 'h264',
    },
  },
  {
    name: 'Talking Head / Podcasts',
    description: 'Focuses on face clarity and speech syncing.',
    settings: {
      scale: 2,
      quality: 'balanced',
      faceModel: 'codeformer',
      reencodeCodec: 'h264',
    },
  },
];

const DEFAULT_SETTINGS: UpscaleSettings = {
  mode: 'simple',
  preset: 'YouTube 4K',
  quality: 'balanced',
  scale: 2,
  denoiseModel: 'none',
  faceModel: 'none',
  enhanceModel: 'realesrgan',
  temporalConsistency: false,
  interpolateFps: 'none',
  reencodeCodec: 'h264',
};

interface SettingsContextType {
  mode: AppMode;
  setMode: (mode: AppMode) => void;
  settings: UpscaleSettings;
  updateSettings: (settings: Partial<UpscaleSettings>) => void;
  presets: Preset[];
  loadPreset: (presetName: string) => void;
}

const SettingsContext = createContext<SettingsContextType | undefined>(undefined);

export const SettingsProvider: React.FC<{ children: ReactNode }> = ({ children }) => {
  const [mode, setModeInternal] = useState<AppMode>(DEFAULT_SETTINGS.mode);
  const [settings, setSettings] = useState<UpscaleSettings>(DEFAULT_SETTINGS);

  const setMode = (newMode: AppMode) => {
    setModeInternal(newMode);
    setSettings((prev) => ({ ...prev, mode: newMode }));
  };

  const updateSettings = (newSettings: Partial<UpscaleSettings>) => {
    setSettings((prev) => ({ ...prev, ...newSettings }));
  };

  const loadPreset = (presetName: string) => {
    const preset = PRESETS.find((p) => p.name === presetName);
    if (preset) {
      setSettings((prev) => ({
        ...prev,
        ...preset.settings,
        preset: presetName,
      }));
    }
  };

  return (
    <SettingsContext.Provider
      value={{
        mode,
        setMode,
        settings,
        updateSettings,
        presets: PRESETS,
        loadPreset,
      }}
    >
      {children}
    </SettingsContext.Provider>
  );
};

export const useSettings = () => {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error('useSettings must be used within a SettingsProvider');
  }
  return context;
};
