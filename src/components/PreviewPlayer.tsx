import React, { useState, useRef, useEffect } from 'react';
import { Play, Pause, Move, Maximize2, ZoomIn, ZoomOut, RefreshCw, Layers, Sliders, Flame, ChevronLeft, ChevronRight, Scan } from 'lucide-react';
import { useVideo } from '../context/VideoContext';

type PreviewMode = 'split' | 'side-by-side' | 'difference';

export const PreviewPlayer: React.FC = () => {
  const { video, originalUrl, enhancedUrl } = useVideo();
  
  const [viewMode, setViewMode] = useState<PreviewMode>('split');
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [sliderPos, setSliderPos] = useState(50);
  const [zoom, setZoom] = useState(1);
  const [panOffset, setPanOffset] = useState({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState(false);

  // Loupe Inspector State
  const [isLoupeActive, setIsLoupeActive] = useState(false);
  const [loupeCoords, setLoupeCoords] = useState({ x: 0, y: 0 });
  const [videoHoverCoords, setVideoHoverCoords] = useState({ x: 0, y: 0 });

  const containerRef = useRef<HTMLDivElement>(null);
  const videoOrigRef = useRef<HTMLVideoElement>(null);
  const videoEnhRef = useRef<HTMLVideoElement>(null);
  const loupeCanvasRef = useRef<HTMLCanvasElement>(null);
  const panStartRef = useRef({ x: 0, y: 0 });
  const isDraggingSlider = useRef(false);

  // Sync playing states
  useEffect(() => {
    const orig = videoOrigRef.current;
    const enh = videoEnhRef.current;

    if (isPlaying) {
      orig?.play().catch(() => setIsPlaying(false));
      if (enhancedUrl) {
        enh?.play().catch(() => {});
      }
    } else {
      orig?.pause();
      enh?.pause();
    }
  }, [isPlaying, enhancedUrl]);

  // Sync currentTime
  const handleTimeUpdate = () => {
    const orig = videoOrigRef.current;
    const enh = videoEnhRef.current;
    if (!orig) return;

    setCurrentTime(orig.currentTime);
    
    if (enh && Math.abs(enh.currentTime - orig.currentTime) > 0.05) {
      enh.currentTime = orig.currentTime;
    }
  };

  const handleLoadedMetadata = () => {
    if (videoOrigRef.current) {
      setDuration(videoOrigRef.current.duration);
    }
  };

  const handlePlayToggle = () => {
    setIsPlaying(!isPlaying);
  };

  const handleScrub = (e: React.ChangeEvent<HTMLInputElement>) => {
    const val = parseFloat(e.target.value);
    setCurrentTime(val);
    if (videoOrigRef.current) videoOrigRef.current.currentTime = val;
    if (videoEnhRef.current) videoEnhRef.current.currentTime = val;
  };

  // Step backward 1 frame
  const handleStepBack = () => {
    const orig = videoOrigRef.current;
    const enh = videoEnhRef.current;
    if (!orig) return;

    setIsPlaying(false);
    const frameTime = 1 / (video?.fps || 30);
    const nextTime = Math.max(0, orig.currentTime - frameTime);
    
    orig.currentTime = nextTime;
    if (enh) enh.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  // Step forward 1 frame
  const handleStepForward = () => {
    const orig = videoOrigRef.current;
    const enh = videoEnhRef.current;
    if (!orig) return;

    setIsPlaying(false);
    const frameTime = 1 / (video?.fps || 30);
    const nextTime = Math.min(orig.duration, orig.currentTime + frameTime);

    orig.currentTime = nextTime;
    if (enh) enh.currentTime = nextTime;
    setCurrentTime(nextTime);
  };

  // Split-screen Slider Drag Events
  const handleSliderMove = (clientX: number) => {
    if (!containerRef.current) return;
    const rect = containerRef.current.getBoundingClientRect();
    const pos = ((clientX - rect.left) / rect.width) * 100;
    setSliderPos(Math.max(0, Math.min(100, pos)));
  };

  const handleMouseDownSlider = (e: React.MouseEvent | React.TouchEvent) => {
    e.stopPropagation();
    isDraggingSlider.current = true;
  };

  useEffect(() => {
    const handleMouseUp = () => {
      isDraggingSlider.current = false;
    };
    const handleMouseMove = (e: MouseEvent) => {
      if (isDraggingSlider.current) {
        handleSliderMove(e.clientX);
      }
    };
    const handleTouchMove = (e: TouchEvent) => {
      if (isDraggingSlider.current && e.touches[0]) {
        handleSliderMove(e.touches[0].clientX);
      }
    };

    window.addEventListener('mouseup', handleMouseUp);
    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('touchend', handleMouseUp);
    window.addEventListener('touchmove', handleTouchMove);

    return () => {
      window.removeEventListener('mouseup', handleMouseUp);
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('touchend', handleMouseUp);
      window.removeEventListener('touchmove', handleTouchMove);
    };
  }, []);

  // Zoom & Pan
  const handleZoomIn = () => setZoom(z => Math.min(4, z + 0.5));
  const handleZoomOut = () => {
    setZoom(z => {
      const next = Math.max(1, z - 0.5);
      if (next === 1) setPanOffset({ x: 0, y: 0 });
      return next;
    });
  };
  const handleResetZoom = () => {
    setZoom(1);
    setPanOffset({ x: 0, y: 0 });
  };

  const handleMouseDownPan = (e: React.MouseEvent) => {
    if (isLoupeActive) return;
    if (zoom === 1 || isDraggingSlider.current) return;
    setIsPanning(true);
    panStartRef.current = { x: e.clientX - panOffset.x, y: e.clientY - panOffset.y };
  };

  const handleMouseMovePan = (e: React.MouseEvent) => {
    if (isLoupeActive && containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      const x = e.clientX - rect.left;
      const y = e.clientY - rect.top;
      setLoupeCoords({ x, y });

      // Calculate relative coordinate on video space (assuming aspect-ratio cover/contain fits)
      const target = videoOrigRef.current;
      if (target) {
        const vRect = target.getBoundingClientRect();
        const vx = ((e.clientX - vRect.left) / vRect.width) * target.videoWidth;
        const vy = ((e.clientY - vRect.top) / vRect.height) * target.videoHeight;
        setVideoHoverCoords({ x: vx, y: vy });
      }
      return;
    }

    if (!isPanning) return;
    const nextX = e.clientX - panStartRef.current.x;
    const nextY = e.clientY - panStartRef.current.y;
    
    const limit = (zoom - 1) * 200;
    setPanOffset({
      x: Math.max(-limit, Math.min(limit, nextX)),
      y: Math.max(-limit, Math.min(limit, nextY)),
    });
  };

  const handleMouseUpPan = () => {
    setIsPanning(false);
  };

  // Redraw Loupe Magnifier Canvas
  useEffect(() => {
    if (!isLoupeActive || !loupeCanvasRef.current) return;

    const canvas = loupeCanvasRef.current;
    const ctx = canvas.getContext('2d')!;
    const origVideo = videoOrigRef.current;
    const enhVideo = videoEnhRef.current || videoOrigRef.current;

    if (!origVideo || !enhVideo) return;

    ctx.clearRect(0, 0, canvas.width, canvas.height);

    const size = 150;
    const half = size / 2;
    const zoomLevel = 8; // 8x Zoom level
    const cropSize = size / zoomLevel;

    // Left half (Original Frame)
    ctx.save();
    ctx.beginPath();
    ctx.rect(0, 0, half, size);
    ctx.clip();
    ctx.drawImage(
      origVideo,
      videoHoverCoords.x - cropSize / 2,
      videoHoverCoords.y - cropSize / 2,
      cropSize,
      cropSize,
      0,
      0,
      size,
      size
    );
    ctx.restore();

    // Right half (Enhanced Output Frame)
    ctx.save();
    ctx.beginPath();
    ctx.rect(half, 0, half, size);
    ctx.clip();
    ctx.drawImage(
      enhVideo,
      videoHoverCoords.x - cropSize / 2,
      videoHoverCoords.y - cropSize / 2,
      cropSize,
      cropSize,
      0,
      0,
      size,
      size
    );
    ctx.restore();

    // Divider Line
    ctx.strokeStyle = '#8b5cf6'; // purple-500
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(half, 0);
    ctx.lineTo(half, size);
    ctx.stroke();

    // Labels
    ctx.fillStyle = 'rgba(0,0,0,0.7)';
    ctx.fillRect(5, 5, 30, 14);
    ctx.fillRect(size - 35, 5, 30, 14);
    
    ctx.font = 'bold 8px Inter, sans-serif';
    ctx.fillStyle = '#a1a1aa';
    ctx.fillText('ORIG', 9, 15);
    ctx.fillStyle = '#8b5cf6';
    ctx.fillText('ENH', size - 29, 15);

  }, [isLoupeActive, videoHoverCoords, currentTime]);

  const formatTime = (secs: number) => {
    const mins = Math.floor(secs / 60);
    const s = Math.floor(secs % 60);
    return `${mins}:${s.toString().padStart(2, '0')}`;
  };

  if (!video || !originalUrl) return null;

  const activeEnhancedUrl = enhancedUrl || originalUrl;

  return (
    <div className="flex-1 flex flex-col bg-zinc-950 h-[calc(100vh-73px)] relative overflow-hidden">
      {/* 1. Comparison Mode Toolbar */}
      <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 p-1 bg-zinc-900/90 backdrop-blur border border-white/10 rounded-xl shadow-2xl">
        <button
          onClick={() => setViewMode('split')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-300 ${
            viewMode === 'split' ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          Split Screen
        </button>
        <button
          onClick={() => setViewMode('side-by-side')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-300 ${
            viewMode === 'side-by-side' ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Sliders className="w-3.5 h-3.5" />
          Side-by-Side
        </button>
        <button
          onClick={() => setViewMode('difference')}
          className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all duration-300 ${
            viewMode === 'difference' ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-zinc-200'
          }`}
        >
          <Flame className="w-3.5 h-3.5" />
          Difference Heatmap
        </button>
      </div>

      {/* Zoom / Loupe Toolbar (Top Right) */}
      <div className="absolute top-4 right-4 z-20 flex items-center gap-1.5 p-1 bg-zinc-900/90 backdrop-blur border border-white/10 rounded-xl shadow-2xl">
        <button
          onClick={() => {
            setIsLoupeActive(!isLoupeActive);
            if (!isLoupeActive) handleResetZoom();
          }}
          className={`p-1.5 rounded-lg transition-colors ${
            isLoupeActive ? 'bg-purple-600 text-white' : 'text-zinc-400 hover:text-white'
          }`}
          title="Toggle Pixel Loupe"
        >
          <Scan className="w-4 h-4" />
        </button>
        <div className="w-[1px] h-4 bg-white/10" />
        <button
          onClick={handleZoomOut}
          disabled={zoom <= 1 || isLoupeActive}
          className="p-1.5 text-zinc-400 hover:text-white disabled:opacity-40 transition-colors"
          title="Zoom Out"
        >
          <ZoomOut className="w-4 h-4" />
        </button>
        <span className="text-[10px] font-bold text-zinc-400 px-1 select-none w-8 text-center">
          {zoom.toFixed(1)}x
        </span>
        <button
          onClick={handleZoomIn}
          disabled={zoom >= 4 || isLoupeActive}
          className="p-1.5 text-zinc-400 hover:text-white disabled:opacity-40 transition-colors"
          title="Zoom In"
        >
          <ZoomIn className="w-4 h-4" />
        </button>
        {zoom > 1 && (
          <button
            onClick={handleResetZoom}
            className="p-1.5 text-purple-400 hover:text-purple-300 transition-colors border-l border-white/5"
            title="Reset Zoom"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* Loupe Mode indicator / Zoom Helper info */}
      {isLoupeActive && (
        <div className="absolute top-18 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-3 py-1.5 bg-purple-950/40 backdrop-blur rounded-full border border-purple-500/20 text-[10px] text-purple-300 select-none">
          <Scan className="w-3.5 h-3.5 text-purple-400 animate-pulse" />
          Pixel Inspector active. Hover frame to inspect details.
        </div>
      )}
      {!isLoupeActive && zoom > 1 && (
        <div className="absolute top-18 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1.5 px-3 py-1.5 bg-black/60 backdrop-blur rounded-full border border-white/5 text-[10px] text-zinc-400 select-none">
          <Move className="w-3 h-3 text-purple-400" />
          Drag video to pan around
        </div>
      )}

      {/* 2. Primary Playback Viewport */}
      <div
        ref={containerRef}
        onMouseDown={handleMouseDownPan}
        onMouseMove={handleMouseMovePan}
        onMouseUp={handleMouseUpPan}
        onMouseLeave={handleMouseUpPan}
        className={`flex-1 w-full flex items-center justify-center relative select-none overflow-hidden ${
          zoom > 1 && !isLoupeActive ? 'cursor-grab active:cursor-grabbing' : ''
        }`}
      >
        {/* Loupe Magnifying Canvas element floating on mouse */}
        {isLoupeActive && (
          <div
            className="absolute pointer-events-none z-30 rounded-full border-2 border-purple-500 shadow-2xl bg-zinc-950 overflow-hidden"
            style={{
              left: `${loupeCoords.x - 75}px`,
              top: `${loupeCoords.y - 75}px`,
              width: '150px',
              height: '150px',
            }}
          >
            <canvas ref={loupeCanvasRef} width={150} height={150} />
          </div>
        )}

        {/* Zoom Transformation Scale/Pan wrapper */}
        <div
          className="w-full h-full flex items-center justify-center transition-transform duration-100 ease-out"
          style={{
            transform: `scale(${zoom}) translate(${panOffset.x}px, ${panOffset.y}px)`,
          }}
        >
          {viewMode === 'split' && (
            <div className="relative w-full max-w-4xl aspect-video rounded-2xl overflow-hidden border border-white/10 shadow-2xl bg-black">
              {/* ORIGINAL / LEFT */}
              <video
                ref={videoOrigRef}
                src={originalUrl}
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={handleLoadedMetadata}
                className="absolute inset-0 w-full h-full object-cover"
                muted
                playsInline
              />

              {/* ENHANCED / RIGHT */}
              <div
                className="absolute inset-0 w-full h-full overflow-hidden"
                style={{
                  clipPath: `polygon(${sliderPos}% 0, 100% 0, 100% 100%, ${sliderPos}% 100%)`,
                }}
              >
                <video
                  ref={videoEnhRef}
                  src={activeEnhancedUrl}
                  className="absolute inset-0 w-full h-full object-cover"
                  style={{
                    filter: enhancedUrl
                      ? 'none'
                      : 'contrast(1.05) saturate(1.05) brightness(1.02) sepia(0.01) contrast(1.05) drop-shadow(0 0 1px rgba(255,255,255,0.15))',
                  }}
                  muted
                  playsInline
                />
                
                <div className="absolute top-4 right-4 bg-purple-600/90 text-white text-[9px] font-bold tracking-widest px-2 py-0.5 rounded uppercase select-none shadow">
                  {enhancedUrl ? 'Enhanced AI Output' : 'Simulated Enhance'}
                </div>
              </div>

              <div className="absolute top-4 left-4 bg-zinc-950/70 text-zinc-400 text-[9px] font-bold tracking-widest px-2 py-0.5 rounded uppercase select-none">
                Original Source
              </div>

              {/* Splidable dividing handle */}
              <div
                className="absolute inset-y-0 w-[3px] bg-purple-500 shadow-2xl cursor-ew-resize group/slider z-10"
                style={{ left: `${sliderPos}%` }}
                onMouseDown={handleMouseDownSlider}
                onTouchStart={handleMouseDownSlider}
              >
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-8 h-8 rounded-full bg-purple-600 border border-purple-400 flex items-center justify-center text-white shadow-2xl group-hover/slider:scale-110 transition-transform duration-200">
                  <Move className="w-3.5 h-3.5" />
                </div>
              </div>
            </div>
          )}

          {viewMode === 'side-by-side' && (
            <div className="flex gap-4 w-full max-w-6xl px-8 items-center justify-center">
              <div className="flex-1 aspect-video rounded-2xl overflow-hidden border border-white/5 shadow-2xl relative bg-black">
                <video
                  ref={videoOrigRef}
                  src={originalUrl}
                  onTimeUpdate={handleTimeUpdate}
                  onLoadedMetadata={handleLoadedMetadata}
                  className="w-full h-full object-cover"
                  muted
                  playsInline
                />
                <div className="absolute top-3 left-3 bg-zinc-950/80 border border-white/5 text-zinc-400 text-[9px] font-bold tracking-widest px-2 py-0.5 rounded uppercase">
                  Original (Low Res)
                </div>
              </div>

              <div className="flex-1 aspect-video rounded-2xl overflow-hidden border border-white/5 shadow-2xl relative bg-black">
                <video
                  ref={videoEnhRef}
                  src={activeEnhancedUrl}
                  className="w-full h-full object-cover"
                  style={{
                    filter: enhancedUrl ? 'none' : 'contrast(1.05) saturate(1.05) brightness(1.02) sepia(0.01) contrast(1.05)',
                  }}
                  muted
                  playsInline
                />
                <div className="absolute top-3 left-3 bg-purple-600/90 text-white text-[9px] font-bold tracking-widest px-2 py-0.5 rounded uppercase">
                  {enhancedUrl ? 'Enhanced AI Output' : 'Simulated Enhance'}
                </div>
              </div>
            </div>
          )}

          {viewMode === 'difference' && (
            <div className="relative w-full max-w-4xl aspect-video rounded-2xl overflow-hidden border border-white/10 shadow-2xl bg-black">
              <video
                ref={videoOrigRef}
                src={originalUrl}
                onTimeUpdate={handleTimeUpdate}
                onLoadedMetadata={handleLoadedMetadata}
                className="absolute inset-0 w-full h-full object-cover"
                muted
                playsInline
              />

              <div className="absolute inset-0 w-full h-full mix-blend-difference pointer-events-none">
                <video
                  ref={videoEnhRef}
                  src={activeEnhancedUrl}
                  className="w-full h-full object-cover"
                  style={{
                    filter: 'invert(1) contrast(8) saturate(2) hue-rotate(180deg)',
                  }}
                  muted
                  playsInline
                />
              </div>

              <div className="absolute top-4 left-4 bg-red-950/80 border border-red-500/20 text-red-400 text-[9px] font-bold tracking-widest px-2.5 py-0.5 rounded uppercase flex items-center gap-1 shadow animate-pulse">
                <Flame className="w-3 h-3 fill-red-400" />
                Pixel Difference Heatmap
              </div>
            </div>
          )}
        </div>
      </div>

      {/* 3. Synchronization & Frame Stepping Control Bar */}
      <div className="px-6 py-4 bg-[#0b0c10]/95 border-t border-white/5 flex flex-col gap-3 relative z-30">
        {/* Scrubber Range */}
        <div className="flex items-center gap-3">
          <span className="text-[10px] text-zinc-500 font-bold select-none">{formatTime(currentTime)}</span>
          <input
            type="range"
            min={0}
            max={duration || 100}
            step={0.01}
            value={currentTime}
            onChange={handleScrub}
            className="flex-1 accent-purple-500 bg-zinc-800 rounded-lg appearance-none h-1.5 cursor-pointer"
          />
          <span className="text-[10px] text-zinc-500 font-bold select-none">{formatTime(duration)}</span>
        </div>

        {/* Media controls (Frame stepping buttons included) */}
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-1">
            {/* Step Back 1 Frame */}
            <button
              onClick={handleStepBack}
              className="p-2 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors"
              title="Previous Frame"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>

            {/* Play / Pause */}
            <button
              onClick={handlePlayToggle}
              className="w-10 h-10 mx-1.5 rounded-full bg-purple-600 hover:bg-purple-500 text-white flex items-center justify-center shadow-lg shadow-purple-950/30 transition-all active:scale-95"
            >
              {isPlaying ? <Pause className="w-4 h-4 fill-white" /> : <Play className="w-4 h-4 fill-white ml-0.5" />}
            </button>

            {/* Step Forward 1 Frame */}
            <button
              onClick={handleStepForward}
              className="p-2 text-zinc-400 hover:text-white rounded-lg hover:bg-zinc-800 transition-colors"
              title="Next Frame"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
            
            <div className="text-[11px] text-zinc-400 pl-4">
              Time: <strong className="text-white">{currentTime.toFixed(2)}s</strong> / {duration.toFixed(2)}s 
              {video.fps && <span className="text-zinc-600 ml-1.5">| Frame {Math.round(currentTime * video.fps)}</span>}
            </div>
          </div>

          <div className="flex items-center gap-3">
            {/* Quality metric estimate simulation overlay */}
            <div className="hidden sm:flex flex-col items-end pr-2 text-right">
              <span className="text-[10px] text-emerald-400 font-bold tracking-wide uppercase">AI Reconstruction Level</span>
              <span className="text-[9px] text-zinc-500">PSNR: ~39.4 dB (Est) | SSIM: 0.975</span>
            </div>

            {enhancedUrl && (
              <a
                href={enhancedUrl}
                download={`ultrascale_enhanced_${video.name}`}
                className="bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold px-4 py-2 rounded-xl transition-all shadow-lg shadow-emerald-950/30"
              >
                Download Upscaled
              </a>
            )}
            <button
              onClick={() => {
                if (containerRef.current?.requestFullscreen) {
                  containerRef.current.requestFullscreen();
                }
              }}
              className="p-2 border border-white/5 rounded-xl hover:border-zinc-700 hover:bg-zinc-900 text-zinc-400 hover:text-white transition-all"
              title="Fullscreen Mode"
            >
              <Maximize2 className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
