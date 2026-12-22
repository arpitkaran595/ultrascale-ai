import type { HardwareInfo, QualityMode } from '../types';

export async function detectHardware(): Promise<HardwareInfo> {
  let cpuModel = 'Unknown CPU';
  let cores = navigator.hardwareConcurrency || 4;
  let memoryGB = (navigator as any).deviceMemory || 8; // Capped at 8 in browsers for privacy

  let gpuModel = 'Software Renderer / Integrated GPU';
  let vramGB = 2; // Default baseline guess
  let webGpuSupported = false;

  // 1. Try to detect WebGPU support and get GPU details
  if (navigator.gpu) {
    try {
      webGpuSupported = true;
      const adapter = await navigator.gpu.requestAdapter();
      if (adapter) {
        // adapter.info contains vendor and architecture, standard in newer browsers
        const info = (adapter as any).info || {};
        const adapterName = info.device || info.description || (adapter as any).name || '';
        const vendorName = info.vendor || '';
        
        if (adapterName) {
          gpuModel = `${vendorName ? vendorName + ' ' : ''}${adapterName}`;
        } else {
          gpuModel = 'WebGPU Compatible Adapter';
        }
        
        // VRAM guess based on WebGPU limits or description
        if (gpuModel.toLowerCase().includes('nvidia') || gpuModel.toLowerCase().includes('rtx')) {
          vramGB = gpuModel.toLowerCase().includes('40') ? 8 : 6;
        } else if (gpuModel.toLowerCase().includes('apple') || gpuModel.toLowerCase().includes('m1') || gpuModel.toLowerCase().includes('m2') || gpuModel.toLowerCase().includes('m3')) {
          vramGB = Math.floor(memoryGB * 0.75); // Unified memory
        } else if (gpuModel.toLowerCase().includes('amd') || gpuModel.toLowerCase().includes('radeon')) {
          vramGB = 4;
        }
      }
    } catch (e) {
      console.warn('WebGPU check failed:', e);
      webGpuSupported = false;
    }
  }

  // 2. Fallback to WebGL if WebGPU is not supported or adapter info is sparse
  if (gpuModel.includes('Software') || gpuModel.includes('Integrated') || !webGpuSupported) {
    try {
      const canvas = document.createElement('canvas');
      const gl = (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')) as WebGLRenderingContext | null;
      if (gl) {
        const debugInfo = gl.getExtension('WEBGL_debug_renderer_info');
        if (debugInfo) {
          const renderer = gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL);
          if (renderer) {
            gpuModel = renderer;
          }
        }
      }
    } catch (e) {
      console.warn('WebGL renderer check failed:', e);
    }

  }

  // Clean up WebGL vendor strings like "ANGLE (Intel, Intel(R) UHD Graphics, Direct3D11 vs_5_0 ps_5_0)"
  gpuModel = gpuModel
    .replace(/^ANGLE \((.*)\)$/, '$1')
    .replace(/(Direct3D11|vs_5_0|ps_5_0|OpenGL|vulkan|metal|ExpressLocal|on Vulkan)/gi, '')
    .trim();

  // Remove trailing commas/brackets
  if (gpuModel.endsWith(',')) gpuModel = gpuModel.slice(0, -1);
  gpuModel = gpuModel.replace(/\s\s+/g, ' ');

  // Standardize cpuModel estimation
  if (navigator.userAgent.includes('Macintosh')) {
    cpuModel = 'Apple Silicon';
  } else if (navigator.userAgent.includes('Windows')) {
    cpuModel = `Intel/AMD x64 (${cores} Cores)`;
  } else {
    cpuModel = `Generic CPU (${cores} Cores)`;
  }

  // Determine suggested quality mode based on hardware capabilities
  let suggestedQuality: QualityMode = 'balanced';
  if (webGpuSupported) {
    if (vramGB >= 8 && cores >= 8) {
      suggestedQuality = 'extreme';
    } else if (vramGB >= 6 || memoryGB >= 16) {
      suggestedQuality = 'professional';
    } else if (vramGB >= 4) {
      suggestedQuality = 'balanced';
    } else {
      suggestedQuality = 'fast';
    }
  } else {
    // No WebGPU -> software/CPU processing fallback -> limit default to fast
    suggestedQuality = 'fast';
  }

  return {
    cpuModel,
    cores,
    memoryGB,
    gpuModel,
    vramGB,
    webGpuSupported,
    suggestedQuality,
  };
}
