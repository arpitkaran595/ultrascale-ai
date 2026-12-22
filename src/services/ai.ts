import * as ort from 'onnxruntime-web';

// Initialize environment
ort.env.wasm.wasmPaths = '/';

// OPTIMIZATION 1: Multi-threaded WASM parameters config dynamically aligned to hardware
ort.env.wasm.numThreads = Math.min(4, navigator.hardwareConcurrency || 4);

// Clear old cache on load to ensure no poisoned downloads from Hugging Face are used
try {
  if (typeof window !== 'undefined' && window.caches) {
    window.caches.delete('ultrascale-ai-models').then((deleted) => {
      if (deleted) console.log('Successfully cleared browser cache to purge old corrupted files.');
    });
  }
} catch (e) {
  console.warn('Failed to clear cache:', e);
}

let srSession: ort.InferenceSession | null = null;
let faceSession: ort.InferenceSession | null = null;
let rifeSession: ort.InferenceSession | null = null;

let faceFinderCascade: Uint8Array | null = null;
let picoClassifyRegion: any = null;

// OPTIMIZATION 2: Memory recycled static buffer allocation
let recycledFloatBuffer: Float32Array | null = null;
let recycledBufferLength = 0;

let recycledFloatBufferA: Float32Array | null = null;
let recycledFloatBufferB: Float32Array | null = null;
let recycledBufferLengthAB = 0;

export function clearRecycledBuffers(): void {
  recycledFloatBuffer = null;
  recycledBufferLength = 0;
  recycledFloatBufferA = null;
  recycledFloatBufferB = null;
  recycledBufferLengthAB = 0;
  console.log('Recycled AI Float32 pixel memory buffers successfully cleared.');
}

const MODEL_URLS: { [key: string]: string } = {
  'realesrgan': 'https://huggingface.co/Xenova/realesrgan-x2-plus/resolve/main/onnx/model_quantized.onnx',
  'gfpgan': 'https://huggingface.co/Xenova/gfpgan/resolve/main/onnx/model.onnx',
  'facefinder': 'https://raw.githubusercontent.com/nenadmarkus/pico/c2e81f9d23cc11d1a612fd21e4f9de0921a5d0d9/rnt/cascades/facefinder',
  'rife': 'https://huggingface.co/Xenova/rife/resolve/main/onnx/model.onnx',
};

export async function isModelCached(modelName: string): Promise<boolean> {
  const url = MODEL_URLS[modelName];
  if (!url) return false;
  try {
    const cache = await caches.open('ultrascale-ai-models');
    const response = await cache.match(url);
    return !!response;
  } catch (e) {
    return false;
  }
}

/**
 * Runs a warmup inference pass using dummy zero-valued tensors to compile GPU WebGPU pipelines.
 */
async function warmupSession(session: ort.InferenceSession, modelName: string): Promise<void> {
  try {
    console.log(`Running WebGPU pipeline warmup compile for: ${modelName}...`);
    const inputNames = session.inputNames;
    const dims = (session as any).inputs?.[0]?.dims || [];
    
    // Fallbacks for dynamic shapes
    const h = dims[2] === -1 || !dims[2] ? 256 : dims[2];
    const w = dims[3] === -1 || !dims[3] ? 256 : dims[3];
    const isNHWC = dims[3] === 3 || (dims.length === 3 && dims[2] === 3);

    if (modelName === 'rife') {
      const shape = [1, 3, h, w];
      const floatA = new Float32Array(3 * h * w);
      const floatB = new Float32Array(3 * h * w);
      const tensorA = new ort.Tensor('float32', floatA, shape);
      const tensorB = new ort.Tensor('float32', floatB, shape);
      const feeds = {
        [inputNames[0]]: tensorA,
        [inputNames[1]]: tensorB,
      };
      await session.run(feeds);
    } else {
      const shape = isNHWC ? [1, h, w, 3] : [1, 3, h, w];
      const floatData = new Float32Array(3 * h * w);
      const tensor = new ort.Tensor('float32', floatData, shape);
      const feeds = { [inputNames[0]]: tensor };
      await session.run(feeds);
    }
    console.log(`WebGPU shader pipeline warmed up for ${modelName}.`);
  } catch (e) {
    console.warn(`Warmup pass failed for ${modelName} (pipeline execution continues):`, e);
  }
}

