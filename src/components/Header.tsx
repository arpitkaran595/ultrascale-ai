import React, { useState } from 'react';
import { Cpu, Settings, Eye, Info, Sparkles } from 'lucide-react';
import { useSettings } from '../context/SettingsContext';
import { useHardware } from '../context/HardwareContext';

export const Header: React.FC = () => {
  const { mode, setMode } = useSettings();
  const { hardware, isDetecting } = useHardware();
  const [showHardwarePanel, setShowHardwarePanel] = useState(false);

  return (
    <header className="sticky top-0 z-40 w-full border-b border-white/8 bg-[#0b0c10]/80 backdrop-blur-md px-6 py-4 flex items-center justify-between">
      {/* Brand Logo */}
      <div className="flex items-center gap-3">
        <div className="relative flex items-center justify-center w-10 h-10 rounded-xl bg-gradient-to-tr from-purple-600 to-blue-500 shadow-lg shadow-purple-900/30">
          <Sparkles className="w-5 h-5 text-white animate-pulse" />
          <div className="absolute -inset-0.5 rounded-xl bg-gradient-to-tr from-purple-600 to-blue-500 blur-sm opacity-50 -z-10" />
        </div>
        <div>
          <h1 className="text-xl font-bold tracking-tight text-white m-0 flex items-center gap-1.5 leading-none">
            UltraScale <span className="bg-gradient-to-r from-purple-400 to-blue-400 bg-clip-text text-transparent">AI</span>
          </h1>
          <span className="text-[10px] text-zinc-500 font-medium tracking-widest uppercase">Local-First Video Upscaler</span>
        </div>
      </div>

      {/* Mode Toggler */}
      <div className="flex items-center gap-1 p-1 bg-zinc-900/80 rounded-xl border border-white/5">
        <button
          onClick={() => setMode('simple')}
          className={`flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-lg transition-all duration-300 ${
            mode === 'simple'
              ? 'bg-purple-600/20 text-purple-300 border border-purple-500/30 shadow-inner'
              : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
          }`}
        >
          <Eye className="w-3.5 h-3.5" />
          Simple Mode
        </button>
        <button
          onClick={() => setMode('advanced')}
          className={`flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium rounded-lg transition-all duration-300 ${
            mode === 'advanced'
              ? 'bg-purple-600/20 text-purple-300 border border-purple-500/30 shadow-inner'
              : 'text-zinc-400 hover:text-zinc-200 border border-transparent'
          }`}
        >
          <Settings className="w-3.5 h-3.5" />
          Advanced Mode
        </button>
      </div>

      {/* Hardware Status Widget */}
      <div className="relative">
        <button
          onClick={() => setShowHardwarePanel(!showHardwarePanel)}
          className={`flex items-center gap-2 px-3.5 py-1.5 rounded-xl border transition-all duration-300 text-xs font-medium ${
            isDetecting
              ? 'bg-zinc-900 border-zinc-800 text-zinc-400 animate-pulse'
              : hardware?.webGpuSupported
              ? 'bg-emerald-950/20 border-emerald-500/30 text-emerald-400 hover:bg-emerald-950/40'
              : 'bg-amber-950/20 border-amber-500/30 text-amber-400 hover:bg-amber-950/40'
          }`}
        >
          <Cpu className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">
            {isDetecting
              ? 'Detecting Hardware...'
              : hardware?.webGpuSupported
              ? 'WebGPU Accelerate Active'
              : 'CPU Mode (WebGPU Disabled)'}
          </span>
          <Info className="w-3 h-3 opacity-60" />
        </button>

        {showHardwarePanel && hardware && (
          <div className="absolute right-0 mt-3 w-80 rounded-2xl glass-panel p-4 shadow-2xl border border-white/10 z-50 animate-in fade-in slide-in-from-top-2 duration-200">
            <h3 className="text-sm font-semibold text-white mb-3 flex items-center gap-2 border-b border-white/5 pb-2">
              <Cpu className="w-4 h-4 text-purple-400" />
              System Diagnostics
            </h3>
            
            <div className="space-y-2.5 text-xs text-zinc-300">
              <div className="flex justify-between">
                <span className="text-zinc-500">GPU Adapter:</span>
                <span className="text-right text-white font-medium max-w-[180px] truncate" title={hardware.gpuModel}>
                  {hardware.gpuModel}
                </span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">Video Memory:</span>
                <span className="text-white font-medium">~{hardware.vramGB} GB VRAM</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">CPU Architecture:</span>
                <span className="text-white font-medium">{hardware.cpuModel}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">CPU Cores:</span>
                <span className="text-white font-medium">{hardware.cores} Cores</span>
              </div>
              <div className="flex justify-between">
                <span className="text-zinc-500">System Memory:</span>
                <span className="text-white font-medium">~{hardware.memoryGB} GB RAM</span>
              </div>
              <div className="flex justify-between items-center border-t border-white/5 pt-2 mt-2">
                <span className="text-zinc-500">AI Acceleration:</span>
                <span className={`px-2 py-0.5 rounded text-[10px] font-bold ${
                  hardware.webGpuSupported
                    ? 'bg-emerald-500/20 text-emerald-300 border border-emerald-500/20'
                    : 'bg-amber-500/20 text-amber-300 border border-amber-500/20'
                }`}>
                  {hardware.webGpuSupported ? 'WEBGPU ENABLED' : 'WEBGL / CPU ONLY'}
                </span>
              </div>
              <div className="bg-purple-950/20 border border-purple-500/20 rounded-lg p-2.5 mt-1 text-[11px] text-purple-300">
                <strong>Recommended Level: </strong>
                <span>
                  {hardware.suggestedQuality.toUpperCase()} Quality pipeline suggested for this hardware layout.
                </span>
              </div>
            </div>
          </div>
        )}
      </div>
    </header>
  );
};
