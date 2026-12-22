import React from 'react';
import { Header } from './components/Header';
import { DropZone } from './components/DropZone';
import { PreviewPlayer } from './components/PreviewPlayer';
import { Sidebar } from './components/Sidebar';
import { ProgressBar } from './components/ProgressBar';
import { useVideo } from './context/VideoContext';
import { Sparkles } from 'lucide-react';

const App: React.FC = () => {
  const { video, isFFmpegLoading } = useVideo();

  return (
    <div className="min-h-screen flex flex-col bg-[#0b0c10] text-[#e2e8f0] relative select-none">
      {/* Dynamic Background Gradients */}
      <div className="absolute top-0 left-1/4 w-[500px] h-[500px] bg-purple-900/10 rounded-full blur-[120px] pointer-events-none -z-10 animate-pulse-slow" />
      <div className="absolute bottom-0 right-1/4 w-[500px] h-[500px] bg-blue-900/10 rounded-full blur-[120px] pointer-events-none -z-10 animate-pulse-slow" />

      {/* Header Banner */}
      <Header />

      {/* Main Workspace */}
      <main className="flex-1 flex flex-col lg:flex-row relative">
        {isFFmpegLoading && !video ? (
          <div className="flex-1 flex flex-col items-center justify-center space-y-4">
            <div className="relative flex items-center justify-center">
              <div className="w-12 h-12 rounded-full border-t-2 border-r-2 border-purple-500 animate-spin" />
              <Sparkles className="w-4 h-4 text-purple-400 absolute animate-pulse" />
            </div>
            <div className="text-center space-y-1">
              <h3 className="text-sm font-semibold text-white">Booting Upscale Engine</h3>
              <p className="text-xs text-zinc-500">Compiling local WASM kernels and binding execution runtimes...</p>
            </div>
          </div>
        ) : !video ? (
          <div className="flex-1 flex items-center justify-center p-6">
            <DropZone />
          </div>
        ) : (
          <div className="flex-1 flex flex-col lg:flex-row">
            {/* Player preview section */}
            <PreviewPlayer />

            {/* Config Sidebar section */}
            <Sidebar />
          </div>
        )}
      </main>

      {/* Fullscreen processing dashboard overlay */}
      <ProgressBar />
    </div>
  );
};

export default App;