async function createSessionWithTimeout(
  modelBuffer: ArrayBuffer,
  options: ort.InferenceSession.SessionOptions,
  timeoutMs: number
): Promise<ort.InferenceSession> {
  let timeoutId: any;
  const timeoutPromise = new Promise<never>((_, reject) => {
    timeoutId = setTimeout(() => {
      reject(new Error('ONNX Session creation timed out'));
    }, timeoutMs);
  });
  try {
    const session = await Promise.race([
      ort.InferenceSession.create(modelBuffer, options),
      timeoutPromise
    ]);
    clearTimeout(timeoutId);
    return session;
  } catch (err) {
    clearTimeout(timeoutId);
    throw err;
  }
}

export async function downloadAndLoadModel(
  modelName: string,
  onProgress: (percent: number) => void
): Promise<boolean> {
  if (modelName === 'realesrgan' && srSession) return true;
  if (modelName === 'gfpgan' && faceSession && faceFinderCascade) return true;
  if (modelName === 'rife' && rifeSession) return true;

  const url = MODEL_URLS[modelName];
  if (!url) {
    console.error(`Unknown model name: ${modelName}`);
    return false;
  }

  try {
    let modelBuffer: ArrayBuffer | null = null;
    const localPath = `/models/${modelName === 'realesrgan' ? 'realesrgan_quantized.onnx' : modelName === 'facefinder' ? 'facefinder' : modelName + '.onnx'}`;

    // 1. Try to fetch from local directory first (local-first design)
    console.log(`Attempting to load ${modelName} locally from ${localPath}...`);
    try {
      const localResponse = await fetch(localPath);
      if (localResponse.ok) {
        const contentLength = localResponse.headers.get('content-length');
        const totalBytes = contentLength ? parseInt(contentLength, 10) : 0;
        
        const reader = localResponse.body?.getReader();
        if (reader) {
          let receivedBytes = 0;
          const chunks: Uint8Array[] = [];
          
          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              receivedBytes += value.length;
              if (totalBytes > 0) {
                onProgress(Math.floor((receivedBytes / totalBytes) * 100));
              }
            }
          }

          const fullBuffer = new Uint8Array(receivedBytes);
          let offset = 0;
          for (const chunk of chunks) {
            fullBuffer.set(chunk, offset);
            offset += chunk.length;
          }
          
          // Verify it's a valid ONNX/binary file (Magic byte checking)
          if (fullBuffer.length > 100 && (fullBuffer[0] === 0x08 || modelName === 'facefinder')) {
            modelBuffer = fullBuffer.buffer;
            console.log(`Successfully loaded and validated ${modelName} from local server.`);
          } else {
            console.warn(`Local file ${localPath} was found but is invalid or empty.`);
          }
        }
      }
    } catch (localError) {
      console.log(`Failed to fetch ${modelName} locally, will try cache/CDN:`, localError);
    }

    // 2. Fall back to cache or remote Hugging Face if local load was unsuccessful
    if (!modelBuffer) {
      const cache = await caches.open('ultrascale-ai-models');
      const cachedResponse = await cache.match(url);

      if (cachedResponse) {
        const tempBuffer = await cachedResponse.arrayBuffer();
        const checkBytes = new Uint8Array(tempBuffer);
        if (checkBytes.length > 100 && (checkBytes[0] === 0x08 || modelName === 'facefinder')) {
          modelBuffer = tempBuffer;
          onProgress(100);
          console.log(`Successfully loaded and validated ${modelName} from browser cache.`);
        } else {
          console.warn(`Browser cached response for ${modelName} was poisoned or invalid. Deleting.`);
          await cache.delete(url);
        }
      }

      if (!modelBuffer) {
        console.log(`Downloading ${modelName} from remote endpoint: ${url}`);
        const response = await fetch(url);
        if (!response.ok) throw new Error(`Network response error: ${response.statusText}`);

        const contentLength = response.headers.get('content-length');
        const totalBytes = contentLength ? parseInt(contentLength, 10) : 0;
        const reader = response.body?.getReader();
        if (!reader) throw new Error('ReadableStream body not available');

        let receivedBytes = 0;
        const chunks: Uint8Array[] = [];

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;
          if (value) {
            chunks.push(value);
            receivedBytes += value.length;
            if (totalBytes > 0) {
              onProgress(Math.floor((receivedBytes / totalBytes) * 100));
            }
          }
        }

        const fullBuffer = new Uint8Array(receivedBytes);
        let offset = 0;
        for (const chunk of chunks) {
          fullBuffer.set(chunk, offset);
          offset += chunk.length;
        }

        if (fullBuffer.length > 100 && (fullBuffer[0] === 0x08 || modelName === 'facefinder')) {
          modelBuffer = fullBuffer.buffer;
          // Cache the valid model
          try {
            await cache.put(url, new Response(modelBuffer.slice(0)));
          } catch (cacheError) {
            console.warn('Failed to cache model:', cacheError);
          }
        } else {
          throw new Error('Downloaded model is corrupted or contains an error message (not a valid ONNX binary).');
        }
      }
    }

    if (!modelBuffer) throw new Error('Model buffer is empty or could not be loaded.');

    // 3. Special handling for Facefinder cascade
    if (modelName === 'facefinder') {
      faceFinderCascade = new Uint8Array(modelBuffer);
      picoClassifyRegion = picoInstantiate(faceFinderCascade);
      return true;
    }

    // 4. Initialize ORT sessions
    let session: ort.InferenceSession;
    try {
      session = await createSessionWithTimeout(modelBuffer, {
        executionProviders: ['webgpu'],
      }, 5000);
      if (modelName === 'realesrgan') srSession = session;
      if (modelName === 'gfpgan') faceSession = session;
      if (modelName === 'rife') rifeSession = session;
      console.log(`ONNX Session for ${modelName} initialized with WebGPU`);
    } catch (e) {
      console.warn(`WebGPU EP failed or timed out for ${modelName}, falling back to pure WASM:`, e);
      session = await ort.InferenceSession.create(modelBuffer, {
        executionProviders: ['wasm'],
      });
      if (modelName === 'realesrgan') srSession = session;
      if (modelName === 'gfpgan') faceSession = session;
      if (modelName === 'rife') rifeSession = session;
      console.log(`ONNX Session for ${modelName} initialized with pure WASM`);
    }

    // OPTIMIZATION 3: Warmup session compile immediately
    await warmupSession(session, modelName);

    // If we loaded GFPGAN, also download/load the facefinder cascade file if not done
    if (modelName === 'gfpgan' && !faceFinderCascade) {
      await downloadAndLoadModel('facefinder', () => {});
    }

    return true;
  } catch (error) {
    console.error(`Failed to download or load model ${modelName}:`, error);
    return false;
  }
}

