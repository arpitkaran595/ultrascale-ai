import React, { useState } from 'react';
import { Loader2, Terminal, AlertTriangle, CheckCircle, Clock, Zap } from 'lucide-react';
import { useVideo } from '../context/VideoContext';
import { useSettings } from '../context/SettingsContext';

export const ProgressBar: React.FC = () => {
  const { progress, ffmpegLog } = useVideo();
  const { settings } = useSettings();
  const [showConsole, setShowConsole] = useState(false);
  const [copied, setCopied] = useState(false);

  const handleCopyLogs = () => {
    navigator.clipboard.writeText(ffmpegLog || '');
    setCopied(true);
    setTimeout(() => setCopied(false), 2000);
  };

  if (!progress) return null;

  const getStatusTitle = () => {
    switch (progress.status) {
      case 'analyzing':
        return 'Analyzing source file container...';
      case 'processing':
        return 'Upscaling video frames...';
      case 'reencoding':
        return 'Re-encoding enhanced video...';
      case 'exporting':
        return 'Packaging output streams...';
      case 'completed':
        return 'Enhancement completed successfully!';
      case 'failed':
        return 'Upscale failed';
      case 'paused':
        return 'Processing paused';
      default:
        return 'Initializing pipeline...';
    }
  };

  const getStatusColor = () => {
    if (progress.status === 'failed') return 'text-red-400 bg-red-950/20 border-red-500/20';
    if (progress.status === 'completed') return 'text-emerald-400 bg-emerald-950/20 border-emerald-500/20';
    if (progress.status === 'paused') return 'text-amber-400 bg-amber-950/20 border-amber-500/20';
    return 'text-purple-400 bg-purple-950/20 border-purple-500/20';
  };

  const formatETA = (seconds: number) => {
    if (seconds <= 0) return 'estimating...';
    const m = Math.floor(seconds / 60);
    const s = Math.floor(seconds % 60);
    return `${m}m ${s}s`;
  };

  return (
    <div className="absolute inset-0 bg-black/90 backdrop-blur-md flex items-center justify-center z-50 p-6">
      <div className="w-full max-w-xl glass-panel border border-white/10 rounded-3xl p-6 md:p-8 flex flex-col space-y-6 shadow-2xl relative overflow-hidden">
        {/* Glow backdrop */}
        <div className="absolute -top-40 -left-40 w-80 h-80 bg-purple-500/5 rounded-full blur-3xl -z-10" />

        {/* Header indicator */}
        <div className="flex items-center justify-between border-b border-white/5 pb-4">
          <div className="flex items-center gap-3">
            {['analyzing', 'processing', 'reencoding', 'exporting'].includes(progress.status) ? (
              <Loader2 className="w-5 h-5 text-purple-400 animate-spin" />
            ) : progress.status === 'completed' ? (
              <CheckCircle className="w-5 h-5 text-emerald-400" />
            ) : progress.status === 'failed' ? (
              <AlertTriangle className="w-5 h-5 text-red-400" />
            ) : (
              <Clock className="w-5 h-5 text-amber-400" />
            )}
            <div>
              <span className="text-[10px] text-zinc-500 font-bold uppercase tracking-wider block">AI Enhancement Engine</span>
              <h3 className="text-sm font-semibold text-white mt-0.5">{getStatusTitle()}</h3>
            </div>
          </div>
          
          <span className={`px-2.5 py-1 rounded-lg text-[10px] font-bold border uppercase ${getStatusColor()}`}>
            {progress.status}
          </span>
        </div>

        {/* Progress Bar */}
        <div className="space-y-2">
          <div className="flex justify-between text-xs font-bold text-zinc-400 select-none">
            <span>Overall Progress</span>
            <span className="text-purple-400 font-mono">{progress.percent}%</span>
          </div>
          <div className="w-full h-3 bg-zinc-950 border border-white/5 rounded-full overflow-hidden p-0.5 shadow-inner">
            <div
              className="h-full bg-gradient-to-r from-purple-600 via-purple-500 to-blue-500 rounded-full transition-all duration-300 shadow-lg shadow-purple-500/25"
              style={{ width: `${progress.percent}%` }}
            />
          </div>
        </div>

        {/* Stats grid during processing */}
        {['processing', 'reencoding', 'exporting', 'paused'].includes(progress.status) && (
          <div className="grid grid-cols-2 gap-3 text-xs">
            <div className="bg-zinc-900/40 border border-white/5 rounded-2xl p-3 flex items-center gap-3">
              <Zap className="w-4 h-4 text-purple-400 shrink-0" />
              <div>
                <span className="text-zinc-500 block">Processing Speed</span>
                <span className="text-white font-bold font-mono">
                  {progress.processingFps > 0 ? `${progress.processingFps} FPS` : 'starting...'}
                </span>
              </div>
            </div>
            
            <div className="bg-zinc-900/40 border border-white/5 rounded-2xl p-3 flex items-center gap-3">
              <Clock className="w-4 h-4 text-purple-400 shrink-0" />
              <div>
                <span className="text-zinc-500 block">Time Remaining (ETA)</span>
                <span className="text-white font-bold font-mono">
                  {progress.status === 'paused' ? 'paused' : formatETA(progress.etaSeconds)}
                </span>
              </div>
            </div>

            <div className="col-span-2 bg-zinc-900/20 border border-white/5 rounded-2xl p-3 text-center">
              <span className="text-zinc-500 block mb-1">Processed Frames</span>
              <span className="text-white font-bold font-mono">
                Frame {progress.currentFrame} / {progress.totalFrames}
              </span>
              <span className="text-[10px] text-zinc-600 block mt-0.5">
                Pipeline: {settings.scale}x Upscale • {settings.enhanceModel.toUpperCase()} • Codec: {settings.reencodeCodec.toUpperCase()}
              </span>
            </div>
          </div>
        )}

        {/* Error panel */}
        {progress.status === 'failed' && progress.error && (
          <div className="p-4 bg-red-950/20 border border-red-500/20 rounded-2xl text-xs text-red-300 flex gap-2">
            <AlertTriangle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
            <div>
              <span className="font-semibold block mb-0.5">Error Log</span>
              <p>{progress.error}</p>
            </div>
          </div>
        )}

        {/* FFmpeg Logs Console */}
        <div className="border-t border-white/5 pt-4">
          <button
            onClick={() => setShowConsole(!showConsole)}
            className="flex items-center gap-2 text-xs font-semibold text-zinc-400 hover:text-zinc-200 transition-colors mx-auto"
          >
            <Terminal className="w-4 h-4" />
            {showConsole ? 'Hide System Console' : 'Show System Console (Logs)'}
          </button>

          {showConsole && (
            <div className="mt-3 relative">
              <button
                onClick={handleCopyLogs}
                className="absolute top-2.5 right-2.5 px-2.5 py-1 bg-zinc-900 border border-white/10 rounded-lg text-[9px] font-bold text-zinc-400 hover:text-white transition-all shadow-md active:scale-95 cursor-pointer"
              >
                {copied ? 'Copied!' : 'Copy Logs'}
              </button>
              <div className="bg-black border border-white/5 rounded-2xl p-4 pr-18 h-48 overflow-y-auto font-mono text-[10px] text-zinc-400 leading-relaxed text-left">
                <pre className="whitespace-pre-wrap">{ffmpegLog || 'Waiting for system logs...'}</pre>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
