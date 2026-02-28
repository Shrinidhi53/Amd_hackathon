// ═══════════════════════════════════════════
// CampusLens — Main Application Entry Point
// ═══════════════════════════════════════════
import { performOCR } from './ocr.js';
import { processText } from './processor.js';
import { renderResults, clearResults, announceToScreenReader } from './renderer.js';
import {
  applyAccessibilitySettings,
  speakText,
  stopSpeech,
  isSpeaking,
  getResultsTextForSpeech,
  setupKeyboardNav,
} from './accessibility.js';

// ─── State ───
const state = {
  mode: 'normal',
  task: 'auto',
  language: 'English',
  fontSize: 'medium',
  highContrast: false,
  screenReader: false,
  imageFile: null,
  imageDataURL: null,
  manualText: '',
  isProcessing: false,
};

// ─── DOM References ───
const $ = (id) => document.getElementById(id);

const els = {
  settingsToggle: $('btn-settings-toggle'),
  settingsPanel: $('settings-panel'),
  ttsBtn: $('btn-tts'),

  selectMode: $('select-mode'),
  selectTask: $('select-task'),
  selectLanguage: $('select-language'),
  fontBtns: document.querySelectorAll('.font-btn'),
  toggleContrast: $('toggle-contrast'),
  toggleScreenReader: $('toggle-screenreader'),

  uploadZone: $('upload-zone'),
  fileInput: $('file-input'),
  btnCamera: $('btn-camera'),
  btnPasteText: $('btn-paste-text'),
  cameraContainer: $('camera-container'),
  cameraVideo: $('camera-video'),
  btnCapture: $('btn-capture'),
  btnCameraClose: $('btn-camera-close'),
  textInputContainer: $('text-input-container'),
  manualText: $('manual-text'),
  imagePreview: $('image-preview'),
  previewImg: $('preview-img'),
  btnClearImage: $('btn-clear-image'),
  btnProcess: $('btn-process'),
  progressContainer: $('progress-container'),
  progressFill: $('progress-fill'),
  progressText: $('progress-text'),
  apiKeyInput: $('gemini-api-key'),

  resultsSection: $('results-section'),
  btnNewScan: $('btn-new-scan'),
  captureCanvas: $('capture-canvas'),
};

// ─── Initialize ───
function init() {
  setupSettings();
  setupUpload();
  setupCamera();
  setupTextInput();
  setupProcess();
  setupTTS();
  setupKeyboardNav();
  applyAccessibilitySettings(state);

  // Load saved API key
  const savedKey = localStorage.getItem('campuslens_api_key');
  if (savedKey) els.apiKeyInput.value = savedKey;

  // Save API key on change
  els.apiKeyInput.addEventListener('input', () => {
    localStorage.setItem('campuslens_api_key', els.apiKeyInput.value);
  });

  // New scan button
  els.btnNewScan.addEventListener('click', resetAll);
}

// ─── Settings ───
function setupSettings() {
  // Toggle panel
  els.settingsToggle.addEventListener('click', () => {
    els.settingsPanel.classList.toggle('collapsed');
    els.settingsToggle.classList.toggle('active');
  });

  // Mode
  els.selectMode.addEventListener('change', (e) => {
    state.mode = e.target.value;
    applyAccessibilitySettings(state);
    announceToScreenReader(`Mode changed to ${state.mode}`);
  });

  // Task
  els.selectTask.addEventListener('change', (e) => {
    state.task = e.target.value;
  });

  // Language
  els.selectLanguage.addEventListener('change', (e) => {
    state.language = e.target.value;
  });

  // Font size
  els.fontBtns.forEach(btn => {
    btn.addEventListener('click', () => {
      els.fontBtns.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      state.fontSize = btn.dataset.size;
      applyAccessibilitySettings(state);
      announceToScreenReader(`Font size set to ${state.fontSize}`);
    });
  });

  // Contrast
  els.toggleContrast.addEventListener('change', (e) => {
    state.highContrast = e.target.checked;
    applyAccessibilitySettings(state);
    announceToScreenReader(`High contrast ${state.highContrast ? 'enabled' : 'disabled'}`);
  });

  // Screen reader
  els.toggleScreenReader.addEventListener('change', (e) => {
    state.screenReader = e.target.checked;
    applyAccessibilitySettings(state);
    announceToScreenReader(`Screen reader mode ${state.screenReader ? 'enabled' : 'disabled'}`);
  });
}