export async function upscaleFrame(
  canvas: HTMLCanvasElement,
  scale: number
): Promise<HTMLCanvasElement> {
  if (!srSession) {
    throw new Error('ONNX super resolution session not initialized');
  }

  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas 2D context unavailable');

  const imgData = ctx.getImageData(0, 0, width, height);
  const pixels = imgData.data;

  const inputDims = (srSession as any).inputs?.[0]?.dims || [];
  const isNHWC = inputDims[3] === 3 || (inputDims.length === 3 && inputDims[2] === 3);

  // OPTIMIZATION 4: Recycle global static Float32 buffers
  const requiredLength = width * height * 3;
  if (!recycledFloatBuffer || recycledBufferLength < requiredLength) {
    recycledFloatBuffer = new Float32Array(requiredLength);
    recycledBufferLength = requiredLength;
  }
  const floatData = recycledFloatBuffer.subarray(0, requiredLength);

  if (isNHWC) {
    let idx = 0;
    for (let i = 0; i < pixels.length; i += 4) {
      floatData[idx++] = pixels[i] / 255.0;
      floatData[idx++] = pixels[i + 1] / 255.0;
      floatData[idx++] = pixels[i + 2] / 255.0;
    }
  } else {
    let rOffset = 0;
    let gOffset = width * height;
    let bOffset = width * height * 2;
    for (let i = 0; i < pixels.length; i += 4) {
      floatData[rOffset++] = pixels[i] / 255.0;
      floatData[gOffset++] = pixels[i + 1] / 255.0;
      floatData[bOffset++] = pixels[i + 2] / 255.0;
    }
  }

  const inputTensor = new ort.Tensor(
    'float32',
    floatData,
    isNHWC ? [1, height, width, 3] : [1, 3, height, width]
  );

  const feeds = { [srSession.inputNames[0]]: inputTensor };
  const results = await srSession.run(feeds);
  const outputTensor = results[srSession.outputNames[0]];

  const outWidth = width * scale;
  const outHeight = height * scale;
  const outData = outputTensor.data as Float32Array;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = outWidth;
  outCanvas.height = outHeight;
  const outCtx = outCanvas.getContext('2d')!;
  const outImgData = outCtx.createImageData(outWidth, outHeight);
  const outPixels = outImgData.data;

  if (isNHWC) {
    let idx = 0;
    let outIdx = 0;
    for (let i = 0; i < outWidth * outHeight; i++) {
      const r = Math.round(outData[idx++] * 255);
      const g = Math.round(outData[idx++] * 255);
      const b = Math.round(outData[idx++] * 255);

      outPixels[outIdx++] = Math.max(0, Math.min(255, r));
      outPixels[outIdx++] = Math.max(0, Math.min(255, g));
      outPixels[outIdx++] = Math.max(0, Math.min(255, b));
      outPixels[outIdx++] = 255;
    }
  } else {
    let rOffsetOut = 0;
    let gOffsetOut = outWidth * outHeight;
    let bOffsetOut = outWidth * outHeight * 2;
    let outIdx = 0;
    for (let i = 0; i < outWidth * outHeight; i++) {
      const r = Math.round(outData[rOffsetOut++] * 255);
      const g = Math.round(outData[gOffsetOut++] * 255);
      const b = Math.round(outData[bOffsetOut++] * 255);

      outPixels[outIdx++] = Math.max(0, Math.min(255, r));
      outPixels[outIdx++] = Math.max(0, Math.min(255, g));
      outPixels[outIdx++] = Math.max(0, Math.min(255, b));
      outPixels[outIdx++] = 255;
    }
  }

  outCtx.putImageData(outImgData, 0, 0);
  return outCanvas;
}

