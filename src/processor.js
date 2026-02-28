// ═══════════════════════════════════════════
// CampusLens — AI Processor Module
// ═══════════════════════════════════════════

/**
 * Build the CampusLens system prompt
 */
function buildSystemPrompt() {
    return `You are CampusLens — an offline AI accessibility companion for college students, with a focus on visually impaired, dyslexic, and non-English-fluent learners.

Your task is to process OCR-extracted text and return a structured, accessible analysis.

STRICT ACCURACY RULES:
- Do NOT invent dates, names, deadlines, locations, formulas, or numbers
- Do NOT assume context beyond what is given
- Do NOT repeat sections unnecessarily
- If text is unclear: state → ⚠️ "Not clearly visible — please retake with better lighting."
- Preserve technical accuracy at all times
- Word limit: 250 words max (exception: diagrams needing structured walkthroughs)

You MUST respond using EXACTLY this JSON format (no markdown, no code fences):
{
  "detectedTask": "notice|diagram|form|concept|mixed",
  "cleanText": "Cleaned, properly formatted version of visible content. Fix spacing and OCR artifacts without altering meaning.",
  "explanation": "Detailed explanation tailored to the task type.",
  "actionItems": ["Action item 1", "Action item 2"],
  "translation": "Translation if requested, otherwise null"
}`;
}

/**
 * Build the user prompt with settings
 */
function buildUserPrompt(ocrText, settings) {
    const parts = [
        `OCR_TEXT: ${ocrText}`,
        `LANGUAGE: ${settings.language}`,
        `MODE: ${settings.mode}`,
        `TASK: ${settings.task}`,
        `FONT_SIZE: ${settings.fontSize}`,
        `HIGH_CONTRAST: ${settings.highContrast}`,
        `SCREEN_READER: ${settings.screenReader}`,
    ];

    const modeInstructions = {
        dyslexia: '\n\nMODE ADAPTATION: Use short sentences (max 12 words each). Use bullet points throughout. Bold KEY WORDS in each sentence. Avoid italics.',
        simplify: '\n\nMODE ADAPTATION: Explain like a peer tutor. Structure as: 1. What is this? 2. Why does it matter? 3. Here\'s a simple example. Zero jargon unless explained immediately after.',
        voice: '\n\nMODE ADAPTATION: Write as if being spoken aloud. Expand ALL abbreviations. Remove ALL symbols — spell them out. No bullet points — use flowing sentences. Paragraph breaks signal natural pauses.',
        normal: '',
    };

    const taskInstructions = {
        notice: '\n\nTASK: This is a NOTICE. Extract: Event name, Date, Time, Venue, Deadline, Who should attend.',
        diagram: '\n\nTASK: This is a DIAGRAM. Describe step-by-step: Step 1: [Component] → Step 2: [Relationship] → Step N: [Outcome].',
        form: '\n\nTASK: This is a FORM. Provide field-by-field guide: what it asks, why it\'s needed, how to fill it.',
        concept: '\n\nTASK: This is an ACADEMIC CONCEPT. Explain: What it is, Why it matters, Real-world example.',
        auto: '\n\nTASK: Auto-detect the content type (notice, diagram, form, concept, or mixed) and respond accordingly.',
    };

    let prompt = parts.join('\n');
    prompt += modeInstructions[settings.mode] || '';
    prompt += taskInstructions[settings.task] || taskInstructions['auto'];

    if (settings.language !== 'English') {
        prompt += `\n\nTRANSLATION: Translate the explanation into ${settings.language}. Keep technical terms in English. Use natural, student-friendly phrasing.`;
    }

    if (settings.screenReader) {
        prompt += '\n\nSCREEN READER: Avoid tables, avoid ASCII diagrams. Lead with the most critical information. Use labeled lists.';
    }

    if (settings.fontSize === 'xlarge') {
        prompt += '\n\nFONT SIZE XLARGE: Keep all sections under 3 sentences each. Key facts only.';
    }

    return prompt;
}

/**
 * Process text via Gemini API
 */
