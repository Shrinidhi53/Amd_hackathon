// ═══════════════════════════════════════════
// CampusLens — OCR Module (Tesseract.js)
// ═══════════════════════════════════════════
import { createWorker } from 'tesseract.js';

let worker = null;

/**
 * Initialize Tesseract worker (lazy)
 */
async function getWorker(onProgress) {
  if (worker) return worker;
  worker = await createWorker('eng', undefined, {
    logger: (m) => {
      if (onProgress && m.status) {
        onProgress(m.status, m.progress || 0);
      }
    },
  });
  return worker;
}

/**
 * Perform OCR on an image file or blob
 * @param {File|Blob|string} image - Image file, blob, or data URL
 * @param {function} onProgress - Progress callback (status, progress)
 * @returns {{ text: string, confidence: number }}
 */
export async function performOCR(image, onProgress) {
  const w = await getWorker(onProgress);
  const result = await w.recognize(image);
  return {
    text: result.data.text,
    confidence: result.data.confidence,
  };
}

/**
 * Terminate the worker to free resources
 */
export async function terminateOCR() {
  if (worker) {
    await worker.terminate();
    worker = null;
  }
}