/**
 * Runs GFPGAN face restoration on a cropped face canvas (resizes to 512x512)
 */
export async function restoreFace(
  faceCanvas: HTMLCanvasElement
): Promise<HTMLCanvasElement> {
  if (!faceSession) {
    throw new Error('GFPGAN inference session not initialized');
  }

  const inputSize = 512;
  const inputCanvas = document.createElement('canvas');
  inputCanvas.width = inputSize;
  inputCanvas.height = inputSize;
  const iCtx = inputCanvas.getContext('2d')!;
  iCtx.drawImage(faceCanvas, 0, 0, inputSize, inputSize);

  const imgData = iCtx.getImageData(0, 0, inputSize, inputSize);
  const pixels = imgData.data;

  // Preprocess: GFPGAN expects a normalized NCHW Float32 tensor [1, 3, 512, 512] in range [-1.0, 1.0].
  // Recycle global static Float32 buffers for face crop sizing
  const requiredLength = inputSize * inputSize * 3;
  if (!recycledFloatBuffer || recycledBufferLength < requiredLength) {
    recycledFloatBuffer = new Float32Array(requiredLength);
    recycledBufferLength = requiredLength;
  }
  const floatData = recycledFloatBuffer.subarray(0, requiredLength);

  let rOffset = 0;
  let gOffset = inputSize * inputSize;
  let bOffset = inputSize * inputSize * 2;
  
  for (let i = 0; i < pixels.length; i += 4) {
    floatData[rOffset++] = (pixels[i] / 127.5) - 1.0;
    floatData[gOffset++] = (pixels[i + 1] / 127.5) - 1.0;
    floatData[bOffset++] = (pixels[i + 2] / 127.5) - 1.0;
  }

  const inputTensor = new ort.Tensor('float32', floatData, [1, 3, inputSize, inputSize]);

  const feeds = { [faceSession.inputNames[0]]: inputTensor };
  const results = await faceSession.run(feeds);
  const outputTensor = results[faceSession.outputNames[0]];

  const outData = outputTensor.data as Float32Array;

  const outCanvas = document.createElement('canvas');
  outCanvas.width = inputSize;
  outCanvas.height = inputSize;
  const outCtx = outCanvas.getContext('2d')!;
  const outImgData = outCtx.createImageData(inputSize, inputSize);
  const outPixels = outImgData.data;

  let rOffsetOut = 0;
  let gOffsetOut = inputSize * inputSize;
  let bOffsetOut = inputSize * inputSize * 2;
  let outIdx = 0;
  
  for (let i = 0; i < inputSize * inputSize; i++) {
    const r = Math.round((outData[rOffsetOut++] + 1.0) * 127.5);
    const g = Math.round((outData[gOffsetOut++] + 1.0) * 127.5);
    const b = Math.round((outData[bOffsetOut++] + 1.0) * 127.5);

    outPixels[outIdx++] = Math.max(0, Math.min(255, r));
    outPixels[outIdx++] = Math.max(0, Math.min(255, g));
    outPixels[outIdx++] = Math.max(0, Math.min(255, b));
    outPixels[outIdx++] = 255;
  }

  outCtx.putImageData(outImgData, 0, 0);
  return outCanvas;
}