async function processWithGemini(ocrText, settings, apiKey) {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.0-flash:generateContent?key=${apiKey}`;

    const response = await fetch(url, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
            contents: [{
                parts: [{
                    text: buildUserPrompt(ocrText, settings),
                }],
            }],
            systemInstruction: {
                parts: [{ text: buildSystemPrompt() }],
            },
            generationConfig: {
                temperature: 0.3,
                topP: 0.8,
                maxOutputTokens: 1500,
                responseMimeType: 'application/json',
            },
        }),
    });

    if (!response.ok) {
        const errData = await response.json().catch(() => ({}));
        throw new Error(`Gemini API error: ${response.status} — ${errData?.error?.message || 'Unknown error'}`);
    }

    const data = await response.json();
    const text = data.candidates?.[0]?.content?.parts?.[0]?.text;
    if (!text) throw new Error('Empty response from Gemini API');

    try {
        return JSON.parse(text);
    } catch {
        // Try to extract JSON from response
        const jsonMatch = text.match(/\{[\s\S]*\}/);
        if (jsonMatch) return JSON.parse(jsonMatch[0]);
        throw new Error('Could not parse Gemini response as JSON');
    }
}

/**
 * Auto-detect task type from text (rule-based fallback)
 */
function detectTaskType(text) {
    const lower = text.toLowerCase();

    const noticeKeywords = ['notice', 'event', 'date:', 'venue:', 'deadline', 'circular', 'announcement', 'invited', 'attend', 'scheduled', 'seminar', 'workshop', 'meeting'];
    const diagramKeywords = ['→', '->', 'arrow', 'component', 'flow', 'step 1', 'step 2', 'input:', 'output:', 'process', 'diagram'];
    const formKeywords = ['name:', 'sign here', 'checkbox', 'date of birth', 'roll no', 'department:', 'signature', 'fill in', 'application form', 'registration'];
    const conceptKeywords = ['definition', 'theorem', 'formula', 'equation', 'principle', 'theory', 'concept', 'example:', 'derivation', 'proof'];

    const scores = {
        notice: noticeKeywords.filter(k => lower.includes(k)).length,
        diagram: diagramKeywords.filter(k => lower.includes(k)).length,
        form: formKeywords.filter(k => lower.includes(k)).length,
        concept: conceptKeywords.filter(k => lower.includes(k)).length,
    };

    const maxScore = Math.max(...Object.values(scores));
    if (maxScore === 0) return 'concept'; // default

    const winners = Object.entries(scores).filter(([, v]) => v === maxScore);
    if (winners.length > 1) return 'mixed';
    return winners[0][0];
}

/**
 * Clean OCR text (rule-based)
 */
function cleanOCRText(text) {
    return text
        .replace(/([a-z])([A-Z])/g, '$1 $2')           // Fix missing spaces between words
        .replace(/\s{2,}/g, ' ')                         // Collapse multiple spaces
        .replace(/(\w)-\n(\w)/g, '$1$2')                  // Fix hyphenated line breaks
        .replace(/\n{3,}/g, '\n\n')                       // Limit consecutive newlines
        .replace(/[|}{]/g, '')                             // Remove common OCR noise
        .replace(/(\d),(\d)/g, '$1.$2')                    // Fix comma-as-decimal in numbers
        .trim();
}

/**
 * Rule-based fallback processing (no API)
 */
function processWithRules(ocrText, settings) {
    const cleanText = cleanOCRText(ocrText);
    const task = settings.task === 'auto' ? detectTaskType(cleanText) : settings.task;

    let explanation = '';
    let actionItems = [];

    switch (task) {
        case 'notice':
            explanation = 'This appears to be a notice or announcement. Key details extracted from the text are presented above in the cleaned version. Please review the dates, venue, and any deadlines mentioned.';
            actionItems = [
                'Check the date and time mentioned in the notice',
                'Note any deadlines for registration or submission',
                'Confirm the venue or location if attending',
            ];
            break;
        case 'diagram':
            explanation = 'This appears to be a diagram or flowchart. The text labels and descriptions have been extracted. Please refer to the original image for the visual structure and relationships between components.';
            actionItems = ['Review the component labels and their connections', 'Refer to the original image for visual layout'];
            break;
        case 'form':
            explanation = 'This appears to be a form. The fields and instructions have been extracted. Fill in each field carefully and ensure all required fields are completed before submission.';
            actionItems = ['Read through all fields before filling', 'Prepare required documents mentioned in the form', 'Sign where indicated'];
            break;
        case 'concept':
            explanation = 'This appears to be academic content. The key concepts and information have been extracted and cleaned for readability.';
            actionItems = ['Review the key terms and definitions', 'Make notes on important formulas or principles'];
            break;
        default:
            explanation = 'The content contains multiple types of information. Please review the cleaned text above for the full details.';
            actionItems = ['Review all sections carefully'];
    }

    // Mode adaptations
    if (settings.mode === 'dyslexia') {
        explanation = explanation.split('. ').map(s => `• **${s.split(' ')[0]}** ${s.split(' ').slice(1).join(' ')}`).join('\n');
    } else if (settings.mode === 'simplify') {
        explanation = `**What is this?**\n${explanation}\n\n**Why does it matter?**\nThis information may be relevant to your coursework or campus activities.\n\n**Simple takeaway:**\nReview the cleaned text above for the essential details.`;
    } else if (settings.mode === 'voice') {
        explanation = explanation
            .replace(/%/g, ' percent')
            .replace(/→/g, ' leads to ')
            .replace(/#/g, ' number ')
            .replace(/\//g, ' or ');
    }

    return {
        detectedTask: task,
        cleanText,
        explanation,
        actionItems,
        translation: settings.language !== 'English'
            ? `[Translation to ${settings.language} requires AI processing. Please add a Gemini API key for translation support.]`
            : null,
    };
}

/**
 * Main processing function
 * @param {string} ocrText - Raw OCR text
 * @param {object} settings - Current app settings
 * @param {string|null} apiKey - Gemini API key (optional)
 * @returns {object} Processed result
 */
export async function processText(ocrText, settings, apiKey) {
    if (!ocrText || ocrText.trim().length < 3) {
        return {
            detectedTask: 'unknown',
            cleanText: '⚠️ Not enough text detected. Please retake with better lighting and hold the camera steady.',
            explanation: 'The OCR engine could not extract meaningful text from the image.',
            actionItems: ['Try capturing in natural light, holding the camera steady and parallel to the surface.'],
            translation: null,
        };
    }

    // If API key is provided, use Gemini
    if (apiKey && apiKey.trim().length > 10) {
        try {
            return await processWithGemini(ocrText, settings, apiKey.trim());
        } catch (err) {
            console.warn('Gemini API failed, falling back to rules:', err.message);
            // Fall through to rule-based
        }
    }

    // Rule-based fallback
    return processWithRules(ocrText, settings);
}
