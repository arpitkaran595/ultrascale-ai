import React, { useState, useRef } from 'react';
import { Upload, Film, AlertCircle } from 'lucide-react';
import { useVideo } from '../context/VideoContext';

const SUPPORTED_EXTENSIONS = [
  'mp4', 'mov', 'avi', 'mkv', 'webm', 'flv', 'wmv', 'm4v', 'ts', 'mpeg', 'gif'
];

export const DropZone: React.FC = () => {
  const { uploadVideo } = useVideo();
  const [isDragActive, setIsDragActive] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const validateAndUpload = async (file: File) => {
    const ext = file.name.split('.').pop()?.toLowerCase();
    if (!ext || !SUPPORTED_EXTENSIONS.includes(ext)) {
      setErrorMessage(`Unsupported format. Please upload one of the following formats: ${SUPPORTED_EXTENSIONS.join(', ').toUpperCase()}`);
      return;
    }

    setErrorMessage(null);
    setIsLoading(true);
    try {
      await uploadVideo(file);
    } catch (e) {
      console.error(e);
      setErrorMessage('Failed to read video metadata. The file might be corrupted.');
    } finally {
      setIsLoading(false);
    }
  };

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === 'dragenter' || e.type === 'dragover') {
      setIsDragActive(true);
    } else if (e.type === 'dragleave') {
      setIsDragActive(false);
    }
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      validateAndUpload(e.dataTransfer.files[0]);
    }
  };

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    e.preventDefault();
    if (e.target.files && e.target.files[0]) {
      validateAndUpload(e.target.files[0]);
    }
  };

  const onButtonClick = () => {
    fileInputRef.current?.click();
  };

  return (
    <div className="flex flex-col items-center justify-center min-h-[500px] w-full max-w-4xl mx-auto px-4">
      <div className="text-center mb-8">
        <h2 className="text-3xl font-extrabold text-white tracking-tight sm:text-4xl mb-3">
          Enhance Your Footage <span className="bg-gradient-to-r from-purple-400 via-pink-400 to-blue-400 bg-clip-text text-transparent">Locally</span>
        </h2>
        <p className="text-zinc-400 text-sm max-w-lg mx-auto leading-relaxed">
          UltraScale AI enhances video quality, sharpens faces, and reduces noise right inside your browser. No uploads. No cloud GPU. 100% private.
        </p>
      </div>

      <div
        onDragEnter={handleDrag}
        onDragOver={handleDrag}
        onDragLeave={handleDrag}
        onDrop={handleDrop}
        onClick={onButtonClick}
        className={`w-full relative group cursor-pointer border-2 border-dashed rounded-3xl p-12 text-center transition-all duration-500 flex flex-col items-center justify-center overflow-hidden min-h-[340px] ${
          isDragActive
            ? 'border-purple-500 bg-purple-950/10 scale-[0.99] shadow-2xl shadow-purple-900/10'
            : errorMessage
            ? 'border-red-500 bg-red-950/5 hover:border-red-400'
            : 'border-zinc-800 bg-zinc-900/30 hover:border-purple-500/50 hover:bg-zinc-900/40 hover:shadow-2xl hover:shadow-purple-950/5'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          className="hidden"
          accept={SUPPORTED_EXTENSIONS.map(ext => `.${ext}`).join(',')}
          onChange={handleChange}
          disabled={isLoading}
        />

        {/* Ambient Gradient Background */}
        <div className="absolute -inset-40 bg-[radial-gradient(circle_at_center,rgba(168,85,247,0.06),transparent_60%)] -z-10 group-hover:scale-110 transition-transform duration-700" />

        {isLoading ? (
          <div className="flex flex-col items-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-purple-600/10 border border-purple-500/30 flex items-center justify-center animate-spin">
              <Film className="w-6 h-6 text-purple-400" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-semibold text-white">Importing Video...</p>
              <p className="text-xs text-zinc-500">Reading container format and extracting specs...</p>
            </div>
          </div>
        ) : (
          <div className="flex flex-col items-center">
            {/* Upload Icon Circle */}
            <div className={`w-16 h-16 rounded-2xl flex items-center justify-center mb-6 transition-all duration-300 border ${
              isDragActive
                ? 'bg-purple-600 border-purple-400 shadow-lg shadow-purple-500/20 text-white'
                : errorMessage
                ? 'bg-red-950/20 border-red-500/30 text-red-400'
                : 'bg-zinc-900 border-zinc-800 text-zinc-400 group-hover:bg-purple-600/10 group-hover:border-purple-500/30 group-hover:text-purple-400'
            }`}>
              <Upload className="w-7 h-7" />
            </div>

            <div className="space-y-2 max-w-md">
              <h3 className="text-base font-semibold text-white group-hover:text-purple-300 transition-colors">
                {isDragActive ? 'Drop your video here' : 'Drag & drop a video file'}
              </h3>
              <p className="text-xs text-zinc-500">
                or <span className="text-purple-400 group-hover:underline font-medium">browse your files</span>. No size or duration limits.
              </p>
            </div>

            {/* Supported Formats badge */}
            <div className="mt-8 flex flex-wrap justify-center gap-1.5 max-w-md">
              {SUPPORTED_EXTENSIONS.slice(0, 5).map((ext) => (
                <span key={ext} className="px-2 py-0.5 rounded-md bg-zinc-950/60 border border-zinc-900 text-[10px] text-zinc-500 uppercase font-semibold">
                  {ext}
                </span>
              ))}
              <span className="px-2 py-0.5 rounded-md bg-zinc-950/60 border border-zinc-900 text-[10px] text-zinc-500 font-semibold">
                +{SUPPORTED_EXTENSIONS.length - 5} MORE
              </span>
            </div>
          </div>
        )}
      </div>

      {errorMessage && (
        <div className="mt-4 flex items-start gap-2 bg-red-950/20 border border-red-500/30 rounded-2xl p-4 text-xs text-red-300 max-w-xl animate-in slide-in-from-bottom-2 duration-300">
          <AlertCircle className="w-4 h-4 text-red-400 shrink-0 mt-0.5" />
          <div>
            <span className="font-semibold block mb-0.5">Import Error</span>
            <span>{errorMessage}</span>
          </div>
        </div>
      )}

      {/* Security note badge */}
      <div className="mt-6 flex items-center gap-2 text-[11px] text-zinc-500">
        <span className="w-1.5 h-1.5 rounded-full bg-emerald-500" />
        <span>Local Processing Sandbox: Files never leave your browser container.</span>
      </div>
    </div>
  );
};