/**
 * Detects faces on a frame canvas, enhances them, and pastes them back with radial edge feathering.
 */
export async function applyFaceRestoration(
  canvas: HTMLCanvasElement
): Promise<HTMLCanvasElement> {
  if (!picoClassifyRegion || !faceSession) {
    console.warn('Face enhancement assets not fully initialized, skipping...');
    return canvas;
  }

  const width = canvas.width;
  const height = canvas.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return canvas;

  const imgData = ctx.getImageData(0, 0, width, height);
  const pixels = imgData.data;
  
  const faces = picoDetectFaces(new Uint8Array(pixels.buffer), width, height, picoClassifyRegion);

  if (faces.length === 0) {
    const minDim = Math.min(width, height);
    const cropSize = Math.round(minDim * 0.4);
    faces.push({
      x: Math.round((width - cropSize) / 2),
      y: Math.round((height - cropSize) / 2.5),
      w: cropSize,
      h: cropSize,
    });
  }

  for (const face of faces) {
    const { x, y, w, h } = face;

    if (w < 20 || h < 20 || x < 0 || y < 0 || x + w > width || y + h > height) continue;

    const faceCanvas = document.createElement('canvas');
    faceCanvas.width = w;
    faceCanvas.height = h;
    const fCtx = faceCanvas.getContext('2d')!;
    fCtx.drawImage(canvas, x, y, w, h, 0, 0, w, h);

    let restoredFaceCanvas: HTMLCanvasElement;
    try {
      restoredFaceCanvas = await restoreFace(faceCanvas);
    } catch (e) {
      console.warn('Face inference failed, skipping this face:', e);
      continue;
    }

    const blendCanvas = document.createElement('canvas');
    blendCanvas.width = w;
    blendCanvas.height = h;
    const bCtx = blendCanvas.getContext('2d')!;
    
    bCtx.drawImage(restoredFaceCanvas, 0, 0, w, h);

    const maskCanvas = document.createElement('canvas');
    maskCanvas.width = w;
    maskCanvas.height = h;
    const mCtx = maskCanvas.getContext('2d')!;

    const grad = mCtx.createRadialGradient(
      w / 2, h / 2, w * 0.22,
      w / 2, h / 2, w * 0.50
    );
    grad.addColorStop(0, 'rgba(0,0,0,1)');
    grad.addColorStop(0.8, 'rgba(0,0,0,0.85)');
    grad.addColorStop(1, 'rgba(0,0,0,0)');

    mCtx.fillStyle = grad;
    mCtx.fillRect(0, 0, w, h);

    bCtx.globalCompositeOperation = 'destination-in';
    bCtx.drawImage(maskCanvas, 0, 0);

    ctx.drawImage(blendCanvas, x, y);
  }

  return canvas;
}

