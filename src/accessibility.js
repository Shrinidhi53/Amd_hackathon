// ═══════════════════════════════════════════
// CampusLens — Accessibility Module
// ═══════════════════════════════════════════

/**
 * Apply accessibility settings to the document
 * @param {object} settings
 */
export function applyAccessibilitySettings(settings) {
    const html = document.documentElement;

    html.setAttribute('data-mode', settings.mode);
    html.setAttribute('data-contrast', settings.highContrast.toString());
    html.setAttribute('data-font-size', settings.fontSize);
    html.setAttribute('data-screen-reader', settings.screenReader.toString());
}

/**
 * Text-to-Speech: Read text aloud
 * @param {string} text
 * @param {object} options
 */
let currentUtterance = null;

export function speakText(text, options = {}) {
    if (!('speechSynthesis' in window)) {
        console.warn('Text-to-Speech not supported in this browser.');
        return;
    }

    // Stop any current speech
    window.speechSynthesis.cancel();

    // Clean text for speech
    let cleanText = text
        .replace(/<[^>]*>/g, '')          // Remove HTML tags
        .replace(/[#*_~`]/g, '')          // Remove markdown chars
        .replace(/\s{2,}/g, ' ')          // Collapse whitespace
        .replace(/[→←↑↓]/g, ' to ')      // Replace arrows
        .replace(/%/g, ' percent')
        .replace(/&/g, ' and ')
        .replace(/\//g, ' or ')
        .trim();

    currentUtterance = new SpeechSynthesisUtterance(cleanText);
    currentUtterance.rate = options.rate || 0.9;
    currentUtterance.pitch = options.pitch || 1.0;
    currentUtterance.volume = options.volume || 1.0;

    // Try to find a good English voice
    const voices = window.speechSynthesis.getVoices();
    const preferredVoice = voices.find(v => v.lang.startsWith('en') && v.name.includes('Google')) ||
        voices.find(v => v.lang.startsWith('en'));
    if (preferredVoice) {
        currentUtterance.voice = preferredVoice;
    }

    window.speechSynthesis.speak(currentUtterance);
    return currentUtterance;
}

/**
 * Stop current speech
 */
export function stopSpeech() {
    if ('speechSynthesis' in window) {
        window.speechSynthesis.cancel();
    }
}

/**
 * Check if currently speaking
 */
export function isSpeaking() {
    return 'speechSynthesis' in window && window.speechSynthesis.speaking;
}

/**
 * Get all visible result text for TTS
 */
export function getResultsTextForSpeech() {
    const sections = [
        { label: 'Clean Text', el: document.getElementById('clean-text-content') },
        { label: 'Explanation', el: document.getElementById('explanation-content') },
        { label: 'Action Items', el: document.getElementById('actions-content') },
        { label: 'Translation', el: document.getElementById('translation-content') },
    ];

    const parts = [];
    for (const section of sections) {
        if (section.el && section.el.textContent.trim()) {
            const parent = section.el.closest('.result-block');
            if (parent && !parent.classList.contains('hidden')) {
                parts.push(`${section.label}. ${section.el.textContent.trim()}`);
            }
        }
    }

    return parts.join('. . . '); // pauses between sections
}

/**
 * Setup keyboard navigation helpers
 */
export function setupKeyboardNav() {
    document.addEventListener('keydown', (e) => {
        // Escape: stop speech, close modals
        if (e.key === 'Escape') {
            stopSpeech();
        }

        // Ctrl + Shift + S: toggle settings
        if (e.ctrlKey && e.shiftKey && e.key === 'S') {
            e.preventDefault();
            document.getElementById('btn-settings-toggle')?.click();
        }

        // Ctrl + Shift + R: read results
        if (e.ctrlKey && e.shiftKey && e.key === 'R') {
            e.preventDefault();
            document.getElementById('btn-tts')?.click();
        }
    });
}
