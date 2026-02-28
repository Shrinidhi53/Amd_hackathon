// ═══════════════════════════════════════════
// CampusLens — Renderer Module
// ═══════════════════════════════════════════

/**
 * Render processed results into the DOM
 * @param {object} result - Processed result from processor
 * @param {object} settings - Current app settings
 */
export function renderResults(result, settings) {
    const resultsSection = document.getElementById('results-section');
    const taskBadge = document.getElementById('task-type-label');
    const cleanTextContent = document.getElementById('clean-text-content');
    const explanationContent = document.getElementById('explanation-content');
    const actionsContent = document.getElementById('actions-content');
    const translationContent = document.getElementById('translation-content');
    const translationBlock = document.getElementById('result-translation');

    // Task badge
    const taskEmojis = {
        notice: '📋',
        diagram: '📊',
        form: '📝',
        concept: '📚',
        mixed: '🔀',
        unknown: '❓',
    };
    const emoji = taskEmojis[result.detectedTask] || '🔍';
    taskBadge.textContent = `Detected Task: ${result.detectedTask.charAt(0).toUpperCase() + result.detectedTask.slice(1)}`;
    document.querySelector('.badge-icon').textContent = emoji;

    // Section 1: Clean Text
    cleanTextContent.innerHTML = formatText(result.cleanText, settings);

    // Section 2: Explanation
    explanationContent.innerHTML = formatText(result.explanation, settings);

    // Section 3: Action Items
    if (result.actionItems && result.actionItems.length > 0) {
        if (settings.mode === 'voice') {
            // Voice mode: flowing sentences
            actionsContent.innerHTML = formatText(
                result.actionItems.join('. ') + '.',
                settings
            );
        } else if (settings.screenReader) {
            // Screen reader: labeled list
            const items = result.actionItems.map((item, i) =>
                `<div role="listitem"><span class="sr-label">Action ${i + 1}:</span> ${escapeHTML(item)}</div>`
            ).join('');
            actionsContent.innerHTML = `<div role="list" aria-label="Action items">${items}</div>`;
        } else {
            const items = result.actionItems.map(item =>
                `<li>${formatInline(item, settings)}</li>`
            ).join('');
            actionsContent.innerHTML = `<ul>${items}</ul>`;
        }
    } else {
        actionsContent.innerHTML = '<p>No specific action required.</p>';
    }

    // Section 4: Translation
    if (result.translation && settings.language !== 'English') {
        translationBlock.classList.remove('hidden');
        translationContent.innerHTML = formatText(result.translation, settings);
    } else {
        translationBlock.classList.add('hidden');
    }

    // Show results section
    resultsSection.classList.remove('hidden');

    // Scroll into view
    resultsSection.scrollIntoView({ behavior: 'smooth', block: 'start' });

    // Announce to screen readers
    announceToScreenReader(`Results ready. Detected task type: ${result.detectedTask}.`);
}

/**
 * Format text block based on mode
 */
function formatText(text, settings) {
    if (!text) return '<p>—</p>';

    let html = escapeHTML(text);

    // Convert markdown-like bold
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

    // Convert newlines to structure
    if (settings.mode === 'voice') {
        // Voice: paragraphs for pauses
        html = html.split(/\n\n+/).map(p => `<p>${p.replace(/\n/g, ' ')}</p>`).join('');
    } else if (settings.mode === 'dyslexia') {
        // Dyslexia: each line as bullet, extra spacing
        const lines = html.split(/\n/).filter(l => l.trim());
        html = lines.map(line => {
            // Bold the first word of each sentence
            const withBold = line.replace(/^([•\-]\s*)?(\w+)/, '$1<strong>$2</strong>');
            return `<div style="margin-bottom: 0.8em; line-height: 2;">${withBold}</div>`;
        }).join('');
    } else {
        // Normal / Simplify: paragraphs and lists
        html = html.split(/\n\n+/).map(block => {
            const lines = block.split(/\n/).filter(l => l.trim());
            if (lines.every(l => /^[•\-\*]\s/.test(l))) {
                // Bullet list
                const items = lines.map(l => `<li>${l.replace(/^[•\-\*]\s*/, '')}</li>`).join('');
                return `<ul>${items}</ul>`;
            } else if (lines.every(l => /^\d+[.)]\s/.test(l))) {
                // Numbered list
                const items = lines.map(l => `<li>${l.replace(/^\d+[.)]\s*/, '')}</li>`).join('');
                return `<ol>${items}</ol>`;
            }
            return `<p>${lines.join('<br>')}</p>`;
        }).join('');
    }

    return html;
}

/**
 * Format inline text (for list items etc.)
 */
function formatInline(text, settings) {
    let html = escapeHTML(text);
    html = html.replace(/\*\*(.+?)\*\*/g, '<strong>$1</strong>');

    if (settings.mode === 'dyslexia') {
        // Bold first important word
        html = html.replace(/^(\w+)/, '<strong>$1</strong>');
    }

    return html;
}

/**
 * Escape HTML to prevent XSS
 */
function escapeHTML(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

/**
 * Announce to screen readers via ARIA live region
 */
export function announceToScreenReader(message) {
    const liveRegion = document.getElementById('aria-live');
    if (liveRegion) {
        liveRegion.textContent = '';
        setTimeout(() => { liveRegion.textContent = message; }, 100);
    }
}

/**
 * Clear results display
 */
export function clearResults() {
    const resultsSection = document.getElementById('results-section');
    resultsSection.classList.add('hidden');

    document.getElementById('clean-text-content').innerHTML = '';
    document.getElementById('explanation-content').innerHTML = '';
    document.getElementById('actions-content').innerHTML = '';
    document.getElementById('translation-content').innerHTML = '';
}