/* Pico.js Classifier Core */
function picoInstantiate(bytes: Uint8Array) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let offset = 0;
  
  const tdepth = view.getInt32(offset, true); offset += 4;
  const nstages = view.getInt32(offset, true); offset += 4;
  offset += 4; // Skip scale stages

  const stages: any[] = [];
  
  for (let i = 0; i < nstages; i++) {
    const ntrees = view.getInt32(offset, true); offset += 4;
    const thresh = view.getFloat32(offset, true); offset += 4;
    const trees: any[] = [];
    
    for (let j = 0; j < ntrees; j++) {
      const numNodes = Math.pow(2, tdepth) - 1;
      const predictionOffset = Math.pow(2, tdepth);
      const idxs: number[] = [];
      const codes: number[] = [];
      
      for (let k = 0; k < numNodes; k++) {
        idxs.push(view.getInt32(offset, true)); offset += 4;
        codes.push(view.getInt32(offset, true)); offset += 4;
      }
      
      const preds: number[] = [];
      for (let k = 0; k < predictionOffset; k++) {
        preds.push(view.getFloat32(offset, true)); offset += 4;
      }
      
      trees.push({ idxs, codes, preds });
    }
    
    stages.push({ trees, thresh });
  }

  return function(r: number, c: number, s: number, pixels: Uint8Array, ldim: number) {
    let rIdx = r * 256;
    let cIdx = c * 256;
    let sIdx = s * 256;
    
    const numNodes = Math.pow(2, tdepth) - 1;
    
    for (let i = 0; i < stages.length; i++) {
      const stage = stages[i];
      let stageSum = 0;
      
      for (let j = 0; j < stage.trees.length; j++) {
        const tree = stage.trees[j];
        let idx = 0;
        
        for (let k = 0; k < tdepth; k++) {
          const code = tree.codes[idx];
          
          const dr = ((code & 0xFF000000) >> 24) * sIdx;
          const dc = ((code & 0x00FF0000) >> 16) * sIdx;
          const val1 = pixels[Math.floor((rIdx + dr) / 256) * ldim + Math.floor((cIdx + dc) / 256)];
          
          const dr2 = ((code & 0x0000FF00) >> 8) * sIdx;
          const dc2 = (code & 0x000000FF) * sIdx;
          const val2 = pixels[Math.floor((rIdx + dr2) / 256) * ldim + Math.floor((cIdx + dc2) / 256)];
          
          if (val1 < val2) {
            idx = 2 * idx + 1;
          } else {
            idx = 2 * idx + 2;
          }
        }
        
        stageSum += tree.preds[idx - numNodes];
      }
      
      if (stageSum < stage.thresh) {
        return -1.0;
      }
    }
    
    return 15.0;
  };
}

