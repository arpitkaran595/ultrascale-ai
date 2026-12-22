import React from 'react';
import { Video, Play, Pause, X, Sliders, CheckCircle2, ShieldAlert } from 'lucide-react';
import { useVideo } from '../context/VideoContext';
import { useSettings } from '../context/SettingsContext';
import type { DenoiseModel, FaceModel, EnhanceModel, InterpolateFps, VideoCodec, QualityMode } from '../types';


export const Sidebar: React.FC = () => {
  const { video, progress, startProcessing, pauseProcessing, resumeProcessing, cancelProcessing, clearVideo } = useVideo();
  const { mode, settings, updateSettings, presets, loadPreset } = useSettings();

  if (!video) return null;

  const isProcessing = !!(progress && ['analyzing', 'processing', 'reencoding', 'exporting', 'paused'].includes(progress.status));
  const isPaused = !!(progress && progress.status === 'paused');


  const formatBytes = (bytes: number): string => {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  };

  const formatDuration = (seconds?: number): string => {
    if (!seconds) return '00:00';
    const mins = Math.floor(seconds / 60);
    const secs = Math.floor(seconds % 60);
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const handleStart = () => {
    if (isProcessing) {
      if (isPaused) {
        resumeProcessing();
      } else {
        pauseProcessing();
      }
    } else {
      startProcessing();
    }
  };

  return (
    <aside className="w-full lg:w-96 border-l lg:border-l border-t lg:border-t-0 border-white/8 bg-[#0b0c10]/40 backdrop-blur-lg flex flex-col h-[calc(100vh-73px)] shrink-0 overflow-y-auto">
      {/* 1. Video Meta Info Header */}
      <div className="p-5 border-b border-white/5 bg-zinc-950/20">
        <div className="flex items-start justify-between mb-4">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-lg bg-purple-500/10 border border-purple-500/20 flex items-center justify-center text-purple-400">
              <Video className="w-4 h-4" />
            </div>
            <div>
              <h4 className="text-xs font-semibold text-zinc-500 uppercase tracking-wider leading-none">Selected Source</h4>
              <p className="text-sm font-semibold text-white truncate max-w-[200px] mt-1" title={video.name}>
                {video.name}
              </p>
            </div>
          </div>
          <button
            onClick={clearVideo}
            disabled={isProcessing}
            className="p-1 rounded-lg border border-white/5 hover:border-red-500/30 hover:bg-red-500/10 text-zinc-400 hover:text-red-400 transition-colors disabled:opacity-50"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Video metadata grid */}
        <div className="grid grid-cols-2 gap-2 text-xs">
          <div className="bg-zinc-900/50 border border-white/5 rounded-xl p-2.5">
            <span className="text-zinc-500 block">Resolution</span>
            <span className="text-white font-medium">{video.width}x{video.height}</span>
          </div>
          <div className="bg-zinc-900/50 border border-white/5 rounded-xl p-2.5">
            <span className="text-zinc-500 block">Duration</span>
            <span className="text-white font-medium">{formatDuration(video.duration)}</span>
          </div>
          <div className="bg-zinc-900/50 border border-white/5 rounded-xl p-2.5">
            <span className="text-zinc-500 block">File Size</span>
            <span className="text-white font-medium">{formatBytes(video.size)}</span>
          </div>
          <div className="bg-zinc-900/50 border border-white/5 rounded-xl p-2.5">
            <span className="text-zinc-500 block">Frame Rate</span>
            <span className="text-white font-medium">{video.fps ? `${video.fps} FPS` : 'Detecting...'}</span>
          </div>
        </div>

        {/* Smart Quality Analysis Indicator */}
        {video.qualityClass && (
          <div className="mt-3 p-3 rounded-xl bg-purple-950/20 border border-purple-500/20 flex gap-2.5 items-start text-xs text-purple-300">
            <CheckCircle2 className="w-4 h-4 text-purple-400 shrink-0 mt-0.5 animate-pulse" />
            <div className="space-y-1">
              <span className="font-bold uppercase tracking-wider text-[10px] text-purple-400">Smart Quality Analysis</span>
              <p className="leading-tight">
                Classified as <strong className="text-white">{video.qualityClass.toUpperCase()}</strong> resolution.
                {video.compressionEstimate === 'high' && ' High compression artifacts detected. Auto-applying SCUNet denoise.'}
                {video.faceCountEstimate ? ` Detected approximate ${video.faceCountEstimate} face objects. Auto-enabling GFPGAN.` : ''}
              </p>
            </div>
          </div>
        )}
      </div>

      {/* 2. Configure Panels */}
      <div className="flex-1 p-5 space-y-6">
        {mode === 'simple' ? (
          /* SIMPLE MODE CONFIGURATION */
          <div className="space-y-4">
            <h3 className="text-sm font-semibold text-white flex items-center gap-2">
              <Sliders className="w-4 h-4 text-purple-400" />
              Auto Enhancement Presets
            </h3>
            <p className="text-xs text-zinc-400 leading-relaxed">
              Select a preset designed for your distribution channel. We will automatically configure the pipeline.
            </p>

            <div className="space-y-2 max-h-[300px] overflow-y-auto pr-1">
              {presets.slice(0, 5).map((preset) => (
                <button
                  key={preset.name}
                  onClick={() => loadPreset(preset.name)}
                  disabled={isProcessing}
                  className={`w-full text-left p-3.5 rounded-2xl border transition-all duration-300 ${
                    settings.preset === preset.name
                      ? 'bg-purple-950/30 border-purple-500/40 text-purple-300 shadow-md shadow-purple-900/10'
                      : 'bg-zinc-900/40 border-white/5 text-zinc-300 hover:bg-zinc-900/70 hover:border-zinc-800'
                  }`}
                >
                  <span className="font-semibold block text-xs mb-1">{preset.name}</span>
                  <span className="text-[11px] text-zinc-500 block leading-tight">{preset.description}</span>
                </button>
              ))}
            </div>

            <div className="space-y-2 border-t border-white/5 pt-4">
              <span className="text-xs font-semibold text-zinc-400 block">Scale Multiplier</span>
              <div className="grid grid-cols-3 gap-1.5 bg-zinc-900/50 border border-white/5 p-1 rounded-xl">
                {[2, 4, 8].map((s) => (
                  <button
                    key={s}
                    onClick={() => updateSettings({ scale: s })}
                    disabled={isProcessing}
                    className={`py-1.5 rounded-lg text-xs font-bold transition-all duration-300 ${
                      settings.scale === s
                        ? 'bg-purple-600 text-white shadow-md shadow-purple-900/20'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            </div>
          </div>
        ) : (
          /* ADVANCED MODE CONFIGURATION */
          <div className="space-y-5">
            {/* Presets dropdown */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider block">Target Preset</label>
              <select
                value={settings.preset}
                disabled={isProcessing}
                onChange={(e) => loadPreset(e.target.value)}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500 transition-colors"
              >
                {presets.map((p) => (
                  <option key={p.name} value={p.name}>{p.name}</option>
                ))}
              </select>
            </div>

            {/* Scale Multiplier */}
            <div className="space-y-2">
              <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider block">Scale Resolution</label>
              <div className="grid grid-cols-5 gap-1 bg-zinc-900/50 border border-white/5 p-1 rounded-xl">
                {[1, 2, 4, 8, 16].map((s) => (
                  <button
                    key={s}
                    onClick={() => updateSettings({ scale: s })}
                    disabled={isProcessing}
                    className={`py-1 text-xs font-bold rounded-lg transition-all duration-300 ${
                      settings.scale === s
                        ? 'bg-purple-600 text-white shadow'
                        : 'text-zinc-400 hover:text-zinc-200'
                    }`}
                  >
                    {s}x
                  </button>
                ))}
              </div>
            </div>

            {/* Quality Mode */}
            <div className="space-y-1.5">
              <label className="text-xs font-bold text-zinc-400 uppercase tracking-wider block">Precision Quality Mode</label>
              <select
                value={settings.quality}
                disabled={isProcessing}
                onChange={(e) => updateSettings({ quality: e.target.value as QualityMode })}
                className="w-full bg-zinc-900 border border-white/10 rounded-xl px-3 py-2 text-xs text-white focus:outline-none focus:border-purple-500 transition-colors"
              >
                <option value="fast">Fast (Lower VRAM, High Speed)</option>
                <option value="balanced">Balanced (Recommended)</option>
                <option value="professional">Professional (High detail recovery)</option>
                <option value="extreme">Extreme (Maximum VRAM usage)</option>
              </select>
            </div>

            {/* Pipeline Models Selector */}
            <div className="border-t border-white/5 pt-4 space-y-4">
              <h4 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-purple-400" />
                Pipeline Models
              </h4>

              {/* Denoise */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-400 font-medium">1. Denoise & Artifact Cleanup</span>
                </div>
                <select
                  value={settings.denoiseModel}
                  disabled={isProcessing}
                  onChange={(e) => updateSettings({ denoiseModel: e.target.value as DenoiseModel })}
                  className="w-full bg-zinc-900 border border-white/5 rounded-lg px-2.5 py-1.5 text-xs text-zinc-300"
                >
                  <option value="none">None (Bypass)</option>
                  <option value="fastdvdnet">FastDVDnet (Temporal Denoise)</option>
                  <option value="scunet">SCUNet (Heavy Artifact Cleanup)</option>
                </select>
              </div>

              {/* Face Restoration */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-400 font-medium">2. Face Restoration</span>
                </div>
                <select
                  value={settings.faceModel}
                  disabled={isProcessing}
                  onChange={(e) => updateSettings({ faceModel: e.target.value as FaceModel })}
                  className="w-full bg-zinc-900 border border-white/5 rounded-lg px-2.5 py-1.5 text-xs text-zinc-300"
                >
                  <option value="none">None (Bypass)</option>
                  <option value="gfpgan">GFPGAN v1.4 (Clean Faces)</option>
                  <option value="codeformer">CodeFormer (Natural Details)</option>
                </select>
              </div>

              {/* Resolution Enhancer */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-400 font-medium">3. Super Resolution Enhancer</span>
                </div>
                <select
                  value={settings.enhanceModel}
                  disabled={isProcessing}
                  onChange={(e) => updateSettings({ enhanceModel: e.target.value as EnhanceModel })}
                  className="w-full bg-zinc-900 border border-white/5 rounded-lg px-2.5 py-1.5 text-xs text-zinc-300"
                >
                  <option value="realesrgan">RealESRGAN (General Enhancer)</option>
                  <option value="swinir">SwinIR (Extreme Details)</option>
                  <option value="bsrgan">BSRGAN (Blind Restoration)</option>
                  <option value="anime4k">Anime4K Shaders (High-Speed Anime)</option>
                </select>
              </div>

              {/* RIFE FPS Interpolator */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-400 font-medium">4. Motion Interpolation (FPS)</span>
                </div>
                <select
                  value={settings.interpolateFps}
                  disabled={isProcessing}
                  onChange={(e) => updateSettings({ interpolateFps: e.target.value === 'none' ? 'none' : parseInt(e.target.value, 10) as InterpolateFps })}
                  className="w-full bg-zinc-900 border border-white/5 rounded-lg px-2.5 py-1.5 text-xs text-zinc-300"
                >
                  <option value="none">Bypass (Keep original FPS)</option>
                  <option value="24">Target 24 FPS (Cinematic)</option>
                  <option value="30">Target 30 FPS</option>
                  <option value="60">Target 60 FPS (Butter Smooth)</option>
                  <option value="120">Target 120 FPS</option>
                </select>
              </div>

              {/* Codec */}
              <div className="space-y-1">
                <div className="flex justify-between text-xs">
                  <span className="text-zinc-400 font-medium">5. Export Codec</span>
                </div>
                <select
                  value={settings.reencodeCodec}
                  disabled={isProcessing}
                  onChange={(e) => updateSettings({ reencodeCodec: e.target.value as VideoCodec })}
                  className="w-full bg-zinc-900 border border-white/5 rounded-lg px-2.5 py-1.5 text-xs text-zinc-300"
                >
                  <option value="h264">H264 (Max Compatibility)</option>
                  <option value="h265">H265 (High Efficiency)</option>
                  <option value="av1">AV1 (Next-Gen Compression)</option>
                </select>
              </div>

              {/* Temporal Consistency checkbox */}
              <div className="flex items-center gap-2.5 pt-1">
                <input
                  id="temporal"
                  type="checkbox"
                  checked={settings.temporalConsistency}
                  disabled={isProcessing}
                  onChange={(e) => updateSettings({ temporalConsistency: e.target.checked })}
                  className="rounded border-zinc-800 text-purple-600 focus:ring-purple-500/20 bg-zinc-950 w-4 h-4"
                />
                <label htmlFor="temporal" className="text-xs text-zinc-400 select-none cursor-pointer">
                  Temporal Consistency (Anti-Flickering filter)
                </label>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* 3. Action Button and Progress Dashboard */}
      <div className="p-5 border-t border-white/8 bg-zinc-950/40 space-y-4">
        {isProcessing && progress && (
          <button
            onClick={cancelProcessing}
            className="w-full border border-red-500/20 hover:border-red-500/40 hover:bg-red-500/10 text-red-400 font-semibold py-2.5 px-4 rounded-xl text-xs transition-all duration-300 flex items-center justify-center gap-2"
          >
            Cancel Upscaling
          </button>
        )}

        <button
          onClick={handleStart}
          className={`w-full font-bold py-3.5 px-4 rounded-2xl text-sm transition-all duration-500 flex items-center justify-center gap-2.5 relative group overflow-hidden ${
            isProcessing && !isPaused
              ? 'bg-amber-600 hover:bg-amber-500 text-white shadow-lg shadow-amber-900/20 shadow-inner'
              : 'bg-gradient-to-r from-purple-600 to-blue-500 hover:from-purple-500 hover:to-blue-400 text-white shadow-xl shadow-purple-950/20 hover:shadow-purple-900/30'
          }`}
        >
          {isProcessing && !isPaused ? (
            <>
              <Pause className="w-4 h-4" />
              Pause Process
            </>
          ) : (
            <>
              <Play className="w-4 h-4 fill-white" />
              {isPaused ? 'Resume Processing' : 'Start Enhancing Video'}
            </>
          )}
          
          {/* Subtle button glare anim */}
          <div className="absolute -inset-y-0 -left-full w-1/2 bg-gradient-to-r from-transparent via-white/10 to-transparent skew-x-12 group-hover:animate-gradient-x" />
        </button>

        <div className="flex items-center gap-1.5 justify-center text-[10px] text-zinc-500">
          <ShieldAlert className="w-3.5 h-3.5" />
          <span>Local processing speeds depend on your GPU limits.</span>
        </div>
      </div>
    </aside>
  );
};