// ─── Upload / Drag & Drop ───
function setupUpload() {
  // Click to open file picker
  els.uploadZone.addEventListener('click', () => els.fileInput.click());
  els.uploadZone.addEventListener('keydown', (e) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      els.fileInput.click();
    }
  });

  // File selected
  els.fileInput.addEventListener('change', (e) => {
    if (e.target.files[0]) handleImageFile(e.target.files[0]);
  });

  // Drag & drop
  els.uploadZone.addEventListener('dragover', (e) => {
    e.preventDefault();
    els.uploadZone.classList.add('drag-over');
  });

  els.uploadZone.addEventListener('dragleave', () => {
    els.uploadZone.classList.remove('drag-over');
  });

  els.uploadZone.addEventListener('drop', (e) => {
    e.preventDefault();
    els.uploadZone.classList.remove('drag-over');
    if (e.dataTransfer.files[0]) handleImageFile(e.dataTransfer.files[0]);
  });

  // Clear image
  els.btnClearImage.addEventListener('click', () => {
    state.imageFile = null;
    state.imageDataURL = null;
    els.imagePreview.classList.add('hidden');
    els.uploadZone.classList.remove('hidden');
    updateProcessBtn();
  });
}

function handleImageFile(file) {
  if (!file.type.startsWith('image/')) {
    announceToScreenReader('Please select a valid image file.');
    return;
  }

  if (file.size > 10 * 1024 * 1024) {
    announceToScreenReader('Image too large. Please select an image under 10 megabytes.');
    return;
  }

  state.imageFile = file;

  const reader = new FileReader();
  reader.onload = (e) => {
    state.imageDataURL = e.target.result;
    els.previewImg.src = e.target.result;
    els.imagePreview.classList.remove('hidden');
    els.uploadZone.classList.add('hidden');
    updateProcessBtn();
    announceToScreenReader('Image loaded successfully. Ready to process.');
  };
  reader.readAsDataURL(file);
}

// ─── Camera ───
function setupCamera() {
  let mediaStream = null;

  els.btnCamera.addEventListener('click', async () => {
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
      });
      els.cameraVideo.srcObject = mediaStream;
      els.cameraContainer.classList.remove('hidden');
      els.uploadZone.classList.add('hidden');
      announceToScreenReader('Camera opened. Point at the content and press capture.');
    } catch (err) {
      announceToScreenReader('Camera not available. Please upload an image instead.');
      console.warn('Camera error:', err);
    }
  });

  els.btnCapture.addEventListener('click', () => {
    const video = els.cameraVideo;
    const canvas = els.captureCanvas;
    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    canvas.getContext('2d').drawImage(video, 0, 0);

    canvas.toBlob((blob) => {
      handleImageFile(new File([blob], 'camera-capture.jpg', { type: 'image/jpeg' }));
      closeCamera();
    }, 'image/jpeg', 0.9);
  });

  els.btnCameraClose.addEventListener('click', () => {
    closeCamera();
    els.uploadZone.classList.remove('hidden');
  });

  function closeCamera() {
    if (mediaStream) {
      mediaStream.getTracks().forEach(t => t.stop());
      mediaStream = null;
    }
    els.cameraContainer.classList.add('hidden');
  }
}

// ─── Text Input ───
function setupTextInput() {
  els.btnPasteText.addEventListener('click', () => {
    const isVisible = !els.textInputContainer.classList.contains('hidden');
    els.textInputContainer.classList.toggle('hidden');

    if (!isVisible) {
      els.manualText.focus();
    }
  });

  els.manualText.addEventListener('input', () => {
    state.manualText = els.manualText.value;
    updateProcessBtn();
  });
}

// ─── Process Button ───
function updateProcessBtn() {
  const hasInput = state.imageFile || state.manualText.trim().length > 0;
  els.btnProcess.disabled = !hasInput || state.isProcessing;
}

function setupProcess() {
  els.btnProcess.addEventListener('click', startProcessing);
}