function picoDetectFaces(
  pixels: Uint8Array,
  width: number,
  height: number,
  classifyRegion: any
): Array<{ x: number; y: number; w: number; h: number }> {
  const grayData = new Uint8Array(width * height);
  
  let gIdx = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    grayData[gIdx++] = Math.round((pixels[i] * 299 + pixels[i + 1] * 587 + pixels[i + 2] * 114) / 1000);
  }

  const detections: any[] = [];
  const minsize = Math.min(width, height) * 0.16;
  const maxsize = Math.min(width, height) * 0.8;
  const shiftfactor = 0.1;
  const scalefactor = 1.15;

  for (let s = minsize; s <= maxsize; s *= scalefactor) {
    const step = Math.max(2, Math.floor(s * shiftfactor));
    for (let r = Math.floor(s / 2); r < height - Math.floor(s / 2); r += step) {
      for (let c = Math.floor(s / 2); c < width - Math.floor(s / 2); c += step) {
        const q = classifyRegion(r, c, s, grayData, width);
        if (q > 12.0) {
          detections.push([r, c, s, q]);
        }
      }
    }
  }

  const clustered = picoClusterDetections(detections, 0.2);
  
  return clustered.map((d: any) => {
    const r = d[0];
    const c = d[1];
    const s = d[2];
    
    return {
      x: Math.round(c - s / 2),
      y: Math.round(r - s / 2),
      w: Math.round(s),
      h: Math.round(s),
    };
  });
}

function picoClusterDetections(dets: any[], iouThresh: number): any[] {
  dets.sort((a, b) => b[3] - a[3]);
  const assignments = new Array(dets.length).fill(-1);
  const clusters: any[] = [];
  
  for (let i = 0; i < dets.length; i++) {
    if (assignments[i] !== -1) continue;
    
    const a = dets[i];
    clusters.push(a);
    assignments[i] = clusters.length - 1;
    
    for (let j = i + 1; j < dets.length; j++) {
      if (assignments[j] !== -1) continue;
      
      const b = dets[j];
      
      const r1 = a[0], c1 = a[1], s1 = a[2];
      const r2 = b[0], c2 = b[1], s2 = b[2];
      
      const dist = Math.sqrt((r1 - r2) ** 2 + (c1 - c2) ** 2);
      const overlap = (s1 + s2) / 2 - dist;
      
      if (overlap > 0) {
        const area1 = s1 * s1;
        const area2 = s2 * s2;
        const intersect = overlap * overlap;
        const iou = intersect / (area1 + area2 - intersect);
        
        if (iou > iouThresh) {
          assignments[j] = clusters.length - 1;
        }
      }
    }
  }
  return clusters;
}

/**
 * Applies a motion-adaptive temporal filter to reduce high-frequency flicker
 */
export function applyTemporalFilter(
  currentCanvas: HTMLCanvasElement,
  prevCanvas: HTMLCanvasElement | null,
  motionThreshold: number = 30,
  maxBlendStrength: number = 0.45
): HTMLCanvasElement {
  if (!prevCanvas) return currentCanvas;

  const w = currentCanvas.width;
  const h = currentCanvas.height;
  const currCtx = currentCanvas.getContext('2d')!;
  const prevCtx = prevCanvas.getContext('2d')!;

  const currImg = currCtx.getImageData(0, 0, w, h);
  const prevImg = prevCtx.getImageData(0, 0, w, h);

  const currData = currImg.data;
  const prevData = prevImg.data;

  for (let i = 0; i < currData.length; i += 4) {
    const rDiff = Math.abs(currData[i] - prevData[i]);
    const gDiff = Math.abs(currData[i + 1] - prevData[i + 1]);
    const bDiff = Math.abs(currData[i + 2] - prevData[i + 2]);
    const diff = (rDiff + gDiff + bDiff) / 3;

    if (diff < motionThreshold) {
      const factor = maxBlendStrength * (1 - diff / motionThreshold);
      currData[i] = Math.round(currData[i] * (1 - factor) + prevData[i] * factor);
      currData[i + 1] = Math.round(currData[i + 1] * (1 - factor) + prevData[i + 1] * factor);
      currData[i + 2] = Math.round(currData[i + 2] * (1 - factor) + prevData[i + 2] * factor);
    }
  }

  currCtx.putImageData(currImg, 0, 0);
  return currentCanvas;
}

/**
 * Runs RIFE motion interpolation on two consecutive canvases, returning a middle frame
 */
export async function interpolateFrames(
  canvasA: HTMLCanvasElement,
  canvasB: HTMLCanvasElement
): Promise<HTMLCanvasElement> {
  if (!rifeSession) {
    throw new Error('RIFE session not initialized');
  }

  const w = canvasA.width;
  const h = canvasA.height;

  const ctxA = canvasA.getContext('2d')!;
  const ctxB = canvasB.getContext('2d')!;

  const imgDataA = ctxA.getImageData(0, 0, w, h);
  const imgDataB = ctxB.getImageData(0, 0, w, h);

  const pixelsA = imgDataA.data;
  const pixelsB = imgDataB.data;

  // OPTIMIZATION 5: Recycle global static Float32 double buffers for RIFE input
  const requiredLength = w * h * 3;
  if (!recycledFloatBufferA || !recycledFloatBufferB || recycledBufferLengthAB < requiredLength) {
    recycledFloatBufferA = new Float32Array(requiredLength);
    recycledFloatBufferB = new Float32Array(requiredLength);
    recycledBufferLengthAB = requiredLength;
  }
  const floatDataA = recycledFloatBufferA.subarray(0, requiredLength);
  const floatDataB = recycledFloatBufferB.subarray(0, requiredLength);

  let r = 0, g = w * h, b = w * h * 2;
  for (let i = 0; i < pixelsA.length; i += 4) {
    floatDataA[r] = pixelsA[i] / 255.0;
    floatDataA[g] = pixelsA[i + 1] / 255.0;
    floatDataA[b] = pixelsA[i + 2] / 255.0;

    floatDataB[r] = pixelsB[i] / 255.0;
    floatDataB[g] = pixelsB[i + 1] / 255.0;
    floatDataB[b] = pixelsB[i + 2] / 255.0;

    r++; g++; b++;
  }

  const tensorA = new ort.Tensor('float32', floatDataA, [1, 3, h, w]);
  const tensorB = new ort.Tensor('float32', floatDataB, [1, 3, h, w]);

  const inputNames = rifeSession.inputNames;
  const feeds = {
    [inputNames[0]]: tensorA,
    [inputNames[1]]: tensorB,
  };

  const results = await rifeSession.run(feeds);
  const outputTensor = results[rifeSession.outputNames[0]];

  const outData = outputTensor.data as Float32Array;
  const outCanvas = document.createElement('canvas');
  outCanvas.width = w;
  outCanvas.height = h;
  const outCtx = outCanvas.getContext('2d')!;
  const outImgData = outCtx.createImageData(w, h);
  const outPixels = outImgData.data;

  let rOut = 0, gOut = w * h, bOut = w * h * 2;
  let idx = 0;
  for (let i = 0; i < w * h; i++) {
    const valR = Math.round(outData[rOut++] * 255);
    const valG = Math.round(outData[gOut++] * 255);
    const valB = Math.round(outData[bOut++] * 255);

    outPixels[idx++] = Math.max(0, Math.min(255, valR));
    outPixels[idx++] = Math.max(0, Math.min(255, valG));
    outPixels[idx++] = Math.max(0, Math.min(255, valB));
    outPixels[idx++] = 255;
  }

  outCtx.putImageData(outImgData, 0, 0);
  return outCanvas;
}