async function startProcessing() {
  if (state.isProcessing) return;
  state.isProcessing = true;
  updateProcessBtn();

  // Show progress
  els.progressContainer.classList.remove('hidden');
  clearResults();

  const apiKey = els.apiKeyInput.value || localStorage.getItem('campuslens_api_key') || '';

  try {
    let ocrText = '';

    if (state.imageFile || state.imageDataURL) {
      // Perform OCR
      setProgress(10, 'Loading OCR engine...');
      announceToScreenReader('Starting OCR processing...');

      ocrText = await performOCRWithProgress(state.imageDataURL || state.imageFile);
    } else if (state.manualText.trim()) {
      ocrText = state.manualText.trim();
      setProgress(50, 'Processing text...');
    }

    if (!ocrText || ocrText.trim().length < 2) {
      setProgress(100, 'No text detected');
      renderResults({
        detectedTask: 'unknown',
        cleanText: '⚠️ No text could be extracted from this image.',
        explanation: 'The OCR engine could not detect readable text. This might be due to poor image quality, unusual fonts, or non-text content.',
        actionItems: [
          'Try capturing in natural light, holding the camera steady and parallel to the surface',
          'Ensure the text is in focus and not too small',
          'Try the "Paste Text" option to enter text manually',
        ],
        translation: null,
      }, state);
      return;
    }

    // Process with AI
    setProgress(70, apiKey ? 'Processing with Gemini AI...' : 'Processing with rules engine...');
    announceToScreenReader('Text extracted. Processing content...');

    const result = await processText(ocrText, state, apiKey);

    setProgress(100, 'Done!');
    announceToScreenReader('Processing complete. Results are ready.');

    // Render
    renderResults(result, state);

  } catch (err) {
    console.error('Processing error:', err);
    setProgress(100, 'Error occurred');
    renderResults({
      detectedTask: 'unknown',
      cleanText: '⚠️ An error occurred during processing.',
      explanation: `Error: ${err.message}. Please try again or check your internet connection if using Gemini API.`,
      actionItems: ['Try again with a clearer image', 'Check your API key if using Gemini'],
      translation: null,
    }, state);
  } finally {
    state.isProcessing = false;
    updateProcessBtn();
    setTimeout(() => {
      els.progressContainer.classList.add('hidden');
    }, 1500);
  }
}

async function performOCRWithProgress(image) {
  const result = await performOCR(image, (status, progress) => {
    const percent = Math.min(10 + Math.round(progress * 55), 65);
    const statusMap = {
      'loading tesseract core': 'Loading OCR engine...',
      'initializing tesseract': 'Initializing...',
      'loading language traineddata': 'Loading language data...',
      'initializing api': 'Preparing OCR...',
      'recognizing text': `Recognizing text... ${Math.round(progress * 100)}%`,
    };
    setProgress(percent, statusMap[status] || status);
  });

  return result.text;
}

function setProgress(percent, text) {
  els.progressFill.style.width = `${percent}%`;
  els.progressText.textContent = text;
}

// ─── TTS ───
function setupTTS() {
  els.ttsBtn.addEventListener('click', () => {
    if (isSpeaking()) {
      stopSpeech();
      els.ttsBtn.classList.remove('active');
      announceToScreenReader('Speech stopped.');
    } else {
      const text = getResultsTextForSpeech();
      if (text) {
        const utterance = speakText(text);
        els.ttsBtn.classList.add('active');
        if (utterance) {
          utterance.onend = () => els.ttsBtn.classList.remove('active');
        }
        announceToScreenReader('Reading results aloud.');
      } else {
        announceToScreenReader('No results to read. Process an image first.');
      }
    }
  });
}

// ─── Reset ───
function resetAll() {
  state.imageFile = null;
  state.imageDataURL = null;
  state.manualText = '';
  state.isProcessing = false;

  els.imagePreview.classList.add('hidden');
  els.uploadZone.classList.remove('hidden');
  els.textInputContainer.classList.add('hidden');
  els.cameraContainer.classList.add('hidden');
  els.manualText.value = '';
  els.fileInput.value = '';
  els.progressContainer.classList.add('hidden');

  clearResults();
  stopSpeech();
  updateProcessBtn();

  announceToScreenReader('Ready for a new scan.');
  window.scrollTo({ top: 0, behavior: 'smooth' });
}

// ─── Boot ───
document.addEventListener('DOMContentLoaded', init);
